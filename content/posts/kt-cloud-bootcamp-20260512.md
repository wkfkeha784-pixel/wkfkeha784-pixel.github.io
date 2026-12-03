---
title: "KT Cloud 부트캠프 1주차 - 네트워크, 클라우드 및 가상화 기초"
date: 2026-12-03
draft: false
record_period: "학습일 2026.05.12"
description: "네트워크 주소 체계와 DHCP, 클라우드 서비스 모델, VM·컨테이너, 자동화 및 AWS VPC 패킷 흐름을 공부한 첫날의 학습기록."
categories: ["Learning"]
tags: ["KT Cloud Bootcamp", "Network", "Cloud", "Virtualization", "AWS"]
---

부트캠프 첫날에는 앞으로 다룰 인프라 기술의 기본 개념을 공부했다. 네트워크에서 장비가 어떻게 연결되고 주소를 받는지부터 시작해 클라우드 서비스의 종류, 서버 가상화, 컨테이너, 자동화, AWS VPC까지 범위를 넓혔다.

첫날 학습기록은 각 기술의 역할과 서로 연결되는 부분을 중심으로 정리했다.

[부트캠프 1주차 학습기록](../kt-cloud-bootcamp-week-01/) · [전체 목차](../kt-cloud-bootcamp/)

## 네트워크의 기본 구성

네트워크(Network)는 여러 장비가 데이터를 주고받을 수 있도록 연결된 구조다. 컴퓨터와 서버뿐 아니라 장비들을 연결하는 스위치, 다른 네트워크 사이에서 패킷을 전달하는 라우터도 네트워크의 구성 요소다.

### LAN과 WAN

LAN(Local Area Network)은 집이나 사무실처럼 비교적 제한된 범위의 네트워크를 뜻한다. WAN(Wide Area Network)은 떨어져 있는 네트워크를 넓은 범위에서 연결한다. 본사와 지사를 연결하는 네트워크나 인터넷이 대표적인 예다. WAN은 공중 인터넷뿐 아니라 기업 전용망으로도 구성할 수 있다.

```text
PC ────┐
Server ─┼─ Switch ─ Router ─ WAN ─ Router ─ Switch ─ PC
Printer─┘
     HQ LAN                              Branch LAN
```

스위치와 라우터의 역할도 함께 공부했다.

| 장비 | 역할 | 판단 기준 |
| --- | --- | --- |
| Hub | 들어온 신호를 다른 포트로 전달 | 목적지 구분 없이 전달 |
| Switch | 같은 네트워크 구간에서 프레임 전달 | MAC 주소 |
| Router | 서로 다른 IP 네트워크 사이에서 패킷 전달 | 목적지 IP와 라우팅 정보 |

스위치는 학습한 MAC 주소를 기준으로 프레임을 전달한다. 목적지를 아직 학습하지 못했거나 브로드캐스트인 경우에는 같은 VLAN의 해당 포트들로 전달할 수 있다.

### NIC와 Protocol

NIC(Network Interface Card)는 장비가 네트워크에 연결되는 인터페이스다. 물리 서버에는 유선 또는 무선 네트워크 인터페이스가 있고, VM에는 가상의 NIC가 있다. AWS EC2에서는 ENI(Elastic Network Interface)라는 가상 네트워크 인터페이스를 사용한다.

Protocol은 통신할 때 사용하는 데이터 형식과 절차에 대한 규칙이다. 서로 다른 장비와 프로그램이 데이터를 주고받으려면 같은 프로토콜을 이해할 수 있어야 한다.

| 프로토콜 | 용도 |
| --- | --- |
| IP | 패킷 주소 지정 및 네트워크 간 전달 |
| TCP | 연결 기반의 신뢰성 있는 데이터 전달 |
| UDP | 연결 설정 없이 데이터그램 전달 |
| HTTP / HTTPS | 웹 요청과 응답 |
| DNS | 도메인 이름을 주소 등으로 조회 |
| SSH | 암호화된 원격 서버 접속 |

