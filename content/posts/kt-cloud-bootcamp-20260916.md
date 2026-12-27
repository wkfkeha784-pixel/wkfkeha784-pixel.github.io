---
title: "09.16 - AWS 종합 실습: ALB·FastAPI·RDS·S3"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.16"
description: "Public·Private 서브넷과 보안 그룹을 설계하고 FastAPI의 회원가입·로그인·파일 업로드를 ALB, RDS, S3까지 검증한 종합 실습이다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 17주차"]
record_type: "daily"
study_date: "2026-09-16"
slug: "kt-cloud-bootcamp-20260916"
tags: ["AWS", "VPC", "ALB", "RDS", "S3", "FastAPI", "IAM", "Troubleshooting"]
---

그동안 배운 AWS 네트워크, 컴퓨팅, 데이터베이스와 권한 관리를 하나의 웹 서비스로 연결했다. 회원가입 정보는 MariaDB에 저장하고 로그인한 사용자만 파일을 S3에 업로드하도록 구성했다. 애플리케이션이 정상 응답하는지뿐 아니라 실제 데이터 저장과 실습 리소스 정리까지 확인했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 데이터베이스와 RDS 구성 요소

관계형 데이터베이스는 테이블과 관계를 통해 데이터를 관리하고 SQL로 조회·수정한다. 회원 정보처럼 정형화된 데이터와 제약 조건이 중요한 경우에 적합하다. NoSQL은 데이터 모델과 접근 패턴에 따라 키-값, 문서형 등으로 나뉘며, 인메모리 저장소는 빠른 데이터 접근에 활용된다.

Amazon RDS(Relational Database Service)는 관계형 DB의 설치, 백업, 패치 등 운영 작업을 관리하는 서비스다. 네트워크 접근, 데이터 모델, 쿼리 성능, 복구 정책까지 자동으로 해결하는 것은 아니다.

| 구성 | 역할 |
| --- | --- |
| Engine | MariaDB, PostgreSQL 등 DB 종류와 버전 |
| Parameter Group | DB 엔진 설정값 관리 |
| Option Group | 지원 엔진의 추가 기능 선택 |
| DB Subnet Group | DB가 배치될 수 있는 서브넷 지정 |
| Security Group | DB 연결을 허용할 출발지·포트 제한 |

MariaDB 설정을 학습할 때 문자 인코딩인 `utf8mb4`, 문자열 비교·정렬 규칙인 `utf8mb4_unicode_ci`, 시간대 및 Slow Query Log를 구분했다. 파라미터마다 변경 적용 방식이 다르므로 즉시 반영 여부나 재시작 필요성을 확인해야 한다.

두 가용 영역(AZ, Availability Zone)의 서브넷을 DB Subnet Group에 넣는 것과 Multi-AZ 배포는 별개다. 전자는 배치 후보를 지정하고, 후자는 장애에 대비한 DB 배포 방식을 설정한다. 백업·스냅샷은 과거 데이터 복구, 스토리지 자동 확장은 용량 관리라는 별도의 목적을 갖는다.

## 2. 사용자·관리자·데이터 경로를 분리한 VPC

Tokyo 리전에서 VPC(Virtual Private Cloud) 하나를 구성하고 서로 다른 두 AZ에 Public, Private Web, Private DB 서브넷을 각각 배치했다.

![ALB 사용자 경로와 Bastion 관리 경로, NAT 아웃바운드, RDS·S3 데이터 경로](../../images/kt-cloud-bootcamp-20260916/aws-toyproject-paths.svg)

| 서브넷 | 배치 대상 | 기본 경로 |
| --- | --- | --- |
| Public 2개 | ALB, Bastion, NAT Gateway | Internet Gateway |
| Private Web 2개 | 애플리케이션 EC2 | NAT Gateway |
| Private DB 2개 | RDS 배치 후보 | 인터넷 기본 경로 없음 |

Public 서브넷은 이름이 아니라 인터넷 게이트웨이(IGW)로 향하는 라우팅으로 구분한다. EC2가 IPv4 인터넷과 직접 통신하려면 공인 주소도 필요하다. Private Web EC2에는 공인 IP를 부여하지 않았고, 패키지 다운로드 등 외부로 시작하는 연결은 NAT Gateway를 거쳤다.

실습은 두 AZ에 서브넷을 만들었지만 Web EC2, NAT Gateway와 RDS는 각각 단일 구성으로 운영했다. 따라서 이 구조 자체를 다중 AZ 서비스의 장애 대응까지 검증한 결과로 보지는 않는다.

## 3. 보안 그룹과 IAM을 목적별로 제한

Security Group(SG)은 리소스 네트워크 인터페이스의 연결을 제어하는 상태 저장 방화벽이다. 전체 VPC 대역을 허용하기보다 실제 연결 주체가 속한 SG를 참조했다.

