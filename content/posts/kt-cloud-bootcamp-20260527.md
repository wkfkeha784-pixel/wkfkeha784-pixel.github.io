---
title: "05.27 - KVM 가상화, 공유 스토리지 기반 Live Migration 및 Rocky 이미지 구성"
date: 2026-12-03
draft: false
record_period: "학습일 2026.05.27"
description: "VMware 중첩 가상화, KVM·QEMU·libvirt, NFS 공유 디스크, CirrOS 이미지 기반 VM 생성, Live Migration, Rocky 이미지 커스터마이징과 SSH·HTTP 검증."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 3주차"]
record_type: "daily"
study_date: "2026-05-27"
tags: ["KT Cloud Bootcamp", "Linux", "KVM", "QEMU", "libvirt", "NFS", "Virtualization", "Live Migration", "Cloud Image"]
---

전날 NFS로 여러 Linux 서버가 같은 파일을 읽고 수정하는 실습을 했다. 오늘은 그 공유 저장소에 가상 머신의 디스크를 보관하고, 서로 다른 컴퓨트 노드에서 실행하는 구조로 확장했다. 처음에는 가벼운 CirrOS 이미지로 VM 생성과 이동을 확인하고, 오후에는 Rocky Linux 클라우드 이미지를 수정해 SSH로 접속하고 웹 페이지를 확인했다.

클라우드 콘솔에서 인스턴스를 만들 때는 이미지, CPU, 메모리와 네트워크를 선택하는 화면만 보인다. 이번 수업에서는 이 자원들이 Linux 가상화 계층에서 어떻게 결합되는지 직접 다뤘다. 실습 당시의 주소는 공개용 예시로 바꿨으며, 원본에 남은 결과와 보완한 운영 예시는 구분한다.

