---
title: "05.28 - OpenStack 구조, VXLAN과 Linux Bridge, OVS 설치"
date: 2026-12-04
draft: false
record_period: "학습일 2026.05.28"
description: "OpenStack 노드와 네트워크 격리, VXLAN 캡슐화, KVM NIC 변경과 Rocky 이미지 SSH 설정, Linux Bridge 전환 및 마이그레이션, OVS 저장소 오류 해결."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 3주차"]
record_type: "daily"
study_date: "2026-05-28"
tags: ["KT Cloud Bootcamp", "OpenStack", "Linux", "KVM", "Network", "VXLAN", "Linux Bridge", "Open vSwitch"]
---

어제는 NFS 공유 디스크를 사용하는 VM을 만들고 실행 위치를 다른 compute로 옮겼다. 그런데 두 컴퓨트가 모두 같은 이름의 libvirt 가상 네트워크를 가진다고 해서 서로의 VM이 같은 네트워크에 있는 것은 아니다. 오늘은 이 문제를 직접 다루면서 클라우드가 네트워크를 구성하는 이유를 이해했다.

오전에는 OpenStack의 역할 분리와 Overlay 기술을 공부하고, 실행 중인 VM의 NIC를 추가·제거했다. Rocky 이미지에는 일반 사용자와 SSH 공개키를 넣었다. 오후에는 Linux Bridge를 만들어 VM을 공통 L2 네트워크에 연결했으며, 마지막에는 Open vSwitch 설치 중 발생한 저장소 오류를 해결했다.

OpenStack과 VXLAN은 이날 배운 개념이다. 실제 OpenStack 클러스터 설치나 VXLAN 터널 구축을 완료한 기록은 아니다. 주소와 식별자는 공개용 예시로 변경했고, 당시 기록과 운영을 위한 보완 예시는 분리했다.