서로 다른 제조사의 장비가 통신하려면 공통 표준이 필요하다. TCP/IP는 인터넷에서 사용하는 표준 프로토콜 묶음으로, 특정 벤더의 장비에 종속되지 않고 통신할 수 있는 기반이 된다.

NIC와 주소 설정을 확인하는 Linux 명령도 메모해 두었다.

```bash
ip link
ip addr
ip route
```

`ip link`는 인터페이스와 링크 상태, `ip addr`는 할당된 주소, `ip route`는 라우팅 테이블을 확인하는 명령이다. 명령어 사용 예시이며 첫날의 실제 실행 결과는 아니다.

OSI 계층과 TCP/UDP의 상세 동작은 다음 수업에서 이어서 다룬다.

## IP 주소와 MAC 주소

IP 주소와 MAC 주소는 모두 통신에 사용되지만 역할이 다르다.

| 구분 | IP | MAC |
| --- | --- | --- |
| 의미 | 네트워크 계층의 논리 주소 | 데이터 링크 계층의 주소 |
| 계층 | L3 | L2 |
| 사용 목적 | 목적지 네트워크 및 호스트 식별 | 로컬 링크에서 프레임 전달 |
| 변경 | 네트워크 설정에 따라 변경 가능 | 인터페이스에 할당되며 변경·가상화 가능 |

MAC 주소는 물리 NIC에만 있는 것이 아니다. VM의 가상 인터페이스에도 할당될 수 있다. 따라서 장비의 주소를 구분할 때 하드웨어 자체보다 통신 인터페이스와 계층을 기준으로 보는 것이 적절하다.

같은 서브넷에 있는 장비끼리 통신하는 경우에는 로컬 네트워크에서 전달할 수 있다. 다른 서브넷으로 통신할 때는 라우터 등 다음 홉을 거쳐야 한다.

### IPv4와 IPv6

IPv4는 32비트 주소를 8비트씩 네 묶음(Octet)으로 나눈다. 각 Octet이 표현할 수 있는 값은 0~255이며, 전체 주소 공간은 2의 32제곱인 약 43억 개다. IPv6는 128비트 주소 체계를 사용하고 16진수와 콜론으로 표현한다.

| 구분 | IPv4 | IPv6 |
| --- | --- | --- |
| 주소 길이 | 32bit | 128bit |
| 표기 예시 | 192.0.2.10 | 2001:db8::10 |
| 주소 공간 | 2^32 | 2^128 |

### 공인 IP, 사설 IP 및 NAT

사설 IPv4 주소는 조직이나 가정의 내부 네트워크에서 사용할 수 있지만 공용 인터넷에서 직접 라우팅되지 않는다. 대표적인 사설 주소 대역은 다음과 같다.

| 사설 주소 대역 | Prefix |
| --- | --- |
| 10.0.0.0~10.255.255.255 | /8 |
| 172.16.0.0~172.31.255.255 | /12 |
| 192.168.0.0~192.168.255.255 | /16 |

NAT(Network Address Translation)는 패킷의 IP 주소를 변환한다. 가정의 공유기나 클라우드에서 사설 IPv4를 사용하는 서버가 공용 인터넷에 접속할 때 활용되는 원리다. NAT와 포트 변환의 구체적인 차이는 이후 실습에서 다룬다.

DNS(Domain Name System)는 도메인 이름에 대응하는 IP 주소 등의 정보를 조회하는 시스템이다. `ping`은 ICMP Echo 요청과 응답을 이용해 도달 가능성을 확인한다. 다만 방화벽이 ICMP를 차단하는 경우도 있으므로 ping 실패만으로 모든 서비스가 중단됐다고 판단할 수는 없다.

## Subnet, Subnet Mask 및 CIDR

Subnet은 IP 네트워크를 더 작은 단위로 나눈 구역이다. 네트워크를 분리하면 주소 할당 범위와 라우팅, 접근 제어를 관리하기 쉬워진다.

