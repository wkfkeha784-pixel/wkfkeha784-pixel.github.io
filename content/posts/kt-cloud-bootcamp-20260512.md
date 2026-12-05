---
title: "05.12 - 네트워크, 클라우드 및 가상화 기초"
date: 2026-12-03
lastmod: 2026-12-05
draft: false
record_period: "학습일 2026.05.12"
description: "네트워크 주소 체계와 DHCP, 클라우드 서비스 모델, VM·컨테이너, 자동화 및 AWS VPC 패킷 흐름을 공부한 첫날의 학습기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 1주차"]
record_type: "daily"
study_date: "2026-05-12"
tags: ["KT Cloud Bootcamp", "Network", "Cloud", "Virtualization", "AWS"]
---

부트캠프 첫날에는 네트워크 주소 체계부터 클라우드 서비스 모델, 가상화, 컨테이너, 자동화, AWS VPC까지 기본 개념을 넓게 공부했다. 아래 명령과 주소 계산은 개념을 확인하기 위한 복습 예시이며, 당시 실행 결과를 기록한 것은 아니다.

[부트캠프 1주차 학습기록](../kt-cloud-bootcamp-week-01/) · [전체 목차](../kt-cloud-bootcamp/)

참고 자료에는 학습 이후 복습 과정에서 확인한 공식 문서도 포함했다.

## 네트워크의 기본 구성

**Network**: 장비가 데이터를 주고받도록 연결된 구조. PC, 서버, 스위치, 라우터 등으로 구성.

### LAN과 WAN

| 구분 | 의미 | 예시 |
| --- | --- | --- |
| LAN (Local Area Network) | 제한된 지역의 네트워크 | 집, 사무실 |
| WAN (Wide Area Network) | 멀리 떨어진 네트워크 연결 | 본사–지사 전용망, 인터넷 |

WAN은 반드시 공중 인터넷을 의미하지 않는다.

```text
PC ────┐
Server ─┼─ Switch ─ Router ─ WAN ─ Router ─ Switch ─ PC
Printer─┘
     HQ LAN                              Branch LAN
```

| 장비 | 역할 | 판단 기준 |
| --- | --- | --- |
| Hub | 들어온 신호를 다른 포트로 전달 | 목적지 구분 없이 전달 |
| Switch | 같은 네트워크 구간에서 프레임 전달 | MAC 주소 |
| Router | 서로 다른 IP 네트워크 사이에서 패킷 전달 | 목적지 IP와 라우팅 정보 |

**Switch 전달 기준:** 학습한 MAC 주소. 목적지 MAC을 아직 학습하지 못했거나 브로드캐스트인 경우 같은 VLAN의 해당 포트들로 전달할 수 있다.

### NIC와 Protocol

- **NIC (Network Interface Card)**: 네트워크 연결 인터페이스. 물리 NIC, VM의 vNIC, AWS EC2의 ENI(Elastic Network Interface).
- **Protocol**: 장비와 프로그램이 데이터를 주고받기 위한 형식과 절차의 규칙.

| 프로토콜 | 용도 |
| --- | --- |
| IP | 패킷 주소 지정 및 네트워크 간 전달 |
| TCP | 연결 기반의 신뢰성 있는 데이터 전달 |
| UDP | 연결 설정 없이 데이터그램 전달 |
| HTTP / HTTPS | 웹 요청과 응답 |
| DNS | 도메인 이름을 주소 등으로 조회 |
| SSH | 암호화된 원격 서버 접속 |

**TCP/IP:** 인터넷의 표준 프로토콜 묶음. 공통 표준으로 서로 다른 벤더의 장비 간 호환성을 확보한다.

### Linux 네트워크 상태 확인

Linux 서버 또는 VM의 셸에서 `iproute2`가 설치된 상태로 실행하는 복습용 조회 명령이다. 네트워크 설정을 변경하지 않는다.

```bash {class="copy-code"}
ip link
ip addr
ip route
```

| 명령 | 확인 대상 |
| --- | --- |
| `ip link` | 인터페이스 이름, 관리 상태, 링크 상태, MAC 주소 |
| `ip addr` | 인터페이스에 할당된 IP 주소와 prefix |
| `ip route` | 연결된 네트워크, 다음 홉, 기본 경로 |

인터페이스 이름은 `eth0`, `ens160`, `enp0s3` 등 환경마다 다르다. 관리 상태가 UP이어도 물리 링크가 연결되어 있거나 IP 주소가 설정되어 있다고 단정할 수 없다. 먼저 링크와 주소를 확인한 뒤 경로를 확인한다.

물리 Ethernet 인터페이스의 속도·duplex·링크 상태는 `ethtool`이 설치된 경우 `ethtool <인터페이스명>`으로 추가 조회할 수 있다. 꺾쇠 안은 실제 이름으로 바꾼다. 가상 NIC나 드라이버에 따라 제공되는 정보는 다르다.

*복습용 명령 예시. 실제 출력은 실행 환경에 따라 달라진다.*

## IP 주소와 MAC 주소

| 구분 | IP | MAC |
| --- | --- | --- |
| 의미 | 네트워크 계층의 논리 주소 | 데이터 링크 계층의 주소 |
| 계층 | L3 | L2 |
| 사용 목적 | 목적지 네트워크 및 호스트 식별 | 로컬 링크에서 프레임 전달 |
| 변경 | 네트워크 설정에 따라 변경 가능 | 인터페이스에 할당되며 변경·가상화 가능 |

