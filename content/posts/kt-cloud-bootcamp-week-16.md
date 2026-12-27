---
title: "KT Cloud 부트캠프 16주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.09.07~2026.09.11"
description: "EKS와 ECS에서 컨테이너를 실행하고 확장하며 SES, DynamoDB, Lambda 및 CI/CD로 애플리케이션 운영을 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 16주차"]
record_type: "weekly"
study_date: "2026-09-07"
slug: "kt-cloud-bootcamp-week-16"
tags: ["KT Cloud Bootcamp", "AWS", "EKS", "ECS", "DynamoDB", "Lambda", "CI/CD"]
---

한 주의 휴식 후 AWS 수업을 재개했다. 컨테이너를 배포하고 확장하는 방식에서 데이터 저장, 이메일 처리, 이벤트 기반 실행과 자동 배포까지 애플리케이션 플랫폼의 여러 영역을 연결했다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 9월 7일 - EKS와 EFS CSI

- EKS 워커 노드 두 대 Ready, nginx 포트 포워딩과 외부 응답 확인
- ECR Private Image와 LoadBalancer Service
- EFS Access Point를 통한 동적 공급, RWX PVC Bound와 Pod Running

[9월 7일 상세 학습기록](../kt-cloud-bootcamp-20260907/)

## 9월 8일 - Karpenter

- Pod Scaling과 Node Scaling 역할 비교
- NodePool·EC2NodeClass, Controller 권한 및 설치 오류 대응
- Pending Pod 다섯 개에서 새 Node 생성 및 Running 전환, 부하 축소 후 Node 제거
- DELETE_FAILED 직접 원인과 최종 잔여 자원 정리 미확인

[9월 8일 상세 학습기록](../kt-cloud-bootcamp-20260908/)

## 9월 9일 - ECS·SES

- ECS Fargate Task와 ALB DNS 웹 응답
- Domain Identity·DKIM, SMTP 메일 발신 확인
- S3 권한 오류와 MX 누락 해결 후 Mail Object 생성

[9월 9일 상세 학습기록](../kt-cloud-bootcamp-20260909/)

## 9월 10일 - CloudWatch·DynamoDB·Serverless

- 모니터링과 관계형·NoSQL 데이터베이스 비교
- StudentScore PK/SK 및 과목별 GSI, Query 3개와 Scan Filter 9→3 검증
- EC2와 Lambda·API Gateway의 비용 구조 비교

[9월 10일 상세 학습기록](../kt-cloud-bootcamp-20260910/)

## 9월 11일 - Lambda와 CI/CD

- Lambda Runtime과 환경 변수, Boto3 호출 실습
- Region 불일치 해결 및 IAM 실행 권한 구분
- Ubuntu에서 Amazon Linux 2023으로 재구성, CodeDeploy Agent 실행 확인
- 강사 시연의 GitHub v1→v2 자동 배포 흐름

[9월 11일 상세 학습기록](../kt-cloud-bootcamp-20260911/)

## 서비스 설정과 실제 결과

| 영역 | 구성 확인 | 실제 검증 기준 |
| --- | --- | --- |
| 컨테이너 | 이미지, Task·Pod, Service | Ready·Running 및 HTTP |
| 스토리지 | PVC, CSI, Mount Target | Bound 및 실제 읽기·쓰기 |
| 확장 | NodePool과 정책 | Pending 해소와 축소 |
| 이메일 | Identity·MX·Receipt Rule | 실제 수신 및 S3 Object |
| 서버리스 | Runtime·권한·Region | 함수 결과와 로그 |
| 배포 | Pipeline·Agent·AppSpec | 대상 파일과 브라우저 응답 |

서비스 상태와 사용자 관점의 결과를 분리해 점검한다. IAM은 여러 서비스에서 반복되는 경계다. 호출 주체가 어떤 API와 리소스에 접근하는지 확인해야 네트워크 문제와 권한 오류를 구분할 수 있다.

## 복습 질문

- HPA와 Karpenter는 각각 어떤 용량을 조절하는가?
- EBS와 EFS의 스토리지 모델 및 접근 범위는 어떻게 다른가?
- SES에서 MX 누락과 S3 Write 권한 오류는 왜 다른 계층의 문제인가?
- DynamoDB에서 FilterExpression으로 반환 건수를 줄여도 읽기 비용이 줄지 않을 수 있는 이유는?
- CodePipeline 단계 성공과 실제 배포 성공을 어떻게 구분하는가?