IPv4 주소는 32비트이고, Subnet Mask는 주소 중 어느 부분이 네트워크를 나타내는지 구분하는 기준이다. CIDR(Classless Inter-Domain Routing)에서는 네트워크 부분의 비트 수를 슬래시 뒤에 표시한다.

예를 들어 `192.0.2.10/24`의 Subnet Mask는 `255.255.255.0`이다. 앞 24비트는 네트워크 부분이고 나머지 8비트는 호스트 부분이다.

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

일반적인 IPv4 /24 LAN에서는 네트워크 주소와 브로드캐스트 주소를 제외하고 254개의 호스트 주소를 사용할 수 있다.

| 항목 | 예시 |
| --- | --- |
| Network Address | 192.0.2.0/24 |
| Host Address | 192.0.2.1~192.0.2.254 |
| Broadcast Address | 192.0.2.255 |
| Default Gateway 예시 | 192.0.2.1 |

위 주소는 문서 설명용으로 예약된 예시다. 일반적인 AWS IPv4 서브넷은 앞의 네 주소와 마지막 주소를 예약하므로 /24에서는 256 - 5 = 251개를 리소스에 할당할 수 있다. 일반 LAN의 254개와 구분해야 한다.

### Default Gateway

Default Gateway는 목적지로 가는 더 구체적인 경로가 없을 때 사용하는 기본 경로의 다음 홉이다.

PC의 주소가 `192.0.2.10/24`라고 가정하면 `192.0.2.20`은 같은 네트워크의 주소다. 반면 `198.51.100.20`은 다른 네트워크에 속한다.

```text
같은 서브넷
PC (192.0.2.10) ─ Switch ─ PC (192.0.2.20)

다른 서브넷
PC (192.0.2.10) ─ Gateway ─ 다른 네트워크 ─ Server
```

이 때문에 서버에 IP를 입력할 때 주소만 확인할 것이 아니라 Subnet Mask와 Gateway도 같이 확인해야 한다. 주소가 올바르더라도 마스크나 경로 설정이 잘못되면 통신이 되지 않을 수 있다.

## Static IP, Dynamic IP 및 DHCP

IP 주소는 관리자가 직접 설정할 수도 있고 DHCP를 통해 할당받을 수도 있다.

| 구분 | Static IP | Dynamic IP |
| --- | --- | --- |
| 설정 | 직접 고정 설정 | DHCP를 통한 자동 할당 |
| 장점 | 주소를 예측하고 관리하기 쉬움 | 많은 장비의 설정을 자동화 |
| 주의점 | 중복 IP, 잘못된 Gateway/DNS | DHCP 서버 상태, 임대 기간 |
| 활용 | 고정 주소가 필요한 서버·장비 | PC, 모바일, VM 등 |

서버처럼 주소가 일정해야 하는 경우에도 반드시 운영체제에 수동 설정할 필요는 없다. DHCP 예약이나 클라우드에서 관리하는 고정 주소를 사용할 수도 있다.

### DHCP 동작 과정

DHCP(Dynamic Host Configuration Protocol)는 IP 주소뿐 아니라 Subnet Mask, Default Gateway, DNS 서버, Lease Time 등을 제공한다.

신규 IPv4 주소 할당 과정은 Discover, Offer, Request, ACK 순서로 공부했다. 각 단계의 앞 글자를 따서 DORA라고 한다.

```text
Client                         DHCP Server
   │────── Discover ───────────────→│
   │←───── Offer ───────────────────│
   │────── Request ────────────────→│
   │←───── ACK ─────────────────────│
```

| 단계 | 동작 |
| --- | --- |
| Discover | 클라이언트가 DHCP 서버를 찾는다. |
| Offer | 서버가 사용 가능한 IP 및 설정을 제안한다. |
| Request | 클라이언트가 제안된 주소의 사용을 요청한다. |
| ACK | 서버가 주소 할당을 승인한다. |

