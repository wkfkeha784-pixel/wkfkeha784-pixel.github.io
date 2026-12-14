---
title: "KT Cloud Associate 03 - 네트워크 구성과 트래픽 흐름"
date: 2026-12-04
draft: false
record_period: "학습일 2026.12.02"
description: "VPC, 사설 주소, 라우팅, 게이트웨이, Floating IP와 로드밸런서의 관계를 정리했다."
categories: ["Learning"]
series: ["kt cloud Certified Associate"]
series_order: 3
weeks: []
record_type: "article"
study_date: "2026-12-02"
tags: ["KT Cloud", "Network", "VPC", "Routing", "NAT", "Load Balancer"]
---

AWS와 OpenStack에서 가상 네트워크를 다뤄본 경험을 바탕으로 KCP에서 패킷이 이동하는 경로와 트래픽이 차단되는 조건을 공부했다. 주소, 구성도와 장애 대응은 설명용 예시다.

**시리즈:** [01 - 클라우드 개념과 KCP](../kt-cloud-associate-01-introduction/) · [02 - 조직 관리와 IAM](../kt-cloud-associate-02-management/) · **03 - 네트워크 구성과 트래픽 흐름**

## 1. VPC와 서브넷

VPC(Virtual Private Cloud, 가상 사설 클라우드)는 논리적으로 분리된 가상 네트워크다. Subnet(서브넷)은 그 주소 공간을 더 작은 범위로 나눈 것이다.

CIDR(Classless Inter-Domain Routing)은 주소 뒤에 네트워크 접두 길이를 표시한다. IPv4의 전체 주소 개수는 2의 (32 - 접두 길이) 제곱이다.

| 사설 IPv4 대역 | 범위 |
| --- | --- |
| 10.0.0.0/8 | 10.0.0.0~10.255.255.255 |
| 172.16.0.0/12 | 172.16.0.0~172.31.255.255 |
| 192.168.0.0/16 | 192.168.0.0~192.168.255.255 |

172로 시작한다고 모두 사설 주소는 아니다. /26의 전체 주소는 64개이지만 실제 클라우드에서 자원에 할당할 수 있는 수는 예약 주소 정책에 따라 달라진다.

T-301 202612판에서 KCP VPC는 사설 IPv4 대역 안에서 주소 블록을 선택하며, 가장 큰 블록은 /8, 가장 작은 블록은 /24로 설명한다. 서브넷이나 VPC에 속하는 자원을 구성하려면 VPC를 먼저 생성한다. 이 범위는 교재의 VPC 기준이며 서브넷의 크기 제한과 같은 뜻은 아니다.

예시 VPC를 10.0.0.0/16으로 두고 웹, 애플리케이션, DB 서브넷을 10.0.1.0/24, 10.0.2.0/24, 10.0.3.0/24로 분리할 수 있다. KCP 서브넷의 CIDR은 VPC의 주소 범위 안에 있어야 한다.

## 2. Route Table: 목적지와 다음 경유지

![라우팅 테이블의 목적지별 다음 경유지](../../images/kt-cloud-associate/routes.svg)

Route Table(라우팅 테이블)은 패킷의 목적지에 맞는 다음 경유지를 정한다. 동일 VPC 주소 대역과 외부 인터넷 기본 경로를 구분해야 한다. 다음은 목적지별 경로의 예시다.

| Destination | Next-hop | 의미 |
| --- | --- | --- |
| 10.0.0.0/16 | Local | 동일 VPC 내부 경로 |
| 10.1.0.0/16 | Peering | 연결된 VPC 방향 |
| 0.0.0.0/0 | Internet Gateway 또는 NAT Gateway | 별도 지정 경로가 없을 때 |

KCP에서는 서브넷마다 같은 VPC에 속한 라우팅 테이블을 하나 연결하며, 하나의 라우팅 테이블은 여러 서브넷에서 공유할 수 있다. 기본 Local 규칙은 VPC 내부 주소 대역의 트래픽을 처리한다. 인터넷 통신에는 IGW를 생성하는 것뿐 아니라 대상 서브넷의 라우팅 테이블에 연결하는 과정이 필요하다.

실제 경로와 게이트웨이는 서브넷의 용도에 맞춰 구성한다. Longest Prefix Match(최장 접두사 일치)는 목적지에 가장 구체적으로 일치하는 경로를 선택하는 원리다.

## 3. Internet Gateway와 NAT Gateway

![공개 자원과 사설 자원의 인터넷 통신 경로](../../images/kt-cloud-associate/gateway-paths.svg)

IGW(Internet Gateway, 인터넷 게이트웨이)는 VPC의 인터넷 연결 경로를 제공한다. NAT(Network Address Translation, 네트워크 주소 변환)는 사설 주소의 외부 통신 등에 사용한다. 여러 사설 호스트가 한 공인 주소를 공유할 때는 포트도 변환하는 PAT(Port Address Translation)를 사용할 수 있다.

