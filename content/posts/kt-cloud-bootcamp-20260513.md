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

**Header(헤더)**는 데이터 전달에 필요한 제어 정보다. **Payload(페이로드)**는 해당 계층에서 운반하는 데이터다. IP Payload에는 TCP나 UDP 헤더와 그 상위 데이터가 들어갈 수 있다.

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
| TTL (Time To Live, 티티엘) / Hop Limit | 전달 과정에서 감소하여 무한 순환 방지 |
| Protocol / Next Header | 다음 프로토콜 또는 헤더 식별 |
| Header Checksum | IPv4 헤더의 오류 검출 |
| Fragmentation | IPv4 Identification·Flags·Fragment Offset, IPv6 Fragment 확장 헤더 |

IPv4의 IHL(Internet Header Length)은 32bit 단위로 헤더 길이를 나타낸다. IHL이 5이면 20Byte다. IPv6의 기본 헤더는 40Byte이며, 추가 기능은 확장 헤더를 사용할 수 있다. 따라서 IPv6 패킷의 전체 헤더가 항상 40Byte라는 뜻은 아니다.

**MTU (Maximum Transmission Unit, 엠티유)**는 링크에서 전달할 수 있는 네트워크 계층 패킷의 최대 크기다. 일반적인 Ethernet IP MTU는 1500Byte지만 환경에 따라 다르다. 경로에서 가장 작은 MTU가 Path MTU를 결정한다.

| 상황 | 처리 |
| --- | --- |
| IPv4 패킷이 다음 링크 MTU보다 크고 DF=0 | 필요한 경우 IPv4 단편화 가능 |
| IPv4 패킷이 다음 링크 MTU보다 크고 DF=1 | 폐기, ICMP Fragmentation Needed 응답 |
| IPv6 패킷이 다음 링크 MTU보다 큼 | 폐기, ICMPv6 Packet Too Big 응답 |

