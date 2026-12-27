---
title: "09.23 - AWS와 Azure Site-to-Site IPsec VPN"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.23"
description: "AWS VPC와 Azure VNet을 Static Routing 기반 IPsec VPN으로 연결하고, 터널·라우팅·보안 규칙·사설 IP 통신의 확인 기준을 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 18주차"]
record_type: "daily"
study_date: "2026-09-23"
slug: "kt-cloud-bootcamp-20260923"
tags: ["AWS", "Azure", "VPN", "IPsec", "Routing", "VPC", "VNet"]
---

앞서 학습한 VPC와 VNet을 연결해 서로 다른 클라우드의 VM이 사설 IP로 통신하도록 구성하는 실습이었다. 인터넷을 경유하되 실제 서비스 패킷은 IPsec 터널로 보호하는 Site-to-Site VPN을 사용했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. IPsec VPN과 주소 설계

Site-to-Site VPN은 두 네트워크를 연결하는 가상 사설망이다. 이번 실습에서는 AWS VPC `10.10.0.0/16`과 Azure VNet `10.20.0.0/16`을 연결했다. 서로 겹치지 않는 주소 범위를 지정해야 목적지와 경로를 명확하게 구분할 수 있다.

![AWS VGW와 Azure Virtual Network Gateway 사이의 IPsec 연결과 사설 IP 경로](../../images/kt-cloud-bootcamp-20260923/aws-azure-vpn.svg)

| 영역 | 실습 주소 |
| --- | --- |
| AWS VPC | 10.10.0.0/16 |
| AWS VM Subnet | 10.10.1.0/24 |
| Azure VNet | 10.20.0.0/16 |
| Azure VM Subnet | 10.20.1.0/24 |
| Azure GatewaySubnet | 10.20.255.0/27 |

VPN 피어가 인터넷에서 서로 찾는 데에는 공인 IP가 필요하지만, 터널을 지나는 VM 간 데이터 통신에는 사설 IP를 사용한다. 실제 PSK(Pre-Shared Key, 사전 공유 키)는 비밀정보로 관리한다.

## 2. AWS와 Azure의 구성 요소

| AWS | Azure | 역할 |
| --- | --- | --- |
| VGW(Virtual Private Gateway) | Virtual Network Gateway | 자기 클라우드의 VPN 게이트웨이 |
| CGW(Customer Gateway) | Local Network Gateway | 상대 VPN 피어의 정보 |
| VPN Connection | Connection | 게이트웨이 간 터널 연결 |

CGW와 Local Network Gateway는 원격 네트워크를 표현하는 관리 객체이며 상대 서버 자체가 아니다. Local Network Gateway에는 상대 VPN 피어 주소와 연결 대상 사설 네트워크 대역을 지정한다.

AWS Site-to-Site VPN은 두 터널을 제공한다. 이번 수업에서는 Azure의 Local Network Gateway에 AWS Tunnel #1의 외부 IP를 지정했다. 터널 두 개가 생성됐다는 것만으로 양쪽 터널의 장애 조치까지 검증된 것은 아니다.

## 3. IKE와 IPsec, 정적 경로

IKE(Internet Key Exchange)는 VPN 피어를 인증하고 암호화 조건 및 보안 연결을 협상하는 프로토콜이다. IPsec(Internet Protocol Security)은 협상된 보안 연결을 이용해 데이터 패킷을 보호한다.

IKEv1의 Phase 1·2 모델과 IKEv2의 IKE SA·Child SA 흐름은 동일한 메시지 절차가 아니다. 강의 자료의 버전 표기가 혼재된 부분은 실제 피어의 터널 옵션에서 확인해야 한다. 양쪽의 인증 방식, 암호화·무결성 알고리즘, 키 교환 그룹과 수명 조건이 호환돼야 한다.

수업은 BGP(Border Gateway Protocol)를 통한 동적 경로 교환 대신 정적 경로를 사용했다. 원격 주소 범위를 직접 지정하기 때문에 규모가 작으면 이해하기 쉽지만 네트워크 변경 시 설정을 함께 갱신해야 한다.

