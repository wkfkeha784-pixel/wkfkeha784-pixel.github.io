---
title: "09.18 - Azure 시작: 리전·ARM·Resource Group·Entra ID"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.18"
description: "Azure의 물리적 배치, ARM을 통한 리소스 관리, Entra ID의 신원 경계를 구분하고 Resource Group과 Public IP의 기본 운영 방식을 정리했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 17주차"]
record_type: "daily"
study_date: "2026-09-18"
slug: "kt-cloud-bootcamp-20260918"
tags: ["Azure", "ARM", "Resource Group", "Entra ID", "RBAC", "Public IP"]
---

AWS 종합 실습을 마치고 Azure 학습을 시작했다. 먼저 리소스를 어디에 배치하는지, 어떤 관리 계층을 통해 생성·변경하는지, 누가 접근할 수 있는지를 구분했다. AWS와 해결하려는 문제는 비슷하지만 Azure에는 Resource Group과 Entra ID Tenant 같은 별도의 관리 개념이 있다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Azure의 물리적 배치 구조

![Geography, Region, Availability Zone의 물리적 배치와 Region Pair의 관계](../../images/kt-cloud-bootcamp-20260918/azure-location.svg)

| 구분 | 의미 |
| --- | --- |
| Geography | 데이터 거주성과 규제 등을 고려한 여러 리전의 지리적 범위 |
| Region | 서비스가 배치되는 지리적 영역 |
| Availability Zone | 리전 내부의 물리적 장애 격리 위치 |
| Datacenter | 전원, 냉각, 서버, 네트워크 등 실제 설비가 있는 시설 |

하나의 가용 영역(Availability Zone)은 하나 이상의 데이터센터로 구성될 수 있다. 리전 내에서 독립된 전원·냉각·네트워크 경계를 활용하면 한 영역의 장애가 다른 영역까지 번지는 위험을 줄일 수 있다.

Availability Set은 VM을 Fault Domain과 Update Domain으로 나누어 같은 하드웨어 장애나 유지보수에 동시에 영향을 받는 위험을 줄이는 방식이다. 물리적으로 분리된 Zone과 같은 개념은 아니다.

Region Pair는 일부 Azure 서비스가 리전 단위 복제·중복 구성에 활용하는 관계다. 모든 리전이 Pair에 속하는 것은 아니며, Pair가 있는 리전에 배치했다고 자동으로 리전 간 복구가 구성되는 것도 아니다. 서비스별 복제·장애 조치 지원과 RTO(목표 복구 시간), RPO(목표 복구 시점)를 따로 설계해야 한다.

## 2. Azure Resource Manager와 관리 범위

Azure Resource Manager(ARM)는 Azure 리소스의 생성, 변경, 삭제 요청을 처리하는 공통 관리 계층이다. Portal, Azure CLI, PowerShell, REST API가 서로 다른 인터페이스라도 같은 관리 모델에서 리소스를 제어할 수 있다.

![Entra ID의 신원과 ARM의 요청 처리, Subscription에서 Resource까지의 관리 범위](../../images/kt-cloud-bootcamp-20260918/azure-management-identity.svg)

리소스는 VM, Public IP, Storage Account와 같은 구성 요소이며, Resource Provider는 특정 리소스 유형을 제공하는 서비스 영역이다.

| Provider 예 | 대표 리소스 |
| --- | --- |
| Microsoft.Compute | Virtual Machine |
| Microsoft.Network | Virtual Network, NIC, Public IP |
| Microsoft.Storage | Storage Account |
| Microsoft.Web | App Service |

관리 범위(Scope)는 Management Group, Subscription, Resource Group, Resource로 나뉜다. 상위 범위에서 지정한 정책이나 권한은 해당 설정의 상속 규칙에 따라 하위 범위에 영향을 줄 수 있다. Entra ID Tenant는 신원을 관리하는 디렉터리 경계이며 Resource Group과 같은 폴더 구조가 아니다.

## 3. Resource Group을 사용하는 이유

