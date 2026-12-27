---
title: "KT Cloud 부트캠프 15주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.08.24~2026.08.28"
description: "Terraform AWS 네트워크와 Resource Identity, IAM, VPC Peering, S3·CloudFront 및 사설 DNS를 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 15주차"]
record_type: "weekly"
study_date: "2026-08-24"
slug: "kt-cloud-bootcamp-week-15"
tags: ["KT Cloud Bootcamp", "Terraform", "AWS", "IAM", "VPC", "S3", "CloudFront"]
---

이번 주에는 Terraform으로 AWS 네트워크와 Private 서버를 구성하고, 여러 리소스의 식별자를 유지하는 방법을 학습했다. 이후 Public Cloud 서비스의 관리 범위와 네트워크 연결, 객체 저장소 및 콘텐츠 전달 방식으로 범위를 넓혔다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 8월 24일 - VPC·Private ASG·Bastion

- 두 AZ에 네 개 Subnet과 Public·Private Route Table 구성
- NAT Gateway와 Private ASG 두 대 배치, Data Source 조회
- Bastion과 SSH Config 작성, 개인 SSH 접속 성공은 미확인

[8월 24일 상세 학습기록](../kt-cloud-bootcamp-20260824/)

## 8월 25일 - Resource Identity

- count로 IAM User 다섯 명 생성
- for_each를 적용한 OpenStack VM에서 was Key만 삭제
- Sensitive Output과 Template for, Project·User 반복 관리

[8월 25일 상세 학습기록](../kt-cloud-bootcamp-20260825/)

## 8월 26일 - Public Cloud·IAM·네트워크

- Region·AZ·Edge, CDN과 관리형 서비스
- IAM User·Role·Policy와 OIDC
- VPC Peering, Endpoint, Security Group 및 NACL
- kt cloud 강사 실습 및 개인 콘솔 메뉴 제한, Backup VPC 준비

[8월 26일 상세 학습기록](../kt-cloud-bootcamp-20260826/)

8월 27일은 멘토링 일정으로 정규 수업 기록이 없다.

## 8월 28일 - S3·CloudFront·Private DNS

- Peering 요청·수락 및 왕복 Route 강사 실습
- S3 객체와 Storage Class, Lifecycle
- 정적 웹사이트 및 비공개 Origin 정책을 이용한 CloudFront 시연
- Route 53 Private Hosted Zone 퀴즈, 개인 환경 최종 성공은 미확인

[8월 28일 상세 학습기록](../kt-cloud-bootcamp-20260828/)

## 운영에서 구분할 경계

| 영역 | 확인할 것 |
| --- | --- |
| IaC | Resource Address, Plan의 교체와 삭제 범위 |
| 네트워크 | 송신 NAT, 관리 Bastion, 왕복 Route와 접근 규칙 |
| 인증·권한 | 신뢰 관계, 임시 자격증명, API 권한 |
| 웹 콘텐츠 | 공개 접근 범위, Origin 제한, 캐시 응답 |
| DNS | 이름 해석과 실제 서비스 연결 |

Private 서버가 인터넷으로 나갈 수 있어도 외부 관리자가 바로 서버로 접속할 수 있는 것은 아니다. VPC Peering이나 Endpoint가 연결되어 있어도 모든 자원에 대한 접근 권한이 부여되는 것은 아니다. 네트워크 경로, 인증·권한, 실제 서비스 응답을 구분해 점검한다.

## 복습 질문

- count 목록의 중간 항목을 제거할 때 Plan을 확인해야 하는 이유는 무엇인가?
- Bastion과 NAT Gateway는 어떤 방향의 통신을 담당하는가?
- VPC Peering이 Active인데 통신하지 못할 때 무엇을 확인해야 하는가?
- S3 Website Endpoint와 비공개 REST Origin을 구분해야 하는 이유는 무엇인가?
- Private DNS가 정상 해석되어도 HTTP 접속이 실패할 수 있는 이유는 무엇인가?
