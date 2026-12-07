---
title: "06.15 - OpenStack Octavia 로드밸런서 및 Designate DNSaaS"
date: 2026-12-06
draft: false
record_period: "학습일 2026.06.15"
description: "Octavia의 Amphora 기반 로드밸런서 구성과 인증서·권한·이미지 문제 점검, Designate DNS 서비스 학습 기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 6주차"]
record_type: "daily"
study_date: "2026-06-15"
tags: ["KT Cloud Bootcamp", "OpenStack", "Octavia", "Amphora", "Load Balancer", "Designate", "DNS", "TLS"]
---

지난주에는 OpenStack의 VM, 네트워크와 Cinder 볼륨을 만들고 Trove 데이터베이스 생성 오류를 살펴봤다. 이번에는 개별 VM에서 웹 서비스를 실행하는 것을 넘어, 여러 서버를 하나의 접속 지점 뒤에 배치하는 Octavia와 이름 해석을 제공하는 Designate를 공부했다.

당시 학습 노트의 설정과 관찰 결과를 중심으로 정리한다. 실제 내부 주소와 자원 식별자, 인증 비밀값은 공개하지 않는다. 아래 IP는 RFC 5737 문서용 대역으로 치환한 설명용 값이며 실제 실습망에 그대로 적용할 수 없다. 기술 설명에 참고한 공식 문서의 릴리스는 당시 설치 버전의 증거가 아니다.

