---
title: "05.18 - ACL과 AWS VPC·EC2 웹서버 실습"
date: 2026-12-03
draft: false
record_period: "학습일 2026.05.18"
description: "Cisco Standard/Extended ACL 세 가지 시나리오, Wildcard Mask, 클라우드 데이터센터 구조와 AWS 도쿄 리전 EC2 웹서버 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 2주차"]
record_type: "daily"
study_date: "2026-05-18"
tags: ["KT Cloud Bootcamp","Network","ACL","GNS3","AWS","Linux","Security"]
---

둘째 주 첫날에는 네트워크를 연결하는 것에서 한 단계 더 나아가, 어떤 트래픽을 통과시킬지 결정하는 ACL을 공부했다. 오전에 GNS3에서 세 가지 ACL 정책을 적용하고 오후에는 AWS 도쿄 리전에 직접 VPC와 EC2를 구성해 웹서비스 접속을 확인했다.

[부트캠프 2주차 학습기록](../kt-cloud-bootcamp-week-02/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. ACL의 역할

**ACL(Access Control List)**: 패킷의 주소, 프로토콜, 포트 등의 조건에 따라 트래픽을 허용·거부하거나 특정 기능의 처리 대상으로 분류하는 규칙 목록이다.

| 적용 위치 | 역할 |
| --- | --- |
| 라우터 인터페이스 | 패킷 필터링 |
| NAT | 변환할 트래픽 선정 |
| QoS | 트래픽 분류 및 품질 관리 |
| 방화벽 | 접근 정책에 따른 트래픽 제어 |

ACL을 NAT 또는 QoS에 사용하면 permit은 처리 대상에 매칭된다는 의미일 수 있다. 이를 일반적인 인터페이스 접근 허용과 혼동하면 안 된다.

일반 Cisco IOS IPv4 ACL의 규칙은 permit 또는 deny로 작성한다. 상태 기반 inspect는 방화벽 검사 정책의 동작이며 일반 번호형 ACL의 세 번째 기본 명령이 아니다.

### Standard ACL과 Extended ACL

| 구분 | Standard | Extended |
| --- | --- | --- |
| 주요 판단 조건 | 출발지 IPv4 | 출발지·목적지 IP, 프로토콜, 포트 등 |
| 대표 번호 범위 | 1~99 | 100~199 |
| 확장 번호 범위 | 1300~1999 | 2000~2699 |
| 활용 | 특정 출발지 제한 | 서비스·대상별 세밀한 제어 |
| 일반적인 배치 기준 | 목적지 가까이 | 출발지 가까이 |

배치 기준은 불필요한 통신을 줄이는 설계 원칙이지 반드시 지켜야 하는 절대 규칙은 아니다. 정책 목적과 토폴로지, 관리 경로, 장비 부하에 따라 위치가 달라진다. 이번에는 본사 진입 구간에서 정책을 실습했다.

## 2. Wildcard Mask와 규칙 처리

![Wildcard Mask에서 비교할 비트와 무시할 비트의 구분](../../images/kt-cloud-bootcamp-20260518/wildcard.svg)

Wildcard Mask에서 0은 해당 비트를 비교하고 1은 해당 비트를 무시한다. 연속된 Subnet Mask의 반전으로 일반적인 네트워크 범위를 표현할 수 있지만 IOS ACL은 비연속 Wildcard Mask도 지원할 수 있다.

| 주소 표현 | Wildcard Mask | 의미 |
| --- | --- | --- |
| host 198.51.100.111 | 0.0.0.0 | 단일 호스트 |
| 198.51.100.0 | 0.0.0.255 | /24 범위 |
| 203.0.113.0 | 0.0.0.15 | /28 범위 |
| any | 255.255.255.255 | 모든 IPv4 주소 |

ACL은 작성된 조건의 실제 평가 순서에서 처음 일치한 규칙의 동작을 적용한다. 일치하는 규칙이 없으면 암묵적인 거부(implicit deny)가 적용된다. 따라서 허용 예외와 광범위한 거부 규칙의 순서가 중요하다.

![ACL에서 일치한 규칙의 결과를 적용하고 일치하지 않으면 다음 규칙을 확인하는 흐름](../../images/kt-cloud-bootcamp-20260518/acl-flow.svg)

예를 들어 특정 호스트만 웹서버의 HTTP 80번 포트로 접근하게 하려면 좁은 허용 예외를 먼저 두고, 나머지 출발지의 해당 서비스 접근을 차단한다. IOS의 번호형·이름형 ACL과 버전별 순서 편집 동작에는 차이가 있을 수 있으므로 실제 적용된 순서와 카운터를 show access-lists로 확인한다.

## 3. 적용 방향과 GNS3 토폴로지

![VMware VMnet과 R3-R4-R5 연결, R3 f0/0 inbound ACL 적용 위치](../../images/kt-cloud-bootcamp-20260518/gns3-acl.svg)

VMware에서 HQWEB과 BRCLIENT를 실행하고 GNS3에서 R3, R4, R5를 연결했다. 강사 자료의 라우터 번호와 개인 실습 장비 번호가 달랐으므로 실제 실습 기록에 맞게 R3-R4-R5로 구분했다.

다음 주소는 실제 관계를 유지하면서 공개 문서용 RFC 5737 주소로 치환한 격리 실습 예시다. 실제 인터넷 주소가 아니다.

| 구간 | 네트워크 | 주요 주소 |
| --- | --- | --- |
| HQ LAN / VMnet1 | 192.0.2.0/24 | HQWEB .111, R3 .2 |
| R3 ↔ R4 | 203.0.113.0/28 | R3 .1, R4 .2 |
| R4 ↔ R5 | 203.0.113.16/28 | R4 .18, R5 .19 |
| BR LAN / VMnet2 | 198.51.100.0/24 | BRCLIENT .111, R5 .2 |

지사에서 본사로 향하는 패킷은 R3의 f0/0으로 들어와 f0/1로 나간다. 따라서 같은 패킷도 f0/0 기준으로는 in, f0/1 기준으로는 out이다.

| 명령 | 의미 |
| --- | --- |
| access-list 1 ... | 규칙 목록 작성 |
| interface FastEthernet0/0 | 적용 인터페이스 선택 |
| ip access-group 1 in | 해당 인터페이스 수신 방향에 ACL 연결 |
| no ip access-group 1 in | 규칙 연결 해제 |
| no access-list 1 | 목록 자체 삭제 |

접근 제어는 적용 범위와 방향이 중요하다. 같은 인터페이스·방향·프로토콜에서 기존 ACL을 바꾸면 운영 중인 관리 세션이나 다른 서비스에도 영향이 생길 수 있다.

## 4. ACL 적용 전 기본 통신 확인

ACL 때문에 접속이 안 되는지, 애초에 라우팅이 되지 않는지 구분하려면 정책 적용 전에 통신을 확인해야 한다.

R3와 R5는 끝단 라우터이고 R4는 양쪽 LAN으로 전달하는 중간 라우터다. 아래는 문서용 주소로 재구성한 설정 예시다. 각 인터페이스와 서버의 IP·Gateway가 앞의 표대로 설정되어 있다는 전제다.

R3:

```text
ip route 0.0.0.0 0.0.0.0 203.0.113.2
```

R4:

```text
ip route 192.0.2.0 255.255.255.0 203.0.113.1
ip route 198.51.100.0 255.255.255.0 203.0.113.19
```

R5:

```text
ip route 0.0.0.0 0.0.0.0 203.0.113.18
```

| 확인 명령 | 점검 사항 |
| --- | --- |
| show ip interface brief | 인터페이스 주소 및 up/down 상태 |
| show ip route | 목적지 LAN 및 기본 경로 |
| show running-config | 실제 적용 설정 |
| ping | 지정 대상의 ICMP 도달 가능성 |
| curl | HTTP 응답 여부 |

기존 실습 메모에는 ACL 적용 전 HQWEB과 BRCLIENT의 통신 및 BRCLIENT의 웹 접속 성공 기록이 남아 있다. 이때 웹서버의 테스트 문구도 확인했다.

## 5. Scenario 1: 특정 출발지 전체 차단

목표는 BRCLIENT의 특정 IP에서 본사 방향으로 들어오는 IPv4 패킷을 차단하고 나머지를 허용하는 것이다. Standard ACL은 출발지 주소만 확인하므로 이 시나리오에 적합하다.

R3:

```text
configure terminal
access-list 1 deny host 198.51.100.111
access-list 1 permit any
interface FastEthernet0/0
 ip access-group 1 in
end
show access-lists
```

| 출발지 | 목적지 웹서버 | 당시 관찰 기록 |
| --- | --- | --- |
| 198.51.100.111 | 192.0.2.111 | HTTP 실패 |
| 198.51.100.112 | 192.0.2.111 | HTTP 성공 |

이 표의 IP는 치환한 주소이며 관찰 결과는 원래 실습 노트에 기록된 것이다. 동일 ACL에 해당하는 다른 IPv4 트래픽도 차단되는 것이 규칙의 의미이지만, 이 시나리오의 구체적 비교 기록은 HTTP 접속이다.

나머지 주소를 허용하는 permit any를 생략하면 의도하지 않은 차단이 발생할 수 있다.

## 6. Scenario 2: HTTP 80만 차단

두 번째 목표는 동일 출발지에서 특정 웹서버의 TCP 목적지 포트 80만 차단하는 것이다. ping과 SSH까지 막을 필요가 없으므로 Extended ACL을 사용한다.

> [!WARNING]
> 앞 시나리오에서 사용한 ACL은 인터페이스에서 적용 해제한 뒤 제거하는 흐름으로 정리했다. 아래는 독립된 실습 환경에서 정책을 교체하는 예시이며 운영 장비에서는 관리 연결과 원복 계획을 먼저 확인한다.

```text
configure terminal
interface FastEthernet0/0
 no ip access-group 1 in
exit
no access-list 1
access-list 111 deny tcp host 198.51.100.111 host 192.0.2.111 eq 80
access-list 111 permit ip any any
interface FastEthernet0/0
 ip access-group 111 in
end
show access-lists
```

| 트래픽 | 기록된 결과 | 판단 근거 |
| --- | --- | --- |
| HTTP TCP 80 | 실패 | 첫 번째 deny 규칙 |
| ICMP ping | 성공 | TCP 조건에 해당하지 않음 |
| SSH TCP 22 | 성공 | 목적지 포트가 80이 아님 |

같은 서버에서 ping과 SSH는 되는데 HTTP만 실패할 수 있다는 점을 확인한 실습이다. 서비스 단위 접근 제어가 필요한 이유를 보여준다.

이 규칙은 HTTP 내용 자체를 검사하지 않고 TCP 목적지 포트만 비교한다. TCP 443이나 다른 포트를 사용하는 서비스에는 같은 규칙이 적용되지 않는다.

## 7. Scenario 3: 한 호스트만 HTTP 접근 허용

이번에는 반대로 특정 호스트만 웹서버의 HTTP 접근을 허용하고 나머지 호스트는 차단한다. 다른 서버나 다른 서비스에 대한 통신은 유지하는 정책이다.

```text
configure terminal
interface FastEthernet0/0
 no ip access-group 111 in
exit
no access-list 111
access-list 111 permit tcp host 198.51.100.111 host 192.0.2.111 eq 80
access-list 111 deny tcp any host 192.0.2.111 eq 80
access-list 111 permit ip any any
interface FastEthernet0/0
 ip access-group 111 in
end
show access-lists
```

| 출발지 | 목적지 | HTTP | ping |
| --- | --- | --- | --- |
| 198.51.100.111 | 192.0.2.111 | 허용 | 허용 |
| 198.51.100.112 | 192.0.2.111 | 차단 | 허용 |
| 198.51.100.111 | 192.0.2.222 | 허용 | 허용 |
| 198.51.100.112 | 192.0.2.222 | 허용 | 허용 |

표는 원본 실습 메모에 정리된 시나리오 결과를 문서 주소로 옮긴 것이다. 다른 대상의 서비스 실행 여부와 개별 패킷 로그를 이번 글 작성 중 다시 측정한 것은 아니다.

광범위한 deny를 먼저 놓으면 허용하려는 호스트도 먼저 차단된다. 최종 permit ip any any는 이 실습의 요구가 다른 트래픽을 허용하는 것이기 때문에 포함했다. 운영 정책에서는 무조건 전체 허용을 추가하기보다 필요한 통신만 명시하는 방식을 검토해야 한다.

### 점검과 원복

| 증상 | 확인 |
| --- | --- |
| 모든 통신이 끊김 | 기본 경로, ACL 암묵적 deny, 적용 방향 |
| 특정 서비스만 실패 | 프로토콜, 목적지 포트, 규칙 순서 |
| 규칙을 넣어도 효과 없음 | 인터페이스 적용 여부 및 매치 카운터 |
| 관리 접속 장애 | 관리 경로, 기존 정책, 콘솔을 통한 원복 |

정책 변경 전후에 동일한 출발지와 목적지를 기준으로 허용되어야 하는 트래픽과 거부되어야 하는 트래픽을 함께 검사하는 것이 중요하다.

## 8. 클라우드 데이터센터와 가상화

오후 AWS 실습에 앞서 클라우드에서 인스턴스 생성이 여러 인프라 구성요소와 연결된다는 점을 배웠다.

| 방식 | 주요 특징 |
| --- | --- |
| Bare Metal | 물리 서버 직접 사용 |
| Server Virtualization | Hypervisor로 물리 자원을 여러 VM에 제공 |
| Cloud | API와 자동화를 통해 컴퓨트·네트워크·저장소 자원 제공 |
| Container | 커널 기능을 이용한 프로세스 실행 환경 격리 |

이 개념들은 서로 배타적인 발전 단계가 아니다. 클라우드에서도 Bare Metal, VM, Container를 함께 사용할 수 있다.

![인스턴스 요청과 제어·컴퓨트·스토리지·네트워크 역할의 개념적 관계](../../images/kt-cloud-bootcamp-20260518/cloud-nodes.svg)

| 역할 | 주요 업무 |
| --- | --- |
| Control | API, 인증, 정책 및 자원 요청 조율 |
| Compute | VM 실행, CPU·메모리 제공 |
| Storage | 블록·파일·객체 저장소 등 |
| Network | 가상 NIC, 가상 네트워크, 라우팅 및 접근 제어 |

이 도식은 수업의 일반적인 클라우드 플랫폼 역할 모델이며 AWS 내부의 물리 노드 토폴로지를 재현한 것은 아니다. 실제 사업자 구현에 따라 제어와 데이터 경로는 다르게 구성된다.

**Quorum**은 분산 시스템에서 합의나 의사결정에 필요한 조건을 의미한다. 다수결 방식의 투표 노드 3개라면 2개, 5개라면 3개가 일반적인 과반수다. 제품별 합의 프로토콜과 데이터 일관성 정책이 다르며, 과반수를 갖췄다는 사실만으로 모든 서비스의 정상 동작이 보장되지는 않는다. 네트워크 분할에서 중복 Primary 또는 Split-Brain을 방지하는 설계와 연결해서 이해했다.

## 9. AWS VPC·EC2 실습 설계

![AWS VPC의 두 Public Subnet, IGW, Route Table, Security Group 및 EC2 HTTP 접속 구조](../../images/kt-cloud-bootcamp-20260518/aws-vpc.svg)

오후에는 도쿄 리전(ap-northeast-1)에 VPC를 생성하고 Public Subnet 두 개와 Internet Gateway, Route Table을 설정했다. 첫 번째 Subnet에 Amazon Linux 2023 EC2 웹서버를 생성했다.

실제 주소·리소스 이름과 키 파일명은 공개용 예시로 치환하거나 생략했다.

| 구성 요소 | 기록 기반 설명 |
| --- | --- |
| Region | Tokyo, ap-northeast-1 |
| VPC CIDR | 10.20.0.0/24 (예시) |
| Public Subnet 1 | 10.20.0.0/26 (예시), 웹서버 배치 |
| Public Subnet 2 | 10.20.0.64/26 (예시), 확장 대비 |
| Internet Gateway | VPC에 연결 |
| Route Table | VPC local 및 0.0.0.0/0 → IGW |
| AMI | Amazon Linux 2023, 당시 기록 Kernel 6.1 |
| Instance Type | t3.micro, vCPU 2개·메모리 1GiB |
| EBS Root Volume | gp3, 8GiB |
| Public IPv4 | 자동 할당 |

두 번째 Subnet은 확장 설계를 위한 실습 구성이며, 이날 복수 서버의 고가용성 시험을 수행했다는 뜻은 아니다.

### /26 Subnet의 주소 계산

/24를 /26으로 나누면 64개씩 네 개의 주소 범위를 얻는다.

| CIDR | 주소 범위 |
| --- | --- |
| 10.20.0.0/26 | 10.20.0.0 ~ 10.20.0.63 |
| 10.20.0.64/26 | 10.20.0.64 ~ 10.20.0.127 |
| 10.20.0.128/26 | 10.20.0.128 ~ 10.20.0.191 |
| 10.20.0.192/26 | 10.20.0.192 ~ 10.20.0.255 |

일반 AWS VPC IPv4 Subnet에서는 처음 네 개 주소와 마지막 주소를 예약한다. 따라서 /26 한 개의 가용 주소는 64 - 5 = 59개다.

| 첫 번째 Subnet의 예약 예 | 역할 |
| --- | --- |
| 10.20.0.0 | 네트워크 주소 |
| 10.20.0.1 | VPC Router |
| 10.20.0.2 | AWS 예약, 해당 VPC의 DNS 주소와 연결 |
| 10.20.0.3 | AWS 향후 사용 예약 |
| 10.20.0.63 | 마지막 주소 예약 |

AWS VPC는 일반적인 IPv4 브로드캐스트를 지원하지 않더라도 마지막 주소를 예약한다. BYOIP 등 예외는 별도 기준을 확인해야 한다.

### 인터넷 연결

Public Subnet의 조건은 Route Table에서 인터넷으로 향하는 경로가 IGW를 가리키는 것이다. 인터넷에서 EC2에 직접 접근하려면 Public IPv4, 적절한 보안 정책 및 서비스 상태도 맞아야 한다.

IGW는 IPv4 인터넷 연결에서 인스턴스의 Private IPv4와 Public IPv4 사이의 1:1 주소 매핑을 제공한다. EC2의 OS 안에서 공인 IP를 직접 확인하지 못하더라도 정상적인 구조일 수 있다.

## 10. Security Group과 NACL

수업 당시 SG Inbound는 HTTP 80과 HTTPS 443을 IPv4 전체에 허용하고, SSH 22는 관리자의 공인 IP /32로 제한했다. Outbound는 기본 허용 설정이었다. HTTPS 허용 규칙이 있었더라도 TLS 서비스가 실제 구성되었다는 기록은 없다.

| 방향 | 프로토콜/포트 | 출발지 또는 대상 |
| --- | --- | --- |
| Inbound | TCP 80 | 0.0.0.0/0 (공개 웹 실습) |
| Inbound | TCP 443 | 0.0.0.0/0 (수업 설정) |
| Inbound | TCP 22 | 관리자의 공인 IP /32 |
| Outbound | 모든 트래픽 | 0.0.0.0/0 (실습 기본값) |

> [!WARNING]
> 실제 운영에서는 인터넷에 공개할 포트와 관리 포트를 구분하고 필요 없는 Inbound는 열지 않는다. 공개용 예시 SSH 주소는 198.51.100.25/32로 표시할 수 있다.

| 구분 | Cisco IPv4 인터페이스 ACL | AWS NACL | AWS Security Group |
| --- | --- | --- | --- |
| 적용 위치 | 라우터 인터페이스·방향 | Subnet | ENI 등 연결 리소스 |
| 판단 방식 | 첫 일치 규칙 | 번호 오름차순 첫 일치 | 허용 규칙 집합 |
| 동작 | Permit/Deny | Allow/Deny | Allow |
| 상태 추적 | 일반 ACL은 없음 | Stateless | Stateful |
| 응답 트래픽 | 필요한 방향 별도 허용 | 양방향 규칙 필요 | 추적된 연결의 반환 트래픽 허용 |

NACL에는 응답용 임시 포트에 대한 적절한 규칙도 필요할 수 있다. SG는 명시적인 deny 규칙을 만들지 않으며 허용되지 않는 신규 트래픽은 차단한다. 접근 제어 계층별 적용 위치와 상태 추적 방식이 다르다는 점이 오전 ACL 실습과 이어진다.

## 11. EC2 원격 접속 및 Apache 웹서버

AMI는 인스턴스를 만들기 위한 이미지다. Amazon Linux 2023의 일반적인 SSH 사용자는 ec2-user이며 Key Pair의 개인키는 로컬에 보관한다. 공개키는 인스턴스의 인증에 사용된다. PEM/PPK 등 개인키 형식은 사용하는 SSH 클라이언트의 지원 방식에 맞춘다.

문서화용 Public IPv4를 사용한 접속 명령 예시:

```bash
ssh -i ./example-key.pem ec2-user@203.0.113.77
```

실제 IP, 실제 개인키 또는 계정 정보는 이 글에 포함하지 않는다. 첫 접속 시에는 서버 Host Key fingerprint를 가능한 신뢰할 수 있는 경로에서 확인하고 등록한다.

EC2 접속 후 외부 IP와 도메인에 대한 ping 성공이 기록되어 있다. IP 기반 통신과 DNS 해석을 구분하기 위해 사용할 수 있는 점검이다. ICMP는 정책에 따라 차단될 수 있으므로 ping 실패만으로 인터넷 또는 DNS 장애라고 단정하지 않는다.

수업에서는 yum으로 httpd를 설치한 뒤 외부 웹페이지 HTML을 테스트 파일에 저장하고 Apache를 재시작했다. 공개 문서에서는 타 사이트 HTML을 복제하지 않고 직접 작성한 테스트 문서로 재구성했다. Amazon Linux 2023의 기본 패키지 관리 명령인 dnf를 사용한다.

```bash
sudo dnf install -y httpd
printf '<h1>EC2 web server test</h1>\n' | sudo tee /var/www/html/index.html
sudo systemctl enable --now httpd
systemctl status httpd
curl -I http://localhost/
ss -lntp
```

이 예시는 새 실습에서 웹서비스를 확인할 때 사용할 명령이며 기존 실습 당시의 그대로인 실행 로그는 아니다. 기존 메모에는 SSH 접속, 외부 IP 및 도메인 ping, Public IPv4를 통한 웹페이지 표시가 성공했다고 남아 있다.

정적 index.html의 내용만 변경할 때는 Apache 서비스 재시작이 일반적으로 필요하지 않다. 서비스 설정을 변경할 때는 문법 검증과 reload/restart 필요성을 구분한다.

## 12. 접근 실패 점검과 과금 리소스

| 증상 | 우선 확인 |
| --- | --- |
| SSH 연결 실패 | 인스턴스 상태, Public IPv4, IGW·Route Table, SG 22, 사용자와 키 |
| 외부 IP 통신 실패 | Route Table, Public IPv4, IGW, SG/NACL |
| IP 통신 정상, 도메인 실패 | DNS 설정과 이름 해석 |
| localhost HTTP 실패 | httpd 서비스, Listen 포트, DocumentRoot |
| localhost 정상, 외부 HTTP 실패 | Public IPv4, SG 80, NACL, OS 방화벽 및 경로 |

실습 노트에는 인스턴스 종료 후 EC2 볼륨 목록에 남은 볼륨이 없는 것을 확인했다는 기록도 있다. 다른 모든 AWS 리소스와 실제 과금이 0원이었다는 결과까지는 확인할 수 없다.

| 리소스 | 실습 종료 시 확인 |
| --- | --- |
| EC2 | Stop과 Terminate 구분, 필요한 데이터 보존 |
| EBS | DeleteOnTermination 설정 및 남은 볼륨 |
| Public IPv4 / Elastic IP | 불필요한 주소 할당 여부 |
| NAT Gateway / Load Balancer | 이후 실습 등에서 만든 자원 잔존 여부 |
| Snapshot / RDS / 기타 리소스 | 백업·저장 및 실행 비용 발생 여부 |
| Billing | 리전별 자원과 비용 대시보드 확인 |

> [!WARNING]
> EC2를 Terminate하기 전에 필요한 데이터와 복구 방법을 확보해야 한다. 실습에서는 자원 종료가 목적이지만 실제 운영 데이터는 먼저 백업·영향을 검토한다.

## 13. 학습 정리

GNS3에서는 먼저 라우팅이 정상인지 확인하고 원하는 트래픽만 ACL로 제어했다. AWS에서도 VPC와 Route Table로 통신 경로를 만들고, SG와 NACL로 접근을 제어하며 Linux에서 실제 웹서비스가 실행되는지 확인했다.

통신 경로, 접근 정책, 애플리케이션 실행 상태는 서로 다른 확인 대상이다. ping, SSH, HTTP의 결과를 비교하면 장애가 발생한 계층을 좁혀 나갈 수 있다.

## 참고 자료

- [Cisco - Configure IP Access Lists](https://www.cisco.com/c/en/us/support/docs/security/ios-firewall/23602-confaccesslists.html)
- [Cisco - Creating an IP Access List and Applying It to an Interface](https://www.cisco.com/en/US/docs/ios-xml/ios/sec_data_acl/configuration/15-2mt/sec-create-ip-apply.html)
- [RFC 5737 - IPv4 문서화용 주소](https://datatracker.ietf.org/doc/rfc5737/)
- [AWS - Subnet CIDR blocks](https://docs.aws.amazon.com/vpc/latest/userguide/subnet-sizing.html)
- [AWS - Internet Gateway](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html)
- [AWS - VPC infrastructure security](https://docs.aws.amazon.com/vpc/latest/userguide/infrastructure-security.html)
- [AWS - EC2 웹서버 설치](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_Tutorials.WebServerDB.CreateWebServer.html)
- [AWS - EC2 instance state changes](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-lifecycle.html)