DF(Don't Fragment)는 IPv4 단편화 금지 플래그다. IPv6 라우터는 단편화하지 않으며 필요한 단편화는 송신자가 수행한다. PMTUD(Path MTU Discovery)는 경로에서 허용되는 패킷 크기를 파악하는 방법이다.

> [!WARNING]
> 작은 ping이나 TCP 연결은 성공하지만 큰 데이터 전송이 멈춘다면 MTU 불일치나 필요한 ICMP 오류 메시지의 차단 여부도 확인한다. 이 증상만으로 원인을 확정하거나 모든 방화벽 규칙을 해제하지 않는다.

IPv4와 IPv6는 주소 체계뿐 아니라 헤더 구조도 다르므로 Dual Stack, Tunneling, Translation 등의 전환 기술이 필요할 수 있다.

## 2. Underlay, Overlay 및 VXLAN

| 용어 | 의미 |
| --- | --- |
| Underlay | 실제 패킷을 전달하는 기반 IP 네트워크 |
| Overlay | 기반 네트워크 위에 구성한 논리적 네트워크 |
| Multi Tenancy | 여러 사용자·조직이 기반 자원을 공유하면서 논리적으로 분리 |
| VXLAN (Virtual Extensible LAN, 브이엑스랜) | Ethernet Frame을 UDP/IP로 캡슐화하는 Overlay 기술 |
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

송신 VTEP는 원래 Ethernet Frame에 VNI를 포함한 VXLAN 헤더와 외부 UDP/IP 헤더를 붙인다. Underlay는 외부 IP 주소를 기준으로 전달하고, 수신 VTEP는 해당 VNI의 논리 네트워크로 프레임을 전달한다. VXLAN의 기본 UDP 목적지 포트는 4789이며 구현에 따라 다른 값이 설정될 수 있다.

**MTU 계산 예시:** 내부 IPv4 패킷 1500Byte를 VLAN 태그가 없는 Ethernet 및 옵션 없는 외부 IPv4 VXLAN으로 운반한다면, 외부 IP 패킷에는 내부 Ethernet 헤더 14Byte, VXLAN 8Byte, UDP 8Byte, 외부 IPv4 헤더 20Byte가 추가된다. 내부 FCS를 제외하는 조건에서 외부 IP MTU는 최소 1550Byte가 필요하다. 외부 IPv6, 추가 태그나 옵션 등을 사용하면 오버헤드가 달라진다. 이는 복습용 계산이며 당시 VXLAN 구축 실측값이 아니다.

VXLAN 자체가 암호화를 제공하는 것은 아니다. VNI만으로 접근 제어나 보안 정책 전체가 충족되지는 않는다. 이후 OpenStack Neutron 및 Kubernetes CNI(Container Network Interface)의 네트워크 구조를 이해할 때 연결되는 개념이다.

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

PDU(Protocol Data Unit, 피디유)는 각 계층에서 처리하는 데이터 단위다. 암기 순서: 응표세전네데물. TCP/IP 모델에서는 응용·전송·인터넷·링크 계층으로 묶어 이해할 수 있으며, OSI의 5~7계층 기능이 실제 구현에서 반드시 분리되어 있는 것은 아니다.

### 캡슐화와 역캡슐화

![TCP 기반 애플리케이션 데이터에 TCP, IP, Ethernet 헤더가 추가되는 과정](../../images/kt-cloud-bootcamp-20260513/encapsulation.svg)

- 송신: Encapsulation(캡슐화). 하위 계층의 헤더를 추가하며 전송 단위를 구성.
- 수신: Decapsulation(역캡슐화). 각 계층이 해당 헤더를 처리해 상위 계층에 데이터를 전달.
- Ethernet에는 오류 검출용 FCS(Frame Check Sequence) Trailer도 포함된다. 실제 캡처에는 NIC나 캡처 방식에 따라 FCS가 보이지 않을 수 있다.

계층별 Payload는 상대적인 개념이다. 예를 들어 TCP Segment 전체가 IP의 Payload가 되고 IP Packet은 Ethernet Frame의 Payload가 된다. TCP의 체크섬과 Ethernet FCS는 검증 대상 범위가 서로 다르다.

인터넷 뱅킹의 송금 요청을 예로 들면 애플리케이션 요청 → 보안 통신 및 데이터 표현 → 전송 → IP 경로 → 로컬 링크 → 물리 신호의 기능으로 나누어 이해할 수 있다. 로그인 세션과 TLS의 실제 구현을 OSI의 특정 단일 계층에 고정해 해석하지 않는다.

### 계층별 장애 점검

| 범위 | 확인 대상 |
| --- | --- |
| L1 / L2 | 링크 상태, VLAN, MAC, ARP |
| L3 | IP, Subnet, Gateway, Routing Table |
| L4 | 포트, TCP 연결, 접근 제어 |
| L7 | HTTP 응답, 애플리케이션 로그 |

장애 분석은 아래 계층부터 순차적으로 범위를 좁히는 방법이 유용하다. 다만 HTTP 오류가 확인된 경우처럼 이미 상위 계층의 증거가 있다면 해당 범위부터 조사할 수도 있다. DNS 문제와 IP 연결 문제도 구분한다.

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

IP는 통신 인터페이스의 주소, Port는 전송 계층 통신 종단을 구분한다. TCP 연결은 출발지 IP·Port와 목적지 IP·Port로 구별할 수 있으며, 패킷 흐름을 분류할 때는 전송 프로토콜을 더한 5-tuple을 흔히 사용한다.

IANA의 포트 등록 범위는 실제 운영체제의 임시 포트 할당 정책이나 서비스의 현재 Listen 상태를 보장하지 않는다. 예를 들어 80번 포트가 열려 있어도 실제 프로토콜과 응답은 별도로 확인해야 한다.

> [!WARNING]
> SSH나 DB 관리 포트를 인터넷 전체에 불필요하게 공개하지 않는다. 클라우드에서는 Security Group과 서버 방화벽, 서비스 Listen 주소를 함께 확인하고 허가된 출발지 및 필요한 포트만 허용한다.

| 구분 | TCP | UDP |
| --- | --- | --- |
| 연결 | 연결 기반 | 비연결 |
| 데이터 | Byte Stream | Datagram |
| 순서·재전송 | 순서 보장, 손실 시 재전송 | 자체 보장 없음 |
| 제어 | 흐름·혼잡 제어 | 기본 UDP 자체에는 없음 |
| 활용 | HTTP/1.1·2, SSH, 파일 전송 | DNS, 음성·영상, 게임 등 |

TCP(Transmission Control Protocol, 티씨피)는 바이트 스트림을 제공하며, 애플리케이션 메시지 경계를 자체적으로 보존하지 않는다. UDP(User Datagram Protocol, 유디피)는 개별 데이터그램 단위로 전달하지만 전달·순서·재전송을 자체 보장하지 않는다.

UDP가 항상 TCP보다 빠르다는 의미는 아니다. 애플리케이션이나 상위 프로토콜(예: QUIC)이 신뢰성·혼잡 제어 등을 별도로 구현할 수 있다.

### TCP 3-Way Handshake

![클라이언트와 서버의 SYN, SYN ACK, ACK 및 HTTP 요청 응답 흐름](../../images/kt-cloud-bootcamp-20260513/tcp-http.svg)

| 단계 | 방향 | 의미 |
| --- | --- | --- |
| SYN | Client → Server | 초기 Sequence Number 전달 |
| SYN, ACK | Server → Client | 클라이언트 SYN 확인, 서버 초기 번호 전달 |
| ACK | Client → Server | 서버 SYN 확인 |

SYN은 Sequence Number를 동기화하는 플래그다. ACK(Acknowledgment)는 수신 확인에 사용하며 ACK 번호는 다음에 기대하는 순서 번호를 나타낸다. SYN과 FIN은 각각 순서 번호 공간 1개를 사용하며, 데이터 없는 ACK만으로는 순서 번호가 증가하지 않는다.

다음 표는 실제 캡처 값이 아닌 단순한 복습 예시다. 양쪽 초기 순서 번호를 각각 1000과 5000으로 가정하고 SYN에 데이터가 없는 일반적인 연결 시작을 나타낸다.

| 방향 / 플래그 | Seq | Ack |
| --- | ---: | ---: |
| Client → Server / SYN | 1000 | - |
| Server → Client / SYN, ACK | 5000 | 1001 |
| Client → Server / ACK | 1001 | 5001 |

TCP 연결이 성립했다는 사실은 HTTP 요청이 성공했다는 뜻과 다르다. 이후 실제 요청과 응답을 확인해야 한다. 정상 연결 종료에는 FIN과 ACK가 사용되며, RST는 연결의 거부나 비정상적인 종료 등에 사용될 수 있다. 다음 Wireshark 실습에서 이 연결 흐름을 패킷별로 확인한다.

## 5. Wireshark HTTP/TCP 패킷 분석

**실습 기록:** 웹 통신의 TCP 연결 생성, HTTP GET, HTTP/1.1 200 OK, favicon 요청 및 연결 종료 흐름을 확인했다.

### Display Filter

```text
tcp.port == 80
```

TCP 출발지 또는 목적지 포트가 80인 패킷을 표시한다. 80번 포트만으로 HTTP임을 보장하지 않으며 다른 포트에서 동작하는 HTTP는 이 필터에 포함되지 않는다.

| 구분 | Capture Filter | Display Filter |
| --- | --- | --- |
| 적용 위치 | 캡처 시작 전 Capture Options | 패킷 목록 위 표시 필터 입력창 |
| 예시 | `tcp port 80` | `tcp.port == 80` |
| 효과 | 조건에 맞는 패킷만 수집 | 수집한 패킷 중 표시 대상만 선택 |

캡처 필터로 제외한 패킷은 해당 캡처 파일에서 복구할 수 없다. ARP나 ICMP까지 함께 분석할 필요가 있다면 수집 조건을 먼저 검토한다.

| 추가 복습용 Display Filter | 확인 대상 |
| --- | --- |
| `tcp.flags.syn == 1 && tcp.flags.ack == 0` | 초기 SYN |
| `tcp.flags.syn == 1 && tcp.flags.ack == 1` | SYN, ACK |
| `http.request` | HTTP로 해석된 요청 |
| `http.response.code == 200` | HTTP 200 응답 |

위 추가 필터는 당시 사용했다고 확인된 명령이 아니라 복습용이다. 특정 TCP 패킷에서 Follow → TCP Stream을 선택하면 양방향 바이트 스트림을 한 흐름으로 살펴볼 수 있다.

> [!WARNING]
> 패킷은 직접 관리하거나 허가받은 실습 환경에서만 수집한다. 공개 기록에 실제 주소, 인증 헤더, 쿠키, 세션 토큰, 개인 데이터가 포함되지 않도록 확인한다. 평문 HTTP 분석을 위해 운영 서비스의 TLS를 해제하지 않는다.

### 패킷 분석 항목

원본 학습 메모의 임시 포트와 HTTP 포트를 유지하고, IP 주소는 RFC 5737 문서 설명용 주소로 치환했다. 아래는 당시 기록을 바탕으로 재구성한 연결 흐름이며 원시 캡처 출력은 아니다.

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
| Seq | 세그먼트의 첫 데이터 바이트 순서 번호(SYN 등 제어 플래그 예외) |
| Ack | 다음에 기대하는 순서 번호 |
| Win | 수신 측이 알리는 수신 윈도우; 스케일 적용 여부 확인 |
| Len | TCP Payload 길이 |
| MSS | 수신할 수 있다고 알리는 최대 TCP 데이터 길이(헤더 제외) |
| WS | SYN 교환에서 협상하는 Window Scale 옵션 |

Wireshark는 TCP 순서 번호를 기본적으로 상대값으로 표시할 수 있다. 당시 메모의 Seq·Ack 값도 표시 설정에 따라 실제 헤더의 절대값과 다를 수 있다. 원본 캡처 파일이 없어 당시 상대 번호 및 Window Scale 설정은 다시 확인하지 못했다.

### HTTP 응답 관찰

```http
HTTP/1.1 200 OK
Content-Type: text/html; charset=UTF-8
Content-Length: 46
```

당시 학습 메모에서 확인한 응답 패킷의 주요 관찰값이다. 주소와 MAC은 생략하고 분석에 필요한 값만 남겼다.

| 항목 | 메모에 기록된 값 | 해석 |
| --- | --- | --- |
| Request in frame | 92718 | 대응하는 HTTP 요청 프레임 |
| 응답 Frame | 92750 | 응답을 분석한 프레임 번호 |
| Frame length | 404Byte on wire / captured | 기록된 프레임 길이와 캡처 길이 |
| TCP Source / Destination Port | 80 → 49849 | 서버에서 클라이언트로 돌아오는 방향 |
| TCP Seq / Ack | 1 / 476 | 당시 Wireshark에 표시된 순서 번호 |
| TCP Len | 350Byte | TCP 세그먼트의 데이터 길이 |
| HTTP Content-Length | 46Byte | 이 GET 응답의 본문 길이 |
| Time since request | 40.583300ms | 캡처에서 요청과 대응 응답 사이의 시간 |

404Byte와 350Byte의 차이는 54Byte다. Ethernet 14Byte, 옵션 없는 IPv4 20Byte, 옵션 없는 TCP 20Byte의 합과 일치하지만 실제 헤더 길이 및 FCS 포함 여부는 원시 프레임을 다시 확인해야 한다. TCP 데이터 길이 350Byte와 HTTP 본문 길이 46Byte는 같은 값일 필요가 없다. HTTP 헤더와 데이터가 TCP 스트림으로 운반되며 하나의 HTTP 메시지가 여러 세그먼트에 나뉠 수도 있기 때문이다.

200 OK는 해당 HTTP 요청이 성공했음을 나타낸다. 웹서비스 전체가 정상이라는 뜻은 아니다. Content-Type은 데이터 형식과 인코딩 정보를 전달한다. 메모에 기록된 약 40.58ms는 캡처 위치에서 관찰한 요청·응답 간격이지 서버 내부 처리 시간만을 측정한 값은 아니다.

복습 시 연결 자체가 성립하지 않는 경우에는 SYN/SYN-ACK/RST 및 재전송 여부를, 연결은 성립했지만 응답이 느린 경우에는 HTTP 요청·응답 간격과 서버 로그 등을 확인한다. 캡처에 특정 패킷이 없다는 사실만으로 실제 통신에서 그 패킷이 존재하지 않았다고 단정하지 않는다.

평문 HTTP는 패킷에서 HTML 내용 등을 확인할 수 있지만, HTTPS의 암호화된 응용 데이터는 일반 캡처만으로 읽을 수 없다.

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

일반적인 IPv4 LAN은 네트워크·브로드캐스트 주소를 제외하며, 일반 AWS IPv4 서브넷은 첫 네 주소와 마지막 주소를 예약한다. 이 표의 계산 범위는 위 Prefix에 한정한다. /31 점대점 링크와 /32 호스트 경로 등에 일반 LAN의 차감 공식을 그대로 적용하지 않는다.

AWS의 일반 IPv4 서브넷에서 허용되는 Prefix 범위는 /16~ /28이다. AWS VPC는 일반적인 IP 브로드캐스트를 지원하지 않지만 마지막 주소도 예약한다. BYOIP(Bring Your Own IP)에는 별도의 주소 사용 조건이 있으므로 여기서는 일반 서브넷을 기준으로 계산한다.

### 계산 예시 1 — /24를 4등분

설명용 주소를 기준으로 2bit를 빌려 /26으로 분할한다.

1. 동일 크기의 서브넷 네 개가 필요하므로 2² = 4, 기존 /24에 2bit를 더한다.
2. /26의 남은 호스트 비트는 6bit이며 한 블록은 2⁶ = 64개 주소다.
3. 마지막 옥텟의 마스크는 192(128+64)이므로 블록 경계는 256 - 192 = 64 단위로 증가한다.
4. 각 블록의 첫 주소는 Network, 마지막 주소는 Broadcast이며 일반 LAN에서는 사이의 62개 주소를 할당할 수 있다.

![192.0.2.0/24를 64개 주소 단위의 네 /26 서브넷으로 나눈 그림](../../images/kt-cloud-bootcamp-20260513/subnetting.svg)

| Network | 일반 호스트 범위(끝 옥텟) | Broadcast |
| --- | --- | --- |
| 192.0.2.0/26 | 1~62 | .63 |
| 192.0.2.64/26 | 65~126 | .127 |
| 192.0.2.128/26 | 129~190 | .191 |
| 192.0.2.192/26 | 193~254 | .255 |

### 계산 예시 2 — 네 서브넷, 각각 20개 이상 할당

이번 문제는 전체 /24를 정확히 네 등분하는 것이 아니라 네 개 이상의 할당 가능 블록 중 각 블록에 최소 20개 주소를 할당하는 조건이다.

| 조건 | 계산 | 판단 |
| --- | --- | --- |
| 서브넷 개수 | 2^(새 Prefix - 24) ≥ 4 | Prefix가 /26 이상 |
| 일반 LAN 호스트 | 2^(32 - Prefix) - 2 ≥ 20 | Prefix가 /27 이하 |
| 일반 AWS 할당 주소 | 2^(32 - Prefix) - 5 ≥ 20 | Prefix가 /27 이하 |

/28은 전체 16개 주소뿐이므로 부족하다. /26과 /27 모두 조건에 맞지만 주소 낭비를 줄이는 최소 동일 크기 블록은 /27이다. /24 안에 /27을 최대 8개 만들 수 있으므로 앞의 네 블록을 쓰면 128개 주소를 미할당 상태로 남길 수 있다. 반면 네 /26을 쓰면 전체 /24를 사용한다.

| /27 예시 | 전체 범위(끝 옥텟) | 일반 호스트 |
| --- | --- | --- |
| 192.0.2.0/27 | 0~31 | 1~30 |
| 192.0.2.32/27 | 32~63 | 33~62 |
| 192.0.2.64/27 | 64~95 | 65~94 |
| 192.0.2.96/27 | 96~127 | 97~126 |

**AWS 예약 주소 예시:** 첫 /27의 주소 범위가 .0~.31이라면 .0(Network), .1(VPC Router), .2(DNS 관련 예약), .3(향후 사용 예약), .31(마지막 예약 주소)을 제외한 .4~.30의 27개를 할당할 수 있다. 문서용 주소를 이용한 산술 예시이며 실제 AWS VPC를 생성한 결과가 아니다.

**설계 기준:** 필요한 서브넷 개수와 각 서브넷의 호스트 수를 함께 검토한다. AWS에서는 예약 주소, ENI(Elastic Network Interface) 등 자원을 위한 추가 주소와 향후 확장까지 고려한다. 서로 겹치는 서브넷을 배정하지 않도록 블록 경계와 상위 CIDR 포함 여부를 확인한다.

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

**혼동 주의:** GNS3 VPCS는 AWS VPC(Virtual Private Cloud)와 다른 개념이다. VPCS는 IP 설정, ping, trace 등 기본 연결 검증에 쓰는 경량 노드이며 일반 Linux 서버처럼 모든 명령을 실행할 수 있는 환경은 아니다.

복습용 구성 순서는 다음과 같다.

1. GNS3 프로젝트에 라우터 R1, Ethernet 스위치 2대와 VPCS 노드 4대를 배치한다.
2. 왼쪽 LAN을 R1 f0/0에, 오른쪽 LAN을 f0/1에 연결하고 장비를 시작한다.
3. R1의 Console에서 IOS 설정을 하고 PC1·PC3의 Console에서는 각각 VPCS 주소와 게이트웨이를 설정한다.
4. 인터페이스와 경로를 확인한 뒤 양쪽 링크에서 캡처를 시작하고 ICMP 통신을 비교한다.

라우터 모델·이미지에 따라 인터페이스 이름과 사용할 수 있는 명령이 달라질 수 있다. 아래 예시는 당시 학습 구성의 FastEthernet 인터페이스를 기준으로 한다.

## 8. GNS3 라우터 인터페이스 설정

당시 기록의 라우터 1대, 스위치 2대, PC 4대 구성을 재현하기 위한 개념도. 실제 사설 주소는 문서화용 예시 주소로 치환했다.

![두 서브넷을 R1 라우터의 FastEthernet 인터페이스로 연결한 GNS3 토폴로지](../../images/kt-cloud-bootcamp-20260513/gns3-routing.svg)

| 장비 | 인터페이스 / 주소 | Gateway |
| --- | --- | --- |
| R1 | f0/0: 192.0.2.1/24 | - |
| R1 | f0/1: 198.51.100.1/24 | - |
| PC1 | 192.0.2.11/24 | 192.0.2.1 |
| PC3 | 198.51.100.11/24 | 198.51.100.1 |

PC2, PC4는 각각 같은 LAN에 속하는 PC를 표현했다. 이 절에서는 PC1과 PC3의 통신을 중심으로 확인한다. 아래 명령은 원본 설정을 문서용 주소로 바꾼 복습용 절차이며, 이번 개편 과정에서 장비에 적용한 결과가 아니다.

> [!WARNING]
> 주소 설정과 no shutdown은 장비 상태를 변경한다. 실제 운영 장비가 아닌 격리된 실습 프로젝트의 올바른 Console인지 확인한다. 기존 프로젝트를 사용하는 경우 변경 전 주소·인터페이스 설정을 기록하고 충돌 여부를 확인한다.

### Cisco IOS 설정 예시

**실행 위치:** R1의 IOS Console. 먼저 Privileged EXEC 모드에 진입한 뒤 전역 설정 및 인터페이스 설정을 수행한다.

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
```

**설정 확인:** R1의 Privileged EXEC 모드(R1#)에서 아래 조회 명령을 실행한다. 설정 명령과 달리 다음 블록은 상태를 확인하는 용도다.

```text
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

당시 학습 노트의 인터페이스 상태 예시를 주소만 치환해 정리했다.

| Interface | IP Address | Status | Protocol |
| --- | --- | --- | --- |
| FastEthernet0/0 | 192.0.2.1 | up | up |
| FastEthernet0/1 | 198.51.100.1 | up | up |

| 상태 조합 | 우선 확인할 사항 |
| --- | --- |
| administratively down / down | 의도적으로 비활성화했는지, shutdown 설정 |
| down / down | 상대 장비 시작 여부, 연결된 포트와 링크 |
| up / down | 링크 계층 설정 및 상대 인터페이스 상태 |
| up / up | IP·마스크·게이트웨이·경로와 실제 통신 |

원본 메모의 `show interface` 예시에는 MTU 1500Byte, Ethernet II 캡슐화(ARPA), Full-duplex 100Mb/s, FIFO 큐가 기록되어 있다. 100Mb/s는 인터페이스의 속도 표시이며 실제 애플리케이션 처리량 측정값은 아니다. 오류나 드롭 카운터가 보이면 시간 간격을 두고 증가 추세를 확인한다.

당시 Dynamips의 Idle-PC 설정은 에뮬레이션의 불필요한 CPU 사용량을 줄이기 위해 다뤘다. 값은 이미지와 장비에 따라 달라질 수 있으며 QEMU VM이나 컨테이너에 동일한 설정을 적용하는 것은 아니다.

### VPCS 설정 예시

**실행 위치:** GNS3의 PC1 VPCS Console. IOS Console이나 Windows PowerShell에 입력하는 명령이 아니다.

```text
ip 192.0.2.11 255.255.255.0 192.0.2.1
show ip
```

**실행 위치:** PC3 VPCS Console. PC1과 PC3의 주소 설정을 모두 마친 뒤 통신을 확인한다.

```text
ip 198.51.100.11 255.255.255.0 198.51.100.1
show ip
```

두 PC에서 주소·마스크·게이트웨이가 위 주소표와 일치하는지 확인한다. R1의 두 인터페이스에 올바른 주소가 설정되어 있고 사용 가능한 상태라면 각 서브넷은 R1의 직접 연결 경로가 된다.

**복습용 통신 검증 순서:** PC3에서 먼저 자신의 게이트웨이인 `198.51.100.1`에 ping을 보내고, PC1 Console에서는 다음 순서로 확인한다.

```text
ping 192.0.2.1
ping 198.51.100.11
```

첫 번째 ping은 왼쪽 LAN에서 게이트웨이까지, 두 번째 ping은 라우터를 거친 PC3까지의 왕복 연결을 확인한다. 필요하면 PC3에서 PC1 방향도 확인한다. 문서용 주소는 외부 인터넷 실습에 사용하지 않는다.

## 9. Routing Table 및 패킷 전달 관찰

### 실습에서 확인한 내용

PC1에서 PC3으로 ping을 보내고 R1 양쪽 링크에서 ICMP 패킷을 비교했다. 당시 메모에는 Echo Request와 Echo Reply, 성공 응답 예시가 남아 있다.

원본 학습 노트에 기록된 VPCS 응답 예시에서 목적지 주소만 문서용 주소로 바꿨다. 원시 캡처나 재실행 출력은 아니다.

```text
84 bytes from 198.51.100.11 icmp_seq=2 ttl=63 time=31 ms
84 bytes from 198.51.100.11 icmp_seq=3 ttl=63 time=31 ms
84 bytes from 198.51.100.11 icmp_seq=4 ttl=63 time=30 ms
```

메모의 세 응답은 ICMP 왕복 통신 성공을 나타낸다. TTL 63은 수신한 응답의 남은 IPv4 TTL이고, time은 왕복 시간 표시다. 초기 TTL과 전체 요청 수를 확인하지 못했으므로 이 값만으로 전체 홉 수나 패킷 손실률, 성능을 확정하지 않는다.

복습할 때는 R1 f0/0과 Switch1 사이, R1 f0/1과 Switch2 사이의 링크에서 각각 Start capture를 시작하고, Wireshark 표시 필터에 `arp || icmp`를 입력한다. ICMP Echo Request(Type 8)와 Echo Reply(Type 0)는 Identifier와 Sequence Number 등을 비교하여 대응 관계를 확인한다.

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

C는 Connected Route를 뜻한다. 실제 IOS 버전에 따라 인터페이스 자체의 Local Route(L)도 표시될 수 있다. 이 구성에서 PC3의 목적지 주소는 오른쪽 LAN의 /24 경로에 포함되므로 R1 f0/1을 통해 전달한다. PC3가 PC1에게 응답하는 방향에서는 왼쪽 LAN의 /24 경로가 필요하다.

Longest Prefix Match는 목적지와 일치하는 경로 중 더 구체적인 Prefix를 우선하는 원리다. 예를 들어 /24와 /0이 모두 일치하면 /24가 우선한다. 같은 Prefix의 여러 후보 경로를 선택하는 기준과는 구별한다.

### 실습 중 다룬 통신 실패

- 첫 ping의 timeout: ARP를 통해 Gateway나 목적지의 MAC 주소를 알아내는 동안 초기 패킷이 지연·실패할 수 있다. 첫 timeout만으로 원인을 확정하지 않는다. ARP 요청과 응답, 이후 ICMP의 재시도 결과를 확인한다.
- 외부 주소 ping 실패: 당시 메모에는 R1의 두 직접 연결 경로만 남아 있고 해당 외부 목적지 경로가 없었다고 기록되어 있다. 오류 표시는 Destination host unreachable이었다. 원시 캡처가 없어 ICMP 오류의 발신 장비와 세부 Code는 재검증하지 못했다.

| 증상 | 먼저 확인할 범위 |
| --- | --- |
| 자신의 게이트웨이도 응답하지 않음 | PC 주소·마스크, 연결 링크, R1 인터페이스 상태, ARP |
| 양쪽 PC가 각자 게이트웨이에만 도달 | R1 경로, 양쪽 PC의 게이트웨이, 전달 및 반환 경로 |
| 요청은 반대쪽 링크에 보이나 응답 없음 | 목적지 노드 상태, 주소 및 응답 정책 |
| 외부 목적지 경로 없음 | 경로표에서 해당 목적지와 일치하는 경로·다음 홉 존재 여부 |

ICMP 오류 메시지는 원인 범위를 좁히는 단서이며 모든 실패가 같은 메시지를 반환하는 것은 아니다. 요청 timeout 역시 ICMP 필터링 등 여러 원인으로 발생할 수 있다.

목적지에 대한 경로가 없는 경우 패킷을 전달하지 못할 수 있으며 ICMP 오류를 반환할 수도 있다. Default Route, Static Routing, Dynamic Routing은 직접 연결되지 않은 네트워크로 경로를 확장할 때 사용한다. 단, 실제로 연결 가능한 다음 홉과 반환 경로가 없는 상태에서 기본 경로만 추가해도 인터넷 통신이 되는 것은 아니다.

> [!NOTE]
> 복구 검증은 문제가 확인된 설정만 수정한 뒤 인터페이스·경로를 다시 조회하고 동일한 출발지와 목적지로 통신을 재확인하는 순서로 진행한다. 이 절에서는 당시 성공 응답과 실패 기록을 설명하고 있으며 외부 연결을 새로 복구하거나 NAT를 구축한 결과는 아니다. 이후 수업에서 다루는 경로 확장과 NAT/PAT의 학습 범위와 구분한다.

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

IGW 경로와 NAT 경로는 서로 다른 서브넷의 라우팅 테이블 예시다. 서브넷은 하나의 라우팅 테이블과 연결되며 명시적으로 연결하지 않으면 VPC의 Main Route Table을 사용한다. 하나의 테이블을 여러 서브넷에서 공유할 수 있다. VPC의 기본 local 경로는 내부 통신에 사용하며, 목적지와 일치하는 경로 중 가장 긴 Prefix가 우선한다.

| 구분 | Public Subnet의 IPv4 인터넷 통신 | Private Subnet의 IPv4 인터넷 통신 예시 |
| --- | --- | --- |
| 서브넷 기본 경로 | 0.0.0.0/0 → IGW | 0.0.0.0/0 → Public NAT Gateway |
| 인스턴스 주소 | 인터넷 직접 통신 시 Public IPv4 또는 EIP 필요 | Public IPv4 불필요 |
| 외부 출구 | VPC에 연결된 Internet Gateway | IGW 경로가 있는 Public Subnet의 Public NAT Gateway |
| 신규 외부 인바운드 | 주소·경로·보안 정책에 따라 가능 | 해당 NAT 경로를 통해 시작할 수 없음 |

위 구성은 일반적인 IPv4 예시다. Public NAT Gateway에는 EIP(Elastic IP)가 연결되어야 하며 NAT Gateway 쪽 서브넷에도 IGW 경로가 필요하다. IPv6 인터넷 통신과 Private NAT Gateway의 용도는 별도로 구분한다.

경로가 있어도 통신이 반드시 성공하는 것은 아니다. Security Group의 상태 기반 규칙, Network ACL의 비상태 기반 규칙, 게스트 방화벽, DNS, 서비스의 Listen 상태를 함께 확인한다. GNS3에서 확인한 경로 선택 원리를 AWS에 연결하는 개념 설명이며 당일 AWS 리소스를 새로 생성한 결과가 아니다.

> [!NOTE]
> 인터넷 연결이 되지 않는 EC2를 점검할 때는 실제 연결된 Route Table과 Target 상태부터 확인한다. 그 뒤 주소·보안 정책·DNS·애플리케이션을 순서대로 확인한다. 진단을 위해 무조건 Public IP를 할당하거나 보안 규칙을 전체 공개하지 않는다.

## 11. VMware Workstation 및 VMnet

VMware Workstation의 Virtual Network Editor에서 가상 네트워크를 구성한다.

| VMnet | 일반 구성 | 연결 방식 |
| --- | --- | --- |
| VMnet0 | Bridged | VM을 실제 LAN에 연결 |
| VMnet1 | Host-only | Host와 VM의 내부망 |
| VMnet8 | NAT | Host의 NAT를 이용한 외부 통신 |
| VMnet2 | 사용자 지정 | 당시 Host-only 내부망으로 추가 |

이 번호는 일반 기본값과 당시 수업 구성이며 변경 가능하다. Host-only 네트워크는 별도 라우팅을 설정하지 않은 경우 외부망에 직접 연결되지 않는다.

![Bridged는 물리 LAN, Host-only는 호스트와 내부 가상 LAN, NAT는 별도 NAT 게이트웨이를 거쳐 외부망에 연결하며 호스트 가상 어댑터는 별도 종단임을 비교한 개념도](../../images/kt-cloud-bootcamp-20260513/vmnet-network.svg)

| 방식 | VM이 속한 네트워크 | 확인할 사항 |
| --- | --- | --- |
| Bridged | 호스트가 연결된 실제 LAN | 실제 LAN의 주소 정책, DHCP, 접근 제어 |
| Host-only | 지정한 VMnet의 가상 LAN | 같은 VMnet 연결 여부, 호스트 가상 어댑터 활성 여부 |
| NAT | VMware 내부의 NAT용 가상 LAN | NAT 서비스, 실제 NAT Gateway 주소, 호스트의 외부 연결 |

VMnet 번호 자체가 통신 방식을 강제하지 않는다. Virtual Network Editor의 설정과 VM의 Network Adapter 연결 대상을 함께 확인해야 한다. Bridged는 실제 LAN에 VM을 노출할 수 있으므로 허가되지 않은 네트워크에 연결하지 않는다.

**당시 설정 기록:** VMnet1·2를 별도 내부망으로 구성하고 VMnet8을 NAT 네트워크로 사용했다. DHCP를 꺼서 VM에 IP를 직접 설정하는 준비를 했다. Windows의 `ipconfig`에서 가상 어댑터의 주소를 확인했다. Bridged VMnet은 별도 Host Adapter가 표시되지 않을 수 있다.

원본 학습 노트의 설정 구조를 아래 문서 설명용 주소로 치환했다. 새로 구성한 네트워크의 실행 결과는 아니다.

| VMnet | 설명용 CIDR | 호스트 어댑터 예시 |
| --- | --- | --- |
| VMnet1 (Host-only) | 192.0.2.0/24 | 192.0.2.1 |
| VMnet2 (Host-only) | 198.51.100.0/24 | 198.51.100.1 |
| VMnet8 (NAT) | 203.0.113.0/24 | 203.0.113.1 |

호스트 가상 어댑터 주소가 NAT Gateway 주소와 같다는 보장은 없다. NAT Settings의 Gateway IP를 확인하고 VM의 기본 경로를 결정한다. Host-only 망에 외부 통신을 위한 라우터가 없다면 임의로 기본 게이트웨이를 설정할 필요도 없다. DHCP를 끈 네트워크에서 자동 주소 할당을 기대하지 말고 정적 주소 또는 별도 DHCP 서비스를 준비한다.

**복습용 확인 절차:** Windows 호스트에서 `ipconfig /all`로 가상 어댑터를 확인하고 Virtual Network Editor에서 CIDR·DHCP·NAT 설정과 대조한다. Linux 게스트를 사용하는 경우 게스트 내부에서 다음 조회 명령을 실행한다.

```bash {class="copy-code"}
ip addr
ip route
ip link
```

주소·마스크·링크 상태·기본 경로를 확인하고 필요한 경우 같은 망의 노드와 실제 설정된 게이트웨이부터 연결을 점검한다. VPN, WSL, 다른 VMnet과 CIDR이 중복되면 경로 선택이 의도와 다를 수 있다. 위 주소는 문서용이며 실환경에서는 충돌하지 않는 적절한 사설 대역을 사용한다.

### Host OS, Guest OS 및 Hypervisor

| 용어 | 의미 |
| --- | --- |
| Physical Resources | CPU, RAM, Disk, NIC 등 물리 자원 |
| Kernel | 운영체제 핵심, 자원 관리 및 시스템 호출 처리 |
| Host OS | 물리 호스트의 운영체제 |
| Guest OS | VM 안에서 동작하는 운영체제 |
| Hypervisor | VM의 가상 자원 및 실행을 관리하는 계층 |

Type 1은 하드웨어에 직접 접근하는 하이퍼바이저 구조(ESXi, Hyper-V), Type 2는 호스트 OS 위에서 실행되는 방식(Workstation, VirtualBox)으로 구분한다. Hyper-V에서는 관리용 Windows가 루트 파티션에 존재하며 일반적인 호스트 애플리케이션과 같은 구조는 아니다. 제품별 구현 차이가 있으므로 Type만으로 실제 성능을 단정하지 않는다.

KVM은 Linux 커널 기반 가상화 기능으로 QEMU와 함께 사용할 수 있다. KVM은 하드웨어 가상화 가속을 제공하고 QEMU는 VM의 장치 모델과 실행 환경을 제공한다. VM은 vCPU·vRAM·vDisk·vNIC 등을 통해 자원을 사용하며 각 게스트 OS는 자신의 커널을 실행한다. 이러한 구조는 이후 클라우드 인스턴스의 자원 할당과 VM 네트워크를 이해하는 기반이 된다.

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

숫자가 낮을수록 높은 심각도를 나타낸다. Cisco 메시지의 일반적인 구조는 `%FACILITY-SEVERITY-MNEMONIC: Message-text`다. 당시 학습 노트에는 FastEthernet0/0의 링크와 Line Protocol이 up으로 바뀌었다는 메시지가 기록되어 있다.

| 메시지 | 해석 |
| --- | --- |
| %LINK-3-UPDOWN | LINK, Severity 3, 링크 상태 변경 |
| %LINEPROTO-5-UPDOWN | LINEPROTO, Severity 5, Line Protocol 상태 변경 |

Severity 3은 Error 분류이지만 해당 메시지의 실제 상태가 up으로 변경되었다면 정상 복구나 의도한 인터페이스 활성화일 수 있다. 숫자만 보고 장애를 확정하지 않고 메시지 내용, 변경 작업, 전후 상태와 서비스 영향을 함께 판단한다.

| 개념 / 도구 | 역할 |
| --- | --- |
| Log | 발생한 이벤트의 기록 |
| Metric | CPU, 트래픽, 오류율 등 수치 상태 |
| Monitoring | 시스템 상태의 지속적 관찰 |
| Prometheus | 주로 HTTP Pull 방식으로 메트릭을 수집하고 시계열로 저장·조회 |
| Grafana | 데이터 소스를 조회하여 대시보드·시각화·알림 구성 |
| Logstash | 로그 수집·가공 |
| Elasticsearch | 문서 인덱싱·저장·검색 및 분석 |
| Kibana | 로그 조회 및 시각화 |
| Kafka | 분산 이벤트 스트리밍 |

```text
Metric source → Prometheus → Grafana
Log source → Logstash → Elasticsearch → Kibana
Producer → Kafka Topic → Consumer
```

**ELK Stack:** Elasticsearch, Logstash, Kibana의 조합으로 로그 수집·가공·저장·검색·시각화에 사용한다. Prometheus와 Grafana 조합은 주로 메트릭 중심의 상태 관찰에 활용한다. Grafana는 Prometheus 이외의 데이터 소스도 지원한다.

Prometheus는 일반적으로 대상이나 Exporter의 메트릭 엔드포인트를 조회한다. Grafana는 저장된 데이터를 조회해 표현하며, 시각화만으로 데이터 수집이 완료되는 것은 아니다. Kafka는 로그나 이벤트의 전달·보관·재처리에 활용할 수 있는 분산 이벤트 스트리밍 플랫폼이다. Topic은 Partition으로 나눌 수 있고 순서 보장은 같은 Partition 내에서 이해해야 한다. Kafka를 도입했다고 자동으로 모든 로그가 검색·시각화되는 것도 아니다.

**운영 관점의 복습:** 링크 장애를 분석한다면 먼저 장애 발생 시점과 장비·인터페이스를 식별한다. 해당 시간대의 인터페이스 상태 변경 로그와 트래픽·오류·드롭 메트릭을 비교하고 영향 범위를 좁힌다. 복구 후에는 상태·통신·메트릭을 재확인한다. 이것은 당시 다룬 로그를 운영 절차와 연결한 복습 예시다.

위 도구는 첫 네트워크 실습에서 나온 로그를 운영 관점으로 연결해 살펴본 개념이며, 당일 해당 플랫폼을 구축했다는 기록은 아니다.

**학습 결과 정리**

| 학습 주제 | 복습 기준 |
| --- | --- |
| IP·OSI·TCP | 헤더와 주소, 각 계층의 역할을 패킷에서 구분할 수 있는가 |
| Wireshark | 연결 시작·HTTP 응답·ICMP 및 표시 필터를 해석할 수 있는가 |
| Subnetting | 필요한 네트워크 수와 할당 주소 수를 함께 계산할 수 있는가 |
| GNS3·AWS | 경로 선택 및 다음 홉, 요청과 반환 경로를 설명할 수 있는가 |
| VMware·운영 | VMnet 통신 범위와 로그·메트릭의 점검 지점을 구분할 수 있는가 |

5월 13일의 핵심은 계층별 통신 이론을 Wireshark와 GNS3의 관찰 기록으로 연결한 것이다. 이후 수업에서는 이 기반 위에서 정적 라우팅, NAT/PAT 및 Linux 웹서버 실습으로 확장한다. 아래 참고자료에는 학습 이후 복습 과정에서 확인한 공식 문서도 포함했다.

## 참고 자료

- [RFC 791 - IPv4](https://datatracker.ietf.org/doc/rfc791/), [RFC 8200 - IPv6](https://datatracker.ietf.org/doc/rfc8200/)
- [RFC 7348 - VXLAN](https://datatracker.ietf.org/doc/rfc7348/), [RFC 9293 - TCP](https://datatracker.ietf.org/doc/rfc9293/), [RFC 768 - UDP](https://datatracker.ietf.org/doc/rfc768/)
- [RFC 9110 - HTTP Semantics](https://datatracker.ietf.org/doc/rfc9110/)
- [Wireshark User's Guide](https://www.wireshark.org/docs/wsug_html_chunked/), [GNS3 Documentation](https://docs.gns3.com/)
- [AWS VPC Route Tables](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Route_Tables.html), [AWS Subnet sizing](https://docs.aws.amazon.com/vpc/latest/userguide/subnet-sizing.html)
- [RFC 1191 - IPv4 Path MTU Discovery](https://www.rfc-editor.org/info/rfc1191/), [RFC 8201 - IPv6 Path MTU Discovery](https://www.rfc-editor.org/info/rfc8201/)
- [IANA - Service Name and Transport Protocol Port Number Registry](https://www.iana.org/assignments/service-names-port-numbers/service-names-port-numbers.xhtml), [AWS EC2 - 보안 그룹 규칙 예시](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/security-group-rules-reference.html)
- Wireshark: [Display Filter 작성](https://www.wireshark.org/docs/wsug_html_chunked/ChWorkBuildDisplayFilterSection.html), [Capture Filter](https://www.wireshark.org/docs/wsug_html_chunked/ChCapCaptureFilterSection.html), [TCP 상대 순서 번호](https://wiki.wireshark.org/TCP_Relative_Sequence_Numbers), [Follow Stream](https://www.wireshark.org/docs/wsug_html_chunked/ChAdvFollowStreamSection.html)
- [RFC 4632 - CIDR](https://www.rfc-editor.org/rfc/rfc4632.html), [RFC 5737 - 문서화용 IPv4 주소](https://www.rfc-editor.org/rfc/rfc5737.html)
- GNS3: [VPCS](https://docs.gns3.com/docs/emulators/vpcs), [Dynamips 및 Idle-PC](https://docs.gns3.com/docs/emulators/cisco-ios-images-for-dynamips), [Console 및 링크 캡처](https://docs.gns3.com/docs/how-to-guides/how-to-use-console-applications-with-the-web-ui)
- [Cisco IOS - IP 인터페이스 조회](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/ipaddr/command/ipaddr-cr-book/ipaddr-r1.html), [RFC 826 - ARP](https://www.rfc-editor.org/rfc/rfc826.html), [RFC 792 - ICMP](https://www.rfc-editor.org/rfc/rfc792.html), [RFC 1812 - IPv4 라우터 요구사항](https://www.rfc-editor.org/rfc/rfc1812.html)
- AWS: [Subnet Route Tables](https://docs.aws.amazon.com/vpc/latest/userguide/subnet-route-tables.html), [Route Priority](https://docs.aws.amazon.com/us_us/vpc/latest/userguide/route-tables-priority.html), [NAT Gateways](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html)
- VMware: [Networking Types](https://knowledge.broadcom.com/external/article?legacyId=1006480), [Virtual Network Editor](https://knowledge.broadcom.com/external/article?legacyId=1018697)
- [Microsoft Hyper-V Architecture](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/architecture), [QEMU System Introduction](https://www.qemu.org/docs/master/system/introduction.html)
- [RFC 5424 - Syslog](https://www.rfc-editor.org/rfc/rfc5424.html), [Cisco System Message Overview](https://www.cisco.com/c/en/us/td/docs/switches/lan/catalyst3560/software/release/12-2_25_sea/system/message/3560smg/overview.html)
- [Prometheus Overview](https://prometheus.io/docs/introduction/overview/), [Grafana Introduction](https://grafana.com/docs/grafana/latest/fundamentals/), [Elastic Stack](https://www.elastic.co/elastic-stack/), [Apache Kafka Introduction](https://kafka.apache.org/intro/)
