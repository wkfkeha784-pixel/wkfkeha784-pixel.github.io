---
title: "09.14 - Site-to-Site IPsec VPN과 AWS Client VPN"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.14"
description: "GNS3의 IPsec VPN부터 AWS Client VPN의 인증서, VPC 연결, 접근 정책과 사설 IP 통신 검증까지 정리했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 17주차"]
record_type: "daily"
study_date: "2026-09-14"
slug: "kt-cloud-bootcamp-20260914"
tags: ["AWS", "VPN", "IPsec", "IKE", "PKI", "OpenVPN", "Network"]
---

본사와 지사처럼 서로 다른 네트워크를 연결하는 VPN과, 외부 사용자가 클라우드 사설 네트워크에 접속하는 VPN을 공부했다. GNS3에서는 IPsec으로 두 LAN을 연결하고 Wireshark에서 ESP 패킷을 확인했다. AWS에서는 인증서를 준비해 Client VPN을 설정한 뒤 외부 Ubuntu에서 EC2 사설 주소로 통신했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. VPN의 연결 대상과 선택 기준

VPN(Virtual Private Network, 가상 사설망)은 공용망을 이용하면서 인증과 암호화 등을 통해 논리적으로 분리된 통신 경로를 제공한다.

| 방식 | 연결 대상 | 선택 상황 |
| --- | --- | --- |
| Site-to-Site VPN | 네트워크와 네트워크 | 본사–지사, 온프레미스–클라우드 |
| Remote Access VPN | 사용자 장치와 사설망 | 원격 운영자, 출장 및 재택 근무 |
| AWS Direct Connect | 고객 네트워크와 AWS 전용 연결 | 지속적인 대용량 통신 및 전용 연결 요구 |

Direct Connect는 전용 연결 서비스로, VPN과 같은 암호화가 자동으로 제공된다고 가정하지 않는다. 비용, 구축 시간, 대역폭, 보안 요구와 장애 시 대체 경로를 함께 고려한다.

GRE(Generic Routing Encapsulation)는 다양한 프로토콜의 패킷을 터널에 넣는 방식이지만 암호화 자체를 제공하지는 않는다. IPsec과 조합하면 필요한 트래픽의 기밀성과 무결성을 보호할 수 있다.

## 2. GNS3에서 Site-to-Site IPsec 구성

IPsec(Internet Protocol Security)은 IP 계층의 통신을 보호하는 프로토콜 모음이다. 실습에서는 본사 LAN과 지사 LAN 사이의 트래픽을 서로의 VPN 게이트웨이로 보내도록 구성했다. 두 게이트웨이의 외부 인터페이스와 라우팅이 먼저 정상이어야 터널 협상도 가능하다.

IKE(Internet Key Exchange)는 상대 게이트웨이를 인증하고 암호화에 사용할 보안 연관(Security Association, SA)을 협상하는 프로토콜이다. 당시 Cisco IOS 실습에는 IKEv1 방식이 사용되었다.

![IKEv1 협상과 IPsec ESP 데이터 전달의 구분](../../images/kt-cloud-bootcamp-20260914/ipsec-ike-flow.svg)

| 구성 | 역할 |
| --- | --- |
| IKE Phase 1 | 상대 인증과 키 교환으로 IKE SA 형성 |
| IKE Phase 2 | 실제 통신에 사용할 IPsec SA와 보호 조건 협상 |
| PSK (Pre-Shared Key) | 미리 공유한 값으로 상대 인증 |
| DH (Diffie–Hellman) | 공유 비밀값 자체를 전송하지 않고 키 교환 |
| Crypto ACL | IPsec으로 보호할 출발지·목적지 네트워크 지정 |
| Transform Set | 실제 패킷 보호 알고리즘 및 터널 방식 |
| Crypto Map | 상대 게이트웨이·보호 조건·대상 트래픽을 연결 |

양쪽 Crypto ACL은 보호 대상이 대칭이어야 한다. 아래는 격리된 실습 라우터에서 적용하는 ACL의 핵심 형태를 발췌한 것이다. HQ에서 지사로 가는 방향과 지사에서 HQ로 가는 반대 방향을 각각 정의한다. 이 ACL은 여기서 VPN에 넣을 트래픽을 선택하며 일반적인 인터페이스 방화벽 규칙과 역할이 다르다.

```text
HQ : access-list 100 permit ip 192.168.1.0 0.0.0.255 192.168.2.0 0.0.0.255
BR1: access-list 100 permit ip 192.168.2.0 0.0.0.255 192.168.1.0 0.0.0.255
```