처음 연결되는 장비는 아직 자신의 IP나 DHCP 서버 주소를 모를 수 있어 Discover에서 브로드캐스트를 사용한다. 할당받은 주소에는 임대 기간이 있으며 이후 갱신할 수 있다. DHCP 서버는 할당된 주소와 클라이언트 식별 정보, 임대 기간 등을 관리한다. IPv4에서는 ARP(Address Resolution Protocol)를 이용해 같은 링크의 IP 주소에 대응하는 MAC 주소를 알아낼 수 있으며, 주소 충돌 확인에도 ARP가 활용된다.

DHCP가 정상적으로 동작하지 않거나 잘못된 설정을 받으면 같은 네트워크에 연결되어 있어도 외부 통신이나 DNS 조회에 문제가 생길 수 있다. VMware의 NAT 네트워크나 클라우드 VM도 자동 주소 설정과 연결해서 생각할 수 있다.

## API, SSH 및 ESP

네트워크 기초 용어에 이어 서버 관리와 보안 통신에 사용하는 개념을 살펴봤다.

### API

API(Application Programming Interface)는 프로그램이 다른 프로그램의 기능이나 데이터에 접근하기 위한 인터페이스다. 웹 API에서는 클라이언트가 서버에 정해진 형식으로 요청하고 응답을 받는 구조를 생각할 수 있다.

```text
Client / CLI / Console → API Request → Service
Client / CLI / Console ← API Response ← Service
```

클라우드에서는 관리 화면에서 자원을 생성하는 방식과 API를 호출해 생성하는 방식이 연결된다. 콘솔, CLI(Command Line Interface), SDK(Software Development Kit) 모두 서비스 API를 활용할 수 있다. REST API에서 HTTP를 사용하는 경우 GET으로 조회하고 POST로 생성을 요청하는 식으로 리소스를 다룰 수 있다. 실제 작업과 응답은 각 API 계약에 따른다. 이후 CLI와 자동화 도구를 공부할 때 API의 역할을 이해하는 것이 필요하다.

### SSH

SSH(Secure Shell)는 원격 시스템에 안전하게 접속하고 명령을 실행하는 프로토콜이다. 기본 포트는 TCP 22다.

```bash
ssh user@server-ip
```

위 명령은 접속 형식을 나타낸 예시다. 실제 서버에 접속할 때는 올바른 계정과 인증 수단, 서버의 주소, 네트워크 접근 권한이 필요하다. SSH는 서버의 관리 접속에 사용되며 웹서비스 이용을 위한 HTTP와 목적이 다르다. 암호화되지 않는 일반 Telnet 접속과 달리 SSH는 통신을 보호한다. 서버의 호스트 키를 확인하고 계정 인증과 접근 권한을 적절히 관리하는 것도 필요하다.

### ESP

ESP(Encapsulating Security Payload)는 IPsec에서 패킷을 보호하는 프로토콜이다. 설정에 따라 암호화와 무결성 보호, 송신자 인증 등을 제공한다.

ESP는 Transport Mode와 Tunnel Mode로 사용할 수 있다. Transport Mode에서는 일반적으로 원래 IP 헤더 뒤의 상위 계층 데이터를 보호하고, Tunnel Mode에서는 원래 IP 패킷을 새 IP 헤더 안에 캡슐화해 보호한다. AH(Authentication Header)는 인증과 무결성 보호를 제공하지만 암호화는 제공하지 않는다.

이 내용은 이후 IPsec VPN을 이해하기 위한 개념으로 정리했다.

## 클라우드의 종류

클라우드에서는 컴퓨팅, 네트워크, 스토리지 등의 자원을 서비스로 제공한다. 필요한 자원을 생성하고 관리할 수 있다는 점에서 물리 서버를 직접 구매하고 설치하는 방식과 차이가 있다.

