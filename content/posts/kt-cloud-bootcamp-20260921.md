---
title: "09.21 - Azure Entra ID·RBAC와 VNet·VM 구성"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.21"
description: "Azure의 신원과 리소스 권한을 구분하고 VNet, Subnet, NSG, Route, VM의 연결 관계와 RDP·SSH 접근 경로를 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 18주차"]
record_type: "daily"
study_date: "2026-09-21"
slug: "kt-cloud-bootcamp-20260921"
tags: ["Azure", "Entra ID", "RBAC", "VNet", "NSG", "VM", "VMSS"]
---

지난 수업에서 Azure의 리전과 리소스 관리 범위를 구분했다. 오늘은 해당 범위에 누가 어떤 권한을 갖는지 살펴보고, 실제 VM에 접속할 수 있도록 네트워크와 컴퓨팅 리소스를 연결하는 방법을 배웠다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Entra ID 사용자·그룹과 역할

Microsoft Entra ID는 사용자, 그룹, 애플리케이션 등의 신원을 관리한다. Tenant는 디렉터리 경계이고 Subscription은 Azure 리소스 및 비용 관리 경계다. 사용자 속성인 Member/Guest와 Cloud-only, Hybrid, External 같은 신원의 출처는 별도의 분류다.

그룹은 여러 사용자에 대한 권한 관리를 단순화한다. Security Group은 접근 권한 부여에 활용하고 Microsoft 365 Group은 협업 기능과도 연결된다. Assigned Membership은 관리자가 직접 구성하며 Dynamic Membership은 사용자 또는 장치의 속성 규칙을 바탕으로 구성한다. 동적 그룹과 관리자 역할을 할당할 수 있는 특수 그룹은 각각 라이선스와 관리 제약을 확인해야 한다.

수업에서는 일반 그룹의 Owner가 구성원을 관리하는 절차와 추가 Tenant 생성 절차를 확인했다. 추가 Tenant 생성은 필요한 유료 라이선스가 없다는 메시지가 표시된 수업 화면까지 확인했다.

## 2. 디렉터리 역할과 Azure RBAC

![Entra ID의 디렉터리 역할과 Azure RBAC 리소스 권한의 구분](../../images/kt-cloud-bootcamp-20260921/azure-rbac-boundaries.svg)

RBAC(Role-Based Access Control)는 역할 기반으로 권한을 부여하는 방식이다. Azure RBAC는 세 요소를 사용한다.

| 요소 | 의미 |
| --- | --- |
| Security Principal | 사용자, 그룹, 서비스 주체, 관리 ID |
| Role Definition | 허용하는 관리·데이터 작업 |
| Scope | 관리 그룹, 구독, 리소스 그룹 또는 리소스 |

| Azure 기본 역할 | 역할의 범위 |
| --- | --- |
| Owner | 리소스 관리 및 접근 권한 할당 |
| Contributor | 리소스 관리, 일반적으로 RBAC 역할 할당 권한 없음 |
| Reader | 리소스 조회 |

Entra ID의 Global Administrator는 디렉터리 관리 역할이다. 이 역할만으로 모든 Azure 리소스의 Owner가 되는 것은 아니다. 그룹 구성원을 관리할 수 있는 Group Owner와 Azure RBAC Owner도 별개다.

수업 자료에서는 Subscription 범위에 Owner를 할당하는 절차를 다뤘다. 운영에서는 강한 역할을 일괄 부여하기보다 업무에 필요한 역할과 최소 범위를 조합한다. 로그인 토큰에 Azure RBAC 역할이 항상 그대로 들어 있는 것이 아니라 ARM에서 해당 범위의 역할 할당과 거부 할당을 평가한다.

## 3. VNet과 Subnet의 주소 설계

VNet(Virtual Network)은 Azure 리소스의 사설 네트워크이며, CIDR(Classless Inter-Domain Routing) 표기법으로 주소 범위를 정한다. Subnet은 VNet 주소 범위 일부를 나눈 단위다. 역할별 주소 분리와 보안·라우팅 설정에 활용한다.

수업 화면에서 선택한 서브넷은 `172.16.1.0/24`였다. Azure는 IPv4 서브넷에서 처음 네 주소와 마지막 주소를 예약한다. 이 예에서는 .0~.3과 .255를 제외한 251개 주소를 사용할 수 있다. 마지막 주소의 예약을 Azure VNet의 L2 Broadcast 지원으로 해석하면 안 된다.

## 4. Route와 NSG, 인터넷 연결