| 대상 | 실제 필요한 인바운드 | 출발지 |
| --- | --- | --- |
| ALB | TCP 80 | 인터넷 사용자 |
| Web EC2 | TCP 8000 | ALB SG |
| Web EC2 | TCP 22 | Bastion SG |
| Bastion | TCP 22 | 관리자 공인 IPv4 한 개(/32) |
| RDS | TCP 3306 | Web SG |

ALB에 443, Web에 80도 허용했지만 실제 최종 요청은 HTTP 80 → 8000이었다. 운영에서는 실제 Listener와 Target Port에 맞지 않는 규칙을 제거하는 편이 낫다.

RDS는 Public Access를 비활성화하고 MariaDB 10.5.29, 20 GiB gp3, 암호화, 백업 보존 1일, Single-AZ 설정을 사용했다. 앞에서 학습한 사용자 정의 Parameter Group과 달리 실제 인스턴스에는 `default.mariadb10.5`가 연결됐다. 이 버전과 설정은 당시 실습값이며 신규 운영 권장 버전은 별도로 확인해야 한다.

S3 버킷은 공개 접근을 차단하고 ACL을 비활성화하는 구성을 택했다. Web EC2에는 IAM(Identity and Access Management) Role을 Instance Profile로 연결했다. SDK는 이 역할의 임시 자격 증명을 사용하므로 장기 Access Key를 서버에 저장할 필요가 없다. 교육용으로 사용한 `AmazonS3FullAccess`는 운영에서는 특정 버킷과 접두사에 필요한 권한으로 줄여야 한다.

## 4. 애플리케이션 전에 하위 계층부터 검증

처음 Public NAT Gateway 생성은 `Gateway.NotAttached` 오류로 실패했다. VPC에 IGW가 아직 연결되지 않은 상태였다. IGW 연결 후 EIP(Elastic IP)를 준비하고 NAT Gateway를 다시 생성해 `available` 상태를 확인했다.

Bastion은 외부에서 Private EC2로 접근하는 관리용 중계 서버다. 직접 SSH는 성공했지만 ProxyJump 접속에서 공개 키 인증 오류가 발생했다. 로컬 SSH Config에 Jump Host와 Web 서버의 IdentityFile을 각각 명시한 뒤 접속에 성공했다. 초기 실패의 내부 원인까지 디버그 로그로 확정한 것은 아니다.

Private Web EC2 접속 후 실행한 대표 확인은 다음과 같다. DB_HOST에는 실제 실습 환경의 DB 엔드포인트가 설정돼 있어야 한다.

```bash
hostname -I
curl -I https://aws.amazon.com
getent hosts "$DB_HOST"
timeout 5 bash -c 'cat < /dev/null > /dev/tcp/$1/3306' _ "$DB_HOST"
```

마지막 명령은 Bash의 TCP 연결 확인 예제이며 SQL 로그인 성공을 의미하지 않는다.

| 검증 대상 | 실제 확인한 결과 |
| --- | --- |
| Private EC2 | 사설 IP, Bastion 경유 SSH 성공 |
| NAT 경로 | 외부 HTTPS 응답 200 |
| RDS | 내부 DNS 해석, TCP 3306 연결 성공 |
| IAM·S3 | STS에서 AssumeRole 신원 확인, 버킷 조회 성공 |

이 실습에서는 S3 Gateway Endpoint를 만들지 않아 Web EC2가 S3 서비스 엔드포인트로 접근할 때 NAT 경로를 사용했다. Gateway Endpoint를 구성하는 대안은 S3 통신의 NAT 의존성을 줄일 수 있다.

## 5. FastAPI의 역할과 데이터 흐름

FastAPI는 Python으로 HTTP API를 구현하는 프레임워크이고, Uvicorn은 애플리케이션을 실행하는 ASGI(Asynchronous Server Gateway Interface) 서버다. Web EC2에서 Python 3.11 가상환경을 만들고 FastAPI, Uvicorn, PyMySQL, boto3 등을 설치했다.

![회원가입, 로그인, 업로드의 요청과 실제 RDS 및 S3 저장 검증](../../images/kt-cloud-bootcamp-20260916/fastapi-data-validation.svg)

| 기능 | 처리 방식 | 저장 결과 |
| --- | --- | --- |
| 회원가입 | 비밀번호 해시 생성 후 PyMySQL로 INSERT | RDS 사용자 행 |
| 로그인 | DB에서 사용자 조회 및 해시 검증 | 메모리 세션과 쿠키 |
| 파일 업로드 | 세션 확인 후 boto3로 PUT | S3 객체 |

DB 비밀번호는 셸에서 숨김 입력으로 받아 환경변수에 전달했다. 이는 명령 이력 노출을 줄이지만 프로세스 환경에 존재하므로 장기 운영의 비밀 관리 방식으로 충분하지 않다.

먼저 Web EC2에서 Uvicorn을 포그라운드로 실행했다. 로컬에서 `/health`가 정상 응답하고 기본 페이지가 GET 요청에 200을 반환하는 것을 확인했다.

```bash
curl http://127.0.0.1:8000/health
curl -s -o /dev/null -w 'GET / -> HTTP %{http_code}\n' http://127.0.0.1:8000/
```