| 구분 | 의미 | 대표 예시 |
| --- | --- | --- |
| Public Cloud | 클라우드 사업자가 제공하는 자원을 이용 | AWS, Azure, KT Cloud |
| Private Cloud | 특정 조직 전용으로 구성된 클라우드 환경 | 조직 내부 OpenStack |
| Multi Cloud | 여러 클라우드를 함께 사용하는 구성 | AWS와 Azure 병행 |

Public Cloud는 자원을 빠르게 생성할 수 있고 초기 장비 구매 부담을 줄일 수 있다. Private Cloud는 조직의 내부 규정이나 운영 통제 요구에 맞춰 구성할 수 있지만 플랫폼 자체를 운영해야 하는 부담도 고려해야 한다.

Multi Cloud는 서비스별 장점을 활용하거나 특정 사업자에 대한 의존성을 줄이는 데 활용될 수 있다. 다만 여러 플랫폼을 사용한다는 이유만으로 비용 절감이나 장애 분산이 자동으로 달성되는 것은 아니다. 네트워크, 권한, 비용 및 모니터링을 플랫폼별로 관리해야 하므로 운영 복잡도도 커질 수 있다.

Multi Cloud와 달리 Hybrid Cloud는 서로 구분되는 클라우드 환경을 연결해 사용하는 구성을 뜻한다. 대표적인 형태는 Private Cloud와 Public Cloud를 연동하는 구조다.

서비스 제공 주체도 구분했다. ISP(Internet Service Provider)는 인터넷 연결을, CSP(Cloud Service Provider)는 클라우드 서비스를 제공한다. MSP(Managed Service Provider)는 계약된 범위에서 고객의 인프라 및 서비스 운영을 지원한다.

## IaaS, PaaS, SaaS

클라우드 서비스 모델은 무엇을 제공받는지와 사용자가 어디까지 직접 관리하는지를 기준으로 구분했다.

| 구분 | 제공 범위 | 사용자 관리 범위의 예 | 서비스 예시 |
| --- | --- | --- | --- |
| IaaS (Infrastructure as a Service) | 컴퓨팅·네트워크·스토리지 | OS, 패키지, 애플리케이션, 설정 | EC2, KT Cloud VM |
| PaaS (Platform as a Service) | 애플리케이션 실행·배포 환경 | 애플리케이션 코드, 데이터, 설정 | Elastic Beanstalk, Heroku |
| SaaS (Software as a Service) | 완성된 소프트웨어 | 사용자 계정, 데이터, 사용 설정 | Gmail, Notion |

IaaS에서 VM을 제공받더라도 운영체제 설정이나 애플리케이션 배포까지 자동으로 완료되는 것은 아니다. 반면 PaaS는 실행 플랫폼의 관리 부담을 줄여 코드와 배포에 집중할 수 있게 한다. SaaS는 이미 만들어진 서비스를 사용하는 형태다.

서비스 종류에 따라 구체적인 책임 범위는 달라지지만, 제공 범위가 넓어질수록 사용자에게 남는 인프라 관리 업무가 줄어드는 것이 기본적인 차이다.

## 물리 서버, VM 및 Hypervisor

클라우드에서 가상 서버를 만드는 원리를 이해하기 위해 물리 서버와 가상화 구조를 비교했다.

물리 서버에 운영체제와 애플리케이션을 직접 설치하는 방식은 구조가 단순하지만, 서비스별로 물리 장비를 별도 구매하면 자원 활용률과 관리 효율이 낮아질 수 있다.

VM(Virtual Machine)은 물리 서버의 CPU, Memory, Disk, Network 자원을 할당받아 독립된 컴퓨터처럼 동작한다. VM마다 Guest OS를 실행할 수 있다.

Hypervisor는 물리 자원을 가상화하고 VM의 실행을 관리하는 계층이다. VMware ESXi, KVM, Hyper-V 등이 관련 기술이다.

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

가상화된 자원은 vCPU, vMemory, vDisk, vNIC 등으로 표현한다. VM을 생성하면 이러한 자원을 할당받아 운영체제를 실행할 수 있다.

