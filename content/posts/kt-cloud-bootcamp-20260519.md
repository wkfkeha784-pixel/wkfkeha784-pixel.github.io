---
title: "05.19 - VLAN, HSRP 및 AWS Load Balancer 실습"
date: 2026-12-03
draft: false
record_period: "학습일 2026.05.19"
description: "GNS3 VLAN·Trunk 및 Router-on-a-stick, Wireshark 802.1Q 캡처, HSRP 장애 전환과 AWS Classic Load Balancer 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 2주차"]
record_type: "daily"
study_date: "2026-05-19"
tags: ["KT Cloud Bootcamp", "Network", "VLAN", "GNS3", "Wireshark", "HSRP", "AWS", "High Availability"]
---

전날 ACL로 트래픽을 제어하고 AWS EC2 웹서버를 외부에 공개했다. 이번에는 VLAN으로 네트워크를 논리적으로 나누고 서로 다른 VLAN을 라우터로 연결했다. 오후에는 HSRP의 게이트웨이 장애 전환과 AWS Load Balancer의 웹서버 분산을 실습했다.

[부트캠프 2주차 학습기록](../kt-cloud-bootcamp-week-02/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. VLAN과 Broadcast Domain

**VLAN (Virtual Local Area Network)**은 이더넷의 L2 브로드캐스트 도메인을 논리적으로 분리하는 기술이다. 여러 스위치에 걸쳐 동일 VLAN을 구성할 수 있으므로 반드시 한 물리 스위치 내부에만 존재하는 것은 아니다.

![VLAN 10과 VLAN 20의 브로드캐스트 도메인 분리](../../images/kt-cloud-bootcamp-20260519/vlan-domains.svg)

| 구분 | 물리적 분리 | VLAN을 이용한 논리적 분리 |
| --- | --- | --- |
| 구성 | 별도 스위치와 링크 | 공유 스위치 인프라, VLAN별 포트 설정 |
| Broadcast | 각각 별도 영역 | VLAN 내부로 제한 |
| 확장 | 장비·배선 추가 가능 | 포트와 Trunk 정책으로 확장 |
| 보안 | 물리적 경계 | 논리적 경계, L3 정책 별도 필요 |

실습에 사용한 스위치 모듈은 초기 포트가 기본 VLAN 1에 속했다. VLAN 10은 SERVER, VLAN 20은 PC로 구분했다. VLAN만 나누면 L2에서 직접 통신할 수 없지만 L3 라우팅을 허용하면 통신할 수 있으므로 접근 제어 정책까지 자동으로 해결되는 것은 아니다.

## 2. ARP와 스위치의 MAC 학습

호스트는 목적지 IP가 자신의 서브넷 안에 있는지 판단한다. 같은 서브넷이면 목적지 IP의 MAC 주소를 알아내고, 다른 서브넷이면 일반적으로 다음 홉인 게이트웨이의 MAC 주소를 알아낸다.

| 항목 | ARP | MAC Address Table |
| --- | --- | --- |
| 저장하는 정보 | IPv4 주소 ↔ MAC 주소 | VLAN·MAC 주소 ↔ 스위치 포트 |
| 주체 | 호스트, 라우터 등 L3 장비 | L2 스위치 |
| 학습 방법 | ARP Request/Reply 등의 정보 | 수신 프레임의 Source MAC |
| 확인 명령 예 | ip neigh, arp -a | show mac address-table (장비별 상이) |

ARP Request는 일반적으로 목적지 MAC FF:FF:FF:FF:FF:FF인 브로드캐스트 프레임을 사용한다. ARP Reply는 보통 유니캐스트로 돌아온다. 스위치는 Source MAC을 학습하고 Destination MAC을 기준으로 포워딩한다.

목적지 MAC을 아직 학습하지 않았다면 같은 VLAN 내 허용된 포트로 Unknown Unicast Flooding을 수행할 수 있다. 브로드캐스트 역시 해당 VLAN의 범위로 제한된다. ARP 학습 때문에 첫 ping이 늦어지거나 타임아웃될 수 있지만 첫 ping 실패만으로 ARP가 원인이라고 확정할 수는 없다.

| 개념 | 의미 |
| --- | --- |
| FCS (Frame Check Sequence) | 프레임 전송 오류 검출 |
| VLAN | L2 네트워크 분리 |
| VRF (Virtual Routing and Forwarding) | L3 라우팅 테이블 분리 |
| Underlay | 실제 패킷 전달을 제공하는 기반 IP 네트워크 |
| Overlay | Underlay 위의 논리적 네트워크 |
| VXLAN (Virtual eXtensible LAN) | UDP 기반 L2 Overlay 캡슐화 |

802.1Q의 VLAN ID는 12비트이고 일반적으로 1~4094를 사용한다. VXLAN의 VNI는 24비트이므로 훨씬 많은 논리 네트워크를 식별할 수 있다. 이날 VXLAN은 개념으로 다루었으며 실제 VXLAN 터널을 구축한 결과는 아니다.

## 3. Access Port와 Trunk Port

![Access와 Trunk 및 802.1Q 태그 구조](../../images/kt-cloud-bootcamp-20260519/dot1q.svg)

| 구분 | Access | Trunk |
| --- | --- | --- |
| 목적 | 단말 연결 | 스위치·라우터 간 여러 VLAN 전달 |
| VLAN | 일반적인 데이터 Access VLAN 하나 | 설정에서 허용한 여러 VLAN |
| 프레임 | 일반적으로 Untagged | 일반적으로 802.1Q Tagged |
| 주의 | 단말의 VLAN 배치 | Allowed VLAN, Native VLAN 일치 |

802.1Q Trunk에서 Native VLAN의 프레임은 장비 설정에 따라 태그 없이 전달될 수 있다. 따라서 Trunk의 모든 프레임에 항상 태그가 있다고 단정하면 안 된다.

802.1Q Tag는 Source MAC과 기존 EtherType/Length 필드 사이에 4바이트가 삽입된다.

| 필드 | 크기 | 역할 |
| --- | --- | --- |
| TPID | 16 bit | 일반적인 C-tag의 값 0x8100 |
| PCP (Priority Code Point) | 3 bit | 우선순위 |
| DEI (Drop Eligible Indicator) | 1 bit | 혼잡 시 폐기 가능 표시 |
| VID | 12 bit | VLAN ID |

DTP(Dynamic Trunking Protocol)는 Cisco 장비에서 Trunk 협상에 사용되는 프로토콜이다. 당시 실습에서 포트를 Trunk로 설정한 뒤 dot1q trunk 상태로 전환됐다는 DTP 로그를 확인했다. 운영 환경에서는 필요한 Trunk를 명시하고 지원 장비에서는 불필요한 협상을 제한하는 것이 좋다.

## 4. GNS3 VLAN 실습 토폴로지

![R1과 SW1·SW2의 Trunk, VLAN 10 서버와 VLAN 20 클라이언트](../../images/kt-cloud-bootcamp-20260519/router-on-stick.svg)

GNS3에서 Cisco c3600 라우터에 NM-16ESW 스위치 모듈을 추가해 SW1과 SW2를 구성했다. VMware VMnet은 Cloud 노드로 연결했다. 아래 IP는 원래 실습의 네트워크 관계를 유지한 RFC 5737 문서화용 주소로 치환했다.

| 연결 | 인터페이스 | 역할 |
| --- | --- | --- |
| R1 ↔ Cloud1/VMnet8 | R1 f0/0 | 외부 연결, DHCP |
| R1 ↔ SW1 | R1 f0/1 ↔ SW1 f1/15 | 802.1Q Trunk |
| SW1 ↔ HQWEB | SW1 f1/1, VMnet1 | Access VLAN 10 |
| SW1 ↔ SW2 | 양쪽 f1/10 | 802.1Q Trunk |
| SW2 ↔ BRCLIENT | SW2 f1/2, VMnet2 | Access VLAN 20 |

| VLAN | 네트워크 | 단말 | Gateway |
| --- | --- | --- | --- |
| 10 / SERVER | 192.0.2.0/24 | HQWEB 192.0.2.111 | 192.0.2.2 |
| 20 / PC | 198.51.100.0/24 | BRCLIENT 198.51.100.111 | 198.51.100.2 |

### VLAN 생성

당시 장비의 VLAN database 모드에서 SW1과 SW2 양쪽에 동일 VLAN을 만들었다.

```text
vlan database
 vlan 10 name SERVER
 vlan 20 name PC
 exit
show vlan-sw brief
```

이는 NM-16ESW 실습 환경의 명령 형식이다. 현대 Catalyst IOS 등에서는 전역 설정의 vlan 명령과 show vlan brief를 사용하는 경우가 있다. 장비 모델과 OS 버전에 맞게 적용한다.

### SW1 설정

```text
configure terminal
interface FastEthernet1/1
 switchport mode access
 switchport access vlan 10
exit
interface FastEthernet1/15
 switchport mode trunk
exit
interface FastEthernet1/10
 switchport mode trunk
end
```

### SW2 설정

```text
configure terminal
interface FastEthernet1/2
 switchport mode access
 switchport access vlan 20
exit
interface FastEthernet1/10
 switchport mode trunk
end
```

위는 원본 포트 설정을 정리한 것이다. 운영에서는 Trunk 허용 VLAN을 필요한 범위로 제한하고 Native VLAN 정책을 양단에서 일치시킨다. 사용하지 않는 포트의 정책, STP 및 루프 방지도 함께 고려해야 한다.

## 5. Router-on-a-stick과 Inter-VLAN Routing

서로 다른 VLAN 사이에서 통신하려면 L3 라우팅이 필요하다. Router-on-a-stick은 하나의 물리 인터페이스를 VLAN별 Sub-interface로 나누어 각 VLAN의 기본 게이트웨이로 사용하는 방식이다.

R1의 원본 설정 형식과 문서화용 IP를 이용한 예시:

```text
configure terminal
interface FastEthernet0/0
 ip address dhcp
 no shutdown
exit
interface FastEthernet0/1
 no shutdown
exit
interface FastEthernet0/1.10
 encapsulation dot1q 10
 ip address 192.0.2.2 255.255.255.0
exit
interface FastEthernet0/1.20
 encapsulation dot1q 20
 ip address 198.51.100.2 255.255.255.0
end
show ip route
```

f0/1은 두 VLAN을 전달하는 물리 링크이고, .10과 .20 Sub-interface가 각 VLAN을 처리한다. Sub-interface 번호 자체가 VLAN ID를 정하는 것은 아니며 encapsulation dot1q의 값이 실제 태그와 일치해야 한다.

| 라우팅 항목 | 의미 |
| --- | --- |
| 192.0.2.0/24 via f0/1.10 | VLAN 10 Connected Route |
| 198.51.100.0/24 via f0/1.20 | VLAN 20 Connected Route |
| 외부 DHCP 연결망 via f0/0 | 외부 인터페이스의 연결 경로 |
| 기본 경로 | 원본 실습에서는 VMnet8 측 다음 홉으로 향함 |

두 내부 네트워크가 직접 연결되어 있으므로 상호 통신을 위한 추가 Static Route는 필요하지 않다. 외부 인터넷 연결과 NAT는 별도 설정 문제다.

BRCLIENT가 HQWEB에 접속할 때 요청은 VLAN 20의 Access Port에서 SW2로 들어가고, Trunk를 통해 SW1과 R1의 f0/1.20에 도착한다. R1은 목적지 IP로 경로를 조회하고 f0/1.10에서 VLAN 10 프레임으로 전달한다. SW1의 Access Port에서 HQWEB에 도착한다. 라우터를 거치면 L2 헤더가 새로 만들어지고 IPv4 TTL은 감소하지만 이 실습의 VLAN 간 통신 자체는 NAT를 필요로 하지 않는다.

## 6. Ping, Traceroute와 Wireshark 검증

원본 기록에서 BRCLIENT → HQWEB 통신을 확인했다. 아래 출력은 실제 기록의 주소만 바꿔 정리한 것이다.

```bash
ping -c 3 192.0.2.111
traceroute 192.0.2.111
```

| 테스트 | 당시 기록 |
| --- | --- |
| ICMP | 3 packets transmitted, 3 received, 0% packet loss |
| Traceroute 첫 홉 | VLAN 20 Gateway, 198.51.100.2 |
| Traceroute 둘째 홉 | HQWEB, 192.0.2.111 |
| HTTP | 테스트 페이지 GO KIA TIGERS 응답 |

SW1과 SW2 사이의 Trunk 링크에서 HTTP 트래픽을 캡처했다.

```text
tcp.port == 80 && ip.addr == 192.0.2.111
```

원본 노트에 남은 캡처 항목:

```text
Ethernet II
802.1Q Virtual LAN, PRI: 0, DEI: 0, ID: 20
Internet Protocol Version 4
Transmission Control Protocol
Hypertext Transfer Protocol
```

ID 20은 해당 캡처 지점의 프레임이 VLAN 20에 소속되었음을 나타낸다. 패킷이 VLAN 10의 서버에서 온 응답이라고 해서 모든 구간에서 VID 10을 갖는 것은 아니다. 라우터를 지나 VLAN 20으로 전달된 구간에서는 VID 20을 볼 수 있다.

원본 기록에는 Sub-interface 설정 중 int 대신 inf를 입력하여 오류가 발생한 사례도 있다. 명령어 오류와 실제 네트워크 장애를 구분하고 show 명령으로 최종 적용 상태를 확인한다. 당시 PCAP 파일을 이번 글 작성 중 재분석한 것은 아니다.

## 7. 고가용성(HA)과 확장

**Availability**는 정의한 측정 기간 중 서비스가 사용할 수 있는 상태였던 비율이다. **High Availability(HA)**는 예상되는 장애에도 서비스를 유지하거나 신속하게 복구하도록 설계하는 것이다.

30일 동안 시간 기준 가용성을 적용한 단순 계산 예시:

| 가용성 | 허용 비가용 시간 |
| --- | --- |
| 99% | 7시간 12분 |
| 99.9% | 43분 12초 |
| 99.99% | 4분 19.2초 |
| 99.999% | 25.92초 |

계산은 30일 전체 시간 × (1 - 가용성)이다. 실제 서비스 SLI/SLA는 성공 요청 비율, 제외 조건 및 측정 기간이 다를 수 있다. 가용성과 데이터 내구성(Durability)은 별개이며 높은 데이터 보존 확률이 무중단 서비스를 뜻하지 않는다.

| 기술 | 목적 | 고려할 사항 |
| --- | --- | --- |
| Scale Up | 한 서버의 CPU·RAM 등 증설 | 한계, 단일 장애점 |
| Scale Out | 서버 수 증가 | 요청 분산, 공유 상태 및 용량 |
| Scale In | 서버 수 감소 | 연결 종료, 남은 처리 용량 |
| Auto Scaling | 조건에 따라 서버 수 관리 | 준비 시간, 정책, 최소 용량 |
| Load Balancer | 정상 대상으로 요청 분산 | Health Check, 대상 용량 |
| Replication | 다른 노드에 데이터 복제 | 복제 지연, 장애 전환, 데이터 손실 |
| DB Cluster | 여러 노드를 DB 시스템으로 운영 | 합의·일관성·Quorum·장애 격리 |

> [!WARNING]
> 복제본은 삭제나 논리적 손상까지 복제할 수 있으므로 백업을 대신하지 않는다. DB Cluster는 제품마다 동작이 다르며 모든 노드가 쓰기를 처리한다고 일반화할 수 없다.

관리형 서비스는 사업자가 인프라 운영의 일부를 담당하지만 고객의 데이터, 접근 정책, 애플리케이션 설정 등 책임까지 없어지는 것은 아니다. Bandwidth는 전달 가능한 용량, Throughput은 실제 전달된 양을 시간으로 나눈 처리율이라는 구분도 함께 배웠다.

## 8. FHRP와 HSRP

![HSRP 가상 게이트웨이와 두 라우터의 연결 구조](../../images/kt-cloud-bootcamp-20260519/hsrp-topology.svg)

FHRP(First Hop Redundancy Protocol)는 기본 게이트웨이 장애에 대응하기 위한 프로토콜 계열이다. 대표적으로 Cisco HSRP(Hot Standby Router Protocol)와 VRRP가 있다.

이날 실습은 별도 토폴로지에서 두 라우터를 같은 LAN과 외부망에 연결했다. 장비 이름 KT와 SKBB는 통신사 역할을 부여한 실습 장비 이름이며 실제 통신사 회선을 연결한 것은 아니다.

| 항목 | KT 역할 라우터 | SKBB 역할 라우터 |
| --- | --- | --- |
| 내부 f0/1 | 192.0.2.11 | 192.0.2.12 |
| HSRP Group | 1 | 1 |
| Virtual Gateway | 192.0.2.2 | 192.0.2.2 |
| 정상 Priority | 120 | 100 |
| Preempt | 설정 | 설정 |
| 정상 역할 | Active | Standby |

IP는 문서용으로 치환했다. 서버는 실제 라우터 IP 대신 Virtual Gateway IP 192.0.2.2를 기본 경로로 사용한다. Active 라우터가 가상 IP와 가상 MAC의 전달 역할을 담당한다.

### KT 역할 라우터

```text
interface FastEthernet0/1
 ip address 192.0.2.11 255.255.255.0
 standby 1 ip 192.0.2.2
 standby 1 priority 120
 standby 1 preempt
 standby 1 track FastEthernet0/0 30
```

### SKBB 역할 라우터

```text
interface FastEthernet0/1
 ip address 192.0.2.12 255.255.255.0
 standby 1 ip 192.0.2.2
 standby 1 preempt
```

인터페이스 활성화, 외부 경로, 외부 통신에 필요한 나머지 설정은 이미 구성되어 있다는 전제의 HSRP 부분 설정이다. 실습 IOS의 인터페이스 Track 형식을 사용했으며 다른 플랫폼에서는 별도의 track object와 decrement 구문이 필요할 수 있다.

| 설정 | 의미 |
| --- | --- |
| standby 1 ip | 그룹 1의 공유 가상 IP |
| priority 120 | 우선순위, 기본값은 100 |
| preempt | 자신이 더 높은 우선순위가 되면 Active 역할 선점 가능 |
| track f0/0 30 | 해당 인터페이스 장애 시 우선순위를 30 낮춤 |

Priority가 높다고 이미 Active인 라우터를 무조건 밀어내는 것은 아니다. 선점 동작을 구성해야 하며, 이번 실습에서 양쪽에 preempt가 있었던 이유도 외부 링크 장애 및 복구 시 역할 전환을 위해서다.

## 9. HSRP Failover 및 복구 확인

![우선순위 변화에 따른 HSRP Active 전환과 복구](../../images/kt-cloud-bootcamp-20260519/hsrp-failover.svg)

실습에서는 KT 역할 라우터의 외부 인터페이스 f0/0을 shutdown해 장애를 유도하고, no shutdown으로 복구했다. 이는 격리된 실습 환경의 시험이며 운영 장비에 동일하게 실행하라는 절차가 아니다.

| 단계 | KT Priority | SKBB Priority | Active | 기록된 첫 번째 Hop |
| --- | --- | --- | --- | --- |
| 정상 | 120 | 100 | KT | 192.0.2.11 |
| KT 외부 링크 장애 | 90 | 100 | SKBB | 192.0.2.12 |
| KT 외부 링크 복구 | 120 | 100 | KT | 192.0.2.11 |

상태 확인:

```text
show standby brief
show standby
show ip interface brief
show ip route
```

Linux 호스트에서 실제 라우터 두 대의 IP로 ping이 가능했고 외부 도메인에 대한 ping도 성공했다는 기록이 있다. 외부 traceroute의 첫 홉이 .11 → .12 → .11로 바뀌면서 장애 전환과 복구 시 실제 전달 라우터가 바뀌는 것을 확인했다.

Track은 물리 인터페이스가 내려간 장애를 감지할 수 있지만 링크가 살아 있고 더 멀리 있는 경로가 끊어진 경우까지 보장하지 않는다. 운영 구성에서는 필요에 따라 경로 또는 IP SLA 기반 추적, 선점 지연 등을 고려한다. HSRP 상태 전환만으로 NAT 세션·TCP 연결·전체 서비스의 무손실 전환이 보장되는 것도 아니다. 실제 장애 시간과 패킷 손실량은 원본에서 정량 확인되지 않아 수치로 주장하지 않는다.

## 10. Gratuitous ARP와 가상 MAC

원본 Linux ARP Table에는 다음과 같은 기록이 있다.

```text
_gateway    ether    00:00:0c:07:ac:01
```

이는 HSRP v1 Group 1의 일반적인 가상 MAC 패턴이다. HSRP 버전과 설정에 따라 가상 MAC 형식이 다를 수 있다. 기본 동작에서는 Active 장비가 바뀌어도 단말이 바라보는 VIP와 가상 MAC은 유지된다.

Gratuitous ARP는 새로운 Active가 가상 IP/MAC 정보를 알리고 주변 장비의 학습을 갱신하는 데 도움을 준다. 여기서 단말의 ARP 매핑이 반드시 다른 MAC으로 변경되는 것은 아니다. 동일 가상 MAC을 새 Active 쪽 포트에서 학습하도록 L2 전달 경로가 바뀌는 점도 중요하다.

| 기술 | 보호 대상 |
| --- | --- |
| HSRP | 기본 게이트웨이 라우터 |
| NIC Teaming / Linux Bonding | 서버의 네트워크 인터페이스 및 링크 |
| Load Balancer | 백엔드 서비스 요청 전달 |

Bonding의 모든 모드가 부하분산과 이중화를 동일하게 제공하지 않는다. 스위치 구성, LACP 지원, 독립된 장애 도메인 등 실제 설계에 따라 효과가 달라진다.

## 11. AWS Classic Load Balancer 실습

![두 AZ의 EC2 웹서버를 등록한 Internet-facing Classic Load Balancer와 장애 우회](../../images/kt-cloud-bootcamp-20260519/clb-ha.svg)

HSRP가 네트워크의 첫 홉을 보호한다면 Load Balancer는 사용자 요청을 처리하는 백엔드 서버 계층에서 장애를 우회한다. 당시 AWS 도쿄 리전의 서로 다른 AZ에 EC2 웹서버 두 대를 생성하고 Classic Load Balancer(CLB)에 등록했다.

| 항목 | 실습 기록 |
| --- | --- |
| Region | ap-northeast-1 (Tokyo) |
| WEB1 | ap-northeast-1a |
| WEB2 | ap-northeast-1c |
| Load Balancer | Classic Load Balancer |
| Scheme | Internet-facing |
| Listener | HTTP 80 |
| Backend | EC2 웹서버 2대 |
| Health Check | HTTP 80 /index.html |

실제 공인·사설 IP, CLB DNS 및 리소스 식별 이름은 생략했다. CLB는 이전 세대 로드밸런서이며 새 설계에서는 HTTP 기반 서비스의 ALB, TCP/UDP 기반 서비스의 NLB 등 요구사항에 맞는 유형을 선택한다.

Internet-facing LB는 인터넷에서 접근 가능한 진입점을 제공한다. Internal LB는 사설 주소로 접근하며 VPC뿐 아니라 연결된 사설망에서도 라우팅과 보안 정책이 허용하면 사용할 수 있다. 인터넷 공개 LB를 두더라도 백엔드 EC2의 공인 IP가 반드시 필요한 것은 아니다.

### 서버별 응답 구분

각 서버가 다른 HTML을 반환하도록 구성해야 어느 서버가 응답했는지 비교할 수 있다. 원본의 yum 및 httpd 설치 실습을 바탕으로 권한과 서비스 활성화를 명확히 정리한 명령 예시다.

WEB1에서:

```bash
sudo yum -y install httpd
printf '<h1>WEB1</h1>\n' | sudo tee /var/www/html/index.html
sudo systemctl enable --now httpd
curl -I http://localhost/index.html
```

WEB2에서는 같은 절차에서 WEB1을 WEB2로 바꾼다. 실제 운영에서는 백엔드 서비스 포트 및 Health Check 접근을 LB 보안 그룹 등 필요한 출발지로 제한한다.

## 12. Health Check와 장애 우회

CLB의 Health Check는 지정한 HTTP 경로가 정상 응답하는지 주기적으로 확인한다. 응답 성공·실패의 기준과 연속 성공/실패 횟수, 검사 간격, 타임아웃에 따라 상태가 바뀐다. CLB HTTP Health Check는 HTTP 200 응답을 성공 기준으로 사용한다.

| 실습 | 기록된 결과 |
| --- | --- |
| CLB DNS 반복 접속 | WEB1과 WEB2 응답 확인 |
| 서버 하나가 중단된 상태 | 남은 서버의 페이지만 표시 |
| 서버 자동 교체 | 확인하지 않음 |
| AZ 전체 장애 | 검증 기록 없음 |
| 전환 소요 시간, 요청 실패율 | 정량 측정 기록 없음 |

원본 Daily Review에는 인스턴스 종료라고 되어 있고 상세 CLB 노트에는 중지라고 되어 있다. 어느 EC2 상태 변경 API를 실행했는지 확정할 수 없으므로 한 서버를 중단한 시험으로 정리했다. 남은 서버로 요청이 전달된 결과는 두 기록이 일치한다.

WEB1과 WEB2가 번갈아 응답한 기록이 있다고 해서 모든 로드밸런서가 매 요청마다 엄격한 Round Robin으로 동작하는 것은 아니다. 연결 재사용, 세션 고정, 대상 상태와 AZ별 설정에 따라 실제 분산 결과가 달라질 수 있다. Cross-zone Load Balancing 설정값 역시 원본에 명확히 남아 있지 않다.

| 구분 | Load Balancer | Auto Scaling Group |
| --- | --- | --- |
| 핵심 역할 | 요청을 대상에 분산 | 원하는 인스턴스 수 및 용량 관리 |
| 장애 대응 | 비정상 대상을 정상 전달 경로에서 제외 | 구성에 따라 비정상 인스턴스 교체 |
| 이번 실습 | 웹 요청 분산 및 장애 우회 확인 | 자동 생성 검증 없음 |

> [!NOTE]
> 서비스가 지속된다는 것은 남은 백엔드가 충분한 용량과 필요한 데이터·상태를 갖고 있다는 전제에서 성립한다. 단일 서버 장애 시험은 전체 시스템의 무중단이나 Multi-AZ 장애 전환을 증명하지 않는다.

실습 후 AWS 자원을 삭제했다는 체크 기록이 있다. 실제 리전별 자원과 비용 내역까지 이번 글에서 다시 확인하지는 않았다. 실습 종료 시 LB, EC2, EBS 및 Public IPv4 같은 과금 요소를 따로 확인하는 습관이 필요하다.

## 13. 장애 점검과 수업 연결

| 증상 | 우선 점검 |
| --- | --- |
| 같은 VLAN 통신 실패 | Access VLAN, 링크, MAC Table, ARP |
| 다른 VLAN 통신 실패 | Trunk 허용 VLAN, Native VLAN, Sub-interface, Gateway, ACL |
| HSRP VIP는 정상이나 외부 통신 실패 | Active 상태, Track, 외부 라우팅 및 NAT |
| HSRP 우선순위 감소 후 전환 실패 | 상대 preempt 설정, 그룹·통신 상태 |
| CLB 대상 비정상 | httpd, /index.html 응답, SG/NACL, 검사 조건 |
| CLB 요청 분산 불균형 | 대상 상태, AZ 및 Cross-zone 설정, 연결·세션 정책 |

마지막에는 HAProxy, KVM, MinIO도 간단히 언급됐다. HAProxy는 직접 관리하는 로드밸런서/Reverse Proxy, KVM은 Linux 커널 기반 가상화 기술, MinIO는 S3 API 호환 객체 스토리지로 정리했다. 이날 새로 구축한 것은 아니며 이후 Linux·클라우드 실습과 연결되는 개념이다.

VLAN은 네트워크를 나누고, HSRP는 첫 홉을 이중화하며, Load Balancer는 웹서버 요청을 분산한다. 각 기술이 보호하는 계층이 다르므로 개별 실습 결과를 전체 서비스의 고가용성으로 확대하지 않고 장애 시나리오별로 검증해야 한다.

## 참고 자료

- [Cisco - 외부 라우터를 사용한 Inter-VLAN Routing](https://www.cisco.com/c/en/us/support/docs/lan-switching/inter-vlan-routing/14976-50.html)
- [Cisco - HSRP Preempt 및 Track](https://www.cisco.com/c/en/us/support/docs/ip/hot-standby-router-protocol-hsrp/13780-6.html)
- [Cisco - Load Sharing with HSRP](https://www.cisco.com/c/en/us/support/docs/ip/hot-standby-router-protocol-hsrp/13781-7.html)
- [AWS - CLB Health Check](https://docs.aws.amazon.com/elasticloadbalancing/latest/classic/elb-healthchecks.html)
- [AWS - CLB Cross-zone Load Balancing](https://docs.aws.amazon.com/elasticloadbalancing/latest/classic/enable-disable-crosszone-lb.html)
- [RFC 5737 - IPv4 문서화용 주소](https://datatracker.ietf.org/doc/rfc5737/)
