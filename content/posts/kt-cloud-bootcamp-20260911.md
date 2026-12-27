---
title: "09.11 - Lambda·CodePipeline·CodeDeploy"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.11"
description: "Lambda 호출 권한과 리전 오류, EC2 자동 배포 및 Agent 점검을 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 16주차"]
record_type: "daily"
study_date: "2026-09-11"
slug: "kt-cloud-bootcamp-20260911"
tags: ["AWS", "Lambda", "IAM", "Boto3", "CodePipeline", "CodeDeploy", "CI/CD"]
---

이벤트에 따라 실행되는 Lambda Function과 AWS API 호출 권한을 학습한 뒤, GitHub 변경을 EC2 웹서버에 배포하는 파이프라인을 구성했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Lambda 실행 환경

Serverless는 서버가 없다는 의미가 아니라 실행 인프라 운영을 서비스 제공자에게 맡기는 방식이다. Lambda Function은 Event를 받아 런타임에서 Handler 코드를 실행한다.

수업에서는 Python 3.14 Runtime으로 함수를 생성하고 Environment Variable을 읽어 Hello, AWS를 세 번 출력했다. Test 성공 및 실행 시간, Init Duration을 확인했다. 초기 실행 환경 준비 시간이 발생할 수 있으며 환경 재사용 여부는 요청마다 보장되지 않는다.

환경 변수에는 설정값을 코드와 분리해 관리할 수 있다. 비밀정보는 접근 권한과 암호화, 별도 비밀 저장소를 고려한다. Version과 Alias를 이용하면 변경된 코드의 배포 대상을 관리할 수 있다.

## 2. Lambda 간 호출

Python AWS SDK인 boto3로 Lambda B에서 Lambda A를 호출했다. 호출 유형에 따라 응답을 기다리는 방식이 달라진다.

| InvocationType | 동작 |
| --- | --- |
| RequestResponse | 동기 호출, 함수 응답 확인 |
| Event | 비동기 호출, 이벤트 접수 후 함수 실행 |

비동기 호출이 접수되었다고 대상 함수가 비즈니스 로직까지 성공한 것은 아니다. 대상 함수 로그와 오류 처리·재시도 구성을 확인해야 한다.

수업에서 사용한 비동기 호출 코드의 핵심 구조다. 대상 리전은 실제 함수와 맞춰야 하며 실행 Role에 호출 권한이 필요하다. 아래 코드는 복습용으로 리전을 매개변수 대신 예시 값으로 표시했다.

~~~python
import json
import boto3

def lambda_handler(event, context):
    payload = {"hello": "aws"}
    client = boto3.client("lambda", region_name="ap-northeast-1")
    client.invoke(
        FunctionName="lambda_a",
        InvocationType="Event",
        Payload=json.dumps(payload).encode("utf-8"),
    )
    return payload
~~~

반환값은 lambda_b가 자체적으로 반환한 payload다. lambda_a의 실제 반환값을 받은 것이 아니다. 대상 함수의 CloudWatch Logs에서 별도로 실행을 확인한다.

![Lambda B의 비동기 호출과 대상 함수 실행 확인](../../images/kt-cloud-bootcamp-20260911/lambda-async-invoke.svg)

## 3. Region 오류와 IAM

개인 실습에서 ResourceNotFoundException이 발생했다. 호출하는 boto3 Client의 Region과 대상 Lambda Region이 달랐으며, Region을 맞춘 후 Invocation이 정상 처리되는 흐름을 확인했다. 대상 함수의 실제 로직 완료 여부는 대상 로그와 별도로 구분한다.

반면 AccessDeniedException이 발생하면 실행 주체의 권한을 살펴봐야 한다. Lambda B의 Execution Role에 대상 함수의 lambda:InvokeFunction 권한이 필요한지 확인한다.

강의에서는 S3 Bucket 목록 조회와 Object Body 읽기도 학습했다. 실행 Role의 S3 권한은 필요한 API와 Resource로 한정해야 한다. 코드가 작성되었다고 권한이 부여되는 것은 아니다.

