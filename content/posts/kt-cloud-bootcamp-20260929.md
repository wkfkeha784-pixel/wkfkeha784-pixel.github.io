---
title: 09.29 - Azure NAT Gateway·Internal LB·VM Scale Sets
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: 학습일 2026.09.29
description: 사설 VM의 외부 연결, MariaDB 내부 부하 분산 및 자동 확장 정책을 학습한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 19주차
record_type: daily
study_date: '2026-09-29'
slug: kt-cloud-bootcamp-20260929
tags:
- Azure
- NAT Gateway
- Internal Load Balancer
- MariaDB
- VMSS
---

전날에는 외부 사용자가 웹 서버에 접속할 수 있도록 부하 분산기를 구성했다. 이날은 공인 IP가 없는 백엔드 VM의 인터넷 접근, 내부 데이터베이스 부하 분산, VM Scale Sets의 확장 정책으로 범위를 넓혔다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 사설 VM 접근과 NAT Gateway

공인 IP가 없는 VM에도 관리 접속과 외부 패키지 다운로드가 필요할 수 있다. 수업에서는 FE VM을 경유해 BE VM에 SSH로 접속하도록 ProxyCommand를 사용했다. 이 연결은 관리자가 사설 IP에 접근하는 경로일 뿐 BE 자체의 인터넷 송신 경로를 만들어 주지는 않는다.

NAT Gateway는 서브넷의 인스턴스가 외부 대상으로 연결할 때 공인 IP를 사용하는 송신 NAT를 제공한다. 외부에서 시작한 임의의 신규 연결을 VM으로 전달하지 않는다. 수업 기록에는 사설 BE에서 ping이 실패한 뒤 NAT Gateway 연결 후 ping이 성공한 장면이 남아 있다. 다만 Azure NAT Gateway 자체는 TCP·UDP 송신을 지원하며 ICMP는 지원하지 않으므로 이 관찰만으로 NAT Gateway를 통해 전달됐다고 단정할 수 없다. 실제 송신 경로 검증에는 HTTPS나 필요한 TCP·UDP 통신과 송신 IP 확인이 필요하다.

## 2. MariaDB 직접 접속과 Internal Load Balancer

![FE의 DB 서비스 접근, 관리 포트 전달과 인터넷 송신의 차이](../../images/kt-cloud-bootcamp-20260929/private-traffic.svg)

FE에는 MariaDB Client, BE에는 MariaDB Server를 설치했다. BE의 NSG에는 필요한 TCP 3306 접근을 허용하고, 먼저 FE에서 BE의 사설 IP로 직접 접속하는 흐름을 확인했다. DB 서비스가 특정 주소에만 바인딩되어 있다면 NSG를 허용해도 원격 연결되지 않는다. DB 사용자 권한 역시 출발지 범위와 함께 관리해야 한다.

이후 Internal Load Balancer의 Frontend 사설 IP `10.16.3.100`을 DB 접속 주소로 사용했다. 당시 구성에서 서비스 분산 규칙은 TCP 3306을 Backend 3306으로, Inbound NAT 규칙은 2201을 특정 VM `10.16.3.4`의 SSH 22로 전달했다.

| 경로 | 접속 목적 | 전달 대상 |
| --- | --- | --- |
| 직접 사설 IP | 초기 DB 연결 확인 | 특정 BE |
| 내부 LB 3306 | DB 서비스 진입점 | 건강한 Backend |
| Inbound NAT 2201 | 특정 VM 관리 접속 | SSH 22 |
| NAT Gateway | 외부 송신 | 인터넷 대상 |

내부 LB를 추가한다고 DB 복제나 쓰기 일관성이 생기는 것은 아니다. 상태를 보유하는 DB는 Primary/Replica 역할과 장애 전환, 연결 안정성을 별도로 설계해야 한다.

## 3. VM Scale Sets의 역할

VM Scale Sets(VMSS)는 여러 VM을 하나의 확장 단위로 관리하는 기능이다. 동일한 서비스 인스턴스를 늘리고 줄이는 데 유용하며, Azure에서는 Flexible과 Uniform 오케스트레이션 방식을 제공한다. 선택에 따라 인스턴스 관리 방식과 지원 기능이 다르므로 요구사항을 확인한다.

수업에서는 `Microsoft.Insights` 리소스 공급자 등록을 확인하고, VMSS 생성과 부하 분산 연결을 진행했다. FE 서비스 포트는 80에서 80으로 이어졌고, 관리 접속은 22001번부터 시작하는 Inbound NAT 포트에 연결하는 방식이었다.

## 4. 자동 확장과 업그레이드 정책

![VMSS의 메트릭과 확장 규칙, 인스턴스 관리](../../images/kt-cloud-bootcamp-20260929/vmss-policy.svg)

수업에서 확인한 Autoscale 설정 예시는 다음과 같다.

| 설정 | 값 |
| --- | --- |
| 기본/최소 인스턴스 수 | 2 |
| 최대 인스턴스 수 | 20 |
| CPU 사용률이 80% 초과 | 인스턴스 +1 |
| CPU 사용률이 20% 미만 | 인스턴스 -1 |

규칙에는 메트릭 집계 시간과 쿨다운을 함께 고려한다. 순간 부하로 인스턴스가 계속 추가·제거되면 서비스 안정성과 비용에 영향을 준다. 이 수치는 학습용 구성 예시이며 실제 부하를 발생시켜 확장·축소에 성공한 결과를 의미하지 않는다.

업그레이드는 수동, 자동, 순차(rolling) 방식을 구분해 학습했다. 배포 중 가용 인스턴스 수와 헬스 체크를 고려해야 하며 적용 가능한 정책은 오케스트레이션 모드와 구성에 따라 확인한다. 실습 기록에는 생성한 리소스를 정리한 것으로 남겼다.

## 5. 운영 관점의 점검 순서

- 사설 VM 접근 실패: 경유 서버, 라우팅, NSG, SSH 서비스부터 확인한다.
- 외부 패키지 다운로드 실패: 송신 경로와 DNS, NAT Gateway 연결 서브넷을 확인한다.
- 데이터베이스 접속 실패: 직접 연결, DB 리스닝 주소, NSG, 사용자 권한, 내부 LB Probe를 차례로 확인한다.
- 확장 후 웹 오류: 새 인스턴스의 부팅 및 초기화, 애플리케이션 준비 상태, LB 대상 등록을 확인한다.

## 참고자료

- [Microsoft Learn — Azure NAT Gateway](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-overview)
- [Microsoft Learn — Azure Load Balancer](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-overview)
- [Microsoft Learn — VM Scale Sets autoscale](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-autoscale-overview)
