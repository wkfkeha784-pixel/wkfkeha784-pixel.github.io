---
title: "05.29 - OVS·GRE Overlay, RAID와 Linux 운영 자동화"
date: 2026-12-04
draft: false
record_period: "학습일 2026.05.29"
description: "Open vSwitch와 GRE 터널 구성 및 장애 해결, RAID·분산 스토리지 개념, RPM·DNF 패키지 관리, tar·cron 백업과 Bash VM 생성 자동화."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 3주차"]
record_type: "daily"
study_date: "2026-05-29"
tags: ["KT Cloud Bootcamp", "Linux", "Open vSwitch", "GRE", "Storage", "RAID", "DNF", "Cron", "Shell Script", "KVM"]
---

어제 Linux Bridge로 VM을 공통 L2에 연결하고 Open vSwitch를 설치했다. 오늘은 Linux Bridge를 OVS로 전환한 뒤 각각의 compute에 독립적으로 존재하는 내부 가상 스위치를 GRE 터널로 연결했다. 같은 IP 대역을 설정하는 것과 실제 프레임 전달 경로를 만드는 것은 별개라는 점을 확인했다.

오후에는 RAID와 분산 스토리지의 장애 대응 개념을 배우고, RPM·DNF, tar·cron, Bash 조건문을 이용해 반복되는 운영 작업을 자동화했다. 실습 주소와 인증정보는 공개용으로 정리했으며 당시 관찰 결과와 운영을 위한 추가 예시를 구분한다.