## 4. 실습 구성 순서

수업 화면에서는 Azure 쪽 Gateway를 먼저 준비하고 AWS VPN을 구성한 뒤 상대 피어 정보를 Azure에 등록했다.

1. Azure VNet, VM Subnet, GatewaySubnet 및 Virtual Network Gateway 준비
2. AWS VPC, Subnet, Route Table, VGW 연결
3. Azure Gateway 공인 주소를 바탕으로 AWS CGW 구성
4. AWS VPN Connection에 원격 Azure CIDR 지정
5. AWS Tunnel #1의 피어 정보로 Azure Local Network Gateway와 Connection 구성
6. AWS Route Table에서 Azure CIDR을 VGW로 보내도록 설정
7. AWS SG와 Azure NSG에서 필요한 상대 CIDR 통신 허용

VPN Connection에 상대 네트워크의 정적 Prefix를 등록하는 것과 VPC Route Table이 그 목적지의 패킷을 VGW에 전달하는 것은 별개다. Route Table을 EC2가 속한 Subnet과 실제로 연결했는지 확인해야 한다.

## 5. 실제 패킷이 도달하려면

| 계층 | 확인 내용 |
| --- | --- |
| VPN | 터널 상태와 양쪽 암호화 조건 |
| Route | 상대 CIDR과 게이트웨이 방향 |
| 적용 범위 | 실제 VM Subnet에 Route Table 적용 |
| 보안 | AWS SG, Azure NSG의 상대 대역 규칙 |
| OS | 방화벽과 ICMP·SSH 서비스 상태 |

수업에서는 AWS SG와 Azure NSG에 상대 클라우드 대역의 SSH·ICMP 규칙을 구성했다. VPN 터널이 정상이어도 라우팅이나 보안 규칙이 잘못돼 있으면 VM 간 통신에 실패할 수 있다.

## 6. 사설 IP 통신 확인과 검증 범위

수업 화면에서 Azure VM `10.20.1.4`로부터 공인 IP가 없는 AWS EC2 `10.10.1.186`에 다음 명령을 실행했다.

```bash
ping -c 3 10.10.1.186
```

확인 결과는 3개 요청에 3개 응답, 패킷 손실 0%였다. 이는 Azure에서 시작한 ICMP 요청이 AWS 사설 IP까지 도달하고 응답이 돌아왔다는 증거다.

다만 AWS에서 새로 시작한 연결, TCP SSH 성공, 두 번째 터널 장애 조치나 장시간 안정성까지 확인한 결과는 아니다. 개인 계정에서 동일하게 구축한 성공 기록으로 확대하지 않는다.

## 7. 정리와 장애 대응

실습 종료 후 Azure Resource Group과 AWS VPN·VPC 관련 리소스를 정리하는 절차를 진행했다. 의존성이 남은 게이트웨이나 Subnet은 삭제가 지연될 수 있으므로 상위 리소스부터 무작정 지우지 않는다. 실제 모든 과금 리소스가 최종 삭제됐는지는 별도의 리소스 목록 및 비용 확인이 필요하다.

네트워크 장애를 분석할 때는 VPN 연결 상태부터 확인하되 거기서 끝내지 않는다. 상대 네트워크 대역, 실제 적용된 Route, 보안 규칙과 OS 방화벽을 확인한 후 최종 통신 결과로 판단한다.

## 참고자료

- [Microsoft Learn — VPN Gateway local network gateways and static routing](https://learn.microsoft.com/en-us/azure/vpn-gateway/site-to-site-ipv6-azure-cli)
- [Microsoft Learn — Add or remove site-to-site connections](https://learn.microsoft.com/en-us/azure/vpn-gateway/add-remove-site-to-site-connections)
- [AWS — Route tables and Site-to-Site VPN route priority](https://docs.aws.amazon.com/vpn/latest/s2svpn/vpn-route-priority.html)
