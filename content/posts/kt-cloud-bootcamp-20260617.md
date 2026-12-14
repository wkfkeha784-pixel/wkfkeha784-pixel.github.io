---
title: "06.17 - OpenStack LB·DNS 연동 및 GitLab CE·Runner 구성"
date: 2026-12-06
draft: false
record_period: "학습일 2026.06.17"
description: "OpenStack Octavia와 Designate를 연결한 최종 웹 접속 실습, GitLab CE 및 Runner를 이용한 CI/CD 준비 학습기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 6주차"]
record_type: "daily"
study_date: "2026-06-17"
tags: ["KT Cloud Bootcamp", "OpenStack", "Octavia", "Designate", "DNS", "GitLab", "Git", "CI/CD", "Docker Swarm"]
---

6월 15일에는 OpenStack에서 Octavia 로드밸런서와 Designate DNS 서비스를 각각 구성했다. 6월 16일에는 팀 프로젝트 멘토링을 진행했고, 이날은 앞서 배운 두 클라우드 서비스를 연결해 도메인으로 웹 페이지에 접근하는 실습을 마무리했다.

IP는 RFC 5737 문서용 대역이며 도메인과 이메일도 설명용 값이다. 실제 실습망에 그대로 사용할 수 없다. 참고한 공식 문서의 릴리스와 당시 설치된 소프트웨어 버전은 구분한다.