[부트캠프 3주차 학습기록](../kt-cloud-bootcamp-week-03/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 오늘 실습의 전체 구조

![OVS 브리지 두 개와 GRE Overlay 구조](../../images/kt-cloud-bootcamp-20260529/ovs-topology.svg)

| 구성 | compute1 | compute2 |
| --- | --- | --- |
| 외부/관리용 OVS Bridge | vswitch01 | vswitch01 |
| 외부 연결 포트 | ens160 | ens160 |
| 내부 Overlay Bridge | vswitch02 | vswitch02 |
| GRE 포트 | gre12 | gre21 |
| 게스트 | rocky1 | rocky2 |
| 첫 번째 NIC | eth0 → vswitch01 | eth0 → vswitch01 |
| 두 번째 NIC | eth1 → vswitch02 | eth1 → vswitch02 |

Open vSwitch(OVS, 오픈 브이스위치)는 가상 네트워크를 위한 소프트웨어 스위치다. Underlay(언더레이)는 터널 종단 사이에서 실제 패킷을 전달하는 기반망이고, Overlay(오버레이)는 그 위에 만든 논리 네트워크다. GRE(Generic Routing Encapsulation, 지알이)는 원래 패킷을 다른 전달용 패킷 안에 감싸는 터널링 기술이다. 오늘은 OVS GRE로 Ethernet 프레임을 전달하는 형태를 실습했다.

| 주소 역할 | 공개용 예시 |
| --- | --- |
| Underlay 대역 | 10.20.8.0/24 |
| compute1 vswitch01 | 10.20.8.201/24 |
| compute2 vswitch01 | 10.20.8.202/24 |
| Underlay 게이트웨이 | 10.20.8.2 |
| Overlay 대역 | 10.30.10.0/24 |
| rocky1 eth1 | 10.30.10.10/24 |
| rocky2 eth1 | 10.30.10.20/24 |

이 외부/관리망은 compute 관점의 바깥쪽 VMware VMnet8이다. 물리 인터넷과 동일한 L2라는 뜻은 아니다. GRE 외부 IP는 compute의 Underlay 주소를, 내부 IP는 게스트의 Overlay 주소를 사용한다.

## 2. Linux Bridge에서 OVS Bridge로 전환

![br0에서 vswitch01로 호스트 네트워크 이동](../../images/kt-cloud-bootcamp-20260529/ovs-bridge-transition.svg)

전날 ens160을 Linux Bridge br0에 연결하고 호스트 IP를 br0에 설정했다. 오늘은 같은 역할을 OVS의 vswitch01로 옮겼다. OVS Bridge는 가상 스위치 인스턴스, Port는 브리지에 연결된 논리 포트, Interface는 포트를 구성하는 실제 또는 가상 인터페이스다. 단순 포트에는 보통 인터페이스 하나가 포함되지만 Bond처럼 여러 인터페이스를 사용하는 경우도 있다.

호스트 IP는 OVS Bridge와 같은 이름의 internal 인터페이스에 두고 ens160은 외부 L2 포트로 사용한다. 동일 IPv4를 양쪽에 중복 설정하지 않는다.

당시 Rocky/RHEL 8 계열 ifcfg 설정의 구조를 예시 주소로 표현하면 다음과 같다. 실제 장치명, 기존 IP·DNS·IPv6 정책 및 배포판의 OVS 프로필 지원 여부를 확인한 후 적용한다.

```ini
# ifcfg-vswitch01 (compute1)
TYPE=OVSBridge
DEVICETYPE=ovs
BOOTPROTO=none
NAME=vswitch01
DEVICE=vswitch01
ONBOOT=yes
IPADDR=10.20.8.201
PREFIX=24
GATEWAY=10.20.8.2
DNS1=1.1.1.1
```

```ini
# ifcfg-ens160
TYPE=OVSPort
DEVICETYPE=ovs
BOOTPROTO=none
NAME=ens160
DEVICE=ens160
ONBOOT=yes
OVS_BRIDGE=vswitch01
```

compute2는 고유 IP 10.20.8.202를 사용한다. ens192 등 다른 관리·스토리지 인터페이스는 변경 대상에 포함하지 않는다. NetworkManager는 OVS Bridge·Port·Interface 프로필을 별도로 관리할 수 있으며 최근 버전은 keyfile 기반 설정도 사용한다. 과거 ifup/ifdown 방식이 모든 배포판에서 동일하게 동작하지는 않는다.

### 변경 전과 변경 후 확인

```bash {class="copy-code"}
ip -br addr
ip route
nmcli connection show --active
bridge link
ovs-vsctl show
```

> [!WARNING]
> 원본에서는 NetworkManager 재시작과 네트워크 재활성화를 수행했다. 운영 서버에서는 콘솔 또는 별도 관리 접속, 기존 설정 백업, 연결된 VM 영향도와 복구 방법을 먼저 확보해야 한다. 원격 SSH에서 네트워크를 통째로 내리는 것은 위험하다.

```bash
ovs-vsctl list-ports vswitch01
ip -br addr show dev vswitch01
ip -br addr show dev ens160
ip route
ip route get 10.20.8.202
```

목표는 Bridge vswitch01 아래 Port ens160과 Port vswitch01, type: internal 인터페이스가 보이는 것이다. 설정 파일, OVSDB, 커널의 실제 주소와 경로가 일치하는지 확인한다.

## 3. OVS 전환 과정의 장애와 복구

![OVS 전환 장애의 단계별 확인](../../images/kt-cloud-bootcamp-20260529/ovs-recovery.svg)

| 증상 | 원본에서 확인한 조치 | 추가 확인 |
| --- | --- | --- |
| 잘못 생성된 Bridge ovs | 기존 기본 경로를 점유해 삭제 | 연결된 VM과 활성 프로필 |
| default route 소실 | vswitch01 경로에 기본 게이트웨이 다시 설정 | 영구 프로필 및 재부팅 |
| ens160 Device or resource busy | 포트 상태 정리와 서비스·프로필 재적용 | 기존 브리지 소속 및 OVS 포트 |
| compute2 주소 불일치 | 이전 주소가 남아 재적용 후 고유 IP 확인 | 활성 프로필, 중복 IP |

불필요한 ovs 브리지 삭제 후 기본 경로가 사라졌다는 기록이 있다. 수동 ip route 추가는 재부팅 후에도 유지된다는 뜻이 아니다. 프로필의 GATEWAY와 실제 경로를 함께 확인한다. ens160 busy의 정확한 근본 원인은 당시 커널·서비스 로그 전체가 없으므로 확정하지 않는다.

```bash
ip -d link show dev ens160
bridge link
ovs-vsctl iface-to-br ens160
nmcli device status
nmcli connection show --active
journalctl -u openvswitch -u NetworkManager --no-pager -n 80
```

iface-to-br는 OVS 인터페이스의 브리지 소속을 조회하며 소속되지 않았다면 오류가 발생할 수 있다. 실제 상태를 먼저 확인하고 잘못된 프로필이나 포트만 수정한다. IP 전체 flush, 전체 브리지 삭제 또는 서비스 일괄 재시작을 운영 표준처럼 사용하지 않는다. 원본에는 고유 주소와 경로 정상화 기록이 있으나 재부팅 후 영구 설정과 장시간 안정성 측정 자료까지 확인되지는 않았다.

## 4. Overlay용 vswitch02와 VM의 두 NIC

![VM의 외부 NIC와 내부 NIC 연결](../../images/kt-cloud-bootcamp-20260529/dual-nic.svg)

vswitch01은 Underlay용이고 vswitch02는 게스트와 GRE를 위한 별도 가상 스위치다. 후자는 물리 포트를 직접 연결하지 않았다. 양쪽 compute에서 기존 이름이 다른 용도로 사용되지 않는 것을 확인한 후 실습용 브리지를 구성한다.

```bash
ovs-vsctl list-br
ovs-vsctl --may-exist add-br vswitch02
ovs-vsctl show
```

--may-exist는 이름이 이미 존재해도 해당 생성 동작을 오류로 보지 않게 하는 옵션이다. 기존 구성 전체가 원하는 상태인지를 검증하는 것은 아니다.

> [!WARNING]
> 각 compute에 Rocky 이미지의 독립 복사본으로 VM을 만들었다. 원본에는 virt-customize 중단 후 원본 이미지에서 다시 복사해 수정한 기록이 있다. 사용 중인 이미지에 오프라인 편집을 수행하거나 기존 파일을 임의 삭제하지 않는다. 공통 root 비밀번호나 개인키를 이미지에 넣는 구성은 운영용으로 권장하지 않는다.

아래는 compute1의 VM 이름과 디스크가 중복되지 않고 해당 이미지의 실제 형식 및 미사용 상태를 확인한 경우의 예시다.

```bash
virt-install --connect qemu:///system \
  --name rocky1 --vcpus 1 --memory 1024 \
  --disk path=/remote/rocky1.qcow2,format=qcow2 \
  --import \
  --network bridge=vswitch01,model=virtio,virtualport_type=openvswitch \
  --network bridge=vswitch02,model=virtio,virtualport_type=openvswitch \
  --graphics none --noautoconsole
```

compute2에서는 rocky2와 별도 디스크를 사용한다. virt-install 버전별 지원 옵션과 OS 정보 설정을 확인한다.

| 옵션 | 의미 |
| --- | --- |
| --import | 이미 설치된 OS 이미지로 VM 생성 |
| model=virtio | 가상화 환경용 NIC 모델 |
| bridge=vswitch01 | 외부/관리용 연결 |
| bridge=vswitch02 | Overlay용 연결 |
| virtualport_type=openvswitch | OVS virtual port 지정 |

```bash
virsh -c qemu:///system domiflist rocky1
ovs-vsctl show
```

게스트 eth0은 DHCP로 외부 주소를 받았지만 eth1은 DHCP 서버가 없어 IPv4가 없었다. OVS Bridge 자체는 DHCP 서버가 아니다. vnet 번호와 게스트 eth 번호는 고정되지 않을 수 있으므로 MAC과 연결 출처를 대조한다.

### 두 번째 NIC의 정적 주소

원본에는 실제 NIC가 eth1인데 설정 파일명이 ifcfg-ens3로 남아 있어 파일명과 NAME, DEVICE를 수정한 기록이 있다. 예시 설정은 다음과 같다.

```ini
TYPE=Ethernet
BOOTPROTO=none
NAME=eth1
DEVICE=eth1
ONBOOT=yes
IPADDR=10.30.10.10
PREFIX=24
```

rocky2는 10.30.10.20을 사용한다. 같은 /24의 상대 게스트에 도달하기 위한 연결 경로가 있으므로 Overlay NIC에 별도 기본 게이트웨이를 추가하지 않는다.

```bash
ip -br addr
ip route
nmcli connection show
```

## 5. 같은 대역인데 ping이 실패한 이유

![독립된 스위치와 GRE 연결 이후의 차이](../../images/kt-cloud-bootcamp-20260529/overlay-before-after.svg)

두 게스트의 eth1에 같은 /24 대역의 서로 다른 IP를 설정했지만 처음에는 ping이 되지 않았다. compute1과 compute2의 vswitch02는 이름만 같았을 뿐 서로 연결되지 않은 독립 L2 스위치였다.

ARP(Address Resolution Protocol, 에이알피)는 동일 링크의 IPv4 주소에 해당하는 MAC 주소를 알아내는 프로토콜이다. 목적지가 직접 연결된 /24에 있으면 일반적으로 게스트는 ARP를 통해 상대 MAC을 찾는다. 두 스위치 사이에 연결이 없다면 ARP 요청도 전달되지 않는다. 이는 구성의 실패 원리를 설명한 것이며 당시 ARP 패킷 캡처를 확인한 것은 아니다.

```bash
# rocky1 내부
ip route get 10.30.10.20
ping -c 3 10.30.10.20
ip neigh show dev eth1
```

Neighbor 상태가 INCOMPLETE 또는 FAILED라면 주소 해석 실패를 의심할 수 있다. 방화벽이나 NIC 상태도 점검해야 하므로 ping 실패만으로 원인을 확정하지 않는다.

## 6. GRE Tunnel 구성과 명령 오류

GRE의 remote_ip는 반대편 게스트 IP가 아니라 상대 compute의 Underlay IP다. 먼저 두 터널 종단 사이의 실제 경로를 확인한다.

```bash
# compute1
ip route get 10.20.8.202
ping -c 3 10.20.8.202
# compute2에서는 상대 주소 10.20.8.201을 확인
```

Underlay ping 성공과 GRE 통과는 다르다. GRE는 TCP/UDP 포트가 아닌 IP protocol 47을 사용하므로 방화벽과 상위 네트워크가 해당 프로토콜을 허용해야 한다.

각 노드에서 전용 실습 브리지와 신규 포트 이름을 확인한 후 다음처럼 구성한다.

```bash
# compute1
ovs-vsctl add-port vswitch02 gre12 \
  -- set Interface gre12 type=gre options:remote_ip=10.20.8.202
```

```bash
# compute2
ovs-vsctl add-port vswitch02 gre21 \
  -- set Interface gre21 type=gre options:remote_ip=10.20.8.201
```

| 구문 | 의미 |
| --- | --- |
| add-port vswitch02 gre12 | 터널 포트 추가 |
| -- set Interface gre12 | 동일 트랜잭션에서 인터페이스 속성 설정 |
| type=gre | GRE 터널 유형 |
| options:remote_ip | 상대 호스트 주소 |

원본에는 --set과 option:을 잘못 입력하여 오류가 발생한 기록이 있다. --와 set은 별도 인자이고 options는 복수형이다. 상대 주소를 양쪽에서 반대로 지정한다. 실제 설계에 따라 local_ip와 터널 키도 사용할 수 있다.

```bash
ovs-vsctl show
ovs-vsctl list Interface gre12
ovs-vsctl list-ports vswitch02
```

compute2에서는 gre21을 조회한다. OVSDB 조회만으로 데이터 평면의 통신 성공이 입증되는 것은 아니다.

## 7. GRE 캡슐화와 통신 검증

![GRE의 내부·외부 주소 및 헤더](../../images/kt-cloud-bootcamp-20260529/gre-encapsulation.svg)

송신 OVS가 내부 Ethernet 프레임을 GRE 및 외부 IP 헤더로 감싸고, Underlay가 외부 IP로 전달한다. 반대쪽 OVS가 캡슐을 제거한 뒤 내부 스위치에 원래 프레임을 전달한다.

| 구분 | 내부 | 외부 |
| --- | --- | --- |
| 출발지 IP 예시 | 10.30.10.10 | 10.20.8.201 |
| 목적지 IP 예시 | 10.30.10.20 | 10.20.8.202 |
| 역할 | 게스트 간 통신 | 터널 종단 간 통신 |

GRE 자체는 암호화나 인증을 제공하지 않는다. 신뢰 경계 밖에서는 별도 안전한 전송 방식과 정책이 필요하다. 전날 배운 VXLAN은 UDP 기반이고 24비트 VNI로 논리 세그먼트를 구분한다. 오늘의 GRE 실습을 VXLAN 구현으로 표현하지 않는다.

MTU(Maximum Transmission Unit, 엠티유)는 인터페이스의 네트워크 계층 전송 크기 제한이다. L2 GRE에서 외부 IPv4 20바이트, 기본 GRE 4바이트, 내부 Ethernet 14바이트를 고려하면 외부 IP MTU 대비 게스트 IP MTU에 최소 38바이트 정도의 여유가 필요할 수 있다. 키·체크섬·VLAN·IPv6 등 실제 옵션에 따라 오버헤드가 증가한다.

```bash
# rocky1
ping -c 3 10.30.10.20
# rocky2
ping -c 3 10.30.10.10
```

GRE 구성 전 ping 실패, 구성 후 양방향 ping 성공이 원본에 남아 있다. 이날의 핵심 결과다. 패킷 캡처 원본 전체, MTU, 처리량, 장시간 안정성은 별도 검증하지 않았다.

![Overlay 장애 분석 순서](../../images/kt-cloud-bootcamp-20260529/overlay-diagnostics.svg)

```bash
# compute1, 권한 있는 실습망에서만
tcpdump -ni ens160 'ip proto 47 and host 10.20.8.202'
```

```bash
ovs-ofctl dump-flows vswitch02
ovs-vsctl list-ports vswitch02
```

| 확인 위치 | 점검 대상 |
| --- | --- |
| 게스트 | IP, 마스크, 연결 경로, NIC |
| VM과 Bridge | virsh domiflist, vnet 연결 |
| OVS | GRE remote_ip, 포트, 전달 규칙 |
| Underlay | 라우팅, protocol 47 허용, 외부 인터페이스 |
| 작은 패킷만 성공 | MTU, 단편화, 경로 MTU |
| 단방향만 성공 | 반대쪽 설정, 방화벽 및 전달 상태 |

OpenStack Neutron은 이러한 가상 네트워크, 포트, 라우팅 및 보안 정책을 API로 관리하고 백엔드에 적용한다. 오늘의 OVS/GRE는 내부 원리를 수동으로 체험한 실습이며 전체 OpenStack을 구축한 결과는 아니다.

## 8. RAID의 종류와 용량

![RAID 0·1·5·6 데이터 배치 비교](../../images/kt-cloud-bootcamp-20260529/raid-layout.svg)

RAID(Redundant Array of Independent Disks, 레이드)는 여러 디스크를 배열로 구성하여 성능, 용량, 장애 허용 수준을 조절하는 기술이다. 하드웨어 RAID는 전용 컨트롤러 등을 사용하며 소프트웨어 RAID는 OS 저장소 계층에서 관리한다. Linux md RAID와 LVM RAID는 서로 다른 구현 및 관리 체계다.

Striping(스트라이핑)은 데이터를 여러 디스크에 분산하고, Mirroring(미러링)은 같은 데이터를 복제한다. Parity(패리티)는 손실 데이터를 복원하는 데 쓰는 계산 정보다.

동일한 유효 크기 S의 디스크 N개를 가정한다.

| RAID | 최소 장치 | 이론적 용량 | 장치 장애 허용 |
| --- | ---: | --- | --- |
| 0 | 2 | N × S | 없음 |
| 1 | 2 | S (전체 미러 기준) | 한 복사본이 살아 있는 범위 |
| 5 | 3 | (N-1) × S | 1개 |
| 6 | 4 | (N-2) × S | 2개 |

2TB 디스크 네 개의 RAID 5는 이론상 6TB, RAID 6은 4TB다. 네 개를 모두 동일 데이터로 미러링하는 RAID 1은 2TB이며, 두 개씩 미러링하고 스트라이핑하는 RAID 10과 구분한다. 실제 용량은 파일시스템, 메타데이터, 디스크 크기 차이 및 예비 디스크 때문에 줄어들 수 있다.

> [!NOTE]
> RAID 0은 병렬 I/O로 성능을 높일 수 있지만 디스크 하나의 장애가 배열 전체의 데이터 접근 불능으로 이어질 수 있다. RAID 5·6은 패리티 계산과 작은 랜덤 쓰기, 재구성 비용을 고려한다. 워크로드와 장치, 캐시, 구현에 따라 성능이 다르므로 항상 특정 RAID가 더 빠르다고 단정하지 않는다.

JBOD(Just a Bunch Of Disks, 제이비오디)는 독립 디스크나 선형으로 묶은 저장소를 가리키는 용어로 쓰이며 장비에 따라 의미가 다르다. RAID 수준의 중복성을 보장하지 않는다.

## 9. 패리티의 복원 원리

![XOR 패리티로 한 블록을 복원하는 예시](../../images/kt-cloud-bootcamp-20260529/parity-recovery.svg)

XOR(Exclusive OR, 배타적 논리합)은 비트가 다르면 1, 같으면 0을 반환한다. RAID 5의 패리티 원리를 단순화하면 다음과 같다.

```text
A = 1011
B = 0110
P = A XOR B = 1101

B 손실:
A XOR P = 1011 XOR 1101 = 0110
```

RAID 5는 데이터와 패리티를 여러 장치에 분산한다. 단일 장치 장애는 나머지 블록을 통해 복원할 수 있지만 일반적으로 두 장치가 동시에 손실되면 복구 범위를 넘는다. RAID 6의 두 번째 패리티는 동일 XOR 값을 복제한 것이 아니라 독립적인 복원 정보를 사용한다.

Fault Tolerance(FT, 폴트 톨러런스, 결함 허용)는 설계 범위 안의 장애 발생에도 기능을 유지할 수 있는 성질이다. 배열이 degraded 상태에서 작동한다고 정상 성능과 추가 장애 보호까지 보장되는 것은 아니다. 재구성(Rebuild)의 시간, 용량과 추가 장애 위험을 고려한다.

오늘 RAID는 개념 학습이다. 배열 생성이나 디스크 분리 복구 시험을 수행한 기록은 아니다. 운영 장치에 mdadm --create 등의 초기화 작업을 실행하지 않는다.

## 10. 스토리지 클러스터와 백업

![디스크·호스트 장애 영역과 독립 백업](../../images/kt-cloud-bootcamp-20260529/storage-failure-domains.svg)

Failure Domain(페일리어 도메인, 장애 영역)은 하나의 장애에 함께 영향을 받는 자원 범위다. 단일 서버 RAID는 서버 자체, 전원, 랙 또는 사이트 장애를 모두 막지 못한다.

| 보호 방식 | 목적 | 한계 |
| --- | --- | --- |
| RAID | 배열 내 장치 장애 | 서버·사이트·삭제 보호 아님 |
| 분산 복제 / Erasure Coding | 지정한 장애 영역에 데이터 분산 | 정책, quorum, 여유 용량에 의존 |
| Snapshot | 특정 시점 상태 보존 | 원본 장애 영역을 공유할 수 있음 |
| 독립 백업 | 손상·삭제·재해 후 복원 | 보존 정책과 복원 검증 필요 |

Erasure Coding(이레이저 코딩, 소거 코딩)은 데이터를 여러 데이터 및 복구용 조각으로 나눈다. Quorum(쿼럼)은 분산 시스템이 안전하게 의사결정할 수 있도록 요구하는 참여 조건이다. 복제만으로 실수로 삭제한 과거 데이터를 복구할 수 있다는 보장은 없다.

RPO(Recovery Point Objective, 복구 시점 목표)는 허용 가능한 데이터 손실 시간 범위이고, RTO(Recovery Time Objective, 복구 시간 목표)는 복구에 허용되는 시간이다. 백업 주기·보존·독립 저장 위치와 복원 시험을 함께 설계한다.

## 11. Ceph와 GlusterFS

![Ceph와 GlusterFS 논리 구조](../../images/kt-cloud-bootcamp-20260529/distributed-storage.svg)

Ceph(세프)는 RADOS(Reliable Autonomic Distributed Object Store) 기반의 분산 스토리지 플랫폼이다. CRUSH(Controlled Replication Under Scalable Hashing, 크러시)는 클러스터의 토폴로지 및 정책에 따라 데이터 배치를 계산한다.

| Ceph 구성요소 | 역할 |
| --- | --- |
| MON (Monitor) | 클러스터 맵과 모니터 합의 |
| MGR (Manager) | 상태·통계·관리 모듈 |
| OSD (Object Storage Daemon) | 객체 저장 및 복제·복구 |
| MDS (Metadata Server) | CephFS 파일 메타데이터 |
| RBD (RADOS Block Device) | 블록 장치 |
| CephFS | 분산 파일시스템 |
| RGW (RADOS Gateway) | S3 등 객체 API |

CRUSH의 객체 배치 계산과 MDS의 파일 메타데이터 역할을 구분한다. 복제본이 실제로 다른 호스트나 랙에 배치되려면 해당 failure domain과 CRUSH 규칙을 설계해야 한다.

GlusterFS(글러스터에프에스)는 여러 서버의 Brick(브릭, 저장 디렉터리)을 Volume으로 구성해 분산 파일시스템을 제공한다. Distributed Volume은 파일 분산, Replicated Volume은 복제, Distributed Replicated Volume은 두 방식을 조합한다. 모든 Gluster Volume이 자동으로 복제되는 것은 아니다.

| 구분 | Ceph | GlusterFS |
| --- | --- | --- |
| 중심 서비스 | 객체·블록·파일 | 파일시스템 |
| 데이터 배치 | CRUSH 등 | 볼륨 유형에 따른 분산·복제 |
| 주요 구성 | MON/MGR/OSD, MDS/RGW | 노드·Brick·Volume |
| 활용 | 클라우드 스토리지 백엔드 | 공유 파일시스템 |
| 운영 점검 | 복제/EC, quorum, failure domain | replica 배치, quorum, split-brain |

OpenStack의 Cinder·Glance·Nova 등과 Ceph를 연결하거나 Kubernetes CSI 드라이버를 사용하는 구성이 가능하다. 실제 도입에는 버전 호환성 및 지원 상태를 확인한다. 이날 Ceph와 GlusterFS를 직접 구축하거나 부하 시험한 것은 아니다.

## 12. RPM 패키지 관리와 의존성 오류

![직접 RPM 설치와 DNF의 차이](../../images/kt-cloud-bootcamp-20260529/package-dependencies.svg)

RPM(RPM Package Manager, 알피엠)은 패키지 형식 및 관리 도구다. DNF(Dandified YUM, 디엔에프)는 저장소의 메타데이터와 패키지 요구사항을 바탕으로 의존성을 해결하고 RPM 트랜잭션을 관리한다.

Dependency(디펜던시, 의존성)는 프로그램 설치·실행에 필요한 다른 패키지나 기능이다. Repository(리포지터리, 저장소)는 패키지와 메타데이터를 배포하는 위치다.

수업에서는 compute1에서 gedit으로 파일을 만든 뒤 CLI로 내용을 확인했다. gedit 패키지를 조회하고 삭제한 후 명령이 동작하지 않는 것을 확인했다. 동일 RPM의 직접 설치는 compute1에서 성공했으나 storage에서는 GTK 등의 의존성이 부족해 실패했다.

```bash
rpm -q gedit
rpm -qi gedit
rpm -ql gedit
command -v gedit
```

command -v로 현재 셸의 명령 탐색 결과를 확인할 수 있다. 패키지 설치 여부, 실행 파일 존재, PATH, 셸의 해시된 경로는 구분한다. 제거한 프로그램의 해시가 남은 경우 hash -r로 초기화할 수 있다.

다음 파일은 당시 실습 패키지명이다. 현재 운영 서버에 해당 구버전 설치를 권장하는 것은 아니다.

```bash
rpm -qpi ./gedit-3.28.1-3.el8.x86_64.rpm
rpm -qpR ./gedit-3.28.1-3.el8.x86_64.rpm
rpm -K ./gedit-3.28.1-3.el8.x86_64.rpm
```

| RPM 명령 | 역할 |
| --- | --- |
| rpm -qa | 설치 패키지 전체 조회 |
| rpm -qR 패키지 | 설치된 패키지 요구사항 |
| rpm -qpR 파일.rpm | 파일의 요구사항 |
| rpm -Uvh 파일.rpm | 설치 또는 업그레이드 |
| rpm -e 패키지 | 제거 |
| rpm -V 패키지 | 설치 파일과 패키지 DB 정보 비교 |

RPM은 의존성을 검사하지만 일반적인 직접 설치는 부족한 패키지를 저장소에서 자동으로 가져오지 않는다. --nodeps나 강제 설치로 오류를 무시하지 않는다. 서명 검증은 공식 공급자의 신뢰할 수 있는 키를 기준으로 수행한다.

## 13. DNF의 저장소와 트랜잭션

storage 노드의 Failed dependencies 기록에는 desktop-file-utils, gsettings-desktop-schemas, gtk3, gvfs, libX11 등 부족한 항목이 있었다. 서버마다 설치된 패키지와 설정이 다르므로 동일 RPM의 결과도 달라질 수 있다.

```bash
cat /etc/os-release
dnf repolist --all
dnf info gedit
dnf repoquery --requires gedit
```

DNF는 /etc/yum.repos.d/의 .repo 설정 및 /etc/dnf/dnf.conf 등의 설정을 참고한다. 설치할 정확한 버전은 활성 저장소, 아키텍처, 버전 고정, 모듈 및 정책에 따라 달라진다.

```bash
# 실제 설치를 승인하지 않고 제안된 트랜잭션 검토
dnf --assumeno install ./gedit-3.28.1-3.el8.x86_64.rpm
```

--assumeno로 설치를 승인하지 않더라도 저장소 메타데이터 다운로드 및 캐시 갱신은 발생할 수 있다. 원본은 DNF가 로컬 RPM의 의존성을 해결할 수 있다는 학습 내용을 포함하지만 storage에서 재설치 후 GUI 정상 실행까지 별도로 확인된 것은 아니다.

| DNF 명령 | 역할 |
| --- | --- |
| dnf install 패키지 | 저장소 기반 설치 |
| dnf install ./파일.rpm | 로컬 RPM 및 의존성 설치 |
| dnf check-update | 업데이트 가능 목록 확인 |
| dnf upgrade 패키지 | 지정 패키지와 필요한 관련 항목 갱신 |
| dnf remove 패키지 | 제거 트랜잭션 |
| dnf group list | 그룹 조회 |
| dnf group install "Development Tools" | 개발 도구 그룹 설치 |
| dnf clean all | 캐시 정리 |
| dnf history | 트랜잭션 이력 조회 |

DNF 4에서 check-update는 업데이트가 있을 때 종료 코드 100을 반환할 수 있다. 0이 아닌 모든 값이 같은 의미의 장애가 아니다.

```bash
dnf check-update
rc=$?
case "$rc" in
  0) printf '%s\n' 'No updates reported' ;;
  100) printf '%s\n' 'Updates available' ;;
  *) printf 'DNF check failed: %s\n' "$rc" >&2; exit "$rc" ;;
esac
```

전체 업그레이드·제거에 -y를 무조건 붙이지 않고 제안된 변경과 서비스 재시작 여부를 확인한다. 전날의 mirrorlist 오류도 DNF 자체가 아니라 저장소 접근 문제였다는 점을 연결한다. 서명 검증 비활성화와 배포판 간 패키지 임의 혼용은 정상적인 해결책이 아니다.

## 14. tar와 압축 도구

![아카이브 생성에서 복원 검증까지](../../images/kt-cloud-bootcamp-20260529/archive-pipeline.svg)

tar(Tape Archive, 타르)는 파일과 디렉터리를 아카이브로 묶는다. gzip, bzip2, xz는 압축 형식 및 도구다. zip은 파일 묶기와 압축을 함께 처리할 수 있다.

| 형식 | 생성 예시 |
| --- | --- |
| .tar | tar -cf archive.tar test1 |
| .tar.gz | tar -czf archive.tar.gz test1 |
| .tar.xz | tar -cJf archive.tar.xz test1 |
| .tar.bz2 | tar -cjf archive.tar.bz2 test1 |
| .zip | zip -r archive.zip test1 |

압축률과 속도는 데이터 및 옵션에 따라 다르다. 개별 gzip/xz는 기본 동작에서 입력 파일을 제거할 수 있으므로 원본을 보존하려면 -k 등 적절한 옵션을 사용한다.

| tar 옵션 | 역할 |
| --- | --- |
| -c | 생성 |
| -x | 추출 |
| -t | 목록 조회 |
| -f | 아카이브 파일명 |
| -z / -J / -j | gzip / xz / bzip2 |
| -C | 대상 기준 디렉터리 변경 |
| -v | 처리 과정 출력 |

GNU tar가 절대경로의 선행 슬래시를 제거한다는 경고는 일반적으로 안전한 복원을 위한 동작이다. -C로 기준 경로를 지정해 상대 경로로 저장할 수 있다.

아래는 자신이 소유한 test1이 존재하고 대상 아카이브가 없는 별도 실습 디렉터리에서 실행하는 예시다.

```bash
tar -cJf lab-backup.tar.xz -C "$HOME" test1
tar -tJf lab-backup.tar.xz
xz -t lab-backup.tar.xz
```

```bash
restore_dir=$(mktemp -d) || exit 1
tar -xJf lab-backup.tar.xz -C "$restore_dir" \
  --no-same-owner --no-same-permissions
ls -l "$restore_dir/test1"
```

생성, 목록 조회, 압축 무결성, 실제 복원은 다른 검사다. 신뢰할 수 없는 아카이브는 경로·파일 유형·링크 등을 확인하고 최소 권한의 격리 환경에서 추출한다. 쓰기 중인 서비스 데이터에는 일관성 있는 스냅샷이나 애플리케이션에 맞는 백업이 필요하다.

## 15. 표준 입출력과 로그

| 파일 디스크립터 | 의미 |
| --- | --- |
| 0 | 표준 입력 |
| 1 | 표준 출력 |
| 2 | 표준 에러 |

| 표현 | 의미 |
| --- | --- |
| command > out.log | 표준 출력 저장 |
| command >> out.log | 출력 추가 |
| command 2> err.log | 표준 에러 저장 |
| command >> out.log 2>&1 | 출력과 에러를 한 로그에 추가 |
| command 2> /dev/null | 표준 에러 버림 |

수업에서는 tar 경고를 표시하지 않으려고 2> /dev/null을 사용했다. 운영 백업은 오류를 버리지 않고 로그와 종료 코드를 보존해야 한다. 메시지가 없다는 사실은 성공을 뜻하지 않는다.

```bash
now=$(date +%y%m%d%H%M)
printf '%s.tar.xz\n' "$now"
```

명령 치환을 이용하면 날짜를 파일명에 반영할 수 있다. 동일 분에 중복 실행될 경우 충돌 가능성이 있으므로 초 단위·고유 이름 또는 잠금 등을 고려한다.

## 16. cron, at, Kubernetes CronJob

![주기적 백업 작업의 흐름](../../images/kt-cloud-bootcamp-20260529/scheduled-backup.svg)

cron(크론)은 정해진 규칙에 따라 반복 작업을 예약한다. RHEL 계열의 crond는 예약을 실행하는 데몬이다. at(앳)은 일회성 예약이며 atd 서비스가 필요할 수 있다.

| 필드 | 값 |
| --- | --- |
| 분 | 0~59 |
| 시 | 0~23 |
| 일 | 1~31 |
| 월 | 1~12 |
| 요일 | 일반적으로 0~7, 일요일 0 또는 7 |

```cron
# 사용자 crontab (crontab -e)
*/2 * * * * /bin/bash /home/labuser/backup.sh

# 시스템 crontab (/etc/crontab)
*/2 * * * * labuser /bin/bash /home/labuser/backup.sh
```

둘은 사용자 필드 유무를 비교한 예시다. 동시에 등록하지 않는다. 실제 계정과 경로를 확인한다.

| 표현 | 의미 |
| --- | --- |
| */2 * * * * | 2분마다 |
| */5 * * * * | 5분마다 |
| 0 5 * * * | 매일 05:00 |
| 0 5 * * 1-5 | 월~금 05:00 |
| 0 5 1 * * | 매월 1일 05:00 |

일과 요일을 모두 제한하면 일반적인 Cronie 구현에서는 둘 중 하나를 만족하는 날 실행될 수 있다. 시간대와 DST, 구현 차이를 확인한다. cron 명령 필드의 이스케이프되지 않은 %가 특별하게 해석될 수 있으므로 날짜 형식을 스크립트 안에 두는 것이 편리하다.

```bash
systemctl status crond
crontab -l
journalctl -u crond --no-pager -n 50
```

사용자 crontab과 시스템 crontab은 별도다. Cronie는 일반적으로 변경된 crontab을 감지하므로 수정할 때마다 데몬을 재시작할 필요가 있는 것은 아니다.

Kubernetes CronJob(크론잡)은 일정에 따라 Job을 생성하고 Job은 Pod의 작업 완료를 관리한다. concurrencyPolicy, startingDeadlineSeconds, timeZone, Job 이력 보존 및 작업의 멱등성을 고려한다. 정확히 한 번 실행된다고 보장하지 않으므로 중복·누락을 대비한다. 이날 Kubernetes CronJob을 실제 배포한 것은 아니다.

## 17. 2분마다 tar.xz 백업 생성

과제는 /root 아래 test1의 a.txt, b.txt를 tar.xz로 묶고 현재 연월일시분을 파일명으로 지정하는 것이었다. 직접 실행에서 Permission denied가 발생하여 chmod +x를 적용했다.

```bash
#!/bin/bash
now=$(date +%y%m%d%H%M)
tar -cJf "$now.tar.xz" test1
```

이는 당시 수업의 기본 흐름이다. 실행 디렉터리에 의존하고 동일 파일명을 덮어쓸 수 있으며 실패한 파일이 남을 수 있다.

원본에는 crond active (running), CROND CMD 로그와 날짜 기반 복수 아카이브 생성 기록이 있다. 파일명 예시는 15:50과 15:54이므로 모든 2분 단위 실행이 빠짐없이 성공했다고 확대 해석하지 않는다. 백업 복원 및 장기간 보존 시험도 미확인이다.

### 보완한 학습용 스크립트

아래는 현재 사용자가 소유한 $HOME/test1을 로컬 $HOME/lab-backups에 보관하는 예시다. root 권한은 필요하지 않다. tar, xz, flock 및 저장 공간을 확인한다.

```bash
#!/bin/bash
set -u
umask 077
src="$HOME/test1"
dest="$HOME/lab-backups"

[ -d "$src" ] || { printf 'Source missing\n' >&2; exit 1; }
mkdir -p -- "$dest" || exit 1
exec 9>"$dest/.backup.lock" || exit 1
flock -n 9 || { printf 'Backup already running\n' >&2; exit 1; }

stamp=$(date +%Y%m%d-%H%M%S) || exit 1
tmp=$(mktemp "$dest/.partial.XXXXXXXX") || exit 1
trap 'rm -f -- "$tmp"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if tar -cJf "$tmp" -C "$HOME" test1 &&
   xz -t "$tmp" &&
   tar -tJf "$tmp" >/dev/null; then
    final="$dest/$stamp.tar.xz"
    ln -T -- "$tmp" "$final" || exit 1
    printf 'Archive created: %s\n' "$final"
else
    printf 'Backup failed\n' >&2
    exit 1
fi
```

flock은 같은 잠금 파일을 사용하는 프로세스의 겹친 실행을 방지한다. mktemp로 고유 임시 파일을 만들고 성공한 결과만 같은 디렉터리에서 최종 이름으로 연결한다. GNU ln -T는 기존 최종 파일을 덮어쓰지 않고 실패한다. EXIT trap은 자신의 임시 파일만 제거한다. 분산 파일시스템의 잠금과 하드 링크 지원은 별도 확인해야 한다.

```bash
bash -n "$HOME/backup.sh"
bash "$HOME/backup.sh"
ls -lh "$HOME/lab-backups"
```

직접 실행과 복원 검증 후 사용자 cron 한 곳에 등록한다.

```cron
*/2 * * * * /bin/bash /home/labuser/backup.sh >> /home/labuser/backup.log 2>&1
```

cron의 PATH·HOME·계정과 권한을 확인하고 실습 후 해당 예약 행만 제거하거나 주석 처리한다. 운영에서는 보존 기간·용량 상한·별도 저장소 복제와 복원 훈련을 추가한다. 위 스크립트는 새 보완 예시이며 당시 원본에서 실제 실행된 코드는 아니다.

## 18. Bash 스크립트 기본

Shell(셸)은 명령을 해석하는 프로그램이다. Bash(Bourne Again SHell, 배시)는 대표적인 셸이다. Shebang(시뱅)은 스크립트 첫 줄의 #!로 인터프리터를 지정하는 표기다.

```bash
#!/bin/bash
name="rocky"
printf 'Hello %s\n' "$name"
```

```bash
chmod u+x example.sh
./example.sh
/bin/bash example.sh
```

직접 실행에는 실행 권한, 유효한 shebang과 파일시스템 조건이 필요하다. /bin/bash에 파일을 인자로 전달할 때 파일 실행 비트는 필요하지 않지만 읽기 권한은 필요하다.

| 표현 | 의미 |
| --- | --- |
| a; b | a 다음에 b 실행(보통 성공 여부와 무관) |
| a && b | a 성공 시에만 b 실행 |
| a \|\| b | a 실패 시 b 실행 |
| '문자열' | 작은따옴표 내부 확장 억제 |
| "문자열" | 변수·명령 치환 허용, 단어 분리 억제 |
| name=value | 변수 대입, 등호 주변 공백 없음 |
| "$name" / "${name}" | 변수 참조 |
| $(command) | 명령 치환 |
| $((1 + 2)) | 산술 확장 |

수업에서는 echo -n, echo -e와 $[1+2] 형태도 다뤘다. echo 옵션은 구현에 따라 차이가 있으므로 일정한 출력에는 printf를 사용하기 좋다. $[ ]는 과거 Bash 산술 문법이고 새 코드는 $(( ))를 권장한다.

```bash
name='rocky'
printf '%s\n' '$name'
printf '%s\n' "$name"
printf '%s\n' "${name}-01"
count=$((1 + 2))
printf '%s\n' "$count"
```

Bash 기본 산술은 정수 중심이며 소수 계산에는 bc, awk 등 별도 도구가 필요하다. 사용자 입력을 산술식에 그대로 넣기 전에 숫자 형식을 검증한다.

```bash
role=compute
export role
printf '%s\n' "$role"
```

일반 변수는 현재 셸에서 사용하고 export한 변수는 자식 프로세스에 전달된다. env 출력에는 비밀정보가 있을 수 있어 전체 로그를 공개하지 않는다. IFS(Internal Field Separator)는 단어 분리 등에 사용되며 입력 보존에는 IFS= read -r를 활용한다.

## 19. 종료 코드와 조건문

![Bash if의 종료 상태 분기](../../images/kt-cloud-bootcamp-20260529/shell-condition.svg)

Bash if는 조건 위치의 명령의 종료 상태를 평가한다. 0은 성공이고 그 외는 then 경로를 선택하지 않는다. 명령의 출력 문자열 자체를 참·거짓으로 바꾸는 것이 아니다.

```bash
if test -d "$HOME/test1"; then
    printf 'Source directory exists\n'
else
    printf 'Source directory missing\n' >&2
fi
```

```bash
test -d "$HOME/test1"
rc=$?
printf 'Exit status: %s\n' "$rc"
```

$?는 직전 명령의 종료 코드이므로 다른 명령 실행 전 저장한다. 파이프라인은 기본적으로 마지막 명령의 상태를 따르며 Bash의 pipefail 설정으로 앞부분의 실패도 반영할 수 있다.

| 분류 | 주요 표현 |
| --- | --- |
| 숫자 | -eq, -ne, -gt, -lt, -ge, -le |
| 문자열 | =, !=, -z, -n |
| 파일 | -e, -f, -d, -r, -w, -x |
| Bash 확장 조건 | [[ ... ]] |

[ condition ]의 공백은 각각을 인자로 구분하기 위해 필요하다. 변수에 큰따옴표를 붙여 빈 값이나 공백의 문제를 줄일 수 있지만 문자열이 올바른 정수로 변환되는 것은 아니다. 메뉴 입력에는 문자열 case가 명확하다.

```bash
printf 'Choose OS (1=cirros, 2=rocky): '
IFS= read -r choice || exit 1
case "$choice" in
  1) printf '%s\n' 'CirrOS' ;;
  2) printf '%s\n' 'Rocky' ;;
  *) printf '%s\n' 'Invalid selection' >&2; exit 1 ;;
esac
```

test의 거짓 결과와 실행 오류는 의미가 다를 수 있다. 중요 작업에서는 명령별 종료 코드 정의를 확인한다.

## 20. VM 생성 자동화 과제

![사용자 입력에서 VM 생성 및 상태 확인](../../images/kt-cloud-bootcamp-20260529/vm-automation.svg)

마지막 과제에서는 OS, 인스턴스 이름, 타입을 입력받아 이미지 복사와 virt-install을 수행하는 mkinstance 스크립트를 작성했다.

| 메뉴 | 선택 |
| --- | --- |
| OS 1 | CirrOS |
| OS 2 | Rocky GenericCloud |
| Type 1 | 1 vCPU, 1024 MiB |
| Type 2 | 2 vCPU, 2048 MiB |

타입 명칭은 수업에서 사용한 사양 메뉴이며 OpenStack의 기본 Flavor를 뜻하지 않는다. 이 스크립트는 앞서 구성한 OVS Overlay 대신 libvirt default 네트워크를 사용했다.

원본에는 OS 1, 이름 cirros1, Type 1 선택 후 다음 결과가 남았다.

```text
WARNING No operating system detected, VM performance may suffer.
Starting install...
Domain creation completed.
...
cirros1    running
```

OS 자동 감지 경고가 당시 VM 생성과 실행을 막지는 않았다. 실제 OS에 맞는 옵션을 virt-install 버전과 osinfo-query os 등으로 확인한다. running은 하이퍼바이저의 상태이지 게스트 부팅·SSH·서비스 정상까지 입증하지 않는다.

### 원본 스크립트의 개선 포인트

| 원본 방식 | 보완 |
| --- | --- |
| 1이 아니면 모두 Rocky/큰 사양 | 메뉴의 허용 값만 수락 |
| 변수 미인용 | 이름 검증 및 인자 보호 |
| cp 종료 코드 미확인 | 원본·마운트·충돌·실패 검사 |
| 이미지 확장자만 사용 | 실제 포맷 확인 |
| 무조건 완료 문구 출력 | virt-install 성공 여부 확인 |
| grep으로 이름 검색 | 정확한 이름·도메인 상태 조회 |

다음은 단일 관리자 전용 실습 환경용 보완 예시다. 공유 스토리지의 전역 이름 할당과 동시 생성 잠금은 별도 설계가 필요하다. 원본 이미지가 신뢰할 수 있는 미사용 qcow2이고, 관리자가 대상 경로를 독점하며 default 네트워크가 활성 상태임을 확인한다.

```bash
#!/bin/bash
set -u
die() { printf 'Error: %s\n' "$*" >&2; exit 1; }
uri=qemu:///system
base=/remote
mountpoint -q "$base" || die 'Shared storage not mounted'

printf 'OS (1=cirros, 2=rocky): '
IFS= read -r os || die 'Input ended'
case "$os" in
  1) source="$base/cirros-0.6.2-x86_64-disk.img" ;;
  2) source="$base/Rocky-8-GenericCloud-Base.latest.x86_64.qcow2" ;;
  *) die 'Invalid OS' ;;
esac

printf 'Instance name: '
IFS= read -r name || die 'Input ended'
[[ "$name" =~ ^[a-zA-Z][a-zA-Z0-9_-]{0,39}$ ]] || die 'Invalid name'

printf 'Type (1=1vCPU/1024MiB, 2=2vCPU/2048MiB): '
IFS= read -r type || die 'Input ended'
case "$type" in
  1) vcpus=1; ram=1024 ;;
  2) vcpus=2; ram=2048 ;;
  *) die 'Invalid type' ;;
esac

[ -f "$source" ] && [ -r "$source" ] || die 'Base image missing'
disk="$base/$name.qcow2"
[ "$source" != "$disk" ] || die 'Source and target match'

domains=$(virsh -c "$uri" list --all --name) || die 'Cannot query libvirt'
if printf '%s\n' "$domains" | grep -Fxq -- "$name"; then
    die 'Domain name already exists on this host'
fi
[ ! -e "$disk" ] && [ ! -L "$disk" ] || die 'Target disk exists'

qemu-img info "$source" || die 'Cannot inspect source'
printf 'Verified source is offline qcow2; create %s? [yes/N] ' "$name"
IFS= read -r answer || die 'Input ended'
[ "$answer" = yes ] || exit 0

(set -C; : > "$disk") || die 'Cannot reserve disk'
cp --sparse=always -- "$source" "$disk" || die 'Copy failed; inspect partial disk'

if virt-install --connect "$uri" --name "$name" \
    --vcpus "$vcpus" --memory "$ram" \
    --disk "path=$disk,format=qcow2" \
    --network network=default \
    --import --graphics none --noautoconsole; then
    virsh -c "$uri" dominfo "$name" || die 'Domain inspection failed'
    virsh -c "$uri" domstate "$name" || die 'State inspection failed'
else
    die 'VM creation failed; inspect domain and disk before cleanup'
fi
```

qemu-img info는 조회이며 출력의 실제 포맷 검증을 대신하지 않는다. 확인 프롬프트 전에 운영자가 원본의 포맷, 무결성, 미사용 상태, 저장 공간 및 권한을 확인해야 한다. set -C는 일반적인 파일 생성 시 기존 파일을 덮어쓰지 않도록 하지만 분산 VM 이름 잠금이나 공유 경로의 동시 변경 문제는 해결하지 않는다.

실패한 디스크나 도메인을 자동 삭제하지 않았다. 실제 연결과 소유권을 확인한 후 정리한다. 운영에서는 중앙 오케스트레이션, 이미지 검증, 자원 한도, 동시 실행 제어, 실패 상태 및 감사 기록이 추가로 필요하다.

```bash
bash -n ./mkinstance
virsh -c qemu:///system list --all
virsh -c qemu:///system domiflist cirros1
```

bash -n은 구문 검사일 뿐 외부 명령 실행이나 VM 생성 시험은 아니다. 보완 코드는 당시 실습에 추가된 예시이며 실제 기능 시험과 게스트 상태 검증은 별도다.

## 21. 이날 결과와 검증 경계

| 분야 | 원본 기록에서 확인되는 범위 |
| --- | --- |
| OVS 외부 브리지 | vswitch01 전환, IP·기본 경로 수정 |
| OVS Overlay | vswitch02 및 양쪽 GRE 포트 설정 |
| 게스트 통신 | GRE 전 ping 실패, 구성 후 양방향 성공 |
| RAID/Ceph/GlusterFS | 개념 학습 |
| RPM | gedit 조회·제거·재설치, storage 의존성 오류 |
| tar/cron | 권한 오류 해결, crond CMD 및 복수 아카이브 생성 |
| Bash VM 생성 | CirrOS 선택, 도메인 생성 및 running |
| 백업 복원·MTU·부하·장애 복구 | 정량·전수 검증 미확인 |
| 보완 스크립트 | 새 학습 예시, 실제 VM 생성 시험 아님 |

원본 Daily/Weekly Review와 메인 노트의 기록을 재구성했다. VM과 클러스터를 다시 실행하거나 첨부 이미지 전체를 대조하지 않았다. 시각자료도 실습 원리를 설명하는 자체 개념도이며 실제 실행 로그나 캡처가 아니다.

## 22. 3주차를 마치며

26일에는 공유 스토리지와 DNS·ALB, 27일에는 KVM과 Live Migration, 28일에는 Linux Bridge와 OpenStack의 네트워크 구조를 학습했다. 29일에는 독립된 가상 스위치를 GRE로 연결하고, 저장소 안정성과 반복 작업의 자동화를 학습했다.

이번 주의 핵심은 디스크·VM·네트워크·운영 명령을 서비스 정상화의 조건으로 연결하는 것이다. VM이 running이어도 네트워크가 없으면 서비스에 접근할 수 없고, 패키지 설치가 가능하더라도 의존성과 저장소가 맞지 않으면 배포가 실패할 수 있다. 백업 파일이 있다고 복원이 검증된 것은 아니다.

## 참고 자료

- [Open vSwitch - Connecting VMs Using Tunnels](https://docs.openvswitch.org/en/latest/howto/tunneling/)
- [libvirt - virsh command reference](https://www.libvirt.org/manpages/virsh.html)
- [RHEL 8 - Managing RAID](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/8/html/managing_storage_devices/managing-raid_managing-storage-devices)
- [Ceph - Architecture](https://docs.ceph.com/en/reef/architecture/)
- [Ceph - CRUSH Maps](https://docs.ceph.com/en/reef/rados/operations/crush-map/)
- [GlusterFS - Architecture](https://docs.gluster.org/en/latest/Quick-Start-Guide/Architecture/)
- [DNF - Command Reference](https://dnf.readthedocs.io/en/latest/command_ref.html)
- [GNU tar manual](https://www.gnu.org/software/tar/manual/tar.html)
- [crontab(5)](https://man7.org/linux/man-pages/man5/crontab.5.html)
- [Kubernetes - CronJob](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/)
- [GNU Bash Reference Manual](https://www.gnu.org/software/bash/manual/bash.html)
