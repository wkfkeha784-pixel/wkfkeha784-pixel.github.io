---
title: "05.13 - OSI 7계층, Wireshark 및 GNS3 실습"
date: 2026-12-03
draft: false
record_period: "학습일 2026.05.13"
description: "IP 헤더, VXLAN, OSI 계층, TCP/UDP, HTTP 패킷 분석, Subnetting, GNS3 라우팅과 VMware 네트워크 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 1주차"]
record_type: "daily"
study_date: "2026-05-13"
tags: ["KT Cloud Bootcamp", "Network", "Wireshark", "GNS3", "AWS", "Virtualization"]
---

전날의 IP·MAC·Gateway 개념을 패킷 분석과 라우터 설정에 연결하는 수업. Wireshark에서 HTTP/TCP를 분석하고, GNS3에서 서로 다른 서브넷 간 ICMP 통신을 확인했다.

[부트캠프 1주차 학습기록](../kt-cloud-bootcamp-week-01/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. IPv4와 IPv6 Header

**Header**: 데이터 전달에 필요한 제어 정보. Payload는 해당 계층에서 운반하는 데이터다.

```text
IP Packet = IP Header + Payload
```

| 구분 | IPv4 | IPv6 |
| --- | --- | --- |
| 주소 길이 | 32bit | 128bit |
| 기본 헤더 | 20Byte (옵션 포함 시 최대 60Byte) | 40Byte |
| 패킷 수명 제한 | TTL | Hop Limit |
| 다음 프로토콜 | Protocol | Next Header |
| 헤더 체크섬 | 있음 | 기본 헤더에는 없음 |
| 단편화 | 송신자 및 조건에 따라 라우터 | 송신자 (Fragment 확장 헤더) |

### 주요 필드

| 필드 | 역할 |
| --- | --- |
| Source / Destination Address | 출발지·목적지 IP |
| TTL (Time To Live) | 라우터 통과 시 감소, 무한 순환 방지 |
| Protocol / Next Header | 다음 프로토콜 또는 헤더 식별 |
| Header Checksum | IPv4 헤더의 오류 검출 |
| Fragmentation | MTU를 초과하는 패킷의 단편화 관련 정보 |

IPv6 라우터는 패킷을 단편화하지 않는다. 경로 MTU에 맞춰 송신자가 전송 크기를 조절해야 한다. IPv4와 IPv6는 주소 체계뿐 아니라 헤더 구조도 다르므로 Dual Stack, Tunneling, Translation 등의 전환 기술이 필요할 수 있다.

## 2. Underlay, Overlay 및 VXLAN

| 용어 | 의미 |
| --- | --- |
| Underlay | 실제 패킷을 전달하는 기반 IP 네트워크 |
| Overlay | 기반 네트워크 위에 구성한 논리적 네트워크 |
| Multi Tenancy | 여러 사용자·조직이 기반 자원을 공유하면서 논리적으로 분리 |
| VXLAN (Virtual Extensible LAN) | Ethernet Frame을 UDP/IP로 캡슐화하는 Overlay 기술 |
| VTEP (VXLAN Tunnel Endpoint) | VXLAN 캡슐화·역캡슐화를 수행하는 터널 종단 |
| VNI (VXLAN Network Identifier) | 논리 네트워크 식별자 |

![서로 다른 물리 위치의 VM을 VTEP와 Underlay IP망으로 연결하는 VXLAN 개념도](../../images/kt-cloud-bootcamp-20260513/vxlan.svg)

- VLAN ID: 12bit, 일반적으로 사용 가능한 ID 1~4094.
- VXLAN VNI: 24bit, 약 1,677만 개의 식별자 공간.
- 서로 다른 물리 위치에서도 같은 VNI의 논리적 L2 네트워크를 구성할 수 있다.
- 캡슐화에 따른 헤더 크기와 Underlay의 MTU, VTEP 도달 가능성도 고려해야 한다.

```text
Outer Ethernet | Outer IP | UDP | VXLAN | Inner Ethernet Frame
```

VXLAN 자체가 암호화를 제공하는 것은 아니다. 이후 OpenStack Neutron 및 Kubernetes CNI의 네트워크 구조를 이해할 때 연결되는 개념이다.

## 3. OSI 7계층과 Encapsulation

OSI(Open Systems Interconnection)는 통신 기능을 계층별로 분리한 참조 모델. 실제 TCP/IP 구현과 모든 계층이 일대일 대응하는 것은 아니다.

| 계층 | 이름 | 역할 | 대표 PDU |
| ---: | --- | --- | --- |
| 7 | Application | 응용 서비스와 통신 규칙 | Data |
| 6 | Presentation | 표현 형식, 인코딩, 암호화 등 | Data |
| 5 | Session | 세션 설정·유지 등 | Data |
| 4 | Transport | 전송, 포트, 연결·신뢰성 | Segment / Datagram |
| 3 | Network | IP 주소와 라우팅 | Packet |
| 2 | Data Link | 로컬 링크 프레임 전달 | Frame |
| 1 | Physical | 전기·광·무선 신호 | Bit |

PDU(Protocol Data Unit)는 각 계층의 데이터 단위. 암기 순서: 응표세전네데물.

### 캡슐화와 역캡슐화

![TCP 기반 애플리케이션 데이터에 TCP, IP, Ethernet 헤더가 추가되는 과정](../../images/kt-cloud-bootcamp-20260513/encapsulation.svg)

- 송신: Encapsulation(캡슐화). 하위 계층의 헤더를 추가하며 전송 단위를 구성.
- 수신: Decapsulation(역캡슐화). 각 계층이 해당 헤더를 처리해 상위 계층에 데이터를 전달.
- Ethernet에는 오류 검출용 FCS Trailer도 포함된다. 실제 캡처에는 FCS가 보이지 않을 수 있다.

인터넷 뱅킹의 송금 요청을 예로 들면 애플리케이션 요청 → 보안 통신 및 데이터 표현 → 전송 → IP 경로 → 로컬 링크 → 물리 신호의 기능으로 나누어 이해할 수 있다. 로그인 세션과 TLS의 실제 구현을 OSI의 특정 단일 계층에 고정해 해석하지 않는다.

### 계층별 장애 점검

| 범위 | 확인 대상 |
| --- | --- |
| L1 / L2 | 링크 상태, VLAN, MAC, ARP |
| L3 | IP, Subnet, Gateway, Routing Table |
| L4 | 포트, TCP 연결, 접근 제어 |
| L7 | HTTP 응답, 애플리케이션 로그 |

## 4. Port, TCP 및 UDP

Port는 전송 계층에서 통신 종단을 구분하는 16bit 번호(0~65535).

| 범위 | 분류 |
| --- | --- |
| 0~1023 | System / Well-Known (0은 예약) |
| 1024~49151 | User / Registered |
| 49152~65535 | Dynamic / Private |

실제 클라이언트 임시 포트 할당 범위는 운영체제 설정에 따라 달라질 수 있다.

| 기본 포트 | 서비스 |
| ---: | --- |
| 22/TCP | SSH |
| 53/UDP·TCP | DNS |
| 80/TCP | HTTP |
| 443/TCP | HTTPS (HTTP/3은 일반적으로 UDP 사용) |
| 3306/TCP | MySQL |

IP는 통신 인터페이스의 주소, Port는 전송 계층 통신 종단을 구분한다. 여러 연결은 프로토콜, 출발지·목적지 IP와 포트 등의 조합으로 식별한다.

| 구분 | TCP | UDP |
| --- | --- | --- |
| 연결 | 연결 기반 | 비연결 |
| 데이터 | Byte Stream | Datagram |
| 순서·재전송 | 순서 보장, 손실 시 재전송 | 자체 보장 없음 |
| 제어 | 흐름·혼잡 제어 | 기본 UDP 자체에는 없음 |
| 활용 | HTTP/1.1·2, SSH, 파일 전송 | DNS, 음성·영상, 게임 등 |

UDP가 항상 TCP보다 빠르다는 의미는 아니다. 애플리케이션이나 상위 프로토콜(예: QUIC)이 신뢰성·혼잡 제어 등을 별도로 구현할 수 있다.

### TCP 3-Way Handshake

![클라이언트와 서버의 SYN, SYN ACK, ACK 및 HTTP 요청 응답 흐름](../../images/kt-cloud-bootcamp-20260513/tcp-http.svg)

| 단계 | 방향 | 의미 |
| --- | --- | --- |
| SYN | Client → Server | 초기 Sequence Number 전달 |
| SYN, ACK | Server → Client | 클라이언트 SYN 확인, 서버 초기 번호 전달 |
| ACK | Client → Server | 서버 SYN 확인 |

SYN은 Sequence Number를 동기화하는 플래그다. ACK는 수신 확인에 사용하며 ACK 번호는 일반적으로 다음에 수신할 바이트의 순서 번호를 나타낸다. 연결 종료에는 FIN과 ACK가 사용될 수 있다.

## 5. Wireshark HTTP/TCP 패킷 분석

**실습 기록:** 웹 통신의 TCP 연결 생성, HTTP GET, HTTP/1.1 200 OK, favicon 요청 및 연결 종료 흐름을 확인했다.

### Display Filter

```text
tcp.port == 80
```

TCP 출발지 또는 목적지 포트가 80인 패킷을 표시한다. 캡처 필터와 달리 이미 캡처한 데이터에서 표시 대상을 선택하는 Display Filter다. 80번 포트만으로 HTTP임을 보장하지 않으며 다른 포트에서 동작하는 HTTP는 이 필터에 포함되지 않는다.

### 패킷 분석 항목

원본 기록의 임시 포트와 HTTP 포트를 유지하고, IP 주소는 문서 설명용 주소로 치환한 예시.

```text
192.0.2.10:49849 → 198.51.100.20:80   SYN
198.51.100.20:80 → 192.0.2.10:49849   SYN, ACK
192.0.2.10:49849 → 198.51.100.20:80   ACK
HTTP GET
HTTP/1.1 200 OK
GET /favicon.ico
```

| Wireshark 상세 항목 | 확인 정보 |
| --- | --- |
| Frame | 캡처 시각, 길이 등 캡처 메타데이터 |
| Ethernet II | Source / Destination MAC |
| Internet Protocol Version 4 | Source / Destination IP, TTL |
| Transmission Control Protocol | 포트, Seq, Ack, Window, Len |
| Hypertext Transfer Protocol | Method, Status, Header |
| Line-based text data | 해석 가능한 HTML 데이터 등 |

| TCP 필드 | 의미 |
| --- | --- |
| Seq | 데이터 순서 번호 |
| Ack | 다음에 기대하는 순서 번호 |
| Win | 수신 가능 범위를 나타내는 Window |
| Len | TCP Payload 길이 |
| MSS | 최대 TCP Segment 데이터 크기 |
| WS | Window Scale 옵션 |

### HTTP 응답 관찰

```http
HTTP/1.1 200 OK
Content-Type: text/html; charset=UTF-8
```

200 OK는 해당 HTTP 요청이 성공했음을 나타낸다. 웹서비스 전체가 정상이라는 뜻은 아니다. Content-Type은 데이터 형식과 인코딩 정보를 전달한다. 평문 HTTP는 패킷에서 HTML 내용 등을 확인할 수 있지만, HTTPS의 암호화된 응용 데이터는 일반 캡처만으로 읽을 수 없다.

위 내용은 당시 학습 메모에서 확인한 항목을 재구성한 것으로 원본 패킷 캡처 파일이나 실제 실행 화면을 첨부한 것은 아니다.

## 6. Subnetting

IPv4 주소의 호스트 비트 일부를 네트워크 비트로 사용해 서브넷을 분할한다.

- 호스트 비트 = 32 - Prefix
- 전체 주소 수 = 2^(호스트 비트)
- 동일 크기 서브넷 개수 = 2^(새 Prefix - 기존 Prefix)

| Prefix | Mask | 전체 | 일반 사용 가능 | AWS 사용 가능 |
| --- | --- | ---: | ---: | ---: |
| /24 | 255.255.255.0 | 256 | 254 | 251 |
| /26 | 255.255.255.192 | 64 | 62 | 59 |
| /27 | 255.255.255.224 | 32 | 30 | 27 |
| /28 | 255.255.255.240 | 16 | 14 | 11 |

일반적인 IPv4 LAN은 네트워크·브로드캐스트 주소를 제외하며, 일반 AWS IPv4 서브넷은 5개 주소를 예약한다. 이 표의 계산 범위는 위 Prefix에 한정한다.

### 계산 예시 1 — /24를 4등분

설명용 주소를 기준으로 2bit를 빌려 /26으로 분할한다.

![192.0.2.0/24를 64개 주소 단위의 네 /26 서브넷으로 나눈 그림](../../images/kt-cloud-bootcamp-20260513/subnetting.svg)

| Network | 일반 호스트 범위(끝 옥텟) | Broadcast |
| --- | --- | --- |
| 192.0.2.0/26 | 1~62 | .63 |
| 192.0.2.64/26 | 65~126 | .127 |
| 192.0.2.128/26 | 129~190 | .191 |
| 192.0.2.192/26 | 193~254 | .255 |

### 계산 예시 2 — 네 서브넷, 각각 20개 이상 할당

/28은 16개 주소이므로 부족. /27은 일반 LAN 30개, 일반 AWS 서브넷 27개 할당 가능. /24 안에는 /27을 최대 8개 만들 수 있다. 네 개만 필요하다면 앞의 네 구역을 선택하고 나머지는 확장용으로 남길 수 있다. /26도 조건을 만족하므로 /27만 가능한 것은 아니다.

| /27 예시 | 전체 범위(끝 옥텟) | 일반 호스트 |
| --- | --- | --- |
| 192.0.2.0/27 | 0~31 | 1~30 |
| 192.0.2.32/27 | 32~63 | 33~62 |
| 192.0.2.64/27 | 64~95 | 65~94 |
| 192.0.2.96/27 | 96~127 | 97~126 |

**설계 기준:** 필요한 서브넷 개수와 각 서브넷의 호스트 수를 함께 검토한다. AWS에서는 예약 주소와 향후 확장까지 고려한다.

## 7. GNS3 네트워크 실습 환경

GNS3는 네트워크 장비를 가상 환경에서 구성·실행하고 통신을 분석하는 도구다.

| 구성 요소 | 역할 |
| --- | --- |
| GNS3 GUI / Server | 구성 화면 / 장비 실행 관리 |
| GNS3 VM | VMware 등에서 가상 장비 실행 |
| Dynamips | 일부 Cisco IOS 라우터 에뮬레이션 |
| QEMU | 가상 하드웨어 및 장비 이미지 실행 |
| VPCS | Virtual PC Simulator, 경량 가상 PC |
| Wireshark | 링크의 패킷 캡처·분석 |

GNS3는 에뮬레이션과 시뮬레이션 구성 요소를 함께 사용한다. Packet Tracer는 주로 네트워크 동작을 모사하는 시뮬레이터다. Cisco IOS 이미지는 적법한 라이선스 범위에서 사용해야 한다.

**혼동 주의:** GNS3 VPCS는 AWS VPC(Virtual Private Cloud)와 다른 개념이다.

## 8. GNS3 라우터 인터페이스 설정

당시 기록의 라우터 1대, 스위치 2대, PC 4대 구성을 재현하기 위한 개념도. 실제 사설 주소는 문서화용 예시 주소로 치환했다.

![두 서브넷을 R1 라우터의 FastEthernet 인터페이스로 연결한 GNS3 토폴로지](../../images/kt-cloud-bootcamp-20260513/gns3-routing.svg)

| 장비 | 인터페이스 / 주소 | Gateway |
| --- | --- | --- |
| R1 | f0/0: 192.0.2.1/24 | - |
| R1 | f0/1: 198.51.100.1/24 | - |
| PC1 | 192.0.2.11/24 | 192.0.2.1 |
| PC3 | 198.51.100.11/24 | 198.51.100.1 |

PC2, PC4는 각각 같은 LAN에 속하는 PC를 표현했다. 아래 명령은 원본 설정을 예시 주소로 바꾼 것이다.

### Cisco IOS 설정 예시

```text
enable
configure terminal
interface FastEthernet0/0
 ip address 192.0.2.1 255.255.255.0
 no shutdown
exit
interface FastEthernet0/1
 ip address 198.51.100.1 255.255.255.0
 no shutdown
exit
end
show ip interface brief
show interface FastEthernet0/0
show ip route
```

| 명령 | 역할 |
| --- | --- |
| configure terminal | 전역 설정 모드 |
| interface | 인터페이스 설정 모드 |
| ip address | IP 및 Subnet Mask 설정 |
| no shutdown | 관리상 비활성화 해제 |
| show ip interface brief | IP 및 Status / Protocol 요약 |
| show interface | MAC, MTU, Duplex, Speed, Queue, Error 확인 |
| show ip route | Routing Table 확인 |

설정 모드에서도 `do show ip interface brief`를 이용할 수 있다. `up/up`은 인터페이스와 Line Protocol이 활성 상태라는 의미이며 End-to-End 통신까지 보장하지는 않는다.

당시 Dynamips의 Idle-PC 설정은 에뮬레이션의 불필요한 CPU 사용량을 줄이기 위해 다뤘다.

### VPCS 설정 예시

PC1:
```text
ip 192.0.2.11 255.255.255.0 192.0.2.1
show ip
ping 198.51.100.11
```

PC3:
```text
ip 198.51.100.11 255.255.255.0 198.51.100.1
show ip
```

두 인터페이스가 정상적으로 동작하면 각 서브넷은 R1의 직접 연결 경로가 된다.

## 9. Routing Table 및 패킷 전달 관찰

### 실습에서 확인한 내용

PC1에서 PC3으로 ping을 보내고 R1 양쪽 링크에서 ICMP 패킷을 비교했다. 당시 메모에는 Echo Request와 Echo Reply, 성공 응답 예시가 남아 있다.

| 구간 | 출발지 MAC | 목적지 MAC | 출발지 IP | 목적지 IP |
| --- | --- | --- | --- | --- |
| PC1 → R1 | PC1 | R1 f0/0 | PC1 | PC3 |
| R1 → PC3 | R1 f0/1 | PC3 | PC1 | PC3 |

**관찰:** 일반적인 IP 라우팅에서는 출발지·목적지 IP 주소는 유지되고 Ethernet MAC 주소는 새로운 링크에 맞게 변경된다. IPv4 TTL도 감소하고 헤더 체크섬이 갱신된다. NAT가 적용되면 IP 주소까지 변경될 수 있다.

### 라우터의 처리 과정

```text
Frame 수신 → L2 헤더 처리 → 목적지 IP 확인
→ Routing Table 조회 → TTL 처리 → 다음 홉 결정
→ 새로운 L2 Frame 구성 → Forwarding
```

Routing은 경로 결정, Forwarding은 결정된 경로를 이용한 실제 패킷 전달이다. 목적지에 가장 긴 Prefix가 일치하는 경로를 우선한다(Longest Prefix Match).

라우팅 테이블 예시(주소 치환):

```text
C 192.0.2.0/24 is directly connected, FastEthernet0/0
C 198.51.100.0/24 is directly connected, FastEthernet0/1
```

C는 Connected Route를 뜻한다. 실제 IOS 버전에 따라 인터페이스 자체의 Local Route(L)도 표시될 수 있다.

### 실습 중 다룬 통신 실패

- 첫 ping의 timeout: ARP를 통해 Gateway나 목적지의 MAC 주소를 알아내는 동안 초기 패킷이 지연·실패할 수 있다. 첫 timeout만으로 원인을 확정하지 않는다.
- 외부 주소 ping 실패: 당시 R1의 직접 연결 경로 외에 해당 목적지 경로가 없었다. 기록된 오류는 Destination host unreachable. 출발 장비와 Gateway에서 주소·경로를 확인한다.

목적지에 대한 경로가 없는 경우 패킷을 전달하지 못할 수 있으며 ICMP 오류를 반환할 수도 있다. Default Route, Static Routing, Dynamic Routing은 직접 연결되지 않은 네트워크로 경로를 확장할 때 사용한다.

## 10. AWS Route Table과 연결

| 구분 | GNS3 | AWS VPC |
| --- | --- | --- |
| 경로 조회 | show ip route | Subnet에 연결된 Route Table |
| 목적지 | Prefix | Destination |
| 전달 대상 | Next Hop / Interface | Target |
| 내부 경로 | Connected Route | local Route |
| 기본 경로 | 0.0.0.0/0 | 0.0.0.0/0 |

AWS에서의 개념 예시:

| Destination | Target | 의미 |
| --- | --- | --- |
| VPC CIDR | local | VPC 내부 통신 |
| 0.0.0.0/0 | IGW | 인터넷 직접 경로 |
| 0.0.0.0/0 | NAT Gateway | Private EC2의 외부 통신 경로 예시 |

IGW 경로와 NAT 경로는 서로 다른 서브넷의 라우팅 테이블 예시다. Public Subnet은 Internet Gateway로 향하는 직접 경로가 있는 서브넷이다. IPv4 인터넷 직접 통신에는 공인 주소와 보안 규칙 등의 조건도 필요하다. NAT Gateway는 패키지 업데이트, 외부 API 호출 등에 사용하며 Private EC2의 신규 외부 인바운드 연결을 공개하는 기능은 아니다.

## 11. VMware Workstation 및 VMnet

VMware Workstation의 Virtual Network Editor에서 가상 네트워크를 구성한다.

| VMnet | 일반 구성 | 연결 방식 |
| --- | --- | --- |
| VMnet0 | Bridged | VM을 실제 LAN에 연결 |
| VMnet1 | Host-only | Host와 VM의 내부망 |
| VMnet8 | NAT | Host의 NAT를 이용한 외부 통신 |
| VMnet2 | 사용자 지정 | 당시 Host-only 내부망으로 추가 |

이 번호는 일반 기본값과 당시 수업 구성이며 변경 가능하다. Host-only 네트워크는 별도 라우팅을 설정하지 않은 경우 외부망에 직접 연결되지 않는다.

**당시 설정 기록:** VMnet1·2를 별도 내부망으로 구성하고 VMnet8을 NAT 네트워크로 사용했다. DHCP를 꺼서 VM에 IP를 직접 설정하는 준비를 했다. Windows의 `ipconfig`에서 가상 어댑터의 주소를 확인했다. Bridged VMnet은 별도 Host Adapter가 표시되지 않을 수 있다.

### Host OS, Guest OS 및 Hypervisor

| 용어 | 의미 |
| --- | --- |
| Physical Resources | CPU, RAM, Disk, NIC 등 물리 자원 |
| Kernel | 운영체제 핵심, 자원 관리 및 시스템 호출 처리 |
| Host OS | 물리 호스트의 운영체제 |
| Guest OS | VM 안에서 동작하는 운영체제 |
| Hypervisor | VM의 가상 자원 및 실행을 관리하는 계층 |

Type 1은 하드웨어 중심 가상화(ESXi, Hyper-V), Type 2는 호스트 OS 위에서 실행되는 방식(Workstation, VirtualBox). KVM은 Linux 커널 기반 가상화 기능으로 QEMU와 함께 사용된다. VM마다 Guest OS 커널이 존재한다.

## 12. 로그, 모니터링 및 시각화

라우터 인터페이스 상태가 바뀔 때 표시되는 Cisco 메시지도 운영 로그의 예다.

```text
%LINK-3-UPDOWN
%LINEPROTO-5-UPDOWN
```

| Severity | 의미 |
| ---: | --- |
| 0 | Emergency |
| 1 | Alert |
| 2 | Critical |
| 3 | Error |
| 4 | Warning |
| 5 | Notification |
| 6 | Informational |
| 7 | Debugging |

숫자가 낮을수록 높은 심각도를 나타낸다.

| 개념 / 도구 | 역할 |
| --- | --- |
| Log | 발생한 이벤트의 기록 |
| Metric | CPU, 트래픽, 오류율 등 수치 상태 |
| Monitoring | 시스템 상태의 지속적 관찰 |
| Prometheus | 메트릭 수집·저장·조회 |
| Grafana | 대시보드와 시각화 |
| Logstash | 로그 수집·가공 |
| Elasticsearch | 로그 저장·검색 |
| Kibana | 로그 조회 및 시각화 |
| Kafka | 분산 이벤트 스트리밍 |

```text
Metric source → Prometheus → Grafana
Log source → Logstash → Elasticsearch → Kibana
Producer → Kafka Topic → Consumer
```

**ELK Stack:** Elasticsearch, Logstash, Kibana의 조합으로 로그 수집·가공·저장·검색·시각화에 사용한다. Prometheus와 Grafana 조합은 주로 메트릭 중심의 상태 관찰에 활용한다.

위 도구는 첫 네트워크 실습에서 나온 로그를 운영 관점으로 연결해 살펴본 개념이며, 당일 해당 플랫폼을 구축했다는 기록은 아니다.

## 참고 자료

- [RFC 791 - IPv4](https://datatracker.ietf.org/doc/rfc791/), [RFC 8200 - IPv6](https://datatracker.ietf.org/doc/rfc8200/)
- [RFC 7348 - VXLAN](https://datatracker.ietf.org/doc/rfc7348/), [RFC 9293 - TCP](https://datatracker.ietf.org/doc/rfc9293/), [RFC 768 - UDP](https://datatracker.ietf.org/doc/rfc768/)
- [RFC 9110 - HTTP Semantics](https://datatracker.ietf.org/doc/rfc9110/)
- [Wireshark User's Guide](https://www.wireshark.org/docs/wsug_html_chunked/), [GNS3 Documentation](https://docs.gns3.com/)
- [AWS VPC Route Tables](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Route_Tables.html), [AWS Subnet sizing](https://docs.aws.amazon.com/vpc/latest/userguide/subnet-sizing.html)
