---
title: "08.14 - Terraform AWS ASG·CLB와 S3 Remote State"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.14"
description: "Terraform으로 Launch Template과 ASG, Classic Load Balancer를 구성하고 S3 Backend와 State Locking을 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 14주차"]
record_type: "daily"
study_date: "2026-08-14"
slug: "kt-cloud-bootcamp-20260814"
tags: ["Terraform", "AWS", "Auto Scaling", "Classic Load Balancer", "S3", "State"]
---

전날 조회한 AWS VPC·Subnet을 이용해 Launch Template과 ASG, Load Balancer를 Terraform으로 구성했다. 이후 여러 사람이 같은 인프라를 변경할 때 필요한 공용 State와 잠금 구조를 배웠다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Launch Template과 ASG 리소스

Launch Template에는 AMI, Instance Type, Key Pair, Security Group, User Data를 지정했다. User Data는 Template에서 Base64 인코딩해 전달했다. Base64는 암호화가 아니다.

ASG는 Min 2, Desired 2, Max 4로 구성하고 전날 조회한 Subnet 목록을 연결했다. 수업에서는 최신 Template 버전을 참조했지만 운영에서는 검증된 정확한 버전과 변경 배포 방식을 고정하는 편이 예측하기 쉽다.

Launch Template은 생성 규격, ASG(Auto Scaling Group)는 인스턴스 수량과 수명주기를 관리한다. 수업 HCL에서 두 리소스를 연결한 핵심 부분은 다음과 같다. 기존 AMI·보안 그룹 등은 별도 정의가 전제된다.

~~~hcl
resource "aws_autoscaling_group" "test1" {
  min_size         = 2
  desired_capacity = 2
  max_size         = 4
  vpc_zone_identifier = data.aws_subnets.default.ids

  launch_template {
    id      = aws_launch_template.test1.id
    version = "$Latest"
  }

  tag {
    key                 = "Name"
    value               = "terraform-asg-test1"
    propagate_at_launch = true
  }
}
~~~

User Data에서 httpd 설치, 웹 포트 변경, TEST PAGE 생성까지 자동화한 이유는 새 인스턴스가 수동 SSH 설정 없이 같은 서비스를 제공해야 하기 때문이다. Template 변경 자체와 기존 EC2가 새 설정으로 교체되는 것은 별개다.

## 2. ASG 인스턴스 조회

ASG가 생성한 인스턴스에 Name Tag를 전파하도록 설정하고 aws_instances Data Source로 다시 조회했다. Tag만으로 조회 범위를 정하면 다른 인스턴스가 섞일 수 있으므로 Project에 해당하는 실질적 식별 조건을 검토해야 한다.

Data Source 조회가 성공했다고 ASG의 신규 인스턴스 등록이 자동 보장되는 것은 아니다.

## 3. Classic Load Balancer 연결

12일의 콘솔 실습에서는 ALB와 Target Group을 구성했지만 이날 Terraform에서는 aws_elb를 이용한 Classic Load Balancer(CLB)를 사용했다.

| 구분 | 이날 CLB | 12일 ALB |
| --- | --- | --- |
| Backend | 등록한 EC2 인스턴스 | Target Group |
| 상태 확인 | LB Health Check | Target Group Health Check |
| 연결 | Listener와 등록 인스턴스 | Listener와 Rule·Target Group |

수업 실습 화면에서 두 EC2가 실행되고 LB Backend가 서비스 중인 것을 확인했다. LB DNS로 TEST PAGE 응답까지 확인했다. 이후 Scale Out할 때 새 Instance가 자동으로 LB에 등록되는지까지는 검증되지 않았다. 운영에서는 ASG와 LB를 직접 연동하여 새 Instance 등록과 해제를 관리하는 구성을 검토한다.

CLB에서 당시 사용한 주요 연결 설정의 발췌다.

~~~hcl
instances = data.aws_instances.asg_instance.ids

listener {
  instance_port     = var.web_port
  instance_protocol = "http"
  lb_port           = var.lb_port
  lb_protocol       = "http"
}

health_check {
  healthy_threshold   = 2
  unhealthy_threshold = 2
  timeout             = 3
  target              = "HTTP:${var.web_port}/index.html"
  interval            = 30
}
~~~

Health Check는 30초 간격으로 백엔드의 HTTP 응답을 점검한다. 외부 접근 포트와 EC2 웹 포트를 구분하고, EC2 보안 그룹에는 LB에서 필요한 포트로 들어오는 통신을 허용한다.