여러 VM이 같은 물리 자원을 사용하므로 자원 할당과 성능 관리가 중요하다. 가상화 계층과 Guest OS 실행에 필요한 추가 자원(Overhead)도 고려해야 한다.

Hypervisor는 일반적으로 하드웨어에서 실행되는 Type 1과 호스트 운영체제 위에서 실행되는 Type 2로 구분한다. VMware ESXi는 Type 1, VMware Workstation과 VirtualBox는 Type 2의 대표적인 예다. KVM은 Linux 커널의 가상화 기능을 활용하며, 사용자 공간의 QEMU 등과 함께 VM을 구성할 수 있다. 앞의 그림은 물리 서버 위에서 VM이 동작하는 구조를 단순화한 것이다.

## VM과 Container

Container는 애플리케이션과 실행 환경을 격리하는 방식이다. Linux 컨테이너를 기준으로 보면 각 컨테이너가 별도의 Guest OS 커널을 실행하는 대신 호스트의 커널을 공유한다.

```text
           VM                         Container
┌────────┬────────┐          ┌─────────┬─────────┐
│ App A  │ App B  │          │ App A   │ App B   │
│Guest OS│Guest OS│          │Libraries│Libraries│
├────────┴────────┤          ├─────────┴─────────┤
│   Hypervisor    │          │ Container Runtime │
│                 │          │ Host OS Kernel    │
├─────────────────┤          ├───────────────────┤
│ Physical Server │          │ Host (물리/VM)    │
└─────────────────┘          └───────────────────┘
```

| 구분 | VM | Container |
| --- | --- | --- |
| 격리 단위 | 가상 하드웨어·운영체제 | 프로세스·애플리케이션 실행 환경 |
| 커널 | VM별 Guest OS 커널 | 호스트 커널 공유 |
| 실행 부담 | 별도 OS 실행에 따른 부담 | 상대적으로 가벼움 |
| 주요 기술 | VMware, KVM | Docker |
| 활용 | 독립된 서버 환경 | 일관된 애플리케이션 배포 |

VM과 컨테이너는 함께 사용할 수도 있다. 클라우드 VM을 만든 뒤 그 위에서 컨테이너를 실행하는 구조도 가능하다.

Docker는 컨테이너 이미지를 생성하고 컨테이너를 실행·관리하는 데 사용한다. 이미지는 애플리케이션과 실행에 필요한 파일 등을 포함하는 배포 단위이고, 컨테이너는 이미지에서 생성된 실행 환경이다. 여러 컨테이너가 호스트 커널을 공유하기 때문에 격리와 권한 설정도 중요하다.

Kubernetes는 여러 노드에서 컨테이너화된 애플리케이션의 배치, 상태 유지, 확장 등을 관리하는 플랫폼이다. 이후 컨테이너를 운영하는 기술을 배우기 전에 VM과의 차이를 먼저 구분했다.

## Ansible 및 Kolla-Ansible

서버 한 대는 직접 설정할 수 있지만 여러 서버를 관리하면 동일한 패키지 설치와 설정 변경을 반복하게 된다. 일부 서버에서 설정이 누락되면 서버마다 상태가 달라지고 장애 원인을 찾기 어려워질 수 있다.

Ansible은 이러한 서버 설정, 패키지 설치, 애플리케이션 배포 등 반복 작업을 자동화하는 도구다.

```text
관리 노드
  ├─ 서버 A : 패키지 및 설정
  ├─ 서버 B : 패키지 및 설정
  └─ 서버 C : 패키지 및 설정
```

Ansible에서는 관리 대상 목록을 Inventory, 수행할 작업을 YAML 형식으로 정의한 파일을 Playbook이라고 한다. 일반적인 Linux 환경에서는 Control Node에서 SSH로 Managed Node에 접속하며, 대상 서버에 상시 실행되는 별도의 Ansible 에이전트가 필요하지 않다. 많은 모듈은 Python 실행 환경 등을 요구한다.

