---
title: "05.12 - 네트워크, 클라우드 및 가상화 기초"
date: 2026-12-03
lastmod: 2026-12-03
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

부트캠프 첫날 학습 주제: 네트워크 주소 체계, 클라우드 서비스 모델, 가상화, 컨테이너, 자동화, AWS VPC.

[부트캠프 1주차 학습기록](../kt-cloud-bootcamp-week-01/) · [전체 목차](../kt-cloud-bootcamp/)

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

```bash
ip link
ip addr
ip route
```

| 명령 | 확인 대상 |
| --- | --- |
| `ip link` | 인터페이스, 링크 상태 |
| `ip addr` | 할당된 IP 주소 |
| `ip route` | 라우팅 테이블 |

*명령어 예시*

## IP 주소와 MAC 주소

| 구분 | IP | MAC |
| --- | --- | --- |
| 의미 | 네트워크 계층의 논리 주소 | 데이터 링크 계층의 주소 |
| 계층 | L3 | L2 |
| 사용 목적 | 목적지 네트워크 및 호스트 식별 | 로컬 링크에서 프레임 전달 |
| 변경 | 네트워크 설정에 따라 변경 가능 | 인터페이스에 할당되며 변경·가상화 가능 |

- MAC 주소는 물리 NIC뿐 아니라 VM의 가상 인터페이스에도 할당된다.
- 같은 서브넷: 로컬 링크에서 전달.
- 다른 서브넷: 라우터 등 다음 홉을 통해 전달.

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

**주의:** 방화벽에서 ICMP를 차단할 수 있으므로 ping 실패만으로 서비스 장애를 판단하지 않는다.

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

### Default Gateway

Default Gateway는 목적지로 가는 더 구체적인 경로가 없을 때 사용하는 기본 경로의 다음 홉이다.

PC의 주소가 `192.0.2.10/24`라고 가정하면 `192.0.2.20`은 같은 네트워크의 주소다. 반면 `198.51.100.20`은 다른 네트워크에 속한다.

```text
같은 서브넷
PC (192.0.2.10) ─ Switch ─ PC (192.0.2.20)

다른 서브넷
PC (192.0.2.10) ─ Gateway ─ 다른 네트워크 ─ Server
```

**점검:** IP Address → Subnet Mask → Gateway → Routing Table. 주소가 정상이어도 마스크와 경로 설정이 잘못되면 통신이 실패할 수 있다.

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

- **Broadcast:** 초기 Discover에서 DHCP 서버를 탐색할 때 사용.
- **Binding / Lease:** 서버가 주소, 클라이언트 식별 정보, 임대 기간을 관리. 임대 갱신 가능.
- **ARP (Address Resolution Protocol):** 로컬 IPv4 주소에 대응하는 MAC 주소 조회. 주소 충돌 확인에도 활용.
- **장애 점검:** DHCP 설정 오류 → IP·Gateway·DNS 확인. VM의 NAT 네트워크나 클라우드 VM도 자동 주소 설정을 활용한다.

## API, SSH 및 ESP

### API

**API (Application Programming Interface):** 프로그램 간 기능·데이터 접근 인터페이스.

```text
Client / CLI / Console → API Request → Service
Client / CLI / Console ← API Response ← Service
```

- **Console / CLI (Command Line Interface) / SDK (Software Development Kit):** 클라우드 서비스 API를 활용하여 리소스 관리.
- **HTTP API 예시:** GET으로 조회, POST로 생성 요청. 실제 동작은 API 계약에 따름.
- **자동화:** 반복적인 리소스 생성·관리 작업을 API 호출로 수행.

### SSH

SSH(Secure Shell)는 원격 시스템에 안전하게 접속하고 명령을 실행하는 프로토콜이다. 기본 포트는 TCP 22다.

```bash
ssh user@server-ip
```

*접속 명령 예시.*

| 항목 | 확인 내용 |
| --- | --- |
| 접속 대상 | 서버 주소, 계정, 포트 |
| 네트워크 | 접근 권한 및 연결 경로 |
| 인증 | 인증 수단, 호스트 키 확인 |
| Telnet과 차이 | 일반 Telnet은 비암호화, SSH는 암호화 |

SSH는 관리 접속용이며 HTTP는 웹서비스 통신용이다.

### ESP

ESP(Encapsulating Security Payload)는 IPsec에서 패킷을 보호하는 프로토콜이다. 설정에 따라 암호화와 무결성 보호, 송신자 인증 등을 제공한다.

| 구분 | 보호 대상 |
| --- | --- |
| ESP Transport Mode | 원래 IP 헤더 뒤 상위 계층 데이터 |
| ESP Tunnel Mode | 새 IP 헤더 안에 캡슐화된 원래 IP 패킷 |
| AH (Authentication Header) | 인증·무결성 보호, 암호화 없음 |

IPsec VPN의 기반 개념.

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

### Route Table과 보안 규칙

라우팅은 전달 경로, 접근 제어는 허용 여부를 결정한다.

| 구분 | Security Group | Network ACL |
| --- | --- | --- |
| 적용 범위 | 네트워크 인터페이스 | Subnet |
| 연결 상태 | Stateful | Stateless |
| 응답 | 허용 연결의 응답 별도 규칙 불필요 | 양방향 규칙 각각 평가 |
| 규칙 | 허용 | 허용·거부 |

### SSH 접속 오류 점검 예시

1. Public IP 및 Subnet의 라우팅 경로
2. Internet Gateway 연결
3. Security Group / NACL
4. 서버 내부 SSH 서비스 및 방화벽

공인 주소만 있다고 해서 접속이 보장되지는 않는다.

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

- IP 주소와 MAC 주소는 각각 어느 구간에서 사용되는가?
- /24 네트워크에서 네트워크 주소와 브로드캐스트 주소는 어떻게 구하는가?
- DHCP가 IP 외에 제공하는 설정은 무엇인가?
- IaaS와 PaaS에서 사용자 관리 범위는 어떻게 다른가?
- VM과 컨테이너는 운영체제 커널을 어떻게 사용하는가?
- Ansible과 Kolla-Ansible의 역할은 무엇인가?
- Private Subnet의 EC2가 인터넷에 접속하려면 어떤 경로가 필요한가?

## 참고 자료

- IETF: [RFC 1918 - 사설 IPv4 주소](https://datatracker.ietf.org/doc/rfc1918/), [RFC 5737 - 문서화용 IPv4 주소](https://datatracker.ietf.org/doc/rfc5737/), [RFC 2131 - DHCP](https://datatracker.ietf.org/doc/rfc2131/), [RFC 4303 - ESP](https://datatracker.ietf.org/doc/rfc4303/)
- AWS: [Subnet CIDR blocks](https://docs.aws.amazon.com/vpc/latest/userguide/subnet-sizing.html), [Internet Gateway](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html), [NAT gateways](https://docs.aws.amazon.com/us_us/vpc/latest/userguide/vpc-nat-gateway.html), [VPC 보안](https://docs.aws.amazon.com/vpc/latest/userguide/infrastructure-security.html)
- [Docker - Container 개념](https://docs.docker.com/learn/content/what-is-a-container/)
- [Ansible - 기본 개념](https://docs.ansible.com/projects/ansible/latest/getting_started/basic_concepts.html), [Ansible 설치 및 관리 노드](https://docs.ansible.com/projects/ansible-core/devel/installation_guide/intro_installation.html)
- [OpenStack - Kolla-Ansible 배포 가이드](https://docs.openstack.org/project-deploy-guide/kolla-ansible/2026.1/quickstart.html)