| 구분 | 해결하는 문제 |
| --- | --- |
| System Route | Azure가 기본 제공하는 목적지별 경로 |
| UDR(User Defined Route) | 관리자가 지정하는 사용자 정의 경로 |
| NSG(Network Security Group) | 방향·프로토콜·주소·포트에 대한 허용/거부 |
| NAT Gateway | Subnet의 외부 연결에 필요한 SNAT 및 공인 출구 |

AWS와 달리 Azure VNet에는 사용자가 별도의 Internet Gateway를 연결하는 구조가 없다. NAT Gateway도 AWS처럼 라우팅 테이블의 NAT 목적지로 지정하는 대신 서브넷에 연결한다. 다만 Firewall 또는 NVA(Network Virtual Appliance) 등으로 트래픽을 보내는 UDR이 있으면 실제 경로를 같이 판단해야 한다.

NSG는 우선순위 숫자가 작은 규칙부터 평가하고 상태 저장 방식으로 동작한다. Subnet과 NIC에 모두 적용돼 있다면 양쪽 모두 허용해야 한다. 기본 VirtualNetwork 허용 규칙도 존재하므로 내부 네트워크라고 해서 지정한 서버 한 대만 접근할 수 있는 것은 아니다.

2026년 3월 31일 이후 새 API 버전에서 생성되는 새 VNet은 명시적 인터넷 아웃바운드 연결이 필요한 Private Subnet이 기본이다. 기존 VNet이 자동 변경되는 것은 아니다. NSG에서 인터넷 방향을 허용하거나 System Route가 있다는 사실만으로 실제 인터넷 연결을 보장하지 않는다.

## 5. VM과 NIC, RDP·SSH 접속

![동일 서브넷의 Windows VM 경유 Linux SSH 접속과 네트워크 판단 기준](../../images/kt-cloud-bootcamp-20260921/azure-vm-access.svg)

Azure VM은 NIC(Network Interface Card)를 통해 Subnet에 연결된다. VM 생성 시 디스크와 이미지, NIC, NSG, 필요에 따라 Public IP와 Extension을 함께 구성한다.

수업 화면에서 Windows VM `mywin11`의 배포 완료 및 Public IP, NSG, Trusted Launch 설정을 확인했다. 개인 계정에서 직접 배포하고 RDP 로그인까지 성공한 결과로 확정하지는 않는다.

| 연결 방식 | 일반 포트 | 목적 |
| --- | --- | --- |
| RDP(Remote Desktop Protocol) | TCP 3389 | Windows 원격 데스크톱 |
| SSH(Secure Shell) | TCP 22 | Linux 원격 셸 |

강의 자료의 후속 시나리오는 동일 VNet과 Subnet에 공인 IP 없는 Linux VM을 만들고 Windows VM을 경유해 사설 IP로 SSH 접속하는 구조였다. 이는 별도의 Private Subnet을 만든 것과는 다르다. 실제 접근 제한은 NSG의 유효 규칙과 OS 방화벽을 확인해야 하며, Portal의 Native SSH 접근 검사만으로 특정 IP에 대한 허용 규칙이 생성됐다고 볼 수 없다.

운영에서는 RDP·SSH를 인터넷 전체에 노출하지 않고 관리자 주소 제한, VPN 또는 Azure Bastion 등 필요한 관리 경로를 검토한다. SSH 비밀 키는 클라이언트에 안전하게 보관한다.

## 6. VMSS와 접속 장애 점검

VMSS(Virtual Machine Scale Sets)는 여러 VM의 배포 및 확장·축소를 관리한다. Image는 표준 환경을 반복 생성할 때 활용하고 Autoscale은 부하에 따른 인스턴스 수 조정에 사용한다. 부하 분산은 워크로드에 필요한 경우 함께 설계하며 VMSS 자체가 모든 장애를 해결하는 것은 아니다.

접속이 실패하면 다음 순서로 원인을 좁힌다.

1. VM 전원 상태와 NIC의 사설·공인 주소 확인
2. Subnet의 유효 Route와 실제 연결 목적지 확인
3. Subnet·NIC NSG의 유효 규칙 및 우선순위 확인
4. OS 방화벽과 RDP·SSH 서비스 상태 확인
5. 사용자 계정·키 및 접속 결과 확인

오늘은 신원에 권한을 부여하는 범위, 네트워크 패킷이 지나가는 경로, VM에 로그인하는 권한이 서로 다르다는 점을 정리했다.

## 참고자료

- [Microsoft Learn — Azure roles and Microsoft Entra roles](https://learn.microsoft.com/en-us/azure/active-directory/active-directory-understanding-resource-access)
- [Microsoft Learn — Azure Virtual Network FAQ](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-faq)
- [Microsoft Learn — Azure NAT Gateway](https://learn.microsoft.com/azure/nat-gateway/nat-overview)
- [Microsoft Learn — Default outbound access](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access/)
