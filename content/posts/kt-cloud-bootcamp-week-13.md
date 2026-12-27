---
title: "KT Cloud 부트캠프 13주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.08.03~2026.08.07"
description: "Istio 트래픽 관리와 HTTPS, Kubernetes RBAC를 공부하고 Terraform으로 OpenStack 네트워크와 인스턴스를 관리했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 13주차"]
record_type: "weekly"
study_date: "2026-08-03"
slug: "kt-cloud-bootcamp-week-13"
tags: ["KT Cloud Bootcamp", "Istio", "Kubernetes", "Terraform", "OpenStack"]
---

이번 주에는 Istio 트래픽 관리와 Kubernetes 권한 설정을 공부하고 IaC를 활용한 OpenStack 자원 관리로 넘어갔다. 8월 3~4일은 휴가 중 강사 자료를 바탕으로 보충학습한 범위이며 5일은 정규 수업 대신 프로젝트 복구·검증에 집중했다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 8월 3일 - Istio 설치와 Service Mesh

- Service DNS, DestinationRule, VirtualService, Sidecar, Gateway 및 Retry 학습
- 8월 6일 보강 실습에서 Istio 1.29.6 Control Plane과 Proxy 연결 확인
- 내부 및 외부 HTTP 200 확인, Chaos·Retry는 별도 재현하지 않음

[8월 3일 상세 학습기록](../kt-cloud-bootcamp-20260803/)

## 8월 4일 - 조건부 Routing과 TLS

- 버전 Subset과 요청 Header 기반 트래픽 분리
- Domain 기반 Gateway, TLS Secret 및 CA Chain 신뢰 검증
- HTTPS Redirect와 장애 점검 방법 학습; 직접 재현하지 않음

[8월 4일 상세 학습기록](../kt-cloud-bootcamp-20260804/)

## 8월 6일 - RBAC와 Terraform 기초

- ServiceAccount에 Namespace 권한을 연결하고 허용·거부 결과 점검
- OpenStack Provider를 준비한 뒤 Instance 생성, Security Group 수정, Network 변경에 따른 교체, 삭제 확인
- State와 실제 인스턴스 데이터 Backup 차이 정리

[8월 6일 상세 학습기록](../kt-cloud-bootcamp-20260806/)

## 8월 7일 - Terraform 의존 관계와 OpenStack 네트워크

- CLI·Provider Version Constraint, Lock File, State와 Graph 학습
- Network, Subnet, Router Interface, Instance 및 Floating IP 구성
- 유효하지 않은 Key Pair 오류 수정 및 교체 후 Fixed IP 변경 관찰
- 마지막 관리 자원 7개 삭제, 기존 Router 유지 확인; 개인 SSH 접속 결과는 미확인

[8월 7일 상세 학습기록](../kt-cloud-bootcamp-20260807/)

## 운영 정책과 검증의 관계

| 영역 | 설정 | 검증 |
| --- | --- | --- |
| Service Mesh | Gateway, VirtualService, DestinationRule | Proxy 연결, 내부·외부 응답, 요청 경로 |
| TLS | 인증서와 TLS Secret | Hostname, 신뢰 체인, HTTPS 응답 |
| Kubernetes RBAC | Role과 Binding | 허용된 요청과 거부된 요청 |
| Terraform | HCL, Provider, State | Plan, Apply 결과 및 실제 API 상태 |
| OpenStack 네트워크 | Subnet, Router Interface, Floating IP | Topology, 주소 연결 및 실제 접속 |

정책이나 코드가 유효해도 실제 요청이 성공하는지는 별도의 문제다. Terraform의 validate 성공으로 실제 API 자원 존재를 확정할 수 없고, Istio Gateway 설정만으로는 노드·네트워크 장애가 해결되지 않는다.

## 복습 질문

- DestinationRule과 VirtualService가 각각 정하는 대상은 무엇인가?
- Header 기반 Routing을 인증으로 사용하면 어떤 문제가 있는가?
- RoleBinding이 ClusterRole을 참조하면 권한 범위는 어떻게 되는가?
- Terraform State와 Provider Lock File은 어떻게 다른가?
- Data Source로 조회한 Router는 왜 일반적인 Destroy 대상이 아닌가?
- Instance Replace 이전에 데이터와 접속 경로를 어떻게 확인할 것인가?

다음 학습에서는 Terraform으로 여러 인스턴스와 Security Group, 웹 서버, Load Balancer를 구성하는 방향으로 확장한다.
