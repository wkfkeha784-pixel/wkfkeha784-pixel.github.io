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

AWS와 OpenStack에서 가상 네트워크를 다뤄본 경험을 바탕으로 KCP의 Networking 서비스를 복습했다. 이번에는 상품 이름보다 패킷이 어디로 이동하고 어떤 조건에서 차단되는지 기준으로 정리했다. 주소와 구성도는 설명용 예시이며 KCP 콘솔에서 구축·측정한 결과가 아니다.

**시리즈:** [01 - 클라우드 개념과 KCP](../kt-cloud-associate-01-introduction/) · [02 - 조직 관리와 IAM](../kt-cloud-associate-02-management/) · **03 - 네트워크 구성과 트래픽 흐름**

## 1. VPC와 서브넷

VPC(Virtual Private Cloud, 가상 사설 클라우드)는 논리적으로 분리된 가상 네트워크다. Subnet(서브넷)은 그 주소 공간을 더 작은 범위로 나눈 것이다. CIDR(Classless Inter-Domain Routing)은 주소 뒤에 네트워크 접두 길이를 표시한다. IPv4의 전체 주소 개수는 2의 (32 - 접두 길이) 제곱이다.

| 사설 IPv4 대역 | 범위 |
| --- | --- |
| 10.0.0.0/8 | 10.0.0.0~10.255.255.255 |
| 172.16.0.0/12 | 172.16.0.0~172.31.255.255 |
| 192.168.0.0/16 | 192.168.0.0~192.168.255.255 |

172로 시작한다고 모두 사설 주소는 아니다. /26의 전체 주소는 64개이지만 실제 클라우드에서 자원에 할당할 수 있는 수는 예약 주소 정책에 따라 달라진다.

예시 VPC를 10.0.0.0/16으로 두고 웹, 애플리케이션, DB 서브넷을 10.0.1.0/24, 10.0.2.0/24, 10.0.3.0/24로 분리할 수 있다. KCP 공개 서브넷 매뉴얼은 서브넷 CIDR이 VPC의 주소 범위 안에 있어야 한다고 설명한다.

## 2. Route Table: 목적지와 다음 경유지

![라우팅 테이블의 목적지별 다음 경유지](../../images/kt-cloud-associate/routes.svg)

Route Table(라우팅 테이블)은 패킷의 목적지에 맞는 다음 경유지를 정한다. 동일 VPC 주소 대역과 외부 인터넷 기본 경로를 구분해야 한다.

| Destination | Next-hop | 의미 |
| --- | --- | --- |
| 10.0.0.0/16 | Local | 동일 VPC 내부 경로 |
| 10.1.0.0/16 | Peering | 연결된 VPC 방향 |
| 0.0.0.0/0 | Internet Gateway 또는 NAT Gateway | 별도 지정 경로가 없을 때 |

위 표는 개념 설명용 예시다. 실제 경로와 게이트웨이는 서브넷의 용도에 맞춰 구성한다. Longest Prefix Match(최장 접두사 일치)는 목적지에 가장 구체적으로 일치하는 경로를 선택하는 원리다.

## 3. Internet Gateway와 NAT Gateway

![공개 자원과 사설 자원의 인터넷 통신 경로](../../images/kt-cloud-associate/gateway-paths.svg)

IGW(Internet Gateway, 인터넷 게이트웨이)는 VPC의 인터넷 연결 경로를 제공한다. NAT(Network Address Translation, 네트워크 주소 변환)는 사설 주소의 외부 통신 등에 사용한다. 여러 사설 호스트가 한 공인 주소를 공유할 때는 포트도 변환하는 PAT(Port Address Translation)를 사용할 수 있다.

| 요구 사항 | 검토할 서비스 |
| --- | --- |
| 외부에서 공개 웹 서버에 접속 | IGW 경로, 공인 주소 또는 공개 LB, 보안 정책 |
| 사설 WAS의 패키지 다운로드 | NAT GW, 외부 경로 및 보안 정책 |
| 별도 VPC의 사설 주소 간 통신 | VPC Peering, 양쪽 라우팅 및 접근 정책 |

NAT Gateway는 내부에서 시작한 인터넷 연결을 중계하는 데 적합하다. 외부에서 시작하는 신규 직접 접근을 허용하는 공개 주소 할당과는 역할이 다르다. KCP 공개 라우팅 매뉴얼은 IGW 연결 시 기본 인터넷 경로를 확인하고, NAT GW 생성 후 라우팅 테이블의 NAT 경로를 확인하도록 설명한다. 구체적인 생성 조건과 지원 범위는 플랫폼 문서를 따른다.

## 4. Floating IP와 네트워크 보안

![고정 공인 주소를 새 서버로 재할당하는 예시](../../images/kt-cloud-associate/floating-ip.svg)

