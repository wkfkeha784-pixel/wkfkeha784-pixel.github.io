---
title: "06.10 - Swarm 서비스 배치, NFS 공유 스토리지 및 업데이트·롤백"
date: 2026-12-05
draft: false
record_period: "학습일 2026.06.10"
description: "Swarm의 서비스 확장과 Overlay 네트워크, Node Label 기반 배치, NFS 볼륨과 Stack, 이미지 업데이트 및 롤백 실습과 배포 전략·FinOps 특강 정리."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 5주차"]
record_type: "daily"
study_date: "2026-06-10"
tags: ["KT Cloud Bootcamp", "Linux", "Docker Swarm", "Overlay", "NFS", "Deployment", "FinOps"]
---

전날에는 여러 컨테이너를 Compose로 구성하고 Swarm 클러스터에서 Service와 Routing Mesh의 동작을 확인했다. 이날은 서비스를 어느 노드에 배치할지 제어하고, 여러 노드에서 동일한 파일을 읽도록 공유 스토리지를 구성했다. 마지막에는 실행 중인 서비스의 이미지를 교체한 뒤 이전 설정으로 되돌리는 실습을 진행했다. 별도 특강에서는 클라우드 자원 사용량과 비용을 함께 관리하는 FinOps를 공부했다.

당시 학습 기록에 남은 결과와 복습용 예제를 구분한다. 실제 내부 주소·계정·이미지 저장소 식별자·인증정보는 공개 예시로 치환하거나 제외했다. 아래 명령은 격리된 교육 환경을 전제로 한다. 참고 자료는 2026년 12월 복습 과정에서 확인했으며 현재 문서의 기능이 당시 설치 버전에서 모두 지원되었다는 뜻은 아니다.

