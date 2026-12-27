---
title: "09.15 - Cognito 인증과 ALB·Lambda·S3 연동"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.15"
description: "Cognito User Pool로 ALB 사용자 인증을 구성하고 EC2와 Lambda 백엔드를 비교했다. Lambda의 S3 접근 거부를 IAM 권한으로 분리해 확인했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 17주차"]
record_type: "daily"
study_date: "2026-09-15"
slug: "kt-cloud-bootcamp-20260915"
tags: ["AWS", "Cognito", "ALB", "Lambda", "S3", "IAM", "HTTPS"]
---

전날에는 외부 사용자가 클라우드 사설망에 접속하는 경로를 구성했다. 이날은 웹 서비스에 접속한 사용자를 인증하고, 애플리케이션이 다른 AWS 리소스를 사용할 때 필요한 권한을 구분했다. ALB와 EC2로 기본 웹 서비스를 구성한 뒤 Cognito 인증을 연동하고, 백엔드를 Lambda로 바꿔 S3에 저장된 문자열을 반환했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 인증과 인가, Cognito의 두 가지 Pool

인증(Authentication)은 사용자가 누구인지를 확인하는 과정이고, 인가(Authorization)는 확인된 주체에게 어떤 행동을 허용할지를 결정하는 과정이다. 사용자 로그인이 성공했다고 서비스 내부의 AWS 리소스까지 마음대로 접근할 수 있는 것은 아니다.

| 구분 | 역할 | 수업 적용 |
| --- | --- | --- |
| Cognito User Pool | 사용자 관리·로그인 및 인증 토큰 발급 | ALB 사용자 인증 |
| Cognito Identity Pool | 인증된 신원 등을 IAM 역할에 연결해 임시 AWS 자격 증명 제공 | 개념 학습 |
| IAM Execution Role | 코드가 AWS 서비스 API를 호출할 때 사용할 권한 | Lambda의 S3 접근 |

User Pool에서 발급하는 ID Token과 Access Token은 JWT(JSON Web Token) 형식이며, 신원 정보와 API 접근에 사용하는 토큰의 목적은 서로 다르다. Refresh Token은 기존 세션에서 새 토큰을 얻는 데 사용한다.

Identity Pool은 사용자의 신원을 AWS STS(Security Token Service)의 임시 자격 증명과 연결할 수 있다. 오늘 구성에서는 웹 사용자가 S3에 직접 접근하는 것이 아니라 Lambda가 S3에 요청했으므로 Identity Pool은 필요하지 않았다.

## 2. EC2와 ALB, DNS·HTTPS 연결

Application Load Balancer(ALB)는 HTTP/HTTPS 요청을 받아 Listener 규칙에 맞는 Target Group으로 전달한다. 수업에서는 EC2 웹서버부터 ALB, DNS, HTTPS 순서로 연결했다.

| 구성 요소 | 역할 |
| --- | --- |
| EC2의 웹서버 | 실제 응답 제공 |
| Instance Target Group | ALB가 요청을 전달할 EC2 대상과 상태 확인 |
| ALB Listener | 요청 포트·규칙에 따른 처리 |
| Route 53 Alias | 도메인 이름을 ALB로 연결 |
| ACM (AWS Certificate Manager) | HTTPS 연결에 필요한 서버 인증서 관리 |

먼저 EC2의 웹서버에 접속해 `HELLO, AWS!` 응답을 확인하고, ALB의 Target Group을 연결했다. 이후 Route 53에서 Alias 레코드를 설정하고 ACM으로 인증서를 발급한 뒤 HTTPS 443 Listener에 연결했다. HTTP 80 요청은 HTTPS로 리다이렉트하도록 설정했다.

와일드카드 인증서의 적용 범위는 도메인 전체가 아니다. 예를 들어 `*.example.com`은 `www.example.com`에 사용할 수 있지만 최상위 `example.com`까지 보호하려면 인증서의 SAN(Subject Alternative Name, 대체 이름) 범위를 별도로 확인한다.

각 계층을 순서대로 확인하면 웹서버 자체의 문제인지, ALB 대상 상태인지, DNS나 TLS 설정의 문제인지 범위를 줄일 수 있다. 실습에서 EC2에 직접 접속한 것은 초기 웹서버 점검을 위한 단계였다.

