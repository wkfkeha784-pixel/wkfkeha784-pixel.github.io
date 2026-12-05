---
title: "05.15 - NAT/PAT, GRE 터널 및 3-Tier 아키텍처"
date: 2026-12-03
draft: false
record_period: "학습일 2026.05.15"
description: "GNS3 Static NAT와 Dynamic PAT 구성, Linux 웹서버 접속, AWS 3-Tier 구조, GRE 패킷 분석과 IPsec VPN."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 1주차"]
record_type: "daily"
study_date: "2026-05-15"
tags: ["KT Cloud Bootcamp", "Network", "GNS3", "Linux", "AWS", "Security"]
---

전날 구성한 본사 웹서버와 지사 클라이언트를 이용해 NAT/PAT를 설정했다. 공인 주소로 내부 웹서버에 접속하는 실습에서 출발해 GRE 터널을 통한 사설망 통신과 Wireshark 패킷 분석까지 진행한 날이다. Web/WAS/DB 구조와 AWS VPC, IPsec VPN도 함께 공부했다.

[부트캠프 1주차 학습기록](../kt-cloud-bootcamp-week-01/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. MAC 주소와 라우터의 패킷 처리

| 용어 | 의미 |
| --- | --- |
| MAC (Media Access Control) Address | 이더넷 프레임 전달에 사용하는 일반적인 48비트 링크 계층 주소 |
| OUI (Organizationally Unique Identifier) | 조직 식별자. 일반적인 전역 관리 MAC 주소의 앞 24비트에서 볼 수 있다 |
| NIC (Network Interface Card) | 네트워크에 연결하는 물리 또는 가상 인터페이스 |
| Routing | 목적지에 따라 경로를 결정하는 과정 |
| Forwarding | 결정된 경로에 따라 패킷을 전달하는 과정 |

MAC 주소는 링크마다 사용되며 라우터를 통과할 때 이더넷 헤더는 해당 링크에 맞게 새로 구성된다. 가상 NIC나 무작위화된 MAC도 있으므로 OUI만 보고 제조사를 항상 확정할 수는 없다.

| 처리 요소 | 역할 |
| --- | --- |
| ACL (Access Control List) | 조건에 맞는 패킷을 허용하거나 거부 |
| NAT/PAT | 필요한 주소·포트 변환 |
| Routing Table | 목적지 Prefix와 전달 경로 조회 |
| Queue | 전송을 기다리는 패킷 저장 |
| Forwarding | 적절한 인터페이스로 전달 |

수업에서는 패킷 수신, ACL, NAT, 경로 조회, 전달의 개념적 흐름을 공부했다. 실제 처리 순서가 모든 장비에서 고정된 것은 아니다. Cisco IOS의 대표적인 Inside-to-Outside 처리는 경로 조회 후 출발지 NAT를 적용하고, Outside-to-Inside에서는 목적지 NAT 후 경로를 조회한다. 기능 조합과 플랫폼에 따라 달라질 수 있다.

### Queue와 QoS

**QoS (Quality of Service)**: 트래픽 종류에 따라 대역폭, 우선순위, 지연 등을 관리하는 기능.

| 방식 | 의미 | 주의점 |
| --- | --- | --- |
| FIFO (First In, First Out) | 먼저 들어온 패킷부터 처리 | 지연에 민감한 트래픽도 기다림 |
| PQ (Priority Queuing) | 높은 우선순위 큐를 먼저 처리 | 낮은 순위 큐의 기아 상태 가능 |
| WFQ (Weighted Fair Queuing) | 흐름별 가중치에 따라 전송 기회 배분 | 실제 동작은 장비의 스케줄러에 따라 다름 |

QoS는 물리 회선의 대역폭을 늘리는 기능이 아니다. 혼잡 상태에서 제한된 자원을 어떻게 배분할지를 결정한다.

## 2. L4와 L7 Load Balancer

![L4 포트 기반 분산과 L7 HTTP 경로 기반 분산 비교](../../images/kt-cloud-bootcamp-20260515/load-balancer.svg)

| 구분 | L4 | L7 |
| --- | --- | --- |
| 판단 정보 | IP, TCP/UDP 포트, 연결 정보 | HTTP Host, URL Path, Header |
| 예시 | TCP 80 연결 분산 | /api와 /static을 다른 대상으로 전달 |
| AWS 서비스 예 | NLB (Network Load Balancer) | ALB (Application Load Balancer) |
| 활용 | TCP/UDP 서비스 | HTTP 기반 웹/API 서비스 |

Load Balancer는 여러 서버에 요청을 분산한다. Health Check로 장애 대상을 제외하는 구성도 가능하다. HTTPS의 요청 경로로 분기하려면 해당 장비가 TLS를 종료하는 등 HTTP 정보를 확인할 수 있어야 한다. 로드밸런서의 정상 상태와 개별 백엔드 서비스의 정상 상태는 별도로 점검한다.

## 3. NAT/PAT 방식 선택

| 방식 | 매핑 방식 | 대표 사용 |
| --- | --- | --- |
| Static NAT | 고정 IP 1:1 | 고정 주소로 접근하는 서버 |
| Dynamic NAT | 주소 Pool에서 임시 할당 | 여러 외부 주소를 동적으로 사용 |
| Static PAT | 고정 IP·포트 매핑 | 외부 특정 포트를 내부 서비스로 전달 |
| Dynamic PAT | 공유 IP 및 연결별 포트 | 내부 클라이언트의 외부 통신 |

이번 토폴로지에서 R1은 HQWEB의 주소를 Static NAT로 공개하고 R3는 BRCLIENT의 외부 통신에 Dynamic PAT를 적용했다. Dynamic NAT도 비교 개념으로 공부했으며, 아래 구체적인 명령과 관찰 결과는 Static NAT 및 Dynamic PAT에 관한 것이다.

NAT는 주소 변환 기술이며 모든 접속을 허용하는 보안 정책은 아니다. 주소 매핑과 접근 제어를 구분해야 한다.

## 4. GNS3 본사·지사 NAT/PAT 실습

![R3 Dynamic PAT와 R1 Static NAT를 거치는 HTTP 요청 흐름](../../images/kt-cloud-bootcamp-20260515/nat-path.svg)

GNS3에서 R1, ISP 역할 라우터, R3를 구성하고 Cloud 노드로 VMware VMnet1·VMnet2를 연결했다. 중간 라우터는 실습에서 KT라는 이름을 사용했지만 실제 통신사 네트워크는 아니다.

아래는 연결 관계와 인터페이스 역할을 유지하면서 RFC 5737 문서화용 IPv4 주소로 치환한 예시다. 실제 공인 IP나 원본 설정이 아니며 중간 링크와 공개 주소 Pool은 겹치지 않도록 /28로 나누었다.

| 구간 | 예시 네트워크 | 주요 주소 |
| --- | --- | --- |
| HQ LAN / VMnet1 | 192.0.2.0/24 | HQWEB .111, R1 .2 |
| R1 ↔ ISP | 203.0.113.0/28 | R1 .1, ISP .2 |
| ISP ↔ R3 | 203.0.113.16/28 | ISP .18, R3 .19 |
| BR LAN / VMnet2 | 198.51.100.0/24 | BRCLIENT .111, R3 .2 |
| R1 공개 주소 Pool | 203.0.113.32/28 | HQWEB 매핑 .37 |

| 실습 도구 | 역할 |
| --- | --- |
| Dynamips | Cisco 라우터 에뮬레이터 |
| Auto Idle PC | 에뮬레이터의 불필요한 CPU 사용량을 줄이는 설정 |
| MobaXterm | 라우터 콘솔 접속 도구 |
| localhost 콘솔 | GNS3가 로컬에서 제공하는 콘솔 포트 |

원본 기록에는 라우터별 로컬 Telnet 콘솔 접속이 정리되어 있다. 격리된 실습 환경의 콘솔 접속이며 운영 장비 원격 관리에 평문 Telnet을 권장하는 것은 아니다.

### 기본 경로와 공개 주소 대역 경로

R1:

```text
ip route 0.0.0.0 0.0.0.0 203.0.113.2
```

R3:

```text
ip route 0.0.0.0 0.0.0.0 203.0.113.18
```

ISP 역할 라우터:

```text
ip route 203.0.113.32 255.255.255.240 203.0.113.1
```

ISP는 고객 내부 LAN 대신 외부 링크 및 R1에 할당된 공개 주소 대역의 경로를 알고 있는 상황을 가정한다. NAT 설정만 추가한다고 외부에서 자동으로 도달 가능한 것은 아니다.

```text
S* 0.0.0.0/0 [1/0] via 203.0.113.2
```

주소를 치환한 IOS 출력 예시다. S는 Static Route, 별표는 후보 기본 경로, [1/0]은 Administrative Distance와 Metric이다. Administrative Distance는 동일한 목적지 Prefix에 대한 경로 출처 선호도를 판단할 때 쓰이며 패킷 전달에서는 Longest Prefix Match도 고려한다.

## 5. R1 Static NAT 설정

| 구분 | 예시 |
| --- | --- |
| Inside Local | 192.0.2.111 (HQWEB) |
| Inside Global | 203.0.113.37 (외부 매핑 주소) |
| Inside 인터페이스 | FastEthernet0/1 |
| Outside 인터페이스 | FastEthernet0/0 |

실습 명령 형식을 공개용 주소로 재구성했다. 인터페이스 주소, 기본 게이트웨이 및 앞서 설명한 라우팅이 정상이라는 전제에서 NAT 부분만 보여준다.

```text
configure terminal
ip nat inside source static 192.0.2.111 203.0.113.37
interface FastEthernet0/0
 ip nat outside
exit
interface FastEthernet0/1
 ip nat inside
end
show ip nat translations
show ip nat statistics
```

외부에서 매핑 주소로 들어오는 패킷은 R1에서 목적지가 HQWEB의 내부 주소로 변환된다. 해당 서버의 응답에는 반대 방향의 주소 변환이 적용된다. 고정 매핑을 구성해도 방화벽에서 허용된 서비스만 접근할 수 있도록 제한해야 한다.

## 6. R3 Dynamic PAT 설정

BRCLIENT가 외부로 나갈 때 R3의 외부 인터페이스 IP를 공유한다.

```text
configure terminal
access-list 1 permit 198.51.100.0 0.0.0.255
ip nat inside source list 1 interface FastEthernet0/0 overload
interface FastEthernet0/1
 ip nat inside
exit
interface FastEthernet0/0
 ip nat outside
end
show ip nat translations
show ip nat statistics
```

원본 수업에서는 access-list 1 permit any를 사용했다. 위 예시는 변환 대상을 지사 LAN으로 제한하여 의도를 명확히 했다. 0.0.0.255는 /24 범위의 주소를 매칭하는 와일드카드 마스크다. NAT에서 참조하는 ACL은 변환 대상을 선택한다. 인터페이스에 적용하는 보안 ACL과는 역할이 다르며 매칭되지 않은 패킷이 무조건 차단되는 것은 아니다.

| 명령 요소 | 의미 |
| --- | --- |
| list 1 | NAT 대상 ACL |
| interface FastEthernet0/0 | 변환에 사용할 외부 주소 |
| overload | 여러 연결의 주소와 포트를 구분 |
| ip nat inside / outside | NAT 관점의 내부·외부 방향 지정 |

### 양쪽 라우터에서 주소가 변하는 과정

아래 포트는 설명용으로 선정했으며 당시 캡처에서 측정한 값은 아니다.

| 위치 | 출발지 | 목적지 |
| --- | --- | --- |
| BRCLIENT | 198.51.100.111:51000 | 203.0.113.37:80 |
| R3 PAT 이후 | 203.0.113.19:40001 | 203.0.113.37:80 |
| R1 NAT 이후 | 203.0.113.19:40001 | 192.0.2.111:80 |

응답에서는 R1이 출발지 주소를 공개 매핑 주소로 바꾸고 R3가 목적지 주소와 포트를 원래 클라이언트 연결로 되돌린다. 양방향 라우팅과 변환 상태가 모두 필요하다.

## 7. Linux 웹서버와 접속 결과

5월 15일 Linux 웹서버 전용 노트는 Daily/Weekly Review에 남은 흔적을 기반으로 복원한 문서다. 정확한 실행 로그나 화면이 모두 남은 원본은 아니므로, 설치 절차와 관찰 결과를 구분한다.

아래는 복원 기록과 전날 실습에 남은 설치·실행 절차를 정리한 예시다.

```bash
sudo yum -y install httpd
sudo systemctl start httpd
sudo systemctl enable httpd
printf '<h1> GO KIA TIGERS </h1>\n' | sudo tee /var/www/html/index.html
```

| 명령 | 확인 내용 |
| --- | --- |
| systemctl status httpd | 서비스 상태 |
| curl http://localhost/ | 로컬 HTTP 응답 |
| ss -lntp | TCP Listen 포트 및 프로세스 |
| ip addr | 주소 및 인터페이스 |
| ip route | 경로와 기본 Gateway |
| sudo firewall-cmd --get-active-zones | 활성 방화벽 Zone |

당시에는 실습 편의를 위해 firewalld를 중지한 흔적이 있다. 운영 환경에서는 실제 Zone과 출발지, 서비스 포트를 확인하고 필요한 범위만 허용한다. 방화벽을 끄는 대신 문제의 계층을 좁혀가는 것이 안전하다.

### NAT/PAT 실습 메모에 남은 관찰 결과

| 검사 | 당시 기록 |
| --- | --- |
| BRCLIENT → HQWEB 공개 주소 HTTP | 테스트 페이지 GO KIA TIGERS 표시 |
| BRCLIENT → HQWEB 공개 주소 SSH | 원격 접속 성공 기록 |
| SSH 후 hostname -I | HQWEB 주소 및 별도 가상 브리지로 추정되는 주소 표시 |

이 결과는 NAT/PAT 실습 노트에 남아 있는 관찰이며 모든 개별 NAT 변환 테이블과 패킷을 전수 검증한 결과는 아니다.

추가 IP가 libvirt 가상 브리지일 가능성이 있다는 설명도 있다. 실제 인터페이스 확인 결과는 확정되어 있지 않다. 운영 환경에서는 ip addr와 ip link로 어느 인터페이스의 주소인지 확인한다.

| 구분 | SSH | HTTP |
| --- | --- | --- |
| 목적 | 원격 관리 | 웹 요청·응답 |
| 기본 TCP 포트 | 22 | 80 |
| 보안 | 암호화된 연결 | 일반 HTTP는 평문 |
| 접근 정책 | 관리망·VPN 등 제한 | 필요한 서비스만 공개 |

> [!WARNING]
> Static NAT를 적용했다고 관리용 SSH를 인터넷 전체에 노출할 필요는 없다. 웹서비스는 HTTPS, 관리 접속은 제한된 경로를 사용하는 것이 적절하다.

## 8. Web/WAS/DB와 AWS 3-Tier

![Public Subnet의 ALB와 Private App 및 Isolated DB, 별도 NAT outbound 경로](../../images/kt-cloud-bootcamp-20260515/three-tier.svg)

| 계층 | 역할 | 예시 |
| --- | --- | --- |
| Web Server | 정적 파일 제공, Reverse Proxy | Apache httpd, Nginx |
| WAS (Web Application Server) | 비즈니스 로직과 동적 요청 처리 | Tomcat, Spring Boot 기반 앱 |
| DB (Database) | 데이터 저장 및 조회 | PostgreSQL, MySQL |

정적 콘텐츠는 반드시 WAS나 DB까지 거칠 필요가 없다. 로그인이나 주문처럼 데이터가 필요한 요청은 애플리케이션 계층이 DB와 통신한다. RDBMS는 관계형 모델과 SQL을 기반으로 하며 NoSQL은 문서·키값 등 다양한 모델을 제공한다. 조회 패턴과 트랜잭션, 일관성 및 운영비용에 따라 선택한다.

### AWS VPC 구성

| 요소 | 역할 |
| --- | --- |
| VPC (Virtual Private Cloud) | 논리적으로 격리된 AWS 네트워크 |
| Subnet | 한 AZ에 속하는 IP 주소 범위 |
| IGW (Internet Gateway) | VPC의 인터넷 연결 |
| Public NAT Gateway | 내부에서 시작한 IPv4 외부 연결의 주소 변환 |
| Security Group | 상태를 추적하는 리소스 수준 접근 제어 |
| NACL (Network ACL) | 서브넷 수준 Stateless 접근 제어 |

| 서브넷 역할 | 기본 경로 예시 |
| --- | --- |
| Public | 0.0.0.0/0 → IGW |
| Private App (외부 통신 필요) | 0.0.0.0/0 → Public NAT Gateway |
| Isolated DB | 인터넷 기본 경로 없음 |

Public Subnet의 EC2가 IPv4 인터넷과 직접 통신하려면 공인 IPv4 주소 또는 Elastic IP와 적절한 접근 정책도 필요하다. 인터넷 연결 ALB를 Public Subnet에 배치하고 Web/WAS는 Private Subnet에 둘 수 있다.

Public NAT Gateway는 대표적인 IPv4 인터넷 연결에서 NAT Gateway의 사설 주소로 변환하고 IGW가 연결된 Elastic IP로 매핑한다. 외부 사용자가 새로운 연결을 시작하는 공개 진입점은 아니다. S3 같은 서비스에는 VPC Endpoint로 접근하는 방법도 있다.

### 계층 간 접근 제어

| 연결 | 허용 예시 |
| --- | --- |
| 사용자 → ALB | HTTPS 443 |
| ALB → Web/App | 대상 그룹 서비스 포트 |
| Web/App → DB | 필요한 DB 포트, 애플리케이션에서만 접근 |
| 외부 사용자 → DB | 직접 연결 차단 |

그림은 개념 설명이며 이날 AWS에 실제 배포한 결과는 아니다. 운영 시에는 여러 AZ로 서비스와 필요한 NAT 경로를 분산하고 장애 격리와 복구, 비용을 고려한다. Multi-AZ는 특정 AZ에 DB, 다른 AZ에 백업을 반드시 배치한다는 의미가 아니다.

## 9. GRE 터널 구성

**GRE (Generic Routing Encapsulation)**: 원래 패킷을 GRE Header와 외부 IP Header로 감싸 전달하는 터널링 기술.

![R1과 R3의 물리적 ISP 경로와 논리 GRE Tunnel0](../../images/kt-cloud-bootcamp-20260515/gre-tunnel.svg)

NAT/PAT 실습에서는 공개 매핑 주소를 이용했다. 이번에는 원래 내부 주소를 보존하면서 본사와 지사를 연결하기 위해 GRE를 사용했다. ISP는 외부 터널 종단 주소로 전달하므로 내부 LAN 경로를 직접 알 필요가 없다.

> [!WARNING]
> 원본에는 기존 NAT inside/outside 인터페이스 지정을 제거한 후 GRE로 전환한 기록이 있다. 실습을 위한 전환이며 운영 장비의 기존 NAT 정책을 무조건 제거하라는 뜻은 아니다. 실제 변경 전 영향과 원복 방법을 확인해야 한다.

### 터널 주소 및 설정

앞 절의 문서화용 주소를 사용하고 Tunnel0에는 203.0.113.48/28을 예시로 배정했다.

| 항목 | R1 | R3 |
| --- | --- | --- |
| Tunnel0 | 203.0.113.49/28 | 203.0.113.50/28 |
| Tunnel Source | f0/0 (203.0.113.1) | f0/0 (203.0.113.19) |
| Tunnel Destination | 203.0.113.19 | 203.0.113.1 |
| 상대 LAN | 198.51.100.0/24 | 192.0.2.0/24 |

R1:

```text
configure terminal
interface Tunnel0
 ip address 203.0.113.49 255.255.255.240
 tunnel source FastEthernet0/0
 tunnel destination 203.0.113.19
exit
ip route 198.51.100.0 255.255.255.0 203.0.113.50
end
```

R3:

```text
configure terminal
interface Tunnel0
 ip address 203.0.113.50 255.255.255.240
 tunnel source FastEthernet0/0
 tunnel destination 203.0.113.1
exit
ip route 192.0.2.0 255.255.255.0 203.0.113.49
end
```

Tunnel0은 논리 인터페이스다. 터널 외부 종단은 기존 물리 네트워크 경로를 통해 도달해야 한다. 터널 목적지를 자신의 Tunnel0으로 재귀 라우팅하면 정상 동작하지 않을 수 있다.

### 터널 점검 순서

| 단계 | 확인 |
| --- | --- |
| Underlay | 상대 외부 종단 주소 도달 가능성 |
| Tunnel0 | show ip interface brief, show interface Tunnel0 |
| 터널 통신 | 상대 Tunnel0 주소 ping |
| 내부 경로 | show ip route, 상대 LAN 주소 ping |
| 서비스 | BRCLIENT → HQWEB 내부 주소 HTTP |
| 패킷 | ISP 방향 링크에서 GRE 캡처 |

인터페이스 up/up만으로 상대 LAN과 HTTP 서비스가 정상이라는 뜻은 아니다. Daily Review에는 사설 IP 간 ping 성공, BRCLIENT에서 HQWEB 사설 주소로 웹 접속 가능했다는 기록이 있다. 위 예시 설정을 이번 글 작성 중 재실행한 것은 아니다.

## 10. Wireshark에서 GRE 패킷 확인

![GRE HTTP 응답의 Outer IP, Inner IP, TCP 및 HTTP 데이터 구조](../../images/kt-cloud-bootcamp-20260515/gre-packet.svg)

GRE 헤더는 캡슐화된 R1-ISP 또는 ISP-R3 링크에서 확인한다. 본사·지사 LAN 내부는 캡슐화 전후의 원본 패킷이 보일 수 있다.

Wireshark Display Filter:

```text
gre
ip.proto == 47
```

47은 TCP/UDP 포트가 아닌 IP Protocol 번호다.

### 강사 실습 화면의 관찰 기록

```text
eth : ip : gre : ip : tcp : http : data-text-lines
```

| 항목 | 주소를 치환한 기록 |
| --- | --- |
| Outer IP | 203.0.113.1 → 203.0.113.19 |
| GRE | 캡슐화 헤더 |
| Inner IP | 192.0.2.111 → 198.51.100.111 |
| TCP | Source Port 80, Destination Port 52396 |
| HTTP | HTTP/1.1 200 OK |
| HTTP Body | GO KIA TIGERS 테스트 페이지 |

첫 번째 IP는 외부 터널 전달 주소, 두 번째 IP는 실제 원본 통신 주소다. 이 기록은 강사 실습 화면을 정리한 내용이며 개인 PCAP 파일을 다시 분석한 결과는 아니다.

GRE가 HTTP 데이터를 암호화하지 않으므로 위와 같은 평문 응답이 보일 수 있다. 기본 IPv4 외부 헤더 20바이트(옵션 없음)와 GRE 기본 헤더 4바이트만으로도 추가 오버헤드가 생긴다. GRE 옵션과 IPsec이 더해지면 MTU와 단편화 가능성도 고려해야 한다.

### GNS3 캡처가 시작되지 않을 때

원본에는 Cannot capture because there is no running device on this link 메시지와 점검 방법도 남아 있다.

| 확인 대상 | 점검 |
| --- | --- |
| GNS3 라우터 | 장비 실행 여부와 선택 링크 |
| Dynamips | 에뮬레이터 프로세스 상태 |
| Wireshark | 실행 및 캡처 연동 |
| 캡처 위치 | GRE 외부 링크인지 확인 |

장비 실행 상태나 링크 선택 문제는 원인 후보일 뿐, 특정 원인이나 조치 후 성공이 확인된 것은 아니다.

## 11. GRE와 IPsec VPN

| 구분 | GRE | IPsec |
| --- | --- | --- |
| 목적 | 캡슐화 및 논리 터널 | IP 계층 통신 보호 |
| 암호화 | 자체 제공 없음 | ESP 구성에 따라 제공 |
| 무결성·인증 | 암호학적 보호 없음 | 정책 및 보안 프로토콜에 따라 제공 |
| 대표 활용 | 원격 네트워크 간 논리 경로 | Site-to-Site VPN |

**IPsec (Internet Protocol Security)**: IP 계층에서 통신을 보호하는 프로토콜 모음.

| 용어 | 의미 |
| --- | --- |
| Authentication | 상대 또는 데이터 출처의 신뢰성 확인 |
| Integrity | 데이터 변조 여부 확인 |
| Encryption | 데이터 기밀성 보호 |
| ESP (Encapsulating Security Payload) | 설정에 따라 암호화와 무결성 등 제공 |
| IKE (Internet Key Exchange) | 보안 연결 및 키 협상 |

GRE over IPsec은 GRE의 캡슐화 기능에 IPsec 보호를 결합한다. IPsec 자체 터널 모드로 사설망을 연결할 수도 있으므로 모든 VPN에서 GRE가 필요한 것은 아니다. GRE 내부에 HTTPS나 SSH를 사용하면 해당 애플리케이션 데이터는 별도로 암호화될 수 있다.

이날은 GRE의 보안 한계를 관찰하고 IPsec의 필요성을 공부했다. 실제 IPsec VPN 구성과 암호화 패킷 검증을 완료했다는 기록은 없다.

## 12. Hybrid Cloud: S3와 MinIO

![온프레미스 MinIO에서 VPN과 S3 Interface Endpoint를 거치는 선택적 사설 접근 구조](../../images/kt-cloud-bootcamp-20260515/hybrid.svg)

| 구성 요소 | 역할 |
| --- | --- |
| On-premise | 조직이 자체 운영하는 서버·네트워크 환경 |
| Amazon S3 | AWS 객체 스토리지 |
| MinIO | S3 API 호환 객체 스토리지 소프트웨어 |
| Site-to-Site VPN | 네트워크 사이의 보호된 연결 |
| Customer Gateway Device | 고객 측 VPN 장비 |
| Virtual Private Gateway / Transit Gateway | AWS 측 VPN 연결 대상 |

수업에서는 온프레미스 MinIO와 S3 사이에 백업 또는 동기화를 구성하는 시나리오를 공부했다. AWS의 Customer Gateway 리소스는 고객 장비의 정보를 표현하고 실제 VPN 터널은 고객 측 장비와 AWS 측 VPN 대상 사이에 연결된다.

S3는 VPC 안에 일반 EC2처럼 배치하는 서버가 아니다. 온프레미스에서 VPN을 통해 S3에 비공개로 접근하려면 S3 Interface Endpoint와 적절한 DNS, 라우팅, 보안 정책을 구성할 수 있다. S3 Gateway Endpoint는 VPC 외부의 온프레미스에서 VPN 너머로 직접 사용할 수 없다.

> [!NOTE]
> VPN을 연결한다고 객체가 자동으로 복제되지는 않는다. 전송 도구, 권한, TLS, 버킷 정책, 암호화와 복구 검증이 별도로 필요하다. 공개 S3 HTTPS API로 접근하는 방법도 있으므로 VPN이 모든 백업에 필수인 것은 아니다.

| 운영 확인 | 질문 |
| --- | --- |
| 경로 | VPN, DNS, Endpoint 경로가 정상인가? |
| 권한 | 필요한 객체에만 접근하도록 제한했는가? |
| 데이터 | 백업 범위, 버전 및 보존 정책이 맞는가? |
| 복구 | 실제 복원 시험 및 무결성 확인을 했는가? |
| 비용 | 전송·저장·Endpoint·VPN 비용은 적절한가? |

이는 설계 개념이며 당일 S3와 MinIO 사이의 동기화나 실제 AWS VPN 구축을 수행했다는 결과는 아니다.

## 13. 실습 점검과 첫 주 정리

| 증상 | 우선 확인 |
| --- | --- |
| NAT 외부 주소 HTTP 접속 불가 | httpd 및 80번 포트, R1 Static NAT, ISP 경로 |
| 지사에서 외부 통신 불가 | R3 PAT ACL, inside/outside, 기본 경로 |
| 터널 종단은 도달하나 상대 LAN 접속 실패 | Tunnel0, 상대 LAN 및 반환 경로, 방화벽 |
| ping 성공 후 HTTP 실패 | 서비스 상태, 포트, 실제 HTTP 응답과 로그 |
| GRE 평문 HTTP 관찰 | IPsec 또는 애플리케이션 계층 암호화 설계 |

첫 주는 주소, 서브넷, 라우팅에서 시작해 실제 웹서버 접속과 터널링까지 이어졌다. 같은 서비스라도 NAT 매핑을 통한 접근과 GRE를 통한 원본 주소 접근의 경로가 다르며, 통신 가능성과 보안은 별개의 검증 항목이다.

## 참고 자료

- [Cisco - Understand the NAT Order of Operation](https://www.cisco.com/c/en/us/support/docs/ip/network-address-translation-nat/6209-5.html)
- [Cisco - NAT FAQ](https://www.cisco.com/c/en/us/support/docs/ip/network-address-translation-nat/26704-nat-faq-00.html)
- [RFC 3022 - Traditional NAT](https://datatracker.ietf.org/doc/rfc3022/)
- [RFC 5737 - IPv4 문서화용 주소](https://datatracker.ietf.org/doc/rfc5737/)
- [RFC 2784 - GRE](https://datatracker.ietf.org/doc/rfc2784/)
- [RFC 4301 - IP Security Architecture](https://www.rfc-editor.org/info/rfc4301/)
- [AWS - Internet Gateway](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html)
- [AWS - NAT Gateway 사용 사례](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-scenarios.html)
- [AWS - VPC 동작 방식](https://docs.aws.amazon.com/vpc/latest/userguide/how-it-works.html)
- [AWS - S3 Interface Endpoint](https://docs.aws.amazon.com/AmazonS3/latest/userguide/privatelink-interface-endpoints.html)
- [AWS - S3 Gateway Endpoint](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html)