- MAC 주소는 물리 NIC뿐 아니라 VM의 가상 인터페이스에도 할당된다.
- 같은 서브넷: 일반적인 직접 연결 경로에서는 목적지의 MAC 주소로 로컬 링크에서 전달한다.
- 다른 서브넷: 라우팅 결과에 따라 다음 홉 라우터의 MAC 주소로 프레임을 전달한다. NAT가 없는 일반 라우팅에서는 IP 패킷의 목적지 IP를 유지하면서 링크마다 프레임의 MAC 주소가 달라진다.

### IPv4와 IPv6

IPv4는 8비트 단위(Octet) 네 묶음으로 구성하며 각 값은 0~255. IPv6는 16진수와 콜론으로 표현한다.

| 구분 | IPv4 | IPv6 |
| --- | --- | --- |
| 주소 길이 | 32bit | 128bit |
| 표기 예시 | 192.0.2.10 | 2001:db8::10 |
| 주소 공간 | 2^32 (약 43억 개) | 2^128 |

### 공인 IP, 사설 IP 및 NAT

**사설 IPv4 (RFC 1918):** 내부 네트워크에서 사용하며 공용 인터넷에서 직접 라우팅되지 않는 주소.

| 사설 주소 대역 | Prefix |
| --- | --- |
| 10.0.0.0~10.255.255.255 | /8 |
| 172.16.0.0~172.31.255.255 | /12 |
| 192.168.0.0~192.168.255.255 | /16 |

| 개념 | 역할 |
| --- | --- |
| NAT (Network Address Translation) | 패킷의 IP 주소 변환. 사설 IPv4의 인터넷 접속 등에 활용 |
| DNS (Domain Name System) | 도메인 이름에 대응하는 IP 주소 등 조회 |
| `ping` | ICMP Echo 요청·응답을 이용한 도달 가능성 확인 |

> [!WARNING]
> 방화벽에서 ICMP를 차단할 수 있으므로 ping 실패만으로 서비스 장애를 판단하지 않는다. DNS 이름 해석, 경로, 서비스 포트와 응답을 구분해 확인한다.

## Subnet, Subnet Mask 및 CIDR

- **Subnet:** IP 네트워크를 나눈 구역. 주소 할당, 라우팅, 접근 제어에 활용.
- **Subnet Mask:** 네트워크와 호스트 부분을 구분하는 기준.
- **CIDR (Classless Inter-Domain Routing):** 네트워크 prefix 길이를 `/숫자`로 표기.

### 계산 예시 — `192.0.2.10/24`

Subnet Mask = `255.255.255.0` (네트워크 24bit / 호스트 8bit).

```text
Subnet Mask (binary)
11111111.11111111.11111111 | 00000000
       Network 24bit     | Host 8bit
```

| Prefix | Subnet Mask | 전체 주소 수 |
| --- | --- | ---: |
| /8 | 255.0.0.0 | 16,777,216 |
| /16 | 255.255.0.0 | 65,536 |
| /24 | 255.255.255.0 | 256 |
| /32 | 255.255.255.255 | 1 |

**일반 IPv4 /24 LAN의 주소 계산:** 2^8 = 256개, 네트워크·브로드캐스트 주소 제외 시 254개.

| 항목 | 예시 |
| --- | --- |
| Network Address | 192.0.2.0/24 |
| Host Address | 192.0.2.1~192.0.2.254 |
| Broadcast Address | 192.0.2.255 |
| Default Gateway 예시 | 192.0.2.1 |

*문서화용 주소 예시(RFC 5737).*

| /24 기준 | 예약 주소 | 할당 가능 주소 |
| --- | ---: | ---: |
| 일반 IPv4 LAN | 2 | 254 |
| 일반 AWS IPv4 서브넷 | 5 (앞의 네 주소와 마지막 주소) | 251 |

**같은 IP 주소라도 prefix에 따라 네트워크 판정이 달라진다.** 예를 들어 두 주소 `10.10.10.10`, `10.10.20.20`에 같은 prefix를 적용해 보자.

| Prefix | 첫 번째 주소의 네트워크 | 두 번째 주소의 네트워크 | 판정 |
| --- | --- | --- | --- |
| /16 | 10.10.0.0/16 | 10.10.0.0/16 | 같은 네트워크 |
| /24 | 10.10.10.0/24 | 10.10.20.0/24 | 다른 네트워크 |

주소만 보고 같은 네트워크인지 판단할 수 없다. IPv4 주소와 서브넷 마스크의 비트 AND 연산으로 네트워크 주소를 구한다. 위 표는 사설 주소를 사용한 계산 예시다.

### Default Gateway

Default Gateway는 목적지로 가는 더 구체적인 경로가 없을 때 사용하는 기본 경로의 다음 홉이다.

PC의 주소가 `192.0.2.10/24`라고 가정하면 `192.0.2.20`은 같은 네트워크의 주소다. 반면 `198.51.100.20`은 다른 네트워크에 속한다.

![같은 서브넷에서는 목적지 PC의 MAC으로 전달하고, 다른 서브넷에서는 Gateway의 MAC으로 전달한 뒤 라우터가 서버의 MAC으로 새 프레임을 전송한다. NAT 없는 라우팅에서 목적지 IP는 유지된다.](../../images/kt-cloud-bootcamp-20260512/ipv4-next-hop.svg)