같은 설정 작업을 반복해도 원하는 상태에 도달한 뒤에는 불필요한 변경이 생기지 않도록 하는 멱등성(Idempotency)도 중요한 개념이다. 모든 명령이나 Playbook이 자동으로 멱등성을 보장하는 것은 아니다.

Kolla-Ansible은 OpenStack을 컨테이너 기반으로 배포하고 운영하기 위한 자동화 도구다. Kolla가 OpenStack 서비스의 컨테이너화를 담당하고 Ansible로 여러 노드의 구성과 배포를 자동화하는 구조를 공부했다.

OpenStack은 VM, 네트워크, 이미지, 인증 등의 서비스를 조합해 클라우드 환경을 구축하는 오픈소스 플랫폼이다.

| 주요 서비스 | 역할 |
| --- | --- |
| Nova | 컴퓨팅·인스턴스 관리 |
| Neutron | 네트워크 관리 |
| Keystone | 인증 및 서비스 접근 관리 |
| Glance | VM 이미지 관리 |
| Horizon | 웹 관리 화면 |

첫날에는 OpenStack이나 Ansible을 설치하는 것보다, 여러 서비스가 필요한 클라우드 플랫폼을 컨테이너와 자동화로 배포한다는 개념을 정리했다.

## AWS VPC와 패킷 전달

마지막으로 앞에서 배운 네트워크 개념을 AWS VPC 환경에 연결했다.

AWS에서는 물리 스위치나 라우터를 직접 설정하는 대신 VPC, Subnet, Route Table과 Gateway 등 가상 네트워크 구성 요소를 사용한다.

Region은 AWS의 지리적 서비스 지역이며, AZ(Availability Zone)는 Region 내부의 독립된 장애 격리 구역이다. VPC(Virtual Private Cloud)는 Region 내 가상 네트워크이고, Subnet은 특정 AZ에 속하는 네트워크 구역이다. EC2 Instance는 이 네트워크에 연결되어 실행되는 컴퓨팅 자원이다.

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

Public Subnet에는 Internet Gateway로 향하는 경로가 있다. IPv4 인터넷과 직접 통신하려는 EC2에는 공인 IPv4 주소 또는 Elastic IP가 필요하고, 보안 규칙도 해당 통신을 허용해야 한다.

Private Subnet에서 IPv4 인터넷으로 나가는 대표적인 구성은 AZ 단위의 Public NAT Gateway를 이용하는 방식이다. 이 구성에서는 NAT Gateway를 Public Subnet에 배치하고 Elastic IP를 연결한다. Public Subnet의 기본 경로는 IGW, Private Subnet의 기본 경로는 NAT Gateway로 지정한다.

```text
Public EC2 ────────────────────── IGW ─ Internet
                                     ↑
Private EC2 ─ Public NAT Gateway ────┘
```

설명용 라우팅 테이블은 다음과 같다. 두 서브넷은 각각 다른 Route Table을 연결하는 구성이다.

| Route Table | Destination | Target |
| --- | --- | --- |
| Public | VPC CIDR | local |
| Public | 0.0.0.0/0 | Internet Gateway |
| Private | VPC CIDR | local |
| Private | 0.0.0.0/0 | NAT Gateway |

`local` 경로는 VPC 내부 통신에 사용하며 `0.0.0.0/0`은 IPv4 기본 경로다. NAT Gateway는 Private EC2가 시작한 외부 연결의 응답을 받을 수 있게 하지만, 인터넷에서 Private EC2로 새 연결을 시작하도록 공개하는 장치는 아니다.

### Route Table과 보안 규칙

라우팅과 접근 제어는 다른 기능이다. 경로가 존재하더라도 보안 규칙에서 트래픽을 허용하지 않으면 통신할 수 없다.