| 요구 사항 | 검토할 서비스 |
| --- | --- |
| 외부에서 공개 웹 서버에 접속 | IGW 경로, 공인 주소 또는 공개 LB, 보안 정책 |
| 사설 WAS의 패키지 다운로드 | NAT GW, 외부 경로 및 보안 정책 |
| 별도 VPC의 사설 주소 간 통신 | VPC Peering, 양쪽 라우팅 및 접근 정책 |

NAT Gateway는 사설 자원이 시작한 인터넷 연결을 중계한다. 인터넷에서 해당 자원으로 새 연결을 직접 시작할 수 있도록 공인 주소를 부여하는 기능과는 다르다.

T-301 202612판에서 NAT Gateway를 연결하는 서브넷은 다음 두 조건을 모두 충족해야 한다.

- 해당 서브넷의 라우팅 테이블에 Internet Gateway가 연결되어 있어야 한다.
- 해당 서브넷에 Floating IP가 연결된 자원이 없어야 한다.

교재 실습에서는 사설 WAS 서브넷에 연결된 라우팅 테이블에 IGW를 먼저 연결하고, NAT Gateway 생성 시 그 라우팅 테이블을 연결 대상으로 선택한다. 그림의 사설 서버 → 라우팅 테이블 → NAT GW → IGW → 인터넷은 이 구성의 논리적인 통신 경로다. NAT를 이용하는 자원의 경로와 NAT 연결 대상의 생성 조건을 구분하고, AWS의 별도 퍼블릭 NAT 서브넷 구성을 그대로 적용하지 않는다.

KCP 공개 라우팅 매뉴얼은 IGW를 연결하거나 NAT GW를 생성하면 해당 라우팅 테이블에 0.0.0.0/0 경로가 자동으로 등록된다고 설명한다. 연결 후 실제 경로와 접근 정책을 확인한다. 위 두 생성 조건은 202612판 교육 기준이며, 현재 콘솔의 상세 생성 제약은 별도로 확인해야 한다.

## 4. Floating IP와 네트워크 보안

![고정 공인 주소를 새 서버로 재할당하는 예시](../../images/kt-cloud-associate/floating-ip.svg)

Floating IP(플로팅 IP)는 고정 공인 IPv4 주소를 자원에 연결하는 기능이다. KCP 공공 매뉴얼에서는 NIC(Network Interface Card, 네트워크 인터페이스)에 할당하며, 해당 NIC가 IGW가 연결된 라우팅 테이블을 사용하는 서브넷에 속해야 한다. 기존 연결을 해제한 뒤 조건을 충족하는 새 대상에 재할당할 수 있다. 교재에서는 서버와 로드밸런서의 공인 주소로 설명하며, 로드밸런서의 실제 연결 절차는 제품별로 확인한다. AWS의 Elastic IP와 기능상 유사하지만 연결 대상과 제약까지 같지는 않다. KCP에서는 연결하지 않은 Floating IP에도 과금되므로 사용하지 않는 주소는 연결 상태를 확인한 뒤 정리한다.

주소가 있다고 접속이 자동으로 허용되는 것은 아니다. NACL(Network Access Control List, 네트워크 접근 제어 목록)은 서브넷 단위로, Security Group(보안 그룹)은 서버의 NIC에 적용되는 규칙으로 트래픽을 제어한다. 양쪽 정책의 인바운드·아웃바운드 허용 범위를 확인한다. 라우팅, 주소 변환, 보안 정책은 각각 별도의 문제다.

VPC Peering(피어링)은 두 VPC 사이에 공용 인터넷을 거치지 않는 사설 통신 경로를 제공한다. KCP 교재에서는 주소 대역이 중복된 VPC는 연결할 수 없으며, 같은 리전의 다른 계정 간 연결도 지원한다고 설명한다. 다른 리전 간 연결은 202612판에서 예정 기능으로 분류한다. 현재 리전별 지원 상태는 제품 문서에서 확인한다. 연결한 뒤 양쪽 라우팅 테이블에 상대 VPC의 주소 대역을 향하는 경로를 설정하고 보안 정책도 확인한다. 다른 프로젝트에 연결을 요청하는 교재 실습에는 상대 프로젝트의 수락 절차가 포함된다.

## 5. Load Balancer와 요청 분산

![리스너와 대상 그룹, 정상 서버의 관계](../../images/kt-cloud-associate/load-balancer.svg)

Load Balancer(로드밸런서)는 요청을 여러 서버에 분산한다. 일반적인 구분으로 NLB(Network Load Balancer)는 주로 전송 계층의 연결 정보를, ALB(Application Load Balancer)는 애플리케이션 계층의 HTTP 정보를 활용한다. KCP의 L7 제공 상태와 지원 옵션은 제품 문서에서 별도로 확인한다.

