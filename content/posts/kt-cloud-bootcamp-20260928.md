---
title: 09.28 - Azure 가용성 구성과 Load Balancer·Application Gateway
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: 학습일 2026.09.28
description: VM 장애 도메인, 가용 영역, L4·L7 부하 분산 및 nginx 실습을 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 19주차
record_type: daily
study_date: '2026-09-28'
slug: kt-cloud-bootcamp-20260928
tags:
- Azure
- Availability Set
- Availability Zone
- Load Balancer
- Application Gateway
---

가상머신(VM)이 멈췄을 때 서비스가 계속 동작하려면 VM 자체의 복구뿐 아니라 요청을 다른 서버로 전달할 수 있어야 한다. 이날은 가상화 플랫폼의 고가용성 기능을 살펴보고, Azure에서 장애 영역과 부하 분산을 어떻게 조합하는지 학습했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 가상머신 이동과 장애 복구

KVM의 Live Migration이나 VMware vMotion은 실행 중인 가상머신을 다른 호스트로 옮기는 기술이다. 일반적인 계획된 유지보수에서는 대상 호스트로 메모리 상태를 전송하고 마지막에 실행 상태를 전환한다. 호스트가 갑자기 고장났을 때는 기존 호스트의 상태를 전달할 수 없으므로 별도의 장애 복구 방식이 필요하다.

| 기능 | 핵심 목적 | 차이점 |
| --- | --- | --- |
| Live Migration / vMotion | 계획된 VM 이동 | 이동 원본 호스트가 동작해야 함 |
| VMware DRS | 호스트 자원 부하에 따른 배치 개선 | 자원 균형 중심 |
| VMware DPM | 전력 사용 최적화 | 호스트 통합·전원 관리 |
| VMware HA | 물리 호스트 장애 시 VM 재시작 | 재시작 시간 발생 가능 |
| VMware FT | 지원 구성에서 보조 VM으로 실행 상태 유지 | HA와 다른 복제 방식 및 제약 |

VM 복구 기능만으로 애플리케이션의 상태까지 자동으로 보호되는 것은 아니다. 데이터 복제, 요청 재시도, 세션 관리가 함께 필요하다.

## 2. Azure의 장애 범위

Availability Set은 VM을 장애 도메인(Fault Domain, FD)과 업데이트 도메인(Update Domain, UD)에 나누어 배치하는 논리적 그룹이다. FD는 전력·네트워크 등 공통 인프라 장애 범위를, UD는 계획된 유지보수 시 함께 영향을 받는 범위를 나타낸다. Availability Zone은 리전 내부의 물리적으로 분리된 시설 영역이다.

![VM 배치와 장애 도메인, 가용 영역의 차이](../../images/kt-cloud-bootcamp-20260928/availability-boundary.svg)

단일 VM을 Availability Set에 넣는 것만으로 서비스가 이중화되지는 않는다. 다른 영역에 정상 VM이 존재하고 요청을 전달할 수 있어야 한다. 가용 영역 간 배치도 데이터베이스 복제나 장애 전환까지 보장하지는 않으므로 애플리케이션 요구사항에 맞게 설계한다.

## 3. VNet과 웹 서버 구성

수업에서는 East US의 VNet과 세 개의 서브넷을 사용했다.

| 네트워크 | 당시 설정 | 용도 |
| --- | --- | --- |
| VNet | 10.16.0.0/16 | 서비스 네트워크 |
| Gateway | 10.16.1.0/24 | 게이트웨이용 |
| FE | 10.16.2.0/24 | 프런트엔드 |
| BE | 10.16.3.0/24 | 백엔드 |

FE Availability Set은 FD 2개, UD 6개로 설정했다. 수업 화면에는 한 VM이 FD 0, UD 0에 배치된 상태가 나타났고, nginx의 `hello, Azure` 응답을 확인했다. 이 결과는 웹 서버가 요청을 처리한다는 확인이며, 여러 VM의 장애 전환까지 확인한 결과는 아니다.

## 4. Load Balancer와 Application Gateway

![L4 부하 분산과 L7 요청 처리 비교](../../images/kt-cloud-bootcamp-20260928/lb-gateway.svg)

Azure Load Balancer는 IP 주소와 TCP/UDP 포트 등 전송 계층의 흐름에 따라 트래픽을 분배한다. Application Gateway는 HTTP/HTTPS 요청의 호스트나 경로 등의 정보를 이용해 웹 요청을 처리할 수 있다.

| 구분 | Azure Load Balancer | Application Gateway |
| --- | --- | --- |
| 계층 | L4 | L7 |
| 대표 용도 | TCP·UDP 서비스 분산 | HTTP·HTTPS 웹 서비스 |
| 대상 상태 확인 | Health Probe | Health Probe |
| 라우팅 기준 | IP·포트·프로토콜 등 | Listener·호스트·경로 등 |

Application Gateway 구성은 전용 서브넷을 확보하고 Frontend IP, Listener, Backend Pool, Backend Settings, Routing Rule을 연결하는 흐름이다. Health Probe는 게이트웨이가 실제로 접근하는 경로와 상태를 확인한다. 수업에서는 Application Gateway를 경유해 HTTP hello 응답을 확인했다.

## 5. 포트 전달과 장애 확인

Inbound NAT 규칙은 특정 Frontend 포트를 VM의 특정 Backend 포트로 전달하는 기능이다. Load Balancing Rule처럼 여러 서버에 서비스를 분산하는 목적과 다르다. 반대로 NAT Gateway는 사설 서브넷의 외부 송신 연결을 위한 기능이다.

웹 요청이 실패하면 먼저 VM에서 nginx가 실행되고 해당 포트가 열려 있는지 확인한다. 이후 NSG, Backend Pool 연결, Probe 상태, Listener와 Routing Rule 순으로 확인한다. 정상 응답을 얻더라도 실제 고가용성을 증명하려면 한 서버를 제외한 상태에서도 요청이 처리되는지 별도로 확인해야 한다.

## 참고자료

- [Microsoft Learn — Availability options for Azure VMs](https://learn.microsoft.com/en-us/azure/virtual-machines/availability)
- [Microsoft Learn — Azure Load Balancer](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-overview)
- [Microsoft Learn — Application Gateway](https://learn.microsoft.com/en-us/azure/application-gateway/overview)
- [Microsoft Learn — Application Gateway health monitoring](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-probe-overview)
- [VMware — vSphere 7.0 U3 Performance Best Practices](https://www.vmware.com/docs/vsphere-esxi-vcenter-server-70u3-performance-best-practices)
