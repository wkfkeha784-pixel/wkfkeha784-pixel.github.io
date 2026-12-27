---
title: "KT Cloud 부트캠프 14주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.08.10~2026.08.14"
description: "Terraform Lifecycle과 OpenStack 자원 관리부터 AWS Auto Scaling·Load Balancer, Remote State 협업까지 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 14주차"]
record_type: "weekly"
study_date: "2026-08-10"
slug: "kt-cloud-bootcamp-week-14"
tags: ["KT Cloud Bootcamp", "Terraform", "OpenStack", "AWS", "Auto Scaling", "State"]
---

이번 주에는 Terraform이 관리하는 OpenStack 자원의 범위를 확장하고 AWS로 넘어갔다. 단일 서버를 생성하는 것에서 여러 서버를 하나의 서비스로 관리하고 팀에서 인프라 상태를 공유하는 방식까지 학습했다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 8월 10일 - Lifecycle과 다중 인스턴스

- Security Group 제자리 변경, Flavor Resize, Key Pair 교체 구분
- User Data 및 Remote Exec 결과 파일 확인
- count로 다중 인스턴스 및 Floating IP 연결, Apply 10 added 확인
- Nginx 퀴즈 개인 실행 결과는 미확인

[8월 10일 상세 학습기록](../kt-cloud-bootcamp-20260810/)

## 8월 11일 - Octavia와 Cinder

- Load Balancer VIP, Listener, Pool, Member와 Health Monitor 구성
- 동일 LB 주소로 SERVER 1·2 응답을 확인한 시연
- Cinder vol1 Boot Volume 및 vol2 Available 상태, 루트 파일시스템 확인 시연
- 개인 환경에서 동일 결과를 재현했는지는 미확인

[8월 11일 상세 학습기록](../kt-cloud-bootcamp-20260811/)

## 8월 12일 - Variable과 AWS Console

- 환경별 값과 인프라 코드 분리
- AWS Launch Template, ASG, ALB, Target Tracking 구성
- CPU 부하 후 EC2 2→3→4대로 Scale Out 확인
- Route 53, ACM, HTTPS Listener 및 Redirect 적용
- AWS Terraform Provider 준비; 실제 Apply는 다음 학습 범위

[8월 12일 상세 학습기록](../kt-cloud-bootcamp-20260812/)

## 8월 13일 - Terraform AWS EC2

- Key Pair, Security Group, EC2와 State·Output 확인
- Web Port 8888 변수와 User Data, HTTP 응답 확인
- User Data 변경 시 교체와 create_before_destroy의 차이 정리
- VPC와 Subnet Data Source 조회 후 ASG 작성 준비

[8월 13일 상세 학습기록](../kt-cloud-bootcamp-20260813/)

## 8월 14일 - ASG·CLB와 Remote State

- Terraform으로 Launch Template, ASG 2대 및 Classic Load Balancer 구성
- LB DNS의 TEST PAGE 응답 확인
- S3 State, Versioning, Encryption, Locking 및 Backend Bootstrap 학습
- 실제 Remote State Object·Lock·RDS Apply 최종 결과는 미확인

[8월 14일 상세 학습기록](../kt-cloud-bootcamp-20260814/)

## 인프라를 변경할 때 확인할 항목

| 영역 | 확인할 것 |
| --- | --- |
| Terraform | Plan의 생성·수정·교체·삭제, State 매핑 |
| Compute | Resize 조건, 부팅과 실제 서비스 응답 |
| Load Balancer | Listener, Backend 등록·Health, 외부 HTTP |
| Storage | Boot Volume·삭제 정책·파일시스템 |
| Auto Scaling | 실제 용량, Health, 등록 및 제거 |
| 협업 | State 저장 위치, 잠금, 권한, 복구 가능성 |

서비스가 정상 응답해도 교체 시 데이터가 유지되거나 자동 확장한 인스턴스가 자동 등록된다고 단정할 수 없다. IaC의 코드 변경이 실제 서비스와 데이터에 미치는 영향을 별도로 점검해야 한다.

## 복습 질문

- create_before_destroy만으로 무중단 서비스가 보장되지 않는 이유는 무엇인가?
- User Data와 Remote Exec의 실행 시점 및 재실행 조건은 무엇인가?
- Cinder의 Boot Volume 보존 정책은 Backup과 어떻게 다른가?
- ALB Target Group과 CLB Backend 등록의 차이는 무엇인가?
- ASG Desired Capacity와 Target Health는 어떻게 구분하는가?
- State Versioning과 State Locking을 모두 고려해야 하는 이유는 무엇인가?