[부트캠프 3주차 학습기록](../kt-cloud-bootcamp-week-03/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 노트북 안에 작은 가상화 실습 환경 만들기

![VMware 안에 구성한 두 컴퓨트 노드와 스토리지](../../images/kt-cloud-bootcamp-20260527/nested-lab.svg)

물리 서버 세 대를 따로 준비한 것은 아니다. Windows 노트북에서 VMware Workstation으로 Linux VM 세 대를 만들었다. 그중 compute1과 compute2는 내부에 다시 VM을 실행하는 역할이고, storage는 이미지와 디스크를 보관하는 역할이다.

| 노드 | 구성 기록 (vCPU / RAM / 디스크) | 역할 |
| --- | --- | --- |
| compute1 | 4 / 8GB / 20GB | KVM 호스트 |
| compute2 | 4 / 8GB / 20GB | 두 번째 KVM 호스트, 이동 대상 |
| storage | 2 / 4GB / 80GB | NFS 파일 저장소 |

표는 바깥쪽 실습 VM의 할당 설정이며 내부 게스트의 사양과 다르다. 디스크의 설정 용량과 실제 호스트에서 소비하는 용량도 같지 않을 수 있다. 각 노드가 맡은 역할을 분리해 보는 것이 목적이지, 이 실습 구성이 그대로 고가용성 클러스터라는 뜻은 아니다.

Hypervisor(하이퍼바이저)는 게스트 OS가 사용할 CPU, 메모리와 장치를 관리하는 가상화 계층이다. VMware Workstation은 일반적으로 호스트 OS 위에서 동작하는 Type 2 제품으로 설명한다. KVM은 Linux 커널에 포함된 하드웨어 지원 가상화 기능으로, 일반적으로 Type 1 계열로 분류하지만 Linux 커널과 사용자 공간의 QEMU가 함께 동작한다. 단순히 Type 번호만으로 성능이나 보안성을 판단하지 않는다.

### 중첩 가상화와 CPU 기능

Nested Virtualization(네스티드 버추얼라이제이션, 중첩 가상화)은 VM 내부에 다시 하이퍼바이저를 두는 방식이다. compute 노드에서 KVM을 가속하려면 바깥 하이퍼바이저가 게스트에 Intel VT-x 또는 AMD-V 같은 CPU 가상화 기능을 제공해야 한다. EPT(Extended Page Tables)와 AMD NPT(Nested Page Tables, RVI라고도 함)는 게스트의 메모리 주소를 호스트 물리 메모리에 대응시키는 데 사용하는 하드웨어 기능이다.

compute 노드에서 다음과 같이 지원 상태를 점검할 수 있다.

```bash
lscpu
grep -E 'vmx|svm' /proc/cpuinfo | head
ls -l /dev/kvm
lsmod | grep kvm
virt-host-validate qemu
```

CPU 플래그가 보인다는 것만으로 KVM 실행이 보장되지는 않는다. 장치 노드 존재와 권한, 커널 모듈, 하이퍼바이저 설정, 실제 VM 시작 결과까지 확인해야 한다. 반대로 storage에는 내부 VM을 실행할 계획이 없으므로 중첩 가상화 기능이 필수는 아니다.

원본 수업 노트에는 VMware에서 VT-x/EPT 관련 오류가 발생할 수 있다는 설명이 있다. BIOS/UEFI 설정, VMware 버전, Windows의 Hyper-V 기반 가상화 및 VBS 정책 등이 영향을 줄 수 있다. 이번 기록만으로 특정 Windows 보안 기능이 실제 오류 원인이었다고 확정할 수 없으므로 보안 기능을 무조건 끄는 방법을 일반적인 해결책으로 사용하지 않는다.

## 2. KVM, QEMU, libvirt의 역할

![관리 도구와 libvirt, QEMU, KVM 실행 계층](../../images/kt-cloud-bootcamp-20260527/virtualization-stack.svg)

| 구성요소 | 역할 | 실습에서 사용한 방법 |
| --- | --- | --- |
| KVM (Kernel-based Virtual Machine, 케이브이엠) | Linux 커널에서 CPU 가상화를 제공 | compute에서 게스트 실행 |
| QEMU (큐에뮤) | 가상 장치·CPU 실행 모델을 제공하는 사용자 공간 프로그램 | qcow2 디스크와 가상 NIC 연결 |
| libvirt (리브버트) | VM·네트워크·스토리지 등의 관리 API와 서비스 | 도메인 및 네트워크 정의 |
| virsh (버시) | libvirt를 CLI(Command Line Interface)로 제어 | 목록·상태·XML 확인 |
| virt-manager (버트 매니저) | libvirt GUI 관리 도구 | VM 콘솔·원격 호스트·이동 |
| virt-install | VM 정의 및 생성 | 준비된 이미지로 부팅 |
| libguestfs / virt-customize | 게스트 디스크를 오프라인에서 검사·수정 | Rocky 이미지 초기 설정 |

QEMU는 KVM 가속을 이용할 수 있지만 KVM 자체와 같은 프로그램은 아니다. 예를 들어 x86 게스트를 x86 호스트에서 실행할 때 KVM 가속을 사용할 수 있고, 다른 CPU 아키텍처를 소프트웨어로 흉내 낼 때는 QEMU의 TCG(Tiny Code Generator)를 이용하는 에뮬레이션이 가능하다. 후자의 속도는 워크로드에 따라 달라지며 KVM 가속과 같은 실행 방식은 아니다.

libvirt가 관리하는 VM을 Domain(도메인)이라고 부른다. virsh와 virt-manager는 관리 API에 접근하는 서로 다른 인터페이스다. 동일한 호스트와 URI에 접속하면 같은 관리 대상을 확인할 수 있다. 시스템 URI와 사용자 세션 URI는 다른 도메인 목록과 권한을 가질 수 있다는 점에 주의한다.

Rocky/RHEL 계열에서 수업에 사용한 패키지는 qemu-kvm, libvirt, virt-install, virt-manager, nfs-utils, libguestfs-tools 등이었다. 설치 전 배포판 및 저장소에 맞는 이름을 확인한다. 당시에는 libvirtd를 사용했지만 배포판과 libvirt 버전에 따라 virtqemud 등 모듈형 데몬 구성이 있을 수 있다.

```bash {class="copy-code"}
virsh -c qemu:///system version
virsh -c qemu:///system list --all
systemctl status libvirtd
```

마지막 명령은 monolithic libvirtd 환경 기준이다. 모듈형 환경이라면 실제 구성에 맞는 서비스와 소켓을 확인한다. 빈 도메인 목록은 VM이 아직 없다면 정상이다.

## 3. 관리망과 인터넷 연결망을 분리한 이유

![두 NIC의 관리망·외부 통신 경로](../../images/kt-cloud-bootcamp-20260527/host-network.svg)

각 실습 노드에는 VMware 가상 NIC 두 개를 붙였다.

| VMware 네트워크 | 예시 대역 | 용도 |
| --- | --- | --- |
| VMnet8 (NAT) | 10.20.8.0/24 | 패키지 설치, DNS, 인터넷 연결 |
| VMnet1 (Host-only) | 10.20.1.0/24 | SSH 관리, 컴퓨트 간 통신, NFS |
| VMnet8 예시 Gateway | 10.20.8.2 | VMware NAT 쪽 기본 경로 |

Host-only는 호스트와 해당 가상 네트워크에 연결된 VM 사이의 통신을 제공한다. 별도 라우팅 없이 외부 인터넷으로 나가는 망은 아니며 호스트와도 완전히 격리된다는 뜻은 아니다. VMnet 이름과 주소는 VMware 설정에 따라 달라질 수 있다.

| 노드 | 관리망 예시 주소 |
| --- | --- |
| compute1 | 10.20.1.201 |
| compute2 | 10.20.1.202 |
| storage | 10.20.1.200 |

이 예시에서는 내부망에 별도의 기본 게이트웨이를 주지 않고 외부 연결망에 기본 경로를 둔다. 호스트명은 DNS 또는 /etc/hosts로 해석할 수 있다. /etc/hosts는 해당 서버 로컬의 이름 해석이며 중앙 DNS 설정과 동일하지 않다.

### compute1 인터넷 연결 장애

당시 compute1에서 내부 노드 간 통신은 가능했으나 인터넷이 되지 않았다. ip route를 확인하니 기본 게이트웨이가 VMware NAT의 주소가 아닌 다른 주소로 설정되어 있었다. 임시 라우팅 변경과 ifcfg 설정 파일 수정을 통해 기본 경로를 바로잡고 NetworkManager를 재적용했다는 기록이 있다.

```bash
ip -br addr
ip route
ip route get 1.1.1.1
ping -c 3 10.20.8.2
getent hosts example.com
```

| 증상 | 우선 확인 |
| --- | --- |
| 내부 노드도 통신 불가 | NIC 연결, 주소·프리픽스, VMware 가상망 |
| Gateway까지 통신 불가 | 외부 NIC와 NAT 네트워크 설정 |
| Gateway는 되지만 외부 IP 실패 | 기본 경로, NAT, 상위망 |
| 외부 IP는 되지만 도메인 실패 | DNS 서버, Resolver |
| ICMP만 실패 | 방화벽의 ICMP 정책과 실제 TCP 서비스 별도 확인 |

임시 ip route 수정은 활성 커널 라우팅 테이블을 바꾸는 작업이므로 재부팅이나 프로필 재활성화 후에도 유지된다고 보장할 수 없다. NetworkManager 사용 환경에서는 실제 활성 프로필을 찾아 영구 설정과 활성 상태를 비교한다.

```bash
nmcli connection show --active
nmcli device status
nmcli -f ipv4.addresses,ipv4.gateway,ipv4.never-default connection show "프로필명"
```

영구 변경이 필요하면 검증된 프로필을 수정하고 콘솔에서 적용하는 편이 안전하다. 네트워크 전체를 끄거나 원격 관리 중인 NIC를 내리면 SSH 연결이 끊길 수 있다. 당시 실습의 수정 이후 재부팅 결과나 전체 원격 접속 로그는 남은 텍스트만으로 확정하지 않는다.

## 4. NFS 공유 디스크를 준비한 이유

![한 NFS export를 두 컴퓨트가 동일한 경로로 마운트](../../images/kt-cloud-bootcamp-20260527/shared-disks.svg)

storage의 /shared를 NFS(Network File System, 네트워크 파일 시스템)로 공유하고 compute1·compute2에서 모두 /remote에 연결했다.

VM이 사용하는 디스크 파일을 로컬 디스크에만 저장하면 다른 호스트는 그 파일을 그대로 읽을 수 없다. 이번 구성은 실행 위치가 바뀌더라도 두 호스트가 동일한 저장소의 VM 디스크에 접근할 수 있도록 만든 것이다.

| 경로 | 역할 |
| --- | --- |
| storage:/shared | NFS 서버에서 내보내는 파일시스템 |
| compute1:/remote | 같은 공유 저장소의 첫 번째 클라이언트 경로 |
| compute2:/remote | 같은 공유 저장소의 두 번째 클라이언트 경로 |
| cirros1.img / rocky1.qcow2 | 각 인스턴스가 사용하는 디스크 파일 |

NFS 마운트는 각 compute의 로컬 설정이다. 서버에서 파일을 공유했다고 클라이언트의 /remote가 자동으로 원격 파일시스템으로 바뀌지는 않는다.

NFSv4 기반 검증 예시:

```bash
# storage: 내보내기와 서비스 상태 확인
exportfs -v
systemctl status nfs-server

# 양쪽 compute: 마운트의 실제 출처 확인
getent hosts storage
findmnt --mountpoint /remote
findmnt -T /remote -o TARGET,SOURCE,FSTYPE,OPTIONS
df -hT /remote
```

정상 예시에서는 SOURCE가 storage:/shared, FSTYPE이 nfs 또는 nfs4로 나타난다. showmount -e는 NFSv3의 mountd 기반 조회에 특히 관련되므로 NFSv4 전용 서버에서는 출력이 없거나 접근이 제한될 수 있다. 실제 마운트 가능 여부와 같은 검사로 보면 안 된다.

당시 NFS 접근을 쉽게 하기 위해 넓은 공유 범위, no_root_squash, 777 권한, QEMU root 실행과 방화벽·SELinux 완화가 사용되거나 준비됐다. 방화벽 중지 후 동작을 확인했다는 기록도 있다. 이는 교육 환경의 편의 설정이다. 운영에서 이를 그대로 사용하지 않는다.

| 실습 편의 설정 | 운영 고려 사항 |
| --- | --- |
| 넓은 export 범위 | 필요한 compute 주소만 허용 |
| 777 권한 | 지정된 서비스 UID/GID와 최소 권한 |
| no_root_squash | 기본 root_squash 유지 검토, 실제 QEMU 계정 권한 설계 |
| QEMU root 실행 | 배포판 기본 제한된 서비스 계정 및 sVirt 유지 |
| 방화벽 중지 | 필요한 클라이언트에서 필요한 NFS 포트만 허용 |
| SELinux 완화 | AVC 로그, 파일 레이블 및 NFS 가상화 정책 점검 |

sVirt는 SELinux 기반으로 가상 머신 프로세스와 디스크 접근을 격리하는 기능이다. RHEL 8 환경에는 virt_use_nfs 같은 SELinux Boolean(정책에서 조건부로 기능을 허용하는 설정)이 있다. 적용 전 실제 배포판 정책과 허용 범위를 확인하며, 모든 SELinux 제약을 우회하는 대신 필요한 저장소 접근만 허용한다.

```bash
getenforce
getsebool virt_use_nfs
ls -ld /remote
ls -lZ /remote
ps -eo user,group,comm | grep qemu
```

마운트되어 있어도 QEMU 프로세스가 해당 디스크를 읽고 쓸 수 있는지는 별도 문제다. UID/GID 일치, 파일 소유권, ACL, SELinux, NFS 서버 정책과 저장소 잠금을 함께 확인한다. 공유 디스크 파일을 두 VM이 독립적으로 동시에 쓰면 데이터가 손상될 수 있으므로 마이그레이션 관리 계층의 소유권 전환과 잠금 정책이 필요하다.

### fstab과 부팅 순서

원본에는 양쪽 compute의 /etc/fstab에 NFS를 등록해 영구 마운트를 준비한 기록이 있다. 자동 마운트 예시는 다음과 같다. 저장소와 DNS가 정상이며 경로와 정책을 검증한 별도의 실습 환경을 가정한다.

```fstab
storage:/shared /remote nfs4 rw,_netdev 0 0
```

VM을 자동 시작하기 전에 공유 파일시스템이 준비되어 있는지 확인한다. /remote가 로컬 빈 디렉터리인 상태에서 이미지 생성 명령을 실행하면 엉뚱한 로컬 디스크에 파일을 만들 수 있다. 단순히 mountpoint만 존재하는지 보지 말고 SOURCE까지 확인하는 습관이 중요하다. 재부팅 후 동일한 export가 유지되는지도 별도로 검증한다.

## 5. ISO와 클라우드 이미지

![원본 이미지와 인스턴스 전용 디스크, VM의 관계](../../images/kt-cloud-bootcamp-20260527/image-lifecycle.svg)

클라우드 이미지는 미리 OS가 설치된 디스크 이미지다. ISO를 연결하여 설치 프로그램을 실행하고 빈 디스크에 OS를 설치하는 방식과 달리, 이미지 자체를 기반으로 바로 부팅할 수 있다.

| 구분 | ISO 설치 | Cloud Image |
| --- | --- | --- |
| 출발점 | 설치 미디어 | 사전에 준비된 OS 디스크 |
| 디스크 | 설치 대상 별도 생성 | 원본에서 전용 디스크 준비 |
| 초기 설정 | 설치 과정에서 입력 | cloud-init 또는 사전 커스터마이징 |
| 적합한 상황 | 세부 설치 제어 | 반복적인 인스턴스 생성 |

이번에는 storage에 내려받은 CirrOS 0.6.2 x86_64 이미지로 테스트 VM을 만들었다. CirrOS는 가벼운 클라우드 테스트용 Linux 배포판이다. Rocky 8 GenericCloud 이미지는 이후 실제 서버 형태의 VM을 구성하는 데 사용했다. 당시 버전의 기록이지 현재 최신 버전을 의미하지 않는다.

원본 이미지는 그대로 두고 인스턴스별로 쓰기 가능한 복사본을 만들었다. 여러 인스턴스가 동일한 원본 파일을 읽기 전용 backing file로 참조하는 구조도 가능하지만, 이 실습은 별도 파일 복사 방식이었다. 원본을 직접 수정하거나 여러 인스턴스가 같은 쓰기 가능한 디스크를 독립적으로 부팅하지 않는다.

### qcow2와 디스크 크기

qcow2(QEMU Copy On Write version 2)는 QEMU의 디스크 이미지 형식이다. 원본 노트에 기록된 CirrOS 파일은 .img 확장자였지만 qemu-img info에서는 qcow2 형식으로 확인했다.

| qemu-img info 항목 | 의미 | 원본 노트의 출력 예시 |
| --- | --- | --- |
| file format | 실제 디스크 포맷 | qcow2 |
| virtual size | 게스트에 제공되는 디스크 용량 | 112 MiB |
| disk size | 호스트 저장소의 현재 할당량 | 20.4 MiB |
| cluster_size | qcow2 내부 데이터 할당 단위 | 65536 bytes |

위 수치는 노트에 남아 있는 예시 출력이며 이번에 파일을 재측정한 값이 아니다. qcow2의 가상 용량과 호스트가 실제 소비하는 저장소 용량은 다를 수 있다. 스냅샷이나 backing chain도 추가 공간을 소비하므로 용량 모니터링이 필요하다.

아래는 VM에 연결되어 있지 않은 실습 복사본에 한정한 재현 예시다. 기존 파일이 있으면 덮어쓰지 않고 중단한다.

```bash
# compute1: 먼저 SOURCE가 storage:/shared인지 확인
findmnt --mountpoint /remote
cd /remote
test ! -e cirros1.img && cp -n cirros-0.6.2-x86_64-disk.img cirros1.img
qemu-img info cirros1.img
```

복사 성공 및 이미지가 실행 중인 VM에 연결되지 않았음을 확인한 뒤 다음을 수행한다.

```bash
qemu-img resize -f qcow2 cirros1.img 1G
qemu-img info cirros1.img
```

> [!WARNING]
> 1G는 여기서 1 GiB의 가상 디스크 용량이다. 이 명령만으로 게스트 OS의 파티션과 파일시스템이 자동 확장된다고 단정할 수 없다. 게스트에서 lsblk, df -hT로 실제 상태를 확인하고 필요하면 배포판과 파일시스템에 맞는 확장 절차를 적용한다. 실행 중인 VM의 디스크에 오프라인 qemu-img 변경 명령을 사용하지 않는다.

## 6. virt-install로 CirrOS 인스턴스 생성

수업에서는 원본 이미지의 복사본을 VM의 디스크로 선택하고 vCPU 1개, 메모리 512 MiB를 할당했다. libvirt default 네트워크에 연결했다.

```bash
virt-install --connect qemu:///system \
  --name cirros1 --vcpus 1 --memory 512 \
  --disk path=/remote/cirros1.img,format=qcow2 \
  --import --network network=default \
  --graphics none --noautoconsole
```

실습 명령의 의미를 유지해 경로와 포맷을 명시했다. virt-install 버전에 따라 OS 정보 옵션을 별도로 요구할 수 있다. 해당 버전의 도움말과 지원 OS 목록을 확인해 적절한 OS 식별자를 지정한다.

| 옵션 | 의미 |
| --- | --- |
| --name | libvirt에서 관리할 VM 이름 |
| --vcpus / --memory | 가상 CPU 수와 메모리(MiB) |
| --disk | 사용할 VM 디스크 |
| --import | 준비된 디스크로 부팅, OS 설치 과정 생략 |
| --network | 가상 NIC가 연결될 네트워크 |
| --graphics none | 그래픽 콘솔을 사용하지 않음 |
| --noautoconsole | 생성 직후 자동 콘솔 진입 생략 |

생성 전에 이름 충돌, 디스크 존재·쓰기 권한, KVM 지원, 네트워크 상태를 확인한다. 생성한 뒤에는 VM 정의와 부팅, IP 할당, 게스트 서비스가 각각 정상인지 구분한다.

```bash
virsh list --all
virsh domstate cirros1
virsh domblklist cirros1 --details
virsh domiflist cirros1
virsh domifaddr cirros1 --source lease
```

원본에는 cirros1 생성, running 상태, DHCP IP 조회, virt-manager 화면 확인, 게스트 로그인 및 인터넷 ping 테스트 완료가 기록되어 있다. ping의 전체 패킷별 로그나 손실률은 이 기록에서 재확인하지 못했다.

virsh domifaddr는 주소 정보를 조회하는 수단이다. 기본 lease 소스는 libvirt DHCP 임대 정보를 사용하며, 게스트 에이전트가 설치·동작하는 경우 agent 소스도 사용할 수 있다. 외부 DHCP나 정적 IP를 사용하는 VM은 목록에 주소가 나타나지 않을 수 있다. 주소가 안 보인다고 곧바로 VM 네트워크 장애라고 결론 내리지 않는다.

### VM 정의와 실행 상태를 구분하기

| 명령 | 의미 |
| --- | --- |
| virsh list | 실행 중인 도메인 목록 |
| virsh list --all | 종료 상태 및 정의된 도메인 포함 |
| virsh dumpxml cirros1 | 도메인 설정 XML 확인 |
| virsh shutdown cirros1 | 게스트에 정상 종료 요청 |
| virsh destroy cirros1 | 강제 전원 차단에 해당 |
| virsh undefine cirros1 | 영구 도메인 정의 제거 |

> [!WARNING]
> destroy는 디스크 삭제 명령이 아니지만 전원 강제 차단에 해당하므로 데이터 손실 가능성이 있다. undefine에 저장소 삭제 옵션을 추가하면 디스크 파일이 삭제될 수 있다. 특히 공유 NFS에 있는 디스크의 소유 관계와 사용 중인 도메인을 확인하지 않고 정리 명령을 실행해서는 안 된다.

## 7. libvirt default와 private 네트워크

![호스트별 NAT·isolated 네트워크와 호스트 간 연결 경계](../../images/kt-cloud-bootcamp-20260527/libvirt-networks.svg)

VMware의 VMnet1/8은 바깥쪽 Linux 노드가 사용하는 네트워크다. Linux compute 내부에서는 libvirt가 게스트 VM을 위한 가상 네트워크를 따로 만든다. VM이 외부로 통신할 때는 두 가상화 계층을 통과할 수 있다.

| libvirt 네트워크 | default | private |
| --- | --- | --- |
| Bridge | virbr0 | virbr1 |
| 예시 대역 | 192.168.122.0/24 | 10.30.99.0/24 |
| DHCP | 사용 | 사용 |
| 외부 통신 | NAT | 별도 forward 없는 격리망 |
| 용도 | 게스트 외부 통신 | 호스트 내부 VM 간 통신 |

Bridge(브리지)는 Ethernet 프레임을 MAC 주소를 기준으로 전달하는 L2 연결 장치다. NAT(Network Address Translation)는 패킷의 주소를 변환하는 L3/L4 기능이다. libvirt NAT 네트워크는 보통 가상 브리지, DHCP/DNS 제공 기능 및 호스트의 전달·NAT 규칙을 함께 사용한다.

private XML 예시에서는 forward 요소를 생략했다.

```xml
<network>
  <name>private</name>
  <bridge name='virbr1' stp='on' delay='0'/>
  <ip address='10.30.99.1' netmask='255.255.255.0'>
    <dhcp>
      <range start='10.30.99.10' end='10.30.99.200'/>
    </dhcp>
  </ip>
</network>
```

실습에서는 공유 경로에 private.xml을 두고 양쪽 compute에서 각각 네트워크를 등록했다. 아래 명령은 같은 이름의 기존 정의가 없는 경우에만 실행하는 예시다.

```bash
virsh net-list --all
virsh net-define /remote/private.xml
virsh net-start private
virsh net-autostart private
virsh net-dumpxml private
```

공유 XML은 설정의 원본 파일일 뿐 libvirt 관리 상태까지 공유하지 않는다. net-define은 해당 호스트의 영구 정의 등록, net-start는 활성화, net-autostart는 이후 자동 시작 설정이다. 같은 이름, 주소 대역, 브리지 이름의 네트워크가 양쪽에 있다고 두 네트워크가 하나의 L2 Broadcast Domain이 되는 것은 아니다.

이번 실습에서는 cirros1을 default와 private 두 네트워크에 연결했다. 동일 이름의 대상 네트워크는 이동한 VM의 NIC를 붙일 곳을 제공하지만, 목적지의 DHCP 임대·ARP·NAT 연결 추적 상태와 외부 L2 경로까지 자동으로 복제하지 않는다. 이는 다음 날 배우는 Linux Bridge와 이후 Overlay 네트워크의 필요성으로 이어진다.

## 8. 원격 libvirt 관리

virt-manager에서 다른 compute 노드의 libvirt에 SSH로 접속하면 한 화면에서 여러 호스트의 VM을 관리할 수 있다. SSH는 관리 연결의 인증 및 암호화에 사용된다.

```bash
virsh -c qemu+ssh://vmadmin@compute2/system list --all
```

vmadmin은 적절히 권한이 위임된 예시 계정이다. 수업에서는 root 계정을 이용했지만 운영에서 root 직접 원격 접속을 기본값으로 삼지 않는다. SSH 호스트 키를 신뢰할 수 있는 경로로 확인하고 libvirt 권한을 필요한 사용자에게 제한한다.

원격 목록이 비어 있어도 대상에 VM이 없다면 정상이다. 접속 실패 시 관리망, 이름 해석, SSH 인증, libvirt 소켓·접근 정책을 구분해 확인한다. SSH 관리 연결이 성공한다고 마이그레이션 데이터 전송 경로까지 항상 열려 있다는 뜻은 아니다. 실제 migration transport와 암호화 방식은 URI와 모드에 따라 별도로 확인한다.

## 9. 공유 스토리지 기반 Live Migration

![실행 중 메모리 복사와 짧은 전환, 공유 디스크 유지](../../images/kt-cloud-bootcamp-20260527/live-migration.svg)

Live Migration(라이브 마이그레이션)은 실행 중인 가상 머신의 실행 위치를 다른 물리 또는 가상화 호스트로 옮기는 기능이다. 이번에는 CirrOS VM을 compute1에서 compute2로 이동시켰다. 원본에 남은 이동 전후 목록은 compute1에서 cirros1이 사라지고 compute2에서 running이 되는 형태다.

일반적인 pre-copy 방식에서는 출발지 VM이 계속 동작하는 동안 메모리 페이지를 대상에 복사한다. 그 사이 변경된 페이지(Dirty Page)를 반복 전송한 뒤, 최종 전환 구간에서 실행을 잠깐 멈추고 남은 상태를 넘긴다. 대상 VM이 이어서 실행한다. 이번 실습에서 사용된 정확한 migration 알고리즘과 실제 전송량을 측정한 것은 아니며, 위 설명은 일반적인 동작 모델이다.

| 이동하는 상태 | 이번 구성에서의 의미 |
| --- | --- |
| 메모리 및 vCPU 실행 상태 | 목적지 호스트에서 실행을 이어가기 위한 상태 |
| 가상 장치 상태 | 가상 NIC·장치 모델과 관련 런타임 상태 |
| VM 디스크 | 같은 NFS 파일 사용, 일반적인 공유 디스크 방식에서는 전체 복사 불필요 |
| 가상 네트워크 연결 | 목적지에서 NIC를 적절한 네트워크에 연결해야 함 |

Live Migration이 항상 공유 스토리지를 요구하는 것은 아니다. 비공유 스토리지를 함께 복사하는 방식도 존재한다. 사용 가능한 기능은 하이퍼바이저·libvirt 버전, 디스크 포맷, 대상 용량 및 스토리지 구성에 따라 달라진다.

### 실행 전 확인해야 할 조건

| 조건 | 확인할 내용 |
| --- | --- |
| CPU 및 머신 타입 | 게스트가 노출받는 CPU 기능, 대상 호환성 |
| 소프트웨어 | QEMU·libvirt·머신 타입 및 장치 지원 |
| 목적지 용량 | 메모리·CPU·스토리지 및 여유 |
| 공유 디스크 | 동일 저장소와 경로, 쓰기 권한·잠금 |
| 가상 네트워크 | 대상 네트워크 활성화 및 실제 서비스 경로 |
| 전송 경로 | 관리 연결과 migration 데이터 채널, 암호화 |
| 장치 제약 | PCI passthrough 등 이동 불가 장치 여부 |

당시 virt-manager에서 Allow unsafe 옵션을 체크했다는 기록이 있다. libvirt의 unsafe migration은 데이터 손상 가능성 등으로 거부되는 안전 검사 일부를 강제 우회하는 옵션이다. 예를 들어 디스크 캐시 정책 때문에 안전하지 않은 것으로 판단될 수 있다. CPU 호환성을 단순히 무시하는 옵션이라고 좁혀 설명하면 부정확하다. 이번 기록에는 정확히 어떤 검사 때문에 옵션을 선택했는지에 대한 오류 로그가 없다. 운영에서는 안전 검사 실패 이유를 해결하고 강제 우회하지 않는다.

아래는 양쪽 상태를 비교하는 읽기 전용 확인 명령이다.

```bash
virsh -c qemu:///system list --all
virsh -c qemu+ssh://vmadmin@compute2/system list --all
virsh -c qemu+ssh://vmadmin@compute2/system domstate cirros1
virsh -c qemu+ssh://vmadmin@compute2/system domblklist cirros1 --details
virsh -c qemu+ssh://vmadmin@compute2/system domiflist cirros1
```

목적지에서 running 상태를 확인하는 것과 기존 서비스 연결이 유지됐음을 확인하는 것은 별개다. 원본에는 위치 변경과 실행 상태가 기록되지만 연속 ping, SSH 세션 유지, 트래픽 손실, 애플리케이션 상태, 정량적인 downtime은 남아 있지 않다. 따라서 무중단 서비스 전환이나 운영 SLA 충족으로 표현하지 않는다.

Migration 완료 후에도 출발지의 영구 VM 정의가 남아 있는지 여부는 옵션에 따라 달라진다. 공유 디스크로 출발지와 목적지를 독립적으로 동시에 시작하면 안 된다. 이동 실패 시 양쪽 실행 상태와 디스크 소유권을 먼저 확인하고, 임의로 두 번째 VM을 시작하지 않는다.

## 10. Rocky Cloud Image를 수정한 이유

![원본 보존, 오프라인 이미지 수정, 첫 부팅과 검증](../../images/kt-cloud-bootcamp-20260527/rocky-customize.svg)

CirrOS는 간단한 네트워크와 VM 동작을 확인하기에 적합했다. 실제 서버에 가까운 환경을 만들기 위해 Rocky GenericCloud 이미지에 Apache httpd와 접속 초기 설정을 넣었다.

Cloud Image는 배포판과 이미지 종류에 따라 초기 사용자와 로그인 정책이 다르다. 보통 cloud-init으로 사용자·공개키·초기 설정을 전달받도록 설계되어 있으므로 기본 비밀번호나 root 로그인을 항상 사용할 수 있다고 생각하면 안 된다.

Key Pair(키 페어)는 공개키와 개인키 한 쌍이다. SSH 서버에는 사용자의 공개키를 등록하고 사용자는 개인키로 서명해 자신을 증명한다. 개인키 자체를 서버에 전송하는 방식이 아니다.

수업에서는 키 파일을 공유 디렉터리에 생성하고 root 계정에 공개키와 비밀번호를 설정했다. 공개용 기록에서는 키 값과 비밀번호를 제외했다. 운영에서는 개인키를 공유 NFS에 두지 않고 사용자 전용 경로 또는 승인된 비밀정보 저장소에서 관리한다. root 직접 로그인과 공통 비밀번호 대신 일반 사용자, 개별 키, 제한된 sudo 정책을 사용한다.

```bash
# 관리자의 전용 로컬 환경에서만 생성
ssh-keygen -t ed25519 -f ~/.ssh/kvm-lab
```

암호문구를 설정하고 이미 같은 파일이 있는 경우 덮어쓰지 않는다. VM 이미지에 필요한 것은 공개키(.pub)뿐이다.

### virt-customize의 사용 시점

virt-customize는 libguestfs를 이용하여 종료된 게스트의 디스크에 파일, 계정, 패키지 등 초기 구성을 반영하는 도구다. 실행 중인 VM 디스크나 다른 도구가 동시에 편집하는 디스크에 사용하면 파일시스템이 손상될 수 있다.

수업에서는 Rocky 원본 이미지를 rocky1.qcow2로 복사한 뒤 httpd 설치, 자동 시작 등록, root 공개키 삽입, 비밀번호 설정, SELinux 레이블 재정리를 진행했다. 최종 이미지에서 root 비밀번호가 어떻게 로그인 정책에 반영됐는지는 별도 검증하지 않았다.

다음은 기존 실습을 운영 관점에서 보완한 예시다. 실제 이미지 파일명, SHA256, 게스트 사용자, OS 버전, 저장소 접근 및 디스크 미사용 상태가 확인되어야 한다.

```bash
findmnt --mountpoint /remote
cd /remote
test ! -e rocky1.qcow2 && cp -n \
  Rocky-8-GenericCloud-Base.latest.x86_64.qcow2 rocky1.qcow2
qemu-img info rocky1.qcow2
virt-inspector -a rocky1.qcow2
virt-cat -a rocky1.qcow2 /etc/passwd
```

아래 명령은 이미지에 rocky라는 일반 계정이 실제 존재한다는 것을 확인한 경우의 예시다. 계정이 없으면 해당 이미지의 초기화 정책에 맞게 cloud-init 또는 적절한 사용자 생성 절차를 사용한다. 현재 설치된 libguestfs 버전의 옵션 지원 여부와 SELinux 레이블 처리 방식을 확인한다.

```bash
virt-customize -a /remote/rocky1.qcow2 \
  --install httpd \
  --run-command 'systemctl enable httpd' \
  --ssh-inject "rocky:file:$HOME/.ssh/kvm-lab.pub" \
  --selinux-relabel
```

이 명령에는 root 비밀번호, 직접 root 로그인 허용 및 보안 기능 해제 설정이 없다. cloud-init이 부팅 중 사용자를 관리하거나 authorized_keys를 변경할 수도 있으므로 실제 부팅 후 접속을 확인한다. --selinux-relabel의 동작 및 필요성은 libguestfs와 게스트 OS의 버전에 따라 달라진다.

| 작업 | 시점 | 목적 |
| --- | --- | --- |
| --install | 이미지 수정 시 | 패키지를 게스트 디스크에 설치 |
| --run-command | 이미지 수정 시 | 파일 수정이나 부팅 시 시작 설정 |
| --firstboot-command | 게스트 최초 부팅 시 | 실행 중인 게스트에서 초기화 |
| --ssh-inject | 이미지 수정 시 | 이미 존재하는 사용자에게 공개키 등록 |
| SELinux 레이블 처리 | 이미지 수정 또는 부팅 시 | 파일 보안 문맥 정합성 확보 |

systemctl enable은 서비스의 부팅 시 활성화를 등록하는 것이고 systemctl start는 실행 중인 시스템에서 서비스를 시작하는 것이다. 패키지를 이미지에 설치했다고 해당 서비스가 실행 중인 것은 아니다. 게스트 내부에서 서비스 상태와 리스닝 포트를 확인해야 한다.

## 11. 이미지 검사 실패와 원본 복사본 재생성

![이미지 형식 검사와 OS 인식 실패의 구분](../../images/kt-cloud-bootcamp-20260527/image-diagnostics.svg)

virt-customize를 처음 실행했을 때 다음 오류가 발생했다.

```text
virt-customize: error: no operating systems were found in the guest image
```

원본에 남은 확인 내용은 다음과 같다.

| 확인 도구 | 기록된 결과 |
| --- | --- |
| qemu-img info | qcow2, corrupt false |
| file | QEMU QCOW Image |
| virt-filesystems | 파티션이 표시됨 |
| virt-inspector | OS 자동 인식 실패 |

qcow2 컨테이너가 형식상 정상이라는 사실과 그 안의 파티션·파일시스템·OS가 libguestfs에서 인식 가능하다는 사실은 다르다. corrupt false만으로 게스트 파일시스템 전체의 무결성이 입증되는 것도 아니다.

```bash
qemu-img info rocky1.qcow2
file rocky1.qcow2
virt-filesystems -a rocky1.qcow2 --all --long -h
virt-inspector -a rocky1.qcow2
```

수업에서는 사용하던 복사본을 제거하고 Rocky 원본에서 다시 복사해 virt-customize를 재시도했다. 이후 패키지 설치와 공개키 등록 등 이미지 수정 단계가 정상 진행됐다는 기록이 있다. 이전 복사본의 정확한 손상 위치나 인식 실패의 원인이 입증된 것은 아니다.

운영에서는 실패한 디스크를 바로 삭제하기보다 사용 중인 VM과 backing chain을 확인하고, 원본·실패본의 식별자 및 관련 로그를 보존한 후 다른 이름의 새 복사본으로 재시도한다. 원본 이미지 공급처와 공식 체크섬을 검증하고 실패 재현 여부를 확인하면 문제의 범위를 더 좁힐 수 있다.

## 12. Rocky VM 생성과 SSH·HTTP 검증

수정된 rocky1.qcow2를 디스크로 사용하고 vCPU 1개, RAM 1024 MiB를 할당해 default 네트워크에 연결했다.

```bash
virt-install --connect qemu:///system \
  --name rocky1 --vcpus 1 --memory 1024 \
  --disk path=/remote/rocky1.qcow2,format=qcow2 \
  --import --network network=default \
  --graphics none --noautoconsole
```

실습 기록에는 Domain creation completed.가 출력된 뒤 virsh domifaddr로 IPv4 주소를 확인한 내용이 있다. SSH에서는 키 파일을 이용해 접속한 root 셸 프롬프트가 기록되었고, 브라우저에서는 Rocky Linux의 HTTP Server Test Page가 표시됐다.

원본의 IP와 MAC 주소는 공개 글에 넣지 않았다. 아래는 예시 IP와 일반 사용자로 변경한 접속 확인 절차다. default NAT 네트워크에 있는 게스트로 접근 가능한 compute 또는 적절한 관리 경로에서 실행한다.

```bash
virsh list --all
virsh domifaddr rocky1 --source lease
ssh -i ~/.ssh/kvm-lab rocky@192.168.122.50
```

SSH 호스트 키를 검증하고 연결된 뒤 게스트 내부에서 다음을 확인한다.

```bash
hostnamectl
ip -br addr
systemctl is-enabled httpd
systemctl is-active httpd
ss -lnt
curl -I http://127.0.0.1/
```

그리고 접근 가능한 클라이언트에서 HTTP 응답을 확인한다.

```bash
curl --connect-timeout 3 -I http://192.168.122.50/
```

| 확인 항목 | 당시 기록과 검증 범위 |
| --- | --- |
| VM 생성 | 생성 완료 메시지 기록 |
| NIC 주소 | DHCP 주소 조회 기록 |
| SSH | 키 파일 이용 접속 프롬프트 기록 |
| HTTP | Rocky Linux 테스트 페이지 표시 기록 |
| 서비스 운영 | 개별 systemctl·포트 출력 전수 대조 미수행 |
| 외부 네트워크 | 인터넷에서 직접 접근 가능한지 미확인 |

웹 페이지가 표시됐다는 사실만으로 외부 공인 인터넷 공개, 방화벽 정책의 적정성 또는 재부팅 후에도 서비스가 유지된다는 것을 확정하지 않는다. VM의 default NAT 네트워크는 보통 호스트와 내부 VM에서 접근할 수 있지만 외부에서 직접 접근하려면 별도의 라우팅, 포트 전달 또는 다른 네트워크 구성이 필요하다.

## 13. virt-customize와 cloud-init의 차이

cloud-init(클라우드 이닛)은 클라우드 인스턴스 초기화 도구다. 지원하는 Data Source에서 인스턴스 메타데이터와 사용자 설정을 받아 네트워크, 계정, SSH 키, 패키지와 초기 스크립트를 구성한다. 이번 수업에서 Rocky 이미지 내부를 직접 변경했지만 cloud-init 기반 인스턴스 초기화를 별도로 구현한 기록은 없다.

| 구분 | virt-customize | cloud-init |
| --- | --- | --- |
| 변경 시점 | 게스트 부팅 전 디스크 편집 | 인스턴스 부팅 중 |
| 활용 | 공통 OS 템플릿·패키지 사전 준비 | 인스턴스별 설정 전달 |
| 실행 조건 | 디스크가 오프라인이고 이미지 분석 가능 | 게스트에 cloud-init과 유효한 Data Source 존재 |
| 주의 | 원본 훼손, 이미지 내 민감정보, 동시 편집 | 부팅 단계, 인스턴스 ID, 재실행 정책, 메타데이터 보안 |

실제 시스템에서는 공통 패키지를 사전에 포함한 읽기 전용 기준 이미지와 인스턴스별 초기화 설정을 조합할 수 있다. 모든 환경에서 반드시 동일한 방식을 사용하는 것은 아니다. 비밀정보를 이미지나 공개 user-data에 포함하면 복제되는 모든 VM 또는 로그에 노출될 수 있으므로 별도로 관리한다.

## 14. 실제 클라우드 인스턴스와 연결해 보기

오늘 실습은 OpenStack이나 AWS 서비스를 직접 구현한 것이 아니라, 클라우드 인프라의 자원 결합을 이해하기 위한 작은 KVM 환경이었다.

| 오늘 다룬 자원 | OpenStack의 관련 개념 | AWS의 관련 개념 |
| --- | --- | --- |
| 클라우드 이미지 | Glance Image | AMI |
| VM 전용 디스크 | Ephemeral disk 또는 Cinder Volume | EBS Root Volume 등 |
| vCPU·메모리·VM 생성 | Nova Compute 및 Flavor | EC2 Instance Type |
| libvirt 가상 네트워크 | Neutron Network/Port | VPC/Subnet/ENI |
| 공개키·초기 설정 | Key Pair / Metadata | EC2 Key Pair / User Data |

AMI(Amazon Machine Image, 에이엠아이)는 EC2 인스턴스를 시작하기 위한 이미지 정보다. EBS-backed AMI에서 인스턴스를 시작하면 AMI가 참조하는 스냅샷으로부터 해당 인스턴스용 EBS 볼륨을 생성한다. 모든 EC2가 EBS root만 사용하는 것은 아니며 이미지 유형에 따라 instance store 기반 root도 있다.

| 용어 | 의미 |
| --- | --- |
| Image | 인스턴스 생성 기준이 되는 OS 및 부팅 정보 |
| Snapshot | 특정 시점의 디스크 데이터를 보존한 복구 기반 |
| Volume | VM 또는 인스턴스에 연결해 사용하는 디스크 |
| Instance | CPU·메모리·디스크·NIC가 결합되어 실행되는 자원 |

논리적으로는 각 인스턴스가 자신의 쓰기 가능한 루트 디스크 또는 볼륨을 가진다. 하지만 물리적으로 항상 원본 전체를 독립 복제한다는 뜻은 아니다. 스냅샷 기반 생성, Copy-on-Write, Thin Provisioning 등을 이용할 수 있고, 구현은 스토리지 유형마다 다르다.

## 15. 운영에서 추가로 확인할 부분

| 장애 또는 위험 | 확인 순서 |
| --- | --- |
| KVM 가속 불가 | CPU 가상화 플래그 → /dev/kvm → 권한·모듈 → 하이퍼바이저 설정 |
| 이미지 생성 실패 | 공유 마운트 SOURCE → 남은 용량 → 디스크 권한 → 이미지 포맷 → libvirt 로그 |
| 게스트 주소 미확인 | Domain 상태 → NIC 연결 → DHCP lease → 콘솔/guest agent |
| Migration 거부 | 오류 로그 → CPU/장치·스토리지·캐시 → 목적지 자원 → 전송 경로 |
| Migration 후 연결 장애 | 대상 네트워크 → DHCP·ARP·라우팅·NAT → 실제 서비스 |
| SSH 실패 | 관리 경로 → 포트 22 → sshd → 사용자/키·권한·호스트 지문 |
| HTTP 실패 | 프로세스 → Listen 주소/포트 → 게스트 방화벽 → 경로 |
| 공유 저장소 장애 | NFS 서버·네트워크 → 마운트 상태 → 저장소 I/O → VM 상태 |

공유 스토리지 서버 한 대는 장애 지점이 될 수 있다. NFS를 사용했다고 스토리지 고가용성과 데이터 보호가 확보되는 것은 아니다. Live Migration도 장애로 이미 죽은 VM을 다른 호스트에서 자동 복구하는 HA와 다르다. 이동·재시작·백업 복구는 서로 다른 절차이며 각각 성공 기준이 필요하다.

오늘 수업에서 확인한 범위는 실습 환경 구성, 공유 마운트, CirrOS 생성·이동, Rocky 이미지 수정 및 SSH·HTTP 접속 기록이다. 현재 환경에서 VM을 다시 기동하거나 Migration 시간을 측정하지 않았고, 원본 첨부 이미지 및 로그 전체를 다시 대조한 것은 아니다.

## 16. 오늘의 연결점

전날에는 NFS로 공유 파일에 접근했다. 오늘은 그 공유 공간을 VM의 디스크 저장 위치로 사용하면서 컴퓨트 노드의 실행 위치와 저장소의 위치가 분리될 수 있음을 확인했다. 또 VM이 옮겨지는 것과 네트워크 연결이 유지되는 것은 서로 다른 문제라는 점이 중요했다.

다음 학습에서는 Linux Bridge, Open vSwitch와 Overlay Network를 통해 여러 compute 호스트에 걸친 가상 네트워크가 어떻게 구성되는지 살펴본다.

## 참고 자료

- [RHEL 8 - Configuring and managing virtualization](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/8/html-single/configuring_and_managing_virtualization/index)
- [RHEL 8 - Securing virtual machines](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/8/html/configuring_and_managing_virtualization/securing-virtual-machines-in-rhel_configuring-and-managing-virtualization)
- [libvirt - QEMU/KVM hypervisor driver](https://libvirt.org/drvqemu.html)
- [libvirt - Network XML format](https://libvirt.org/formatnetwork.html)
- [libvirt - Domain API and migration flags](https://libvirt.org/html/libvirt-libvirt-domain.html)
- [QEMU - Disk image utility](https://www.qemu.org/docs/master/tools/qemu-img.html)
- [libguestfs - virt-customize](https://libguestfs.org/virt-customize.1.html)
- [cloud-init - First boot determination](https://docs.cloud-init.io/en/24.3/explanation/first_boot.html)
- [AWS EC2 - Root volumes](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/RootDeviceStorage.html)