*개념도: 일반 Ethernet IPv4 직접 연결 경로와 단일 라우터를 경유하는 경로를 비교한다. 라우터에 목적지 네트워크가 직접 연결되어 있고 NAT가 없는 경우이며, MAC 표기는 실제 측정값이 아닌 인터페이스의 역할이다.*

**점검:** IP Address → Subnet Mask → Gateway → Routing Table. 주소가 정상이어도 마스크와 경로 설정이 잘못되면 통신이 실패할 수 있다.

라우팅 테이블에 여러 목적지 prefix가 일치하면 일반적으로 가장 구체적인 경로(Longest Prefix Match)를 선택한다. Linux에서 특정 목적지의 경로와 이웃 정보를 확인하는 복습용 명령은 다음과 같다.

```bash {class="copy-code"}
ip route get 198.51.100.20
ip neigh show
```

`ip route get`은 실제 패킷을 보내지 않고 커널이 선택한 경로를 조회한다. `via`는 다음 홉, `dev`는 출력 인터페이스, `src`는 선택된 출발지 주소를 뜻한다(출력 항목은 경로에 따라 다름). `ip neigh show`는 이웃 캐시를 확인한다. 문서화용 목적지에 대한 경로 조회이며 통신 성공을 검증하는 명령은 아니다.

## Static IP, Dynamic IP 및 DHCP

| 구분 | Static IP | Dynamic IP |
| --- | --- | --- |
| 설정 | 직접 고정 설정 | DHCP를 통한 자동 할당 |
| 장점 | 주소를 예측하고 관리하기 쉬움 | 많은 장비의 설정을 자동화 |
| 주의점 | 중복 IP, 잘못된 Gateway/DNS | DHCP 서버 상태, 임대 기간 |
| 활용 | 고정 주소가 필요한 서버·장비 | PC, 모바일, VM 등 |

고정 주소가 필요해도 수동 설정이 필수는 아니다. DHCP 예약 또는 클라우드에서 관리하는 고정 주소를 활용할 수 있다.

### DHCP 동작 과정

**DHCP (Dynamic Host Configuration Protocol):** 네트워크 설정 자동 할당 프로토콜.

| 할당 정보 | 역할 |
| --- | --- |
| IP Address | 인터페이스의 논리 주소 |
| Subnet Mask | 네트워크 범위 구분 |
| Default Gateway | 다른 네트워크 연결 |
| DNS Server | 이름 조회 |
| Lease Time | 주소 임대 기간 |

**DORA:** 신규 IPv4 주소 할당의 대표적인 네 단계.

![DHCP DORA: Client에서 Discover와 Request, Server에서 Offer와 ACK](../../images/kt-cloud-bootcamp-20260512/dhcp-dora.svg)

*개념도*

| 단계 | 동작 |
| --- | --- |
| Discover | 클라이언트가 DHCP 서버를 찾는다. |
| Offer | 서버가 사용 가능한 IP 및 설정을 제안한다. |
| Request | 클라이언트가 제안된 주소의 사용을 요청한다. |
| ACK | 서버가 주소 할당을 승인한다. |

- **Broadcast (브로드캐스트):** 같은 브로드캐스트 도메인에 전달. 초기 DHCP Discover와 일반적인 ARP Request에서 사용한다.
- **Unicast (유니캐스트):** 특정 수신자에게 전달. DHCP 응답은 클라이언트 상태와 플래그 등에 따라 브로드캐스트 또는 유니캐스트를 사용할 수 있다.
- **Binding / Lease:** 서버가 주소, 클라이언트 식별 정보, 임대 기간을 관리한다. 임대 갱신이 가능하다.
- **ARP (Address Resolution Protocol, 에이알피):** 로컬 링크에서 다음 홉 IPv4 주소에 대응하는 MAC 주소를 알아낸다.

일반적인 Ethernet IPv4 환경에서는 ARP Request를 브로드캐스트하고 대상 호스트가 Reply를 반환한다. 같은 링크의 목적지와 통신할 때는 목적지 IP를, 다른 네트워크로 보낼 때는 라우팅이 지정한 다음 홉 IP를 조회한다. IPv6는 ARP 대신 Neighbor Discovery를 사용한다.

**주소 충돌 확인:** DHCP 등으로 주소를 받은 호스트는 사용 전에 ARP Probe로 충돌을 확인할 수 있다. RFC 5227의 Probe는 송신자 IPv4를 `0.0.0.0`으로 두고 후보 주소를 조회한다. ARP Announcement는 선택한 주소를 알리고 이웃 캐시 갱신을 유도하는 동작으로, Probe와 구별한다. 응답이 없다는 사실만으로 주소 충돌이 영구적으로 없다고 보장할 수는 없다.

**장애 점검:** IP가 할당되지 않았다면 인터페이스·DHCP 연결 상태를 먼저 확인한다. IP가 있어도 prefix, Gateway, DNS가 잘못되면 외부 통신에 실패할 수 있다. VM의 NAT 네트워크나 클라우드 VM도 자동 주소 설정을 활용한다.

## API, SSH 및 ESP

### API

**API (Application Programming Interface, 에이피아이):** 프로그램 간 기능·데이터 접근 인터페이스.

```text
Client / CLI / Console → API Request → Service
Client / CLI / Console ← API Response ← Service
```