Resource Group은 관련 리소스를 관리 목적과 수명주기에 따라 묶는 단위다. 예를 들어 하나의 웹 서비스에 필요한 VM, NIC, Public IP 등 여러 리소스를 같은 그룹에서 관리할 수 있다.

수업 화면에서는 Korea Central을 선택한 `rg-helloazure` Resource Group의 생성 완료를 확인했다. 개인 구독에서 직접 실행한 결과인지는 확정하지 않는다.

- 리소스는 한 시점에 하나의 Resource Group에 속하며 그룹끼리 중첩되지 않는다.
- 그룹의 Region은 그룹 메타데이터가 저장되는 위치다. 그 안의 모든 리소스가 같은 Region에 있을 필요는 없다.
- 다른 그룹에 속한 리소스도 네트워크와 권한 설정이 허용하면 상호작용할 수 있다.
- 그룹에 권한, 태그, 잠금을 적용하거나 비용을 분류할 수 있다. 그룹 삭제는 내부 리소스 삭제로 이어지므로 영향 확인이 필요하다.

Resource Group 자체의 이름 변경은 지원되지 않는다. 지원되는 개별 리소스의 이동과 새 이름으로의 이관은 별도로 검토해야 한다.

## 4. Public IP와 접근 제어

Marketplace에서 Public IP Address를 검색해 리소스 생성 화면의 옵션을 학습했다. AWS Elastic IP와 유사하게 공인 주소를 다루지만 SKU, 연결 대상, 보안·과금 조건은 서로 다르다.

| 설정 | 판단 기준 |
| --- | --- |
| SKU | Standard(v1), Standard v2의 지원 기능·연결 대상 확인 |
| Tier | Regional 또는 지원되는 전역 진입점 용도 |
| Zone | 지원 Region과 SKU에 따른 Zonal·Zone-redundant 구성 |
| Idle Timeout | 유휴 연결 처리 시간, 애플리케이션 요구와 비교 |

Microsoft 문서 기준 Basic SKU Public IP는 2025년 9월 30일에 종료됐다. Standard 계열은 정적 할당을 사용하며 Standard v2는 v1과 지원 기능이 일부 다르다. Global Tier는 모든 VM에 붙일 수 있는 전역 IP가 아니라 지원되는 Cross-region Load Balancer 같은 시나리오를 위한 선택이다.

VM NIC에 Standard Public IP를 연결하더라도 필요한 인바운드 통신이 Network Security Group(NSG)에서 허용돼야 한다. 공인 IP가 있다는 사실은 SSH나 HTTP 연결이 가능하다는 의미가 아니다. 실제로는 네트워크 경로, NIC/서브넷의 NSG, 게스트 OS 방화벽, 서비스 포트 등을 함께 점검한다.

## 5. Tag·Move·Lock의 운영 역할

| 기능 | 사용 목적 |
| --- | --- |
| Tag | 프로젝트, 비용 분류, 환경 등 관리용 메타데이터 |
| Move | 지원되는 리소스를 다른 Resource Group·Subscription으로 이동 |
| Delete Lock | 권한이 있어도 관리 계층에서 삭제 제한 |
| ReadOnly Lock | 관리 계층에서 변경·삭제 제한 |

태그가 자동으로 접근 권한을 제한하는 것은 아니다. Resource Group의 태그도 일반적으로 포함된 리소스에 자동 상속되지 않으므로 정책이나 별도 적용 방식이 필요하다.

Resource Group 또는 Subscription 사이의 리소스 이동은 Region을 변경하는 작업이 아니다. 다른 리전으로 옮기려면 지원되는 Migration 방식과 서비스별 의존성을 확인해야 한다. Subscription 간 이동도 개별 리소스 지원 여부와 대상 그룹, 권한을 점검해야 한다. 이동 중 출발지·목적지 그룹의 관리 작업이 일시 제한될 수 있다.

