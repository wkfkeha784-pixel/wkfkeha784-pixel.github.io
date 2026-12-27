---
title: "08.13 - Terraform AWS EC2·User Data와 State 관리"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.13"
description: "Terraform으로 AWS EC2·Key Pair·Security Group을 구성하고 Web Port 변수와 교체 정책, 협업 State를 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 14주차"]
record_type: "daily"
study_date: "2026-08-13"
slug: "kt-cloud-bootcamp-20260813"
tags: ["Terraform", "AWS", "EC2", "State", "User Data"]
---

전날 AWS Provider를 준비한 후 Terraform으로 실제 AWS 리소스를 구성했다. 코드 공유와 State 공유의 차이를 배우고 EC2의 Web Server 초기화와 변경 시 교체 정책을 연결했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 팀의 State와 Credential

Git에 같은 Terraform 코드를 공유해도 각자 Local State를 보유하면 실제 리소스에 대한 관리 정보가 달라질 수 있다. S3 Remote Backend로 State를 공유하고 Locking으로 동시 변경을 제한하는 구조를 학습했다. 실제 Remote Backend 전환은 이 날의 실습 범위가 아니었다.

AWS Credential을 환경변수, AWS CLI 설정, Variable 등으로 전달하는 방식을 비교했다. 운영에서는 가능한 임시 자격증명과 역할을 사용하고 State, Plan 파일에도 민감값이 포함될 수 있다는 점을 고려한다.

## 2. Key Pair와 Security Group

로컬에서 만든 SSH 공개키를 aws_key_pair로 등록하고 Security Group으로 인스턴스의 네트워크 접근 범위를 설정했다. 실제 예시는 넓은 접근을 허용했지만 운영에서는 관리 경로를 제한해야 한다.

EC2의 Key Name과 Security Group ID는 생성한 Resource의 속성을 직접 참조했다. 이를 통해 값과 의존 관계를 함께 전달한다.

SSH 공개키 등록과 EC2 연결에서 사용한 핵심 구조는 다음과 같다. 파일 경로와 이름은 복습용으로 바꿨다. 공개키 파일만 읽으며 개인키 파일이나 인증값은 포함하지 않는다.

~~~hcl
resource "aws_key_pair" "test1" {
  key_name   = "example-key"
  public_key = file("example-key.pub")
}
~~~

EC2 Resource 내부에서 `key_name = aws_key_pair.test1.key_name`, `vpc_security_group_ids = [aws_security_group.test1.id]`로 연결하면 자원 간 의존 관계도 Terraform이 파악한다.

## 3. EC2와 State 확인

Default VPC에서 EC2를 생성하고 State와 Output을 확인했다. 실제로 생성한 Resource를 식별하는 명령의 예는 다음과 같다.

~~~bash
terraform state list
terraform state show aws_instance.test1
terraform output
~~~

State에는 민감값이 포함될 수 있으므로 출력 공유에도 주의해야 한다. Public IP를 대상으로 SSH Host Key 확인과 known_hosts 등록까지 진행했으나 원격 Shell Prompt가 열린 결과는 확인되지 않았다.

## 4. User Data와 Web Port 변수

Web Port 8888을 변수로 정의해 Security Group과 Apache Listen 설정에 같은 값을 사용했다. User Data로 httpd 설치와 포트 변경 및 서비스 시작을 자동화하는 방식이다.

![같은 Web Port 변수로 Security Group과 Apache 설정을 맞추는 흐름](../../images/kt-cloud-bootcamp-20260813/web-port-variable.svg)

수업 화면에서 Public IP의 8888 포트로 It works! 응답을 확인했다. Security Group만 열거나 앱 포트만 변경하면 두 설정이 불일치할 수 있다.

같은 값이 보안 정책과 앱 설정에 쓰이도록 선언한 변수다.

~~~hcl
variable "web_port" {
  type    = number
  default = 8888
}
~~~

Security Group의 Ingress 포트와 User Data에서 수정하는 Apache Listen을 모두 `var.web_port`로 참조한다. 연결 실패 시 설정값뿐 아니라 서버의 실제 Listen 상태, 부팅 초기화 로그, 클라우드 보안 규칙을 함께 확인한다.

## 5. 교체 조건과 순서

| 설정 | 역할 |
| --- | --- |
| user_data_replace_on_change | User Data 변경 시 인스턴스 교체를 요청 |
| create_before_destroy | 교체 시 새 리소스를 먼저 준비 |

User Data 자체는 일반적으로 부팅 초기화에 사용된다. 기존 서버 설정이 매번 자동으로 다시 실행된다고 가정해서는 안 된다.

새 서버부터 생성하더라도 트래픽을 자동으로 넘겨주는 것은 아니다. Load Balancer 연결, Target Health 확인, 데이터 및 세션 상태, DNS 변경 여부 등을 검토해야 한다.

## 6. Default VPC와 Subnet 조회

개별 인스턴스 실습 이후 lab6aws에서 기존 Default VPC와 해당 Subnet을 Data Source로 조회했다. ASG에서 어느 Subnet에 인스턴스를 배치할지 지정하기 위한 기반이다.

실제 수업에서 작성한 Data Source 관계는 다음과 같다.

~~~hcl
data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "default" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }
}
~~~

이 설정은 VPC나 Subnet을 만드는 것이 아니다. 조회한 ID 목록은 다음 실습에서 ASG의 배치 입력으로 사용했다.

이날은 Launch Template과 ASG Resource 작성 전까지 진행됐다. 실제 Terraform ASG 구축은 다음 수업의 범위다.

## 참고자료

- [Terraform lifecycle](https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle)
- [Terraform S3 backend](https://developer.hashicorp.com/terraform/language/backend/s3)