`curl -I /`는 HEAD 요청이다. 실습 앱의 기본 경로가 GET만 처리해 HTTP 405(Method Not Allowed)가 나왔다. 서버가 정지한 것이 아니라 요청 방식이 지원되지 않는 경우였다.

## 6. ALB 연결과 End-to-End 검증

Application Load Balancer(ALB)는 HTTP 요청을 Listener에서 받아 Target Group에 등록된 백엔드로 전달한다. HTTP 80 Listener와 HTTP 8000 Target Group을 구성하고 헬스체크 경로로 `/health`를 사용했다.

처음 Target 상태는 `unused / Target.NotInUse`였다. Target Group을 ALB Listener에 연결하자 헬스체크가 진행돼 `healthy`로 바뀌었다. 이 코드가 다른 상황에서는 AZ 미활성화 등을 나타낼 수도 있으므로 상태의 상세 이유를 같이 확인해야 한다.

브라우저에서 회원가입, 로그인, 파일 업로드를 순서대로 실행했다. API 응답뿐 아니라 다음 저장 결과를 별도로 확인했다.

| 단계 | 관찰 결과 |
| --- | --- |
| ALB | Target healthy, ALB의 /health 정상 |
| 회원가입 | HTTP 200, RDS users 테이블 행 조회 |
| 로그인 | HTTP 200 |
| 업로드 | HTTP 200, S3 uploads/ 아래 객체 조회 |

S3 객체는 CLI에서 `aws s3 ls "s3://$S3_BUCKET/uploads/" --recursive`로 확인했다. 비공개 버킷에서는 객체 URL을 브라우저에서 직접 열 때 읽기 권한이 없어도 업로드 자체는 성공했을 수 있다.

Uvicorn을 nohup 백그라운드 실행으로 전환한 후에도 로컬과 ALB 헬스체크를 다시 확인했다. 이는 프로세스가 백그라운드에서도 동작한다는 확인이며 자동 재시작이나 재부팅 복구까지 검증한 것은 아니다.

## 7. 실습 구조와 운영 환경의 차이

| 실습에서 사용한 방식 | 운영 시 고려할 개선 |
| --- | --- |
| HTTP, 메모리 세션 | HTTPS, Secure 쿠키와 외부 세션 저장소·만료 |
| S3 전체 접근 역할 | 버킷·접두사·필요 API 한정 |
| 환경변수 DB 비밀번호 | Secrets Manager 등 비밀 주입·회전 |
| 단일 Web·NAT·DB | 가용 영역 장애 및 비용을 고려한 분산 |
| nohup 프로세스 | systemd 또는 적합한 서비스 실행·재시작 정책 |
| 단순 파일 업로드 | 크기·형식·키 이름 검증 및 오류 응답 분리 |

특히 bcrypt의 비밀번호 입력 길이 한계는 바이트 단위로 다뤄야 한다. 문자열을 72자로 자르는 것은 UTF-8에서 정확한 72바이트 검증이 아니며, 운영에서는 조용히 잘라 쓰기보다 라이브러리 제약에 맞는 검증과 해시 정책을 선택해야 한다.

실습 초기에 Root 신원으로 CLI를 실행한 것도 개선 대상이다. 일상적인 관리는 적절히 제한된 역할이나 연합 인증을 사용한다.

## 8. 리소스 의존성을 고려한 정리

실습 후 ALB, Target Group, EC2, RDS, S3 등 생성한 리소스를 의존성에 따라 정리했다. NAT 삭제 완료를 기다린 후 EIP와 네트워크 관련 리소스를 제거하고 마지막에 IGW와 VPC를 정리했다. 실제로 VPC NotFound, NAT deleted, RDS·ALB·EIP 없음 등을 확인했다.

이미 제거한 Subnet을 다시 삭제할 때는 `InvalidSubnetID.NotFound`가 발생했다. 이름이나 리전이 틀려도 비슷한 결과가 날 수 있으므로 예상한 리소스가 실제로 없어졌는지 조회 결과와 함께 판단해야 한다.

정리 범위는 이번 종합 실습에서 생성한 주요 리소스였다. 별도의 파라미터 그룹 실습이나 로컬 SSH 키·환경설정 파일은 별도로 확인해야 한다. 실제 운영에서는 필요한 데이터 백업과 삭제 영향에 대한 검토도 선행한다.

이번 실습에서 중요한 것은 네트워크 경로, 권한, 서비스 상태, 실제 데이터 저장을 각각 점검한 것이다. Target이 healthy이거나 API가 200을 반환하는 것만으로 전체 기능이 성공했다고 판단하지 않는 기준을 세울 수 있었다.

## 참고자료

- [AWS — NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html)
- [AWS — Working with a DB instance in a VPC](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html)
- [AWS — Security group rules](https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html)
- [AWS — IAM roles for EC2](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_switch-role-ec2.html)
- [AWS — ALB target group health checks](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html)