[부트캠프 3주차 학습기록](../kt-cloud-bootcamp-week-03/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 인프라 구축에서 운영까지

![인프라 구축·자동화·운영 관측의 연결](../../images/kt-cloud-bootcamp-20260528/infra-roadmap.svg)

수업 초반에는 앞으로 다룰 기술들을 전체적으로 살펴봤다. 기술 이름을 하나씩 외우기보다 어떤 문제를 해결하는지 기준으로 묶었다.

| 분야 | 기술 | 역할 |
| --- | --- | --- |
| 가상화 | KVM, OpenStack | 서버 자원을 VM 및 클라우드 서비스로 제공 |
| 자동화 | Ansible, Kolla-Ansible | 반복 설정 및 OpenStack 배포 자동화 |
| 컨테이너 | Docker, Swarm, Kubernetes | 애플리케이션 패키징·배포·오케스트레이션 |
| 로그 | ELK Stack, OpenSearch | 로그 수집·검색·분석 |
| 메트릭 | Prometheus, Grafana | 수치 지표 수집·조회·시각화 |
| 서비스 통신 | Istio, Kafka | 서비스 메시와 이벤트 스트리밍 |
| 퍼블릭 클라우드 | AWS 등 | 관리형 인프라 및 서비스 활용 |

ELK는 Elasticsearch, Logstash, Kibana를 묶어 부르는 이름이다. 각각 검색·분석 엔진, 데이터 처리 파이프라인, 조회·시각화 도구 역할을 한다. OpenSearch는 Elasticsearch와 Kibana의 과거 오픈소스 버전을 기반으로 출발한 별도 프로젝트이며, 제품과 버전에 따라 기능 및 호환성이 다르다.

Prometheus(프로메테우스)는 시계열 메트릭 수집과 질의를 제공하고, Grafana(그라파나)는 여러 데이터 소스의 결과를 시각화할 수 있다. Grafana가 자체적으로 모든 로그와 메트릭을 수집하는 것은 아니다. Istio(이스티오)는 서비스 간 통신을 제어하고 보안·관측 기능을 제공하는 Service Mesh(서비스 메시)이며, Kafka(카프카)는 이벤트 스트리밍 플랫폼이다.

| 관측 데이터 | 예시 | 활용 |
| --- | --- | --- |
| Metrics (메트릭) | CPU 사용률, HTTP 5xx 비율, 지연 시간 | 상태 추세, 경보 |
| Logs (로그) | 오류 메시지, 접속 기록, 시스템 이벤트 | 원인 추적 |
| Traces (트레이스) | 요청이 여러 서비스를 통과한 경로와 시간 | 분산 요청 병목 분석 |

Monitoring(모니터링)은 정해진 지표와 상태를 지속적으로 살피는 활동이고, Observability(옵저버빌리티, 관측성)는 외부로 드러난 신호를 바탕으로 내부 상태를 이해할 수 있는 성질을 뜻한다. 도구 설치만으로 관측성이 확보되는 것은 아니다.

수업에서 강조한 프로젝트 방향도 서버를 생성하는 데서 끝내지 않고, 자동화와 서비스 상태 검증, 장애 발생 시 원인 분석까지 연결하는 것이었다. 이날 위 기술을 모두 설치하거나 통합한 것은 아니다.

## 2. OpenStack의 노드와 서비스

![OpenStack 논리 노드와 인스턴스 요청 흐름](../../images/kt-cloud-bootcamp-20260528/openstack-nodes.svg)

OpenStack(오픈스택)은 컴퓨트·네트워크·스토리지 등의 인프라 자원을 API로 제공하는 클라우드 플랫폼이다. IaaS(Infrastructure as a Service, 서비스형 인프라)의 내부 구성 요소를 이해하기에 적합하다.

| 노드 역할 | 하는 일 | 관련 서비스 예시 |
| --- | --- | --- |
| Controller | 인증, API, 스케줄링, 상태 관리 | Keystone, Nova API/Scheduler, Glance API, Neutron API, Horizon, Placement |
| Compute | 가상 머신을 실행·관리 | nova-compute, KVM/QEMU, libvirt, 네트워크 에이전트 |
| Network | 가상 네트워크, 라우팅, 외부 연결 | Neutron 에이전트 또는 OVN 등 |
| Storage | 이미지·볼륨·파일·객체 저장 | Cinder backend, Swift, Manila, Ceph 등 |

노드 이름은 물리 서버의 종류가 아니라 역할을 설명한다. 소규모 환경에서는 하나의 서버가 여러 역할을 수행할 수 있고, 운영 환경에서는 장애 대응과 자원 분리 목적에 따라 서비스가 여러 서버에 배치될 수 있다. Neutron의 네트워크 처리도 반드시 중앙 Network Node 하나에 집중되는 것은 아니다. 사용한 백엔드와 배포 토폴로지에 따라 Compute에서 분산 처리하거나 별도 Gateway 노드에서 처리한다.

| 서비스 | 역할 |
| --- | --- |
| Keystone (키스톤) | 인증, 토큰, 서비스 카탈로그 및 권한 체계 |
| Nova (노바) | 인스턴스 생명주기 및 컴퓨트 관리 |
| Placement (플레이스먼트) | 자원 공급자의 인벤토리·할당 정보 관리 |
| Glance (글랜스) | 이미지 등록·조회·전달 |
| Neutron (뉴트론) | 가상 네트워크·서브넷·포트·라우터 API |
| Cinder (신더) | 블록 스토리지 볼륨 관리 |
| Swift (스위프트) | 객체 스토리지 |
| Manila (마닐라) | 공유 파일시스템 서비스 |
| Horizon (호라이즌) | 웹 기반 관리 대시보드 |

Glance는 이미지 API를 제공하고 실제 이미지 데이터는 설정된 스토리지 백엔드에 저장된다. Cinder도 볼륨을 관리하는 서비스로, 스토리지 장비 자체와 구분한다.

### 인스턴스 생성 요청을 따라가기

사용자가 인스턴스 생성 API를 호출하면 인증과 권한 확인이 필요하다. Nova는 요청된 Flavor(플레이버, CPU·메모리·디스크 등의 인스턴스 사양)와 제약 조건을 바탕으로 Placement의 자원 정보를 활용해 실행 호스트를 선택한다. 이미지 또는 부팅 볼륨과 Neutron 포트 등을 준비하고 Compute의 하이퍼바이저 드라이버가 실제 VM을 실행한다.

KVM/libvirt 구성에서는 VM에 할당할 자원을 도메인 XML로 표현할 수 있다. 다만 OpenStack 자체의 모든 작업이 XML 파일 하나로 처리된다는 뜻은 아니다. 실제로는 API, 메시지 큐, 데이터베이스, 스케줄러, 에이전트 및 백엔드가 협력한다. 이미지에서 직접 부팅하거나 Cinder 볼륨에서 부팅하는 등의 여러 경로도 존재한다.

전날 실습에서는 compute1과 compute2, storage를 두었지만 별도의 OpenStack Controller를 구성하지 않았다. virsh와 virt-manager가 하던 수동 관리 작업을 OpenStack이 제공하는 API 기반 자원 관리와 연결해 이해했다.

## 3. 공유 스토리지와 VM 관리 상태는 다르다

어제의 /remote는 storage:/shared를 연결한 NFS(Network File System, 네트워크 파일 시스템) 마운트다. 양쪽 compute가 동일한 이미지 파일을 읽을 수 있지만 그 파일이 곧 실행 중인 VM 목록인 것은 아니다.

| 확인 대상 | 확인 예시 | 의미 |
| --- | --- | --- |
| 공유 파일 | findmnt, ls /remote | 이미지·디스크 접근 가능 여부 |
| 도메인 정의 | virsh list --all, dumpxml | 해당 libvirt 연결의 VM 정의 |
| 실행 상태 | virsh list, domstate | 현재 실행 중인지 여부 |
| 원격 관리 | virsh -c qemu+ssh://... | 다른 호스트의 libvirt 관리 상태 |

```bash
findmnt --mountpoint /remote
virsh -c qemu:///system list --all
virsh -c qemu+ssh://vmadmin@compute2/system list --all
```

vmadmin은 예시 관리 계정이다. 원격 libvirt 접근 권한과 SSH 호스트 키는 사전에 검증해야 한다. 공유 디스크가 보인다고 두 호스트에서 같은 디스크를 독립적으로 부팅하면 안 된다. 실행 소유권과 저장소 잠금이 필요하다.

## 4. NFV와 가상 네트워크 기능

NFV(Network Functions Virtualization, 엔에프브이)는 네트워크 장비의 기능을 전용 하드웨어에만 의존하지 않고 소프트웨어 기반으로 실행하는 개념이다. VNF(Virtualized Network Function, 브이엔에프)는 가상화된 개별 네트워크 기능을 말한다.

| 기능 | 역할 |
| --- | --- |
| vSwitch | 가상 NIC 사이의 L2 프레임 전달 |
| vRouter | 서로 다른 IP 네트워크 사이의 L3 전달 |
| vFirewall | 정책에 따른 트래픽 허용·차단 |
| DHCP | IP 주소와 네트워크 설정 자동 할당 |
| NAT | 주소 및 필요 시 포트 변환 |

SDN(Software-Defined Networking, 에스디엔)은 네트워크 제어를 소프트웨어와 프로그램 가능한 인터페이스로 구현하는 접근이다. NFV와 SDN은 함께 활용될 수 있지만 같은 개념은 아니다. Neutron은 네트워크 자원과 정책을 API로 관리하고 실제 전달은 OVS, OVN 등 구성된 백엔드에서 수행된다.

## 5. Underlay와 Overlay

![두 호스트 사이의 Underlay와 논리 Overlay](../../images/kt-cloud-bootcamp-20260528/overlay-vxlan.svg)

Underlay(언더레이)는 터널 종단 사이에서 실제 패킷을 전달하는 기반 네트워크다. Overlay(오버레이)는 그 위에 구축한 논리 네트워크다. 물리적으로 다른 스위치나 호스트에 연결된 VM도 터널을 이용해 동일한 논리 L2 네트워크에 참여할 수 있다.

IP 대역이 같다는 것만으로 같은 L2 네트워크가 되는 것은 아니다. 예를 들어 서로 다른 compute의 libvirt default 네트워크가 같은 192.168.122.0/24를 사용해도 각 호스트의 virbr0는 독립된 네트워크다.

L2는 Ethernet과 MAC 주소 기반 프레임 전달 계층이고, L3는 IP 주소와 라우팅 기반 패킷 전달 계층이다. Overlay는 이 둘의 관계를 활용한다. 내부 Ethernet 프레임을 외부 IP 패킷으로 감싸서 L3 기반망을 통과시킨 뒤 원래 프레임을 복원할 수 있다.

### VXLAN이 프레임을 전달하는 방식

VXLAN(Virtual eXtensible Local Area Network, 브이엑스랜)은 Ethernet 프레임을 UDP/IP에 캡슐화하는 Overlay 기술이다. RFC 7348에서 정의한 VXLAN 헤더에는 24비트 VNI가 있다.

| 용어 | 의미 |
| --- | --- |
| VTEP (VXLAN Tunnel Endpoint, 브이텝) | 터널 입구·출구에서 캡슐화·역캡슐화 |
| VNI (VXLAN Network Identifier, 브이엔아이) | 논리 VXLAN 세그먼트 식별자 |
| UDP (User Datagram Protocol) | 외부 IP 패킷의 전송 계층, VXLAN 기본 목적지 포트 4789 |
| MTU (Maximum Transmission Unit, 엠티유) | 인터페이스가 전달하는 최대 네트워크 계층 패킷 크기 |

![VXLAN 패킷 캡슐화 헤더](../../images/kt-cloud-bootcamp-20260528/vxlan-packet.svg)

송신 VTEP는 내부 Ethernet 프레임에 VXLAN 헤더를 붙이고 외부 UDP/IP 및 Ethernet 헤더를 구성한다. Underlay는 외부 주소로 패킷을 전달한다. 수신 VTEP는 VNI에 맞는 논리 네트워크로 내부 프레임을 전달한다. VTEP 사이의 IP 도달성과 논리 네트워크의 전달 상태가 모두 필요하다.

24비트 식별 공간은 2의 24승, 약 1,678만 개의 값이다. 실제 사용 가능한 네트워크 수는 구현과 예약 값, 제어 평면 및 운영 규모에 따라 제한된다. VLAN의 12비트 VID와 비교하면 훨씬 넓은 식별 공간을 가지지만 용량이 무한하다는 뜻은 아니다.

IPv4 외부 터널과 추가 VLAN 태그가 없는 일반적인 VXLAN 구성에서는 게스트 MTU를 1450으로 설정하면 1500 MTU인 Underlay에서 50바이트의 캡슐화 오버헤드를 고려할 수 있다. 외부 IPv6, 추가 태그와 다른 캡슐화 계층이 있으면 필요한 여유가 달라진다.

| 구분 | GRE | VXLAN |
| --- | --- | --- |
| 원어 | Generic Routing Encapsulation | Virtual eXtensible LAN |
| 외부 전달 | 일반 GRE는 IP protocol 47 | UDP/IP, 기본 목적지 4789 |
| 식별 | 선택적인 GRE Key 등 | 24비트 VNI |
| 활용 | 여러 프로토콜 캡슐화, 구성에 따라 L2 터널 | 가상화된 L2 세그먼트 확장 |

GRE라고 해서 모든 구성이 L2 Ethernet 터널인 것은 아니다. GRETAP이나 OVS GRE 터널처럼 내부 Ethernet 프레임을 전달하도록 구성할 수 있다. 다음 날 실습은 GRE이고, 오늘은 VXLAN의 원리를 배웠다.

## 6. Multi-Tenancy와 네트워크 격리

![동일 사설 대역을 사용하는 서로 다른 프로젝트 네트워크](../../images/kt-cloud-bootcamp-20260528/tenant-isolation.svg)

Multi-Tenancy(멀티 테넌시)는 여러 고객 또는 프로젝트가 물리 인프라를 공유하면서 자원과 접근 권한을 논리적으로 분리하는 구조다.

예를 들어 프로젝트 A와 B가 모두 10.30.0.0/24를 사용하더라도 서로 다른 VNI에 매핑하면 독립된 L2 네트워크로 관리할 수 있다. VNI 101과 102는 이해를 위한 예시다.

| 항목 | 프로젝트 A | 프로젝트 B |
| --- | --- | --- |
| 논리 네트워크 | net-a | net-b |
| VNI | 101 | 102 |
| 내부 CIDR | 10.30.0.0/24 | 10.30.0.0/24 |
| VM 주소 예시 | 10.30.0.10 | 10.30.0.10 |

VNI는 네트워크 세그먼트 식별자이지 사용자 인증 정보가 아니다. 한 프로젝트에 여러 네트워크와 여러 VNI가 존재할 수 있다. 서로 다른 VNI라도 라우터 또는 정책을 통해 의도적으로 연결할 수 있다. 따라서 프로젝트 ID와 VNI가 항상 1대1인 것은 아니다.

네트워크 격리에는 올바른 VTEP 매핑, 포트 연결, 제어 평면 권한, Security Group(보안 그룹) 정책 및 필요 시 별도 암호화가 함께 필요하다. 기본 VXLAN은 터널 자체를 암호화하는 기술이 아니다.

OpenStack Neutron에서 Provider Network는 실제 외부 네트워크 세그먼트와의 매핑을 제공하는 네트워크이고, Self-service Network는 프로젝트가 자체적으로 관리하는 네트워크다. 예제 배포에서는 후자에 Overlay를 활용하는 경우가 많다. 모든 Provider Network가 공인 인터넷에 직접 연결되는 것도, 모든 Self-service Network가 VXLAN인 것도 아니다.

## 7. 실행 중인 VM의 NIC 추가와 제거

![libvirt NIC 핫플러그와 실행·영구 설정](../../images/kt-cloud-bootcamp-20260528/nic-hotplug.svg)

NIC(Network Interface Card, 엔아이씨)는 네트워크 인터페이스다. 가상 머신의 vNIC는 하이퍼바이저가 제공하는 가상 인터페이스다. Hotplug(핫플러그)는 장치를 실행 중인 시스템에 동적으로 추가하거나 제거하는 방식이다.

수업에서는 cirros1과 cirros2에 기존 default 네트워크 외에 private 네트워크 NIC를 추가했다. VM 내부에서 eth0와 eth1의 IP를 확인했고, 두 네트워크에서 VM 간 ping이 성공했다는 기록이 남아 있다.

다음 주소는 구조를 설명하기 위한 공개용 예시다.

| VM | default (virbr0) | private (virbr1) |
| --- | --- | --- |
| cirros1 | 192.168.122.10/24 | 10.30.99.10/24 |
| cirros2 | 192.168.122.20/24 | 10.30.99.20/24 |

두 VM이 동일한 해당 가상 네트워크에 연결된 상황을 설명한 것이며 서로 다른 호스트의 독립 NAT 네트워크가 자동으로 통합됐다는 뜻은 아니다.

```bash {class="copy-code"}
virsh net-list --all
virsh list --all
virsh domiflist cirros1
virsh domiflist cirros2
```

private 네트워크가 활성화되어 있고 대상 VM에 이미 해당 NIC가 없는 경우에 한해 다음과 같이 추가할 수 있다.

```bash
virsh attach-interface --domain cirros1 \
  --type network --source private --live --config
```

| 옵션 | 의미 |
| --- | --- |
| --domain | 작업할 VM |
| --type network | libvirt 네트워크 연결 |
| --source private | 연결할 네트워크 이름 |
| --live | 실행 중인 도메인에 반영 |
| --config | 영구 도메인 정의에도 반영 |

두 옵션을 함께 쓰려면 실행 중인 영구 도메인이 적합하며, 해당 장치의 동적 변경을 드라이버와 게스트가 지원해야 한다. NIC가 붙었다고 게스트 IP가 자동으로 준비됐다고 결론 내리지 않는다. DHCP(Dynamic Host Configuration Protocol, 디에이치시피) 또는 정적 설정, 라우팅을 게스트 내부에서도 확인한다.

```bash
virsh domiflist cirros1
virsh domiflist cirros1 --inactive
virsh domifaddr cirros1
virsh net-dhcp-leases private
```

게스트에서 ip addr, ip route와 적절한 대상에 ping을 실행한다. OpenStack에서 Neutron 포트를 인스턴스에 붙이는 작업과 유사한 효과를 수동으로 살펴본 것이며, Neutron의 포트 바인딩과 보안 정책 적용 전체를 직접 수행한 것은 아니다.

### NIC 제거 시 식별해야 할 대상

수업에서는 private NIC의 MAC 주소를 지정해 제거했다. MAC(Media Access Control, 맥) 주소는 인터페이스를 구분하는 L2 식별자다. 중복 MAC이 존재할 수 있으므로 해당 도메인의 목록과 네트워크 출처를 확인해 정확히 식별한다.

```bash
# 연결 출처와 MAC을 먼저 확인
virsh domiflist cirros1
virsh domiflist cirros1 --inactive
```

아래는 실제 제거 대상의 MAC을 확인한 뒤 사용해야 하는 형식 예시다. 잘못된 NIC를 제거하면 SSH와 서비스 연결이 끊길 수 있다.

```bash
virsh detach-interface --domain cirros1 \
  --type network --mac <확인한-MAC> --live --config
```

위 꺾쇠는 치환할 자리 표시자이며 그대로 실행하지 않는다. 원본에는 Interface detached successfully 메시지가 남아 있다. 제거 메시지와 실제 게스트 인터페이스·라우팅 변화는 별도로 검증할 필요가 있다.

## 8. Rocky 이미지에 일반 사용자와 SSH 키 추가

![원본 이미지 복사와 일반 사용자 SSH 인증 구성](../../images/kt-cloud-bootcamp-20260528/rocky-user-image.svg)

전날 Rocky 이미지에 httpd와 root 접속 설정을 넣었다. 오늘은 일반 사용자 rocky를 만들어 공개키로 접속하는 과제를 수행했다. 반복 배포에서 동일한 초기 설정을 적용하는 방식은 Golden Image(골든 이미지, 검증된 표준 이미지) 관리의 기초다. Packer(패커)는 여러 환경에 사용할 이미지를 자동으로 빌드하는 도구다.

이미지 자체를 오프라인에서 편집하는 virt-customize와 부팅 시 설정을 적용하는 cloud-init은 실행 시점이 다르다. 운영에서는 공통 패키지 및 보안 기준을 표준 이미지에 반영하고 사용자별 접근 정보는 배포 시점에 주입하는 방식도 사용한다. 모든 서버에 동일한 개인키 또는 공통 비밀번호를 넣지 않는다.

### 이미지와 키 파일 준비

원본에서는 compute2에서 키를 생성하고 공유 디스크 경로 /remote에 Rocky GenericCloud의 복사본 rocky2.qcow2를 준비했다. qemu-img info는 디스크 포맷과 가상 용량을 확인하고, resize는 가상 디스크 크기를 변경한다. 이미지 확장 이후 게스트 파티션·파일시스템 확장은 별도 확인 사항이다.

아래 명령은 별도 실습용 이미지의 경로와 SHA256, NFS 마운트, 디스크 미사용 여부를 확인한 뒤 실행하는 예시다.

```bash
findmnt --mountpoint /remote
cd /remote
qemu-img info Rocky-8-GenericCloud-Base.latest.x86_64.qcow2
test ! -e rocky2.qcow2 && \
  cp -n Rocky-8-GenericCloud-Base.latest.x86_64.qcow2 rocky2.qcow2
```

복사가 실제 성공했고 rocky2.qcow2가 새 복사본임을 확인한 다음 진행한다. 존재하는 파일은 덮어쓰지 않는다. 원본의 이미지 이름은 당시 실습 파일명이지 현재 버전 추천이 아니다.

관리자 전용 환경에서는 개인키와 공개키를 생성한다.

```bash
ssh-keygen -t ed25519 -f "$HOME/.ssh/rocky-lab"
```

키 파일이 이미 존재하는 경우 덮어쓰지 않으며 개인키에는 적절한 권한과 암호문구를 적용한다. 공개키 파일만 게스트에 삽입하고 개인키 값은 공개 문서나 공유 이미지에 남기지 않는다.

### 사용자 생성과 authorized_keys 등록

virt-customize는 libguestfs를 통해 오프라인 디스크의 내용을 변경한다. 실행 중인 VM의 디스크를 수정하면 데이터가 손상될 수 있으므로 VM 종료와 디스크 사용 상태를 먼저 확인한다.

수업에서 사용한 방법은 사용자 생성, 홈 아래 .ssh 디렉터리 생성, 공개키 업로드, 소유권과 권한 변경이다. 아래는 실제 이미지에 rocky 계정이 아직 없고 홈 경로가 /home/rocky임을 확인한 경우의 재현 예시다. 이미 계정이나 authorized_keys가 있으면 기존 키를 덮어쓰지 않고 계정 정책에 맞게 별도 처리한다.

```bash
virt-cat -a /remote/rocky2.qcow2 /etc/passwd
test -r "$HOME/.ssh/rocky-lab.pub"
```

```bash
virt-customize -a /remote/rocky2.qcow2 \
  --run-command 'useradd -m rocky' \
  --run-command 'mkdir -p /home/rocky/.ssh' \
  --upload "$HOME/.ssh/rocky-lab.pub:/home/rocky/.ssh/authorized_keys" \
  --run-command 'chown -R rocky:rocky /home/rocky/.ssh' \
  --run-command 'chmod 700 /home/rocky/.ssh' \
  --run-command 'chmod 600 /home/rocky/.ssh/authorized_keys' \
  --selinux-relabel
```

이 예시는 사용자 기본 그룹이 rocky로 생성되는 배포판 설정을 전제로 한다. 실제 그룹이 다르면 확인된 UID/GID를 사용한다. --selinux-relabel의 지원 여부 및 동작은 libguestfs 버전과 게스트 OS에 따라 확인한다.

| 대상 | 소유권/권한 | 이유 |
| --- | --- | --- |
| 관리자 개인키 | 사용자 전용, 일반적으로 600 | 인증 비밀 보호 |
| /home/rocky/.ssh | rocky 소유, 700 | 다른 사용자 접근 제한 |
| authorized_keys | rocky 소유, 600 | 등록 공개키 변조 방지 |
| 사용자 홈 | 적절한 소유자, 쓰기 권한 제한 | StrictModes 검사 |
| SELinux 문맥 | 게스트 정책에 부합 | sshd의 파일 접근 허용 |

OpenSSH의 StrictModes는 인증 전에 홈 및 관련 파일의 소유권·권한이 안전한지 검사하는 설정이다. 반드시 모든 설치 환경에서 정확히 700/600만 허용된다는 뜻은 아니지만, 위 권한은 일반적인 안전한 구성이다. SELinux(Security-Enhanced Linux, 에스이리눅스)는 보안 레이블과 정책으로 프로세스의 접근을 제한한다.

### 공개키 경로 오류

원본 실습에서 virt-customize 실행 중 다음 오류가 발생했다.

```text
open: rocky-key.pub: No such file or directory
```

키를 만든 디렉터리와 현재 작업 디렉터리가 달랐다. --upload의 첫 번째 경로는 호스트의 파일이고 두 번째 경로는 게스트 이미지 내부의 경로다. /remote에서 상대경로를 사용하면 /remote 아래 파일을 찾지만 당시 공개키는 관리자 홈에 있었다.

```bash
pwd
ls -l "$HOME/.ssh/rocky-lab.pub"
realpath "$HOME/.ssh/rocky-lab.pub"
```

절대경로를 사용해 문제를 해결했다. 다만 실패 전에 useradd와 mkdir이 실행된 상태였다. virt-customize의 여러 옵션이 하나의 원자적 트랜잭션처럼 자동 롤백된다고 생각하면 안 된다. 수업에서는 원본 이미지에서 깨끗한 복사본을 다시 만들어 재시도했다.

> [!WARNING]
> 운영에서는 실패본과 관련 로그를 보존하고 이미지가 어떤 VM에 연결되어 있는지 확인한 후 다른 이름의 새 복사본으로 재시도한다. 기존 파일을 일괄 삭제하거나 성공하지 않은 이미지를 그대로 재사용하지 않는다.

### VM 생성과 접속 검증

수업에서 rocky2의 사양은 vCPU 1개, RAM 1024 MiB, default 네트워크였다.

```bash
virt-install --connect qemu:///system \
  --name rocky2 --vcpus 1 --memory 1024 \
  --disk path=/remote/rocky2.qcow2,format=qcow2 \
  --import --network network=default \
  --graphics none --noautoconsole
```

실제 virt-install 버전에 맞는 OS 정보 옵션, VM 이름 충돌 여부와 디스크 상태를 확인한다.

```bash
virsh list --all
virsh domiflist rocky2
virsh domifaddr rocky2 --source lease
virsh net-dhcp-leases default
```

IP 조회 후 SSH 호스트 키 지문을 신뢰할 수 있는 방법으로 확인한다. 아래는 공개용 예시 주소를 사용한 명령이다.

```bash
ssh -i "$HOME/.ssh/rocky-lab" rocky@192.168.122.60
```

접속 후 게스트에서 다음을 확인한다.

```bash
whoami
hostname
ip -br addr
```

원본의 실제 결과에는 whoami가 rocky로, hostname이 localhost.localdomain으로 출력된 기록이 있다. DHCP로 IPv4 주소를 받았으며 공개키를 사용하는 일반 사용자 접속이 성공했다. 이 결과가 모든 SSH 보안 정책의 적정성이나 cloud-init 재부팅 후 유지까지 입증하는 것은 아니다.

## 9. libvirt default NAT 방식의 한계

![독립 NAT 네트워크와 공통 L2 Bridge 비교](../../images/kt-cloud-bootcamp-20260528/nat-vs-bridge.svg)

어제까지 사용했던 network:default는 libvirt가 관리하는 NAT 가상 네트워크다. 각 compute에 virbr0가 생성되고 게스트는 해당 호스트의 가상 네트워크에 연결된다.

| 비교 | network:default | bridge:br0 |
| --- | --- | --- |
| 연결 대상 | libvirt 관리 NAT 네트워크 | 호스트에 이미 존재하는 Linux Bridge |
| IP 할당 | 일반적으로 libvirt DHCP | 외부 DHCP 또는 정적 설정 |
| 외부 통신 | 호스트 NAT·라우팅 경유 | 연결된 L2 세그먼트의 경로 사용 |
| 호스트 간 동일 대역 | 별도 연결 없으면 서로 독립 | 실제 같은 VLAN/L2라면 연결 가능 |
| 외부에서 VM 접근 | 별도 전달·라우팅 필요할 수 있음 | L2와 보안 정책이 허용하는 범위에서 직접 접근 |

NAT 방식이라고 VM이 절대로 외부에서 접근할 수 없는 것은 아니다. 호스트 포트 포워딩 또는 라우팅 정책을 통해 접근 경로를 만들 수 있다. Bridge 방식도 공인 인터넷 노출이나 무조건적인 접근 허용을 의미하지 않는다.

이번 실습의 바깥쪽 VMnet8은 VMware NAT 네트워크다. 내부 VM을 br0에 붙였더라도 물리 노트북의 실제 외부 인터넷과 직접 같은 L2에 연결된 것은 아니다. compute 내부의 libvirt NAT 단계를 제거하고 공통 VMware VMnet8 세그먼트에 연결한 것이다.

## 10. Linux Bridge 구성과 IP 이동

![ens160을 포트로 연결하고 br0에 호스트 IP 할당](../../images/kt-cloud-bootcamp-20260528/bridge-interfaces.svg)

Linux Bridge는 커널에서 Ethernet 프레임을 전달하는 L2 가상 스위치다. VM의 TAP 인터페이스와 호스트 NIC를 브리지에 연결하면 해당 인터페이스 사이에서 프레임을 전달한다. TAP은 Ethernet 프레임을 사용자 공간의 VM 프로세스와 커널 네트워크 사이에서 주고받을 수 있게 하는 가상 장치다.

이번 실습에서는 ens160을 br0의 포트로 연결하고 기존 호스트의 IP, 기본 게이트웨이와 DNS 설정을 br0로 옮겼다. ens160은 compute 관점에서 외부 연결 NIC이지만 바깥 VMware에서 제공한 가상 NIC다.

| 인터페이스 | 변경 전 | 변경 후 |
| --- | --- | --- |
| ens160 | 호스트 IPv4 및 기본 경로 | br0에 연결된 L2 포트 |
| br0 | 없음 | 호스트 IPv4, 기본 경로, 브리지 |
| ens192 | 별도 관리망 | 변경 대상 아님 |

브리지 인터페이스에 호스트가 사용할 L3 주소를 두고 멤버 포트에는 중복 L3 구성을 두지 않는 것이 이 실습의 설계다. 브리지 자체는 호스트 IP 없이도 L2 프레임을 전달할 수 있다.

### 기존 ifcfg 설정 구조

당시 Rocky/RHEL 8 계열의 network-scripts 설정 파일을 사용했다. 아래는 예시 주소로 바꾼 compute1의 설정이다.

```ini
# ifcfg-br0
TYPE=Bridge
BOOTPROTO=none
NAME=br0
DEVICE=br0
ONBOOT=yes
IPADDR=10.20.8.201
PREFIX=24
GATEWAY=10.20.8.2
DNS1=1.1.1.1
```

```ini
# ifcfg-ens160
TYPE=Ethernet
BOOTPROTO=none
NAME=ens160
DEVICE=ens160
ONBOOT=yes
BRIDGE=br0
```

compute2는 br0의 주소만 10.20.8.202로 바꾸는 예시다. 실제 NIC 이름, 기존 IPv6 정책, DNS, 기본 경로, 프로필 ID, VLAN 및 MTU는 환경에 맞춰 검토해야 한다. 최신 NetworkManager에서는 keyfile 기반 프로필을 사용할 수 있으므로 기존 ifcfg 방식이 모든 버전에서 적용된다고 가정하지 않는다.

### 변경 전 안전 점검

브리지 작업은 호스트의 연결 경로를 변경한다. 원격 SSH 세션에서 기존 연결을 내리면 관리 접속을 잃을 수 있다. 콘솔 또는 별도의 관리망을 확보하고 활성 프로필, IP, 경로 및 원본 설정을 보존한다.

```bash
nmcli connection show --active
nmcli device status
ip -br addr
ip route
bridge link
```

원본 실습에서는 설정 변경 후 NetworkManager 설정을 다시 읽고 br0와 ens160 연결을 활성화했다. 프로필을 재시작하는 실제 명령은 관리 연결과 영향을 검토하고 실행해야 한다. NetworkManager 프로필 이름과 NIC 장치 이름은 서로 다를 수 있다.

```bash
nmcli connection reload
nmcli connection show
```

위 reload는 설정 파일을 다시 읽는 작업이며 활성 인터페이스의 변경 완료를 뜻하지 않는다. 운영 환경에서 기존 프로필을 동시에 남기거나 동일 IP를 두 장치에 할당하지 않는다. 필요 시 콘솔에서 기존 프로필을 비활성화하고 새 브리지와 포트 프로필을 정해진 순서로 활성화한다. 실패 시 저장한 기존 프로필을 복구한다.

## 11. Bridge 오류와 정상화 확인

처음에는 ens160과 br0에 동일한 IP가 남았고 bridge link 출력이 비어 있었다. 원본에는 ens160 쪽 IP 관련 설정을 제거하고 BRIDGE 값을 수정한 뒤 재적용하는 과정이 기록됐다. compute2에서도 설정 오타를 수정한 후 포트 출력이 정상적으로 나타났다.

| 증상 | 확인할 부분 |
| --- | --- |
| ens160과 br0에 동일 IPv4 | 기존 연결 프로필 중복 및 L3 설정 |
| bridge link에 ens160 없음 | BRIDGE 값, 포트 프로필 활성화 |
| br0는 UP인데 외부 통신 실패 | 하위 NIC 상태, STP, VLAN, 기본 경로 |
| 동일 L2인데 게스트만 접속 실패 | TAP 연결, MAC 필터링, 게스트 IP |
| SSH 연결 끊김 | 콘솔·별도 관리망을 통해 복구 |

STP(Spanning Tree Protocol, 에스티피)는 L2 루프를 방지하기 위한 프로토콜이다. 포트가 준비 상태인지, 실제 프레임을 전달하는 forwarding 상태인지 구분해야 한다.

```bash
ip -br addr
ip link show master br0
bridge link
bridge fdb show br br0
ip route
nmcli connection show --active
```

FDB(Forwarding Database, 에프디비)는 브리지가 어느 MAC 주소를 어느 포트에서 학습했는지 관리하는 전달 정보다.

원본에 기록된 정상 구조를 공개용 주소로 표현하면 다음과 같다.

```text
compute1: br0 10.20.8.201/24
          ens160 master br0, 호스트 IPv4 없음
compute2: br0 10.20.8.202/24
          ens160 master br0, 호스트 IPv4 없음
```

당시 brctl 명령이 설치되어 있지 않아 command not found 오류도 발생했다. brctl은 과거 bridge-utils 도구다. 커널 Bridge 자체가 사용할 수 없다는 뜻은 아니므로 ip와 bridge 명령으로 실제 상태를 확인했다.

## 12. VM을 공통 L2 네트워크에 연결하기

기존에는 virt-install에서 --network network:default를 사용했다. 이번에는 --network bridge:br0를 사용해 VM의 vNIC를 호스트의 기존 br0에 연결했다.

아래는 해당 VM의 이름과 이미지가 다른 실행 중 VM과 충돌하지 않으며 NFS의 실제 경로 및 br0 상태가 확인됐다는 전제에서 실행하는 예시다.

```bash
virt-install --connect qemu:///system \
  --name cirros1 --vcpus 1 --memory 512 \
  --disk path=/remote/cirros1.img,format=qcow2 \
  --import --network bridge=br0 \
  --graphics none --noautoconsole
```

같은 방식으로 cirros2를 생성하되, VM마다 독립적으로 준비된 디스크 복사본을 사용한다. 원본에는 --vcpus1이라는 오타 때문에 unrecognized arguments 오류가 발생했고 옵션을 수정하여 생성한 기록이 있다.

게스트는 공통 VMware VMnet8 대역의 IP를 받았다. 노트북에서 VM으로 ping을 실행했으며 응답 성공 및 손실률 0%가 기록되었다. 측정 패킷 수와 전체 원본 캡처는 이번 정리에서 다시 대조하지 않았다.

```bash
virsh list --all
virsh domiflist cirros1
virsh domiflist cirros2
bridge link
```

VM 콘솔에서 ip addr 및 ip route를 확인하고 노트북에서 해당 게스트 주소로 ping을 보낸다. 아래 주소는 실제 실습 IP가 아닌 예시다.

```text
cirros1: 10.20.8.31/24
cirros2: 10.20.8.32/24
```

### domifaddr에 IP가 나오지 않는 이유

libvirt default 네트워크에서는 libvirt DHCP lease를 이용해 IP를 찾을 수 있다. 반면 bridge:br0의 IP가 VMware DHCP 같은 외부 DHCP에서 할당되면 libvirt의 lease 정보에 주소가 없을 수 있다.

```bash
virsh domifaddr cirros1 --source lease
virsh domifaddr cirros1 --source agent
virsh domifaddr cirros1 --source arp
```

agent 소스는 게스트 에이전트가 설치·동작해야 하고, arp 소스는 호스트의 관측 가능한 ARP 정보에 의존한다. 어떤 방법도 항상 모든 주소를 반환하는 것은 아니다. 콘솔에서 게스트의 실제 IP를 확인하고 외부 DHCP의 임대 정보와 비교하는 것이 더 직접적일 수 있다.

## 13. 같은 L2에서 Live Migration과 ping 유지

![cirros2 이동 전후 공통 L2 연결](../../images/kt-cloud-bootcamp-20260528/bridge-migration.svg)

원본 실습에서는 두 CirrOS VM을 compute1의 br0에 연결한 다음 cirros2를 compute2로 Live Migration했다. 이동 전후 cirros2의 실행 위치가 달라졌지만 같은 VMware VMnet8 세그먼트에 연결된 구조였다. 마이그레이션 중 ping이 끊기지 않았다는 기록도 남아 있다.

| 시점 | compute1 | compute2 |
| --- | --- | --- |
| 이동 전 | cirros1, cirros2 | 해당 VM 없음 |
| 이동 후 | cirros1 | cirros2 |
| 네트워크 | br0 → VMnet8 | br0 → VMnet8 |
| 디스크 | 기존 NFS 공유 저장소 | 기존 NFS 공유 저장소 |

동일한 L2 세그먼트가 유지되면 VM의 기존 MAC과 IP를 계속 사용할 수 있는 조건을 마련할 수 있다. 이동 후 스위치의 MAC 학습 정보가 새 포트로 갱신되어야 하며, 게스트 또는 하이퍼바이저가 이 갱신을 유도할 수 있다. 실제 갱신 방식과 마이그레이션 전환 시간은 환경에 따라 다르다.

목적지 네트워크가 같은 이름이라도 VLAN이 다르거나 가상 스위치의 MAC 정책이 허용하지 않으면 통신이 끊길 수 있다. VMware 중첩 환경에서는 게스트 MAC 전달을 허용하는 상위 가상 스위치 설정도 고려해야 한다.

```bash
virsh -c qemu:///system list --all
virsh -c qemu+ssh://vmadmin@compute2/system list --all
virsh -c qemu+ssh://vmadmin@compute2/system domiflist cirros2
```

운영 검증이라면 이동 시작 전부터 연속 ICMP와 실제 애플리케이션 요청, 지연 시간, TCP 연결 유지 등을 함께 관측한다. Linux 클라이언트의 ping -D는 응답 타임스탬프를 표시하는 옵션이지만 Windows ping과 옵션이 다르다.

```bash
# Linux 클라이언트: 예시 주소, Ctrl+C로 종료 후 통계 보존
ping -D -i 1 10.20.8.32
```

> [!NOTE]
> 이번 실습의 ping 유지 기록은 어제의 VM 위치·상태 확인보다 네트워크 검증 범위가 한 단계 늘어난 것이다. 그러나 ping 간격보다 짧은 중단은 관측되지 않을 수 있고, 정확한 downtime과 애플리케이션 무중단, TCP 세션 유지까지 입증한 자료는 없다. 노트북 ping 손실률 0%와 이동 중 ping 유지라는 두 기록을 서로 다른 관찰로 구분한다.

## 14. Linux Bridge에서 Open vSwitch로

OVS(Open vSwitch, 오픈 브이스위치)는 가상화 네트워크를 위한 소프트웨어 스위치다. Linux Bridge와 마찬가지로 프레임을 전달할 수 있고 프로그램 가능한 플로우, 터널 인터페이스, 외부 제어 시스템과의 연동을 제공한다.

| 구분 | Linux Bridge | OVS |
| --- | --- | --- |
| 기본 역할 | 커널 L2 Bridge | 소프트웨어 가상 스위치 |
| 관리 | ip, bridge, NetworkManager 등 | ovs-vsctl, ovs-ofctl, ovs-appctl 등 |
| VLAN | 커널 VLAN filtering 등 | 포트 VLAN 설정 및 플로우 |
| Overlay | 커널 VXLAN/GRETAP 장치와 조합 가능 | 터널 포트를 직접 관리할 수 있음 |
| 제어 | 커널 브리지와 외부 도구 | OVSDB와 OpenFlow 등 |
| 선택 기준 | 단순한 L2 구성과 운영 편의 | 복잡한 정책 및 가상화 제어 연동 |

Linux Bridge가 VXLAN을 구현할 수 없다는 설명은 부정확하다. 커널의 VXLAN 인터페이스와 Bridge를 조합하는 OpenStack Neutron 배포 사례가 존재한다. OVS가 모든 상황에서 더 빠르거나 무조건 적합하다는 뜻도 아니다.

![OVS 구성 데이터베이스와 패킷 처리 계층](../../images/kt-cloud-bootcamp-20260528/ovs-components.svg)

OVSDB(Open vSwitch Database)는 OVS 구성 상태를 저장·조회하는 데이터베이스 체계다. ovsdb-server가 이를 제공하고 ovs-vswitchd가 설정을 반영해 스위치 동작을 관리한다. 패킷 전달은 커널 또는 구성된 사용자 공간 Datapath에서 처리할 수 있다. ovs-vsctl은 주로 설정 조회·변경에 사용하고, ovs-ofctl은 OpenFlow 기반 플로우 확인·관리에 사용한다.

OpenFlow(오픈플로우)는 스위치의 패킷 처리 규칙을 제어하는 프로토콜이다. OVS를 설치했다고 Neutron 보안 그룹이나 프로젝트 네트워크가 자동으로 생성되는 것은 아니다.

## 15. OVS 설치 중 저장소 오류

![DNF 저장소 오류의 확인과 복구 절차](../../images/kt-cloud-bootcamp-20260528/repository-diagnostics.svg)

마지막 실습에서는 두 compute에 Open vSwitch를 설치했다. RDO는 RHEL 계열 환경에서 OpenStack 배포를 위한 패키지 생태계다. 당시 OpenStack Yoga 릴리스 관련 보관 저장소의 release RPM을 이용해 OVS 패키지를 받을 수 있는 저장소 설정을 추가했다.

RPM(RPM Package Manager)은 패키지 파일 형식과 패키지 관리 도구를 가리키고, DNF(Dandified YUM)는 저장소의 메타데이터를 바탕으로 패키지 및 의존성을 관리하는 도구다.

release RPM 설치와 OVS 본체 설치는 별도 단계다. 저장소가 추가되었다고 해당 소프트웨어가 모두 설치되지는 않는다. 원본에는 advanced-virtualization, nfv-openvswitch 등의 repo 설정이 추가됐다는 내용이 있다.

### 실제 오류 기록

```text
Could not resolve host: mirrorlist.centos.org
Failed to download metadata for repo 'advanced-virtualization'
```

이 오류는 OVS 실행 오류가 아니라 DNF가 저장소 메타데이터를 내려받지 못한 문제다. 수업 당시 추가 저장소 설정의 오래된 CentOS mirrorlist 주소를 수정했다.

CentOS Project의 공식 기록에 따르면 CentOS Linux 8은 2021년 12월 31일에 지원이 종료됐다. 기존 패키지는 vault.centos.org로 보관되며 새로운 보안 업데이트가 제공되는 일반적인 운영 저장소가 아니다. CentOS Stream 8과 CentOS Linux 8의 종료 시점은 다르므로 실제 repo가 참조하는 배포판과 버전 경로를 확인한다.

당시에는 Rocky 기본 repo를 잠시 별도 위치로 옮긴 뒤 CentOS 관련 설정의 mirrorlist를 비활성화하고 vault 주소를 사용했다. 이후 기본 repo를 복원하고 패키지 설치를 진행했다는 기록이 있다.

이 과거 실습용 일괄 수정은 운영 시스템에 그대로 권장하지 않는다. 공유 /remote에 repo 파일을 옮기면 노드별 파일이 충돌하거나 다른 설정이 섞일 수 있고, 모든 파일에 일괄 sed를 실행하면 정상 저장소도 변경할 수 있다. 오래된 CentOS와 Rocky 패키지 혼용은 ABI, 의존성 및 보안 업데이트 문제를 유발할 수 있다.

### 운영에서의 분석 순서

```bash
cat /etc/os-release
dnf repolist --all
getent hosts mirrorlist.centos.org
getent hosts vault.centos.org
```

```bash
grep -nE '^[[:space:]]*(baseurl|mirrorlist|metalink|enabled|gpgcheck|repo_gpgcheck|gpgkey)[[:space:]]*=' \
  /etc/yum.repos.d/*.repo
```

위 grep은 설정을 읽는 명령이다. 비공개 저장소의 주소나 인증 정보가 있을 수 있으므로 출력 전체를 공개하지 않는다.

| 확인 결과 | 다음 판단 |
| --- | --- |
| 모든 외부 도메인 해석 실패 | 기본 경로, DNS, 프록시, 방화벽 확인 |
| 특정 mirrorlist만 실패 | 배포판 지원 종료, 도메인 변경, repo 문서 확인 |
| 저장소 주소는 접근 가능하지만 metadata 실패 | 실제 릴리스 경로·아키텍처·TLS·repo 설정 확인 |
| 패키지 서명 검증 실패 | 공식 키와 배포 경로 확인, 설치 중단 |
| 의존성 충돌 | 지원되는 패키지 조합과 저장소 우선순위 점검 |

> [!WARNING]
> 문제 repo의 정확한 ID와 파일을 찾고 변경 전에 해당 설정을 로컬에 백업한다. 현재 지원되는 배포판용 공식 패키지 경로가 있으면 그것을 우선 선택한다. 과거 버전 재현이 목적이라면 지원 종료 시스템을 격리하고 정확한 아카이브 경로, 체크섬과 서명, 패키지 출처를 검증한다. GPG 검증을 끄거나 TLS 오류를 무시해서 해결하지 않는다.

정확한 repo ID와 지원되는 경로가 검증되면 해당 저장소에 한해 metadata 확인을 수행할 수 있다.

```bash
# 원본에 나온 repo ID를 예시로 사용
dnf --disablerepo='*' --enablerepo=advanced-virtualization makecache
```

이 명령은 repo 설정이 정상화된 경우에 수행하며 해당 저장소의 캐시를 작성한다. 저장소 metadata 갱신과 dnf update는 다르다. dnf update는 설치된 패키지를 실제로 업데이트할 수 있으므로 운영에서는 영향 분석과 변경 계획 없이 전체 업데이트하지 않는다.

## 16. OVS 설치와 서비스 검증

원본의 설치 패키지는 openvswitch와 libibverbs였다. libibverbs는 RDMA(Remote Direct Memory Access, 원격 직접 메모리 접근) 관련 사용자 공간 라이브러리이며 모든 OVS 설치에서 별도로 필요한 것은 아니다. 패키지와 서비스 이름은 배포판에 따라 다를 수 있다.

수업에서는 openvswitch 서비스를 enable --now로 활성화한 뒤 ovs-vsctl show를 확인했다. 두 compute 모두 3.1.5 버전이 표시되었다는 기록이 있다. 이 값은 당시 수업 버전이지 현재 최신이나 권장 버전이라는 뜻은 아니다.

```bash
rpm -q openvswitch libibverbs
systemctl status openvswitch
systemctl is-enabled openvswitch
ovs-vsctl --version
ovs-vsctl show
ovs-vsctl list-br
```

일부 패키지의 openvswitch 유닛은 다른 데몬을 관리하는 상위 유닛이어서 active (exited)로 표시될 수 있다. 유닛 상태만 보고 OVS의 실제 동작을 판단하지 않는다.

```bash
systemctl list-units 'ovs*' 'openvswitch*'
ps -eo pid,comm | grep -E 'ovsdb-server|ovs-vswitchd'
ovs-appctl -t ovs-vswitchd version
```

ovs-appctl 조회는 대상 데몬이 실행 중이며 제어 소켓에 접근할 권한이 필요하다. 위 추가 검사 명령은 운영 검증을 보완하기 위한 예시이고 모든 결과가 당시 원본에 남아 있는 것은 아니다.

| 검사 단계 | 이날의 확인 범위 |
| --- | --- |
| repo 장애 해결 | mirrorlist 오류 수정 후 설치 완료 기록 |
| 패키지 설치 | 두 compute OVS 설치 기록 |
| 서비스 | 활성화 명령 및 OVSDB 조회 기록 |
| 버전 | ovs_version 3.1.5 출력 기록 |
| OVS Bridge와 포트 | 아직 생성 전 |
| GRE/VXLAN 전달 | 이날 미구성 |
| OpenStack 연동 | 이날 미구성 |

OVSDB에 접속해 버전이 보인다는 것과 데이터 플레인의 실제 VM 패킷 전달을 검증했다는 것은 다른 단계다. Bridge 생성과 NIC 전환, 터널 구성은 다음 날의 실습으로 남겼다.

## 17. 오늘 확인한 결과와 운영에서의 추가 검증

| 항목 | 원본 학습기록의 범위 |
| --- | --- |
| OpenStack 구조와 Overlay/VXLAN | 개념 학습 |
| private NIC 추가·제거 | 양쪽 네트워크 ping 및 제거 성공 메시지 기록 |
| Rocky 계정·SSH 공개키 | whoami가 rocky인 접속 결과 기록 |
| Linux Bridge | 양쪽 ens160 master br0 및 br0 IPv4 기록 |
| VM의 공통 L2 통신 | 노트북 ping 응답 및 0% 손실 기록 |
| cirros2 마이그레이션 | compute 간 이동 및 ping 유지 기록 |
| OVS | 두 compute 설치 및 3.1.5 조회 기록 |
| 서비스 무중단 시간·재부팅 복구 | 정량 검증 미확인 |
| VXLAN 터널·OVS 브리지 | 이날 구현 완료 아님 |

네트워크 문제는 같은 IP를 사용하는지뿐 아니라 실제로 어떤 가상 스위치, VLAN, 브리지와 터널에 연결되어 있는지 확인해야 한다. VM 관리 상태, 저장소 파일, 연결된 NIC, 게스트 IP, 실제 서비스 접근 가능 여부도 서로 다른 관찰 항목이다.

이번 정리에서는 당일 메인 노트와 Daily/Weekly Review를 바탕으로 결과를 구분했다. VM과 OpenStack을 다시 실행하거나 첨부 이미지 전체를 재검증하지 않았다.

## 18. 다음 학습으로 연결

5월 27일에는 VM의 실행 위치와 디스크의 저장 위치를 분리했다. 5월 28일에는 Linux Bridge를 통해 공통 L2 네트워크를 제공하면서 VM의 이동과 통신이 어떻게 연결되는지 확인했다.

다음 날에는 기존 br0를 OVS Bridge로 전환하고, compute 사이에 GRE 터널을 만들어 Overlay 네트워크를 구성한다. 반복적인 VM 생성 과정을 Shell Script로 자동화하고 패키지 관리·백업·예약 작업도 다룬다.

## 참고 자료

- [OpenStack Nova - Launch instances](https://docs.openstack.org/nova/zed/user/launch-instances.html)
- [OpenStack Neutron - OVS self-service networks](https://docs.openstack.org/neutron/2026.1/admin/deploy-ovs-selfservice.html)
- [OpenStack Neutron - Linux bridge self-service networks](https://docs.openstack.org/neutron/zed/admin/deploy-lb-selfservice.html)
- [RFC 7348 - VXLAN](https://www.rfc-editor.org/rfc/rfc7348.html)
- [OpenStack Neutron - MTU considerations](https://docs.openstack.org/neutron/2026.1/admin/config-mtu.html)
- [libvirt - virsh command reference](https://www.libvirt.org/manpages/virsh.html)
- [libguestfs - virt-customize](https://libguestfs.org/virt-customize.1.html)
- [OpenSSH - sshd_config manual](https://www.man7.org/linux/man-pages/man5/sshd_config.5.html)
- [RHEL 8 - Configuring and managing networking](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/8/html-single/configuring_and_managing_networking/configuring_and_managing_networking)
- [Open vSwitch - What is Open vSwitch?](https://docs.openvswitch.org/en/stable/intro/what-is-ovs/)
- [CentOS Project - CentOS Linux EOL](https://www.centos.org/centos-linux-eol/)