[부트캠프 6주차 학습기록](../kt-cloud-bootcamp-week-06/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. OpenStack 최종 실습의 목표와 범위

6월 15일 기본 DNS 실습에서는 웹 인스턴스를 가리키는 A Record를 만들었다. 별도 과제는 DNS 이름이 로드밸런서의 접속 주소를 가리키도록 구성하는 것이었다. 이날은 두 서비스를 결합한 웹 서비스 접속을 확인하는 단계다.

| 구성 순서 | 실습 내용 |
| --- | --- |
| 웹 서버 준비 | Ubuntu 인스턴스 2대, user_data로 nginx 구성 |
| 로드밸런서 구성 | LB·HTTP Listener·Pool·Member 등록 |
| DNS 구성 | Zone과 A Record 생성 |
| 사용자 관점 확인 | 도메인으로 curl 실행, nginx 페이지 본문 확인 |



Cinder 신규 저장 공간 확장은 별도의 과제다.

## 2. DNS와 로드밸런서를 통한 웹 서비스 접근

- **LBaaS(Load Balancer as a Service, 서비스형 로드밸런서)**: 클라우드의 API를 이용해 로드밸런싱 기능을 사용하는 방식이다. OpenStack에서는 Octavia(옥타비아)가 이를 제공한다.
- **DNSaaS(DNS as a Service, 서비스형 DNS)**: DNS 영역과 레코드를 관리하는 서비스 모델이다. OpenStack에서는 Designate가 그 역할을 맡는다.

이번 실습은 DNS(Domain Name System, 도메인 이름 시스템)의 이름 해석과 LB(Load Balancer, 부하 분산기)의 트래픽 전달을 연결한 것이다.

| 구성 요소 | 역할 |
| --- | --- |
| Nova | nginx를 실행할 가상머신 관리 |
| Neutron | 네트워크, 포트, 라우팅 등 연결 기반 |
| Octavia | 대표 접속 지점과 백엔드 분산 |
| Designate | DNS 영역과 레코드 관리 |
| nginx | HTTP 요청에 대한 웹 응답 |
| Cinder | 블록 저장장치 제공, 신규 볼륨 확장은 별도 과제 |

### HTTP 프록시와 요청 경로

**Proxy**(프록시)는 통신 상대방을 대신하여 요청을 중계하는 구성 요소다. 이번 HTTP 로드밸런서는 클라이언트 앞에서 요청을 받고 내부의 웹 서버로 전달한다. 사용자는 개별 서버의 주소를 몰라도 된다. 이러한 서버 앞단의 중계 구조를 **Reverse Proxy**(리버스 프록시)라고 한다.

```text
이름 해석:
Client -> DNS resolver -> DNS 응답
       <- www.example.org. = 192.0.2.170

웹 접속:
Client -> LB 접속 주소:80
       -> HTTP Listener -> Pool
       -> web-1:80 또는 web-2:80
       <- nginx 응답
```

이는 설정에 따른 논리적 경로다. DNS 서버는 이름에 대응하는 주소를 알려줄 뿐 HTTP 요청을 웹 서버로 전달하지 않는다. 실제 분산은 로드밸런서가 담당한다.

## 3. 웹 인스턴스 2대와 user_data

Ubuntu 인스턴스 2대를 생성해 동일한 웹 서비스 역할을 갖도록 구성했다.

| 인스턴스 | 이미지 | 설명용 Member 주소 | 역할 |
| --- | --- | --- | --- |
| web-1 | Ubuntu | 203.0.113.139 | nginx |
| web-2 | Ubuntu | 203.0.113.138 | nginx |

**User Data**(유저 데이터)는 인스턴스 생성 시 전달하는 초기 구성 정보다. **cloud-init**(클라우드 이닛)이 지원되는 Linux 이미지에서는 이를 이용해 패키지 설치나 서비스 설정을 자동화할 수 있다. 일반적인 user-data 셸 스크립트는 인스턴스당 한 번 실행되며, 매 부팅마다 다시 실행되는 스크립트와는 구분한다.

### 당시 nginx 초기화 스크립트

다음은 당시 사용한 user_data 스크립트다.

```bash
#!/bin/bash

while [ 1 ]
do

ping -c 3 www.google.com

if [ $? -eq 0 ]
then
  sudo apt update -y
  sudo apt install -y nginx
  sudo systemctl start nginx
  sudo systemctl enable nginx
  echo "<h1>WEB SERVER</h1>" | sudo tee /var/www/html/index.html
  exit
else
  sleep 3
fi

done
```

부팅 직후 네트워크 준비가 끝나지 않았을 수 있으므로 외부 연결을 확인한 뒤 패키지를 설치하는 것이 의도였다. 두 웹 서버에 동일한 HTML 본문을 설정했다는 점이 이후 결과 해석에서 중요하다.

## 4. 초기화 스크립트의 동작과 한계

![user_data의 ping 재시도와 nginx 초기화, 실패 처리의 한계](../../images/kt-cloud-bootcamp-20260617/user-data-retry-boundary.svg)

| 명령 또는 구문 | 의미 |
| --- | --- |
| `#!/bin/bash` | Bash 인터프리터 지정 |
| `while [ 1 ]` | 비어 있지 않은 문자열 1의 조건이 항상 참이므로 반복 |
| `ping -c 3` | ICMP Echo 요청 3회 전송 |
| `$?` | 바로 앞 명령의 종료 상태 |
| `[ $? -eq 0 ]` | ping 종료 상태가 0인지 비교 |
| `apt update -y` | 패키지 목록 갱신 |
| `apt install -y nginx` | nginx 패키지 설치 |
| `systemctl start nginx` | 현재 nginx 서비스 시작 |
| `systemctl enable nginx` | 이후 부팅 시 서비스 활성화 설정 |
| `sudo tee` | 권한을 얻어 HTML 파일 작성 |
| `exit` | 스크립트 종료 |
| `sleep 3` | 실패 시 3초 대기 후 반복 |

ICMP(Internet Control Message Protocol, 인터넷 제어 메시지 프로토콜)는 IP 네트워크의 오류 통지와 진단 등에 쓰인다. ping이 성공했다는 것은 해당 이름을 해석하고 ICMP 응답을 얻었다는 뜻이지, Ubuntu 패키지 저장소에 접속하여 설치를 완료했다는 뜻은 아니다.

**스크립트의 실패 조건**

- `while [ 1 ]`에는 시도 횟수 제한이 없다. ICMP가 차단되거나 이름 해석이 계속 실패하면 설치 단계에 도달하지 못할 수 있다.
- 이 스크립트에는 apt와 systemctl의 각 명령이 실패했을 때 중단하는 별도 조건이 없으므로 일부 명령 실패 후에도 마지막까지 진행할 수 있다.

> [!WARNING]
> 이 스크립트는 당시 교육용 구성이다. 운영에서는 실제 패키지 저장소 접근 여부, 제한된 재시도와 타임아웃, 명령별 실패 처리, 파일 작성 대상, 서비스 상태 및 로그 확인을 고려한다. 네트워크 문제를 해결하기 위해 무조건 보안 정책을 해제하지 않는다.

### 초기화 상태를 확인하는 복습 명령

cloud-init이 사용되는 각 웹 인스턴스에서 실행할 수 있는 조회 예시다.

```bash
cloud-init status --long
sudo journalctl -u cloud-final --no-pager
sudo tail -n 50 /var/log/cloud-init-output.log
```

초기화 종료 여부와 오류 기록을 먼저 확인한다. 완료 표시만 믿지 않고 nginx 상태와 실제 서비스 응답을 함께 확인해야 한다. 로그의 구성과 지원 옵션은 설치된 버전에 따라 달라질 수 있고, 로그에 사용자 데이터나 민감한 값이 포함될 수 있으므로 공개 전에 확인이 필요하다.

## 5. Horizon에서 Load Balancer 생성

Horizon(호라이즌)은 OpenStack의 웹 대시보드다. 당시 프로젝트의 네트워크 메뉴에서 로드밸런서 생성 화면으로 이동했다.

```text
프로젝트 -> 네트워크 -> 로드 밸런서 -> 로드 밸런서 생성
```

| 항목 | 실습 설정 및 예시 값 |
| --- | --- |
| 이름 | weblb |
| 선택 서브넷 | 관리망이라는 이름이 붙어 있던 서브넷 (설명용 198.51.100.0/24) |
| 관리자 업 상태 | 예 |

VIP(Virtual IP, 가상 IP)는 로드밸런서의 대표 접속 지점으로 사용되는 주소다. Octavia에서는 VIP를 위한 포트 또는 네트워크·서브넷을 지정해 로드밸런서를 생성할 수 있다.

**VIP와 관리 네트워크의 구분**

당시 선택한 서브넷 이름에는 관리망을 뜻하는 표현이 포함되어 있었다. 그러나 이름만으로 Amphora 전용 제어 네트워크의 실제 연결 구조나 VIP 포트의 최종 설정을 확인할 수는 없다. 사용자 접속용 VIP, Amphora 관리용 주소, 백엔드 주소의 역할은 별개로 이해해야 한다.

| 주소 구분 | 역할 |
| --- | --- |
| VIP | 로드밸런서 서비스 접속의 대표 주소 |
| Floating IP | 접근 가능한 외부 네트워크 주소를 내부 서비스 주소에 연결할 때 사용 |
| 관리 주소 | 로드밸런서 제어·관리 통신에 사용될 수 있는 주소 |
| Member 주소 | 실제 웹 애플리케이션의 접속 대상 |

**당시 접속 주소의 확인 범위**

실습에서 LB Public IP로 부른 주소는 교육 환경의 사설 IP 대역이었다. 클라이언트가 접근하는 LB 접속 주소이며 인터넷에 공개된 공인 IP가 아니다. 해당 주소가 VIP에 연결되는 구체적인 방식은 Floating IP와 포트 설정을 확인해야 한다.

## 6. HTTP Listener와 접근 허용 범위

Listener(리스너)는 로드밸런서가 클라이언트 연결을 받을 프로토콜과 포트를 정하는 구성 객체다.

| 항목 | 당시 설정 |
| --- | --- |
| 프로토콜 | HTTP |
| 포트 | 80 |
| Allowed CIDRs | 0.0.0.0/0 |
| 관리자 업 상태 | 예 |

**CIDR**(Classless Inter-Domain Routing, 클래스 없는 주소 범위 표기)은 IP 주소의 네트워크 범위를 표현하는 방법이다. `0.0.0.0/0`은 모든 IPv4 주소 범위에 해당한다. 해당 Listener의 허용 범위를 넓게 설정한 것이며 라우팅, Security Group 및 상위 방화벽의 조건까지 사라지는 것은 아니다.

HTTP 80번 Listener를 만들면 클라이언트가 해당 포트에 접근할 수 있어야 한다. 실제로 접근 가능한지 확인하려면 LB의 상태와 연결 정책, 접속 경로를 함께 확인해야 한다.

이번에는 교육 환경에서 평문 HTTP로 웹 페이지 응답을 확인했다. 운영에서는 필요한 접근 범위로 제한하고 HTTPS와 인증서 관리, 백엔드 보안 및 접근 로그를 서비스 특성에 맞게 구성해야 한다.

## 7. Pool과 분산 알고리즘

Pool(풀)은 동일한 역할을 수행하는 백엔드 서버들의 그룹이다. Listener는 요청을 받고 Pool은 어떤 Member로 트래픽을 보낼지 결정할 수 있도록 구성된다.

| 항목 | 당시 설정 |
| --- | --- |
| 분산 알고리즘 | ROUND_ROBIN |
| Session Persistence | None |
| Pool TLS Enabled | 아니오 |

**Round Robin**(라운드 로빈)은 사용 가능한 대상들을 순환하며 선택하는 방식이다. 동일한 가중치를 가진 두 서버에 순서대로 연결을 배정하는 기본 원리를 이해하기 쉽다.

| 알고리즘 | 선택 기준 | 고려 사항 |
| --- | --- | --- |
| ROUND_ROBIN | 대상을 순환하여 선택 | 연결의 처리 시간과 실제 부하가 다를 수 있음 |
| LEAST_CONNECTIONS | 현재 연결 수가 적은 쪽을 우선 | 연결 수가 CPU·메모리 부하와 반드시 비례하지 않음 |
| SOURCE_IP | 출발지 주소를 기반으로 선택 | 여러 사용자가 NAT 주소를 공유하면 편중 가능 |

**Session Persistence**(세션 지속성)는 관련 요청을 특정 백엔드로 유지하는 설정이다. 이번에는 이를 별도로 설정하지 않았다. 분산 알고리즘 및 세션 지속성의 실제 지원 범위는 로드밸런서 제공자와 프로토콜에 따라 달라질 수 있다.

**분산 결과의 해석**

순환 분산을 설정했다고 해서 관찰한 모든 HTTP 요청이 반드시 web-1, web-2 순서로 번갈아 응답한다고 단정할 수 없다. 연결 재사용, 서버 상태, 가중치와 구현의 영향을 받는다.

## 8. Pool Member 등록과 백엔드 연결

Member(멤버)는 Pool에 등록된 실제 서비스 대상이다. Member의 주소와 포트는 로드밸런서가 백엔드 연결을 생성할 때 사용된다.

| Member | 설명용 주소 | 서비스 포트 | 가중치 |
| --- | --- | --- | --- |
| web-1 | 203.0.113.139 | 80 | 1 |
| web-2 | 203.0.113.138 | 80 | 1 |

두 Member의 가중치를 같게 설정했고 각 nginx가 HTTP 80번 포트를 사용하도록 구성했다. Listener 포트와 Member 포트는 서로 다른 역할이므로 반드시 같을 필요는 없다. 이번에는 둘 다 80번으로 설정했다.

백엔드 인스턴스의 Security Group(시큐리티 그룹, 가상 네트워크 접근 제어 규칙)은 LB에서 해당 서비스 포트로 연결할 수 있도록 설정되어 있어야 한다. Member 목록에 이름과 주소를 등록하는 것만으로 실제 연결이 보장되지는 않는다.

**Health Monitor**(헬스 모니터, 백엔드 상태 검사 설정)는 연결 가능 여부 또는 애플리케이션 응답 등을 검사하여 사용 가능한 대상을 판단하는 데 사용된다. 공식 Octavia HTTP 실습 가이드에서도 백엔드 상태 검사를 구성하는 예를 권장한다.

> [!NOTE]
> Member 2대를 등록하고 HTTP 접속을 확인했다. Health Monitor의 설정과 검사 방식, Member 상태 변화 및 장애 시 자동 제외는 해당 로드밸런서에서 별도로 점검해야 한다.

## 9. Designate DNS Zone 생성

Zone(존, DNS 관리 영역)은 관리하는 DNS 이름 공간의 일부다. Horizon의 DNS 메뉴에서 영역을 만들고 해당 영역에 서비스 이름과 주소의 관계를 등록했다.

```text
프로젝트 -> DNS -> 존 -> Create Zone
```

| 항목 | 실습 설정 및 예시 값 |
| --- | --- |
| Zone 이름 | example.org. |
| Email Address | hostmaster@example.org |
| 상태 | Active로 기록 |

FQDN(Fully Qualified Domain Name, 완전한 도메인 이름)은 DNS 계층의 전체 이름을 나타낸다. `example.org.`와 `www.example.org.`처럼 끝의 점은 DNS 루트까지 포함한 절대 이름이라는 표시다. Designate에서는 FQDN으로 레코드 이름을 입력할 때 마지막 점을 누락하면 영역 이름이 다시 덧붙는 등 의도와 다른 이름이 만들어질 수 있다.

DNS Zone의 관리 상태와 실제 질의 결과는 구분해야 한다. 영역 생성이 완료되어도 클라이언트의 DNS 설정이 해당 영역을 조회할 수 있도록 구성되어 있는지 확인해야 한다.

## 10. A Record와 LB 접속 주소 연결

- **Record Set(레코드 세트)**: 하나의 이름과 타입을 공유하는 DNS 레코드를 관리하는 단위다.
- **A Record(에이 레코드)**: 이름을 IPv4 주소로 매핑한다.

이번에는 웹 서버 두 대의 주소를 레코드에 직접 넣지 않고 LB의 접속 주소를 가리키도록 구성했다.

| 항목 | 당시 설정 또는 설명용 값 |
| --- | --- |
| 타입 | A |
| 이름 | www.example.org. |
| 설명 | 로드밸런서와의 연결 |
| TTL | 3600초 |
| 레코드 데이터 | 192.0.2.170 |

**TTL**(Time To Live, 캐시 유지 시간)은 DNS 응답을 재사용할 수 있는 시간에 관한 값이다. 3600초는 한 시간이다. 레코드 변경 시 기존에 캐시된 응답은 남은 TTL 및 Resolver의 정책에 따라 일정 기간 사용될 수 있으므로 즉시 모든 클라이언트에서 새 주소로 바뀐다고 가정하지 않는다.

| 방식 | DNS가 가리키는 대상 | 분산·연결 담당 |
| --- | --- | --- |
| 개별 웹 서버 주소 | 특정 서버 IPv4 | 클라이언트가 서버에 직접 접속 |
| 여러 A Record | 여러 서버 IPv4 | 클라이언트·Resolver의 주소 선택 및 캐시 영향 |
| 이번 DNS와 LB 연동 | 대표 LB 접속 주소 | LB가 Pool Member 선택 |

**CNAME**(Canonical Name, 정규 이름 레코드)은 다른 DNS 이름을 가리키는 레코드다. A Record와 같이 IP 주소를 직접 기록하는 타입은 아니다. 이번 실습에서는 설명용 서비스 이름을 A Record로 매핑했다.

DNS 이름과 레코드 데이터는 설명용 값이다. 6월 15일 과제와 같은 예시 도메인을 사용했지만 실제 자원과 주소가 동일하다는 뜻은 아니다.

## 11. 도메인을 통한 최종 웹 응답 확인

![6월 17일 DNS와 LB 연동 경로 및 동일 HTML 응답의 검증 한계](../../images/kt-cloud-bootcamp-20260617/dns-lb-response-evidence.svg)

테스트 환경에서 도메인으로 HTTP 요청을 전송했다. curl은 URL을 이용하여 데이터를 주고받는 명령줄 도구다. 당시 사용한 명령의 도메인만 설명용 이름으로 변경했다.

```bash
curl http://www.example.org
```

도메인으로 접속했을 때 확인한 응답 본문은 다음과 같다.

```text
<h1>WEB SERVER</h1>
```

> [!RESULT]
> LB와 DNS 레코드를 구성한 뒤 도메인으로 nginx의 HTML 응답을 확인했다. 6월 15일에 제시된 DNS와 LB 연동 과제의 접속 확인에 해당한다.

**응답 확인과 분산 검증의 차이**

두 서버에 동일한 페이지를 작성했으므로 응답 본문만으로 어느 서버가 요청을 처리했는지 식별할 수 없다. 두 서버가 모두 트래픽을 처리했는지 확인하려면 서버별 응답이나 접근 로그를 비교해야 한다.

| 검증 대상 | 이날 확인 범위 |
| --- | --- |
| LB 구성과 DNS 레코드 | 구성 완료 |
| 도메인 HTTP 응답 | HTML 본문 확인 |
| HTTP 상태 코드와 원격 IP | 상세 접속 점검 항목 |
| 두 Member의 응답 교대 | 백엔드별 응답 식별 필요 |
| 한 서버 장애 시 서비스 유지 | 별도의 장애 전환 시험 필요 |

복습 시에는 서버별 식별 정보를 응답 본문이나 별도 진단 헤더에 추가하거나, 각 서버의 접근 로그와 요청 식별자를 대조하여 백엔드별 처리 여부를 확인할 수 있다. 이는 실제 부하 분산을 검증하기 위한 후속 방법이며 당시 실행한 결과가 아니다.

## 12. 장애 점검 순서와 OpenStack 실습 정리

아래는 LB·DNS·웹 서버·네트워크별 점검 방법을 정리한 복습 절차다.

### DNS와 HTTP 연결 분리

테스트 클라이언트에서 이름 해석과 실제 접속 주소를 따로 확인한다.

```bash
nslookup www.example.org
dig www.example.org A
curl -sS -o /dev/null \
  -w 'status=%{http_code} remote_ip=%{remote_ip}\n' \
  http://www.example.org/
```

DNS 결과가 기대하는 LB 접속 주소인지 확인한다. curl의 remote_ip는 실제 연결한 상대 주소 정보이며 프록시 등의 설정에 영향을 받을 수 있다. 위 명령에서 이름과 주소는 설명용으로, 실제 교육 환경에 맞게 변경해야 한다.

DNS 문제와 이후 HTTP 연결 문제를 분리할 때는 복습용으로 다음과 같이 이름에 대한 접속 주소를 직접 지정할 수 있다.

```bash
curl -v --resolve www.example.org:80:192.0.2.170 \
  http://www.example.org/
```

이 방법은 지정된 이름·포트의 일반 DNS 조회를 우회하여 특정 IP로 연결하는 진단이다. 정상 DNS 응답이 확인되었다는 증거로 쓰지는 않는다.

### LB와 웹 서버의 상태 확인

| 증상 또는 조건 | 우선 확인할 범위 |
| --- | --- |
| 이름을 해석하지 못함 | DNS Zone·Record, FQDN, Resolver 및 캐시 |
| DNS가 예상 주소와 다름 | 레코드 데이터, TTL 및 실제 질의 서버 |
| 주소는 맞지만 TCP 연결 실패 | LB 접속 주소/VIP, 라우팅, 보안그룹, Listener |
| 연결은 되지만 웹 응답 오류 | Pool·Member, 백엔드 nginx 및 요청 경로 |
| 간헐적 실패 또는 한 서버만 응답 | Member별 상태·응답 및 Health Monitor 설정 |

인증된 OpenStack CLI 환경에서 권한을 가진 사용자가 LB 객체의 상태를 확인하는 복습용 조회 예시다.

```bash
openstack loadbalancer show weblb
openstack loadbalancer status show weblb
```

- **Provisioning Status**(프로비저닝 상태)와 **Operating Status**(운영 상태)는 서로 다른 관찰 기준이다.
- 생성 작업이 완료된 상태만으로 최종 사용자 응답을 보장할 수 없다.

각 웹 인스턴스 내부에서는 서비스 실행 상태, 포트 및 로컬 HTTP 응답을 확인한다.

```bash
systemctl status nginx
curl http://localhost/
ss -tulnp | grep :80
```

로컬 응답이 정상이어도 LB에서 Member까지의 라우팅 또는 접근 정책이 잘못되어 있으면 외부 연결은 실패할 수 있다. 반대로 네트워크가 연결되더라도 nginx가 응답하지 않으면 정상적인 웹 서비스를 제공할 수 없다.

### AWS 서비스와 비교

| OpenStack | AWS의 유사 역할 | 공통점 |
| --- | --- | --- |
| Nova | EC2 | 가상 서버 |
| Neutron | VPC, Subnet, Route Table | 네트워크 연결 |
| Octavia | Elastic Load Balancing(ALB/NLB 등) | 로드밸런싱 |
| Designate | Route 53 | DNS 영역 및 레코드 관리 |
| Cinder | EBS | 블록 스토리지 |
| Glance | AMI 관련 이미지 기능 | 인스턴스 이미지 |

이 비교는 역할을 이해하기 위한 것이다. API, 관리 책임, 지원 프로토콜, DNS 레코드 유형 및 가용성 모델이 동일하다는 의미가 아니다. AWS에서 로드밸런서를 DNS 이름으로 연결하는 방식도 OpenStack 실습의 A Record 설정과 항상 같지는 않다.

**접속 성공과 고가용성 검증의 차이**

이번 실습의 핵심은 사용자가 개별 웹 서버 주소가 아닌 대표 서비스 이름으로 접속하도록 구성한 것이다. 앞단의 LB에 두 Member를 등록하는 것과 실제 HA(High Availability, 고가용성)를 검증하는 것은 구분해야 한다. 장애 감지와 정상 서버로의 전환, LB 자체의 가용성, 요청 실패 범위 등을 확인해야 가용성을 평가할 수 있다.

도메인 기반 웹 접속을 구성하고 응답을 확인했다.

## 13. 서비스 구성에서 DevOps 자동화로

OpenStack 실습을 마친 뒤에는 기존 Docker Swarm 환경으로 이동했다. 앞선 실습이 서비스에 필요한 인프라를 구성하고 사용자 접속을 확인하는 과정이었다면, 이후에는 애플리케이션의 변경사항을 관리하고 배포할 준비를 하는 과정이었다.

**DevOps**(데브옵스)는 Development(개발)와 Operations(운영)를 결합한 말이다. 개발과 운영 담당자가 서비스의 변경, 테스트, 배포, 운영 결과를 함께 관리하는 문화와 작업 방식이다. 특정 제품을 설치하는 것만으로 DevOps가 완성되는 것은 아니다.

수동 전달 방식에서는 개발자가 수정한 파일을 운영 담당자에게 별도로 전달하고, 운영 담당자가 서버에 접속하여 빌드와 배포를 진행할 수 있다. 작업자의 환경이나 명령이 달라지면 결과가 달라질 수 있고, 장애가 발생했을 때 어느 코드와 설정이 배포되었는지 파악하기 어려워진다.

| 관리 영역 | 관련 기술 | 목적 |
| --- | --- | --- |
| 형상관리 | Git, GitLab, GitHub | 변경 이력과 버전 관리 |
| 지속적 통합 | GitLab CI/CD, Jenkins, GitHub Actions | 변경사항의 자동 빌드·테스트 |
| 지속적 전달·배포 | CI/CD 시스템 | 검증된 변경사항의 전달·배포 |
| 컨테이너 | Docker Engine, containerd 등 | 애플리케이션 실행 환경 구성 |
| 오케스트레이션 | Docker Swarm, Kubernetes | 여러 노드의 작업 배치 및 상태 관리 |
| 인프라 자동화 | Terraform, Ansible | 자원과 시스템 설정의 일관성 확보 |
| 관측 | Prometheus, Grafana, Elastic Stack 등 | 지표·로그의 수집과 분석 |

**컨테이너 실행 계층**

Docker Engine은 컨테이너의 생성·관리와 Swarm 기능 등을 제공하는 플랫폼이다. containerd나 저수준 런타임은 컨테이너의 실제 실행 관리 계층에 관여한다. 이들을 동일한 계층의 명령어 또는 단일 제품으로 이해하지 않는다.

**인프라 구성 및 자동화 도구**

Terraform과 Ansible도 선언형과 절차형이라는 단순한 구분만으로 설명하기 어렵다. Terraform은 인프라의 목표 상태를 기술하고 변경을 계획하는 데 많이 사용한다. Ansible은 순서가 있는 작업을 실행하면서도 여러 모듈로 원하는 설정 상태를 표현할 수 있다.

### CI와 CD의 의미

- **CI(Continuous Integration, 지속적 통합)**: 작은 코드 변경을 자주 통합하고 자동화된 검사로 문제를 발견하는 방식이다.
- **CD — Continuous Delivery(지속적 전달)**: 검증된 변경사항을 배포할 수 있는 상태로 유지하며, 운영 반영에 승인 절차가 포함될 수 있다.
- **CD — Continuous Deployment(지속적 배포)**: 조건을 충족한 변경사항을 운영 환경에 자동 반영하는 방식이다.

당시 실습 시나리오는 GitLab에 코드를 보관하고 이후 빌드와 이미지 전송, Swarm 배포를 자동화하는 흐름이었다.

```text
코드 변경 관리
  -> GitLab에 변경사항 전달
  -> Pipeline 및 Job 실행
  -> 컨테이너 이미지 생성
  -> Registry에 이미지 저장
  -> Swarm 서비스 배포
```

- **Pipeline(파이프라인)**: 여러 작업을 정해진 조건과 순서로 실행하는 흐름이다.
- **Job(잡)**: Pipeline 안의 개별 작업이다.
- **Registry(레지스트리)**: 컨테이너 이미지를 저장하고 배포하는 저장소다.

이 흐름 전체가 6월 17일에 실행되었다는 뜻은 아니다. 이날은 GitLab과 자동화 실행 환경의 준비를 진행했고, 실제 CI/CD 실행과 컨테이너 배포는 다음 수업에서 다루었다.

## 14. 기존 Docker Swarm 환경과 스냅샷

![기존 Swarm Manager에 로컬 Git과 GitLab CE 및 Runner가 배치된 실습 환경](../../images/kt-cloud-bootcamp-20260617/swarm-gitlab-lab-topology.svg)

Swarm(스웜)은 Docker Engine에 포함된 클러스터 관리 기능이다. 여러 Docker 노드를 하나의 클러스터로 구성하고 Service(서비스)라는 객체로 애플리케이션의 실행 상태를 관리한다.

기존 실습 환경은 Manager 노드 1대와 Worker 노드 3대로 구성되어 있었다.

| 구성 | 당시 역할 |
| --- | --- |
| master | Swarm Manager, GitLab CE 설치 및 자동화 실행 환경 준비 |
| worker1 | Swarm Worker |
| worker2 | Swarm Worker |
| worker3 | Swarm Worker |

- **Manager(매니저)**: 클러스터의 상태와 서비스 설정을 관리하고 작업을 배치한다.
- **Worker(워커)**: 배정된 Task(태스크)를 실행하고 상태를 보고한다.

Docker Swarm의 Manager도 기본적으로 서비스 작업을 실행할 수 있으므로, Manager와 Worker의 명칭만으로 실제 실행 대상이 완전히 분리되었다고 판단하지 않는다.

기존 Swarm 환경의 Manager 노드에 GitLab을 설치했다.

Ansible을 이용한 다중 노드 설정은 후속 자동화 시나리오에 포함됐다.

### 실습 시작 전 기존 스냅샷 확인

VMware에서 Docker 및 Swarm 구성 완료 시점의 기존 스냅샷을 확인했다. Snapshot(스냅샷)은 가상머신의 특정 시점 상태를 보존하는 기능이다. 실습 중 설정 변경에 문제가 발생했을 때 이전 상태를 비교하거나 복원하는 데 사용할 수 있다.

| 확인 항목 | 목적 |
| --- | --- |
| 스냅샷의 시점 | 어떤 구성 상태가 보존되어 있는지 확인 |
| 변경 전 서비스 상태 | 문제 발생 시 비교 기준 확보 |
| 복원 영향 범위 | 이후 기록 및 데이터의 손실 가능성 검토 |

> [!NOTE]
> 실습 전에 기존 스냅샷을 확인했다.

**스냅샷의 복구 한계**

운영 환경에서는 특정 VM의 스냅샷만으로 다중 노드 서비스와 GitLab 데이터의 일관된 복구가 보장되지 않는다. 별도의 애플리케이션 백업, 복구 순서, 복원 테스트가 필요하다. 또한 Manager와 GitLab이 같은 서버의 CPU·메모리·디스크를 공유하는 실습 구성은 자원 부족과 단일 장애 지점의 영향을 받을 수 있다.

## 15. GitLab CE를 내부에 설치하는 이유

- **Git(깃)**: 분산 버전 관리 시스템이다. 개발자가 로컬 저장소에서 변경사항과 이력을 관리할 수 있다.
- **GitLab**: Git 저장소를 제공하면서 사용자·권한·이슈·코드 검토·CI/CD 등의 협업 기능을 지원하는 플랫폼이다.

- **GitLab CE(Community Edition, 커뮤니티 에디션)**: GitLab의 설치형 제품 구성을 이해하기 위해 이번 실습에서 사용한 에디션이다.
- **Self-Managed(자체 관리형)**: 조직이 운영하는 환경에 시스템을 설치하고 관리하는 방식이다.
- **SaaS(Software as a Service, 서비스형 소프트웨어)**: 서비스 제공자가 관리하는 플랫폼을 이용하는 방식이다.

| 비교 기준 | 호스팅 서비스 이용 예: GitHub.com | 자체 설치 예: GitLab CE |
| --- | --- | --- |
| 설치와 운영 | 서비스 제공자가 플랫폼 운영 | 사용자가 서버에 설치·관리 |
| 접속 위치 | 제공자가 운영하는 서비스 주소 | 자체 네트워크와 서버 주소 |
| 인증과 권한 | 서비스의 계정·조직 정책 | 자체 인스턴스의 설정·계정·권한 |
| CI/CD | GitHub Actions 등 | GitLab CI/CD 등 |
| 데이터 관리 | 서비스의 제공 조건에 따름 | 저장 위치·백업·복구를 직접 관리 |
| 유지보수 | 플랫폼 업데이트 부담이 상대적으로 적음 | 업데이트·취약점 대응·장애 복구 필요 |

이 비교는 해당 수업에서 선택한 서비스 이용 방식의 차이를 설명한 것이다. GitHub에도 자체 운영 제품이 있고 GitLab도 호스팅 서비스를 제공하므로 두 브랜드를 설치형과 외부 서비스로 고정하여 구분하지 않는다.

실습에서는 직접 GitLab을 설치하여 코드 저장소 서버의 주소와 인증을 구성하고, 이후 CI/CD 실행 환경을 연결하는 방식을 학습했다.

**자체 운영 시 관리할 조건**

내부망에 설치했다는 사실만으로 보안이 확보되는 것은 아니다.

- 접속 경로와 TLS(Transport Layer Security, 전송 계층 보안)
- 사용자 권한과 저장소 공개 범위
- 보안 업데이트와 백업
- 외부 패키지 및 이미지 다운로드 경로

외부 통신이 제한된 환경이라도 초기 설치와 업데이트를 위한 승인된 패키지 공급 경로가 필요할 수 있다.

## 16. GitLab CE Linux 패키지 설치

당시 Manager 노드에서 APT(Advanced Package Tool, Debian 계열 패키지 관리 도구)를 이용하여 GitLab CE를 설치했다. Linux 패키지 방식은 GitLab 애플리케이션과 필요한 구성 요소를 패키지로 제공하고 설정 관리 도구로 설치 상태를 구성한다.

다음은 당시 실습에서 사용한 설치 명령이다. 현재 운영 환경에는 해당 버전의 설치 절차와 요구사항을 확인한 뒤 적용한다.

### 의존 패키지 설치

Manager 노드의 Linux 셸에서 관리자 권한으로 실행했다.

```bash
sudo apt update
sudo apt install -y ca-certificates curl openssh-server tzdata perl
cd /tmp
```

| 패키지 | 역할 |
| --- | --- |
| ca-certificates | 신뢰할 수 있는 인증 기관의 인증서 제공 |
| curl | HTTP·HTTPS 등을 통한 데이터 전송 |
| openssh-server | SSH 서버 기능 제공 |
| tzdata | 시간대 데이터 |
| perl | Perl 프로그램 실행 환경 |

- `apt update`: 패키지 목록을 갱신한다.
- `apt install`: 지정된 패키지를 설치한다.
- `-y`: 설치 과정의 일부 확인 질문에 자동으로 동의하는 옵션이다.

운영 서버에서는 설치 대상과 의존성, 디스크 사용량, 기존 서비스에 미치는 영향을 검토한 뒤 실행한다.

당시 목록에는 위 패키지가 포함되어 있었지만, 현재 공식 Ubuntu 설치 문서에서 안내하는 선행 조건과 모든 지원 OS 버전의 요구사항이 동일하다는 뜻은 아니다.

### GitLab 패키지 저장소 등록

```bash
curl -LO https://packages.gitlab.com/install/repositories/gitlab/gitlab-ce/script.deb.sh
sudo bash /tmp/script.deb.sh
sudo apt install -y gitlab-ce
```

- `curl -L`: HTTP 리다이렉션을 따라간다.
- `-O`: URL의 파일명으로 응답을 저장한다.

앞서 이동한 `/tmp`에서 스크립트를 다운로드하고 관리자 권한으로 실행하여 GitLab CE 패키지 저장소를 설정하는 과정이다.

이후 `apt install -y gitlab-ce`로 GitLab 패키지를 설치했다. GitLab 공식 문서에서도 CE 패키지 저장소 등록 후 패키지 관리자로 설치하는 방법을 안내한다. 설치 전에 지원되는 운영체제·아키텍처·자원 요구사항 및 설치할 버전을 확인해야 한다.

> [!WARNING]
> 외부에서 내려받은 셸 스크립트를 관리자 권한으로 실행하면 시스템 설정과 파일을 변경할 수 있다. 신뢰할 수 있는 배포 경로와 내용, 저장소 서명 검증 설정을 확인한 뒤 실행한다.

GitLab CE를 설치한 뒤 웹 UI에서 로그인하고 프로젝트를 생성했다.

## 17. GitLab의 external_url 설정

`external_url`은 사용자가 GitLab 인스턴스에 접근하는 기준 URL을 지정하는 설정이다. GitLab은 이 주소를 바탕으로 사용자에게 보여주는 저장소 접속 링크 등을 구성한다.

Linux 패키지로 설치된 GitLab의 설정 파일은 `/etc/gitlab/gitlab.rb`다. 당시 Manager에서 이 파일을 열어 접속 주소를 변경했다.

```bash
sudo vi /etc/gitlab/gitlab.rb
```

실습에서 사용한 웹 포트는 8008번이다. 다음은 오류를 수정한 설정을 RFC 5737 문서용 주소로 표시한 예시다.

```ruby
external_url 'http://192.0.2.50:8008'
```

| 구성 | 의미 |
| --- | --- |
| http | URL Scheme, 사용자가 접근할 프로토콜 지정 |
| 192.0.2.50 | 실습 서버 주소를 대체한 설명용 IPv4 |
| 8008 | 웹 접속에 사용할 포트 |

URL(Uniform Resource Locator, 자원 위치 지정자)에는 프로토콜 등의 접근 방식과 호스트, 필요한 경우 포트 및 경로가 포함된다. 일반적인 Linux 패키지 구성에서는 외부 URL의 포트를 내장 NGINX 설정에 반영할 수 있다. 별도 리버스 프록시나 수동 설정이 존재하면 외부 포트와 내부 대기 포트가 다를 수 있다.

GitLab은 설치할 때 `EXTERNAL_URL` 환경변수로 기준 주소를 설정하거나, 설치 후 설정 파일을 수정해 반영할 수 있다. 이번 수업은 패키지 설치 후 파일을 직접 수정한 흐름이다.

**접속 주소 설정과 실제 연결 조건**

운영 환경에서는 가능한 한 DNS 이름을 이용한 HTTPS 접속을 구성한다. 주소를 설정하는 것과 DNS 등록, 인증서 발급, 방화벽 허용 및 실제 TCP 연결이 가능한 것은 별도의 조건이다.

## 18. external_url 형식 오류와 해결

![GitLab external_url의 Scheme 누락 오류와 수정 및 재확인 범위](../../images/kt-cloud-bootcamp-20260617/gitlab-external-url-recovery.svg)

### 발생한 증상

처음에는 프로토콜을 표시하지 않고 IP 주소와 포트만 입력했다. 다음은 문서용 주소를 사용한 오류 설정 예시다.

```ruby
external_url '192.0.2.50:8008'
```

다음 오류가 발생했다.

```text
bad URI (is not URI?): "192.0.2.50:8008"
URI::InvalidURIError
```

URI(Uniform Resource Identifier, 자원 식별자)는 자원을 식별하는 문자열이다. 이번 설정은 GitLab이 사용자의 웹 접근 주소로 해석할 수 있는 완전한 HTTP 또는 HTTPS URL을 요구한다. 주소와 포트만 입력했기 때문에 기대한 형태로 해석되지 않았다.

### 원인과 조치

설정에 `http://`를 추가하여 다음과 같이 수정했다.

```ruby
external_url 'http://192.0.2.50:8008'
```

이후 Manager 노드에서 설정을 반영했다.

```bash
sudo gitlab-ctl reconfigure
```

- **`gitlab-ctl`**: Linux 패키지로 설치된 GitLab의 구성 및 서비스 관리에 사용하는 명령이다.
- **`reconfigure`**: 설정 파일을 읽어 필요한 구성 파일과 서비스 설정을 반영한다.

단순한 텍스트 파일 저장과 달리 실제 운영 서비스의 구성과 실행 상태에 영향을 줄 수 있다.

| 장애 대응 단계 | 실습 내용 |
| --- | --- |
| 증상 | URL 해석 관련 오류 |
| 근거 | bad URI, URI::InvalidURIError |
| 원인 | HTTP 또는 HTTPS Scheme 누락 |
| 조치 | 올바른 URL 형식으로 수정, reconfigure 실행 |
| 후속 확인 | GitLab 로그인 화면 접근 및 로그인·프로젝트 구성 |

> [!TROUBLESHOOT]
> external_url에 프로토콜을 추가한 뒤 GitLab UI에 접속해 실습을 이어갔다.

### 복습용 점검 절차

같은 문제가 반복된다면 먼저 GitLab 설정의 주소 형식과 실제 접속 환경이 일치하는지 확인한다. URI 오류가 해결된 이후에도 접속이 되지 않으면 그때 서비스 상태와 네트워크를 조사한다.

GitLab 서버에서 실행하는 조회 예시는 다음과 같다.

```bash
sudo gitlab-ctl status
sudo ss -ltnp 'sport = :8008'
```

| 확인 대상 | 판단 기준 |
| --- | --- |
| 설정 파일 | Scheme, 서버 주소, 포트가 의도와 일치하는지 |
| GitLab 서비스 | 필요한 구성 요소가 실행 중인지 |
| 포트 | 기대하는 프로세스가 필요한 주소와 포트에서 대기하는지 |
| 접근 경로 | 클라이언트와 서버 사이에 라우팅·방화벽 문제가 없는지 |

설정 오류가 발생했다고 무조건 서비스를 재설치하거나 방화벽을 해제할 필요는 없다. 먼저 오류 메시지에 나타난 실패 경계부터 확인하는 것이 중요하다.

## 19. 초기 관리자 로그인과 비밀번호 변경

GitLab Linux 패키지의 최초 설치 과정에서는 별도 초기 자격증명을 지정하지 않았을 때 관리자 초기 비밀번호가 생성될 수 있다. 공식 Ubuntu 설치 문서는 기본 초기 관리자 계정의 비밀번호가 `/etc/gitlab/initial_root_password`에 저장된다고 설명한다.

이 파일을 확인해 GitLab 웹 UI에서 `root` 계정으로 로그인한 뒤 비밀번호를 변경했다.

**GitLab 관리자와 Linux 관리자 구분**

여기에서 GitLab의 `root`는 GitLab 인스턴스의 초기 관리자 계정이다. Linux의 root 계정과 같은 이름을 쓸 수 있지만 동일한 인증 체계나 비밀번호를 사용한다는 의미는 아니다.

| 구분 | 역할 |
| --- | --- |
| Linux 사용자 | 서버 운영체제에서 파일·프로세스·명령 접근 |
| GitLab 관리자 | GitLab 인스턴스의 사용자·프로젝트·시스템 설정 관리 |
| Git 작성자 정보 | 변경 이력의 작성자를 표시하는 메타데이터 |

초기 비밀번호 파일은 권한 있는 관리자만 확인하고, 비밀정보가 포함된 내용을 출력하거나 공유하지 않도록 주의한다.

공식 설치 문서상 초기 비밀번호 파일은 생성 후 24시간이 지난 시점의 다음 reconfigure 실행에 의해 삭제될 수 있다. 파일이 없다는 이유만으로 설치 실패라고 판단하지 않는다. 필요한 경우 권한이 있는 관리자가 공식 비밀번호 재설정 절차를 따른다.

> [!WARNING]
> 초기 비밀번호, 세션 정보, 토큰은 터미널 출력·화면 캡처·공개 원고에 포함하지 않는다. 초기 관리자 권한은 일상적인 개발 작업에 계속 사용하지 않고 별도 사용자와 필요한 권한으로 분리하는 것이 좋다.

실습 당시에는 평문 HTTP 주소를 사용했으므로 운영 환경의 안전한 로그인 절차와 구분해야 한다. HTTPS가 적용되지 않은 연결에서는 전송되는 인증 정보가 노출될 위험이 있다.

## 20. GitLab Group과 Project 생성

- **Group(그룹)**: 관련 프로젝트를 묶어 구성원과 권한을 관리할 수 있는 단위다.
- **Project(프로젝트)**: 소스 저장소와 관련 기능을 포함하는 작업 단위다.
- **Namespace(네임스페이스)**: 프로젝트 경로의 상위 이름 공간을 뜻한다.

GitLab 웹 UI에서 그룹을 만들고 그 안에 빈 프로젝트를 생성했다.

| 항목 | 실습 설정 |
| --- | --- |
| Group name | devops |
| Project name | test1 |
| 그룹 공개 범위 | Public |
| 프로젝트 공개 범위 | Public |
| README 초기화 | 선택하지 않음 |

당시 UI에서는 그룹 생성 화면에서 이름과 공개 범위를 정하고, 그룹 아래의 빈 프로젝트 생성 화면에서 프로젝트 이름을 설정했다. 메뉴 이름과 위치는 설치 버전과 설정에 따라 달라질 수 있다.

설명용 프로젝트 경로는 다음과 같다.

```text
GitLab 인스턴스
  └─ devops (Group)
       └─ test1 (Project)
```

그룹 아래에 여러 프로젝트를 만들면 관련 서비스의 저장소와 협업 구성을 한곳에서 관리할 수 있다.

### 공개 범위의 차이

| Visibility | 일반적인 의미 |
| --- | --- |
| Private | 허용된 구성원과 역할에 따라 접근 |
| Internal | 지원되는 자체 관리형 환경에서 제한을 제외한 인증 사용자에게 접근 허용 |
| Public | 인스턴스에 접근할 수 있는 비로그인 사용자도 공개 자원에 접근 가능 |

프로젝트의 공개 범위는 상위 그룹보다 넓게 설정할 수 없으며 관리자 정책에 따른 추가 제한이 있을 수 있다. Public은 인터넷에 실제로 연결되어 있는지를 뜻하는 설정이 아니라 GitLab에서 자원에 접근할 수 있는 권한 범위를 뜻한다. 반대로 사설망에 있는 Public 프로젝트라도 그 인스턴스에 연결 가능한 사용자에게 공개될 수 있다.

교육 환경에서는 Public으로 설정했다. 업무용 소스는 필요한 구성원에게만 접근을 허용하는 것을 기본으로 고려한다.

### README 초기화를 하지 않은 이유

README는 저장소의 목적과 사용 방법을 설명하는 대표 문서다. GitLab에서 README로 저장소를 초기화하면 기본 브랜치와 초기 커밋이 생성된다.

이번 실습에서는 로컬에 별도 저장소를 초기화하고 그 이력을 GitLab에 연결할 계획이었다. 따라서 원격 프로젝트를 빈 상태로 만들기 위해 README 자동 초기화 옵션을 선택하지 않았다.

이미 내용이 존재하는 원격 저장소와 별도로 초기화한 로컬 저장소는 이력이 달라질 수 있다. 이 경우 정상적인 통합 절차로 이력 차이를 확인해야 하며, 원격 파일을 삭제하거나 강제 반영하는 것으로 문제를 해결하지 않는다.

## 21. Personal Access Token과 인증 범위

**PAT**(Personal Access Token, 개인 접근 토큰)는 GitLab 사용자 계정의 권한을 바탕으로 정해진 범위의 작업을 인증하는 문자열이다. GitLab에서는 HTTPS를 통한 Git 작업이나 API 접근 등에 활용할 수 있다.

로컬 Git 저장소를 GitLab에 연결하기 위해 PAT를 생성했다. 토큰을 생성할 때 이름, 만료일 및 저장소 관련 Scope(스코프, 권한 범위)를 설정할 수 있다.

| Scope | 공식 문서상의 일반적인 역할 |
| --- | --- |
| read_repository | Git을 통한 저장소 읽기 |
| write_repository | Git을 통한 저장소 읽기·쓰기 |
| api | 계정 권한 범위 내에서 폭넓은 API 접근 |

**최소 권한과 실제 접근 조건**

저장소에 쓰기 작업이 필요한 PAT라면 해당 기능에 필요한 최소 권한만 검토한다. `write_repository`는 GitLab에서 Git을 통한 읽기와 쓰기를 허용하므로 단순 저장소 쓰기를 위해 광범위한 `api` 권한을 추가할 필요는 없다.

토큰의 권한 범위만으로 모든 저장소에 접근할 수 있는 것도 아니다. 토큰 소유자의 프로젝트 접근 권한과 브랜치 보호 정책 등 실제 요청에 적용되는 권한 조건을 함께 확인해야 한다.

**Git 인증과 전송 보안**

현재 공식 문서 기준으로 Git over HTTPS 인증 과정에서 비밀번호 입력란에 PAT를 제공할 수 있다. 당시 실습은 HTTP로 구성된 내부 교육 환경이었으며, HTTPS의 보호가 없는 상태에서는 토큰이 전송 과정에서 노출될 수 있다.

> [!NOTE]
> 위 표의 권한 설명은 공식 문서상의 Scope 기능을 비교하기 위한 것이다. 실제 사용할 권한과 만료일은 작업에 필요한 최소 범위로 설정하고 토큰을 외부에 노출하지 않는다.

**토큰 관리 시 주의사항**

- 토큰은 사용자 비밀번호에 준하여 보호한다.
- URL에 토큰을 직접 넣으면 셸 이력이나 로컬 Git 설정에 남을 수 있다.
- 필요한 경우 안전한 자격증명 관리 도구를 사용하고, 유출이 의심되면 토큰을 폐기하거나 교체하여 기존 토큰의 사용을 차단한다.

PAT는 사람 또는 사용자 계정의 접근 인증 수단이다. 이후 학습할 자동화 실행자 등록에 사용하는 인증 정보와 목적이 다르다.

## 22. 로컬 Git 저장소 초기화와 설정 오류 수정

GitLab 웹 UI에서 만든 프로젝트와 별도로 Manager 노드에서 로컬 Git 작업 폴더를 준비했다.

사용자 홈 디렉터리 아래에 `test1` 폴더를 만들고 `git init`을 실행했다. 아래 복습 예시에서는 새 작업 폴더를 만들고 이동하는 데 모두 성공한 경우에만 Git을 초기화한다.

```bash
cd ~ &&
  mkdir test1 &&
  cd test1 &&
  git init
```

이미 같은 이름의 디렉터리나 저장소가 있다면 내용을 먼저 확인한다. 이 명령은 새 실습 폴더를 만들기 위한 것이며 기존 데이터를 덮어쓰기 위한 명령이 아니다.

`git init`은 해당 디렉터리에서 Git 저장소를 초기화한다. 일반적인 작업 트리 방식에서는 `.git` 디렉터리에 객체 저장소, 참조, 설정 등 Git 이력 관리에 필요한 정보가 생성된다. 로컬 폴더에서 초기화한 것만으로 GitLab 원격 프로젝트와 자동 연결되는 것은 아니다.

### 작성자 정보 설정

Git의 `user.name`과 `user.email`은 변경 이력에 기록할 작성자 정보의 기본값이다. 실습에서는 저장소 로컬 설정을 사용했다. 이메일은 예시 값이다.

```bash
git config --local user.name "root"
git config --local user.email "student@example.org"
```

| 설정 범위 | 일반적인 적용 대상 |
| --- | --- |
| --system | 시스템 공통 설정 |
| --global | 현재 운영체제 사용자 설정 |
| --local | 현재 Git 저장소 설정 |

`--local`을 사용하면 일반적인 저장소에서는 `.git/config`에 설정을 기록한다. 다른 저장소의 작성자 설정을 임의로 변경하지 않는다.

여기서 작성자 이름으로 `root`를 설정했다는 사실만으로 Linux root 권한으로 명령을 실행했다거나 GitLab 관리자 인증을 완료했다는 뜻은 아니다. Git 작성자 메타데이터와 원격 서버의 인증·인가를 구분해야 한다.

### 실제 Git 명령어 오타

작성자 이메일을 설정하는 과정에서 `git`을 `got`으로 잘못 입력했다. 이메일은 설명용 예시다.

```bash
got config --local user.email "student@example.org"
```

Git 명령 이름의 오타를 수정해 정상 명령으로 다시 입력하고 작업을 진행했다.

```bash
git config --local user.email "student@example.org"
```

| 장애 대응 단계 | 실습 내용 |
| --- | --- |
| 증상 | Git 설정 명령 입력 실패 |
| 원인 | got으로 오타 입력 |
| 조치 | git으로 수정하여 재입력 |
| 확인 결과 | 오타 수정 후 작업 진행 |

복습 시에는 현재 저장소와 로컬 설정을 다음과 같이 확인할 수 있다.

```bash
git rev-parse --show-toplevel
git config --local --get user.name
git config --local --get user.email
git status
```

실행 경로와 저장소가 일치하는지, 작성자 설정이 의도한 범위에 적용되었는지를 확인한다. 이러한 초기 준비가 끝나면 로컬과 원격 저장소를 연결하고 변경 이력을 관리할 수 있다.


## 23. Git 인증 정보 캐시와 저장 방식

![Git 인증 정보 저장 방식과 HTTP 전송 보호의 분리](../../images/kt-cloud-bootcamp-20260617/git-credential-storage-transport.svg)

GitLab에 로컬 저장소의 변경사항을 전달하려면 원격 서버가 사용자를 인증할 수 있어야 한다. 앞서 생성한 PAT는 이러한 인증에 사용할 수 있지만, 매번 입력하는 번거로움을 줄이기 위해 Git에는 Credential Helper(크리덴셜 헬퍼, 자격증명 관리 보조 프로그램)라는 기능이 있다.

### 당시 실습에서 사용한 cache

Manager 노드의 로컬 Git 저장소 안에서 다음과 같이 설정했다.

```bash
git config --local credential.helper "cache --timeout=3600"
```

| 구성 | 의미 |
| --- | --- |
| git config | Git 설정을 조회하거나 변경 |
| --local | 현재 저장소의 설정에 기록 |
| credential.helper | 인증 정보를 관리할 보조 프로그램 지정 |
| cache | 인증 정보를 메모리에 임시 보관 |
| --timeout=3600 | 캐시 보관 시간을 3600초로 설정 |

Git의 credential-cache는 별도의 프로세스를 통해 인증 정보를 임시로 유지한다. 정상적으로 제공된 인증 정보는 이후 Git 요청에서 다시 사용될 수 있다. 3600초는 한 시간이며, 캐시 프로세스가 종료되면 그보다 먼저 정보가 사라질 수도 있다.

**캐시 유지 시간과 토큰 유효기간**

이 시간은 GitLab에서 발급한 PAT 자체의 유효기간과 다르다. 캐시가 남아 있어도 서버에서 토큰이 만료되거나 폐기되면 인증은 실패할 수 있다. 반대로 캐시에서 토큰이 사라져도 토큰이 서버에서 폐기되는 것은 아니다.

### store와 cache의 차이

처음 검토했던 방법에는 credential.helper store도 포함됐다. 실제 수업에서는 cache를 사용했다.

| 방식 | 인증 정보 보관 위치 | 특징 |
| --- | --- | --- |
| 별도 Helper 없이 직접 입력 | 입력하는 시점에 제공 | 반복 인증이 필요할 수 있음 |
| cache | 메모리 | 일정 시간 동안 재사용 |
| store | 디스크의 자격증명 파일 | 평문으로 장기간 보관될 수 있음 |
| OS 보안 저장소 연동 Helper | 운영체제의 자격증명 관리 기능 | 지원 환경과 정책에 따라 안전하게 관리 |

store는 인증 정보를 암호화하지 않은 형태로 디스크에 보관한다. 파일 접근 권한에 의존하는 방식이므로 파일이 노출되면 토큰도 노출될 수 있다. 실습처럼 단기간에 인증을 반복하는 환경에서는 cache가 불필요한 디스크 저장을 줄이는 방법이 될 수 있다.

**캐시의 보안 한계**

다만 cache도 완전한 비밀정보 보호 수단은 아니다. 사용자 계정이나 실행 중인 시스템이 침해되면 메모리의 정보가 위험해질 수 있다. 또한 Helper는 인증 정보의 보관 방법을 결정하는 기능이지 HTTP 연결을 HTTPS로 바꾸는 기능이 아니다.

> [!WARNING]
> 당시 GitLab의 접속 주소는 HTTP였다. 메모리 캐시를 사용해도 네트워크 구간에서 전송되는 인증 정보가 암호화되는 것은 아니다. 운영 환경에서는 HTTPS와 적절한 인증서 검증을 사용하고, 장기간 사용해야 하는 자격증명은 승인된 보안 저장소로 관리한다.

### 설정과 실제 적용 상태의 차이

Git은 시스템·사용자·저장소 설정에서 여러 Credential Helper를 읽을 수 있다. 특히 credential.helper는 여러 값을 가질 수 있으므로 로컬에 cache를 설정했다는 사실만으로 다른 범위의 store 설정이 모두 제거되었다고 볼 수 없다.

다음은 현재 저장소에서 Helper의 설정 출처를 확인하는 복습용 조회 명령이다.

```bash
git config --show-origin --get-all credential.helper
```

설정값에 사용자 정의 명령이나 비밀값이 포함된 경우 출력 공유에 주의한다. 저장소별 Helper 목록을 명시적으로 제한해야 한다면 기존 설정과 영향을 검토한 뒤 적용한다. 인증 정보를 직접 출력하는 명령으로 캐시 내용을 확인할 필요는 없다.

cache를 설정한 뒤 Git 작업을 진행했다. 실제 인증정보의 보관 시간과 Helper 호출 순서는 설정에 따라 달라질 수 있다.

## 24. 로컬 Git과 GitLab 원격 저장소 연결

Remote(리모트, 원격 저장소)는 로컬 Git에서 다른 Git 저장소를 참조하기 위한 설정이다. 앞선 단계에서 웹 UI로 만든 devops 그룹의 test1 프로젝트를 로컬 저장소와 연결했다.

Manager의 test1 작업 폴더에서 다음 명령으로 원격 저장소를 등록했다. 서버 IP는 문서용 예시다.

```bash
git remote add origin http://192.0.2.50:8008/devops/test1.git
```

| 구성 | 의미 |
| --- | --- |
| git remote add | 새 원격 저장소 설정 추가 |
| origin | 원격 저장소의 별칭 |
| 192.0.2.50:8008 | 설명용 GitLab 접속 주소와 포트 |
| /devops/test1.git | 그룹과 프로젝트에 대응하는 저장소 경로 |

origin은 관례적으로 많이 사용하는 이름이다. Git 자체에 고정된 서버 주소는 아니며 다른 이름의 Remote도 등록할 수 있다.

**주소 등록과 전송의 차이**

일반적인 로컬 저장소에서는 Remote 주소와 원격 브랜치 조회를 위한 설정이 Git 설정 파일에 기록된다. remote add만으로 파일이나 커밋이 전송되는 것은 아니며, 여기서는 별도 fetch 옵션도 사용하지 않았다. 즉, 연결 주소를 등록하는 단계와 서버에 실제로 접근하는 단계는 다르다.

```text
Manager 노드
  test1 작업 폴더
  └─ 로컬 Git 저장소
      └─ origin 설정

GitLab
  devops 그룹
  └─ test1 원격 프로젝트
```

이 구조에서 Git은 원격 이름 origin을 이용해 설정된 프로젝트에 접근할 수 있다. 그러나 URL, 인증 정보, 네트워크, 서버 권한이 올바른지는 실제 원격 작업의 결과로 판단해야 한다.

### 원격 주소를 확인하는 방법

다음은 복습용 조회 예시다.

```bash
git remote -v
git remote get-url --push origin
```

첫 번째 명령은 원격 이름과 접근 주소를 확인하는 데 사용하고, 두 번째 명령은 origin의 Push URL을 조회한다. 등록한 주소가 올바르더라도 네트워크 연결 및 인증에 성공했다고 판단할 수는 없다.

이미 origin이 있는 저장소라면 중복 등록부터 시도하지 않고 현재 주소를 확인한다. 주소를 변경해야 할 때는 대상 프로젝트와 기존 설정을 먼저 검토한다.

원격 URL에는 토큰이나 비밀번호를 직접 포함하지 않는다. 이러한 값이 URL에 들어가면 설정 파일이나 명령 기록에 남을 수 있기 때문이다. 출력에 인증 정보가 포함되어 있는지도 확인한 뒤 기록을 공유한다.

## 25. 작업 트리와 Staging Area, 첫 번째 커밋

Git은 파일의 현재 내용과 다음 변경 이력에 포함할 내용, 이미 저장한 이력을 구분한다.

| 영역 | 역할 |
| --- | --- |
| Working Tree(작업 트리) | 사용자가 직접 수정하는 파일 |
| Index 또는 Staging Area(스테이징 영역) | 다음 커밋에 기록할 내용을 준비 |
| Local Repository(로컬 저장소) | 커밋과 관련 객체 및 참조 관리 |
| Remote Repository(원격 저장소) | 원격 서버가 관리하는 별도 저장소 |

이 구분을 이해하면 파일을 변경한 시점, 변경을 커밋으로 저장한 시점, 원격 서버로 전달한 시점을 따로 관리할 수 있다.

### 첫 번째 파일 생성과 변경 준비

당시 실습에서는 새로 초기화한 test1 저장소에 다음과 같이 텍스트 파일을 만들었다.

```bash
echo "test1" > test1.txt
```

파일의 내용은 명령을 기준으로 다음과 같이 설명할 수 있다.

```text
test1
```

이는 파일 생성 명령에 따른 예상 내용이다.

`>`는 셸의 출력 리다이렉션이다. 대상 파일이 없다면 생성하고, 이미 존재하면 일반적인 셸 설정에서는 기존 내용을 잘라내고 새 출력을 기록한다. 따라서 새 실습 저장소가 아닌 곳에서 그대로 실행하면 기존 파일을 덮어쓸 수 있다.

이어서 다음 명령을 실행했다.

```bash
git add .
git commit -m "첫 번째 커밋"
```

`git add`는 지정한 파일의 내용을 Index에 반영한다. 점(.)을 경로로 지정하면 현재 디렉터리 아래의 대상 변경사항이 포함될 수 있다. 새로운 파일뿐 아니라 기존 파일의 변경 및 삭제도 대상이 될 수 있으며 무시 규칙 등 Git의 설정에 영향을 받는다.

`git commit`은 이 예제에서 Index에 준비한 내용을 커밋 객체로 기록한다. 메시지 옵션 `-m`은 해당 변경 이력을 설명하는 문구를 제공한다.

**Commit**(커밋)은 파일 변경 목록만을 의미하지 않는다. 커밋 객체는 프로젝트 상태를 가리키는 트리, 부모 커밋 정보(첫 커밋에는 부모가 없음), 작성자 정보 및 메시지 등의 정보를 포함한다.

```text
작업 트리의 test1.txt
  -> git add . : 다음 커밋에 포함할 내용 준비
  -> git commit : 로컬 변경 이력으로 기록
```

> [!NOTE]
> test1.txt를 생성하고 첫 번째 커밋을 만들었다.

### 커밋 전에 확인할 내용

실습에서는 작은 빈 저장소에서 git add .을 사용했다. 여러 파일이 섞인 실제 프로젝트라면 의도하지 않은 설정, 인증 정보, 로그 또는 다른 작업자의 변경까지 포함되지 않도록 확인해야 한다.

다음은 복습 시 변경사항을 먼저 검토하는 예시다. 당시 별도로 실행한 결과가 아니다.

```bash
git status
git add -- test1.txt
git diff --cached
```

특정 파일을 지정하여 추가하면 한 번에 모든 변경을 올리는 것보다 범위를 통제하기 쉽다. git diff --cached는 다음 일반 커밋에 들어갈 변경을 확인하는 데 활용한다. 이미 다른 내용이 Index에 올라가 있다면 특정 파일을 추가했다고 해서 기존 staged 내용이 자동으로 제거되는 것은 아니다.

## 26. 두 번째 변경과 커밋 이력

첫 번째 커밋을 만든 뒤 같은 파일에 새로운 내용을 추가했다. 출력 리다이렉션 연산자를 바꿔 기존 파일 내용을 유지했다.

```bash
echo "test2" >> test1.txt
git add .
git commit -m "두 번째 커밋"
```

`>>`는 파일 끝에 출력을 추가한다. 앞에서 사용한 `>`와 달리 기존 내용을 잘라내지 않는다.

| 연산자 | 동작 | 이번 실습 |
| --- | --- | --- |
| > | 파일 생성 또는 기존 내용 덮어쓰기 | test1 기록 |
| >> | 파일 끝에 추가 | test2 추가 |

명령이 의도대로 수행되었을 때 두 번째 커밋의 파일 내용은 다음과 같다.

```text
test1
test2
```

Git에서는 변경된 작업 트리의 파일을 다시 Index에 반영하고 새로운 커밋을 만들 수 있다. 두 번째 커밋은 첫 번째 커밋 이후의 상태를 기록하며, 이전 커밋을 덮어쓰는 작업이 아니다.

| 시점 | 파일 상태 | 로컬 이력 |
| --- | --- | --- |
| 파일 생성 후 | test1 한 줄 | 아직 첫 커밋 전 |
| 첫 번째 커밋 후 | test1 한 줄 | 첫 번째 커밋 |
| 내용 추가 후 | test1, test2 두 줄 | 변경사항이 작업 트리에 존재 |
| 두 번째 커밋 후 | test1, test2 두 줄 | 첫 번째와 두 번째 커밋 |

```text
첫 번째 커밋
  -> 두 번째 커밋
       ↑
       현재 브랜치의 끝
```

이것은 해당 명령 순서를 설명하는 개념적 이력이다. 실제 커밋 ID나 원격 서버의 원시 이력 출력을 복원한 것은 아니다.

### 로컬 이력을 조회하는 복습 명령

```bash
git log -2 --oneline
git show HEAD
git diff HEAD~1 HEAD -- test1.txt
```

- `git log`: 커밋 이력을 조회한다.
- `git show`: 지정한 객체나 커밋의 상세 내용을 확인하는 데 사용할 수 있다.
- `HEAD`: 일반적으로 현재 체크아웃한 브랜치의 끝을 가리킨다.
- `HEAD~1`: 그 첫 번째 부모 커밋을 가리킨다.

마지막 명령은 이전 커밋이 존재하는 환경에서 두 커밋 사이의 test1.txt 변경을 조회하는 예시다.

로컬 이력을 저장하는 작업 자체는 GitLab에 접속하지 않아도 가능하다. 서버로 전송하는 Push는 이후 별도 단계에서 수행한다.

## 27. master 브랜치 Push와 upstream 설정

![Git 작업 트리와 Index, 두 차례 커밋 및 원격 master와 upstream 관계](../../images/kt-cloud-bootcamp-20260617/git-commit-push-upstream.svg)

Push(푸시)는 로컬 Git의 객체와 참조 정보를 원격 저장소에 전달하여 원격 참조를 갱신하는 작업이다. 이번 실습에서는 앞서 등록한 origin에 master 브랜치를 전송했다.

```bash
git push -u origin master
```

| 구성 | 의미 |
| --- | --- |
| git push | 원격 참조 갱신 및 필요한 객체 전송 |
| -u | 성공적으로 Push되거나 이미 최신인 브랜치의 upstream 설정 |
| origin | 전송 대상 원격 저장소 이름 |
| master | 전송할 로컬 브랜치 이름 |

이 명령은 로컬 master 브랜치가 존재하고 GitLab에 접근 및 쓰기 권한이 있다는 조건을 전제로 한다. 아직 커밋하지 않은 작업 트리의 내용은 이 명령만으로 원격에 전송되지 않는다.

### 당시 기록에 남은 Push 성공 결과

Push 성공 메시지는 다음과 같다. 원격 URL의 IP는 문서용 예시다.

```text
To http://192.0.2.50:8008/devops/test1.git
 * [new branch]      master -> master
branch 'master' set up to track 'origin/master'.
```

> [!RESULT]
> GitLab에 master 브랜치를 Push했고 원격 브랜치 생성과 upstream 설정에 성공했다.

원격 GitLab 서버와 통신하여 master 브랜치를 새로 생성하고 추적 관계를 설정한 결과다.

GitLab 프로젝트에서 test1.txt와 두 차례 커밋 이력을 확인하면 전송 결과를 점검할 수 있다.

### upstream과 원격 추적 브랜치

**Upstream**(업스트림)은 로컬 브랜치가 비교하거나 통합할 대상으로 설정한 브랜치다. 위 명령의 `-u`는 `--set-upstream`의 짧은 형태다.

| 참조 또는 설정 | 의미 |
| --- | --- |
| master | 로컬에서 관리하는 브랜치 |
| 원격 서버의 master | GitLab 서버에 있는 브랜치 |
| origin/master | 로컬에 저장하는 원격 추적 참조 |
| master의 upstream | origin/master를 추적하도록 설정한 관계 |

```text
로컬 master
  -> Push -> GitLab 서버의 master

로컬 origin/master
  : 원격 브랜치의 마지막으로 알려진 상태

master의 upstream 설정
  -> origin/master
```

**원격 추적 브랜치의 의미**

로컬의 origin/master는 서버에 실시간으로 연결된 브랜치가 아니다. Fetch 등 원격 작업을 통해 갱신되는 로컬 참조다. upstream을 설정한 뒤에는 git status 등의 명령에서 두 브랜치의 알려진 이력 차이를 확인할 수 있고, Git 설정에 따라 원격 이름과 브랜치를 매번 입력하지 않는 작업도 가능해진다.

**자동 동기화와의 차이**

upstream 설정은 자동 Push, 자동 Pull 또는 백그라운드 동기화를 활성화하는 기능이 아니다. 로컬에 새 커밋을 만든 뒤 별도의 Push가 필요하며 서버에서 발생한 변경도 원격 정보를 갱신한 후 확인해야 한다.

다음 명령은 현재 브랜치와 추적 관계를 확인하는 복습용 조회 예시다.

```bash
git branch -vv
git status -sb
git config --local --get branch.master.remote
git config --local --get branch.master.merge
```

마지막 두 명령은 master의 upstream 설정이 일반적인 형태로 기록되었다면 각각 원격 이름과 추적할 원격 브랜치 참조를 조회한다.

## 28. main과 master의 차이, Git 작업 결과의 범위

Git의 브랜치는 특정 커밋을 가리키는 이름 있는 참조다. main과 master는 브랜치 이름이며, 두 이름 자체에 서로 다른 저장 기능이나 권한이 있는 것은 아니다. 프로젝트 정책, Git의 초기 브랜치 설정, GitLab의 기본 브랜치 설정에 따라 사용하는 이름이 달라질 수 있다.

처음 검토했던 방법과 강사의 실습 방법에는 다음과 같은 차이가 있었다.

| 구분 | 처음 검토한 방식 | 실제 수업에서 사용한 방식 |
| --- | --- | --- |
| 브랜치 | main | master |
| 예제 파일 | index.html | test1.txt |
| 인증 정보 관리 | credential.helper store | credential.helper cache |
| 전송 대상 | origin의 main | origin의 master |

두 방식에서 사용하는 Git 명령의 원리는 같다. 브랜치 명칭이 환경과 일치해야 하고 인증 정보 관리 방식은 보안 요구사항에 따라 선택해야 한다. 특히 store와 cache는 동등한 보안성을 갖는 방식으로 이해하지 않는다.

이번 실습에서는 master 브랜치를 Push했다.

복습할 때는 브랜치 이름을 추측하지 않고 현재 저장소에서 확인한다.

```bash
git branch --show-current
git status
```

현재 기본 브랜치가 main인 환경에서 수업 자료에 적힌 master 명령을 그대로 실행할 필요는 없다. 기존 이력과 원격 프로젝트의 정책에 맞추어 실제 전송 대상을 정한다.

### GitLab으로 전달하기 전후의 실패 경계

| 상황 | 우선 확인할 대상 |
| --- | --- |
| 로컬 커밋 생성 실패 | 작성자 설정, Index, 저장소 상태 |
| 원격 주소 접근 실패 | origin URL, 서버 상태, 네트워크 |
| 인증 실패 | 토큰 만료·폐기 여부, Helper 설정 |
| 권한 부족 | PAT scope, 프로젝트 역할, 브랜치 보호 정책 |
| 원격 이력과 충돌 | 로컬 및 원격 커밋 관계, 정상적인 통합 방법 |

위 표는 유사한 문제를 해결하기 위한 복습 기준이다. 이날 실제로 발생한 오류는 external_url 설정과 Git 명령어 오타였다.

원격 이력과 충돌하거나 접근이 제한되는 상황에서는 권한과 이력 관계를 확인하는 것이 먼저다. 원인을 확인하지 않고 강제 Push를 실행하거나 원격 브랜치를 삭제하지 않는다.

로컬 Git 설정, 두 차례 파일 변경과 커밋, GitLab으로 master Push 및 upstream 설정을 마쳤다. Push 성공은 자동화 파이프라인 실행과는 별개의 단계다.

## 29. GitLab Runner와 CI/CD 작업 실행 구조

앞선 실습에서는 GitLab에 프로젝트를 만들고 로컬 커밋을 전달했다. 다음 단계는 GitLab에서 정의한 작업을 실제로 실행할 환경을 구성하는 것이다.

**GitLab Runner**(깃랩 러너)는 GitLab CI/CD의 작업을 받아 실행하고 결과를 GitLab에 보고하는 프로그램이다. 코드 저장 및 작업 관리와 명령 실행을 서로 다른 역할로 이해해야 한다.

| 구성 요소 | 역할 |
| --- | --- |
| GitLab | 코드 저장소·파이프라인·작업 및 권한 관리 |
| .gitlab-ci.yml | 파이프라인의 작업·조건·명령 정의 |
| Pipeline | 관련 작업을 묶어 실행하는 흐름 |
| Job | 빌드, 테스트, 배포 등 개별 작업 |
| Runner | 실행 가능한 Job을 받아 처리하고 결과를 보고 |
| Executor | 작업을 실행할 환경을 결정 |

YAML(야믈)은 구조화된 설정 정보를 표현하는 형식이다. GitLab에서는 저장소의 `.gitlab-ci.yml`에 실행할 작업과 조건을 기술할 수 있다.

```text
GitLab: 저장소 및 Pipeline / Job 관리
    ↕ 작업 요청 및 결과 보고
GitLab Runner
    ↓ Executor
실행 환경 (호스트 셸, 컨테이너 등)
```

**Job 선택 조건**

Runner가 GitLab과 통신하여 작업을 받아오는 구조다. 모든 Job을 임의의 Runner가 실행할 수 있는 것은 아니며, 프로젝트 범위와 태그, 보호 정책, 실행 가능 상태 등의 조건에 맞아야 한다.

이번에는 Swarm Manager에 Runner를 설치하여 test1 프로젝트와 연결했다. 실제 파이프라인 정의와 Job 실행은 다음 학습 범위다.

## 30. GitLab Runner 설치와 계정 확인

GitLab CE 서버와 GitLab Runner는 별개의 소프트웨어다. 이번 교육 환경에서는 두 프로그램을 Manager에 설치했지만, 운영 환경에서는 실행 부하와 보안 요구사항에 따라 서로 다른 호스트에 배치할 수 있다.

### 당시 패키지 설치

Manager 노드에서 실행한 설치 명령이다. GitLab CE용 패키지 저장소와 Runner용 저장소를 구분한다.

```bash
curl -L "https://packages.gitlab.com/install/repositories/runner/gitlab-runner/script.deb.sh" | sudo bash
sudo apt-get install -y gitlab-runner
```

첫 번째 명령은 내려받은 저장소 설정 스크립트를 관리자 권한의 Bash로 실행한다. 두 번째 명령은 APT로 Runner 패키지를 설치한다.

> [!WARNING]
> 위 명령은 당시 교육 실습의 설치 방법이다. 현재 공식 설치 문서는 스크립트를 파일로 다운로드하고 내용을 검토한 후 실행하도록 안내한다. 실제 시스템에 적용할 때는 출처·서명 검증 설정·지원 OS·필요 자원과 버전을 확인하고 관리자 권한 실행의 영향을 검토한다.

### 버전 확인

```bash
gitlab-runner --version
```

Runner 버전을 조회해 다음 결과를 확인했다.

```text
Version: 19.0.1
Git branch: 19-0-stable
OS/Arch: linux/amd64
```

| 항목 | 의미 |
| --- | --- |
| Version | Runner 프로그램 버전 |
| Git branch | 프로그램 빌드에 기록된 소스 브랜치 |
| OS/Arch | 실행 파일의 OS와 아키텍처 |

이 Git branch는 test1 프로젝트의 master 브랜치가 아니다. Runner 버전과 GitLab CE 서버 버전은 별개다.

### Runner 전용 계정

전용 시스템 계정을 확인한 명령과 결과는 다음과 같다.

```bash
sudo cat /etc/passwd | grep runner
```

```text
gitlab-runner:x:986:978:GitLab Runner:/home/gitlab-runner:/bin/bash
```

- **UID(User Identifier, 사용자 식별 번호)**: 사용자의 식별 번호다.
- **GID(Group Identifier, 그룹 식별 번호)**: 그룹의 식별 번호다.

| 필드 | 의미 |
| --- | --- |
| gitlab-runner | 시스템 계정명 |
| x | 일반적인 shadow 비밀번호 관리 표시 |
| 986 / 978 | UID와 기본 GID |
| /home/gitlab-runner | 홈 디렉터리 |
| /bin/bash | 계정에 지정된 셸 |

공식 Linux 패키지는 기존 호환 계정을 사용하거나 gitlab-runner 계정을 만들어 Shell Job을 실행할 수 있다. 전용 계정의 존재만으로 서비스 프로세스와 Job의 실제 실행 사용자 또는 Docker 접근 권한을 모두 검증한 것은 아니다.

복습용으로 대상 계정과 그룹만 조회할 수 있다.

```bash
getent passwd gitlab-runner
id gitlab-runner
```

## 31. Project Runner 등록과 인증 토큰

![PAT와 구형 Runner 등록 토큰 및 현재 인증 토큰의 목적과 등록 경계](../../images/kt-cloud-bootcamp-20260617/runner-token-registration-boundary.svg)

Runner 설치만으로 프로젝트의 Job을 실행할 수 있는 것은 아니다. GitLab에서 해당 Runner를 사용할 수 있도록 등록하고 실행 호스트와 연결해야 한다.

### 당시 등록 기록

당시 수업에서 사용한 Runner 등록 명령의 형태다. IP는 문서용 예시다.

```text
sudo gitlab-runner register --url http://192.0.2.50:8008/ --registration-token <등록토큰>
```

이 블록은 당시 등록 구문을 설명하는 예시다. 꺾쇠괄호의 토큰 표시는 실제 토큰이 아니며 셸에서 리다이렉션 연산자로 해석될 수 있다.

| 항목 | 실습 설정 |
| --- | --- |
| GitLab instance URL | http://192.0.2.50:8008/ |
| Runner description | test1runner |
| Runner tag | build-server |
| Executor | shell |
| Project | test1 |

등록 대상 URL은 GitLab 인스턴스 주소이며, 앞서 등록한 Git 원격 저장소의 프로젝트 경로와 구분한다.

### 인증 정보의 역할

| 토큰 | 역할 |
| --- | --- |
| Personal Access Token | 사용자 권한에 따른 Git·API 접근 |
| Legacy runner registration token | 구형 흐름에서 Runner 등록 |
| Runner authentication token | Runner와 GitLab 사이의 실행자 인증 |

현재 공식 문서는 Runner authentication token을 이용한 등록을 권장한다. 먼저 GitLab UI 또는 API에서 Runner 객체를 생성하고 발급된 토큰으로 실행 호스트를 연결한다. 태그와 실행 범위 같은 서버 측 정책은 해당 Runner를 생성하거나 관리할 때 지정한다.

**구형 등록 방식의 지원 범위**

2026년 12월 6일 조회 기준 구형 등록 토큰 방식은 폐기 예정이며, 공식 등록 문서에서는 GitLab 20.0에서 제거될 예정이라고 안내한다. GitLab 17.0 이후 구형 등록이 비활성화된 인스턴스 또는 그룹에서는 등록이 거부될 수 있다. 새 인증 토큰을 구형 `--registration-token` 옵션에 전달하는 호환 등록 경로도 존재하며, 이 경우 태그 등의 일부 명령줄 옵션은 무시될 수 있다.

> [!NOTE]
> 당시 Runner 버전은 19.0.1이었으며 수업에서 다룬 구형 등록 옵션과 현재 토큰 기반 등록 구문은 구분한다. 등록 경로를 판단하려면 실제 토큰 종류와 서버 버전, 구형 등록 허용 설정을 확인해야 한다.

### 현재 권장 등록 흐름

다음은 공식 문서를 기준으로 정리한 복습용 절차다. 이날 실행한 결과를 재현했다고 보지는 않는다.

1. 대상 프로젝트의 권한을 확인한 후 Project Runner를 생성한다.
2. 태그, 태그 없는 Job 허용, 보호 정책 등 실행 범위를 검토한다.
3. 발급된 Runner 인증 토큰을 안전하게 확보한다.
4. Runner 호스트에서 대화형 등록을 실행하고 인스턴스 URL·인증 토큰·Executor를 지정한다.
5. 등록과 서비스 상태, 실제 Job 실행 결과를 각각 검증한다.

시스템 범위 Linux Runner에서 사용할 수 있는 대화형 명령은 다음과 같다. 새 등록을 추가하는 작업이므로 기존 Runner와 설정 상태를 확인한 후 수행한다.

```bash
sudo gitlab-runner register
```

현재 비대화형 등록에서는 `--token` 옵션을 사용할 수 있다. 실제 토큰을 명령 기록, 프로세스 인자, 설정 예제나 화면에 노출하지 않도록 관리한다.

> [!WARNING]
> 등록 토큰과 Runner 인증 토큰은 비밀정보다. 당시 교육 환경의 HTTP 주소는 전송 내용을 암호화하지 않는다. 운영에서는 신뢰할 수 있는 HTTPS 연결과 토큰 보호·교체 절차를 사용한다.

## 32. Shell Executor의 동작과 실행 권한

![Shell Executor의 호스트 직접 실행과 Docker Kubernetes SSH의 실행 경계 비교](../../images/kt-cloud-bootcamp-20260617/runner-executor-isolation.svg)

**Executor**(이그제큐터)는 Runner의 Job을 어떤 환경에서 실행할지 결정하는 방식이다. 당시 선택지는 여러 가지였으며 shell을 선택했다.

| Executor | 실행 환경 | 고려 사항 |
| --- | --- | --- |
| Shell | Runner 호스트의 셸 | 기존 도구 사용, 격리 제한 |
| Docker | Docker 컨테이너 | 이미지·컨테이너 정책으로 환경 구성 |
| Kubernetes | Kubernetes Pod | 클러스터 및 권한 관리 |
| SSH | SSH로 연결한 원격 호스트 | 원격 접근과 서버 권한 관리 |

Shell Executor는 Runner가 설치된 호스트에서 작업을 실행한다. 이번에는 GitLab과 Runner가 Manager에 함께 설치되어 있었으므로 해당 노드의 셸과 실행 사용자 권한을 활용하는 구성이다.

```text
GitLab -> Runner -> Shell Executor
                       ↓
              Manager 호스트의 프로세스
                       ↓
         작업 사용자에게 허용된 자원
```

**실행 환경과 격리**

호스트의 패키지, 파일 시스템 및 설정에 의존하기 때문에 환경을 만들기 쉽지만 다른 작업과의 격리가 제한적이다. 현재 공식 문서에서는 Shell Executor가 유지보수 모드이며 신규 기능 개발이 예정되지 않았다고 설명한다. 새 프로젝트에서는 적극 개발 중인 다른 Executor도 검토할 수 있다.

**Docker 접근 권한**

이후 Docker 작업에 필요한 데몬 접근은 별도 권한 문제다. Docker 소켓 또는 Docker 그룹의 접근은 호스트에 높은 권한을 부여할 수 있으므로 단순히 오류를 없애기 위해 권한을 확대해서는 안 된다.

> [!WARNING]
> Shell Executor에서는 신뢰할 수 있는 코드와 작업자만 실행하도록 한다. 전용 호스트, 프로젝트 권한, 보호된 실행 범위와 작업 격리를 고려해야 한다. Job을 실행할 때 실제 실행 사용자와 Docker 명령 접근 권한을 확인한다.

## 33. 등록 성공과 Online 상태 확인

![Runner 설치 등록 Online과 실제 Job 할당 성공 배포 검증의 단계별 경계](../../images/kt-cloud-bootcamp-20260617/runner-online-job-evidence.svg)

### 당시 터미널 및 웹 UI 기록

```text
Registering runner... succeeded
Runner registered successfully!
Configuration was saved in "/etc/gitlab-runner/config.toml"
```

TOML(Tom's Obvious, Minimal Language)은 설정 정보를 표현하는 형식이다. `config.toml`에는 서버 주소, Executor 등의 설정뿐 아니라 Runner 인증에 필요한 정보가 포함될 수 있다.

| UI 항목 | 당시 기록 |
| --- | --- |
| Runner Status | Online |
| Runner Version | 19.0.1 |
| Runner Type | Project Runner |
| Runner Tag | build-server |
| Runner IP | 192.0.2.50 (설명용) |
| Project | test1 |

> [!RESULT]
> test1 프로젝트에 Runner를 등록하고 Online 표시와 build-server 태그를 확인했다.

### 설치와 실행 검증의 차이

| 단계 | 이날 확인 범위 |
| --- | --- |
| 설치 | Runner 버전 확인 |
| 계정 | 전용 시스템 계정 확인 |
| 등록 | 등록 성공 |
| 연결 | Online 확인 |
| Job 할당 | 미검증 |
| Job 실행·성공 | 다음 수업 실습 |
| 서비스 배포 | 다음 수업 실습 |

**Online 표시의 의미**

현재 공식 GitLab 문서에서 Online은 최근 2시간 이내 서버와 접촉한 상태를 의미한다. 이는 현재 프로세스 상태나 실제 Job의 성공을 보장하지 않는다.

**Tag**(태그)는 Job에 적합한 Runner를 선택하기 위한 조건이다. Job에 여러 태그가 지정되면 일반적인 태그 매칭에서는 Runner가 그 태그를 모두 갖추어야 한다. 태그 없는 Job을 받아들일지는 별도 설정에 따른다. 프로젝트 범위, 일시 중지 상태, 보호 정책 등의 조건도 필요하다.

Runner가 Online이고 build-server 태그를 갖고 있어도 Docker 명령 실행이나 배포 권한이 확인된 것은 아니다. 실제 작업을 정의하고 실행하여 결과를 확인해야 한다.

## 34. GitLab과 Runner의 장애 점검

당일 발생한 오류는 external_url의 URI 형식 오류와 Git 명령어 오타다. 다음은 Runner 장애를 점검하기 위한 복습 절차다.

| 증상 | 확인 범위 |
| --- | --- |
| GitLab 웹 접속 불가 | external_url, 서비스, 포트, 방화벽 |
| Git Push 실패 | origin, 브랜치, 인증, 쓰기 권한 |
| Runner 등록 거부 | 인스턴스 URL, 토큰 종류, 유효성, 등록 정책 |
| Runner Offline | 시스템 서비스, 연결 경로, 최근 접촉 |
| Online인데 Job 대기 | 태그, 프로젝트 범위, 보호 정책, 실행 가능 상태 |
| Job 실행 오류 | Executor, 실행 사용자, 경로, 명령, 권한 |

Manager의 시스템 범위 Runner에 대해 서비스와 연결을 점검하는 예시다.

```bash
sudo systemctl status gitlab-runner --no-pager
sudo journalctl -u gitlab-runner -n 50 --no-pager
sudo gitlab-runner verify
```

- `systemctl status`: 시스템 서비스의 상태를 확인한다.
- `journalctl`: 관련 로그를 확인한다.
- `gitlab-runner verify`: 등록된 Runner가 GitLab에 연결할 수 있는지 검증한다.

`gitlab-runner verify`는 실제 서비스가 해당 등록 설정을 사용 중인지까지 확인하는 명령은 아니므로 서비스 상태와 Job 결과를 별도로 조사한다.

**진단 시 비밀정보 보호**

config.toml 전체를 출력하면 토큰이 노출될 수 있다. 필요한 항목만 확인하고, 로그와 설정을 공유하기 전에 인증정보와 내부 주소를 점검한다.

**등록 상태 변경 시 주의:** 오류가 발생했다고 이유 없이 Runner를 재등록하거나 기존 Runner를 모두 삭제하지 않는다. 등록 명령을 반복 실행하면 기존 항목을 교체하는 대신 설정 항목이 추가될 수 있다.

6월 18일에는 태그 불일치, 실행 계정의 경로·권한 및 Docker 접근 관련 오류를 다루었다.

## 35. 학습 결과와 후속 실습 범위

| 영역 | 실습 결과 |
| --- | --- |
| OpenStack | 웹 VM 2대·LB·DNS 구성과 도메인 HTTP 응답 |
| GitLab CE | 설치, 접속 주소 설정, 관리자 로그인 및 프로젝트 생성 |
| Git | 로컬 초기화, 두 차례 커밋, master Push와 upstream 설정 |
| Runner | 설치, 등록, Shell 선택, Online과 태그 확인 |
| 실제 오류 대응 | URI 형식 수정, Git 명령어 오타 수정 |

앞선 OpenStack 실습은 사용자가 대표 서비스 이름으로 웹 서버에 접근하도록 구성하는 과정이었다. 이후 GitLab 실습은 코드 변경의 이력과 인증, 자동화 작업을 실행할 기반을 준비하는 과정이었다.

다음은 당시 수업을 마친 시점에서 남아 있던 작업이다.

```text
웹 페이지와 Dockerfile 작성
  -> .gitlab-ci.yml 정의
  -> GitLab에 변경사항 전달
  -> Runner Job 실행
  -> 이미지 Build / Registry Push
  -> Swarm 서비스 Deploy 또는 Update
```

test1.txt를 Push하는 단계까지 마쳤고 Runner 실행 환경을 준비했다. 실제 CI Job과 Docker 이미지 빌드·전송, Swarm 서비스 배포는 6월 18일 이후의 학습기록에서 다룬다.



## 참고 자료

- [Octavia 기본 로드밸런싱 실습 가이드](https://docs.openstack.org/octavia/2026.1/user/guides/basic-cookbook.html)
- [Octavia API v2 공식 참조](https://docs.openstack.org/api-ref/load-balancer/v2/)
- [Octavia 용어 및 Health Monitor](https://docs.openstack.org/octavia/2026.1/reference/glossary.html)
- [Designate Record Set 관리](https://docs.openstack.org/designate/2026.1/user/manage-recordsets.html)
- [cloud-init User-data script](https://docs.cloud-init.io/en/latest/explanation/format/user-data-script.html)
- [cloud-init 상태 확인](https://docs.cloud-init.io/en/latest/howto/status.html)
- [AWS DevOps 개념](https://aws.amazon.com/devops/what-is-devops/)
- [Docker Swarm 주요 개념](https://docs.docker.com/engine/swarm/key-concepts/)
- [GitLab CI/CD Pipeline](https://docs.gitlab.com/ci/pipelines/)
- [GitLab Ubuntu 패키지 설치](https://docs.gitlab.com/install/package/ubuntu/)
- [GitLab Linux package 설정](https://docs.gitlab.com/omnibus/settings/configuration/)
- [GitLab Group](https://docs.gitlab.com/user/group/)
- [GitLab Project](https://docs.gitlab.com/user/project/)
- [GitLab 공개 범위](https://docs.gitlab.com/user/public_access/)
- [GitLab Personal Access Token](https://docs.gitlab.com/user/profile/personal_access_tokens/)
- [GitLab 토큰 Scope](https://docs.gitlab.com/security/tokens/access_token_scopes/)
- [Git init](https://git-scm.com/docs/git-init)
- [Git config](https://git-scm.com/docs/git-config)
- [Git 자격증명 관리](https://git-scm.com/docs/gitcredentials)
- [Git credential-cache](https://git-scm.com/docs/git-credential-cache)
- [Git credential-store](https://git-scm.com/docs/git-credential-store)
- [Git remote](https://git-scm.com/docs/git-remote)
- [Git add](https://git-scm.com/docs/git-add)
- [Git commit](https://git-scm.com/docs/git-commit)
- [Git push](https://git-scm.com/docs/git-push)
- [Git branch](https://git-scm.com/docs/git-branch)
- [GitLab Runner 공식 저장소 설치](https://docs.gitlab.com/runner/install/linux-repository/)
- [GitLab Runner 등록](https://docs.gitlab.com/runner/register/)
- [GitLab Runner 신규 등록 흐름 전환](https://docs.gitlab.com/ci/runners/new_creation_workflow/)
- [GitLab Runner 관리 및 상태](https://docs.gitlab.com/ci/runners/runners_scope/)
- [GitLab Runner 태그와 설정](https://docs.gitlab.com/ci/runners/configure_runners/)
- [GitLab Runner Executor](https://docs.gitlab.com/runner/executors/)
- [GitLab Runner Shell Executor](https://docs.gitlab.com/runner/executors/shell/)
- [GitLab Runner 명령어](https://docs.gitlab.com/runner/commands/)
- [GitLab Runner 보안](https://docs.gitlab.com/runner/security/)
