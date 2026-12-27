---
title: "KT Cloud 부트캠프 18주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.09.21~2026.09.23"
description: "Azure의 신원·권한, VNet·VM, Storage를 학습하고 AWS와 Azure 사이의 Site-to-Site VPN에서 사설 IP 통신을 확인했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 18주차"]
record_type: "weekly"
study_date: "2026-09-21"
slug: "kt-cloud-bootcamp-week-18"
tags: ["KT Cloud Bootcamp", "Azure", "RBAC", "VNet", "Storage", "VPN", "AWS"]
---

이번 주에는 Azure의 신원과 권한, 네트워크와 VM의 연결을 공부하고 저장 서비스의 데이터 모델을 비교했다. 마지막 수업에서는 AWS VPC와 Azure VNet을 연결해 서로 다른 클라우드의 사설 IP 통신을 확인하는 실습으로 이어졌다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 9월 21일 - Entra ID·RBAC와 VNet·VM

- 디렉터리 관리 역할과 Azure 리소스 RBAC의 범위 구분
- VNet과 Subnet 주소, System Route·UDR, NSG와 NAT Gateway
- Windows VM 배포 수업 화면 및 RDP·SSH 접속 구조, VMSS 개념

[9월 21일 상세 학습기록](../kt-cloud-bootcamp-20260921/)

## 9월 22일 - Azure Storage

- Storage Account의 중복성, Access Tier 및 보안
- Blob 객체, Files 공유 파일, Table 엔터티, Queue 비동기 메시지
- Blob 업로드, Azure Files Linux 마운트, Storage Explorer 조회 화면 확인

[9월 22일 상세 학습기록](../kt-cloud-bootcamp-20260922/)

## 9월 23일 - AWS–Azure Site-to-Site VPN

- 겹치지 않는 CIDR과 정적 라우팅, IKE·IPsec 터널의 역할
- AWS VGW/CGW와 Azure Virtual Network Gateway/Local Network Gateway 연결
- Route Table의 Subnet 적용, SG·NSG 허용 및 실제 사설 주소 Ping 확인

[9월 23일 상세 학습기록](../kt-cloud-bootcamp-20260923/)

9월 24~25일은 추석 연휴로 정규 수업이 없었다.

## 이번 주 공통 운영 기준

| 영역 | 확인할 것 |
| --- | --- |
| 신원·권한 | 어떤 주체가 어느 범위의 어떤 작업을 수행할 수 있는가 |
| 네트워크 | 실제 목적지와 유효 Route, NSG·SG가 일치하는가 |
| VM | NIC·사설/공인 주소, OS 서비스 및 접속 결과 |
| 데이터 | 저장 모델·복제·접근 계층과 실제 읽기·쓰기 |
| VPN | 터널 상태와 원격 Prefix, Subnet 적용 및 실제 통신 |

VPN 터널이 연결돼도 실제 데이터 패킷이 도달하는지는 따로 확인한다. 수업에서는 Azure에서 AWS의 사설 IP로 Ping 3회 모두 성공한 화면을 확인했지만, 역방향 신규 연결이나 이중 터널 장애 조치까지 검증한 것은 아니다. 각 계층의 설정과 실제 관찰 결과를 분리해 보는 것이 이번 주의 공통 학습 포인트였다.

## 복습 질문

- Entra ID Role과 Azure RBAC Role은 어떤 관리 대상을 구분하는가?
- 공인 IP가 없는 VM과 Azure Private Subnet은 왜 같은 의미가 아닌가?
- LRS·ZRS·GRS·GZRS의 복제 범위는 어떻게 다른가?
- Blob, Files, Table, Queue는 각각 어떤 데이터 접근 문제를 해결하는가?
- VPN Connection의 원격 Prefix와 VPC Route Table의 Subnet Association은 왜 둘 다 확인해야 하는가?
