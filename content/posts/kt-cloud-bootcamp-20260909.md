---
title: "09.09 - ECS·Fargate·SES 이메일 송수신"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.09"
description: "ECR 컨테이너 배포와 SES 발신 및 Route 53·S3 기반 수신 경로를 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 16주차"]
record_type: "daily"
study_date: "2026-09-09"
slug: "kt-cloud-bootcamp-20260909"
tags: ["AWS", "ECS", "Fargate", "ALB", "SES", "DKIM", "Route 53"]
---

Kubernetes가 아닌 AWS 자체 컨테이너 오케스트레이터 ECS를 이용해 애플리케이션을 배포했다. 이후 애플리케이션용 이메일 서비스를 연동하며 DNS와 IAM 정책을 함께 점검했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. EKS와 ECS

ECS(Elastic Container Service)는 AWS의 컨테이너 오케스트레이션 서비스다. EKS는 Kubernetes API와 생태계를 사용한다. ECS에서는 Task Definition이 컨테이너 실행 규격을, Task는 실제 실행 단위를, Service는 원하는 Task 개수와 배포 상태를 관리한다.

Fargate는 사용자가 EC2 인스턴스를 직접 관리하지 않고 컨테이너용 컴퓨팅을 이용하는 방식이다.

## 2. Fargate Task와 ALB

ECR에 blue 태그의 이미지를 등록하고 Fargate Task Definition을 작성했다.

| 설정 | 실습값 |
| --- | --- |
| 실행 환경 | Linux / x86_64 |
| CPU | 0.5 vCPU |
| 메모리 | 1GB |
| 컨테이너 포트 | 80 |

ECS Service에 VPC, Subnet, Security Group을 연결하고 Public IP를 자동 할당했다. ALB(Application Load Balancer)에 HTTP 80 Listener 및 Target Group을 연결한 뒤 DNS로 접속해 nginx 응답을 확인했다.

운영에서 인터넷 접속이 필요한 것은 일반적으로 공개 ALB다. Task는 Private Subnet에 둘 수 있으며 이미지 다운로드 및 로그 전송에 필요한 네트워크 경로를 따로 확보한다.

Fargate의 awsvpc Network Mode에서는 Task별 ENI(Elastic Network Interface, 가상 네트워크 인터페이스)를 갖는다. ALB Target Group은 Task의 IP를 대상으로 등록하므로 Target Type은 ip를 사용한다.

![ECS의 이미지 공급·Task 관리와 외부 HTTP 요청 경로](../../images/kt-cloud-bootcamp-20260909/ecs-fargate-alb.svg)

서비스가 원하는 수량을 유지하는지와 ALB의 Target Health가 정상인지는 별도 상태다. 브라우저 nginx 응답은 실제 외부 요청 경로를 확인한 결과다.

## 3. SES 발신과 Domain Identity

SES(Simple Email Service)는 애플리케이션에서 이메일을 발송하거나 수신 이벤트를 처리하는 관리형 서비스다. SMTP(Simple Mail Transfer Protocol)는 메일을 전송하는 프로토콜이다.

Route 53 Hosted Zone의 도메인을 SES Identity에 등록하고 Easy DKIM을 설정했다. DKIM(DomainKeys Identified Mail)은 발신 메시지의 서명을 검증할 수 있도록 한다. Domain Identity 확인 후 Sandbox에서 검증된 수신자에게 테스트 메일을 보내 Gmail 수신을 확인했다.

Python smtplib의 SMTP SSL 465 포트 발신 시연에서도 메일 응답을 확인했다. SMTP Credential은 코드·로그에 저장하지 않고 보호해야 한다. 노출이 의심되는 자격증명은 회전 또는 폐기하고 사용 여부를 확인한다.

![SES 발신의 도메인 검증 및 SMTP 전달 경로](../../images/kt-cloud-bootcamp-20260909/ses-outbound.svg)

발신에서는 검증된 Identity와 SMTP 인증, 수신에서는 MX와 Receipt Rule이 중요하다. DKIM은 발신 메시지의 서명 검증에 쓰이며 수신할 서버를 지정하는 MX와는 목적이 다르다.

## 4. SES Inbound·S3 수신

![DNS MX 조회와 SES Receipt Rule의 S3 저장 경로](../../images/kt-cloud-bootcamp-20260909/ses-inbound.svg)

외부 SMTP 서버는 도메인의 MX(Mail Exchange) 레코드를 조회하여 수신 서버를 찾는다. SES가 수신한 메일은 활성 Receipt Rule Set의 규칙에 따라 S3 Object로 저장할 수 있다. 제공 리전 및 S3 저장 조건을 확인한다.

## 5. S3 권한 오류

S3 Action을 설정할 때 Could not write to bucket 오류가 발생했다. Bucket Policy에 SES 서비스 주체의 s3:PutObject 허용과 SourceAccount·SourceArn 조건을 추가하는 과정으로 해결했다.

권한은 실제 수신 규칙과 저장 대상의 범위로 한정한다. S3 공개 접근을 허용할 필요가 없으며, 이메일에는 개인정보가 포함될 수 있으므로 저장·열람·보존 정책을 적용한다.

## 6. MX 누락과 Bounce

이후 메일 발송에서 Bounce가 나타났다. dig mx 조회 결과 MX 레코드가 없음을 확인했고, Route 53에 실습 리전의 SES Inbound Endpoint를 MX로 등록했다.

~~~bash
dig mx example.com
~~~

위 명령의 example.com은 조회할 도메인으로 바꾸는 예시다. DNS 응답의 MX 우선순위와 대상 호스트를 점검한다. 실제 실습에서는 MX 정상 조회 후 다시 메일을 보내 새 S3 Object가 생성되었다.

| 증상 | 우선 점검 |
| --- | --- |
| ALB 접근 실패 | Service·Task 상태, IP Target Health, 보안 그룹 |
| 테스트 메일 발신 실패 | Identity 검증, Sandbox 수신자 제한, SMTP 인증 |
| 수신 메일 Bounce | MX 레코드와 수신 리전의 Endpoint |
| S3 Object 미생성 | 활성 Receipt Rule, S3 Action·Bucket Policy |

## 7. 실습 정리

컨테이너 배포는 브라우저 응답으로, 발신은 실제 메일 수신으로, 수신 규칙은 DNS와 Object 생성으로 확인했다. 자격증명 폐기 및 ECS·SES·S3·DNS 자원의 최종 정리 상태까지는 확인되지 않았다.

## 참고자료

- [Amazon SES 이메일 수신](https://docs.aws.amazon.com/ses/latest/dg/receiving-email.html)
- [Amazon SES 수신 권한](https://docs.aws.amazon.com/ses/latest/dg/receiving-email-permissions.html)