KCP 교육 과정에서는 요청을 받는 Listener(리스너)와 실제 트래픽을 처리하는 Target Group(대상 그룹)을 구분한다.

| 설정 위치 | 항목 | 역할 |
| --- | --- | --- |
| Listener | 프로토콜·포트 | 클라이언트 연결 수신 |
| Listener | 세션 제한·타임아웃 | 연결 수와 대기 시간 제어 |
| Target Group | 멤버 | 실제 요청을 처리할 백엔드 대상 집합 |
| Target Group | Health Check | 대상의 정상 동작을 주기적으로 검사 |
| Target Group | Round Robin | 순서대로 대상 선택 |
| Target Group | Least Connections | 현재 연결 수가 적은 대상 우선 |
| Target Group | Source IP hashing | 출발지 IP 해시를 기준으로 대상 선택 |
| Target Group | Session Persistence | 같은 클라이언트의 후속 요청을 동일 대상으로 전달하도록 유지 |

202612판 교재에서는 L4 LB의 최대 Listener 수를 30개로 설명한다. Listener의 프로토콜 옵션으로 L4는 TCP·TLS Offloading, L7은 HTTP·HTTPS·HTTPS TLS Offloading 등을 제시한다. 이 한도와 옵션은 교재 기준이다.

TLS(Transport Layer Security)는 통신의 암호화, 무결성과 상대 인증을 제공한다. TLS Offloading은 암복호화 처리를 로드밸런서 등 중간 계층에 위임하는 방식이다. 내부 구간도 암호화가 필요하다면 재암호화 구성을 고려한다. Sticky Session은 세션 데이터를 복제하는 기능이 아니므로 서버 장애 시 세션 유지가 자동으로 보장되지는 않는다.

GSLB(Global Server Load Balancing)는 DNS 응답 등을 활용해 서비스 지역을 선택하는 방식이다. 지역 장애 전환에 사용할 때는 DNS 캐시와 TTL, 상태 확인 시간, 데이터 복구 절차를 함께 고려한다. Connect Hub와 전용 VPN 같은 연결 서비스는 여러 환경 간 네트워크 연동 요구 사항에 따라 검토한다.

## 6. 통신 장애를 확인하는 순서

Private WAS에서 패키지 다운로드가 실패했다는 가상의 상황을 기준으로 점검 흐름을 정리했다.

1. 서버 IP, 기본 경로, 서브넷 연결 상태를 확인한다.
2. 서브넷 Route Table에서 NAT GW와 IGW의 연결 상태 및 기본 경로를 확인한다. NAT 연결 대상 서브넷의 Floating IP 연결 자원도 확인한다.
3. NACL 및 보안 그룹의 아웃바운드·응답 트래픽 정책을 확인한다.
4. DNS 이름 해석과 실제 목적지 연결을 구분한다. DNS 해석 실패만으로 NAT 미구성이 원인이라고 단정하지 않는다.
5. 조치 후 동일한 요청으로 재검증한다.

Linux 서버에서 읽기 전용으로 확인할 수 있는 명령어 예시는 다음과 같다.

```bash
ip addr
ip route
getent hosts example.com
curl -I --connect-timeout 5 https://example.com
```

curl의 HTTP 상태, DNS 오류, 연결 시간 초과를 구분하면 장애 범위를 좁힐 수 있다. T-301 실습 가이드에서는 IGW·라우팅 테이블·NAT GW를 구성하기 전과 후에 WAS의 외부 통신을 비교한다.

외부에서 서버에 SSH로 접속하는 경우에는 NAT를 통한 아웃바운드 통신과 구분한다. KCP 원격 접속 매뉴얼에 따라 서버가 연결된 VPC·서브넷·NIC와 키 페어, 라우팅 테이블·IGW·Floating IP를 확인하고, NACL과 보안 그룹에서 접속 PC의 출발지 IP와 SSH에 필요한 TCP 22번 포트(기본값)만 허용한다.

네트워크 개방이나 라우팅 변경은 원인 확인 후 수행한다. 실습용 자원을 생성하기 전에는 과금 조건을 확인하고 종료 후 불필요한 자원과 공인 주소를 정리한다.

## 참고 자료

- [RFC 1918 — 사설 IPv4 주소](https://www.rfc-editor.org/info/rfc1918/)
- [KCP 서브넷 관리](https://manual.cloud.kt.com/g/kcp/networking-subnet)
- [KCP 라우팅 테이블](https://manual.cloud.kt.com/g/kcp/networking-route-table)
- [KCP Floating IP](https://manual.cloud.kt.com/g/kcp/networking-floating-ip)
- [KCP 서버 원격 접속](https://manual.cloud.kt.com/g/kcp/compute-server-remote-access)
- [KCP 공공 매뉴얼](https://manual.cloud.kt.com/g/kcp)

학습일 2026.12.02, 공개 자료 확인일 2026.12.04, 기술 보완 확인일 2026.12.14.