![Launch Template과 ASG의 생성 관계 및 CLB의 요청 분산 경로](../../images/kt-cloud-bootcamp-20260814/asg-clb-relations.svg)

초기 조회한 ID 목록을 CLB에 지정한 구성과 ASG 자체의 LB 연결은 다르다. 후자의 복습 예로 ASG의 `load_balancers = [aws_elb.test1.name]`을 사용할 수 있다. 같은 연결을 별도 Attachment와 함께 중복 관리하지 않으며, 기존 정적 인스턴스 등록과 관리 책임을 조정해야 한다.

## 4. Remote State와 협업

여러 사람이 각자 State를 갖고 변경하면 실제 자원과 Terraform 관리 정보가 일치하지 않을 수 있다. Git은 구성 코드, S3는 공유 State, Lock은 동일 State에 대한 동시 쓰기를 제한하는 역할이다.

![Terraform 협업에서 Git 코드와 Remote State, Locking의 역할](../../images/kt-cloud-bootcamp-20260814/remote-state-lock.svg)

## 5. S3 Backend와 Locking

강의에서는 S3 Bucket, Versioning, AES256 Server-Side Encryption과 DynamoDB LockID Table을 선언했다. Backend에서는 Bucket·Key·Region으로 State Object 위치를 식별한다.

현재 HashiCorp S3 Backend 문서는 DynamoDB 기반 Locking을 Deprecated로 안내하며 S3 자체 Lock File 방식(use_lockfile)을 지원한다. 실제 적용 환경의 Terraform CLI 버전과 IAM 권한을 확인해 적합한 방식으로 전환해야 한다. Provider 버전과 Backend 기능을 제어하는 Terraform Core 버전은 별개다.

S3 Versioning은 잘못된 State 변경의 복구에 도움이 되지만 동시 접근을 통제하지 않는다. State와 Lock Object의 접근 권한, 암호화 및 감사도 필요하다.

당시 Backend 설정에서 버킷 이름만 예시로 바꾼 발췌다. DynamoDB 방식은 수업 당시 구성으로, 신규 설정에 그대로 권장하는 것은 아니다.

~~~hcl
terraform {
  backend "s3" {
    bucket         = "example-terraform-state"
    key            = "global/s3/terraform.tfstate"
    region         = "ap-northeast-1"
    dynamodb_table = "terraform-state-locks"
    encrypt        = true
  }
}
~~~

잠금 테이블의 파티션 키는 문자열 `LockID`였다. State에는 민감한 값이 담길 수 있으므로 Git에 올리지 않고, 버킷과 잠금 객체에 필요한 권한만 부여한다.

## 6. Bootstrap과 State Migration

Backend가 저장될 Bucket은 초기화 전에 존재해야 한다. 수업에서는 Local Backend로 저장소용 Resource를 먼저 만드는 Bootstrap 절차를 다뤘다.

Backend 변경 시 기존 State와 실제 자원 매핑을 백업하고 Migration을 수행해야 한다. 실습에서는 초기화 파일과 Local State를 정리하는 비교 절차가 제시됐으나 실제 운영 State를 임의 삭제해서는 안 된다.

강의에서는 RDS MariaDB를 원격 State 확인용 대상으로 추가하는 예시도 다뤘다. 최종 S3 State Object, 잠금의 실제 동작, RDS Apply 결과는 확인되지 않았다. 따라서 Remote Backend 전환 완료로 판단하지 않는다.

## 7. 운영 검증 기준

서비스 구성은 LB Health와 실제 HTTP 응답으로 기능을 확인한다. Remote Backend는 State Object와 버전, IAM 접근 제어, 잠금 획득·해제 및 동시 실행 차단을 별도로 확인한다. 실제 계정에 비용이 발생하는 리소스는 사용 후 정확한 관리 범위와 삭제 영향을 확인해 정리해야 한다.

복습할 핵심은 ASG의 초기 수량 유지와 LB 등록 자동화가 별개라는 점, 그리고 State 버전 관리와 잠금이 서로 다른 문제를 해결한다는 점이다.

## 참고자료

- [Terraform S3 backend](https://developer.hashicorp.com/terraform/language/backend/s3)
- [Terraform AWS Auto Scaling Group](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/autoscaling_group)
- [AWS Target Tracking Scaling Policy](https://docs.aws.amazon.com/autoscaling/ec2/userguide/policy_creating.html)