## 4. CodePipeline과 CodeDeploy

![GitHub 변경에서 EC2 배포 및 브라우저 확인까지의 흐름](../../images/kt-cloud-bootcamp-20260911/codedeploy-pipeline.svg)

CI/CD(Continuous Integration / Continuous Delivery 또는 Deployment)는 코드 통합과 전달·배포를 자동화하는 방식이다. CodePipeline은 단계와 Artifact 흐름을 관리하고, CodeDeploy는 지정된 대상에 Application Revision을 설치한다. 이번 실습은 Build와 Test 없이 Source에서 Deploy로 연결했다.

## 5. OS 불일치 해결

처음 생성한 EC2는 Ubuntu 24.04였으나 수업의 명령은 Amazon Linux에 맞춰져 있어 yum과 httpd 관련 실행이 실패했다. 따라서 Amazon Linux 2023으로 다시 구성했고 httpd, Ruby 및 CodeDeploy Agent를 설치했다. Agent 1.8.1-26이 running인 로그를 확인했다.

다시 실습한다면 배포 OS, 리전 및 지원 Agent 버전을 확인해 공식 설치 절차를 선택해야 한다. 점검은 대상 EC2에서 다음과 같이 수행할 수 있다.

~~~bash
cat /etc/os-release
systemctl status codedeploy-agent
~~~

명령 결과에서 배포 대상 OS와 Agent 상태를 확인한다. Agent가 기동했는지와 Application 배포가 성공했는지는 별도 검증 대상이다.

## 6. AppSpec과 배포 권한

EC2용 AppSpec(appspec.yml)은 Revision의 루트에 두며 파일 설치 경로와 Lifecycle Hook을 설정한다. Source Package에는 index.html과 설치·시작·정지 스크립트가 들어 있었고 웹문서는 /var/www/html/에 배치된다.

| IAM 역할 | 목적 |
| --- | --- |
| CodePipeline Service Role | 다음 단계 및 배포 API 호출 |
| CodeDeploy Service Role | Deployment 대상 관리 |
| EC2 Instance Role | Agent의 Artifact 등 필요한 자원 접근 |

Pipeline 최초 실행에서 Deploy Stage가 실패해 CodeDeploy 관련 권한을 보완하는 과정과 Agent 확인을 학습했다. Stage 오류의 실제 서비스 및 Principal을 구분하고 필요한 권한만 추가한다.

수업 소스의 파일 경로와 Hook을 정리한 AppSpec 복습 예제다. 실제 스크립트 실행은 해당 OS와 서비스 설정을 전제한다.

~~~yaml
version: 0.0
os: linux
files:
  - source: index.html
    destination: /var/www/html/
hooks:
  ApplicationStop:
    - location: scripts/stop_server.sh
  BeforeInstall:
    - location: scripts/install_dependencies.sh
  ApplicationStart:
    - location: scripts/start_server.sh
~~~

실제 소스는 apache 사용자와 그룹의 권한을 전제했다. 첫 배포에서 ApplicationStop은 이전에 성공한 Revision이 없으면 실행되지 않을 수 있다. 수업의 install_dependencies.sh는 httpd 설치 명령이 주석 상태였으므로 대상 EC2에서 설치를 먼저 진행했다.

## 7. End-to-End 배포 확인

강사 화면에서는 Agent 점검과 재시도 이후 v1 웹페이지가 배포되었다. GitHub의 index.html을 v2로 수정하자 자동 재배포되어 브라우저의 변경 화면을 확인했다.

개인 환경에서는 Agent 실행 및 Pipeline 구성까지 확인했으며 동일한 v2 최종 브라우저 응답은 강의 시연 결과다. 수업 종료 후 당일 생성한 실습 자원을 모두 삭제했다고 기록했다.

## 참고자료

- [AWS Lambda Invoke API](https://docs.aws.amazon.com/en_en/lambda/latest/api/API_Invoke.html)
- [CodeDeploy AppSpec 파일](https://docs.aws.amazon.com/codedeploy/latest/userguide/reference-appspec-file.html)
