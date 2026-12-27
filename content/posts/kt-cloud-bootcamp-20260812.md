---
title: "08.12 - Terraform 변수와 AWS ASG·ALB·HTTPS"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.12"
description: "Terraform 변수로 환경별 값을 분리하고 AWS Console에서 자동 확장과 HTTPS 요청 경로를 구성했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 14주차"]
record_type: "daily"
study_date: "2026-08-12"
slug: "kt-cloud-bootcamp-20260812"
tags: ["Terraform", "AWS", "Auto Scaling", "ALB", "Route 53", "ACM"]
---

Terraform의 Variable을 이용해 같은 코드를 환경에 맞게 재사용하는 방법을 정리했다. AWS Console에서 자동 확장과 HTTPS를 구성하는 수업 실습에 이어 Terraform AWS Provider를 준비했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 변수와 자료형

Variable은 인프라 구조와 환경별 설정값을 분리한다. 타입을 지정하면 자료형이 맞지 않는 입력을 줄일 수 있다.

| 타입 | 예시 용도 |
| --- | --- |
| string | Region, 이름 |
| number | 서버 개수 |
| bool | 기능 활성화 |
| list | Subnet 목록 |
| map | Tag |
| object | 관련 설정 묶음 |

default, terraform.tfvars, TF_VAR_ 환경변수와 -var 옵션으로 값을 전달할 수 있다. Secret을 default나 Git 추적 파일에 넣지 않는다. sensitive 설정은 출력 노출을 줄일 뿐 State 자체를 암호화하지 않는다.

수업에서 다룬 숫자 변수는 선언과 실제 값을 분리할 수 있다. 다음은 `var.tf` 예시다.

~~~hcl
variable "instance_count" {
  type = number
}
~~~

`terraform.tfvars`에는 `instance_count = 2`처럼 환경별 값을 지정하고, 리소스에서는 `var.instance_count`를 참조한다. Boolean 변수와 조건식도 활용할 수 있다. 예를 들어 `count = var.create_volume ? 1 : 0`은 조건에 따라 Volume을 생성하거나 생성하지 않는다. 기존 Volume에 이 값을 바꿀 때는 삭제가 계획되는지 확인해야 한다.

## 2. Launch Template과 Auto Scaling Group

Launch Template은 AMI, Instance Type, Key Pair, Security Group, User Data 등 서버 생성 규격을 정의한다. ASG(Auto Scaling Group)는 이 규격으로 인스턴스를 만들고 수량을 관리한다.

실습은 최소 2, Desired 2, 최대 4로 구성했다. Desired는 원하는 현재 용량이며 Min과 Max는 조정 범위다. 장애 시 Desired를 맞추기 위한 교체와 부하에 따른 Desired 변경은 구분한다.

## 3. ALB와 Target Group

ALB(Application Load Balancer)는 HTTP·HTTPS 요청을 처리하는 Layer 7 Load Balancer다. Listener가 요청을 받아 Target Group에 연결하고 Target Health에 따라 서비스할 Backend를 선택한다.

![AWS HTTPS 요청과 ASG의 인스턴스 수량 관리 관계](../../images/kt-cloud-bootcamp-20260812/aws-asg-alb.svg)

Health Check는 인스턴스가 Running이라는 정보와 별개다. 실제 요청 경로와 애플리케이션 응답 코드를 확인한다.

## 4. Target Tracking 실습

평균 CPU 목표값 20%, Instance Warmup 120초로 설정한 Target Tracking 정책을 사용했다. 두 Target이 Healthy인 것을 확인한 후 부하 도구로 CPU 사용률을 올렸다. 수업 실습에서 EC2가 2 → 3 → 4대로 증가한 것을 확인했다.

Warmup은 새 인스턴스가 정상적인 메트릭을 제공하기 전의 영향을 완화하는 데 사용된다. 메트릭 수집, 정책 평가, 부팅, Health Check에 시간이 필요하므로 확장은 즉시 완료되지 않는다. Scale In은 이번 관찰 결과와 구분한다. 부하 검증은 격리 환경과 비용·최대 용량을 확인한 뒤 실행해야 한다.

## 5. Route 53과 ACM 인증서

Route 53 Alias로 Domain을 ALB에 연결했다. DNS가 요청을 Backend에 직접 전달하는 것은 아니며 ALB가 HTTP 요청을 처리한다.

ACM(AWS Certificate Manager)에서 Wildcard Certificate를 요청하고 DNS Validation으로 Domain 통제 권한을 확인했다. ALB HTTPS Listener에 인증서를 적용했다. Wildcard는 일반적으로 최상위 이름과 모든 하위 단계까지 자동으로 포함하는 것은 아니므로 실제 인증서 이름을 확인한다.

## 6. HTTPS 종료와 Redirect

ALB의 443 Listener에서 TLS를 종료하고 Target Group으로 연결했다. HTTP 80 Listener는 HTTPS로 Redirect하도록 설정했다. 이로써 강의 실습에서 DNS, 인증서, 외부 HTTPS 요청과 Backend 응답이 연결됐다.

클라이언트에서 ALB까지 암호화된다고 ALB에서 Backend까지 자동으로 암호화되는 것은 아니다. 내부 전송 보호 요구사항이 있다면 Target Group의 Protocol과 인증·네트워크 정책을 별도로 설계한다.

HTTPS 복습 시 점검 순서는 다음과 같다.

| 확인 대상 | 확인할 조건 |
| --- | --- |
| Route 53 Alias | 원하는 도메인이 ALB로 해석되는가 |
| ACM 인증서 | DNS 검증 완료·도메인 이름 일치 |
| ALB 80 Listener | HTTPS 443으로 Redirect |
| ALB 443 Listener | 인증서 연결·올바른 Target Group |
| Target | Health Check 정상·실제 HTTP 응답 |

Scale Out으로 EC2가 늘어난 것과 새 Target이 실제로 Healthy가 되는 것은 별도 확인한다.

## 7. Terraform AWS Provider 준비

실습용 IAM User와 Access Key, AWS CLI, Provider 설정을 준비했다. 강의에서 넓은 IAM 권한을 사용했지만 운영에서는 필요한 최소 권한과 임시 Credential을 우선한다.

Provider는 5.86.0, Region은 ap-northeast-1로 선언했다. 이날 수업은 Terraform Credential 연결 및 실제 init/plan/apply 직전에서 종료됐다. 콘솔 실습 성공을 Terraform AWS 리소스 생성 성공으로 바꾸어 기록하지 않는다.

## 참고자료

- [AWS Target Tracking Scaling Policy](https://docs.aws.amazon.com/autoscaling/ec2/userguide/policy_creating.html)
- [AWS ALB HTTPS Listener](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/create-https-listener.html)