Lock은 RBAC와 별개인 보호 장치다. 상위 범위의 잠금이 하위 리소스로 상속될 수 있고, 데이터 저장·조회 같은 Data Plane 작업까지 동일하게 막는 것은 아니다. 예를 들어 저장소 리소스에 관리 잠금이 있다고 내부 객체 삭제가 자동 방지되는 것으로 판단하면 안 된다.

Public IP 생성, Tag 적용, Move, Lock은 이날 개념과 실습 절차를 학습했으며 실제 개인 계정에서 최종 성공한 결과까지는 확인되지 않았다.

## 6. Entra ID와 Tenant, Subscription

Microsoft Entra ID는 사용자, 그룹, 애플리케이션 등의 신원을 관리하는 클라우드 디렉터리 서비스다. 온프레미스 Active Directory Domain Services(AD DS)와 연계할 수 있지만, 기존 Windows 도메인 서비스를 그대로 클라우드에 옮긴 제품은 아니다.

인증(Authentication)은 접근하는 주체의 신원을 확인하는 과정이다. 인가(Authorization)는 그 주체가 특정 리소스에서 어떤 동작을 수행할 수 있는지 결정한다. Azure RBAC(Role-Based Access Control)는 역할과 관리 범위를 바탕으로 권한을 부여하는 방식이며 구체적인 역할 할당은 후속 수업의 주제였다.

| 개념 | 관리 대상 |
| --- | --- |
| Tenant | 사용자·그룹·애플리케이션 등 신원 |
| Subscription | 리소스 및 과금 관리의 주요 경계 |
| Resource Group | 관련 리소스의 운영·수명주기 관리 |
| RBAC Role Assignment | 특정 주체·역할·범위의 접근 권한 연결 |

강의에서는 Cloud Identity, 외부 협업을 위한 B2B(Business-to-Business), 온프레미스와 연결되는 Hybrid Identity를 비교했다. 이 구분은 Entra의 User type인 Member/Guest와 동일한 분류가 아니다.

수업 화면에는 UPN(User Principal Name)에 `#EXT#` 형태가 있었지만 User type은 Member로 표시됐다. 외부 신원 유입 형태의 문자열만으로 Guest라고 단정할 수 없고, 실제 속성과 신원 출처를 확인해야 한다.

Azure 체험·무료 구독은 리소스 이용 및 과금 조건이다. Entra ID Free는 신원 관리 라이선스이므로 별개다. 체험 크레딧 등의 한도는 변경될 수 있어 실제 가입 시점에 공식 조건을 확인한다.

## 7. AWS 학습을 Azure에 연결하기

| 질문 | AWS | Azure |
| --- | --- | --- |
| 어디에 배치하는가? | Region·AZ | Region·Availability Zone |
| 어떻게 관리하는가? | Console·CLI·서비스 API | Portal·CLI·ARM |
| 무엇을 묶어 관리하는가? | 리소스별 구성 및 태그 | Resource Group |
| 누가 접근하는가? | IAM 신원·권한 정책 | Entra ID·Azure RBAC |

대응 관계를 이용하면 새로운 클라우드의 기능을 빠르게 이해할 수 있지만 서비스를 일대일로 대응시키는 것은 위험하다. 이날의 핵심은 Azure의 물리적 위치, 리소스 관리 범위, 신원 경계를 구분한 것이다. 이후 네트워크와 VM을 구성할 때 각 리소스가 어떤 범위에 속하고 어떤 권한이 필요한지를 연결해 볼 수 있다.

## 참고자료

- [Microsoft Learn — Azure region pairs and nonpaired regions](https://learn.microsoft.com/en-us/azure/reliability/cross-region-replication-azure)
- [Microsoft Learn — Azure Resource Manager](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/overview)
- [Microsoft Learn — Public IP addresses](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/public-ip-addresses/)
- [Microsoft Learn — Move Azure resources](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/move-resource-group-and-subscription)
- [Microsoft Learn — Lock Azure resources](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/lock-resources)
- [Microsoft Learn — B2B user properties](https://learn.microsoft.com/en-us/azure/active-directory/b2b/user-properties)
