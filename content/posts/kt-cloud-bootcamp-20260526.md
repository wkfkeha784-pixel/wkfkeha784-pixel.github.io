---
title: "05.26 - NFS 공유 스토리지, DNS·Route 53 및 ALB 실습"
date: 2026-12-03
draft: false
record_period: "학습일 2026.05.26"
description: "ELB·ASG·Queue 복습, 클라우드 스토리지 유형, NFS 공유와 fstab 자동 마운트, 도메인 위임·EC2 User Data 및 ALB Health Check 장애 점검."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 3주차"]
record_type: "daily"
study_date: "2026-05-26"
tags: ["KT Cloud Bootcamp", "AWS", "Linux", "Storage", "NFS", "DNS", "Route 53", "ALB"]
---

지난주에는 AWS에서 공인 IP가 없는 웹 서버에 Load Balancer로 접속하는 구조를 구성했다. 이번에는 서버가 늘어날 때 데이터를 어떻게 공유하는지, 사용자가 IP 주소 대신 도메인으로 서비스에 접근하려면 어떤 설정이 필요한지 공부했다.

오전에는 ELB·자동 확장·대기열을 복습하고 Linux 서버 세 대로 NFS를 구성했다. 오후에는 도메인의 DNS 관리를 Route 53으로 위임한 뒤 EC2 웹서버와 연결하고, Application Load Balancer를 사용하는 방식까지 실습했다.

실습에 사용한 사설 주소와 실제 공인 주소, 도메인 및 리소스 이름은 공개용 예시로 바꿨다. 원본에 기록된 관찰과 새롭게 정리한 운영 예시를 구분한다.