Floating IP(플로팅 IP)는 고정 공인 IPv4 주소를 자원에 연결하는 기능이다. KCP 공공 매뉴얼은 네트워크 인터페이스에 할당하는 방식을 설명한다. 기존 연결을 해제한 뒤 적절한 신규 대상에 연결할 수 있다. AWS의 Elastic IP와 기능상 유사하지만 연결 대상과 제한은 제품별로 확인한다.

주소가 있다고 접속이 자동으로 허용되는 것은 아니다. NACL(Network Access Control List, 네트워크 접근 제어 목록)과 Security Group(보안 그룹)은 트래픽 정책을 제어한다. 라우팅, 주소 변환, 보안 정책은 각각 별도의 문제다.

VPC Peering(피어링)은 두 VPC 사이의 사설 통신 경로를 제공하는 방식이다. 겹치는 주소 범위가 있으면 경로를 명확하게 결정할 수 없으므로 주소 계획 단계에서 중복을 피한다. 리전 간 연결 지원 여부는 공급자의 제공 상태에 따라 달라진다.

## 5. Load Balancer와 요청 분산

![리스너와 대상 그룹, 정상 서버의 관계](../../images/kt-cloud-associate/load-balancer.svg)

Load Balancer(로드밸런서)는 요청을 여러 서버에 분산한다. NLB(Network Load Balancer)는 주로 전송 계층의 연결 정보를, ALB(Application Load Balancer)는 애플리케이션 계층의 HTTP 정보를 활용한다. 이는 일반적 구분이며 KCP의 실제 L7 제공 상태와 지원 옵션을 확정한 것은 아니다.

| 구성 요소 | 역할 |
| --- | --- |
| Listener | 요청을 받는 포트와 프로토콜 |
| Target Group | 요청을 처리하는 백엔드 대상 집합 |
| Health Check | 대상의 정상 응답 검사 |
| Round Robin | 순서대로 대상 선택 |
| Least Connections | 현재 연결 수가 적은 대상 우선 |
| Session Persistence | 같은 클라이언트의 후속 요청을 동일 대상에 보내도록 유지 |

TLS(Transport Layer Security)는 통신의 암호화, 무결성과 상대 인증을 제공한다. TLS Offloading은 암복호화 처리를 로드밸런서 등 중간 계층에 위임하는 방식이다. 내부 구간도 암호화가 필요하다면 재암호화 구성을 고려한다. Sticky Session은 세션 데이터를 복제하는 기능이 아니므로 서버 장애 시 세션 유지가 자동으로 보장되지는 않는다.

GSLB(Global Server Load Balancing)는 DNS 응답 등을 활용해 서비스 지역을 선택하는 방식이다. 지역 장애 전환에 사용할 때는 DNS 캐시와 TTL, 상태 확인 시간, 데이터 복구 절차를 함께 고려한다. Connect Hub와 전용 VPN 같은 연결 서비스는 여러 환경 간 네트워크 연동 요구 사항에 따라 검토한다.

## 6. 통신 장애를 확인하는 순서

Private WAS에서 패키지 다운로드가 실패했다는 가상의 상황을 기준으로 점검 흐름을 정리했다.

1. 서버 IP, 기본 경로, 서브넷 연결 상태를 확인한다.
2. 서브넷 Route Table과 NAT GW 연결 상태를 확인한다.
3. NACL 및 보안 그룹의 아웃바운드·응답 트래픽 정책을 확인한다.
4. DNS 이름 해석과 실제 목적지 연결을 구분한다.
5. 조치 후 동일한 요청으로 재검증한다.

Linux 서버에서 읽기 전용으로 확인할 수 있는 명령어 예시는 다음과 같다.

    ip addr
    ip route
    getent hosts example.com
    curl -I --connect-timeout 5 https://example.com

명령은 설명용이며 실행 결과를 수집한 실습 기록은 아니다. curl의 HTTP 상태, DNS 오류, 연결 시간 초과를 구분하면 장애 범위를 좁힐 수 있다. 네트워크 개방이나 라우팅 변경은 원인 확인 후 수행한다.

## 참고 자료

- [RFC 1918 — 사설 IPv4 주소](https://www.rfc-editor.org/info/rfc1918/)
- [KCP 서브넷 관리](https://manual.cloud.kt.com/g/kcp/networking-subnet)
- [KCP 라우팅 테이블](https://manual.cloud.kt.com/g/kcp/networking-route-table)
- [KCP Floating IP](https://manual.cloud.kt.com/g/kcp/networking-floating-ip)
- [KCP 공공 매뉴얼](https://manual.cloud.kt.com/g/kcp)

학습일 2026.12.02, 공개 자료 확인일 2026.12.04.
