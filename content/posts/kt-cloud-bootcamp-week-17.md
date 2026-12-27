---
title: "KT Cloud 부트캠프 17주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.09.14~2026.09.18"
description: "AWS VPN과 Cognito 인증, FastAPI·RDS·S3 종합 실습을 마무리하고 Azure의 위치·리소스 관리·신원 모델을 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 17주차"]
record_type: "weekly"
study_date: "2026-09-14"
slug: "kt-cloud-bootcamp-week-17"
tags: ["KT Cloud Bootcamp", "AWS", "VPN", "Cognito", "FastAPI", "RDS", "Azure", "Entra ID"]
---

이번 주에는 안전한 네트워크 접속에서 시작해 사용자 인증, 애플리케이션 요청과 데이터 저장까지 AWS 종합 실습을 마무리했다. 금요일부터는 같은 클라우드 운영 문제를 Azure의 리전, ARM, Resource Group, Entra ID 관점에서 다시 정리했다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 9월 14일 - VPN과 안전한 사설망 접속

- Site-to-Site VPN은 네트워크끼리, Client VPN은 개별 클라이언트와 네트워크를 연결한다.
- GNS3에서 IKE 협상과 ESP 트래픽을 학습하고 검증했다.
- AWS Client VPN에서 인증서, Endpoint, 네트워크 연결 및 접근 규칙을 구성해 EC2 사설 IP까지 접근했다.

[9월 14일 상세 학습기록](../kt-cloud-bootcamp-20260914/)

## 9월 15일 - Cognito와 애플리케이션 인증

- User Pool의 로그인·토큰과 Identity Pool의 임시 AWS 자격 증명 역할을 구분했다.
- DNS, HTTPS ALB, Cognito 인증을 연결하고 EC2와 Lambda 백엔드를 순차 구성했다.
- Lambda의 S3 접근 거부를 통해 사용자 인증과 백엔드 IAM 권한을 분리해서 점검했다.

[9월 15일 상세 학습기록](../kt-cloud-bootcamp-20260915/)

## 9월 16일 - AWS 종합 실습

- Public, Private Web, Private DB 서브넷과 ALB·Bastion·NAT 경로 분리
- DB Subnet Group과 Parameter Group, RDS MariaDB 및 IAM Role 구성
- ALB → FastAPI → RDS/S3 요청으로 회원가입·로그인·업로드 검증
- HTTP 성공뿐 아니라 실제 DB 행과 S3 객체 조회, 주요 실습 리소스 정리

[9월 16일 상세 학습기록](../kt-cloud-bootcamp-20260916/)

## 9월 17일 - 멘토링

멘토링 진행으로 정규 수업은 없었다.

## 9월 18일 - Azure 시작

- Geography, Region, Availability Zone의 위치 관계와 Availability Set 비교
- ARM과 Resource Provider, Subscription 및 Resource Group 관리 범위
- Public IP, Tag, Move, Lock의 개념과 운영 시 주의점
- Entra ID Tenant의 신원 관리와 Azure RBAC 권한 범위 이해

[9월 18일 상세 학습기록](../kt-cloud-bootcamp-20260918/)

## 이번 주에 연결한 운영 관점

| 확인하려는 문제 | AWS에서 다룬 사례 | Azure에서 연결할 개념 |
| --- | --- | --- |
| 안전한 네트워크 진입 | VPN, 라우팅, SG | VNet, VPN, NSG |
| 신원과 접근 권한 | Cognito, IAM Role | Entra ID, Azure RBAC |
| 서비스 요청 경로 | ALB, Private EC2 | Azure의 네트워크·부하 분산 서비스 |
| 실제 데이터 상태 | RDS 행, S3 객체 | 데이터베이스·스토리지의 별도 검증 |
| 리소스 수명주기 | 의존성 순서에 따른 정리 | ARM, Resource Group, Lock |

Azure의 후속 네트워크·컴퓨팅 실습은 이후 수업에서 다룬다. AWS에서 학습한 서비스와 Azure 용어는 기능상 유사점이 있지만 일대일로 대응하지 않는다.

문제가 발생하면 접속 경로, 인증, 호출 권한, 애플리케이션 실행, 데이터 저장을 차례대로 확인한다. VPN이 연결됐다고 실제 서버에 접근 가능한 것은 아니고, 사용자 로그인이 성공했다고 백엔드에 S3 권한이 부여되는 것도 아니다. 서비스 응답과 실제 저장 결과를 별도로 보는 습관은 두 클라우드에서 모두 중요하다.

## 복습 질문

- Site-to-Site VPN과 Client VPN의 연결 주체는 어떻게 다른가?
- Cognito 인증과 Lambda의 S3 접근 권한은 왜 분리되는가?
- ALB와 NAT Gateway가 각각 처리하는 트래픽은 무엇인가?
- DB Subnet Group에 두 AZ를 지정하면 Multi-AZ가 자동 활성화되는가?
- Azure Tenant와 Subscription, Resource Group의 차이는 무엇인가?
- Resource Lock은 데이터 영역의 객체 삭제도 항상 막는가?
