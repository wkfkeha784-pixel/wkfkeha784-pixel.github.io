---
title: "05.20 - Rocky Linux 설치, 초기 설정 및 기본 명령어"
date: 2026-12-03
draft: false
record_period: "학습일 2026.05.20"
description: "Rocky Linux 8.10 GUI·Minimal VM 설치, 파티셔닝과 LVM, SSH·네트워크 초기 설정, 기본 명령어 및 Shell과 SSH 인증 퀴즈."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 2주차"]
record_type: "daily"
study_date: "2026-05-20"
tags: ["KT Cloud Bootcamp", "Linux", "Rocky Linux", "VMware", "Bash", "SSH", "LVM", "Network"]
---

그동안 GNS3의 라우터와 AWS EC2를 중심으로 실습했다면, 오늘부터는 Linux 서버 자체를 설치하고 운영하는 방법을 공부했다. VMware에 Rocky Linux 서버 두 대를 설치하고 네트워크와 원격 접속을 설정한 뒤, 파일과 텍스트를 다루는 명령어를 실습했다.

[부트캠프 2주차 학습기록](../kt-cloud-bootcamp-week-02/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. Linux Kernel과 배포판

Linux는 엄밀히 말해 Linus Torvalds가 개발을 시작한 커널이다. Unix 계열 운영체제와 MINIX의 등장 배경을 살펴보고, 커널과 GNU 사용자 공간 도구가 결합된 배포판의 의미를 공부했다.

![Linux 사용자 공간과 커널, 하드웨어의 관계](../../images/kt-cloud-bootcamp-20260520/linux-layers.svg)

| 구성 | 역할 | 예시 |
| --- | --- | --- |
| Hardware | 연산·저장·통신 자원 | CPU, RAM, Disk, NIC |
| Kernel | 자원 관리, 프로세스 스케줄링, 시스템 호출 | Linux Kernel |
| Shell | 명령어 해석, 실행, 입출력 제어 | Bash |
| Application | 사용자가 실행하는 프로그램 | vim, git, curl |
| Service | 지속적으로 기능을 제공하는 프로그램 | sshd, httpd |

Shell은 사용자 공간의 프로그램이다. 예를 들어 ls를 입력하면 Bash가 명령을 해석해 프로그램을 실행하고, ls는 시스템 호출 등을 이용해 커널에 파일시스템 정보를 요청한다. 모든 애플리케이션이 Shell을 거쳐 커널 기능을 이용하는 것은 아니다.

커널만 설치한다고 일반적인 서버 운영 환경이 완성되지는 않는다. 배포판은 커널과 라이브러리, 사용자 공간 도구, 패키지 관리자, 서비스 관리 도구 및 설치·업데이트 체계를 함께 제공한다.

| 계열 | 배포판 | 대표 패키지 도구 |
| --- | --- | --- |
| Debian 계열 | Debian, Ubuntu | apt, dpkg |
| Red Hat 계열 | Fedora, RHEL, Rocky Linux | dnf, rpm |

수업에서는 Fedora의 빠른 기술 도입, RHEL의 기업용 운영·지원, 기존 CentOS Linux와 Rocky Linux의 관계를 살펴보았다. 이 관계가 단순히 한 배포판이 다른 배포판으로 순차 변경된 역사라는 뜻은 아니다. 기존 CentOS Linux의 종료와 CentOS Stream으로의 전환을 배경으로 Rocky Linux가 등장했다.

GNU 프로젝트와 GPL의 목적도 함께 학습했다. GPL은 자유로운 사용·수정·재배포를 보장하는 라이선스 계열이다. 배포 시 적용되는 소스 제공 의무와 조건을 라이선스별로 확인해야 하며, GPL 프로그램을 사용하거나 내부적으로 수정한다는 이유만으로 모든 내부 소스가 공개되어야 하는 것은 아니다.

## 2. Rocky Linux VM 두 대 설치

![VMware VMnet8 NAT에 연결된 GUI와 Minimal 서버](../../images/kt-cloud-bootcamp-20260520/vm-lab.svg)

오늘 실습에 사용한 배포판은 Rocky Linux 8.10이다. 원본 노트의 VM 사양과 설치 유형은 다음과 같다. 네트워크 주소는 공개용 사설 대역으로 치환했다.

| 구성 | server1 | server2 |
| --- | --- | --- |
| CPU | 4 vCPU (1 socket, 4 cores) | 2 vCPU (1 socket, 2 cores) |
| RAM | 4GB | 2GB |
| Disk | 40GB | 20GB |
| 설치 유형 | Server with GUI | Minimal Install |
| 네트워크 | VMnet8 NAT | VMnet8 NAT |
| 예시 IPv4 | 10.20.8.101/24 | 10.20.8.102/24 |
| 예시 Gateway | 10.20.8.2 | 10.20.8.2 |
| DNS (수업 설정) | 8.8.8.8 | 8.8.8.8 |

server1은 그래픽 설치 및 설정 화면을 확인하는 학습 환경이고, server2는 최소 패키지로 CLI 중심의 운영 환경을 경험하기 위해 만들었다. Minimal Install이 모든 서비스에 적합하다는 뜻은 아니며 필요한 패키지와 보안 업데이트는 별도로 관리해야 한다.

### 서버 실행 방식

| 방식 | 특징 |
| --- | --- |
| Bare Metal | 물리 서버에 OS 직접 설치 |
| VM | Hypervisor를 이용해 독립적인 게스트 OS 실행 |
| Cloud | API로 컴퓨트·네트워크·저장소 등의 자원 제공 |
| Container | 호스트 커널을 이용해 프로세스 실행 환경 격리 |

이번 실습은 Windows Host에서 VMware Workstation을 이용한 서버 가상화다. 가상 CPU는 물리 CPU를 전용으로 점유한다는 의미가 아니며 호스트의 실제 자원과 Hypervisor 스케줄링에 영향을 받는다.

| 이미지 | 사용 방식 |
| --- | --- |
| ISO | 설치 프로그램으로 OS, 사용자, 디스크, 네트워크 등을 구성 |
| Cloud Image | 이미 설치된 OS 이미지를 기반으로 인스턴스 생성 |
| qcow2/raw | 가상 디스크 이미지 형식의 예 |

이번에는 ISO로 직접 설치했다. 이후 Cloud Image를 이용하면 이미 설치된 OS를 빠르게 배포하고 cloud-init 등으로 초기 설정을 적용할 수 있다. 이는 이후 실습과 연결되는 개념이며 이날 cloud-init을 수행한 기록은 아니다.

원본에는 server1의 최초 GUI 부팅 시 License Information 화면과 동의 절차도 남아 있다. 당시 화면에 대한 기록이며 배포판 버전·설치 옵션에 따라 최초 부팅 화면은 다를 수 있다.

## 3. 파티셔닝과 Linux 파일시스템

![루트 디렉토리와 별도 마운트 지점, Swap의 관계](../../images/kt-cloud-bootcamp-20260520/filesystem-lvm.svg)

Linux는 최상위 루트 디렉토리(/) 아래에 파일시스템을 연결한다. 저장장치의 파티션이나 논리 볼륨을 특정 디렉토리에 마운트할 수 있다.

| 경로 | 용도 |
| --- | --- |
| / | 파일시스템 트리의 최상위 |
| /boot | 커널·부트로더 관련 파일 |
| /etc | 시스템 및 서비스 설정 |
| /usr | 프로그램·라이브러리 등 |
| /bin | 기본 실행 파일 경로(현대 배포판에서는 /usr/bin으로 연결될 수 있음) |
| /home | 일반 사용자 홈 |
| /root | root 사용자 홈 |
| /var | 로그·캐시·서비스 데이터 등 변동 데이터 |
| /tmp | 임시 파일 |
| /dev | 장치 파일 |

Swap은 메모리 페이지를 보조 저장장치에 보관할 수 있는 영역이다. 일반 디렉토리처럼 마운트하지 않으며 RAM을 같은 성능으로 대체하지 않는다.

### 수동 파티셔닝 계획

| 구분 | server1 (40GB) | server2 (20GB) |
| --- | --- | --- |
| Swap | 4GB | 2GB |
| /boot | 2GB | 1GB |
| /home | 10GB | 5GB |
| / | 나머지 | 나머지 |

위 값은 설치 계획이다. 실제 파일시스템 크기는 설치 화면의 GB/GiB 단위, 정렬, 메타데이터 및 부팅 방식에 따른 추가 파티션 등에 따라 달라질 수 있다. 원본 설치 노트의 화면 수치는 결과 예시로 기록되어 있어 정확한 최종 할당량으로 단정하지 않았다.

자동 파티셔닝도 별도 /boot, LVM, /home 등을 구성할 수 있다. 수동 파티셔닝의 장점은 운영 목적에 맞춰 할당 구조를 직접 선택할 수 있다는 점이다. 예를 들어 /var/log와 /home의 사용량 증가가 루트 파일시스템에 영향을 주지 않도록 별도 볼륨으로 분리할 수 있다. 이날 /var를 별도로 분리했다는 기록은 없으므로 이 내용은 운영 설계 예시다.

### LVM (Logical Volume Manager)

원본 설치 노트에는 /boot를 별도 파티션으로 구성하고 root, home, swap을 LVM 논리 볼륨으로 구성하는 예가 있다.

| 계층 | 의미 |
| --- | --- |
| PV (Physical Volume) | LVM이 사용할 디스크 또는 파티션 |
| VG (Volume Group) | PV를 묶은 저장 공간 Pool |
| LV (Logical Volume) | VG에서 할당한 논리 볼륨 |

> [!WARNING]
> LVM은 디스크 추가와 용량 확장에 유용하지만, 논리 볼륨 크기를 바꾸면 파일시스템도 별도로 조정해야 할 수 있다. 모든 파일시스템이 축소를 지원하는 것은 아니다. 실제 변경 전 파일시스템 종류와 사용량, 백업 및 복구 방법을 확인한다.

설치 후 다음 명령으로 확인할 수 있다. 이는 재현용 점검 명령이며 당시 출력을 새로 측정한 것은 아니다.

```bash {class="copy-code"}
lsblk -f
df -hT
findmnt
swapon --show
sudo pvs
sudo vgs
sudo lvs
```

lsblk는 블록 장치와 파일시스템 관계, df는 마운트된 파일시스템 사용량, findmnt는 마운트 구조를 확인한다. 원본에서는 Ceph와 GlusterFS 같은 분산 스토리지도 개념적으로 언급했지만 실제 분산 스토리지 구축은 하지 않았다.

## 4. Console과 SSH 접속

| 접속 방식 | 특징 |
| --- | --- |
| Console | VMware 화면 등에서 직접 로그인, 게스트 IP 연결이 없어도 접근 가능 |
| Telnet | 일반적으로 TCP 23, 평문 원격 접속 |
| SSH | 일반적으로 TCP 22, 암호화된 원격 접속 |
| RDP/VNC | 그래픽 환경의 원격 접속 방식 |

당시 MobaXterm으로 두 서버의 root 계정에 SSH 접속했다. 이는 격리된 교육 환경의 실습 기록이다. 운영에서는 일반 관리 계정과 sudo, 제한된 관리망 및 키 인증을 사용하고 root의 직접 원격 접속은 정책에 맞게 제한한다.

프롬프트 예시:

```text
[root@server1 ~]#
```

root는 사용자, server1은 호스트명, ~는 홈 디렉토리, #는 관례적으로 관리자 프롬프트를 나타낸다. 실제 권한은 프롬프트 모양이 아니라 id 등으로 확인한다.

## 5. 네트워크 초기 점검

두 VM은 같은 VMnet8 NAT 네트워크에 연결되어 있다. 같은 서브넷의 서버끼리는 직접 통신하고, 외부 네트워크로 향할 때는 기본 게이트웨이와 호스트 측 NAT를 사용한다.

| 항목 | 점검 명령 | 확인 내용 |
| --- | --- | --- |
| 인터페이스 | ip a | ens160 주소·상태 |
| 경로 | ip route | Connected Route, Default Route |
| DNS | cat /etc/resolv.conf | Resolver 설정 |
| 장치 | nmcli device status | NetworkManager 연결 상태 |
| 프로파일 | nmcli connection show | 연결 설정 |
| 상세 | nmcli device show ens160 | IPv4, Gateway, DNS |

원본의 ens160과 네트워크 관계를 유지한 예시 라우팅 출력:

```text
default via 10.20.8.2 dev ens160
10.20.8.0/24 dev ens160 proto kernel scope link src 10.20.8.101
```

lo는 Loopback 인터페이스로 IPv4 127.0.0.1 및 IPv6 ::1 주소를 가진다. GUI 환경의 가상화 관련 구성에서는 virbr0 같은 가상 브리지가 보일 수 있지만, 이날 통신에 사용하는 NIC는 ens160이다.

server1에서 다음 순서로 확인하는 예시:

```bash
ping -c 3 10.20.8.102
ping -c 3 10.20.8.2
ping -c 3 8.8.8.8
getent hosts www.google.com
ping -c 3 www.google.com
```

원본 노트에는 통신 및 이름 해석 점검 절차와 성공 기준, 초기 설정 완료 후 스냅샷 기록이 남아 있다. 개별 ping 출력의 0% 손실은 예시·성공 기준으로 제시되어 있으므로 이날 모든 테스트가 0% 손실이었다고 주장하지 않는다. ICMP가 차단된 환경에서는 ping 실패만으로 서비스 장애라고 볼 수 없다.

## 6. 이름 해석과 /etc/hosts

![IP 직접 접속과 이름 해석을 거치는 접속의 비교](../../images/kt-cloud-bootcamp-20260520/name-resolution.svg)

IP로 접근할 수 있다고 이름으로 자동 접근할 수 있는 것은 아니다. Linux는 일반적으로 NSS(Name Service Switch)의 hosts 설정에 따라 로컬 파일이나 DNS 등 이름 해석 소스를 선택한다. 수업에서는 /etc/hosts와 DNS의 차이를 중심으로 공부했다.

```bash {class="copy-code"}
grep '^hosts:' /etc/nsswitch.conf
cat /etc/hosts
getent hosts server2
```

아래는 두 서버의 /etc/hosts에 등록한 원본 구성의 공개용 주소 치환 예시다.

```text
10.20.8.101 server1
10.20.8.102 server2
```

수업에서는 echo와 >>로 파일에 추가했다. 운영에서는 기존 중복·충돌 항목을 확인하고 백업한 뒤 sudoedit /etc/hosts로 필요한 항목만 편집하는 방법도 있다. 기존 localhost 항목을 덮어쓰지 않는다.

```bash
getent hosts server2
ping -c 3 server2
```

/etc/hosts는 로컬 파일이므로 두 서버가 서로 이름으로 접근하려면 각각 설정해야 한다. /etc/resolv.conf 역시 NetworkManager가 관리할 수 있으므로 영구적인 DNS 변경은 연결 프로파일 설정을 확인해야 한다.

## 7. 패키지·alias와 스냅샷

원본 실습에서 vim, git, curl, wget을 설치했다. Rocky Linux 8에서는 dnf가 기본 패키지 관리 도구이며 yum은 호환 명령으로 사용할 수 있다.

```bash
sudo yum -y install vim git curl wget
```

| 패키지 | 용도 |
| --- | --- |
| vim | 설정 파일 편집 |
| git | 변경 이력·버전 관리 |
| curl | HTTP 응답 및 API 점검 |
| wget | 파일 다운로드 |

저장소 설정은 /etc/yum.repos.d/에서 확인할 수 있다. 패키지 관리자는 의존성 및 저장소 정책에 따라 필요한 패키지를 함께 설치한다. 설치 장애 시 네트워크, DNS, 저장소 활성화 상태와 패키지 이름을 차례로 확인한다.

vi 입력 시 vim을 실행하도록 두 서버에 alias를 설정했다.

```bash
alias vi='vim'
```

원본에서는 해당 줄을 ~/.bashrc에 추가하고 source ~/.bashrc로 반영했다. 현재 계정의 파일이므로 다른 계정에 자동 적용되지는 않는다.

```bash
source ~/.bashrc
type vi
```

Bash 시작 파일의 적용 여부는 로그인 Shell, 비로그인 대화형 Shell, 비대화형 Shell에 따라 다르다. 모든 Shell이 항상 동일한 순서로 ~/.bashrc를 읽는 것은 아니다.

원본에는 설치·IP·SSH·hosts·패키지·alias 설정 후 두 VM 모두 스냅샷을 저장했다고 기록되어 있다. 스냅샷은 실습 중 설정을 되돌리기 위한 복구 지점이며 독립적인 백업을 대신하지 않는다.

종료·재부팅 명령도 공부했다. poweroff, reboot, shutdown 등은 실제 서비스에 영향을 주므로 운영에서 대상 서버와 접속 세션, 서비스 영향 및 승인 범위를 확인한 후 사용한다.

## 8. 기본 명령어와 경로

| 명령 | 용도 |
| --- | --- |
| pwd | 현재 작업 디렉토리 |
| ls / ls -al | 목록 및 숨김 파일·상세 정보 |
| cd / cd - / cd ~ | 루트·이전·홈 디렉토리 이동 |
| mkdir / mkdir -p | 디렉토리 생성 및 부모 경로 생성 |
| touch | 빈 파일 생성 또는 타임스탬프 갱신 |
| cat | 파일 내용 출력 |
| cp / cp -r | 파일 복사·재귀 복사 |
| mv | 이동 또는 이름 변경 |
| rmdir | 빈 디렉토리 제거 |
| rm | 파일 제거 |
| head / tail | 파일 앞부분·뒷부분 확인 |
| more / less | 페이지 단위 내용 확인 |
| tree | 디렉토리 트리(별도 설치가 필요할 수 있음) |
| clear | 터미널 표시 정리 |

상대경로는 현재 디렉토리를 기준으로 하고, 절대경로는 /에서 시작한다. 현재 위치가 /root라면 testlab은 /root/testlab이고 /testlab은 루트 바로 아래의 다른 경로다.

| 표시 | 의미 |
| --- | --- |
| . | 현재 디렉토리 |
| .. | 상위 디렉토리 |
| ~ | 현재 사용자 홈(일반적인 Bash 확장) |
| * | 파일명 패턴 확장(기본적으로 숨김 파일 제외) |

ls -l의 예시를 분해해 보았다.

```text
-rw-r--r--. 1 root root 9 May 20 14:47 test.txt
```

첫 문자는 파일 종류이며 그 뒤의 9문자가 소유자·그룹·그 외 사용자의 권한이다. 링크 수, 소유자, 소유 그룹, 크기, 수정 시각, 이름도 확인할 수 있다. 디렉토리의 x는 내부 경로 탐색 권한이며 파일의 x와 의미가 다르다. 권한의 세부 동작은 다음 수업에서 이어서 학습한다.

### 파일 조작 연습

다음은 원본 명령어를 새로운 임시 디렉토리에서 재현하기 위해 재구성한 예시다. 일반 사용자로 실행하며 기존 파일을 건드리지 않는다.

```bash
lab=$(mktemp -d)
cd "$lab"
pwd
mkdir -p abc/def
touch test1.txt
cp -i test1.txt abc/test2.txt
mv -i test1.txt abc/def/test.txt
mkdir a1 b1
touch {a1,b1}/ab.txt
ls -al
```

Brace Expansion은 Bash가 명령 실행 전에 여러 문자열을 만들어내는 기능이다. touch {a1,b1}/ab.txt는 두 경로로 확장된다. 와일드카드는 이미 존재하는 파일명에 대한 패턴 매칭이라는 점에서 다르다.

> [!WARNING]
> 삭제 명령은 복사·이동과 달리 복구가 어려울 수 있다. rm -r은 하위 항목까지 재귀적으로 처리하고 -f는 확인을 생략한다. 원본 수업의 위험 명령 경고는 실제 실행 절차가 아니다. 삭제가 필요하면 pwd와 ls로 현재 위치 및 대상 경로를 확인하고, 가능하면 작은 대상부터 rm -i를 사용한다. 실습에서는 위 임시 디렉토리에 만든 파일만 다룬다.

## 9. Pipe와 Redirection

![표준 입력·출력·오류와 Pipe 및 파일 Redirection](../../images/kt-cloud-bootcamp-20260520/streams.svg)

| 기호 | 역할 |
| --- | --- |
| > | 표준 출력을 파일로 저장, 기존 파일 내용 잘림 |
| >> | 표준 출력을 파일 뒤에 추가 |
| < | 파일을 표준 입력으로 사용 |
| 2> | 표준 오류를 파일로 보냄 |
| Pipe | 왼쪽 명령의 표준 출력을 오른쪽 명령의 표준 입력으로 연결 |
| << | Here Document로 여러 줄 입력 제공 |

Bash에서 기본 Pipe는 표준 오류까지 자동 전달하지 않는다. Redirection은 Shell이 처리하므로 명령이 실패하더라도 > 때문에 대상 파일이 먼저 비워질 수 있다.

예를 들어 ls -l 결과 중 cfg라는 문자열이 들어간 줄을 확인하려면 다음과 같이 조합한다.

```bash
ls -l | grep cfg
```

grep은 패턴에 해당하는 줄을 찾고 awk는 필드 처리, 출력 및 계산 등을 수행할 수 있는 도구다. ls 결과를 사람이 확인하는 간단한 실습과 달리 자동화에서 파일명을 처리할 때는 공백·개행 등도 고려해야 한다.

### Quiz 1 — Here Document

원본 퀴즈는 여러 줄을 파일에 넣는 방법을 묻는다. 아래는 임시 실습 디렉토리에서 수행하는 예시다.

```bash
cat > a.txt <<'EOF'
hello linux
this is line2
this is line3
EOF

cat >> a.txt <<'EOF'
line4
line5
EOF
cat a.txt
```

EOF는 입력 종료 구분자로 선택한 문자열이지 반드시 EOF라고 써야 하는 고정 예약어가 아니다. 원본의 인용하지 않은 EOF와 달리 예시에서는 'EOF'로 인용해 변수나 명령 치환이 일어나지 않게 했다. 필요한 경우 원본 방식처럼 확장을 허용할 수도 있다.

## 10. Quiz 2 — /etc/passwd 필드 추출

문제 문자열:

```text
user1:x:1000:1000:user1:/home/user1:/bin/bash
```

| 번호 | 내용 |
| --- | --- |
| 1 | 사용자 이름 |
| 2 | 암호 필드 표시(x 등) |
| 3 | UID |
| 4 | GID |
| 5 | 설명(GECOS) |
| 6 | 홈 디렉토리 |
| 7 | 로그인 Shell |

Delimiter는 필드를 나누는 구분자이며 이 예에서는 콜론(:)이다. 7개의 필드 중 홈 디렉토리인 6번째 필드를 출력하고 변수에 저장하는 것이 퀴즈의 목표다.

```bash
userhome=$(echo 'user1:x:1000:1000:user1:/home/user1:/bin/bash' | awk -F ':' '{print $6}')
printf '%s\n' "$userhome"
```

예상 출력: /home/user1

실제 /etc/passwd에 user1이 있는 경우 원본과 같이 grep '^user1:' /etc/passwd의 출력을 awk로 넘길 수 있다. 중앙 계정 관리까지 포함하는 환경이라면 getent passwd user1로 조회하는 편이 적합할 수 있다. user1은 퀴즈의 예시 계정이며 이날 별도로 생성한 결과를 주장하지 않는다.

## 11. Quiz 3 — Shell 변수와 환경변수

| 변수 | 의미 |
| --- | --- |
| PATH | 명령 검색 경로 |
| HOME | 홈 디렉토리 |
| USER | 사용자 이름에 관한 환경 값 |
| SHELL | 기본 Shell을 나타내는 환경 값 |
| LANG | Locale 설정 |
| PWD | 현재 작업 경로 값 |

환경변수는 프로세스가 시작할 때 부모로부터 전달받을 수 있으며 실행 중 직접 수정할 수도 있다. Shell 변수는 기본적으로 외부 프로그램에 전달되지 않고 export를 통해 환경에 포함된다.

새 Bash 세션에서 비교하는 예시:

```bash
unset LAB_NAME
LAB_NAME=linux
bash -c 'printf "child: %s\n" "${LAB_NAME:-not-exported}"'
export LAB_NAME
bash -c 'printf "child: %s\n" "$LAB_NAME"'
```

예상 출력은 child: not-exported, 이어서 child: linux다. 자식 프로세스에서 환경변수를 바꿔도 부모 Shell의 값이 자동 변경되는 것은 아니다.

env, printenv, set의 차이도 공부했다. 환경변수에 인증정보가 들어 있는 경우 전체 출력을 기록하거나 공개하지 않도록 주의한다.

## 12. Quiz 4 — SSH 서버 인증과 사용자 인증

![known_hosts와 authorized_keys의 서로 다른 역할](../../images/kt-cloud-bootcamp-20260520/ssh-auth.svg)

| 구분 | 서버 인증 | 사용자 인증 |
| --- | --- | --- |
| 확인 주체 | 클라이언트 | 서버 |
| 질문 | 접속하려는 서버가 맞는가? | 허용된 사용자인가? |
| 대표 파일 | 클라이언트 ~/.ssh/known_hosts | 대상 계정 ~/.ssh/authorized_keys |
| 키 | 서버 Host Key | 사용자 Key Pair |

known_hosts에는 서버의 호스트 공개키 또는 관련 신뢰 정보가 저장된다. 처음 접속하거나 서버 키가 변경되었다면 신뢰 가능한 경로의 Fingerprint와 비교한다. 경고가 발생했다고 무조건 검증을 해제하거나 파일을 지우는 것은 적절하지 않다.

> [!WARNING]
> authorized_keys는 서버에서 해당 계정으로 인증할 수 있는 사용자 공개키 목록이다. 클라이언트는 개인키를 서버로 보내지 않고 서명으로 키 보유 여부를 증명한다. 개인키는 외부에 노출하거나 서버로 복사하지 않는다.

원본 퀴즈는 RSA 4096 및 Ed25519 키 생성, ssh-copy-id를 이용한 공개키 등록 예시를 다루었다. 실제 키 기반 로그인의 완료 증거가 아니라 풀이 및 재현 절차로 기록되어 있다.

아래는 일반 관리 계정에 별도 파일명으로 키를 만드는 안전한 재현 예시다. 키가 이미 있으면 덮어쓰지 않고, passphrase는 필요에 따라 안전하게 설정한다.

```bash
mkdir -p ~/.ssh
chmod 700 ~/.ssh
if [ ! -e ~/.ssh/id_lab_0520 ] && [ ! -e ~/.ssh/id_lab_0520.pub ]; then
  ssh-keygen -t ed25519 -f ~/.ssh/id_lab_0520
fi
```

대상 서버에 관리 계정이 존재하며 등록 권한을 가진 경우에만 공개키를 등록한다. 아래 labuser는 실제 실습 계정이 아닌 예시다.

```bash
ssh-copy-id -i ~/.ssh/id_lab_0520.pub labuser@server2
ssh -i ~/.ssh/id_lab_0520 labuser@server2
```

원본의 비대화식 키 생성에서 -N ""는 passphrase를 비워 두는 옵션이다. 편의를 위한 무암호화 개인키는 별도 접근 제한과 자동화의 위험 평가가 필요하다. 운영에서는 서버 정책과 키 관리 기준을 따르고 Ed25519가 허용되지 않는 환경에서는 승인된 RSA 등 알고리즘을 선택한다.

## 13. 초기 상태 검증과 장애 점검

| 증상 | 먼저 확인할 항목 |
| --- | --- |
| SSH 접속 실패 | VM 전원, IP·라우팅, sshd 상태, 방화벽, 사용자 인증 |
| IP 통신은 되나 이름 실패 | hosts·NSS·DNS, getent |
| 패키지 설치 실패 | 저장소, DNS, 네트워크, 패키지 이름 |
| alias 적용 실패 | 현재 사용자와 Shell, 시작 파일, type |
| 파일 생성 실패 | 현재 경로, 권한, 파일시스템 여유 |
| SSH 키 인증 실패 | 대상 계정, 공개키 등록·권한·소유권, 서버 정책 |

두 VM을 준비하고 초기 정상 상태를 스냅샷으로 확보했다는 것이 이날 기록의 핵심이다. 개별 예시 명령을 모두 다시 실행하거나 설치 당시 첨부 화면과 출력을 전수 재검증한 것은 아니다.

Linux 운영의 첫 단계는 명령어를 많이 외우는 것보다 현재 접속한 서버와 사용자, 작업 경로, 네트워크 상태를 정확히 아는 것이다. 이후 Shell Script, 사용자·권한, Apache, 방화벽과 SSH 자동화 실습에서도 이 기본 점검 흐름을 사용한다.

## 참고 자료

- [GNU Bash Reference Manual](https://www.gnu.org/software/bash/manual/bash.html)
- [GNU Bash Startup Files](https://www.gnu.org/software/bash/manual/html_node/Bash-Startup-Files.html)
- [Red Hat Enterprise Linux 8 - Configuring and managing networking](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/8/html-single/configuring_and_managing_networking/index)
- [OpenSSH ssh(1) Manual](https://man.openbsd.org/ssh)
- [OpenSSH sshd(8) Manual](https://man.openbsd.org/sshd)