[부트캠프 3주차 학습기록](../kt-cloud-bootcamp-week-03/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. ELB, Auto Scaling과 Queue

![부하 분산과 자동 확장, 비동기 작업 처리의 관계](../../images/kt-cloud-bootcamp-20260526/scaling-queue.svg)

지난 금요일의 CLB 실습을 바탕으로 서버 수를 조절하고 요청이 몰리는 상황에 대응하는 구조를 복습했다.

| 개념 | 역할 |
| --- | --- |
| ELB (Elastic Load Balancing, 이엘비) | 상태 검사와 요청 분산을 제공하는 AWS 서비스 |
| ASG (Auto Scaling Group, 에이에스지) | 지정한 정책과 용량 범위에 따라 EC2 인스턴스 수를 관리 |
| Scale Up | 서버 한 대의 CPU·메모리 등 자원 증설 |
| Scale Out | 서버 수를 늘려 작업 분산 |
| Queue(큐) | 처리할 작업을 임시로 보관하고 소비자가 가져가도록 하는 대기열 |

Load Balancer는 서버 수를 늘리는 서비스가 아니고 ASG는 직접 웹 요청을 분산하는 서비스가 아니다. 두 기능을 연결하면 ASG가 생성한 인스턴스를 대상에 등록하고 상태 검사를 거친 후 서비스 요청을 전달하도록 구성할 수 있다. 실제 동작에는 대상 그룹 연결, 확장 정책, 시작 템플릿 및 정상 판정 조건이 필요하다.

Kubernetes에서는 Karpenter나 Cluster Autoscaler 같은 노드 확장 도구가 별도의 맥락에서 등장한다. 애플리케이션 Pod 수를 늘리는 기능과 Pod가 배치될 노드 용량을 늘리는 기능도 구분해야 한다. 이날 이 도구들을 설치한 것은 아니며 확장 구조에 대한 설명을 들었다.

### 서버를 늘려도 해결되지 않는 병목

웹 서버가 충분해도 DB 연결 수나 검색 색인 처리량이 한계에 도달할 수 있다. 서버 확장과 함께 처리율, 대기 중인 작업 수, 실패율, 중복 요청을 관찰해야 한다.

| 개념 | 운영상 고려 |
| --- | --- |
| FIFO (First In, First Out, 파이포) | 먼저 들어온 항목을 먼저 꺼내는 순서 모델. 실제 완료 순서는 병렬 처리나 재시도에 따라 달라질 수 있음 |
| TTL (Time To Live, 티티엘) | 데이터·요청이 유효한 기간. DNS TTL과 메시지 만료 정책은 별개 |
| Jitter(지터) | 지연 시간의 변동. 재시도 간격을 무작위로 분산하는 방법에도 같은 용어 사용 |
| Backpressure(백프레셔) | 소비자가 감당할 수 있는 수준으로 생산·전송을 제한하는 방식 |
| Idempotency(멱등성) | 같은 요청을 재처리해도 중복 부작용이 생기지 않도록 설계하는 성질 |

Kafka는 메시지를 소비자가 읽는 분산 이벤트 로그다. Producer가 Topic에 이벤트를 기록하고 Broker가 저장하며 Consumer가 읽어 처리한다. 순서 보장은 일반적으로 Partition 단위로 이해해야 한다. Kafka에서 메시지를 한 번 읽었다고 반드시 즉시 삭제되는 것은 아니며 보존 정책과 Consumer Offset이 중요하다.

Elasticsearch는 데이터를 검색하기 위한 색인·검색 시스템이다. 예를 들어 상품 등록 이벤트를 Kafka에 발행하고 별도의 작업자가 검색 색인을 갱신하는 구조를 생각할 수 있다. 이 경우 API 응답과 검색 반영 시점이 달라질 수 있다. 실제 시스템에서는 이벤트 중복·유실, 재처리 및 DB와 이벤트 발행 간 정합성을 설계해야 한다.

이 내용은 수업의 보완 개념이며 이날 Kafka, ASG, Karpenter를 실제 배포하거나 부하 시험한 기록은 아니다.

## 2. 클라우드 플랫폼 내부의 노드 역할

![클라우드 인스턴스 요청과 제어·컴퓨트·네트워크·스토리지 역할](../../images/kt-cloud-bootcamp-20260526/cloud-nodes.svg)

클라우드 콘솔에서 인스턴스를 생성하면 뒤에서는 여러 구성 요소가 협력한다. 사용자가 물리 서버에 직접 접속해 가상 머신을 생성하는 것과는 다르다.

| 구성 요소 | 역할 |
| --- | --- |
| Dashboard / API | 사용자의 인프라 요청 접수 |
| Control Node(제어 노드) | 인증·정책·스케줄링·자원 상태 관리 등의 제어 기능 |
| Compute Node(컴퓨트 노드) | 하이퍼바이저를 통해 VM의 CPU·메모리 실행 환경 제공 |
| Network Node(네트워크 노드) | 가상 네트워크·라우팅 등의 기능 제공 |
| Storage Node(스토리지 노드) | 볼륨·공유 파일시스템·객체 등 저장소 제공 |
| Image Service(이미지 서비스) | 인스턴스의 운영체제 이미지 등록·조회·제공 |

이 역할은 OpenStack 같은 클라우드 플랫폼을 이해하기 위한 논리적 모델이다. 실제 서비스 프로세스의 물리 배치나 네트워크 기능의 위치는 구현에 따라 달라진다. 모든 요청이 한 대의 Control Node를 거치거나 위 표의 순서대로 직렬 실행되는 것은 아니다.

원격 저장소를 사용하면 컴퓨트 호스트의 실행 위치와 데이터 보관 위치를 분리할 수 있다. 다만 원격이라고 해서 자동으로 고가용성·백업·장애 복구가 보장되지는 않는다. 저장소 자체의 장애 영역과 복제 방식, 네트워크 연결성을 확인해야 한다.

iSCSI (Internet Small Computer Systems Interface, 아이 스카시)는 IP 네트워크로 SCSI 명령을 전달해 원격 블록 장치에 접근하는 기술이다. 클라이언트에서 디스크처럼 사용할 수 있으나 AWS EBS와 같은 관리형 볼륨 서비스의 내부 구현이 모두 iSCSI인 것은 아니다.

## 3. File, Block, Object Storage 비교

![파일·블록·객체 스토리지의 접근 단위](../../images/kt-cloud-bootcamp-20260526/storage-types.svg)

스토리지를 구분할 때는 데이터가 실제로 어느 물리 디스크에 있는지보다 서버와 애플리케이션이 어떤 인터페이스로 접근하는지가 중요하다.

| 비교 항목 | Block Storage | File Storage | Object Storage |
| --- | --- | --- | --- |
| 접근 단위 | 블록 장치 | 파일·디렉터리 | 객체와 키 |
| 제공 형태 | Volume | 공유 파일시스템 | Bucket / Container |
| 클라이언트 | OS, 파일시스템, DB 등 | NFS·SMB 클라이언트 등 | API·SDK·HTTP 클라이언트 |
| AWS 예 | EBS | EFS | S3 |
| OpenStack 예 | Cinder | Manila | Swift |
| 일반 기술·제품 예 | iSCSI | NFS·NAS | S3 호환 API·MinIO |
| 대표 사용 | VM 루트/데이터 디스크 | 여러 서버의 공유 파일 | 백업·이미지·로그 아카이브 |

EBS(Elastic Block Store, 이비에스)는 블록 볼륨, EFS(Elastic File System, 이에프에스)는 관리형 파일시스템, S3(Simple Storage Service, 에스쓰리)는 객체 저장 서비스다. OpenStack Cinder·Manila·Swift는 각각 블록·공유 파일시스템·객체 저장 기능을 제공한다.

블록 장치에 파일시스템을 생성하는 경우 여러 서버가 동일 장치에 일반 파일시스템을 동시에 읽고 쓰면 손상될 수 있다. 제품이 다중 연결을 지원하더라도 클러스터 파일시스템이나 애플리케이션의 쓰기 조율 및 지원 조건이 필요하다.

파일 스토리지는 여러 클라이언트가 같은 경로를 사용할 수 있지만 동시 쓰기 충돌이 모두 자동 해결되는 것은 아니다. 권한, 파일 잠금, 캐시 일관성 및 애플리케이션 동작을 고려해야 한다. 객체 스토리지의 키에 슬래시가 포함되어 디렉터리처럼 보일 수 있지만 일반적인 POSIX 파일시스템과 동일한 인터페이스는 아니다. Google Drive와 같은 사용자용 파일 서비스는 비유가 될 수는 있어도 일반 객체 스토리지 API와 동일한 제품은 아니다.

## 4. NFS 실습 환경

![NFS 서버와 두 클라이언트가 공유 경로를 사용하는 구조](../../images/kt-cloud-bootcamp-20260526/nfs-share.svg)

NFS (Network File System, 엔에프에스)는 네트워크를 통해 원격 파일시스템을 마운트하여 로컬 디렉터리처럼 사용할 수 있게 하는 프로토콜이다. 이번에는 server2가 /shared를 공개하고 server1과 server3가 각자의 /remote에 연결하는 구조를 실습했다.

| 서버 | 공개용 주소 | 역할 |
| --- | --- | --- |
| server1 | 10.20.8.101 | NFS Client |
| server2 | 10.20.8.102 | NFS Server |
| server3 | 10.20.8.103 | NFS Client |

server3는 VMware에서 server1을 Full Clone으로 복제하여 준비했다. 복제 후 Hostname과 IP 설정을 변경한 기록이 있다. Full Clone은 원본 가상 디스크에 의존하는 Linked Clone과 달리 별도의 디스크를 갖는 방식이지만 복제한 OS의 계정·SSH 호스트 키·machine-id·네트워크 프로필 등의 중복 가능성은 별도로 검토해야 한다. 복제된 시스템을 동일 네트워크에 연결하기 전 주소 충돌을 방지한다.

```bash {class="copy-code"}
hostnamectl status
ip -br address
ip route
nmcli connection show --active
```

위 명령은 새 VM의 현재 상태를 확인하는 예시다. 5월 21~22일에 공부한 호스트명 및 네트워크 설정의 연장선이다.

> [!WARNING]
> 원본에서는 실습 편의를 위해 firewalld를 중지하고 SELinux를 Permissive로 완화했으며 영구 비활성화 설정도 설명했다. 실제 운영에서는 보안 기능을 일괄 끄는 대신 필요한 NFS 통신과 파일 접근을 허용한다. 아래의 재현 예시는 방화벽과 SELinux를 유지하는 별도 실습 구성이다.

## 5. NFS 서버 구성 및 Export

NFS 서버는 /etc/exports 또는 지원되는 /etc/exports.d 설정을 이용해 공개할 경로, 접근 가능한 클라이언트 및 옵션을 지정한다. Export는 서버에서 파일시스템을 공유하도록 공개하는 설정이며 실제 클라이언트의 Mount와는 다른 작업이다.

Rocky Linux 8 계열의 새 테스트 VM에서 패키지를 설치한다. 기존 공유 서비스와 충돌하지 않는지 확인하고 진행한다.

```bash
# server2
sudo dnf install nfs-utils
sudo systemctl status nfs-server --no-pager
```

원본에서는 /shared에 대해 실습망 전체를 허용하고 rw,sync,no_root_squash 옵션을 사용했다. 운영 예시에서는 접근할 클라이언트를 지정하고 root_squash를 유지한다.

| 옵션 | 의미 |
| --- | --- |
| rw | Export 수준에서 읽기·쓰기 허용 |
| ro | Export 수준에서 읽기 전용 |
| sync | 안정적인 저장소 반영 조건에 맞춰 쓰기 완료 응답 |
| async | 안정 저장 전 완료 응답이 가능해 장애 시 위험 증가 |
| root_squash | 클라이언트의 UID/GID 0을 익명 계정으로 매핑 |
| no_root_squash | 클라이언트 root 권한 매핑을 제한하지 않음 |

rw만 설정한다고 모든 사용자가 파일을 쓸 수 있는 것은 아니다. 서버 파일시스템 권한, 사용자 식별 정보, NFS 보안 방식과 SELinux 정책이 함께 적용된다. no_root_squash는 원격 root가 공유 파일을 높은 권한으로 변경할 수 있어 일반적인 공유 폴더에 무분별하게 사용하지 않는다.

### 운영 관점의 제한된 공유 예시

세 VM에 동일한 일반 사용자와 실습 그룹이 이미 준비되어 있고 해당 숫자 GID가 일치하는지 확인한다. 아래 labshare는 설명용 그룹이다. 기존 /shared 경로가 존재하는 환경에서는 새 디렉터리로 분리하고 원래 소유권을 변경하지 않는다.

```bash
# 세 VM에서 실습 사용자와 그룹의 숫자 식별자 확인
id
getent group labshare
```

```bash
# server2: 승인된 새 실습용 경로에서만
sudo install -d -o root -g labshare -m 2770 /shared
ls -ld /shared
```

setgid가 설정된 디렉터리에서는 새 파일과 하위 디렉터리가 부모 디렉터리의 그룹을 상속할 수 있다. 사용자별 umask 때문에 생성 파일의 그룹 쓰기 권한이 달라질 수 있으므로 필요하면 ACL 또는 애플리케이션 권한 설정을 검토한다.

기존 Export 설정을 백업하고 새 항목으로 추가한다. 다음은 예시 주소 두 대에 한정한 설정이다.

```text
/shared 10.20.8.101(rw,sync,root_squash) 10.20.8.103(rw,sync,root_squash)
```

클라이언트 주소와 괄호 사이에 공백을 넣지 않는다. 여러 클라이언트의 허용 조건을 분리해서 관리할 수 있다.

```bash
# server2: 설정을 검토한 뒤
sudo systemctl enable --now nfs-server
sudo exportfs -ra
sudo exportfs -v
sudo ss -lnt
getenforce
```

exportfs -ra는 기존 공유 설정에도 영향을 줄 수 있다. 운영 중인 서버에서는 변경 범위를 확인한다. NFSv4의 일반적인 TCP 서비스 포트는 2049다. NFSv3를 지원하면 rpcbind·mountd 등 추가 서비스와 포트 정책을 검토해야 한다. 원본의 showmount 확인 방식은 서버가 MOUNT 프로토콜을 제공할 때 사용할 수 있다. v4 전용 서버에서 showmount가 실패한다고 NFSv4 서비스 자체가 중단됐다고 단정하지 않는다.

```bash
# server2: 현재 Zone과 정책 먼저 확인
sudo firewall-cmd --get-active-zones
sudo firewall-cmd --list-all
sudo exportfs -v
sudo journalctl -u nfs-server -b --no-pager -n 50
```

해당 Zone에 승인된 클라이언트 주소의 TCP 2049만 허용하는 방식 등을 검토한다. NFSv3와 v4를 혼용한다면 필요한 추가 포트를 확인한 뒤 적용한다. SELinux는 실제 공유 파일 문맥과 감사 로그를 확인해 배포판 정책에 맞게 처리한다.

AUTH_SYS 기반 NFS에서는 클라이언트가 제시하는 숫자 UID/GID와 신뢰할 수 있는 네트워크가 중요하다. IP 제한과 root_squash만으로 악성 클라이언트의 모든 위조를 방지하는 것은 아니다. 보안 요구에 따라 Kerberos 기반 NFS 인증·무결성·암호화 옵션을 검토한다.

## 6. NFS Client에서 마운트 및 파일 공유 검증

원본에서는 server1과 server3에서 showmount -e로 server2의 /shared가 공개된 것을 확인한 후 두 클라이언트에 실제로 마운트했다. 마운트 출력 예시에는 nfs4 타입이 기록되어 있다.

아래는 승인된 NFSv4 실습 서버에 연결하는 재현 예시다. 이미 사용 중인 /remote가 있는지 확인하고 새 실습 경로를 사용한다. 마운트가 실패한 상태에서 파일을 쓰면 로컬 디스크에 기록될 수 있으므로 먼저 연결을 검사한다.

```bash
# server1, server3 각각 실행
sudo dnf install nfs-utils
sudo mkdir -p /remote
findmnt --mountpoint /remote
sudo mount -t nfs -o vers=4 10.20.8.102:/shared /remote
findmnt --mountpoint /remote
nfsstat -m
df -hT /remote
```

findmnt의 SOURCE가 기대한 server2의 /shared인지 확인한다. 단순히 /remote라는 디렉터리가 존재한다는 사실은 NFS 연결의 증거가 아니다.

원본 실습의 파일 검증 기록:

| 위치 | 작업 | 결과 |
| --- | --- | --- |
| server1 | from_server1.txt 생성 | 목록에 파일 표시 |
| server1 | 확장자를 빠뜨린 파일 조회 | No such file or directory |
| server3 | /remote 목록 조회 | 같은 파일 확인 |
| server3 | 파일 내용을 test로 수정 | 내용 저장 |
| server1 | 정확한 파일명으로 내용 조회 | test 확인 |

이때 오류의 원인은 NFS 연결 자체가 아니라 파일 이름이 달랐기 때문이다. 두 서버가 같은 파일을 보고, 다른 서버에서 수정한 내용도 확인한 것이 공유 저장소의 실습 증거다. 다만 이것은 순차적인 간단한 읽기/쓰기 검증이며 처리량, 동시 쓰기 충돌 또는 장애 복구 시험은 아니다.

다음은 일반 실습 계정으로 재현하는 예시다. 기존 파일을 덮어쓰지 않도록 새 이름을 사용한다. 두 클라이언트에서 같은 새 파일명을 정하고 마운트 원본이 맞는지 검증한 다음 실행한다.

```bash
# server1: 새 파일명이 사용되지 않았는지 확인한 뒤
findmnt --mountpoint /remote
if [ "$(findmnt -n -o SOURCE --mountpoint /remote)" = "10.20.8.102:/shared" ]; then
    ( set -C; printf 'from server1\n' > /remote/lab-demo-0526.txt ) &&
        chmod g+w /remote/lab-demo-0526.txt
else
    printf 'Expected NFS mount not found\n' >&2
fi
```

```bash
# server3: 동일 그룹과 파일 권한이 준비된 경우
findmnt --mountpoint /remote
if [ "$(findmnt -n -o SOURCE --mountpoint /remote)" = "10.20.8.102:/shared" ] &&
   [ -f /remote/lab-demo-0526.txt ]; then
    cat /remote/lab-demo-0526.txt &&
        printf 'updated by server3\n' >> /remote/lab-demo-0526.txt
else
    printf 'Expected NFS file not found\n' >&2
fi
```

```bash
# server1
cat /remote/lab-demo-0526.txt
stat /remote/lab-demo-0526.txt
```

NFS의 캐시 및 close-to-open 일관성 특성 때문에 모든 읽기가 모든 상황에서 즉시 동기화된다고 가정해서는 안 된다. 애플리케이션이 동시 쓰기한다면 별도의 조율이 필요하다.

## 7. /etc/fstab과 재부팅 후 자동 마운트

![수동 마운트와 fstab 기반 자동 마운트의 차이](../../images/kt-cloud-bootcamp-20260526/persistent-mount.svg)

mount로 연결한 NFS 파일시스템은 시스템이 재부팅되면 그대로 유지되는 것이 아니다. /etc/fstab에 설정을 등록하면 부팅 과정에서 또는 설정에 따른 접근 시 마운트를 수행할 수 있다. fstab은 파일시스템의 정적 설정 정보를 담는다.

원본에서는 두 클라이언트에 다음과 같은 형태의 설정을 추가하고 재부팅하는 절차를 기록했다. 주소는 공개용이다.

```fstab
10.20.8.102:/shared /remote nfs defaults 0 0
```

| 필드 | 값 | 의미 |
| --- | --- | --- |
| Source | 10.20.8.102:/shared | 원격 서버와 Export 경로 |
| Target | /remote | 로컬 마운트 지점 |
| Type | nfs | 파일시스템 타입 |
| Options | defaults | 기본 마운트 옵션 |
| Dump | 0 | dump 백업 대상 아님 |
| Pass | 0 | 부팅 시 fsck 검사 대상 아님 |

수동 마운트는 Shell 세션을 종료한다고 사라지는 것이 아니라 일반적으로 시스템의 마운트 상태에 남는다. 재부팅·명시적 해제 등으로 연결이 사라질 수 있다. fstab에 등록한 내용과 실제 활성 마운트 상태를 구분한다.

운영에서는 네트워크 파일시스템의 부팅 의존성을 고려한다. 예를 들어 필수 데이터가 아닌 선택적 공유 저장소라면 다음과 같이 on-demand 마운트를 검토할 수 있다.

```fstab
10.20.8.102:/shared /remote nfs vers=4,_netdev,nofail,x-systemd.automount 0 0
```

_netdev는 네트워크 파일시스템임을 표시한다. nofail은 마운트가 실패해도 부팅이 계속되도록 하는 선택이며, 필수 서비스 데이터라면 무조건 적용하면 안 된다. x-systemd.automount는 경로 접근 시 마운트를 활성화할 수 있어 부팅 의존성을 줄이는 데 도움이 된다. 서비스가 NFS 데이터 없이는 실행되면 안 되는 경우 해당 마운트 의존성과 실패 시 동작을 명시한다.

변경 전 fstab을 백업하고 중복된 마운트 지점이 없는지 확인한다.

```bash
sudo cp -a /etc/fstab /etc/fstab.lab0526.bak
sudoedit /etc/fstab
sudo findmnt --verify --verbose
sudo systemctl daemon-reload
```

백업 파일명이 이미 있으면 덮어쓰지 않고 새 이름을 사용한다. 구문 검사 결과가 정상이라도 실제 원격 서버가 연결되는지는 별개다. 기존 서비스의 사용 여부를 확인한 후 테스트 VM에서 해당 마운트만 대상으로 검증한다.

```bash
# 사용 중인 프로세스가 없고 실습용 마운트임을 확인한 경우
sudo umount /remote
sudo mount /remote
findmnt --mountpoint /remote
ls /remote
```

> [!WARNING]
> 자동 마운트 예시를 적용한 경우에는 생성된 remote.automount 및 remote.mount 유닛의 상태도 확인한다. mount -a는 여러 fstab 항목을 활성화할 수 있으므로 운영 서버에서 무조건 사용하지 않는다. 장애가 있는 NFS의 접근 명령은 오래 대기할 수 있고 단순 시간 제한이 항상 커널 I/O 대기를 즉시 중단하는 것도 아니다.

원본에는 fstab 추가와 재부팅 실행이 기록되어 있다. 재부팅 직후 두 서버의 전체 findmnt·파일 내용 출력은 별도로 남아 있지 않아 자동 마운트의 최종 성공을 독립 증거로 확정하지 않았다.

## 8. AWS EFS와 OpenStack Manila

이날 Linux NFS 실습은 관리형 파일 스토리지를 이해하는 기반이 된다.

| 구분 | 일반 NFS 서버 | Amazon EFS | OpenStack Manila |
| --- | --- | --- | --- |
| 제공 주체 | 직접 운영하는 서버/장비 | AWS 관리형 파일시스템 | OpenStack 공유 파일시스템 서비스 |
| 접근 | NFS Export | NFS Mount Target 등 | Share 및 Export Location |
| 접근 제어 | 서버 정책·권한·네트워크 | 네트워크 SG·파일 권한·지원 인증 정책 | Share Access Rule·백엔드 정책 |
| 운영 책임 | 서버·디스크·백업·네트워크 직접 관리 | 관리형 서비스 범위 외 고객 설정·데이터 관리 | 배포한 서비스와 스토리지 백엔드 운영 |

EFS를 EC2에서 일반적인 NFS Mount Target을 통해 연결하려면 네트워크 도달성 및 TCP 2049 허용이 필요하다. 파일시스템의 저장 클래스·가용 영역 구성, 액세스 포인트, IAM 인증 및 전송 중 암호화는 실제 사용 방식에 맞춰 검토한다. EFS에 연결한다고 NFS 사용자의 모든 동시 쓰기 문제가 사라지는 것은 아니다.

Manila는 공유 파일시스템을 요청하고 접근 규칙을 관리하는 OpenStack 서비스이며, 제공되는 프로토콜과 지원 기능은 선택한 드라이버와 백엔드에 따라 달라진다. 이날 EFS와 Manila 자체를 생성한 것은 아니고 NFS 실습과 스토리지 서비스를 개념적으로 연결했다.

## 9. DNS와 이름 해석

![재귀 Resolver와 Root·TLD·Authoritative DNS 조회](../../images/kt-cloud-bootcamp-20260526/dns-resolution.svg)

DNS (Domain Name System, 디엔에스)는 도메인 이름과 관련된 레코드를 분산·계층적으로 조회하는 시스템이다. IP 주소만 아니라 메일 서버, 네임서버 등 다양한 정보를 조회할 수 있다.

로컬 /etc/hosts에 이름과 주소를 등록할 수도 있다. 그러나 서버 수가 많아지면 변경 정보를 각 서버에 일관되게 배포해야 한다. Linux의 이름 해석 순서는 /etc/nsswitch.conf 및 Resolver 구성 등에 따라 달라지고 브라우저가 자체 DNS 정책을 사용할 수도 있다.

일반적인 공개 DNS 조회를 단순화하면 다음과 같다.

| 단계 | 역할 |
| --- | --- |
| 클라이언트 | 애플리케이션이 도메인 이름의 해석 요청 |
| Recursive Resolver(재귀 리졸버) | 캐시 확인 또는 권한 서버를 순차적으로 조회 |
| Root Name Server | 해당 TLD의 권한 서버 안내 |
| TLD (Top Level Domain) | .com·.kr 등 상위 도메인 권한 서버가 하위 영역 위임 정보 제공 |
| Authoritative Name Server(권한 서버) | 자신이 관리하는 DNS 영역의 레코드에 대한 권한 있는 응답 |

캐시가 있으면 모든 단계를 매번 조회하지 않는다. 재귀 리졸버가 캐시 기능을 함께 갖는 경우가 일반적이며 캐시 DNS 서버가 반드시 별도 물리 장비로 존재하는 것은 아니다. .co.kr은 .kr 아래의 이름 구조로 최상위 도메인 자체는 .kr이다.

DNS가 웹 페이지를 대신 전달하지는 않는다. 이름 해석 결과를 받은 브라우저가 그 주소에 TCP 연결을 수립하고 HTTP 또는 HTTPS 요청을 보낸다. DNS 응답 성공과 서비스 응답 성공은 다른 검증 항목이다.

### 조회 명령어와 캐시

아래 도메인은 문서용 예시다.

```bash
getent ahostsv4 example.com
dig example.com A
dig example.com AAAA
dig example.com NS
dig +trace example.com
```

getent는 OS의 이름 서비스 설정을 따르는 조회에 사용할 수 있다. dig는 DNS 서버에 질의하며 /etc/hosts 조회를 대체하는 명령은 아니다. +trace는 DNS 위임 관계를 추적하는 데 도움이 되지만 재귀 리졸버가 실제로 사용하는 캐시 경로와 동일하지 않다.

TTL(Time To Live)은 레코드를 캐시할 수 있는 수명을 나타내는 값이다. 일반 A 레코드 TTL이 300초라면 리졸버는 해당 응답을 최대 그 시간 동안 캐시할 수 있다. 부모 영역의 NS 위임 TTL, 음성 응답 캐시, Resolver 정책 등도 반영 시점에 영향을 준다. 모든 이용자가 TTL만큼 지난 뒤 동시에 새 주소를 사용한다고 보장할 수 없다.

## 10. 도메인 등록 기관과 Route 53 위임

오후 실습에서는 가비아에서 구매한 도메인에 대한 DNS 관리를 Route 53으로 위임했다. 실제 도메인, 등록 정보 및 네임서버 값은 공개 원고에 포함하지 않는다.

| 구성 | 역할 |
| --- | --- |
| 도메인 등록 기관(Registrar) | 도메인 등록·갱신 및 등록된 네임서버 설정 |
| Public Hosted Zone | 공개 도메인의 DNS 레코드 집합 |
| NS (Name Server) Record | 해당 DNS 영역을 담당하는 네임서버 정보 |
| SOA (Start of Authority) | 영역의 권한 및 관리 관련 정보 |
| Route 53 | AWS의 DNS 관리 및 관련 서비스 |

Hosted Zone 생성 자체만으로 인터넷 DNS 조회가 해당 Zone을 사용하게 되는 것은 아니다. 등록 기관에서 부모 영역의 위임 대상이 바뀌어야 한다. 실습은 도메인의 등록 기관을 이전한 것이 아니라 DNS 서비스의 관리 주체를 변경하는 과정이었다.

1. 실제 사용할 도메인의 Public Hosted Zone을 생성한다.
2. 생성된 Zone에 할당된 NS 목록을 확인한다.
3. 등록 기관의 네임서버 설정에 정확한 NS 값을 등록한다.
4. 부모 영역의 위임 정보와 권한 서버 응답을 확인한다.
5. 목적에 맞는 A 레코드 또는 Alias 레코드를 생성하고 조회한다.

운영 중인 기존 도메인의 위임을 바꾸는 경우 기존 A·AAAA·CNAME·MX·TXT 및 검증 레코드 등을 미리 복제하고, DNSSEC가 사용 중이라면 DS/서명 전환 절차까지 검토해야 한다. 신규 실습 도메인과 운영 중인 도메인의 변경 위험은 다르다. 잘못된 Hosted Zone을 편집하거나 NS 변경 없이 레코드만 추가하면 조회 결과가 기대와 다를 수 있다.

```bash
# 실제 자신이 관리하는 도메인으로 치환하는 조회 예시
dig example.com NS +short
dig +trace example.com NS
dig example.com SOA
```

권한 서버가 기대하는 레코드를 갖고 있는지 확인하는 것과 외부 재귀 리졸버를 통해 새 레코드가 반환되는지는 분리한다.

## 11. EC2 User Data로 웹서버 초기화

EC2를 생성할 때 User Data에 Shell Script를 넣어 httpd 설치, 서비스 시작, index.html 작성을 자동화했다. User Data는 인스턴스 부팅 과정에서 실행하도록 전달하는 초기 설정 자료다. Amazon Linux의 일반적인 Shell User Data는 cloud-init에 의해 root로 실행되며 기본적으로 최초 부팅에 실행된다. 모든 재부팅에서 반복 실행되는 설정은 별도로 구성해야 한다.

원본에서는 yum 설치와 sudo systemctl, sudo tee를 사용했다. 아래는 새 Amazon Linux 계열 실습 인스턴스를 위한 재현 예시다. 실제 사용하는 AMI와 패키지 관리자를 확인한다.

```bash
#!/bin/bash
set -e
yum -y install httpd
printf 'hello\n' > /var/www/html/index.html
systemctl enable --now httpd
```

최초 부팅의 네트워크, 저장소 접근, 패키지 설치 실패 등으로 초기화가 완료되지 않을 수 있다. User Data 스크립트가 root로 실행되는 일반적인 경우 sudo는 필요하지 않다. 스크립트에 실행 환경의 상태를 확인하는 절차를 포함하는 편이 좋다. 운영 이미지에서 임의의 기존 웹 콘텐츠를 덮어쓰지 않도록 배포 방식과 반복 실행 안전성을 설계한다. User Data에 비밀키·비밀번호·장기 AWS 자격증명을 넣지 않는다.

인스턴스 접속 권한이 준비된 상태에서 아래처럼 확인한다.

```bash
sudo cloud-init status --long
sudo tail -n 80 /var/log/cloud-init-output.log
systemctl is-active httpd
sudo ss -lntp
curl -i http://127.0.0.1/index.html
```

로그 파일에 실제 인증정보나 내부 정보가 포함되어 있을 수 있으므로 공개 전에 확인한다. 원본에서는 로컬 / 및 /index.html의 응답이 hello였고 httpd 상태가 active (running)으로 기록되었다.

## 12. 장애 대응: Inbound와 Outbound를 반대로 설정

EC2 Public IP로 웹페이지에 접속했을 때 처음에는 hello가 나타나지 않았다. 원본에 기록된 원인은 HTTP 80을 Security Group의 Inbound가 아니라 Outbound에 설정한 것이었다.

| 방향 | EC2 기준 의미 | 예시 |
| --- | --- | --- |
| Inbound | 다른 시스템이 EC2로 연결 시작 | 사용자 브라우저 → EC2 TCP 80 |
| Outbound | EC2가 다른 시스템으로 연결 시작 | 패키지 저장소·외부 API 접속 |
| Return traffic | 허용된 연결에 대한 응답 | EC2의 HTTP 응답 |

SG는 Stateful(상태 저장형)이므로 허용된 연결의 응답에 별도의 반대 방향 규칙을 항상 요구하지 않는다. Outbound TCP 80을 추가하는 것은 외부 브라우저가 EC2 TCP 80으로 새로운 연결을 시작할 수 있게 만드는 설정이 아니다.

당시 SSH로 인스턴스에 들어가 curl localhost와 curl http://localhost/index.html을 실행했으며 hello 응답과 httpd active 상태를 확인했다. 이후 Public IP 접속 성공이 기록되어 있다.

| 확인 | 결과가 의미하는 범위 |
| --- | --- |
| systemctl is-active httpd | 서비스 실행 상태 |
| ss -lntp | 서비스의 실제 Listen 주소·포트 |
| curl localhost | 루프백 경로의 응답 |
| 외부 클라이언트의 HTTP 요청 | 인터넷 경로 및 서비스 응답 |
| DNS 조회 | 이름과 주소의 관계 |

실습에서처럼 접속 방향을 기준으로 SG를 검사하면 원인 범위를 줄일 수 있다. 웹서비스가 공개 대상이면 필요한 범위로 HTTP를 허용하고, SSH 관리 포트는 제한된 관리자 출발지에만 허용한다. 실제 서비스에서는 HTTPS도 별도 검토한다.

## 13. A 레코드로 EC2 직접 연결

![A 레코드 직접 접속과 Alias를 이용한 ALB 경유 접속](../../images/kt-cloud-bootcamp-20260526/domain-routing.svg)

Public IP 접속을 확인한 뒤 Route 53에 www 하위 도메인의 A 레코드를 만들었다. 원본의 TTL은 300초, 단순 라우팅으로 기록되어 있다.

| 항목 | 공개용 예시 |
| --- | --- |
| 이름 | www.example.com |
| 타입 | A |
| 값 | 192.0.2.10 |
| TTL | 300초 |
| Routing policy | Simple |

192.0.2.10은 문서용으로 예약된 IPv4 주소이며 실제 EC2 접속용 주소가 아니다. example.com은 설명용 도메인이다. 위 값을 직접 등록해서 인터넷 서비스가 동작하는 것이 아니다.

일반 A 레코드는 IPv4 주소를 반환한다. EC2의 자동 할당 Public IPv4는 중지 후 시작 같은 수명주기 동작에 따라 변경될 수 있다. 이 경우 A 레코드가 예전 주소를 가리킬 수 있으므로 EIP를 사용하거나 DNS·로드밸런서 설계를 검토한다. EIP를 쓴다고 단일 EC2 장애가 해결되는 것은 아니다.

| 레코드 | 값 | 고려할 점 |
| --- | --- | --- |
| A | IPv4 주소 | 주소가 바뀌면 레코드 변경 필요 |
| AAAA | IPv6 주소 | IPv6 도달성 필요 |
| CNAME | 다른 도메인 이름 | 동일 이름의 다른 일반 레코드와 공존 제한, Zone Apex 사용 불가 |
| Route 53 Alias | 지원하는 AWS 리소스 또는 같은 Zone의 지원 대상 | A/AAAA 등 레코드 타입으로 응답, AWS 리소스의 기본 TTL 사용 |

Alias는 일반 DNS에 별도 wire 레코드 타입으로 나타나는 것이 아니라 Route 53의 기능이다. ALB를 가리키는 A Alias 조회에는 IPv4 응답이 반환된다. CNAME처럼 반드시 도메인 이름 자체가 응답으로 반환되는 것은 아니다.

## 14. ALB와 Target Group

ALB (Application Load Balancer, 에이엘비)는 HTTP/HTTPS 요청의 호스트·경로 등의 정보를 이용해 대상 그룹으로 전달할 수 있는 L7 Load Balancer다. 지난주 CLB와 달리 Listener Rule 및 Target Group을 사용한다.

| 구성 요소 | 역할 |
| --- | --- |
| Load Balancer | 외부 또는 내부 서비스 진입점 |
| Listener | 수신 프로토콜과 포트 |
| Listener Rule | 요청 조건과 전달 동작 |
| Target Group(대상 그룹) | 전달 대상과 프로토콜·포트·상태 검사 설정 |
| Registered Target | EC2 인스턴스 등 실제 요청 처리 대상 |

이번 실습에서 Target Group에 EC2 인스턴스 한 대를 등록했다. 따라서 ALB를 구성했다는 사실만으로 다중 백엔드 고가용성이나 장애 전환이 검증된 것은 아니다. 실제 ALB 생성 시 지원되는 가용 영역과 서브넷 요건을 확인하고 대상 AZ가 활성화되어 있어야 한다.

| 설정 | 당시 기록 |
| --- | --- |
| Listener | HTTP 80 |
| Target Type | Instance |
| Backend protocol/port | HTTP 80 |
| Protocol version | HTTP1 |
| Target 수 | EC2 1대 |
| Health Check | HTTP, /index.html |

서비스 요청에 필요한 연결과 상태 검사에 필요한 연결은 모두 ALB 노드에서 대상 서버로 가능해야 한다. ALB의 주소는 서비스가 관리하므로 고정된 IP 목록을 A 레코드에 복사해 유지하는 대신 DNS 이름이나 지원되는 Alias를 이용한다.

## 15. Health Check Timeout 장애

![ALB의 외부 Listener 경로와 Target Health Check 경로](../../images/kt-cloud-bootcamp-20260526/alb-health.svg)

Health Check는 Load Balancer가 대상 서버의 응답을 주기적으로 확인해 대상 상태를 판단하는 기능이다. 원본에 기록된 설정은 다음과 같다.

| 항목 | 기록값 |
| --- | --- |
| Protocol | HTTP |
| Path | /index.html |
| Port | traffic-port |
| Success codes | 200 |
| Interval | 30초 |
| Healthy threshold | 5 |
| Unhealthy threshold | 2 |

traffic-port는 대상이 등록되어 트래픽을 받는 포트를 검사 대상으로 사용한다는 의미다. Healthy threshold는 비정상 상태의 대상이 정상 판정으로 돌아오기 위한 연속 성공 횟수 등 상태 전이에 적용되며, 새로 등록된 대상의 초기 정상 판정과 항상 같은 방식은 아니다. 정확한 회복 시간은 검사 시점·타임아웃·상태에 따라 달라져 임계값만으로 실측 복구 시간을 계산할 수 없다.

실습 중 Target Group에서 Unhealthy와 Request timed out이 표시되었다. EC2에 SSH로 접속해 로컬 웹서버 상태를 점검했다.

```text
curl localhost                    -> hello
curl http://localhost/index.html  -> hello
httpd                            -> active (running)
Target Group                     -> Unhealthy / Request timed out
```

위는 원본에 기록된 결과를 요약한 것이다. localhost 응답이 정상이라는 사실은 로컬 웹서비스가 동작하고 있다는 증거지만 ALB에서 EC2로 연결할 수 있다는 증거는 아니다. 타임아웃만으로 SG가 확정 원인이라고 할 수도 없다. 다음과 같은 순서로 범위를 좁힐 수 있다.

| 확인 단계 | 점검 사항 |
| --- | --- |
| 서버 내부 | 서비스 실행, Listen 주소, /index.html 응답 코드 |
| Target 등록 | 올바른 인스턴스, 포트, Target Group |
| Listener | 올바른 Rule에서 해당 Target Group 참조 |
| AZ | 대상 AZ가 Load Balancer에서 활성화되었는지 |
| ALB SG | 대상 포트 및 Health Check 포트로 outbound 허용 |
| EC2 SG | ALB SG로부터 HTTP/Health Check inbound 허용 |
| NACL·OS 방화벽 | 요청과 응답에 필요한 경로·포트 허용 |
| 응답 조건 | Host 헤더, 경로, 코드, 응답 시간, 서버 로그 |

운영 권장 구조는 외부 웹 사용자가 ALB로 접속하고 EC2의 HTTP 인바운드는 ALB SG에서 오는 연결로 제한하는 방식이다. Health Check가 다른 포트를 사용하면 그 포트도 고려한다. Private 백엔드에서는 불필요한 공인 주소 없이도 ALB의 사설 네트워크 경로를 사용할 수 있다.

```bash
# EC2에서 읽기 전용 확인 예시
sudo ss -lntp
curl -i http://127.0.0.1/index.html
sudo journalctl -u httpd -b --no-pager -n 50
sudo tail -n 30 /var/log/httpd/access_log
```

```bash
# 승인된 AWS CLI 환경에서 조회하는 예시
# TG_ARN은 실제 권한이 있는 대상 그룹의 ARN을 설정
: "${TG_ARN:?Set the approved target group ARN}"
aws elbv2 describe-target-health --target-group-arn "$TG_ARN"
```

CLI 호출에는 적절한 리전·IAM 권한이 필요하다. 실제 실습에서 CLI로 실행했다고 주장하지 않는다. ALB는 모든 대상이 정상 상태일 때만 요청을 보낸다고 단정할 수 없다. AWS 문서상 모든 등록 대상이 동시에 비정상인 경우에는 fail-open 동작이 가능하므로 모니터링과 서비스 응답 확인이 함께 필요하다.

원본에는 이 타임아웃의 최종 원인 확정, 특정 규칙을 바꾼 후 Healthy로 전환된 로그가 명확히 남아 있지 않다. 따라서 장애 분석에 필요한 점검 항목까지만 기록하고 복구 성공은 미확인 상태로 둔다.

## 16. Route 53 Alias로 ALB 연결

마지막에는 alb 하위 도메인을 ALB로 연결하기 위해 Route 53의 A Alias를 설정하는 흐름을 실습했다.

| 항목 | 공개용 구성 |
| --- | --- |
| 레코드 이름 | alb.example.com |
| 타입 | A |
| Alias | 활성 |
| 대상 | 해당 리전의 Internet-facing ALB |
| TTL | AWS 리소스에 대해 Route 53이 대상의 TTL 사용 |

사용자가 alb.example.com을 조회하면 DNS 응답으로 받은 ALB 주소에 HTTP 요청을 보낸다. 이후 ALB Listener가 대상 그룹의 EC2로 연결한다. Route 53은 HTTP 프록시가 아니고 ALB는 권한 DNS 서버가 아니다. 서로 다른 계층의 기능을 담당한다.

Zone Apex(영역의 최상위 이름)에는 일반 CNAME을 만들 수 없으므로 지원되는 AWS 리소스를 가리킬 때 Alias가 유용하다. Alias가 모든 외부 도메인을 자유롭게 가리키는 범용 CNAME 대체 기능인 것은 아니다. 실제 대상 지원 여부를 확인한다.

```bash
# 승인된 실제 실습 도메인 및 ALB DNS로 설정한 뒤 조회/접속
: "${APP_DOMAIN:?Set the approved application domain}"
: "${ALB_DNS:?Set the approved ALB DNS}"
dig "$APP_DOMAIN" A
dig "$ALB_DNS" A
curl -i --connect-timeout 5 --max-time 10 "http://$ALB_DNS/"
curl -i --connect-timeout 5 --max-time 10 "http://$APP_DOMAIN/"
```

ALB DNS 직접 접속과 커스텀 도메인 접속을 분리하면 DNS 문제와 로드밸런싱 문제를 구분하기 쉽다. 호스트 기반 Listener Rule을 사용하는 경우에는 Host 헤더 조건도 고려한다. 실제 도메인으로 HTTPS를 사용하려면 인증서와 443 Listener, 보안 정책 및 리다이렉트 등을 별도로 설정한다.

원본에는 Alias 레코드 생성 흐름이 기록되어 있지만 최종 커스텀 도메인의 HTTP 상태 코드 및 ALB 대상의 Healthy 전환까지 입증하는 별도 출력은 확인하지 못했다. DNS 설정 수행과 종단 간 서비스 성공을 구분한다.

## 17. 검증 범위와 운영 점검 순서

| 항목 | 원본에서 확인한 관찰 | 판단 |
| --- | --- | --- |
| NFS Export | 두 클라이언트에서 공유 목록 확인 | 목록 조회 기록 |
| NFS 공유 | server1에서 생성, server3 조회·수정, server1 내용 확인 | 기본 공유 기능 확인 |
| fstab | 설정 추가 및 재부팅 실행 기록 | 재부팅 후 최종 출력 미확인 |
| EC2 웹서버 | hello·active 및 Public IP 접속 성공 기록 | 직접 웹 경로 확인 |
| SG 방향 | HTTP Outbound와 Inbound 혼동 | 확인된 초기 접속 장애 원인 |
| DNS | NS 위임 및 A/Alias 설정 흐름 기록 | 설정 기록, 외부 Resolver 전체 검증 아님 |
| ALB | 대상 등록 및 Unhealthy / Request timed out | 최종 복구·도메인 경유 HTTP 성공 미확인 |

장애를 점검할 때는 관찰된 증상을 기준으로 관련 계층을 분리한다.

| 증상 | 먼저 확인 | 다음 확인 |
| --- | --- | --- |
| showmount 실패 | 서버 서비스, MOUNT 프로토콜 지원 | NFS 버전·방화벽·Export |
| NFS Mount 실패 | 서버 주소, Export 경로, TCP 연결 | 허용 클라이언트, NFS 버전, 서버 로그 |
| Mount 이후 쓰기 실패 | 실제 마운트 여부, UID/GID, 파일 권한 | root_squash, ACL, SELinux |
| 재부팅 후 경로 없음 | fstab, mount/automount 유닛 | 네트워크 의존성, 원격 서버 상태 |
| DNS 조회 실패 | NS 위임, 레코드 이름과 Hosted Zone | 권한 서버, TTL, DNSSEC |
| IP 접속 실패·로컬 성공 | SG inbound, Public IP, Route Table | NACL, Listen 주소, OS 방화벽 |
| ALB Target Timeout | Target 등록·Health Check 포트·경로 | ALB outbound, EC2 inbound, AZ, 서버 로그 |

실습 마지막에 강사가 실습 리소스를 삭제했다고 원본에 기록되어 있다. 개별 EC2·ALB·Hosted Zone의 삭제 완료 상태, 정확한 비용 및 도메인의 등록 갱신 상태는 이번 자료만으로 확정할 수 없다. 실습이 끝난 뒤 리소스 목록과 청구 내역을 확인하고, 사용하지 않는 DNS 레코드 및 과금 대상 리소스를 담당자 권한에 따라 정리하는 습관이 필요하다. 등록 기관의 도메인 갱신과 Route 53 Hosted Zone 비용은 별개다.

오늘의 내용은 다음 날 KVM 실습에서 여러 컴퓨트 노드가 공유 디스크에 접근하는 구조로 이어진다. 저장소 접근 방식과 DNS·서비스 접속 경로를 따로 이해해야 이후 가상 머신 이동, 로드밸런서 구성 및 장애 분석에도 적용할 수 있다.

## 참고 자료

- [RHEL 8 - Deploying an NFS server](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/8/html/deploying_different_types_of_servers/deploying-an-nfs-server_deploying-different-types-of-servers)
- [RHEL 8 - Managing file systems](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/8/html-single/managing_file_systems/index)
- [RHEL 8 - Securing networks](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/8/html-single/securing_networks/securing_networks)
- [Amazon EFS - Using VPC security groups](https://docs.aws.amazon.com/efs/latest/ug/network-access.html)
- [Route 53 - How internet traffic is routed](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/welcome-dns-service.html)
- [Route 53 - Making Route 53 the DNS service for a domain in use](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/migrate-dns-domain-in-use.html)
- [Route 53 - Choosing between alias and non-alias records](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-choosing-alias-non-alias.html)
- [EC2 - User data](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/user-data.html)
- [ALB - Target group health checks](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html)
- [ALB - Troubleshooting](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html)