- **Console / CLI (Command Line Interface) / SDK (Software Development Kit):** 클라우드 서비스 API를 활용하여 리소스를 관리한다.
- **REST (Representational State Transfer, 레스트):** 자원과 표현, 일관된 인터페이스 등을 중심으로 설계하는 아키텍처 스타일. HTTP API에서 널리 활용하지만 모든 HTTP API가 REST 방식인 것은 아니다.
- **자동화:** 반복적인 리소스 생성·관리 작업을 API 호출로 수행한다.

| HTTP Method | 역할의 예 |
| --- | --- |
| GET | 인스턴스 목록 조회 |
| POST | 인스턴스 생성 요청 |
| PUT | 지정한 자원의 상태 교체 |
| DELETE | 지정한 자원의 삭제 요청 |

실제 URI와 지원 동작은 서비스의 API 계약을 확인해야 한다. 아래 흐름은 개념 설명이지 실제 API 호출 결과가 아니다.

**인증(Authentication)**은 요청 주체의 신원을 확인하는 과정이고, **인가(Authorization)**는 해당 주체가 요청한 작업을 수행할 권한이 있는지 판단하는 과정이다. 예를 들어 클라우드 API는 서명이나 토큰 등으로 요청 주체를 확인한 뒤 권한 정책을 평가할 수 있다.

| HTTP 상태 코드 | 의미 | 확인할 항목 |
| --- | --- | --- |
| 200 / 201 | 성공 / 자원 생성 성공 | 응답 데이터와 생성 상태 |
| 400 | 잘못된 요청 | 필수 입력 및 요청 형식 |
| 401 | 유효한 인증 정보 부족 | 자격 증명, 토큰 만료 등 |
| 403 | 서버가 요청 수행을 거부 | 권한 정책, 접근 제한 등 |
| 404 | 대상 자원을 찾을 수 없거나 존재 공개를 거부 | URI, 자원 식별자, 접근 조건 |
| 429 | 요청 빈도 제한 | 서비스 한도, Retry-After가 있으면 해당 지시 |
| 500 | 서버 내부 오류 | 응답 메시지 및 서버 로그 |

401과 403은 구분해서 확인한다. 403이 항상 인증 성공을 의미하는 것은 아니며, 실제 원인은 서비스 오류 코드와 정책을 함께 확인한다. 변경 요청의 재시도는 중복 생성 등의 영향을 고려해 API의 멱등성·재시도 규칙을 먼저 확인한다.

> [!WARNING]
> 비밀 API 키, 액세스 토큰, 서명용 비밀 키는 GitHub·공개 문서·로그에 노출하지 않는다. 필요한 권한만 부여하고, 이미 노출된 자격 증명은 폐기하거나 교체한다.

**HTTP와 HTTPS:** HTTP(Hypertext Transfer Protocol)는 웹 요청과 응답을 위한 프로토콜이다. HTTPS는 TLS(Transport Layer Security)로 통신을 보호하며, 일반적인 인증서 기반 연결에서는 서버 신원 검증과 전송 데이터의 기밀성·무결성을 제공한다. 기본 포트는 HTTP 80, HTTPS 443이다. 실제 서비스 포트 및 전송 방식은 구성에 따라 다르다.

### SSH

SSH(Secure Shell, 에스에스에이치)는 원격 시스템에 안전하게 접속하고 명령을 실행하는 프로토콜이다. 기본 포트는 TCP 22다.

```bash
ssh user@server-ip
```

*접속 명령 예시. 클라이언트에서 실행하며 계정과 서버 주소를 실제 허가된 접속 대상에 맞게 바꾼다. 자동 복사 대상은 아니다.*

| 항목 | 확인 내용 |
| --- | --- |
| 접속 대상 | 서버 주소, 계정, 포트 |
| 네트워크 | 접근 권한 및 연결 경로 |
| 사용자 인증 | 비밀번호 또는 등록된 공개키 등 |
| 서버 인증 | 호스트 키 지문 확인 |
| Telnet과 차이 | 일반 Telnet은 비암호화, SSH는 암호화 |

공개키 인증은 서버가 사용자의 공개키를 신뢰하고, 클라이언트가 대응하는 개인키를 보유했음을 암호학적으로 증명하는 방식이다. 개인키 자체를 서버에 전송하는 방식이 아니다. 서버의 호스트 키는 접속하려는 서버의 신원을 확인하는 용도로, 사용자 인증 키와 구별한다.

| 접속 오류의 예 | 우선 확인할 범위 |
| --- | --- |
| Connection timed out | 라우팅, 보안 규칙, 방화벽, 연결 상태 |
| Connection refused | 서비스 실행 및 Listen 포트, 명시적 연결 거부 |
| Permission denied | 사용자명, 인증 방식, 키 및 서버 인증 정책 |

오류 메시지는 원인 범위를 좁히는 단서이지 원인을 확정하는 증거가 아니다.

> [!WARNING]
> 개인키를 외부에 공개하거나 서버에 복사해 두지 않는다. 호스트 키가 변경됐다는 경고는 신뢰할 수 있는 경로로 새 지문을 확인한 뒤 처리한다. 인터넷에 관리용 SSH 포트를 불필요하게 전체 공개하지 말고 허가된 관리망이나 접속 경로로 제한한다.

SSH는 관리 접속용이며 HTTP는 웹서비스 통신용이다. 이후 Bastion Host와 Private Subnet을 학습할 때 이러한 관리 접속 경로와 접근 제어가 연결된다.