[부트캠프 6주차 학습기록](../kt-cloud-bootcamp-week-06/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 개별 웹 서버에서 서비스형 로드밸런서로

Load Balancer(로드밸런서, 부하 분산기)는 클라이언트 요청을 받아 여러 백엔드 서버로 전달하는 구성 요소다. 웹 서버 주소를 직접 사용하면 서버 교체나 확장 시 접속 경로도 함께 관리해야 한다. 로드밸런서를 앞단에 두면 대표 주소와 백엔드 구성을 분리할 수 있다.

LBaaS(Load Balancer as a Service, 서비스형 로드밸런서)는 클라우드 API를 이용하여 로드밸런서를 생성하고 설정할 수 있게 하는 서비스 모델이다. OpenStack에서는 Octavia(옥타비아)가 이 역할을 담당한다. AWS의 Elastic Load Balancing과 역할을 비교할 수 있지만, 내부 구현과 지원 기능 및 운영 책임은 서로 다르다.

| 방식 | 사용자가 관리하는 범위 |
| --- | --- |
| 단일 웹 서버 직접 접속 | 웹 서버 주소, 프로세스, 접근 정책 |
| 직접 관리하는 HAProxy | HAProxy 설치·설정·가용성 및 백엔드 구성 |
| Octavia LBaaS | 제공되는 API를 통해 LB와 백엔드 및 상태 검사 정책 설정 |

HAProxy는 TCP 및 HTTP 트래픽을 처리하는 프록시·로드밸런서 소프트웨어다. LBaaS가 제공되는 환경에서는 클라우드 운영자가 제공자 내부 구성도 관리해야 한다.

## 2. Octavia와 Amphora의 역할

Octavia에는 여러 Provider(프로바이더, 로드밸런싱 구현 제공자)를 사용할 수 있다. 이날 생성 화면에서 선택한 것은 amphora였다. Amphora(암포라)는 이 제공자에서 트래픽 전달에 사용되는 전용 가상머신으로, 일반적으로 HAProxy 및 관리 에이전트를 포함한다.

| 구성 요소 | 역할 |
| --- | --- |
| Octavia API | LB 생성 및 변경 요청 접수 |
| Octavia Worker | 비동기 프로비저닝 작업 처리 |
| Amphora | HAProxy 등을 통해 사용자 트래픽 처리 |
| Nova | Amphora VM을 배치하고 실행 |
| Glance | Amphora 부팅 이미지 제공 |
| Neutron | VIP 포트 및 관리·백엔드 네트워크 제공 |
| Health Manager | Amphora 상태 정보를 받아 장애 대응 |
| Housekeeping | 인증서 갱신 등 내부 유지관리 작업 |

Provisioning(프로비저닝)은 요청한 자원을 실제 사용할 수 있도록 준비하고 구성을 적용하는 과정이다. Octavia 객체가 API에 등록되었다는 사실과 Amphora 생성 및 설정이 끝났다는 사실은 다르다.

> [!NOTE]
> 아래 내부 흐름은 Amphora Provider의 개념 설명이다. 당시 다른 Provider를 배포하거나 모든 내부 API 호출을 추적한 것은 아니다.

## 3. 사용자 요청과 관리 요청의 구분

![Octavia 개념도: Horizon·CLI 요청은 API와 Worker를 통해 Amphora 관리 계층으로 전달되며 사용자 HTTP 요청은 Listener와 Pool을 거쳐 백엔드로 전달된다. 내부 호출 순서와 패킷 경로의 실측 결과는 아니다.](../../images/kt-cloud-bootcamp-20260615/octavia-service-planes.svg)

Amphora는 두 종류의 통신을 처리한다. 하나는 실제 서비스 사용자 요청이고, 다른 하나는 클라우드 운영 측이 로드밸런서를 구성하고 상태를 관리하기 위한 요청이다.

```text
서비스 요청:
Client -> Floating IP -> VIP -> Amphora / Listener
       -> Pool -> WEB1 또는 WEB2

관리 요청:
Horizon / CLI -> Octavia API -> Worker
              -> Nova / Glance / Neutron
              -> Amphora Agent 관리 통신
```

- **Control Plane(컨트롤 플레인, 제어 계층)**: 자원 생성·정책 변경·상태 관리를 담당한다.
- **Data Plane(데이터 플레인, 데이터 전달 계층)**: 실제 사용자 트래픽을 처리한다.

두 흐름은 기능적으로 연결되어 있지만 같은 네트워크 또는 포트를 사용한다는 의미는 아니다. 관리 통신이 실패하여 설정 변경이 적용되지 않더라도 기존 데이터 전달이 계속될 수 있으며, 반대로 관리 API가 응답해도 사용자 트래픽이 차단될 수 있다.

## 4. 실습의 로드밸런서 구성

Horizon에서 weblb를 생성하고 Provider를 amphora로 선택했다. 당시 로드밸런서 상세 화면의 핵심 설정은 다음과 같다.

| 설정 | 당시 값 |
| --- | --- |
| 이름 | weblb |
| Provider | amphora |
| VIP | 내부 서브넷에 생성된 주소 |
| 관리자 Up 상태 | 예 |
| Listener | HTTP 80 |
| Pool 알고리즘 | ROUND_ROBIN |
| Member | WEB1:80, WEB2:80 |

VIP(Virtual IP, 가상 IP)는 로드밸런서가 클라이언트 접속 지점으로 사용하는 대표 주소다. Listener의 프로토콜·포트가 이 접속 지점에서 어떤 요청을 받을지 결정한다.

이번 기록에는 구성에 성공한 상태와 프로비저닝 오류가 발생한 상태가 함께 남아 있다. 두 상태를 하나의 연속된 로그처럼 임의로 재구성하지 않고 성공한 구성과 오류 점검을 각각 정리한다.

## 5. Listener와 Pool

- **Listener(리스너)**: 로드밸런서가 받아들일 프로토콜과 포트를 정의한다.
- **Pool(풀)**: 로드밸런서가 요청을 전달할 백엔드 그룹이다.
- **Member(멤버)**: Pool에 등록된 실제 서버의 주소와 포트다.

| 구성 | 실습 값 | 역할 |
| --- | --- | --- |
| Listener | HTTP:80 | HTTP 요청 수신 |
| Pool | ROUND_ROBIN | 백엔드 선택 방식 |
| WEB1 | TCP 80의 웹 서버 | 첫 번째 백엔드 |
| WEB2 | TCP 80의 웹 서버 | 두 번째 백엔드 |

Round Robin(라운드 로빈)은 사용 가능한 백엔드를 순환하여 선택하는 분산 방식이다. 요청을 고르게 배분하는 데 유용하지만 처리 시간, 가중치, 연결 재사용, 세션 유지 설정 등을 고려하면 항상 브라우저 새로고침마다 정확히 번갈아 출력되는 것은 아니다.

```text
개념 예시 (동일 가중치, 사용 가능한 멤버 2개):
요청 1 -> WEB1
요청 2 -> WEB2
요청 3 -> WEB1
요청 4 -> WEB2
```

이는 알고리즘을 설명하기 위한 예시이며 당시 네 번의 실제 HTTP 응답을 기록한 로그가 아니다.

## 6. 백엔드 Member 구성과 연결 조건

WEB1과 WEB2를 각각 80번 포트로 Pool에 추가했다. Member는 Nova 인스턴스 이름 자체가 아니라 해당 서비스가 연결 가능한 주소 및 포트로 식별한다. 인스턴스의 이름이 같아도 실제 IP나 서브넷이 달라지면 연결 대상이 달라진다.

| 확인 요소 | 실패할 수 있는 경우 |
| --- | --- |
| Member 주소 | 대상 VM의 포트와 불일치 |
| Member 포트 | nginx가 다른 포트에서 수신 |
| Security Group | Amphora에서 오는 TCP 80 차단 |
| 게스트 방화벽 | 서비스 포트 차단 |
| 라우팅 | 백엔드 주소로 접근 불가 |
| 웹 프로세스 | nginx 미기동 또는 응답 오류 |

Security Group은 가상 네트워크 포트의 트래픽을 제어하는 규칙 집합이다. 실제 백엔드에서는 필요한 로드밸런서 측 출발지와 서비스 포트만 허용하는 정책을 검토한다.

## 7. Health Monitor 설정

Health Monitor(헬스 모니터)는 Pool Member의 서비스 상태를 주기적으로 확인한다. 단순히 VM 전원이 켜져 있는지를 보는 것보다 실제 요청 처리 여부를 판단하는 데 도움이 된다.

| 항목 | 당시 설정 |
| --- | --- |
| 유형 | HTTP |
| Method | GET |
| URL Path | /index.html |
| 예상 응답 코드 | 200 |
| 최대 재시도 | 3 |
| Timeout | 5초 |
| Delay | 5초 |

Timeout은 검사 응답을 기다리는 시간, Delay는 검사 간격에 관한 설정이다. 최대 재시도는 실패 판단 정책에 사용되며 세부 동작은 해당 API 버전과 Provider의 설정을 확인해야 한다.

```text
Health Monitor -> GET /index.html -> Member
               <- HTTP 200 (기대 응답)
```

> [!WARNING]
> 당시 화면에 Timeout과 Delay가 모두 5초로 기록되어 있다. 이를 모든 릴리스에서 허용되거나 권장되는 조합이라고 해석하지 않는다. 실제 API 제약과 적용 결과를 확인하고 응답 시간·검사 간격·실패 임계값을 서비스 특성에 맞춰 설계해야 한다.

웹 서버가 실행 중이어도 경로가 없거나 예상 응답 코드가 달라지면 상태 검사에서 실패할 수 있다. 반대로 특정 정적 페이지가 응답한다고 데이터베이스를 포함한 전체 업무 기능이 정상인 것은 아니다.

## 8. 프로비저닝 상태와 운영 상태

Octavia의 상태값은 서로 다른 관점에서 해석해야 한다. 당시 정상 구성 화면에는 운영 상태 온라인, 프로비저닝 상태 활성, 관리자 Up 상태 예가 표시되었다.

| 필드 | 의미 | 당시 정상 구성 |
| --- | --- | --- |
| provisioning_status | 생성·수정·삭제 요청 처리 상태 | ACTIVE |
| operating_status | 현재 동작 상태 | ONLINE |
| admin_state_up | 관리자가 사용하도록 설정했는지 | true |

프로비저닝 오류가 발생해도 기존 트래픽은 계속 전달될 수 있다. 운영 상태가 ONLINE이어도 외부 네트워크나 클라이언트 설정 때문에 접속이 실패할 수 있다. PENDING 계열 상태는 변경이 진행 중인 경우이므로 완료 여부를 확인하기 전에 반복 변경하지 않는다.

복습 시 인증된 CLI에서 사용할 수 있는 조회 예시다. 당시 모든 명령을 직접 실행한 것으로 기록하지 않는다.

```bash {class="copy-code"}
openstack loadbalancer list
openstack loadbalancer show weblb
openstack loadbalancer status show weblb
```

상태 트리에서 Listener, Pool, Member 및 Health Monitor를 함께 살펴본다. 사용 환경에서 Octavia CLI 플러그인이 설치되어 있어야 한다.

## 9. Floating IP와 최종 웹 접속

![실습의 외부 Floating IP는 로드밸런서 VIP에 연결되며 HTTP Listener와 Pool을 통해 WEB2 응답이 확인됐다. VIP·Member·관리 주소의 역할은 다르고 반복 분산·인터넷 공개 여부는 미검증이다.](../../images/kt-cloud-bootcamp-20260615/octavia-address-path.svg)

처음 로드밸런서 상세 화면에는 외부 Floating IP가 연결되지 않은 상태가 표시되었다. 내부 VIP가 만들어져도 외부 클라이언트가 해당 주소로 라우팅할 수 있다는 보장은 없다.

Floating IP(플로팅 IP)는 외부 네트워크에서 할당하여 내부 포트와 연결할 수 있는 주소다. 이날 로드밸런서 VIP 포트에 외부망 주소를 연결하여 교육용 PC 브라우저에서 접속했다.

| 주소 종류 | 문서용 예시 | 의미 |
| --- | --- | --- |
| Floating IP | 192.0.2.170 | 외부 클라이언트 접속 주소 |
| VIP | 198.51.100.x | LB 대표 주소 |
| Member IP | 203.0.113.x | 웹 서버 주소 |

x는 실제 호스트 번호가 확인되지 않거나 공개하지 않는 설명용 표기다. Floating IP라는 이름만으로 공인 인터넷 주소라고 판단하지 않는다.

```text
당시 브라우저 표시:
WEB 2
```

> [!RESULT]
> Floating IP를 통해 로드밸런서 뒤의 WEB2 응답을 확인했다. 이는 해당 접속의 서비스 경로가 동작한 증거다. WEB1과 WEB2의 응답 비율, 장기 부하 분산, 장애 시 전환, 인터넷 전체 접근성을 시험한 것은 아니다.

## 10. VIP와 관리 네트워크를 혼동하지 않기

원본에는 VIP와 Amphora 관리 네트워크를 설명하면서 같은 내부 대역을 사용한 것으로 서술한 부분이 있다. 하지만 VIP 서브넷, Amphora 관리 서브넷, 백엔드 서브넷은 서로 다른 역할을 가진다. 실제로 같은 네트워크를 사용했는지는 포트 및 서브넷 ID와 배포 설정을 대조해야 한다.

| 영역 | 역할 |
| --- | --- |
| 외부망 | 클라이언트의 접속 및 Floating IP |
| VIP 네트워크 | LB의 서비스 주소 |
| Member 네트워크 | 웹 서버와 연결 |
| lb-mgmt-net | Octavia 제어 계층과 Amphora 관리 통신 |

VIP는 데이터 전달 경로의 접속 지점이다. 관리 주소는 설정 주입·상태 확인 등을 위한 접근 지점이다. 두 주소의 역할이 다르다는 점이 이후 인증서와 관리 포트 문제를 이해하는 데 중요하다.

## 11. Static Route와 실제 확인한 라우팅

Static Route(스태틱 라우트, 정적 경로)는 관리자가 목적지 네트워크와 Next Hop(넥스트 홉, 다음 전달 장치)을 명시하는 경로 설정이다. 실습 노트에는 /etc/netplan/octavia.yaml과 ip route 결과가 남아 있다.

아래 YAML은 당시 기록의 구성 관계를 보존한 설명용 발췌다. 주소는 문서용으로 치환했다.

```yaml
network:
  version: 2
  renderer: networkd
  ethernets:
    br-ex:
      routes:
        - to: 198.51.100.0/24
          via: 192.0.2.184
```

Netplan은 Linux의 네트워크 설정을 선언적으로 작성하여 선택된 백엔드에 적용하는 도구다. 실제 환경에서는 br-ex의 관리 방식, 인터페이스 유형 및 기존 구성 파일을 확인해야 한다. 이 발췌만으로 기존 설정을 덮어쓰지 않는다.

당시 라우팅 출력의 관련 부분을 주소만 바꾸어 정리하면 다음과 같다.

```text
default via 192.0.2.2 dev ens32 proto static
198.51.100.0/24 via 192.0.2.184 dev br-ex proto static onlink
192.0.2.0/24 dev ens32 proto kernel scope link src 192.0.2.100
```

onlink는 지정한 다음 홉을 해당 링크에서 직접 도달할 수 있는 것으로 처리하는 경로 속성이다. 기록된 정적 경로의 존재를 확인했지만, 모든 Floating IP 트래픽이 반드시 이 경로를 이용했다고 패킷 캡처로 입증한 것은 아니다.

```bash {class="copy-code"}
ip route
ip -br addr
```

실제 경로 선택을 조사하려면 대상 주소 기준 ip route get, Neutron Router·NAT 상태, 해당 네트워크 네임스페이스 또는 분산 네트워크 구현을 함께 확인한다.

## 12. Amphora 프로비저닝 의존 관계

![Amphora 프로비저닝에는 이미지·Flavor·서비스 권한과 관리 네트워크 및 인증서가 필요하다. 이미지 Active와 VM 부팅, 관리 설정 완료는 서로 다른 검증 단계다.](../../images/kt-cloud-bootcamp-20260615/amphora-provisioning-dependencies.svg)

Amphora Provider는 로드밸런서 요청을 받아 전용 VM을 준비한다. 그 과정에서 이미지, Flavor, 네트워크 및 인증서가 필요하다.

| 의존 자원 | 준비되지 않을 때 조사할 지점 |
| --- | --- |
| Glance Image | 검색 태그·가시성·소유권·이미지 상태 |
| Flavor | 사양 및 사용 권한, Nova 가용 자원 |
| 관리 네트워크 | 포트 할당, IP 주소, 제어 계층 접근 |
| 관리 Security Group | 필요한 관리 통신과 상태 보고 경로 |
| Keystone 역할 | 서비스 인증 및 프로젝트 권한 |
| TLS 인증서 | 파일 경로·키 사용 권한·신뢰 체인 |

이미지가 Active라도 Nova 부팅은 별도로 실패할 수 있다. VM이 부팅돼도 관리 네트워크나 TLS 연결에 문제가 있으면 HAProxy 구성이 적용되지 않을 수 있다. 각 단계에서 성공 기준을 따로 잡아야 한다.

## 13. Amphora Flavor

당시 설정 노트에는 Amphora 전용 Flavor가 다음과 같이 기록되어 있다.

```yaml
octavia_amp_flavor:
  name: "amphora"
  is_public: no
  vcpus: 1
  ram: 1024
  disk: 5
```

| 항목 | 의미 |
| --- | --- |
| is_public | 일반 프로젝트에 공개할지 여부 |
| vcpus | 가상 CPU 1개 |
| ram | 메모리 1024 MiB |
| disk | 루트 디스크 5 GiB |

Flavor(플레이버)는 VM의 자원 사양이다. 실제 서비스에서 필요한 CPU·메모리는 연결 수, 처리량, TLS 처리, 동시 연결 등의 부하 특성에 따라 달라진다. 이 교육용 값은 처리량 검증이나 운영 용량 산정 결과가 아니다.

Kolla-Ansible에서 이 변수를 지원하는 방식과 자동 등록 여부는 배포 릴리스에 따라 확인한다. 설정 파일의 값과 실제 Nova에 등록된 Flavor를 구분한다.

## 14. Glance Amphora 이미지와 태그

당시 학습 기록의 이미지 정보는 다음과 같다.

| 필드 | 당시 기록 |
| --- | --- |
| 이름 | amphora |
| 소유 프로젝트 | service |
| 상태 | Active |
| 가시성 | private |
| Disk Format | qcow2 |
| Tag | amphora |
| Architecture | x86_64 |

Image Tag(이미지 태그)는 이미지 선택에 활용할 수 있는 메타데이터다. 노트에는 Kolla의 octavia_amp_image_tag 설정을 amphora로 지정하는 내용이 기록되어 있다. 이름만 같아도 필요한 태그가 없거나 서비스 자격 증명이 이미지를 읽지 못하면 생성 요청에 문제가 생길 수 있다.

당시 노트에 남은 이미지 등록 예시는 다음과 같다. 직접 새로 빌드·등록했다는 독립 출력은 확인되지 않았으므로 예시로만 구분한다.

```bash
openstack image create amphora \
  --container-format bare \
  --disk-format qcow2 \
  --private \
  --tag amphora \
  --file amphora-x64-haproxy.qcow2 \
  --property hw_architecture='x86_64' \
  --property hw_rng_model=virtio
```

QCOW2는 가상 디스크 형식이고 bare는 별도 패키징이 없는 이미지 컨테이너 형식이다. hw_rng_model은 가상 머신 난수 장치 관련 이미지 속성이다. 이미지 등록 전 승인된 출처와 체크섬, CPU 아키텍처, 지원하는 Octavia 릴리스를 확인한다.

## 15. Amphora 이미지 제작 흐름

강의에서는 Octavia 소스와 diskimage-builder를 이용한 이미지 제작 흐름도 정리했다. diskimage-builder는 부팅 가능한 디스크 이미지에 운영체제와 필요한 요소를 구성하는 도구다.

| 단계 | 역할 |
| --- | --- |
| Octavia 소스 확보 | 이미지 제작 스크립트와 설정 확보 |
| debootstrap·qemu-utils 등 준비 | 루트 파일시스템 및 가상 디스크 처리 |
| diskimage-builder 설치 | 이미지 제작 도구 준비 |
| diskimage-create.sh 실행 | Amphora 이미지 생성 |
| Glance 등록 | 제공자가 선택할 이미지 준비 |

노트에 나온 파일명은 amphora-x64-haproxy.qcow2다. 당시 강사가 준비한 이미지를 사용할 수도 있었으므로, 개인이 이미지 제작을 처음부터 끝까지 수행하고 체크섬을 확인했다고 쓰지 않는다.

운영에서는 무작정 최신 브랜치를 받아 빌드하지 않고 배포 대상 릴리스와 일치하는 소스 및 빌드 환경을 고정한다. 이미지 교체 시 기존 Amphora와 신규 Amphora의 호환성 및 보안 업데이트 정책도 관리해야 한다.

## 16. Amphora 관리 네트워크

lb-mgmt-net은 Octavia 제어 구성 요소가 Amphora와 통신하기 위한 관리 네트워크다. 원본에 나온 주요 설정의 주소 관계만 문서용 대역으로 치환했다.

| 항목 | 기록을 치환한 값 |
| --- | --- |
| Network | lb-mgmt-net |
| Shared | false |
| Subnet | lb-mgmt-subnet |
| CIDR | 198.51.100.0/24 |
| Gateway | 198.51.100.1 |
| DHCP | 사용 |
| Allocation Pool | 198.51.100.101~199 |

위 표는 관리망 설정을 설명하기 위한 예시이며 10절의 VIP와 관리망을 동일한 실제 서브넷으로 확정하는 근거가 아니다. DHCP는 네트워크 주소 등의 설정을 자동 할당하는 프로토콜이다.

관리망이 사용자망과 분리되어 있어도 Octavia Worker와 Health Manager는 관리 네트워크에 필요한 접근 경로를 갖춰야 한다. 실제 관리망 연결 방식은 배포의 Neutron Provider 및 인터페이스 구성에 따라 달라진다.

## 17. 관리용 Security Group과 통신 방향

당시 노트에는 lb-mgmt-sec-grp의 허용 규칙 예시로 ICMP, TCP 9443, TCP 443이 남아 있다. 이 목록을 모든 환경에서 그대로 개방할 권장 규칙으로 해석하지 않는다.

| 통신 | 구분 |
| --- | --- |
| ICMP | 경로 및 응답 진단 |
| TCP 9443 | Amphora Agent 관리 API에 사용되는 기본 포트 |
| TCP 443 | HTTPS 서비스에서 일반적으로 사용하는 포트 |
| UDP 5555 | 일반적인 Amphora 상태 보고 경로의 기본 포트 |
| TCP 80 | 이번 웹 Listener 및 Member 서비스 포트 |

UDP 5555는 일반 구조에 대한 복습 항목이며 당시 해당 규칙이 실제 등록되거나 패킷이 확인된 결과가 아니다. TCP 443 역시 사용자 HTTPS와 관리 API를 동일한 서비스로 간주하지 않는다.

> [!WARNING]
> 관리 포트를 인터넷이나 모든 테넌트에 열어두지 않는다. 필요한 통신 방향과 출발지·목적지, 배포의 실제 포트 설정을 확인하여 제한한다. 관리 네트워크 접근 자체가 높은 권한의 제어 경로가 될 수 있다.

## 18. SINGLE과 ACTIVE_STANDBY

당시 구성 노트에는 octavia_loadbalancer_topology가 SINGLE로 기록되어 있다. Topology(토폴로지)는 구성 요소의 배치 및 연결 관계다.

| 기준 | SINGLE | ACTIVE_STANDBY |
| --- | --- | --- |
| 일반적인 Amphora 수 | 1개 | 2개 |
| 평상시 역할 | 단일 Amphora 처리 | Active 처리, Standby 대기 |
| 장애 대응 | 교체 등 복구 과정 필요 | 대기 측 전환을 통한 영향 감소 가능 |
| 자원 비용 | 상대적으로 적음 | 추가 VM 및 관리 자원 필요 |
| 당시 기록 | 설정 확인 | 개념 비교 |

ACTIVE_STANDBY가 무중단을 보장하는 것은 아니다. 백엔드 장애, 가용 영역 배치, 네트워크, 제어 계층 및 전환 지연도 함께 고려해야 한다.

이번에는 두 토폴로지의 실제 장애 전환 시간을 측정하거나 Amphora 장애를 의도적으로 발생시키지 않았다. 운영에서 HA(High Availability, 고가용성)를 평가하려면 통제된 장애 시험과 사용자 요청의 연속성 검증이 필요하다.

## 19. 프로비저닝 오류와 조사 범위

장애 대응 원본에는 Horizon에서 로드밸런서 객체가 보이지만 프로비저닝 상태가 오류이고 Listener 운영 상태가 오프라인인 경우가 기록되어 있다.

| 관찰 항목 | 기록된 상태 |
| --- | --- |
| LB 객체 | 존재 |
| Provisioning Status | ERROR |
| Listener Operating Status | OFFLINE |
| 확인한 조사 영역 | 역할, 이미지, 인증서, 컨테이너 설정 |

이 증상은 단순히 웹 서버 접속에 실패했다는 것과 다르다. Amphora 생성 및 설정 적용 과정이 완료되지 않았을 가능성이 있어 내부 의존 자원을 확인해야 했다.

원본에는 여러 점검 사항과 조치가 함께 정리되어 있다. 모든 오류 발생 시각과 요청 ID, 조치별 재시도 결과가 남아 있는 것은 아니므로 하나의 특정 조치가 단독으로 장애를 해결했다는 결론은 내리지 않는다.

## 20. service 프로젝트의 권한 확인

OpenStack Keystone에서 사용자·프로젝트·역할 조합은 API 권한 판단의 중요한 요소다. 당시에는 service 프로젝트 범위에서 필요한 역할을 확인하고 추가했다고 기록되어 있다.

| 역할 이름 | 당시 학습에서의 의미 |
| --- | --- |
| admin | 관리자 역할 |
| load-balancer_admin | LB 관리 권한과 관련된 역할 |
| load-balancer_member | LB 사용 및 관리 권한과 관련된 역할 |

실제 허용 작업은 배포의 정책 파일, 토큰 범위, 역할 상속 및 사용자에 따라 달라진다. 관리자라는 이름을 사용한다고 자동으로 모든 프로젝트의 모든 권한을 얻는 것이 아니다.

> [!WARNING]
> 위 목록은 당시 점검한 역할이다. 일반 사용자나 서비스 계정에 세 역할을 일괄 부여하는 운영 가이드는 아니다. 기존 역할 부여와 정책, 오류 로그를 확인한 후 필요한 범위의 최소 권한만 조정한다.

## 21. 이미지 선택 및 CLI 준비

이미지 소유 프로젝트, private 가시성, amphora 태그와 이미지 포맷을 점검했다. 서비스가 찾으려는 이미지와 실제 등록된 이미지의 조건이 일치해야 한다.

Octavia 전용 CLI 명령을 사용하기 위해 python-octaviaclient를 설치했다는 기록도 남아 있다.

```bash
pip install python-octaviaclient
```

이 명령은 당시 클라이언트 설치 기록이다. 운영에서 재현할 경우 활성 가상환경과 해당 릴리스의 패키지 제약을 확인한다. 시스템 전체 Python 환경의 의존성을 임의로 변경하지 않는다.

```bash {class="copy-code"}
openstack image list
openstack image show amphora
```

위 명령은 필요한 조회 권한이 확보된 경우 사용할 복습 예시다. 이름이 중복되면 정확한 이미지 ID를 이용한다. 태그 및 이미지 접근 조건을 확인했다고 실제 이미지 재등록이 원인 해결에 기여했다고 확정하지 않는다.

## 22. 인증서 경로 누락 발견

Octavia API 컨테이너의 실행 상태를 점검했다. 장애 대응 노트는 healthy 상태를 확인 결과 예시로 기록한다. 건강 상태가 표시되더라도 설정 파일과 참조 자원이 모두 정상이라는 보장은 없다.

당시 컨테이너의 octavia.conf에서 PEM 경로를 확인했다. PEM은 인증서 및 키 데이터를 표현하는 데 자주 사용하는 인코딩 형식이다.

```text
ca_private_key = /etc/octavia/certs/server_ca.key.pem
ca_certificate = /etc/octavia/certs/server_ca.cert.pem
server_ca = /etc/octavia/certs/server_ca.cert.pem
client_cert = /etc/octavia/certs/client.cert-and-key.pem
client_ca = /etc/octavia/certs/client_ca.cert.pem
```

이는 파일 경로만 기록한 것이며 인증서 또는 개인키 본문은 포함하지 않는다. 설정을 읽을 때는 비밀번호가 포함된 다른 항목이 출력되지 않도록 필요한 필드만 제한하여 조회한다.

당시 경로 존재 여부를 확인한 명령과 오류는 다음과 같다.

```bash {class="copy-code"}
docker container exec octavia_api ls /etc/octavia/certs
```

```text
ls: cannot access '/etc/octavia/certs': No such file or directory
```

> [!TROUBLESHOOT]
> 설정이 참조하는 디렉터리가 실제 컨테이너에 없다는 결함은 직접 기록되어 있다. 이 결함은 해당 프로세스의 인증서 로딩 및 관리 통신에 영향을 줄 수 있다. 다만 어떤 프로세스에서 어떤 TLS 오류가 발생했는지, 다른 권한·이미지 문제와의 인과관계는 추가 로그 대조 없이는 확정하지 않는다.

## 23. Octavia와 Amphora의 상호 TLS 인증

![관리 mTLS 개념도: Worker는 server CA로 Amphora 서버 인증서를 검증하고 Amphora는 client CA로 Worker 클라이언트 인증서를 검증한다. CA 개인키는 발급·서명용이며 사용자 HTTPS와 별개다.](../../images/kt-cloud-bootcamp-20260615/octavia-management-mtls.svg)

- **TLS(Transport Layer Security, 전송 계층 보안)**: 통신을 암호화하고 상대의 신원을 검증할 수 있게 하는 프로토콜이다.
- **mTLS(mutual TLS, 상호 TLS)**: 서버뿐 아니라 클라이언트 인증서도 검증한다.
- **CA(Certificate Authority, 인증 기관)**: 인증서에 서명하여 신뢰 관계를 구축하는 역할을 한다.

Octavia Worker와 Amphora Agent 간 제어 통신은 상호 인증 방식으로 구성된다.

| 파일 | 역할 |
| --- | --- |
| server_ca.cert.pem | 제어 측에서 Amphora 서버 인증서 검증 |
| server_ca.key.pem | Amphora 서버 인증서 발급·서명에 사용하는 CA 개인키 |
| client.cert-and-key.pem | 제어 측 클라이언트 인증서 및 개인키 |
| client_ca.cert.pem | Amphora가 제어 측 클라이언트 인증서 검증 |

개념적으로 Worker는 Amphora의 서버 인증서를 서버 CA로 확인하고, Amphora는 Worker가 제시한 클라이언트 인증서를 클라이언트 CA로 확인한다. 신뢰 검증과 TLS 협상을 통과하면 관리 요청을 전달할 수 있다.

이 인증서는 웹 사용자가 HTTPS Listener로 접속할 때 사용하는 서비스 인증서와 목적이 다르다. 서버 CA와 클라이언트 CA를 분리하면 한 종류의 인증서를 다른 역할의 인증에 악용하는 위험을 줄일 수 있다.

## 24. 당시 인증서 복사 및 재시작 조치

원본에는 호스트의 /etc/kolla/config/octavia/에서 네 개 PEM 파일의 존재를 확인하고 octavia_api 컨테이너에 필요한 디렉터리를 만든 뒤 파일을 복사했다고 기록되어 있다. 이후 octavia_api를 재시작했다.

| 당시 조치 | 관찰·목적 |
| --- | --- |
| 호스트 인증서 파일 목록 확인 | 구성 파일의 원본 위치 확인 |
| 컨테이너 인증서 디렉터리 생성 | 누락된 참조 경로 마련 |
| 네 파일 복사 | 설정 경로에 필요한 파일 배치 |
| octavia_api 재시작 | 변경된 파일을 사용하는 프로세스 재기동 |

> [!WARNING]
> 컨테이너에 인증서와 개인키를 직접 복사하는 조치는 당시 교육 환경의 문제 대응 기록이다. 운영에서 그대로 실행할 일반 복구 절차가 아니다. CA 개인키와 클라이언트 개인키는 특히 보호해야 하며, 파일 소유권·권한·필요한 프로세스 범위와 암호화 상태를 검증해야 한다. 재시작은 서비스에 영향을 줄 수 있고 컨테이너 재생성 시 수동 변경이 사라질 수도 있다.

운영에서는 Kolla-Ansible의 인증서 생성·배포 및 구성 관리 방식과 실제 마운트 설정을 검토한다. 필요한 파일만 올바른 서비스에 제공하고, 변경 승인 및 백업, 재배포 후 지속성 검증을 포함한다. TLS 검증을 끄는 방식으로 문제를 회피하지 않는다.

## 25. 장애 대응의 검증 기준

![프로비저닝 ERROR와 Listener OFFLINE, 인증서 디렉터리 누락 및 복사·재시작 조치, 별도 WEB2 성공 기록을 대조한다. 역할·이미지·관리 통신 등 다른 영향과 최초 근본 원인은 확정되지 않았다.](../../images/kt-cloud-bootcamp-20260615/octavia-error-evidence.svg)

로드밸런서 생성 실패에서는 API 객체의 상태만 보지 않고 하부 VM 생성, 관리 통신과 실제 웹 응답까지 단계별로 확인해야 한다.

| 단계 | 확인할 증거 |
| --- | --- |
| 인증 및 정책 | 요청 권한, 관련 서비스 로그 |
| 이미지 및 Flavor | 선택 조건 및 Nova 생성 결과 |
| 관리 네트워크 | 제어 계층에서 Amphora로의 연결 |
| 인증서 | 필요한 경로, 권한, 신뢰 체인 및 만료 |
| 프로비저닝 | 상태 트리, Worker 및 Nova 오류 |
| 백엔드 | Member 상태, 실제 HTTP 응답 |
| 외부 접속 | Floating IP 연결 및 사용자 관점 요청 |

> [!RESULT]
> 6월 15일 원본에는 LB 프로비저닝 오류, 인증서 경로 누락 및 복사·재시작 조치가 기록되어 있다. 별도의 성공 기록에는 weblb 구성과 Floating IP 접속 후 WEB 2 출력이 남아 있다. 최종 접속 성공은 확인되지만, 조치별 전후 로그와 통제된 재현이 부족하여 최초 장애의 단일 근본 원인을 확정하지 않는다.

이후 운영에서 같은 증상이 발생한다면 시간과 요청 ID를 맞춰 로그를 보존하고, 하나의 변경마다 상태 및 실제 접속 결과를 확인한다. 단순히 컨테이너를 반복 재시작하기보다 실패 단계에 맞춰 조치를 선택해야 한다.


## 26. Designate와 DNSaaS

로드밸런서까지 구성했다면 사용자에게 매번 IP 주소를 안내하는 대신 서비스 이름을 제공할 수 있다. DNS(Domain Name System, 도메인 이름 시스템)는 이름에 연결된 주소와 다양한 자원 정보를 조회하는 분산 시스템이다.

Designate(데지그네이트)는 OpenStack의 DNSaaS(DNS as a Service, 서비스형 DNS) 구성 요소다. Horizon이나 API를 통해 DNS Zone과 Record Set을 관리할 수 있게 한다. 이번 수업에서는 BIND9를 백엔드로 사용했다.

| 구분 | 역할 |
| --- | --- |
| Designate | DNS 자원의 생성·변경 및 관리 API |
| BIND9 | 이번 구성에서 영역 데이터를 제공하는 권한 있는 DNS 서버 |
| Resolver | 애플리케이션 대신 이름 해석을 수행하는 구성 요소 |
| Octavia | 해석된 서비스 IP로 도착한 웹 트래픽을 백엔드에 분산 |

AWS Route 53의 호스팅 영역 및 레코드 관리 기능과 비교할 수 있다. 그러나 제공 기능, 가용성, 인터넷 공개 방식과 운영 책임이 동일하지는 않다. 특히 Designate에서 영역을 만들었다고 인터넷 DNS에 자동 위임되는 것은 아니다. 이날은 실습망에서 지정한 DNS 서버를 이용하여 이름 해석을 확인하는 방식이었다.

## 27. DNS 관리와 질의 처리의 구분

![Designate API와 내부 작업이 Zone·Record Set을 관리하고 BIND9는 권한 있는 DNS 응답을 제공한다. 관리 및 질의 흐름은 개념도이며 개별 프로세스와 영역 전송은 실측하지 않았다.](../../images/kt-cloud-bootcamp-20260615/designate-control-query.svg)

Designate의 제어 계층과 DNS 서버의 질의 처리 경로는 구분된다. 사용자가 영역을 생성하면 Designate가 영역 상태를 관리하고 구성된 백엔드에 변경을 전달한다. 실제 클라이언트는 구성된 DNS 서버에서 해당 이름의 자원 레코드를 조회한다.

```text
관리 흐름:
Horizon / CLI -> Designate API -> 내부 작업 처리 -> DNS 백엔드

이름 해석 흐름:
Application -> Resolver -> DNS 서버 -> A Record 응답
```

위 흐름은 역할을 설명하는 개념도다. 백엔드로 변경을 전달하는 세부 방식은 Designate 릴리스와 서버 Pool 구성에 따라 달라진다.

| 구성 요소 | 개념적 역할 |
| --- | --- |
| Designate API | 영역과 레코드에 대한 요청 접수 |
| Central | 영역 관리 및 정책·상태 처리 |
| Worker | 백엔드 작업 실행 및 상태 확인 |
| MiniDNS | 영역 전송 등에 참여 |
| BIND9 | 권한 있는 영역의 DNS 응답 제공 |

수업 기록에는 이 구성 요소의 개별 프로세스 로그 또는 전체 영역 전송 과정까지 검증한 증거는 없다.

## 28. DNS Zone과 Record Set

- **Zone(존, 영역)**: DNS 이름 공간 중 하나의 관리 권한으로 관리하는 영역이다.
- **Record(레코드)**: 해당 이름에 관한 자원 정보다.
- **Record Set**: Designate가 같은 이름과 유형을 가진 레코드 집합을 관리하는 단위다.

아래 이름과 주소는 공개 기록을 위한 설명용 값이다. 원래 실습의 내부 도메인과 이메일은 각각 예약 예시 도메인과 예시 연락처로 바꾼다. example.net과 example.org는 예시용 이름이며 아래 실습 서비스를 실제로 제공하는 도메인이 아니다.

| 유형 | 설명용 값 | 역할 |
| --- | --- | --- |
| Zone | example.net. | 영역 관리 단위 |
| A | www.example.net. → 192.0.2.120 | IPv4 주소 |
| AAAA | www.example.net. → 2001:db8::120 | IPv6 주소 |
| CNAME | app.example.net. → www.example.net. | 다른 이름에 대한 별칭 |
| NS | ns1.example.net. | 영역을 담당하는 네임서버 |
| SOA | 영역의 관리 정보 | Serial, 갱신 관련 타이머 등 |

실제 이번 실습에서 생성한 것으로 기록된 사용자 레코드는 A 유형이다. AAAA·CNAME은 비교를 위한 개념 예시다.

FQDN(Fully Qualified Domain Name, 완전한 도메인 이름)은 DNS 계층의 루트까지 특정하는 이름이다. DNS 표현에서 이름 끝의 점은 루트 레이블을 나타낸다. 끝의 점을 생략한 이름의 해석은 프로그램과 검색 도메인 설정에 따라 달라질 수 있다.

## 29. Kolla-Ansible의 Designate 활성화

당시 OpenStack 환경의 /etc/kolla/globals.yml에서 Designate 활성화, DNS 백엔드 및 인터페이스 관련 설정을 변경했다. 다음은 도메인 이름만 치환한 수업 기록의 주요 항목이다.

```yaml
enable_designate: true
designate_backend: "bind9"
designate_ns_record:
  - "ns1.example.net"
dns_interface: "{{ network_interface }}"
```

| 항목 | 의미 |
| --- | --- |
| enable_designate | Designate 배포 활성화 |
| designate_backend | DNS 백엔드 선택 |
| designate_ns_record | 영역에서 사용할 네임서버 이름 관련 설정 |
| dns_interface | DNS 관련 서비스 인터페이스 지정 |

이 설정은 당시 기록이며 현재 모든 Kolla-Ansible 버전의 변수 형식과 기본값을 보장하지 않는다. 네임서버 이름이 실제 주소로 해석되는 방법과 DNS 서비스가 수신하는 인터페이스 및 포트는 별도로 확인해야 한다.

## 30. Designate 관련 설정 생성 및 배포

원본에는 다음 두 명령을 사용하여 Designate 관련 설정을 생성하고 배포한 것으로 기록되어 있다. 당시 Kolla-Ansible을 사용하는 관리 호스트에서 실행한 명령이다.

```bash
kolla-ansible genconfig -i ./all-in-one --tags designate
kolla-ansible deploy -i ./all-in-one --tags designate
```

| 옵션·작업 | 의미 |
| --- | --- |
| -i ./all-in-one | 당시 사용한 인벤토리 지정 |
| genconfig | 관련 설정 파일 생성 |
| deploy | 서비스 배포 작업 실행 |
| --tags designate | 지정된 태그의 Ansible 작업 선택 |

> [!WARNING]
> 배포 명령은 실제 서비스와 설정을 변경한다. 태그 지정이 모든 의존 서비스에 대한 영향이 없음을 보장하는 것은 아니다. 운영 환경에서는 해당 릴리스의 배포 절차와 의존 관계, 변경 전 백업·점검·복구 방안을 확인한다. 이 명령에는 복사 버튼을 적용하지 않는다.

Daily Review에는 설정 및 배포 단계가 완료로 기록되어 있고 Horizon의 DNS 메뉴가 표시된 것으로 정리되어 있다. 개별 배포 작업의 전체 출력과 모든 컨테이너의 정상 상태까지 남아 있는 것은 아니다.

## 31. DNS 테스트에 사용하는 웹 서버

WEB1과 WEB2는 오전 로드밸런서 구성에서 사용한 백엔드 서버다. DNS 실습 기록에서는 nginx 설치와 웹 서비스 준비를 함께 설명한다. 이름이 해석된 후 실제 HTTP 요청까지 전송하여 확인하기 위한 구성이다.

당시 노트에 기록된 Ubuntu의 nginx 설치 명령이다.

```bash
sudo apt update
sudo apt install nginx -y
```

이 명령은 패키지 설치에 대한 수업 기록이다. 당시 서버별 설치 로그 및 설치 시각은 확인되지 않았으며, 운영 서버에 그대로 실행하는 권장 절차가 아니다.

웹 인스턴스 내부에서 서비스 상태를 확인하는 복습 예시는 다음과 같다.

```bash {class="copy-code"}
systemctl status nginx --no-pager
ss -ltn
curl -I http://127.0.0.1/
```

여기서 로컬 HTTP 응답은 웹 프로세스의 동작을 확인하는 데 유용하지만 DNS 서버나 외부 네트워크 경로까지 검증하지는 않는다.

## 32. DNS Resolver와 /etc/resolv.conf

Resolver(리졸버)는 이름 해석을 위해 DNS 질의를 처리하는 구성 요소다. Linux에서는 애플리케이션의 이름 조회가 시스템의 Name Service Switch(NSS, 이름 서비스 선택 규칙), 로컬 캐시·중계 서비스 또는 프로그램 자체의 DNS 구현을 거칠 수 있다.

당시 테스트 인스턴스에는 Designate/BIND9 서버 주소를 DNS 설정에 추가한 기록이 있다. 원본의 /etc/resolv.conf 확인 내용은 다음과 같다. 첫 번째 주소는 문서용 값으로 바꿨다.

```text
nameserver 192.0.2.100
nameserver 127.0.0.53
options edns0 trust-ad
search openstacklocal
```

| 항목 | 의미 |
| --- | --- |
| nameserver | DNS 질의 대상 서버 주소 |
| search | 짧은 이름을 해석할 때 사용할 검색 접미사 |
| edns0 | 확장 DNS 기능 관련 옵션 |
| trust-ad | DNS 응답의 AD 비트를 처리하는 방식에 관련된 옵션 |

이 파일에 두 주소가 표시된다고 두 DNS 서버에 모든 질의가 동시에 전달되거나 지정한 첫 번째 서버만 항상 사용된다고 단정할 수 없다. Resolver 구현과 실패 처리 방식, 실제 시스템 설정을 확인해야 한다. trust-ad도 DNSSEC 검증을 자동으로 수행한다는 의미는 아니다.

## 33. systemd-resolved와 로컬 DNS Stub

![일반 시스템 이름 해석은 systemd-resolved의 로컬 Stub 및 링크별 설정을 거칠 수 있고, 직접 DNS 서버를 지정한 dig 질의는 그 선택 경로를 분리해 점검한다. 실제 경로는 환경에 따라 다르며 resolver 중지·삭제는 검증하지 않았다.](../../images/kt-cloud-bootcamp-20260615/systemd-resolved-query.svg)

Ubuntu 계열에서는 systemd-resolved가 시스템 DNS 해석을 처리하는 경우가 많다. 127.0.0.53은 해당 서비스의 일반적인 로컬 Stub Resolver(스터브 리졸버) 주소다.

```text
Application
  -> 시스템 이름 해석
  -> Local DNS stub (127.0.0.53)
  -> 적절한 DNS 서버
  <- DNS 응답
```

실제 서버 선택은 링크별 DNS 설정, 검색 및 라우팅 도메인, 전역 설정 등에 따라 결정될 수 있다. /etc/resolv.conf가 systemd에서 관리하는 파일로 연결되어 있으면 수동 편집 내용이 유지되지 않을 수 있다.

테스트 VM에서 현재 해석 환경을 확인하는 복습용 읽기 명령이다.

```bash {class="copy-code"}
ls -l /etc/resolv.conf
cat /etc/resolv.conf
resolvectl status
```

resolvectl은 systemd-resolved를 사용하는 시스템의 DNS 설정과 질의 상태를 확인하거나 조작하는 도구다. 서비스가 없는 환경에서는 실행 결과가 다를 수 있다.

> [!WARNING]
> 원본에는 OpenStack 노드의 systemd-resolved를 중지·비활성화하고 /etc/resolv.conf를 삭제한 뒤 DNS 서버를 직접 작성하는 정리 예시가 있다. 이는 해당 환경의 설명용 조치이며 실제 수행 및 영속성 검증 기록은 확인되지 않는다. 운영에서 무조건 실행하면 내부 이름 해석, 패키지 다운로드 및 서비스 간 통신이 중단될 수 있다.

안전한 운영에서는 Netplan, NetworkManager, DHCP 및 systemd-resolved의 실제 관리 주체를 먼저 확인한다. 테스트 목적이라면 DNS 서버를 직접 지정한 질의를 통해 시스템 전체 설정을 바꾸지 않고도 응답을 확인할 수 있다.

## 34. Horizon에서 DNS Zone 생성

Horizon의 프로젝트 DNS 메뉴에서 Create Zone을 이용해 영역을 생성했다. 당시 노트에는 다음과 같은 설정이 기록되어 있다. 내부 도메인과 이메일은 예시 값으로 치환했다.

| 항목 | 기록을 치환한 값 |
| --- | --- |
| Name | example.net. |
| Email | admin@example.net |
| TTL | 3600초 |
| Type | Primary |

- **Primary 영역**: Designate에서 직접 영역 데이터를 관리하는 유형이다.
- **이메일**: DNS 영역의 관리 연락처에 해당하는 입력으로, 일반 사용자 로그인 계정과 동일한 개념이 아니다.
- **TTL(Time To Live, 생존 시간)**: DNS 레코드를 캐시에서 유지할 수 있는 시간과 관련된 값이다. 3600초는 1시간이다.

영역 기본 TTL과 개별 레코드의 TTL이 다르게 설정될 수 있으며 캐시의 동작은 실제 Resolver에 따라 확인해야 한다.

원본에는 Zone이 Active 상태가 된 뒤 Record Set 생성으로 진행한 내용이 남아 있다. 영역이 생성되어도 모든 DNS 서버에서 동일한 응답을 제공하는지와 외부 위임이 완료됐는지는 별도 검증한다.

## 35. A Record 생성과 대상 주소

A Record는 DNS 이름에 IPv4 주소를 연결한다. 이번 기본 DNS 실습에서는 생성한 Zone에 웹 인스턴스의 Floating IP를 가리키는 레코드를 만드는 흐름을 기록했다. 아래 주소는 예시용으로 선정한 값이며 원본에 실제 반환된 정확한 주소가 남아 있다는 뜻이 아니다.

| 항목 | 설명용 값 |
| --- | --- |
| Zone | example.net. |
| Record Set Name | www.example.net. |
| Type | A |
| Records | 192.0.2.120 |
| 대상 | 웹 인스턴스 Floating IP를 나타내는 예시 |

Designate에서 레코드 상태를 조회하는 복습용 명령 예시다. CLI 플러그인 및 접근 권한이 필요하며 문서용 이름은 실제 승인된 영역으로 바꾼다.

```bash
openstack zone list
openstack zone show example.net.
openstack recordset list example.net.
```

CLI 목록에서 영역과 레코드를 확인하는 것은 관리 상태 확인이다. 이름 해석에 사용할 DNS 서버에서 해당 레코드가 실제로 반환되는지는 별도로 확인해야 한다.

## 36. DNS 서버에 대한 직접 질의

DNS가 정상 동작하는지 확인할 때는 먼저 어떤 이름을 어느 DNS 서버에 질의했는지 명확히 한다. 당시 수업 노트에는 nslookup과 curl을 확인 명령으로 사용한 내용이 남아 있다. 아래는 실제 실습 주소를 사용하지 않는 복습용 명령이다.

```bash
nslookup www.example.net 192.0.2.100
dig @192.0.2.100 www.example.net. A
```

nslookup과 dig는 DNS 레코드를 조회하는 도구다. 직접 지정한 서버에 질의하는 방식은 로컬 Stub Resolver가 어떤 서버를 선택했는지에 대한 불확실성을 줄여준다. 명령의 DNS 포트는 기본적으로 53이며 실제 배포에서 사용하는 수신 주소와 포트를 확인해야 한다.

| 결과 | 조사 방향 |
| --- | --- |
| NOERROR와 기대 A 응답 | 해당 질의에 대한 주소 반환 확인 |
| NOERROR이나 답변 없음 | 이름 존재 여부와 요청 레코드 유형 확인 |
| NXDOMAIN | 이름·영역·레코드 생성 및 질의 대상 확인 |
| SERVFAIL | 권한 서버·백엔드·검증·영역 처리 오류 조사 |
| Timeout | DNS 수신 포트, 네트워크 경로 및 방화벽 확인 |

이 표는 DNS 오류별 진단 기준이다. 이날 각 오류가 실제로 발생했다는 기록은 아니다. 정확한 응답은 응답 코드, Answer Section, 질의 대상 서버와 시간을 함께 보존한다.

## 37. 이름 해석과 실제 HTTP 접속

기본 DNS 실습 노트에는 테스트 인스턴스에서 도메인으로 웹 접속을 확인했다고 서술되어 있고 Daily Review에는 해당 단계가 완료로 표시되어 있다. 원본에 남은 명령의 도메인만 치환하면 다음과 같다.

```bash
curl -sL http://www.example.net
```

- `-s`: 진행 표시와 오류 메시지를 조용하게 처리하는 옵션이다.
- `-L`: HTTP 리다이렉트를 따라가는 옵션이다.

HTML 본문이 나타나는지 확인하는 방법이지만 이 명령만으로 처음 응답의 HTTP 상태와 최종 주소를 모두 확인할 수 있는 것은 아니다.

> [!RESULT]
> 당시 기록에는 Designate 설정·배포, Zone과 A Record 생성, 테스트 DNS 설정 및 도메인을 통한 HTTP 응답 확인이 완료된 것으로 남아 있다. 다만 nslookup 전체 출력과 반환 IP, HTTP 응답 전문 및 상태 코드를 확인할 독립 로그는 남아 있지 않다.

복습 시에는 다음과 같이 시스템 이름 해석 결과와 HTTP 상태를 각각 확인할 수 있다. 모든 이름과 주소는 설명용이며 실제 서비스 접속을 위한 명령이 아니다.

```bash
getent ahostsv4 www.example.net
curl -sS -o /dev/null \
  -w 'status=%{http_code} remote_ip=%{remote_ip}\n' \
  http://www.example.net/
```

getent는 시스템 이름 서비스 규칙에 따른 조회 결과를 보여준다. curl의 remote_ip는 실제 연결한 상대 주소에 관한 정보이며 프록시나 리다이렉트 설정의 영향을 받을 수 있다. 정상적인 결과인지 판단하려면 기대 주소·응답 코드·서비스 본문을 함께 비교한다.

## 38. DNS 장애와 웹 접속 장애의 분리

![DNS 관리 상태·직접 질의·시스템 이름 해석·TCP 연결·HTTP 응답을 구분해 장애 범위를 좁히는 복습용 진단 절차다. 실제 발생한 장애 순서나 결과 로그는 아니다.](../../images/kt-cloud-bootcamp-20260615/dns-http-diagnostic.svg)

이름 해석과 HTTP는 서로 다른 단계다. DNS 서버에 이름을 질의해 주소를 얻었더라도 그 IP에 웹 서비스가 실행 중인지와 접근이 허용되어 있는지는 별도 문제다.

| 증상 | 우선 확인할 범위 |
| --- | --- |
| Zone 또는 레코드 생성 실패 | Designate API·권한·영역 상태 |
| 관리 화면은 Active, DNS 응답 없음 | 백엔드 반영, DNS 인터페이스, 수신 포트 |
| 직접 DNS 질의 성공, 시스템 이름 해석 실패 | Stub Resolver, 링크별 DNS·검색 도메인·캐시 |
| DNS 주소 반환 성공, TCP 연결 실패 | 대상 IP, 라우팅, Security Group, Listener |
| TCP 연결 성공, HTTP 오류 | 웹 서버, LB Pool·Member, 요청 경로 |

복습 예시로 curl의 --resolve 기능을 이용하면 특정 호스트 이름에 대한 접속 주소를 강제로 지정하여 DNS 해석 단계를 분리할 수 있다.

```bash
curl -v --resolve www.example.net:80:192.0.2.120 \
  http://www.example.net/
```

이는 해당 요청의 이름 해석을 지정하는 진단용 기능이다. 일반 사용자의 DNS 구성이나 실제 DNS 성공을 대체하지 않으며 다른 주소로 리다이렉트되는 경우에는 추가 확인이 필요하다. 운영에서 TLS 검증을 무효화하는 식으로 접속 장애를 숨기지 않는다.

## 39. 추가 과제: DNS와 Octavia 연동

![기본 DNS 실습은 웹 인스턴스 Floating IP를 가리키는 A Record의 수행 기록이고, 별도 과제는 LB Floating IP 또는 접근 가능한 VIP를 가리킨다. 당일 LB 연동 반복 접속 성공은 미확인이다.](../../images/kt-cloud-bootcamp-20260615/designate-octavia-assignment.svg)

기본 DNS 실습과 별도로, 수업 마지막에는 도메인 이름으로 Octavia 로드밸런서에 접근하도록 구성하는 과제가 제시되었다.

이번 기본 실습의 예시 영역과 과제 영역은 원본에서 서로 다른 이름이 사용되었다. 이를 example.net과 example.org로 구분해 정리한다.

| 구분 | 기본 DNS 실습 | LB 연동 과제 |
| --- | --- | --- |
| 설명용 이름 | www.example.net. | www.example.org. |
| A Record 대상 | 웹 인스턴스 Floating IP | 접근 가능한 LB Floating IP 또는 VIP |
| HTTP 처리 | 특정 웹 인스턴스 | Octavia Listener·Pool·Member |
| 6월 15일 증거 | 기본 실습 수행 기록 | 목표 및 확인 절차 안내 |

```text
과제 목표:
Client -> DNS query: www.example.org.
       <- LB address: 192.0.2.170

Client -> LB Floating IP / VIP -> Listener -> Pool
                              -> WEB1 또는 WEB2
```

DNS는 서비스 이름을 로드밸런서 접속 주소로 해석한다. 실제 부하 분산은 Octavia가 수행한다. A Record에 두 웹 서버 주소를 직접 넣는 DNS 기반 분산 방식과는 다른 구성이다.

과제에서는 별도 테스트 VM의 DNS 서버를 교육용 DNS 서버로 지정하고 이름 해석과 여러 번의 HTTP 응답을 확인할 계획이었다.

> [!NOTE]
> 6월 15일에는 IP를 통한 Octavia WEB 2 응답과 기본 DNS 실습 기록이 확인된다. 두 서비스를 연결한 과제의 반복 접속 성공 및 WEB1/WEB2 응답 교대는 이날 독립적으로 완료가 확인된 결과가 아니다. 이후 수업에서 확인할 범위와 구분한다.

## 40. 추가 과제: Cinder 저장 공간 확장

![신규 80GB 디스크를 LVM PV·VG·LV로 구성해 Cinder 백엔드에서 WEB1·WEB2에 각각 1GB 빈 볼륨을 제공하는 과제 목표다. 실제 초기화·부착·게스트 장치 인식 결과는 당일 미확인이다.](../../images/kt-cloud-bootcamp-20260615/cinder-lvm-expansion-assignment.svg)

또 다른 과제는 OpenStack 환경에 신규 디스크 80GB(원본 표기)를 추가하고 LVM을 사용하여 Cinder 볼륨 백엔드를 준비하는 것이다. WEB1과 WEB2에 각각 1GB 빈 볼륨을 부착하는 목표가 포함되었다.

LVM(Logical Volume Manager, 논리 볼륨 관리자)은 물리 저장장치를 논리적으로 구성하여 볼륨 용량을 관리할 수 있게 한다.

| 구성 요소 | 역할 |
| --- | --- |
| Physical Volume | LVM에 편입한 물리 장치 또는 파티션 |
| Volume Group | 물리 볼륨으로 구성한 저장 공간 집합 |
| Logical Volume | 그룹에서 할당한 논리 블록 장치 |
| Cinder Volume | OpenStack API로 관리하는 블록 스토리지 자원 |
| Nova Attachment | 볼륨과 인스턴스의 연결 관계 |

Cinder의 LVM 백엔드는 논리 볼륨을 이용해 저장 공간을 제공할 수 있다. Cinder가 반드시 LVM만 사용하는 것은 아니며 실제 백엔드와 연결 방식은 구성에 따라 달라진다.

| 과제 단계 | 6월 15일 기록 범위 |
| --- | --- |
| OpenStack 중지 및 신규 디스크 추가 | 안내 |
| LVM 설치 및 전용 저장 공간 구성 | 안내 |
| Cinder 설정 확인 및 재구성 | 안내 |
| WEB1·WEB2 각각 1GB 볼륨 생성·연결 | 목표 |
| Guest OS에서 장치 인식 | 검증 예정 |
| 파티션·포맷·마운트 | 필요한 경우 수행할 후속 절차 |

> [!WARNING]
> 디스크 초기화와 LVM 구성은 기존 데이터에 영향을 줄 수 있다. 실제 장치 식별자, 크기, 파일시스템 서명, 마운트 상태 및 기존 Volume Group을 확인하기 전에는 장치 초기화나 포맷을 수행하지 않는다. 운영에서는 서비스 중지·재구성 영향 및 데이터 백업과 복구 방안도 필요하다.

## 41. Cinder 과제의 확인 기준

OpenStack 호스트에서 저장장치와 LVM 현황을 확인하는 복습용 조회 예시다. 필요한 권한이 있는 환경에서만 실행한다.

```bash {class="copy-code"}
lsblk -f
sudo vgs
sudo lvs
```

인증된 OpenStack CLI에서는 볼륨과 인스턴스 상태를 대조한다.

```bash {class="copy-code"}
openstack volume list
openstack server list
```

이후 각 웹 인스턴스에 접속하여 lsblk 등으로 새 장치를 확인하는 것이 과제의 검증 목표다. 제어 계층에서 볼륨 상태가 in-use라는 사실과 운영체제에서 블록 장치를 인식한 사실, 파일시스템에서 실제로 사용할 수 있는 상태는 서로 다르다.

6월 12일에는 별도 1 GiB 볼륨을 연결하고 장치 인식까지 확인한 기록이 있다. 그러나 그것을 6월 15일의 80GB 신규 디스크 과제와 WEB1/WEB2의 추가 볼륨 부착 성공으로 소급하지 않는다. 이번 과제의 완료 결과는 당일 자료에서 확인되지 않는다.

## 42. 프로젝트 활동과 다음 수업 예고

오후 프로젝트 시간에는 멘토에게 프로젝트를 설명할 3~4장 정도의 발표자료를 준비하도록 안내받았다. 자료에는 해결할 문제, 서비스 및 인프라 구성 방향, 팀 역할과 협업 방식, 앞으로의 계획을 담는 것이 목표였다.

이날 원본은 준비할 항목을 안내한 기록이다. 실제 발표자료의 완성, 멘토의 검토 결과 및 이후 팀 프로젝트의 최종 구현 성과와 구분한다.

수요일부터는 기존 Docker Swarm 환경에서 GitLab과 Ansible을 사용하는 CI/CD 실습을 진행할 예정이었다. 클라우드 자원 구성에서 애플리케이션 변경을 자동으로 빌드하고 배포하는 과정으로 학습 범위가 확장되는 지점이다. 6월 15일에 GitLab Runner 등록과 파이프라인 배포까지 완료했다는 의미는 아니다.

## 43. 6월 15일 전체 학습 결과

| 학습 영역 | 당일 기록에서 확인한 범위 |
| --- | --- |
| Octavia | LB·Listener·Pool·Member·Health Monitor 구성 |
| 외부 웹 접속 | Floating IP로 WEB 2 표시 확인 |
| Amphora | 이미지·Flavor·관리망·토폴로지 학습 및 설정 기록 |
| 장애 대응 | ERROR/OFFLINE, 인증서 경로 누락, 역할·이미지 점검과 복사·재시작 |
| 장애 근본 원인 | 조치별 독립 로그 부족으로 미확정 |
| Designate | 설정·배포 및 Zone·A Record 생성 기록 |
| DNS·HTTP 확인 | Daily 완료 기록, 상세 질의·HTTP 원시 출력 미확인 |
| DNS와 LB의 최종 연동 | 추가 과제, 이날 반복 접속 성공 미확인 |
| Cinder 신규 디스크 | 80GB 추가 및 두 WEB VM 볼륨 부착 과제 |
| 프로젝트·CI/CD | 준비 사항 및 다음 수업 안내 |

이날은 하나의 VM을 사용하는 환경에서 여러 웹 서버를 로드밸런서로 연결하고, DNS 이름을 접속 경로에 연결하는 구조까지 학습했다. 서비스 객체 생성, 하부 자원 준비, DNS 응답, 실제 웹 응답은 각각 다른 검증 기준을 갖는다. 특히 관리 API의 상태만으로 실제 사용자 요청이 성공한다고 판단하지 않는 점이 중요하다.

## 참고 자료

- [Octavia 기본 로드밸런싱 실습 가이드](https://docs.openstack.org/octavia/2026.1/user/guides/basic-cookbook.html)
- [Octavia 운영 유지관리 및 상태 모니터링](https://docs.openstack.org/octavia/2026.1/admin/guides/operator-maintenance.html)
- [Octavia 인증서 구성 가이드](https://docs.openstack.org/octavia/2026.1/admin/guides/certificates.html)
- [Kolla-Ansible Octavia Provider 구성](https://docs.openstack.org/kolla-ansible/2026.1/reference/networking/octavia.html)
- [OpenStack Designate 공식 문서](https://docs.openstack.org/designate/2026.1/index.html)
- [Designate BIND9 백엔드](https://docs.openstack.org/designate/2026.1/admin/backends/bind9.html)
- [Kolla-Ansible Designate 구성 가이드](https://docs.openstack.org/kolla-ansible/2026.1/reference/networking/designate-guide.html)
- [systemd-resolved 공식 매뉴얼](https://www.freedesktop.org/software/systemd/man/latest/systemd-resolved.service.html)