Security Group은 연결 상태를 추적하는 Stateful 방식이며 허용된 연결의 응답 트래픽을 별도로 허용하는 규칙 없이 처리한다. Network ACL은 Stateless 방식으로 인바운드와 아웃바운드 규칙을 각각 평가하며 허용과 거부 규칙을 모두 설정할 수 있다. 요청과 응답 방향의 접근 규칙을 각각 고려해야 한다.

EC2의 SSH 접속이 되지 않는 상황을 예로 들면, Public IP가 있는지 확인하는 것만으로는 충분하지 않다. Subnet의 라우팅 경로, Internet Gateway 연결, Security Group과 NACL, 서버 내부 SSH 서비스와 방화벽을 함께 확인해야 한다.

### Packet, Queue 및 병목

패킷에는 목적지와 출발지 정보가 포함되고, 네트워크 장비는 목적지에 맞는 경로를 결정해 전달한다.

처리량보다 많은 데이터가 들어오면 Queue에서 대기할 수 있다. FIFO(First In First Out)는 먼저 들어온 데이터를 먼저 처리하는 방식이다. 특정 구간의 처리량이 부족하면 대기열이 길어지고 지연이나 패킷 손실이 발생할 수 있다. Queueing은 대기열을 관리하는 과정이며, 모든 트래픽을 단순 FIFO로 처리하면 지연에 민감한 트래픽도 대기하게 될 수 있다.

```text
Packet 수신 → 처리·경로 결정 → Output Queue → 전송
```

수업에서는 ACL, NAT, Routing, Queue의 역할을 중심으로 공부했다. 이 도식은 개념을 나타낸 것이며 AWS의 내부 패킷 처리 순서를 그대로 표현한 것은 아니다.

## 복습할 내용

첫날 정리한 내용에서 다음 개념들을 구분할 수 있어야 이후 수업을 따라가기 쉽다.

- IP 주소와 MAC 주소는 각각 어느 구간에서 사용되는가?
- /24 네트워크에서 네트워크 주소와 브로드캐스트 주소는 어떻게 구하는가?
- DHCP가 IP 외에 제공하는 설정은 무엇인가?
- IaaS와 PaaS에서 사용자 관리 범위는 어떻게 다른가?
- VM과 컨테이너는 운영체제 커널을 어떻게 사용하는가?
- Ansible과 Kolla-Ansible의 역할은 무엇인가?
- Private Subnet의 EC2가 인터넷에 접속하려면 어떤 경로가 필요한가?

다음 수업에서는 OSI 7계층과 TCP/IP 구조, Wireshark 패킷 분석을 이어서 공부했다.

## 참고 자료

- IETF: [RFC 1918 - 사설 IPv4 주소](https://datatracker.ietf.org/doc/rfc1918/), [RFC 5737 - 문서화용 IPv4 주소](https://datatracker.ietf.org/doc/rfc5737/), [RFC 2131 - DHCP](https://datatracker.ietf.org/doc/rfc2131/), [RFC 4303 - ESP](https://datatracker.ietf.org/doc/rfc4303/)
- AWS: [Subnet CIDR blocks](https://docs.aws.amazon.com/vpc/latest/userguide/subnet-sizing.html), [Internet Gateway](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html), [NAT gateways](https://docs.aws.amazon.com/us_us/vpc/latest/userguide/vpc-nat-gateway.html), [VPC 보안](https://docs.aws.amazon.com/vpc/latest/userguide/infrastructure-security.html)
- [Docker - Container 개념](https://docs.docker.com/learn/content/what-is-a-container/)
- [Ansible - 기본 개념](https://docs.ansible.com/projects/ansible/latest/getting_started/basic_concepts.html), [Ansible 설치 및 관리 노드](https://docs.ansible.com/projects/ansible-core/devel/installation_guide/intro_installation.html)
- [OpenStack - Kolla-Ansible 배포 가이드](https://docs.openstack.org/project-deploy-guide/kolla-ansible/2026.1/quickstart.html)