## 3. Cognito 인증을 ALB에 연결

![Route 53·HTTPS ALB와 Cognito 인증, 두 가지 백엔드 및 S3 접근 관계](../../images/kt-cloud-bootcamp-20260915/cognito-alb-backends.svg)

HTTPS Listener에 `authenticate-cognito` 동작을 구성하고 인증 성공 후 백엔드로 Forward하도록 설정했다. 미인증 사용자에 대해서는 Cognito 로그인으로 이동하도록 구성하는 방식이다.

1. 사용자가 HTTPS 서비스 주소로 접속한다.
2. ALB가 기존 인증 세션을 확인한다.
3. 미인증이면 Cognito 로그인 화면으로 이동한다.
4. 인증 후 브라우저는 OAuth Authorization Code(인가 코드)를 가지고 ALB의 콜백 주소로 돌아온다.
5. ALB가 코드를 토큰으로 교환하고 인증 세션을 처리한다.
6. 인증된 요청을 설정된 Target Group으로 전달한다.

콜백 주소는 일반적인 애플리케이션 화면이 아니라 ALB의 인증 절차가 이어지는 경로다. 예를 들면 `https://www.example.com/oauth2/idpresponse` 형식으로 설정한다. 실제 운영 주소와 일치해야 한다.

수업에서는 관리자가 Cognito 사용자를 추가하고 초대, 임시 비밀번호 및 최초 변경 절차를 확인했다. 첫 번째 실습의 목표는 인증 성공 후 EC2 웹 페이지에 접근하는 것이다.

인증이 ALB에서 처리되더라도 백엔드가 외부에 직접 열려 있으면 보호 경로를 우회할 수 있다. EC2의 접근을 ALB의 Security Group에서 오는 필요한 트래픽으로 제한하는 등 우회 경로를 차단해야 한다. 애플리케이션에서 사용자 정보에 근거한 인가를 한다면 `x-amzn-oidc-data`의 서명과 예상 ALB의 `signer` 값을 검증한 뒤 Claim을 사용한다.

## 4. 백엔드를 Lambda와 S3로 전환

두 번째 실습에서는 인증 설정을 유지하면서 Forward 대상을 Instance Target Group에서 Lambda Target Group으로 바꿨다. 요청을 받은 Lambda가 AWS SDK인 boto3를 이용해 S3 Object를 읽고 브라우저에 문자열을 반환하는 구조다.

ALB는 Lambda를 호출할 권한이 있어야 하고, Lambda는 별도로 S3에 요청할 권한이 있어야 한다. 이 두 권한이 모두 Cognito 인증으로 해결되는 것은 아니다.

아래는 실습의 핵심 동작을 재현하기 위한 복습용 코드다. 환경 변수 `BUCKET_NAME`, 테스트용 텍스트 객체 `testkey.txt`, 필요한 실행 역할이 설정되어 있다는 전제다. 실제 강의 코드에 ALB 응답 형식의 `isBase64Encoded`를 명시해 보완했다.

```python
import os
import boto3

s3 = boto3.client("s3")

def lambda_handler(event, context):
    response = s3.get_object(
        Bucket=os.environ["BUCKET_NAME"],
        Key="testkey.txt",
    )
    body = response["Body"].read().decode("utf-8")
    return {
        "statusCode": 200,
        "isBase64Encoded": False,
        "headers": {"Content-Type": "text/plain; charset=utf-8"},
        "body": body,
    }
```

S3에서 돌려받은 객체 내용은 바이트 스트림이다. 텍스트 파일을 읽는 예에서는 UTF-8로 디코딩한 뒤 ALB가 변환할 수 있는 HTTP 응답 구조로 반환한다. 운영 환경이라면 파일 크기, 인코딩, 오류 응답, 사용자별 접근 제어까지 검토한다. 위 코드는 설명용이며 별도로 클라우드에서 재실행하지 않았다.

## 5. S3 AccessDenied 해결

Lambda를 직접 테스트했을 때 S3 조회에서 다음 핵심 오류가 발생했다.

