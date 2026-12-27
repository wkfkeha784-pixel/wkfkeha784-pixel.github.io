---
title: "KT Cloud 부트캠프 19주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.09.28~2026.10.02"
description: "Azure 고가용성·부하 분산·자동 확장에서 OSPF·BGP·MPLS L3VPN까지 연결하며 서비스 요청과 네트워크 경로를 확인했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 19주차"]
record_type: "weekly"
study_date: "2026-09-28"
slug: "kt-cloud-bootcamp-week-19"
tags: ["KT Cloud Bootcamp", "Azure", "OSPF", "BGP", "MPLS", "VRF", "SD-WAN"]
---

이번 주에는 Azure에서 여러 VM에 서비스를 배치하고 트래픽을 전달하는 방법을 공부한 뒤, 라우터 사이의 경로 교환과 고객별 네트워크 분리로 학습 범위를 넓혔다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 9월 28일 - Azure VM 고가용성과 부하 분산

- VM 이동과 호스트 장애 복구, Availability Set·Zone의 장애 범위
- VNet, FE·BE 서브넷 및 nginx 응답 확인
- Load Balancer의 L4 분산과 Application Gateway의 L7 요청 처리

[9월 28일 상세 학습기록](../kt-cloud-bootcamp-20260928/)

## 9월 29일 - NAT Gateway·Internal LB·VMSS

- 사설 VM의 관리 접속과 인터넷 송신 경로 분리
- MariaDB 직접 접속과 내부 LB 서비스 진입점, Inbound NAT 관리 포트
- VMSS 오케스트레이션, 자동 확장 및 업그레이드 정책

[9월 29일 상세 학습기록](../kt-cloud-bootcamp-20260929/)

## 9월 30일 - OSPF 동적 라우팅

- NFV·SDN·SD-WAN과 소프트웨어 라우터의 역할
- 다이아몬드 토폴로지의 OSPF 이웃, 경로, 패킷 캡처 확인
- 링크 종료 후 이웃 상태 변화와 실제 통신 검증의 구분

[9월 30일 상세 학습기록](../kt-cloud-bootcamp-20260930/)

## 10월 1일 - RIP·OSPF·BGP

- 프로토콜 내부 메트릭, AD와 Longest Prefix Match 구분
- Spine-Leaf 패브릭과 AS 간 eBGP 경로
- 반환 경로 문제 및 iBGP Full Mesh·Next-Hop-Self 적용

[10월 1일 상세 학습기록](../kt-cloud-bootcamp-20261001/)

## 10월 2일 - MPLS L3VPN과 SD-WAN

- 고객별 VRF, RD와 RT, Provider OSPF·LDP·MP-BGP VPNv4
- 고객 EIGRP·OSPF와 BGP 경로 재분배, VRF별 Ping과 MPLS Label 관찰
- MPLS와 인터넷을 조합하는 SD-WAN 개념

[10월 2일 상세 학습기록](../kt-cloud-bootcamp-20261002/)

## 이번 주 공통 운영 기준

| 영역 | 확인할 것 |
| --- | --- |
| 서비스 가용성 | VM 장애 범위, 정상 인스턴스, 실제 서비스 응답 |
| 트래픽 전달 | 송신과 수신, LB 규칙, 실제 Backend 포트 |
| 확장 | 메트릭·시간 조건, 초기화 및 Health Probe |
| 라우팅 | 이웃 관계, 경로 학습, Next Hop, 반환 경로 |
| 고객 분리 | VRF별 경로, RT 정책, 실제 고객별 통신 |

9/29 Azure 기초 복습에서도 확장성, 탄력성, 고가용성을 구분했다. 확장성은 처리 능력을 늘릴 수 있는 성질, 탄력성은 수요에 맞춰 자원을 늘리고 줄이는 성질, 고가용성은 장애가 발생해도 서비스를 지속할 수 있게 설계하는 데 초점이 있다.

네트워크 실습에서는 OSPF 이웃 상태 변화와 BGP Next Hop 수정, MPLS VPN의 고객별 Ping 결과를 확인했다. 이웃 또는 터널이 정상이라고 실제 서비스 통신이 항상 성공하는 것은 아니다. 라우팅 정보의 생성과 선택, 전달 경로, 반환 경로를 나누어 확인해야 한다.

## 복습 질문

- Availability Set과 Availability Zone이 보호하려는 장애 범위는 어떻게 다른가?
- Load Balancer, Inbound NAT, NAT Gateway의 목적은 각각 무엇인가?
- AD와 프로토콜 메트릭, Longest Prefix Match는 어느 단계에서 사용되는가?
- iBGP Full Mesh와 Next-Hop-Self는 왜 각각 필요한가?
- MPLS L3VPN의 VRF, RD, RT, LDP, MP-BGP는 어떤 정보를 분리하거나 전달하는가?