### ESP

ESP(Encapsulating Security Payload, 이에스피)는 IPsec(Internet Protocol Security)에서 패킷을 보호하는 프로토콜이다. 보안 연결 설정인 SA(Security Association)에 따라 기밀성, 무결성, 데이터 출처 인증 및 재전송 공격 방지 등을 제공할 수 있다.

| 구분 | 보호 대상 |
| --- | --- |
| ESP Transport Mode | 원래 IP 헤더 뒤 상위 계층 데이터 등 |
| ESP Tunnel Mode | 새 IP 헤더 안에 캡슐화된 원래 IP 패킷 |
| AH (Authentication Header) | 데이터 출처 인증·무결성 보호(변하지 않거나 예측 가능한 IP 헤더 필드 포함), 암호화 없음 |

**기밀성**은 내용을 알 수 없도록 보호하고, **무결성**은 변조 여부를 검증한다. 두 역할은 서로 다르다. ESP의 실제 보호 기능은 선택된 SA에 따라 달라지며, 터널 모드에서도 외부 라우팅에 필요한 새 IP 헤더까지 암호화되는 것은 아니다.

Transport Mode는 호스트 간 보호, Tunnel Mode는 네트워크 간 IPsec VPN 등에 활용할 수 있다. 첫날에는 VPN의 세부 설정이 아니라 패킷 보호 범위의 차이를 이해하는 수준으로 정리한다.

## 클라우드의 종류

**Cloud:** 컴퓨팅, 네트워크, 스토리지 등의 자원을 서비스로 제공. 물리 장비를 직접 구매·설치하는 방식과 구분된다.

| 구분 | 의미 | 대표 예시 |
| --- | --- | --- |
| Public Cloud | 클라우드 사업자가 제공하는 자원을 이용 | AWS, Azure, KT Cloud |
| Private Cloud | 특정 조직 전용으로 구성된 클라우드 환경 | 조직 내부 OpenStack |
| Multi Cloud | 여러 클라우드를 함께 사용하는 구성 | AWS와 Azure 병행 |

| 구성 | 장점 | 고려사항 |
| --- | --- | --- |
| Public Cloud | 빠른 자원 생성, 초기 구매 부담 감소 | 서비스 비용·사업자 의존성 |
| Private Cloud | 내부 규정 및 통제 요구 대응 | 플랫폼 운영 부담 |
| Multi Cloud | 서비스별 장점 활용, 의존성 완화 | 네트워크·권한·비용·관측 관리 복잡도 |

Multi Cloud가 자동으로 비용 절감이나 장애 분산을 보장하지는 않는다. **Hybrid Cloud**는 서로 구분되는 클라우드 환경을 연결해 사용하는 구성(예: Public + Private Cloud).

### 서비스 제공 주체

| 용어 | 역할 |
| --- | --- |
| ISP (Internet Service Provider) | 인터넷 연결 제공 |
| CSP (Cloud Service Provider) | 클라우드 서비스 제공 |
| MSP (Managed Service Provider) | 계약 범위의 인프라·서비스 운영 지원 |

## IaaS, PaaS, SaaS

**구분 기준:** 서비스 제공 범위와 사용자의 관리 책임.

| 구분 | 제공 범위 | 사용자 관리 범위의 예 | 서비스 예시 |
| --- | --- | --- | --- |
| IaaS (Infrastructure as a Service) | 컴퓨팅·네트워크·스토리지 | OS, 패키지, 애플리케이션, 설정 | EC2, KT Cloud VM |
| PaaS (Platform as a Service) | 애플리케이션 실행·배포 환경 | 애플리케이션 코드, 데이터, 설정 | Elastic Beanstalk, Heroku |
| SaaS (Software as a Service) | 완성된 소프트웨어 | 사용자 계정, 데이터, 사용 설정 | Gmail, Notion |

- IaaS: VM 생성 후 OS 설정과 애플리케이션 배포는 별도.
- PaaS: 실행 플랫폼 관리 부담 감소, 코드·배포에 집중.
- SaaS: 완성된 서비스 사용.

구체적인 책임 범위는 서비스별로 다르다.

## 물리 서버, VM 및 Hypervisor

- **Physical Server:** 물리 장비 위에서 OS·애플리케이션 직접 실행. 서비스별 별도 장비 구매 시 자원 효율 저하 가능.
- **VM (Virtual Machine):** 가상 CPU, 메모리, 디스크, 네트워크를 할당받아 독립된 컴퓨터처럼 동작. Guest OS 실행.
- **Hypervisor:** 물리 자원 가상화 및 VM 실행 관리. VMware ESXi, KVM, Hyper-V 등.

```text
┌──────────────┬──────────────┐
│ Application  │ Application  │
│ Guest OS     │ Guest OS     │
│ vCPU/RAM/Disk│ vCPU/RAM/Disk│
├──────────────┴──────────────┤
│          Hypervisor         │
├─────────────────────────────┤
│   Physical CPU/RAM/Storage  │
└─────────────────────────────┘
```

**가상 자원:** vCPU, vMemory, vDisk, vNIC. 물리 자원 공유에 따른 할당·성능 및 가상화 Overhead 고려.