```text
AccessDenied
is not authorized to perform: s3:GetObject
because no identity-based policy allows the s3:GetObject action
```

이 오류는 코드가 S3 호출 지점까지 실행되었지만 해당 요청을 수행할 권한이 없다는 의미였다. 자격 증명을 찾지 못한 `NoCredentialsError`와는 구분된다.

수업에서는 Lambda Execution Role에 `AmazonS3ReadOnlyAccess`를 연결하고 S3 Bucket Policy도 구성했다. 관리형 ReadOnly 정책은 빠르게 실습하기에는 편하지만 범위가 넓으므로 운영에서는 특정 버킷과 객체에 필요한 권한만 부여하는 방향이 적절하다.

다음은 설명용 버킷과 객체로 범위를 제한한 Identity-based Policy 예시다. Lambda의 실행 역할에 적용하는 정책으로, 실제 버킷 이름은 환경에 맞춰야 한다.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::example-learning-bucket/testkey.txt"
    }
  ]
}
```

Identity-based Policy는 역할 등 IAM 신원이 무엇을 할 수 있는지를 정하고, Resource-based Policy는 S3 버킷 같은 자원의 관점에서 어떤 주체의 동작을 허용할지 정한다. 동일 계정의 일반적인 권한 평가에서는 적용 가능한 Allow 하나로 성립할 수 있으므로 두 종류를 항상 동시에 설정해야 하는 것은 아니다. 명시적 Deny 및 조직·권한 경계 등의 제약은 별도로 평가해야 한다. 다른 계정의 자원에 접근한다면 양쪽 정책 조건도 확인한다.

특정 실행 역할에 대한 Bucket Policy와 불특정 대상에 대한 공개 접근은 다른 문제다. 테스트 때문에 S3 공개 접근을 켜거나 전체 버킷 권한을 부여하지 않는다.

| 확인할 질문 | 확인 위치 |
| --- | --- |
| 사용자가 로그인했는가 | Cognito User Pool |
| ALB가 함수를 호출할 수 있는가 | Lambda의 호출 권한 |
| 함수가 객체를 읽을 수 있는가 | Lambda Execution Role |
| 요청 주체가 자원에 허용되는가 | 관련 S3 Bucket Policy 및 권한 제약 |

## 6. 실제 결과와 장애 점검

Cognito 로그인 이후 최종 브라우저 화면에 S3 객체의 내용인 `Hello, Cognito`가 나타났다. 이는 DNS와 HTTPS, 인증, Lambda 호출 및 객체 읽기까지 연결된 결과다. 로그인 성공만 확인했다면 S3 권한 문제를 발견하지 못했을 것이다.

| 실패한 구간 | 우선 확인할 범위 |
| --- | --- |
| 도메인 접근 | Route 53 레코드, ALB 상태, 허용 포트 |
| HTTPS | ACM 인증서 발급 상태·도메인 범위·443 Listener |
| 로그인 또는 콜백 | User Pool, App Client, 등록된 콜백 URL, HTTPS 인증 규칙 |
| Target 호출 | Target Group 및 EC2 상태 또는 Lambda 호출 권한 |
| 객체 조회 | 함수 로그, 실행 역할, 액션·객체 ARN, 명시적 Deny |

수업 마지막에는 EC2 종료, S3 객체·버킷, Lambda, ALB·Target Group, ACM 및 Cognito User Pool의 삭제 작업 화면을 확인했다. 모든 리소스가 최종 삭제 상태가 되었는지까지는 확인되지 않았다. 비용이 발생할 수 있는 ALB와 EC2를 비롯해 Route 53 레코드, IAM 역할 및 Security Group 등 관련 구성의 잔존 여부를 확인하는 것이 필요하다.

## 참고자료

- [AWS Cognito 개요](https://docs.aws.amazon.com/cognito/latest/developerguide/)
- [AWS Cognito Identity Pool 자격 증명](https://docs.aws.amazon.com/cognito/latest/developerguide/getting-credentials.html)
- [ALB 사용자 인증](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/listener-authenticate-users.html)
- [ALB Lambda 대상 구성 및 응답 형식](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/lambda-functions.html)
- [IAM 동일 계정 권한 평가](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-basics.html)