당시 실습에서 사용한 IKEv1, SHA-1 계열 및 DH Group 1은 구형 교육 환경의 설정이다. [RFC 9395](https://www.rfc-editor.org/rfc/rfc9395.html)는 IKEv1을 사용 중단 대상으로 규정한다. 운영 환경에서는 IKEv2와 조직 보안 정책에 부합하는 지원 암호 조합을 검토하며 과거 설정을 그대로 복사하지 않는다.

## 3. IPsec 통신 확인

ESP(Encapsulating Security Payload)는 IPsec에서 실제 패킷의 보호를 담당한다. Tunnel Mode에서는 원래 IP 패킷을 보호하고 외부 전달을 위한 새 IP 헤더를 사용한다.

GNS3 WAN 구간의 Wireshark 캡처에서 ESP(Protocol 50)를 확인했다. 이는 터널 구간에서 ESP 트래픽이 전달된 증거다. 캡처에서 ESP가 보인다는 사실만으로 모든 트래픽이 보호되거나 설정의 보안 수준이 적절하다고 결론 내릴 수는 없다.

다시 실습한다면 두 라우터에서 다음 읽기 전용 상태 명령으로 협상과 데이터 전달을 나눠 확인한다. 이 명령의 출력은 당시 캡처에서 따로 확보하지 않았다.

```text
show crypto isakmp sa
show crypto ipsec sa
```

첫 명령은 IKEv1 SA, 두 번째는 IPsec SA와 암호화·복호화 패킷 카운터를 확인하기 위한 명령이다. 인터페이스와 피어 통신, 인증 정보, ACL 방향, Transform Set, Crypto Map의 외부 인터페이스 적용 및 실제 보호 대상 트래픽을 순서대로 점검한다.

## 4. AWS Client VPN의 인증서와 신뢰 관계

Remote Access VPN에서는 사설 네트워크에 접속하려는 클라이언트와 VPN 서버가 서로 신뢰할 수 있는지를 확인해야 한다. 실습에서는 Easy-RSA로 PKI(Public Key Infrastructure, 공개키 기반 구조)를 구성하고 CA가 서버와 클라이언트 인증서에 서명하도록 했다.

| 구성 | 역할 |
| --- | --- |
| CA(Certificate Authority, 인증기관) | 인증서를 서명하고 상대 인증의 신뢰 기준 제공 |
| 인증서(.crt) | 신원 정보와 공개키, 발급자의 서명 |
| 개인키(.key) | 자신이 인증서에 해당하는 키의 소유자임을 증명 |
| ACM(AWS Certificate Manager) | AWS 서비스에서 사용할 인증서 관리 |
| mTLS(Mutual TLS, 상호 TLS) | 서버와 클라이언트가 서로의 인증서를 검증 |

서버 인증서는 ACM에 등록하고 Client VPN Endpoint에서 사용했다. 실습에서는 클라이언트 인증서도 등록했지만, 서버와 클라이언트 인증서를 같은 CA가 발급했다면 AWS 공식 문서상 서버 인증서 ARN을 클라이언트 신뢰 설정에도 사용할 수 있다. 인증서 ARN을 특정 사용자 한 명만 허용하는 목록과 혼동하지 않는다. 사용자별 인증서 발급과 폐기 관리도 필요하다.

실습에서 편의상 암호화되지 않은 키를 생성하는 옵션이 등장했지만 운영 환경에서는 개인키의 저장·배포·접근 통제와 폐기 정책을 별도로 설계한다. 개인키, AWS 비밀 키, 개인키를 포함한 OpenVPN 설정 파일은 Git이나 공개 게시글에 올리지 않는다.

## 5. Client VPN Endpoint와 VPC 접근 정책

Client VPN을 이용하려면 VPN에 연결하는 것 외에도 클라이언트가 실제로 접근할 VPC 자원을 지정해야 한다.

![AWS Client VPN 인증부터 VPC 자원 접근과 실제 통신 확인까지의 논리적 조건](../../images/kt-cloud-bootcamp-20260914/client-vpn-access.svg)

| 설정 | 이유 |
| --- | --- |
| Client CIDR | VPN 연결 장치에 할당할 IP 주소 범위. 대상 VPC와 겹치지 않도록 설계 |
| Endpoint 인증 | 허용된 클라이언트인지 확인 |
| Target Network Association | Endpoint와 대상 VPC 서브넷 연결 |
| Route | 목적지 네트워크까지의 전달 경로 |
| Authorization Rule | 인증된 클라이언트에게 목적지 네트워크 접근 허용 |
| Security Group | 실제 자원 및 VPN 연결 인터페이스의 필요한 통신 제한 |

CIDR(Classless Inter-Domain Routing)은 IP 주소 범위를 표현하는 방식이다. 실습에서는 VPN 클라이언트 주소와 접근 대상 VPC(Virtual Private Cloud, 가상 사설 클라우드) 대역을 별도로 구성했다. 연결된 서브넷은 VPC 진입 지점이다. 접근 범위가 그 서브넷 안으로만 제한되는 것은 아니므로 라우팅과 Authorization Rule을 이용해 필요한 네트워크를 지정한다.

AWS Client VPN에서는 서브넷 연결 시 해당 VPC의 경로가 Endpoint의 라우팅 테이블에 추가된다. 다만 라우트가 있다고 권한이 생기지는 않는다. 목적지 자원의 Security Group(SG, 보안 그룹)에서 Client VPN 연결에 적용된 Security Group을 출발지로 허용하는 방식도 공식 문서에서 안내한다. 클라이언트 터널 주소와 자원이 관찰하는 출발지 주소가 항상 같다고 가정하지 않는다.

## 6. OpenVPN으로 접속하고 실제 사설망 통신 확인

Endpoint에서 내려받은 클라이언트 설정에 필요한 인증서와 개인키를 준비하고 Ubuntu에서 OpenVPN을 실행했다. 아래는 권한이 있는 클라이언트의 로컬 설정 파일을 사용하는 예시다.

```bash
sudo openvpn --config downloaded-client-config.ovpn
```

실제 화면에서 확인한 주요 로그는 다음과 같다. 내부 주소 및 인증 내용은 제외했다.

```text
TUN/TAP device tun0 opened
Initialization Sequence Completed
Data Channel: cipher 'AES-256-GCM'
```

`tun0`은 터널용 가상 인터페이스다. 별도의 터미널에서 해당 인터페이스에 VPN 주소가 할당된 상태를 확인했다. 라우팅 로그의 `0.0.0.0/1`과 `128.0.0.0/1`은 IPv4 주소 공간 전체를 포괄하므로 Full Tunnel 동작과 일치한다. 콘솔의 Split Tunnel 설정을 직접 확인한 것은 아니다. Split Tunnel을 사용하면 지정한 목적지의 트래픽만 VPN으로 보낼 수 있다.

터널 외부에서 VPC 내부 EC2의 사설 IP를 대상으로 ICMP Echo 요청 3회를 보냈고, 실제로 3회 모두 응답했다(패킷 손실 0%). 단순 접속 로그뿐 아니라 Client VPN에서 VPC 자원까지 통신할 수 있음을 확인한 것이다.

다만 Ping 성공은 ICMP 경로만 확인한 결과다. SSH나 HTTP 같은 실제 서비스는 필요한 포트와 애플리케이션 상태를 별도로 확인해야 한다.

## 7. 연결 장애와 운영 정리

NACL(Network Access Control List, 네트워크 접근 제어 목록)은 서브넷 경계의 트래픽을 제한하는 정책이다. 장애 위치를 구분해 대응한다.

| 증상 | 우선 확인 |
| --- | --- |
| VPN 자체 연결 실패 | 인증서·개인키 쌍, Endpoint 상태, 네트워크 연결 |
| VPN은 연결됐지만 사설망 접근 실패 | 터널 인터페이스, 경로, Authorization Rule, SG·NACL |
| 일부 포트만 접근 실패 | 목적지 SG, OS 방화벽, 서비스 리슨 상태 |
| 특정 서브넷 경로만 불안정 | 대상 네트워크 연결, 서브넷별 경로와 응답 경로 |

설정 변경 전에 원인을 좁히고, 변경 후에는 VPN 세션과 실제 목표 자원 또는 서비스의 통신을 따로 확인한다. 접근 문제 해결을 위해 전체 네트워크와 포트를 무조건 허용해서는 안 된다.

AWS Client VPN은 연결 및 대상 네트워크 연결에 따른 비용이 발생할 수 있다. 실습 후 관련 리소스를 실제로 삭제했는지는 확인되지 않았다. 운영이나 실습을 마칠 때는 세션, 연결된 서브넷, Endpoint와 EC2 등 사용하지 않는 자원을 확인한 뒤 영향 범위와 재사용 여부를 고려해 정리한다.

## 참고자료

- [RFC 9395 — IKEv1 및 구형 알고리즘 사용 중단](https://www.rfc-editor.org/rfc/rfc9395.html)
- [AWS Client VPN 상호 인증](https://docs.aws.amazon.com/vpn/latest/clientvpn-admin/mutual.html)
- [AWS Client VPN Endpoint 생성](https://docs.aws.amazon.com/vpn/latest/clientvpn-admin/cvpn-working-endpoint-create.html)
- [AWS Client VPN 라우팅](https://docs.aws.amazon.com/vpn/latest/clientvpn-admin/cvpn-working-routes.html)
- [AWS Client VPN 접근 제어](https://docs.aws.amazon.com/vpn/latest/clientvpn-admin/client-authorization.html)
- [AWS Client VPN Split Tunnel](https://docs.aws.amazon.com/vpn/latest/clientvpn-admin/split-tunnel-vpn.html)
- [AWS Direct Connect 연결 방식](https://docs.aws.amazon.com/whitepapers/latest/aws-vpc-connectivity-options/aws-direct-connect.html)
- [AWS VPN 요금](https://aws.amazon.com/vpn/pricing/?did=ap_card&trk=ap_card)