| Hypervisor | 구조 | 예시 |
| --- | --- | --- |
| Type 1 | 하드웨어에서 실행 | VMware ESXi |
| Type 2 | 호스트 OS 위에서 실행 | VMware Workstation, VirtualBox |

KVM은 Linux 커널의 가상화 기능을 활용하며 QEMU 등과 함께 VM을 구성할 수 있다. 위 도식은 단순화한 구조다.

## VM과 Container

**Container:** 애플리케이션과 실행 환경을 격리. Linux 컨테이너는 호스트 커널을 공유하며 별도 Guest OS 커널을 실행하지 않는다.

![VM별 Guest OS와 호스트 커널을 공유하는 컨테이너 비교](../../images/kt-cloud-bootcamp-20260512/vm-container.svg)

*개념도*

| 구분 | VM | Container |
| --- | --- | --- |
| 격리 단위 | 가상 하드웨어·운영체제 | 프로세스·애플리케이션 실행 환경 |
| 커널 | VM별 Guest OS 커널 | 호스트 커널 공유 |
| 실행 부담 | 별도 OS 실행에 따른 부담 | 상대적으로 가벼움 |
| 주요 기술 | VMware, KVM | Docker |
| 활용 | 독립된 서버 환경 | 일관된 애플리케이션 배포 |

- VM 위에서 컨테이너를 실행할 수도 있다.
- **Image:** 애플리케이션과 실행에 필요한 파일을 포함하는 배포 단위.
- **Container:** 이미지에서 생성된 실행 환경. 호스트 커널 공유에 따른 격리·권한 관리 필요.
- **Docker:** 이미지 생성, 컨테이너 실행·관리.
- **Kubernetes:** 여러 노드의 컨테이너화된 애플리케이션 배치, 상태 유지, 확장 관리.

## Ansible 및 Kolla-Ansible

**Ansible:** 서버 설정, 패키지 설치, 애플리케이션 배포 자동화 도구. 반복 수동 설정에 따른 누락과 서버 간 상태 불일치를 줄인다.

```text
관리 노드
  ├─ 서버 A : 패키지 및 설정
  ├─ 서버 B : 패키지 및 설정
  └─ 서버 C : 패키지 및 설정
```

| 개념 | 역할 |
| --- | --- |
| Inventory | 관리 대상 목록 |
| Playbook | 작업을 YAML로 정의한 파일 |
| Control Node | Ansible 실행 및 제어 |
| Managed Node | 관리 대상 서버 |
| Agentless | 대상 서버에 상시 Ansible 에이전트 불필요 |

Linux에서는 일반적으로 SSH로 접속하며 많은 모듈이 Python 환경을 요구한다. **멱등성(Idempotency)**은 원하는 상태에 도달한 후 반복 실행 시 불필요한 변경이 생기지 않는 성질이다. 모든 명령과 Playbook이 자동으로 이를 보장하지는 않는다.

### Kolla-Ansible과 OpenStack

- **OpenStack:** 컴퓨팅, 네트워크, 이미지, 인증 등 클라우드 서비스를 조합하는 오픈소스 플랫폼.
- **Kolla:** OpenStack 서비스 컨테이너화.
- **Kolla-Ansible:** Ansible을 통해 여러 노드에 컨테이너 기반 OpenStack 구성·배포 자동화.

| 주요 서비스 | 역할 |
| --- | --- |
| Nova | 컴퓨팅·인스턴스 관리 |
| Neutron | 네트워크 관리 |
| Keystone | 인증 및 서비스 접근 관리 |
| Glance | VM 이미지 관리 |
| Horizon | 웹 관리 화면 |

## AWS VPC와 패킷 전달

AWS는 물리 네트워크 장비 대신 가상 네트워크 구성 요소를 설정한다.

| 범위 | 역할 |
| --- | --- |
| Region | 지리적 서비스 지역 |
| AZ (Availability Zone) | Region 내 장애 격리 구역 |
| VPC (Virtual Private Cloud) | Region 내 가상 네트워크 |
| Subnet | 특정 AZ에 속하는 VPC 주소 구역 |
| EC2 Instance | 네트워크에 연결되는 컴퓨팅 자원 |

| 구성 요소 | 역할 |
| --- | --- |
| VPC | 논리적으로 분리된 가상 네트워크 |
| Subnet | VPC 내부 주소 영역 |
| Route Table | 목적지별 패킷 전달 경로 결정 |
| Internet Gateway (IGW) | VPC와 인터넷 연결 |
| NAT Gateway | Private 서버의 외부 통신에 필요한 주소 변환 |
| Security Group (SG) | 네트워크 인터페이스 수준의 접근 제어 |
| Network ACL (NACL) | Subnet 수준의 접근 제어 |

### Public Subnet과 Private Subnet의 통신 경로

다음은 인터넷 연결이 필요한 IPv4 EC2와 AZ 단위 Public NAT Gateway를 사용하는 기본 구성이다. VPC Endpoint나 별도의 사설 연결을 이용하는 경우에는 다른 경로를 선택할 수 있다. Public Subnet은 Internet Gateway로 향하는 직접 경로가 있는 서브넷을 의미하며, 해당 서브넷의 모든 EC2가 자동으로 인터넷에 공개되는 것은 아니다.

| 구성 | IPv4 인터넷 연결 조건 |
| --- | --- |
| Public EC2 | IGW 경로, 공인 IPv4 또는 Elastic IP, 허용된 보안 규칙 |
| Private EC2 | NAT Gateway로 향하는 기본 경로, 허용된 보안 규칙 |
| AZ 단위 Public NAT Gateway | Public Subnet에 배치, Elastic IP 및 IGW 경로 |