[부트캠프 5주차 학습기록](../kt-cloud-bootcamp-week-05/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 컨테이너 운영에서 관리할 대상

Service의 개수를 맞추는 것만으로 운영이 끝나는 것은 아니다. 어떤 노드가 작업을 담당할지, 해당 노드에 접근할 수 있는지, 컨테이너 교체 시 데이터가 남는지, 변경 후 서비스를 되돌릴 수 있는지를 각각 확인해야 한다.

| 운영 문제 | 이번에 학습한 방식 |
| --- | --- |
| 원하는 실행 개수 유지 | Swarm Service와 Scale |
| 노드별 배치 제한 | Node Label과 Constraint |
| 여러 노드 간 통신 | Overlay Network |
| 동일한 서비스 진입점 | Routing Mesh |
| 여러 노드의 동일 데이터 접근 | NFS와 Volume |
| 선언형 배포 관리 | Docker Stack |
| 이미지 변경 및 이전 설정 복원 | Service Update와 Rollback |
| 비용과 안정성 균형 | FinOps와 자원 최적화 |

서비스의 실행 위치와 데이터 위치는 별개의 문제다. Scheduler가 다른 노드에 Task를 배치했다고 해서 원래 노드의 파일까지 자동 이동하는 것은 아니다. 또한 이미지 업데이트가 끝났다고 데이터베이스 스키마나 외부 저장소를 이전 상태로 되돌릴 수 있는 것도 아니다.

## 2. Linux 기본 설정 복습

오전에는 Linux 기본 설정을 확인하는 퀴즈를 풀었다. sudo 권한, 인터넷 경로, 패키지 설치와 편집기, 호스트명, PATH, 계정 파일, 웹 서버, SSH 및 NFS가 주요 범위였다.

| 항목 | 확인 대상 | 조회 명령의 예 |
| --- | --- | --- |
| 사용자·그룹 | 현재 계정과 그룹 | id |
| sudo | 현재 계정에 허용된 명령 | sudo -l |
| 네트워크 | 주소와 라우팅 | ip -br addr, ip route |
| 이름 해석 | Resolver와 DNS | getent hosts example.com |
| 호스트명 | 시스템 식별 이름 | hostnamectl status |
| PATH | 명령 탐색 경로 | printenv PATH |
| 패키지 | 설치 여부·버전 | rpm -q httpd |
| 데몬 | 실행 및 자동 시작 상태 | systemctl status, is-enabled |
| 파일시스템 | 마운트 대상 | findmnt |

다음은 Linux 호스트에서 현재 상태를 파악하는 조회 명령이다. 배포판과 설치 도구에 따라 일부 명령이 없을 수 있다.

```bash {class="copy-code"}
id
hostnamectl status
ip -br addr
ip route
findmnt
```

### 권한과 설정 변경의 범위

수업에서는 sudoers 설정을 이용한 비밀번호 없는 sudo를 복습했다. 비밀번호를 요청하지 않는 NOPASSWD 설정은 인증이 필요한 지점을 줄일 뿐 권한 자체가 없어지는 것이 아니다. 모든 명령에 무제한 적용하면 해당 계정 침해 시 피해 범위가 커질 수 있다. 설정을 변경할 때는 visudo로 구문을 검증하고, 기존 관리 세션을 유지한 상태에서 새 세션의 권한을 확인한다.

사용자 정보는 일반적으로 /etc/passwd에 있으며, 암호 해시 등 제한된 정보는 /etc/shadow에 저장된다. 실제 해시나 전체 파일을 공개 로그에 붙여 넣지 않는다. PATH에 디렉터리를 추가하는 것은 해당 위치에서 실행 파일을 탐색하도록 하는 것이므로 신뢰되지 않는 쓰기 가능한 디렉터리를 앞쪽에 두지 않는다.

vim 설치, alias, 행번호 설정은 명령 실행 환경을 편리하게 만드는 설정이다. alias는 Shell 종류와 초기화 파일에 따라 적용 범위가 다르고, 실행 파일의 시스템 전체 동작을 반드시 대체하는 것은 아니다.

## 3. 네트워크·웹 서버·SSH 검증

원본에는 잘못 설정된 기본 Gateway를 수정하는 문제가 있었다. 외부 IP 또는 도메인에 접근할 수 없을 때는 주소, 경로, DNS, 방화벽 및 실제 애플리케이션 연결을 구분해 확인해야 한다.

| 증상 | 우선 확인 |
| --- | --- |
| 동일 대역의 호스트 접근 실패 | 링크, 주소·Prefix, ARP/Neighbor |
| 외부 IP 접근 실패 | Default Route, 상위 라우터, 정책 |
| IP 접근 가능·도메인 접근 실패 | DNS 서버와 Resolver |
| Ping 성공·HTTP 실패 | TCP 포트, 서비스 listen, 방화벽 |
| 서비스 실행 중·접속 실패 | 실제 바인딩 주소와 접근 경로 |

```bash {class="copy-code"}
ip route
ip neigh
getent hosts example.com
ss -lnt
```

원본의 네트워크 설정은 ifcfg 파일과 NetworkManager를 사용했다. 이는 당시 배포판과 구성에 따른 방식이다. 새 배포판에서는 NetworkManager connection profile 등 다른 관리 방식이 사용될 수 있으므로 실제 설정의 소유자를 먼저 확인한다. 원격 세션에서 네트워크 재시작을 하면 현재 연결까지 끊길 수 있다. 관리 콘솔과 되돌릴 설정을 마련한 다음 변경한다.

웹 서버는 패키지 설치, 프로세스 실행, 부팅 시 자동 시작, 포트 수신, 외부 응답을 각각 확인한다. SSH에서 root 직접 로그인을 제한하는 설정도 복습했다. 기존 비root 관리 계정의 로그인 및 sudo 접근이 정상인지 확인하고, sshd 설정 검사와 별도 세션 접속을 거친 후 기존 세션을 종료한다.

> [!WARNING]
> 당시 퀴즈에는 firewalld와 SELinux 비활성화, 넓은 sudo 권한 등 실습 편의 설정이 포함되어 있었다. 운영 환경에서는 이 설정을 그대로 적용하지 않는다. 필요한 포트와 SELinux 정책을 제한적으로 조정하고 최소 권한 및 복구 경로를 확보한다.

## 4. Swarm Service와 Desired State

전날 만든 클러스터는 Manager 한 대와 Worker 세 대였다. Manager는 클러스터의 상태와 배치 조건을 관리하고 Worker는 Task를 실행한다. Manager도 설정상 Task 실행이 가능하지만 이날 실습은 Worker를 실행 대상으로 제한했다.

Desired State(디자이어드 스테이트)는 서비스가 유지해야 하는 목표 상태다. 예를 들어 복제 수가 세 개로 정의되면 Scheduler는 사용 가능한 자원과 배치 조건 안에서 그 상태를 만족시키려고 한다.

| 용어 | 의미 |
| --- | --- |
| Node | Swarm에 참여하는 Docker Engine 호스트 |
| Service | 이미지, 복제 수, 네트워크, 포트 등의 원하는 상태 |
| Task | Service를 구현하기 위한 실행 단위 |
| Container | 이 실습에서 Task가 시작한 애플리케이션 실행 환경 |

Manager의 상태 조회와 개별 Worker의 상태 조회는 다르다.

```bash {class="copy-code"}
docker node ls
docker service ls
```

위 명령은 Manager에서 실행한다. Worker에서 docker ps를 실행하면 그 호스트의 컨테이너를 확인할 수 있다. 클러스터의 전체 Service를 조회하려면 Manager의 관리 권한이 필요하다.

Join Token은 노드 등록을 제어하는 비밀값이다. Worker용과 Manager용 토큰의 권한이 다르며, 원본 출력에 포함된 토큰과 노드 ID는 공개 기록에서 제외했다.

## 5. Replicated와 Global Service

Swarm의 Service에는 여러 실행 방식이 있다. 이날 복습한 두 가지는 Replicated와 Global이다.

| 방식 | 배치 목표 | 사용 사례 |
| --- | --- | --- |
| Replicated | 지정한 개수의 Task 유지 | 웹·API 서버 |
| Global | 조건을 충족하는 활성 노드마다 Task 하나 | 노드별 로그 수집·모니터링 에이전트 |

Global이라고 해서 모든 노드에서 반드시 실행되는 것은 아니다. 노드 상태, Availability, 배치 조건, 자원 요구사항 등의 영향을 받는다. Replicated도 복제 수와 실제 호스트 수가 같다고 항상 하나씩 배치되는 것은 아니다.

이전 서비스의 현재 Task 수와 목표 수를 비교한 다음 Scale 명령을 실행하는 방법을 공부했다. 원본에는 다음 명령이 기록되어 있다.

```bash
docker service scale web=3
```

이 명령은 세 개를 추가하는 것이 아니라 web의 목표 복제 수를 세 개로 바꾸는 명령이다. 실행 중인 개수가 두 개라면 한 개를 추가하는 방향으로, 다섯 개라면 두 개를 줄이는 방향으로 수렴한다. 제약이나 자원이 부족하면 실제 실행 개수가 즉시 목표에 도달하지 않을 수 있다.

| 현재 개수 | 목표 개수 | 기대 변화 |
| ---: | ---: | --- |
| 2 | 3 | 1개 증가 |
| 5 | 3 | 2개 감소 |
| 3 | 3 | 개수 변화 없음 |

![복제 서비스의 목표 Task 수를 3개로 지정하고 부족한 1개를 추가해 수렴하는 개념도와 Global 배치의 차이](../../images/kt-cloud-bootcamp-20260610/desired-state-scale.svg)

> [!NOTE]
> Service Scale은 실행 중인 서비스에 영향을 주는 변경 명령이다. 축소할 때 처리 중인 요청·세션·작업 종료 여부를 검토하고, 확대할 때는 CPU·메모리·포트·저장소의 수용량을 확인한다.

## 6. Task 상태와 수렴 여부 확인

Service 목록의 REPLICAS는 실행 중인 개수와 목표 개수를 비교하는 첫 번째 지표다. 개별 Task의 배치 위치와 실패 원인은 service ps로 확인한다.

```bash {class="copy-code"}
docker service ls
docker service ps web --no-trunc
```

| 확인 필드 | 의미 |
| --- | --- |
| NAME | Service 내 Task 이름 |
| NODE | Task가 배정된 노드 |
| DESIRED STATE | 해당 Task의 목표 상태 |
| CURRENT STATE | 현재 또는 마지막으로 보고된 상태 |
| ERROR | 실패 시 기록된 메시지 |

Task가 교체되면 이전 Task의 이력이 남을 수 있다. 같은 슬롯 이름이 여러 번 보이더라도 모든 항목이 현재 실행 중인 컨테이너라는 뜻은 아니다. 종료된 이력과 현재 Running 상태를 구분해야 한다.

Service의 수렴은 제어 영역이 목표를 만족시킨다는 신호다. HTTP 응답, 인증, 데이터 접근, 오류율과 지연 시간을 확인하지 않으면 애플리케이션이 실제로 정상인지 알 수 없다.

Swarm의 기본 Scale 기능은 수동으로 목표 수를 변경하는 방식이다. 부하 기반 자동화는 외부 도구나 운영 로직을 구성할 수 있지만, 이날 Kubernetes의 HPA/VPA처럼 자동 확장 제어를 구축한 것은 아니다.

## 7. Swarm 네트워크의 구성요소

전날의 Routing Mesh를 실제 네트워크 목록과 연결하여 복습했다. 여러 노드가 하나의 Service를 실행하려면 노드 간 연결을 담당하는 네트워크와 외부 요청을 전달하는 네트워크를 구분해야 한다.

| 네트워크 | Driver / Scope 예 | 역할 |
| --- | --- | --- |
| bridge | bridge / local | 한 호스트의 일반 컨테이너 연결 |
| docker_gwbridge | bridge / local | Overlay와 호스트 측 네트워크 사이 연결 |
| ingress | overlay / swarm | 기본 Service Publish와 Routing Mesh |
| web | overlay / swarm | 이번 실습에서 추가한 사용자 정의 네트워크 |

```bash {class="copy-code"}
docker network ls
docker network inspect ingress
docker network inspect docker_gwbridge
```

Driver는 네트워크 구현 방식, Scope는 리소스 관리 범위다. swarm 범위라고 모든 호스트의 모든 컨테이너가 자동으로 해당 네트워크에 접속되는 것은 아니다. 서비스 연결과 노드별 Endpoint 상태를 추가로 확인한다.

ingress는 외부 요청을 받는 Service의 전달을 담당하고, 사용자 정의 Overlay는 워크로드의 논리적 통신 경로로 사용할 수 있다. 실제 호스트 사이에 연결이 없으면 Overlay만으로 통신할 수 없다. VXLAN 캡슐화 오버헤드와 방화벽, MTU도 고려해야 한다.

## 8. 사용자 정의 Overlay와 Attachable

원본에는 Manager에서 web 네트워크를 생성한 결과가 기록되어 있다.

```bash
docker network create --driver=overlay --attachable web
```

| 옵션 | 역할 |
| --- | --- |
| --driver=overlay | 여러 Swarm 호스트에 걸친 논리 네트워크 |
| --attachable | 일반 컨테이너도 해당 Overlay에 연결하도록 허용 |
| web | 네트워크 이름 |

생성 후 docker network ls에서 web의 Driver가 overlay이고 Scope가 swarm인 것을 확인했다. Attachable 설정은 독립적인 디버깅 컨테이너를 연결하는 데 유용하지만 연결을 허용할 대상과 Docker 관리 권한의 범위를 고려해야 한다.

```bash {class="copy-code"}
docker network ls
docker network inspect web
```

![ingress와 사용자 정의 web Overlay의 역할, attachable 일반 컨테이너와 호스트 연결의 개념도](../../images/kt-cloud-bootcamp-20260610/swarm-network-roles.svg)

> [!WARNING]
> Overlay가 있다고 애플리케이션 데이터가 항상 암호화되는 것은 아니다. 암호화 옵션은 별도로 검토하며, Swarm 관리·노드 통신·VXLAN 포트를 신뢰된 네트워크로 제한한다. 기존 ingress 네트워크를 재구성하는 작업은 실행 중인 공개 서비스에 영향을 줄 수 있다.

서비스 이름을 이용한 내부 접속과 외부에 Publish한 포트의 접근을 구분한다. 네트워크가 연결되었다는 사실과 대상 프로세스가 실제 응답한다는 사실도 별개의 검증 항목이다.

## 9. Node Label과 배치 제약

수업에서는 Worker1과 Worker2가 서울 DC, Worker3가 제주 DC에 속한다고 가정했다. 실제로 서로 떨어진 두 데이터센터를 구축한 것이 아니라 노드의 메타데이터를 이용한 배치 실습이다.

| 노드 | 실습 라벨 | 배치 가정 |
| --- | --- | --- |
| worker1 | zone=seoul | 서울 |
| worker2 | zone=seoul | 서울 |
| worker3 | zone=jeju | 제주 |

원본에서 사용한 라벨 추가 명령이다. 실제 클러스터에서 실행하면 해당 노드의 배치 정책에 영향을 줄 수 있으므로 다른 Service가 같은 라벨을 사용하는지 확인한 뒤 변경한다.

```bash
docker node update --label-add zone=seoul worker1
docker node update --label-add zone=seoul worker2
docker node update --label-add zone=jeju worker3
```

Node Label은 노드를 분류하는 메타데이터다. Constraint는 Scheduler에 반드시 만족해야 하는 조건을 전달한다.

| 조건 | 의미 |
| --- | --- |
| node.role == worker | Worker 역할만 허용 |
| node.labels.zone == seoul | 해당 라벨 값을 가진 노드만 허용 |
| node.labels.zone != jeju | 조건에 따라 해당 값과 일치하지 않는 노드 선택 |

여러 제약을 사용하면 조건을 함께 만족해야 한다. 라벨 자체는 실제 지리적 위치나 보안 준수를 증명하지 않는다. 운영에서는 라벨의 설정 근거와 수정 권한을 함께 관리해야 한다.

## 10. httpd 배치 실습과 실제 접속 결과

기존 nginx Service 실습 뒤 httpd Service를 생성했다. 8001 포트는 앞서 사용하던 서비스와 충돌하지 않도록 해당 실습 리소스를 정리한 상태를 전제로 한다.

```bash
docker service create --name httpd \
  --replicas 2 \
  --publish 8001:80 \
  --network web \
  --constraint 'node.labels.zone == seoul' \
  httpd
```

원본에서 확인한 상태는 다음과 같다.

| Task | 배치 노드 | 상태 |
| --- | --- | --- |
| httpd.1 | worker2 | Running |
| httpd.2 | worker1 | Running |

Service 목록에서는 replicated 2/2 및 *:8001->80/tcp가 표시되었다. 브라우저에서 Manager와 Worker1~3의 8001 포트에 접속했을 때 모두 It works! 페이지가 표시되었다.

| 접속 노드 | httpd Task 존재 | 당시 브라우저 결과 |
| --- | --- | --- |
| Manager | 없음 | It works! |
| worker1 | 있음 | It works! |
| worker2 | 있음 | It works! |
| worker3 | 없음 | It works! |

![zone=seoul 라벨이 있는 worker1과 worker2에 httpd Task가 배치되고 worker3는 배치에서 제외되는 실제 실습 구성](../../images/kt-cloud-bootcamp-20260610/label-placement.svg)

> [!RESULT]
> 라벨 조건에 맞는 두 Worker에서 Task가 실행되었으며, 제외된 Worker3에서도 공개 포트로 접속할 수 있었다. 배치 제약은 실행 위치를 제한하고 Routing Mesh는 요청의 진입 경로를 제공한다. 두 기능이 서로 다른 문제를 해결한다는 점을 확인했다.

이 조건만으로 각각의 노드에 반드시 Task가 하나씩 실행된다고 보장하지 않는다. 노드당 복제 상한 등 추가 제약이 필요한 경우 지원 옵션과 실제 장애 상황에서의 수렴 가능성을 함께 평가한다.

## 11. Local Volume의 한계와 공유 스토리지

컨테이너의 Writable Layer에 저장된 데이터는 컨테이너가 제거되면 함께 사라질 수 있다. Volume을 사용하면 컨테이너 수명과 데이터 수명을 구분할 수 있다.

하지만 여러 Docker 호스트에서 같은 이름의 local Volume을 사용해도 자동으로 동일한 데이터를 공유하는 것은 아니다. 각 호스트에서 별도로 만들어진 로컬 데이터일 수 있다. Service의 Task가 다른 호스트에 다시 배치되면 기존 호스트의 로컬 Volume에 접근하지 못할 수 있다.

| 저장 방식 | 데이터 위치 | 노드 변경 시 고려사항 |
| --- | --- | --- |
| Writable Layer | 컨테이너 쓰기 계층 | 컨테이너 재생성 시 손실 가능 |
| Bind Mount | 해당 호스트의 지정 경로 | 새 호스트에도 파일과 경로 필요 |
| 일반 Local Volume | 해당 Docker 호스트의 저장소 | 동일 이름으로 데이터 공유 불가 |
| NFS-backed Volume | 원격 NFS 공유 경로 | 서버 접근, 권한, 마운트 필요 |

NFS(Network File System, 네트워크 파일 시스템)는 서버에서 제공하는 파일 경로를 클라이언트가 네트워크를 통해 마운트하는 방식이다. 이날은 Manager가 NFS 서버 역할을 겸하고 Worker 세 대가 동일한 웹 파일을 읽는 구조를 만들었다.

이는 파일 공유 실습이며 모든 상태 저장 워크로드에 적합하다는 뜻은 아니다. 데이터베이스 등은 잠금, fsync, 장애 복구와 성능 요구조건 및 제품 지원 범위를 먼저 확인해야 한다.

![같은 이름의 노드 로컬 볼륨은 서로 다른 데이터이며 NFS 기반 볼륨은 동일한 원격 공유 경로를 마운트하는 비교 그림](../../images/kt-cloud-bootcamp-20260610/local-vs-nfs.svg)

## 12. NFS 서버와 클라이언트 역할

원본은 Manager에서 NFS 서버 패키지를 준비하고 Worker 세 대에 클라이언트 패키지를 설치하는 흐름이다. Ubuntu에서 서버 패키지는 일반적으로 nfs-kernel-server, 클라이언트 도구는 nfs-common이다. 당시 기록에는 nfs-server라는 이름도 등장하므로 실제 설치 배포판과 패키지명을 확인한다.

| 노드 | 역할 | 사용 경로 |
| --- | --- | --- |
| Manager | NFS 서버 및 Swarm 관리 | /shared |
| worker1 | NFS Client, nginx Task | 컨테이너 웹 루트 |
| worker2 | NFS Client, nginx Task | 컨테이너 웹 루트 |
| worker3 | NFS Client, nginx Task | 컨테이너 웹 루트 |

서버의 /etc/exports는 어떤 경로를 어떤 클라이언트에게 제공할지 정한다. 원본에는 /shared, 실습망 CIDR 및 rw,sync,no_root_squash 옵션이 기록되어 있다.

| 옵션 | 의미 및 주의점 |
| --- | --- |
| ro / rw | 읽기 전용 또는 읽기·쓰기 허용 |
| sync | 안정 저장 관련 NFS 응답 정책 |
| root_squash | 클라이언트 root를 익명 계정으로 매핑 |
| no_root_squash | 클라이언트 root 매핑 제한을 해제 |

> [!WARNING]
> 당시에는 chmod 777과 no_root_squash를 사용해 권한 문제를 단순화했다. 이 조합은 공유 파일에 대한 과도한 쓰기·관리 권한을 허용할 수 있다. 운영 기본값으로 삼지 않고 허용 클라이언트 범위, UID/GID, root_squash, 필요한 파일 권한 및 인증 정책을 설계한다.

읽기 전용 웹 콘텐츠를 제공하는 경우에는 nginx 쪽 마운트를 ro로 제한하고 서버 측 권한도 그 목적에 맞춰 관리하는 방안을 검토할 수 있다. 단순한 NFS 공유와 TLS 또는 Kerberos 등의 인증·보호 설정을 동일하게 취급하지 않는다.

## 13. NFS 공유 목록 확인

원본에는 Worker 각각에서 NFS 서버의 공유 목록을 조회하여 /shared가 표시되었다는 기록이 있다. 아래 IP는 문서용 주소이며 실제 실습망 주소와 다르다.

```bash
showmount -e 192.0.2.50
```

이 명령은 해당 NFS 서버의 export 정보를 조회하는 복습 예제다. NFSv4 전용 서버에서는 mountd 기반 showmount 조회가 제한될 수 있으므로 목록이 보이지 않는다고 반드시 NFS 전체가 고장 난 것은 아니다.

서버에서 현재 export와 데몬 상태를 확인하는 조회 명령은 다음과 같다. 서비스 이름은 배포판에 맞춰 확인한다.

```bash {class="copy-code"}
sudo exportfs -v
systemctl status nfs-server --no-pager
```

| 검증 단계 | 확인 범위 |
| --- | --- |
| 서버 export 확인 | 설정된 공유 경로와 허용 대상 |
| 클라이언트 조회 | 공유 목록 접근 가능 여부 |
| 실제 Mount | 파일시스템과 경로 연결 |
| 파일 읽기 | 해당 계정·컨테이너의 데이터 접근 |
| HTTP 응답 | nginx가 올바른 웹 콘텐츠 제공 |

공유 목록 조회만으로 Docker의 Volume 마운트와 애플리케이션 읽기 권한까지 확인한 것은 아니다. 이날은 이후 Stack을 배포하고 실제 응답을 확인했다.

## 14. NFS Mount 옵션의 쉼표 오류

처음에는 docker service create의 --mount 옵션을 한 줄에 작성하여 NFS Volume을 연결하려 했다. 원본에서 핵심 오류 메시지는 다음과 같다.

```text
invalid field 'rw' must be a key=value pair
```

Docker의 --mount 인자는 쉼표로 여러 필드를 구분한다. NFS에 전달할 o 옵션에도 쉼표로 구분된 여러 값이 들어간다. 외부 Shell 따옴표로 전체 인자를 묶는 것만으로 Docker 자체의 내부 필드 해석까지 해결되지는 않는다.

잘못 해석된 구조를 단순화하면 다음과 같다.

```text
volume-opt=o=addr=192.0.2.50
rw
nfsvers=4
```

rw가 o 옵션 안의 값이 아니라 별도 필드로 처리되어 key=value 검증에서 실패했다.

Docker 공식 문서에는 쉼표를 포함한 전체 volume-opt 필드를 내부 큰따옴표로 감싸는 NFSv4 예제가 있다. 아래는 인용 규칙의 구조를 설명하는 축약 예시다. 당일 직접 이 방식으로 수정하여 성공했다고 기록하는 것은 아니다.

```text
--mount '...,"volume-opt=o=addr=192.0.2.50,rw,nfsvers=4"'
```

![NFS 옵션의 쉼표가 Docker mount 필드 구분자로 해석되는 오류와 YAML driver_opts 문자열로 분리한 해결 방식](../../images/kt-cloud-bootcamp-20260610/nfs-mount-parsing.svg)

> [!TROUBLESHOOT]
> 이번 실습은 긴 CLI 인자의 인용을 고치는 대신 NFS 옵션을 YAML의 단일 문자열로 정의하고 Stack 배포 방식으로 전환했다. 오류 메시지는 NFS 서버 접속 장애가 아니라 우선 인자 파싱 문제를 가리켰다. 이후 실제 연결 장애와 구분하여 점검해야 한다.

## 15. Docker Stack과 NFS Volume 정의

Docker Stack은 관련 Service, Network 및 Volume 등의 설정을 묶어 Swarm에 배포하는 방식이다. 일반 Docker Compose와 YAML의 생김새가 비슷하더라도 실행 대상과 지원하는 속성에 차이가 있다.

| 구분 | docker compose up | docker stack deploy |
| --- | --- | --- |
| 기본 대상 | Docker Engine의 프로젝트 | Swarm 클러스터 |
| 실행 단위 | 서비스별 컨테이너 | Swarm Service와 Task |
| 배치 | 단일 대상 Engine 중심 | Scheduler와 Placement |
| 설정 해석 | Compose Specification | Stack에서 지원하는 Compose v3 계열 |
| 이미지 빌드 | build 지원 가능 | 미리 빌드한 이미지 사용 |

현재 Docker 문서에서는 Stack 명령에 기존 Compose v3 형식의 호환성을 요구한다. 아래 예시는 원본의 실제 설정에 호환 형식 표시를 보완하고 주소만 문서용으로 바꾼 것이다. 설치된 Docker CLI와 Engine에서 지원하는 구문을 확인한다.

```yaml
version: "3.8"
services:
  nginx:
    image: nginx:latest
    ports:
      - "8003:80"
    volumes:
      - nginx_nfs_vol:/usr/share/nginx/html
    deploy:
      replicas: 3
      placement:
        constraints:
          - node.role == worker

volumes:
  nginx_nfs_vol:
    driver: local
    driver_opts:
      type: "nfs4"
      o: "addr=192.0.2.50,rw"
      device: ":/shared"
```

이 구성은 원본에서 읽기·쓰기로 공유한 실습 형태다. 운영에서는 이미지 버전 고정, 읽기 전용 마운트, NFS Export 제한, 필요한 계정 권한 등을 추가 검토한다.

| 항목 | 역할 |
| --- | --- |
| driver: local | 각 Docker Engine에서 볼륨 관리 |
| type: nfs4 | 원격 NFS 파일시스템을 마운트하도록 지정 |
| o | NFS 서버 주소와 마운트 옵션 |
| device | NFS 서버에서 제공하는 공유 경로 |
| volumes 대상 경로 | 컨테이너가 파일을 읽는 위치 |

local Driver를 사용하지만 실제 데이터는 원격 NFS 서버의 파일시스템에 있다. 각 노드의 Volume 이름이 같아서 공유되는 것이 아니라 모두 같은 원격 경로를 마운트하도록 설정했기 때문에 공유된다.

## 16. Stack 배포와 Task 배치 결과

원본에서는 test.yml 파일을 만든 다음 Manager에서 다음 명령을 실행했다.

```bash
docker stack deploy -c test.yml myweb
```

이 명령은 새 Stack을 만들거나 기존 Stack을 갱신할 수 있다. 배포 전에 Stack 이름과 파일 내용, 기존 Service 포트, 이미지 접근, NFS 설정을 확인한다. 지원되는 환경에서는 docker stack config로 설정 모델을 점검할 수 있으나 실제 Mount 성공을 보장하지는 않는다.

원본에서 확인한 서비스 목록은 다음과 같다.

| Service | 복제 수 | 공개 포트 |
| --- | --- | --- |
| httpd | 2/2 | 8001 → 80 |
| nginx2 | 2/2 | 8002 → 80 |
| myweb_nginx | 3/3 | 8003 → 80 |

myweb_nginx는 Stack 이름 myweb과 Service 정의 이름 nginx가 결합된 이름이다. nginx2는 앞선 Local Volume 관련 서비스이며 이번 NFS-backed Service와 구분한다.

```bash {class="copy-code"}
docker stack services myweb
docker service ps myweb_nginx --no-trunc
```

| Task | 배치 노드 | 당시 상태 |
| --- | --- | --- |
| myweb_nginx.1 | worker2 | Running |
| myweb_nginx.2 | worker3 | Running |
| myweb_nginx.3 | worker1 | Running |

원본에서는 각 Worker에 Task 하나가 배치되었다. 이 결과는 해당 시점의 관찰값이며 배치 제약만으로 노드당 하나의 Task를 보장하는 설정은 아니다.

## 17. NFS 데이터 경로와 실제 응답

이 구성에서 외부 클라이언트가 사용하는 네트워크 경로와 nginx가 파일을 읽는 저장소 경로를 구분하는 것이 중요하다.

```text
HTTP client
  → any reachable node :8003
  → Swarm ingress routing mesh
  → nginx task :80 on an eligible worker

nginx reads /usr/share/nginx/html/index.html
  → Docker managed volume
  → NFS mount on that worker
  → NFS server:/shared/index.html
```

| 경로 | 위치 |
| --- | --- |
| /usr/share/nginx/html | nginx 컨테이너 내부 |
| nginx_nfs_vol | Stack 설정에서 정의한 볼륨 |
| myweb_nginx_nfs_vol | 기본 Stack 이름 규칙에 따른 실제 볼륨 이름 |
| 192.0.2.50:/shared | 예시 NFS 서버의 Export |

원본에는 네 노드의 8003 포트에 curl로 접속했을 때 같은 응답이 나타났다는 기록이 있다.

```text
NFS nginx test from master shared directory
```

Manager의 공유 파일 내용을 다음 문구로 변경한 뒤 동일한 네 주소에 재접속했다.

```text
Changed from NFS shared storage
```

변경 후 모든 접속 결과가 위 문구로 바뀌었다.

![외부 요청은 Routing Mesh를 통해 worker nginx Task로 전달되고 각 Task가 NFS 서버의 동일 공유 파일을 읽는 실습 구조](../../images/kt-cloud-bootcamp-20260610/nfs-data-path.svg)

> [!RESULT]
> 당시 확인한 것은 NFS-backed nginx Service의 세 Task 배치, 네 노드 공개 포트의 응답, 공유 파일 변경 이후 동일한 내용의 응답이다. Routing Mesh를 통한 요청 전달과 공유 저장소의 동작을 확인했다. 각 HTTP 요청을 어느 Task가 처리했는지 식별한 로그와 Task별 직접 파일 검증은 남아 있지 않으므로 모든 Task가 각각 검증되었다고 단정하지 않는다.

추가 검증에서는 각 Worker의 컨테이너에서 Mount 설정과 파일 체크섬을 비교하고, Task별 응답에 호스트 식별자를 부여하거나 직접 내부 접근 경로를 확인할 수 있다. 원본의 네 노드 접속 결과만으로 부하 분산 비율과 모든 Task의 개별 동작을 증명할 수 없기 때문이다.

## 18. 공유 스토리지의 장애 범위

NFS를 사용하면 여러 노드가 같은 데이터를 접근할 수 있다. 그러나 NFS 서버 하나에 모든 웹 콘텐츠가 의존하면 해당 서버의 장애가 전체 서비스에 영향을 줄 수 있다.

| 상황 | 영향 |
| --- | --- |
| nginx Task 종료 | 다른 Task가 응답할 수 있으며 조건 충족 시 재배치 |
| Worker 장애 | 다른 Worker에서 Task를 다시 배치할 수 있음 |
| NFS 서버 또는 연결 장애 | 여러 Task의 파일 접근 실패·지연 가능 |
| 파일 오삭제 | 공유 경로를 읽는 모든 Task에 반영될 수 있음 |
| Manager 장애 | 새로운 Service 변경 및 스케줄링 제한 |

이번 실습에서는 Manager가 NFS 서버를 겸했다. 따라서 관리 영역과 저장소가 하나의 호스트에 의존하는 구조였다. 공유 파일을 변경해 즉시 배포하는 것이 편리할 수 있지만 여러 파일의 갱신 중 부분 상태가 노출될 수 있다. 쓰기 동시성 및 원자적 배포 방식도 고려한다.

> [!WARNING]
> NFS는 공유 스토리지이지 자체적으로 백업이나 고가용성을 보장하는 기술이 아니다. NFS 서버 이중화, 스냅샷·일관된 백업, 복원 시험과 데이터 변경 정책을 별도로 검토해야 한다. 이날 실제 Worker 장애·NFS 서버 장애·복구 시간 시험은 기록되어 있지 않다.

## 19. 서비스 이미지 변경과 포트 오류

다음 실습은 같은 Service를 Blue 이미지에서 Green 이미지로 바꾸고 다시 Blue로 되돌리는 과정이었다. 기존 실습 이미지의 계정과 Repository 이름은 공개용 예시로 변경했다.

초기에는 강의 자료의 8888:8000 포트 매핑을 사용했지만 브라우저에 ERR_CONNECTION_REFUSED가 표시되었다. Worker의 docker ps에서 해당 이미지의 PORTS에 80/tcp가 보였다.

| 구성 | 호스트 공개 포트 | 컨테이너 대상 포트 |
| --- | ---: | ---: |
| 초기 | 8888 | 8000 |
| 수정 | 8888 | 80 |

80/tcp 표시 자체는 이미지의 EXPOSE 등 포트 선언을 보여주는 단서이며 실제 listen 상태를 증명하는 것은 아니다. 원본에서는 대상 포트를 80으로 수정하고 다시 Service를 생성했을 때 BLUE PAGE가 표시되었다. 따라서 이번 장애는 포트 대상의 불일치와 부합한다. 당시 프로세스 소켓 출력 및 패킷 캡처 전체는 남아 있지 않다.

복습할 때는 Manager의 Service 설정과 Worker의 컨테이너 상태를 분리해 조회한다.

```bash {class="copy-code"}
docker service ps testweb --no-trunc
docker service ls
```

Worker에서 docker ps로 컨테이너를 찾고 필요한 경우 이미지 설정과 실제 listen 포트를 점검한다. 컨테이너에 ss 같은 도구가 없을 수 있으므로 도구 설치를 강제하지 않고 애플리케이션 로그 또는 승인된 디버깅 환경을 활용한다.

![공개 포트 8888을 잘못된 컨테이너 포트 8000으로 연결한 오류와 실제 웹 응답 포트 80으로 수정한 결과](../../images/kt-cloud-bootcamp-20260610/published-port-mismatch.svg)

## 20. Blue에서 Green으로 Service Update

당시 수정한 포트 매핑을 반영한 Service 생성 형태는 아래와 같다. registry.example.com은 설명용 주소이며 실제 이미지가 존재하지 않는다.

```bash
docker service create --name testweb \
  --replicas 3 \
  --constraint 'node.role != manager' \
  -p 8888:80 \
  registry.example.com/team/web:blue
```

원본에는 testweb이 3/3이고 세 Worker에 Task가 배치되었으며 브라우저에서 BLUE PAGE를 확인했다는 기록이 있다. 이후 동일한 Service의 이미지를 Green으로 갱신했다.

```bash
docker service update \
  --image registry.example.com/team/web:green \
  testweb
```

원본에 남은 수렴 메시지:

```text
overall progress: 3 out of 3 tasks
verify: Service testweb converged
```

동일한 공개 포트로 접속한 결과 GREEN PAGE가 표시되었다. Swarm이 Service의 이미지 설정을 변경하고 새로운 Task를 실행하는 흐름을 확인했다.

이 과정에서 각 노드가 이미지를 다운로드할 수 있어야 한다. 실제 운영에서는 Registry의 인증·가용성, 이미지 Digest와 태그 변경 가능성, 노드별 네트워크 및 이미지 준비 시간을 검토한다. 내부 Registry를 사용하더라도 장애 대비와 접근 제어를 하지 않으면 안정성이 자동 보장되지 않는다.

## 21. Green에서 Blue로 Rollback

이후 원본에서는 다음 명령을 실행했다.

```bash
docker service rollback testweb
```

Service가 이전 설정으로 수렴한 후 브라우저에서 다시 BLUE PAGE가 표시되었다.

| 단계 | Service 이미지 버전 | 당시 화면 |
| --- | --- | --- |
| 최초 정상 배포 | Blue | BLUE PAGE |
| Service Update | Green | GREEN PAGE |
| Service Rollback | Blue | BLUE PAGE |

Rollback은 직전 Service 업데이트 이전의 설정을 복원하는 기능이다. 단순히 모든 배포 이력 중 원하는 이미지 버전을 자유롭게 선택하는 명령이 아니다. 직전 변경이 복제 수나 다른 설정을 포함했다면 그 항목도 이전 값으로 돌아갈 수 있다.

![동일 testweb 서비스의 Blue 이미지에서 Green으로 업데이트한 후 Blue로 롤백한 실습 결과, 외부 데이터는 별도 복구 대상](../../images/kt-cloud-bootcamp-20260610/service-update-rollback.svg)

> [!RESULT]
> 이번에는 동일 Service의 이미지를 갱신하고 이전 설정으로 되돌리는 동작을 확인했다. Blue와 Green이라는 이름을 사용했지만 두 독립 환경을 동시에 유지하고 트래픽을 전환하는 완전한 Blue-Green 배포를 수행한 것은 아니다.

Service Rollback은 외부 파일, NFS 데이터, DB 스키마와 메시지 큐 처리 상태를 자동 복구하지 않는다. 이미지가 되돌아가더라도 데이터 호환성이 깨질 수 있으므로 운영 배포 전에는 복구 가능한 범위와 데이터 변경을 확인해야 한다.

## 22. Rolling Update 설정과 검증

수업에서는 Task가 차례로 교체되는 Swarm의 업데이트 방식을 공부했다. 실제 롤링 정책은 Service 설정과 Engine 지원 옵션에 따라 달라진다.

| 설정 | 검토할 내용 |
| --- | --- |
| update-parallelism | 동시에 변경할 Task 수 |
| update-delay | 갱신 사이에 둘 지연 |
| update-order | 기존 Task 먼저 중지 또는 새 Task 먼저 시작 |
| update-monitor | 갱신 후 실패 여부를 관찰하는 기간 |
| update-failure-action | 실패 시 중지·계속·롤백 중 선택 |
| rollback-parallelism | 롤백 시 동시에 복원하는 Task 수 |

start-first는 새 Task가 준비되기 전에 기존 Task를 먼저 내리지 않는 방향으로 구성할 수 있다. 하지만 여유 CPU·메모리나 포트 조건에 따라 추가 Task를 시작하지 못할 수 있다. start-first라는 옵션만으로 애플리케이션 수준의 무중단을 보장하는 것은 아니다.

배포 후에는 Service 수렴뿐 아니라 실제 응답 코드, 오류율, 응답 시간, 의존 서비스, 데이터 호환성과 주요 사용자 기능을 검증한다. Health Check가 잘못 정의되면 실행 상태가 정상인데도 서비스 요청이 실패할 수 있다.

## 23. 네 가지 배포 전략 비교

| 전략 | 방식 | 장점 | 주요 위험 |
| --- | --- | --- | --- |
| Rolling | 기존 Task를 일부씩 교체 | 추가 자원 부담 완화 | 버전 혼재·점진 장애 |
| Recreate | 기존 버전 종료 후 새 버전 시작 | 구조 단순, 버전 동시 실행 방지 | 서비스 중단 |
| Canary | 일부 트래픽에 신규 버전 적용 | 초기 영향 범위 제한 | 비율 제어와 관측 필요 |
| Blue-Green | 두 환경을 준비해 진입점 전환 | 이전 환경을 유지하면 빠른 복귀 가능 | 추가 용량과 데이터 정합성 |

- **Rolling**은 동일 서비스 내 복제본을 순차적으로 교체하는 데 적합하지만 API 및 데이터 포맷의 하위 호환성이 필요할 수 있다.
- **Recreate**는 동시에 실행할 수 없는 버전을 교체할 때 단순한 선택일 수 있으나 계획된 다운타임이 발생한다.
- **Canary**는 단순히 컨테이너 수를 일부만 새 버전으로 바꾸는 것으로 완성되지 않는다. 요청을 통제된 비율이나 사용자 집단으로 분리하고 새 버전의 지표와 기존 버전의 지표를 비교해야 한다.
- **Blue-Green**은 기존 환경과 신규 환경을 구분하여 준비하고 서비스의 진입점을 변경한다. 문제가 생겼을 때 이전 환경으로 트래픽을 되돌리는 방식은 빠를 수 있으나, 그 사이 변경된 데이터가 이전 버전과 호환되는지 확인해야 한다.

| 상황 | 선택 시 고려할 조건 |
| --- | --- |
| 자원 여유가 적고 버전 호환성이 확보됨 | Rolling |
| 버전 동시 실행 불가·중단 허용 | Recreate |
| 새 기능의 실제 사용자 영향 평가 필요 | Canary |
| 독립 환경과 전환·복귀 경로 준비 가능 | Blue-Green |

이날 네 전략의 개념과 장단점을 학습했다. 각각의 트래픽 제어를 직접 구성하거나 무중단·롤백 시간을 측정한 것은 아니다.

![Rolling, Recreate, Canary, Blue-Green의 버전 교체 및 트래픽 전환 방식 비교 개념도](../../images/kt-cloud-bootcamp-20260610/deployment-strategies.svg)

## 24. 장애 대응 흐름 정리

이번 실습에서 배치, 저장소, 서비스 포트, 업데이트 실패는 서로 다른 원인을 가진 문제였다. 장애가 발생한 계층을 구분하면 불필요하게 전체 서비스를 재시작하지 않아도 된다.

| 증상 | 우선 확인 | 후속 판단 |
| --- | --- | --- |
| Task가 Pending | 노드 상태·Label·Constraint·자원 | 제약 충족 가능 여부 |
| Task가 반복 실패 | service ps의 오류·이미지 접근 | 이미지, 프로세스, Mount |
| Mount 인자 오류 | --mount 파싱 및 YAML | 원격 저장소 연결과 별개 |
| NFS 파일 접근 실패 | export·Mount·UID/GID·서버 연결 | 저장소 경로 및 권한 |
| HTTP 접속 거부 | Publish 대상 포트·실제 listen | 방화벽·네트워크·프로세스 |
| 갱신 후 응답 이상 | 새 이미지·Task·애플리케이션 상태 | 롤백 가능 범위와 데이터 호환성 |

실제 변경 전에는 대상 Service와 현재 설정을 확인하고 기존 운영 트래픽과 데이터에 미칠 영향을 검토한다. 문제 해결은 목표 상태를 충족하는지뿐 아니라 외부 요청과 데이터가 정상인지 확인하는 단계까지 포함한다.

## 25. 특강: 클라우드 비용 최적화와 Right-Sizing

별도 특강에서는 컴퓨트, 스토리지, 네트워크 자원을 제공하는 IaaS 비용의 주요 구성과 최적화 방법을 공부했다.

| 비용 영역 | 주요 고려사항 |
| --- | --- |
| Compute | 인스턴스 크기, 실행 시간, 구매 옵션 |
| Storage | 데이터 용량, 성능, 요청, 스냅샷·보관 기간 |
| Network | 전송량, Egress, 구역 간 이동, CDN·Endpoint |

Right-Sizing(라이트사이징)은 워크로드의 실제 수요에 적합한 크기로 자원 할당을 조정하는 작업이다. 지나치게 크게 할당하면 비용이 늘고, 너무 작으면 응답 지연과 오류가 발생할 수 있다.

평균 CPU 사용률만으로 인스턴스의 크기를 결정하면 피크 시간대를 놓칠 수 있다. p95와 p99는 관측값 분포의 상위 구간을 판단하는 지표다. 예를 들어 충분히 대표적인 기간에 균등하게 수집한 CPU 샘플의 p95가 70%라면 대략 95%의 측정값이 70% 이하인 분포로 해석할 수 있다. 샘플 방식과 집계 주기, 보간 방식에 따라 정확한 값은 달라진다.

| 지표 | 해석 |
| --- | --- |
| 평균 | 전체 관측값의 중심 수준 |
| 최대 | 가장 큰 관측값 |
| p95 | 대부분의 수요 범위를 판단하는 참고값 |
| p99 | 더 드문 상위 수요를 파악하는 참고값 |

메모리, 디스크 IOPS, 네트워크, 요청 지연, 계절적 수요와 장애 시 필요한 여유도 함께 고려한다. p95를 그대로 자원 한도로 설정하는 것은 적절한 용량 산정 방식이 아니다.

## 26. 구매 옵션과 저장·네트워크 비용

특강에서는 On-Demand, 예약·약정 및 Spot이라는 구매 옵션을 비교했다. 명칭과 할인, 과금·약정 조건은 제공자와 상품에 따라 달라지므로 현재 계약 조건을 확인해야 한다.

| 방식 | 적합한 조건 | 유의사항 |
| --- | --- | --- |
| On-Demand | 수요가 불확실하거나 단기 사용 | 지속 사용 시 비용 비교 필요 |
| 예약·약정 | 안정적으로 지속되는 사용량 | 미사용 약정과 유연성 |
| Spot | 중단을 허용하는 재시도 가능 작업 | 회수·중단에 대응하는 설계 |

스토리지에서는 데이터의 접근 빈도를 기준으로 Hot, Warm, Cold 등 계층을 나누고 Lifecycle Policy를 적용하는 개념을 배웠다. 저장 단가가 낮은 계층은 복원 시간, 요청 비용, 최소 보관 기간 등 조건이 다를 수 있다. 로그와 백업의 보존 기간을 결정할 때는 법적·보안·업무 요구조건도 충족해야 한다.

네트워크에서는 외부 전송량, 여러 가용 구역 사이의 트래픽, CDN Cache 적중률, VPC Endpoint의 비용 구조를 함께 고려한다. 내부 주소를 사용한다고 모든 전송이 무료가 되는 것은 아니며 Endpoint 자체 비용도 확인한다.

미사용 디스크, 스냅샷, 공인 주소, 테스트 환경은 비용이 계속 발생할 수 있다. 소유자 및 의존성을 먼저 찾고 필요한 백업이나 종료 승인을 거친 다음 처리한다.

## 27. Kubernetes 자원 관리와 자동 확장

Swarm에서 Replica 수를 조정한 경험을 Kubernetes 비용 최적화의 개념과 연결했다. 이날 Kubernetes 클러스터에 다음 기능을 실제 설치하거나 검증한 것은 아니다.

| 항목 | 주요 역할 |
| --- | --- |
| Requests | 스케줄링에서 필요한 자원량 판단 |
| Limits | 런타임 자원 사용 제한 |
| HPA | 관측 지표를 기준으로 복제 수 조정 |
| VPA | 워크로드의 자원 요청량 조정 지원 |
| Cluster Autoscaler | 지원되는 환경에서 노드 용량 조정 |
| ResourceQuota | Namespace 수준의 총 자원 사용 정책 |
| LimitRange | 자원 기본값과 범위 등의 정책 |

- **CPU Request**는 스케줄링 및 CPU 경합 시 할당 판단에 사용될 수 있으며 사용하지 않은 CPU가 항상 물리적으로 독점 예약되는 것은 아니다.
- **CPU Limit**는 사용량에 따라 Throttling을 일으킬 수 있다.
- **메모리 Limit**는 커널의 메모리 압력 처리 및 OOM 종료와 연결되므로 CPU 제한과 작동 방식이 다르다.

**Requests**를 높게 잡으면 노드에 배치할 수 있는 Pod 수가 줄어 추가 노드가 필요할 수 있다. 너무 낮게 잡으면 실제 사용량과 자원 경쟁의 차이가 커진다. **HPA**의 CPU 사용률 기준이 Request와 연결되는 경우에는 Requests 조정에 따라 Scale 판단도 달라질 수 있다.

**VPA**는 일반적으로 별도 구성요소가 필요한 기능이며 적용 버전과 정책에 따라 Pod 교체 또는 자원 변경 방식이 달라진다. HPA·VPA·노드 자동 확장 정책을 함께 구성할 경우 상호작용, 반응 시간, 장애 시 여유와 비용을 확인한다.

## 28. FinOps 운영 문화와 비용 거버넌스

FinOps는 단순히 클라우드 청구액을 줄이는 작업이 아니다. 엔지니어링, 재무, 제품 및 운영 조직이 비용과 기술 자원의 사용 가치를 함께 파악하고 의사결정하는 운영 방식이다.

특강의 Inform, Optimize, Operate는 반복되는 운영 단계로 이해했다.

| 단계 | 주요 업무 |
| --- | --- |
| Inform | 사용량·비용·소유자 파악 및 데이터 정합성 확인 |
| Optimize | 자원 크기, 구매 옵션, 낭비 및 효율 개선 |
| Operate | 정책과 반복 점검, 역할 및 책임 체계 정착 |

- **비용을 할당**할 때는 서비스명, 환경, 팀, 비용 센터 등의 메타데이터를 일관되게 관리한다. 태그가 없는 자원이나 공유 비용은 별도의 할당 기준이 필요하다. 청구 자료의 집계 기간, 할인, 크레딧 및 공통 비용 처리 방식도 확인해야 한다.
- **Showback**은 팀이나 서비스에 비용을 보여주는 방식이며 **Chargeback**은 조직에서 정한 기준에 따라 비용을 배분·부과하는 방식이다. 정확한 비용 배분을 위해 태그 커버리지와 미할당 비용, 중복 집계를 확인한다.
- 총비용과 함께 요청당 비용 등 **단위 원가**를 볼 수 있다. 예를 들어 동일 기간에 서비스 운영비와 처리 요청 수를 일관된 범위에서 계산하면 요청 한 건당 비용을 비교할 수 있다. 트래픽 증가, 서비스 품질 변화 및 공통 비용 배분 방식의 차이를 고려하지 않은 숫자 비교는 오해를 만들 수 있다.
- **예산과 비용 이상 탐지**는 소유자 알림, 원인 분석, 승인된 교정 조치, 효과 재검증으로 이어져야 한다.

![Inform에서 비용과 사용량을 파악하고 Optimize에서 개선하며 Operate에서 정책과 재검증을 반복하는 FinOps 운영 흐름](../../images/kt-cloud-bootcamp-20260610/finops-cycle.svg)

> [!NOTE]
> 비용 절감 때문에 운영 서버를 자동 종료하거나 장애 대비 용량을 무조건 제거하면 비용보다 큰 손실을 만들 수 있다. 개발 환경의 자동 정리와 중요 서비스의 승인 기반 조치를 구분하고 SLO, 복구 가능성 및 예외 정책을 함께 관리한다. 이번 특강에서는 개념과 운영 흐름을 공부했으며 실제 비용 절감률을 측정하지 않았다.

## 29. 학습 결과와 다음 단계

| 범위 | 당시 확인한 내용 | 별도 검증이 필요한 항목 |
| --- | --- | --- |
| Linux 복습 | 권한·경로·서비스·SSH·NFS 퀴즈 | 배포판별 운영 보안 정책 |
| Swarm | Service Scale 개념, 사용자 Overlay 생성 | 부하 기반 자동 확장 |
| Placement | httpd Task 두 개의 라벨 기반 배치 및 네 노드 응답 | 노드 장애 후 배치 정책 |
| NFS | Mount 인자 오류 해결, Stack Task 세 개, 공유 파일 변경 후 응답 | Task별 직접 검증, 스토리지 HA와 복구 |
| Update/Rollback | 8888 대상 포트 수정, Blue→Green→Blue 화면 | 무중단 측정, 데이터 롤백 |
| 배포 전략 | Rolling·Recreate·Canary·Blue-Green 비교 | 별도 환경 트래픽 전환 |
| FinOps | 비용 분석과 Kubernetes 자원 관리·거버넌스 학습 | 실제 청구 데이터와 절감 검증 |

전날에는 하나의 서비스가 여러 노드에서 접근되는 원리를 확인했다면, 이날에는 그 서비스의 실행 위치와 데이터 위치를 제어하는 방법을 배웠다. 또한 이미지 변경으로 웹페이지가 바뀌는 과정을 확인하면서 배포 성공과 운영 안정성 검증의 차이를 이해했다.

다음 학습에서는 설정 및 비밀정보를 컨테이너에 제공하는 방법과 Stack 구성을 이어서 정리하고, OpenStack을 활용한 클라우드 인프라 구축으로 범위를 넓힌다.

## 참고 자료

- [Docker Swarm 서비스 배포](https://docs.docker.com/engine/swarm/services/)
- [Docker Overlay Network Driver](https://docs.docker.com/engine/network/drivers/overlay/)
- [Swarm 서비스 네트워크](https://docs.docker.com/engine/swarm/networking/)
- [Docker Service Scale](https://docs.docker.com/reference/cli/docker/service/scale/)
- [Docker Volumes와 NFS](https://docs.docker.com/engine/storage/volumes/)
- [Docker Stack Deploy](https://docs.docker.com/engine/swarm/stack-deploy/)
- [Ubuntu Server NFS](https://ubuntu.com/server/docs/how-to/networking/install-nfs/)
- [Docker Service Update](https://docs.docker.com/reference/cli/docker/service/update/)
- [Docker Service Rollback](https://docs.docker.com/reference/cli/docker/service/rollback/)
- [Docker Swarm Rolling Update](https://docs.docker.com/engine/swarm/swarm-tutorial/rolling-update/)
- [Kubernetes 컨테이너 자원 관리](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/)
- [Kubernetes 워크로드 자동 확장](https://kubernetes.io/docs/concepts/workloads/autoscaling/)
- [FinOps Framework](https://www.finops.org/framework/)
- [FinOps Phases](https://www.finops.org/framework/phases/)