![Public EC2는 IGW로 직접 연결하고 Private EC2는 Public NAT Gateway를 경유](../../images/kt-cloud-bootcamp-20260512/vpc-internet.svg)

*개념도*

**Route Table 예시** — Public/Private Subnet별 별도 연결.

| Route Table | Destination | Target |
| --- | --- | --- |
| Public | VPC CIDR | local |
| Public | 0.0.0.0/0 | Internet Gateway |
| Private | VPC CIDR | local |
| Private | 0.0.0.0/0 | NAT Gateway |

- `local`: VPC 내부 통신.
- `0.0.0.0/0`: IPv4 기본 경로.
- Public NAT Gateway: Private EC2가 시작한 외부 연결의 응답은 전달하지만, 인터넷에서 Private EC2로 신규 연결을 시작하도록 공개하지 않는다.
- 실제로 해당 Subnet에 연결된 Route Table을 확인해야 한다. 더 구체적인 목적지 경로가 기본 경로보다 우선할 수 있다.

### Route Table과 보안 규칙

라우팅은 전달 경로, 접근 제어는 허용 여부를 결정한다.

| 구분 | Security Group | Network ACL |
| --- | --- | --- |
| 적용 범위 | 네트워크 인터페이스 | Subnet |
| 연결 상태 | Stateful | Stateless |
| 응답 | 허용 연결의 응답 별도 규칙 불필요 | 양방향 규칙 각각 평가 |
| 규칙 | 허용 | 허용·거부 |

예를 들어 EC2가 외부 HTTPS 서버에 연결할 때, Security Group의 outbound 규칙이 요청을 허용하면 연결 추적에 의해 해당 응답이 허용된다. 반면 NACL은 상태를 추적하지 않으므로 요청 방향의 TCP 443과 응답 방향에서 사용되는 임시 포트(Ephemeral Port)를 각각 고려해야 한다. 임시 포트 범위는 클라이언트 운영체제와 NAT 등 경로의 구성에 따라 달라진다.

**EC2에서 인터넷으로 접속하지 못할 때 — 복습용 점검 순서**

| 단계 | 확인할 사항 |
| --- | --- |
| 1. 인스턴스·주소 | 실행 상태, 상태 검사, 인터페이스와 IP 설정 |
| 2. 서브넷·경로 | Public이면 IGW 경로 및 공인 IPv4, Private이면 NAT Gateway 경로 |
| 3. NAT·IGW | AZ 단위 Public NAT Gateway의 Available 상태, Elastic IP, Public Subnet의 IGW 경로 및 VPC의 IGW 연결 |
| 4. 접근 제어 | EC2의 SG outbound, 경로상 관련 Subnet의 NACL 양방향 및 응답 포트 |
| 5. OS·DNS·대상 서비스 | OS 라우팅·방화벽, 이름 해석, 목적지의 포트·응답 여부 |

한 단계씩 확인해 실패 지점을 좁힌다. DNS 이름 해석 실패와 TCP 연결 실패는 구분해야 한다. AmazonProvidedDNS(Route 53 Resolver)로 향하는 DNS 요청은 일반 SG/NACL 규칙으로 차단할 수 없다는 점도 일반 외부 DNS 서버와 구별한다.

> [!NOTE]
> NAT Gateway 자체에 ping을 보내 응답이 없다는 이유만으로 장애를 판단하지 않는다. 허가된 테스트 대상과 실제 필요한 프로토콜로 연결을 확인한다.

### SSH 접속 오류 점검 예시

외부 관리 PC에서 Public EC2로 직접 SSH 접속하는 경우다. Private EC2는 별도로 허가된 관리 접속 경로가 필요하다.

1. EC2 실행 상태와 상태 검사, 접속 대상 공인 IPv4 또는 Elastic IP를 확인한다.
2. 연결된 Subnet의 Route Table과 Internet Gateway 연결을 확인한다.
3. SG inbound가 허가된 관리자 출발지의 SSH 포트를 허용하는지, NACL의 요청과 응답 방향이 허용되는지 확인한다.
4. 접속 가능한 관리 경로가 있다면 서버 내부 SSH 서비스의 Listen 상태 및 OS 방화벽을 확인한다.
5. 연결 이후 인증 오류가 발생한다면 AMI에 맞는 사용자명, 공개키 인증과 서버 로그를 확인한다.

공인 주소만 있다고 접속이 보장되는 것은 아니다. 반대로 Private EC2에서 NAT Gateway를 통해 인터넷에 접속할 수 있다고 해서 인터넷에서 SSH 연결을 시작할 수 있는 것도 아니다. 장애를 해결하기 위해 접근 제어를 무조건 전체 허용으로 변경하지 않는다.

이후 AWS 실습에서 다루는 Bastion Host는 관리 접속 경로, Load Balancer는 서비스 트래픽 진입 경로, NAT Gateway는 외부로 나가는 통신 경로로 연결된다. 이 내용은 첫날의 개념과 후속 실습을 연결하는 설명이다.

### Packet, Queue 및 병목

| 개념 | 의미 |
| --- | --- |
| Packet | 출발지·목적지 정보 등을 포함하는 전송 단위 |
| Queue | 처리 대기 공간 |
| FIFO (First In First Out) | 먼저 들어온 데이터부터 처리 |
| Queueing | 대기열 관리 |
| Bottleneck | 특정 구간의 처리량 부족으로 지연·손실 발생 가능 |

단순 FIFO에서는 지연에 민감한 트래픽도 다른 트래픽 뒤에서 대기할 수 있다.

```text
Packet 수신 → 처리·경로 결정 → Output Queue → 전송
```

*개념도: ACL, NAT, Routing, Queue의 역할을 이해하기 위한 단순화된 흐름이며 AWS 내부 구현 순서를 나타내지 않는다.*

## 복습할 내용

첫날의 개념은 서로 독립적인 용어가 아니다. 네트워크는 서버 통신의 기반이고, 가상화는 클라우드의 컴퓨팅 자원을 제공하는 기반이며, 자동화는 여러 서버와 플랫폼의 운영을 연결한다. AWS VPC에서는 주소 체계와 라우팅, 접근 제어가 함께 적용된다.

| 복습 질문 | 설명할 수 있어야 하는 핵심 |
| --- | --- |
| IP와 MAC은 각각 어디에서 사용되는가? | L3 목적지와 L2 다음 홉의 차이 |
| /24 네트워크의 예약 주소는 어떻게 구하는가? | prefix 계산, 네트워크·브로드캐스트, AWS 예약 주소와의 차이 |
| DHCP가 제공하는 정보는 무엇인가? | 주소, 마스크, Gateway, DNS, 임대 기간 |
| IaaS와 PaaS의 차이는 무엇인가? | 제공 범위와 사용자 관리 책임 |
| VM과 Container의 차이는 무엇인가? | Guest OS 커널과 호스트 커널 공유 |
| Ansible과 Kolla-Ansible의 역할은 무엇인가? | 서버 자동화와 OpenStack 배포 자동화 |
| Private EC2의 인터넷 연결 조건은 무엇인가? | 라우팅, NAT·IGW, SG/NACL, OS·DNS |
| 외부 SSH 접속과 outbound 인터넷 연결은 왜 다른가? | 연결 시작 방향과 허용된 관리 경로 |

다음 학습에서는 이 주소와 통신 개념을 OSI 7계층, TCP/UDP, 포트, Subnetting 등으로 구체화한다.

## 참고 자료

- IETF: [RFC 1918 - 사설 IPv4 주소](https://datatracker.ietf.org/doc/rfc1918/), [RFC 5737 - 문서화용 IPv4 주소](https://datatracker.ietf.org/doc/rfc5737/), [RFC 2131 - DHCP](https://datatracker.ietf.org/doc/rfc2131/), [RFC 4303 - ESP](https://datatracker.ietf.org/doc/rfc4303/)
- AWS: [Subnet CIDR blocks](https://docs.aws.amazon.com/vpc/latest/userguide/subnet-sizing.html), [Internet Gateway](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html), [NAT gateways](https://docs.aws.amazon.com/us_us/vpc/latest/userguide/vpc-nat-gateway.html), [VPC 보안](https://docs.aws.amazon.com/vpc/latest/userguide/infrastructure-security.html)
- [Docker - Container 개념](https://docs.docker.com/learn/content/what-is-a-container/)
- [Ansible - 기본 개념](https://docs.ansible.com/projects/ansible/latest/getting_started/basic_concepts.html), [Ansible 설치 및 관리 노드](https://docs.ansible.com/projects/ansible-core/devel/installation_guide/intro_installation.html)
- [OpenStack - Kolla-Ansible 배포 가이드](https://docs.openstack.org/project-deploy-guide/kolla-ansible/2026.1/quickstart.html)
- IETF: [RFC 4632 - CIDR](https://www.rfc-editor.org/info/rfc4632/), [RFC 826 - ARP](https://www.rfc-editor.org/rfc/rfc826.html), [RFC 5227 - IPv4 주소 충돌 감지](https://www.rfc-editor.org/rfc/rfc5227.html)
- Linux 매뉴얼: [ip(8)](https://man7.org/linux/man-pages/man8/ip.8.html), [ip-route(8)](https://www.man7.org/linux/man-pages/man8/ip-route.8.html), [ip-neighbour(8)](https://www.man7.org/linux/man-pages/man8/ip-neighbour.8.html), [ethtool(8)](https://man7.org/linux/man-pages/man8/ethtool.8.html)
- IETF: [RFC 9110 - HTTP 의미와 상태 코드](https://www.rfc-editor.org/rfc/rfc9110.html), [RFC 6585 - HTTP 429](https://www.rfc-editor.org/rfc/rfc6585.html), [RFC 4302 - AH](https://www.rfc-editor.org/rfc/rfc4302.html)
- [OpenSSH - ssh(1)](https://man.openbsd.org/ssh), [AWS EC2 - 보안 그룹 규칙 예시](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/security-group-rules-reference.html)
- AWS: [Route Table 구성](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Route_Tables.html), [NAT Gateway 장애 점검](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-troubleshooting.html), [Custom NACL과 임시 포트](https://docs.aws.amazon.com/vpc/latest/userguide/custom-network-acl.html), [EC2 Linux 연결 문제 해결](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/TroubleshootingInstancesConnecting.html), [Amazon DNS 개념](https://docs.aws.amazon.com/kr_ko/vpc/latest/userguide/AmazonDNS-concepts.html)
