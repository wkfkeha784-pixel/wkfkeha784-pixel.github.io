---
title: 10.16 - MariaDB를 활용한 KVM VM 정보 자동 저장
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.16
description: SQL·권한·스키마·Bash 연동과 VM 생성 및 DB 저장을 구분해 확인한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 21주차
record_type: daily
study_date: '2026-10-16'
slug: kt-cloud-bootcamp-20261016
tags:
- Linux
- Bash
- MariaDB
- KVM
- SQL
---

앞선 Bash 특강에서는 입력을 검증하고 VM을 생성하는 방법을 학습했다. 마지막 날에는 MariaDB를 연결해 생성한 VM의 정보를 데이터베이스에 저장하고 조회하는 실습으로 발전시켰다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. SQL 기초와 계정 권한

SQL(Structured Query Language)은 관계형 데이터베이스의 구조와 데이터를 관리하기 위한 언어다. 수업에서는 MariaDB 10.5.29 환경에서 DB·테이블 생성, 데이터 추가 및 조회, 사용자 권한의 차이를 학습했다.

| 문장 | 역할 |
| --- | --- |
| CREATE | DB·테이블 등 객체 생성 |
| INSERT | 행 추가 |
| SELECT | 행 조회 |
| UPDATE | 기존 행 수정 |
| DELETE | 행 제거 |

초기 로그인에서 ERROR 1045가 나타난 뒤 인증을 완료했다. 강의자료에서는 CREATE 권한이 없는 계정의 ERROR 1142도 확인했다. 데이터베이스 접속에 성공하는 것과 모든 SQL 작업에 권한을 가지는 것은 별개다. 실습용 `mydb.users`에 두 행을 넣고 Bash 스크립트를 통해 조회하는 흐름도 확인했다.

## 2. VM 정보 스키마

![VM 메타데이터를 담는 instance 테이블의 역할](../../images/kt-cloud-bootcamp-20261016/instance-schema.svg)

생성한 `clouddb.instance` 테이블에는 VM 이름, OS, Flavor, vCPU, RAM, IP 및 기록 시간을 담았다.

| 컬럼 | 의미 및 제약 |
| --- | --- |
| id | 자동 증가하는 PK(Primary Key) |
| vmname | VM 이름, UNIQUE 및 NOT NULL |
| os / flavor | OS 및 사양 선택 이름 |
| vcpus / ram | 숫자로 기록한 요청 사양 |
| ipaddr | IP 주소, 실습의 IPv4 범위 |
| created_at | DB에 기록한 시각 |

PK는 행을 식별하고 UNIQUE는 VM 이름 중복을 제한한다. `created_at`의 기본값은 데이터베이스에 행을 넣은 시점으로, 게스트 부팅 완료 시각과 같은 의미는 아니다.

Flavor와 구체적인 사양을 함께 저장하면 생성 당시 선택값을 조회하기 쉽지만 값 사이의 불일치 위험이 생긴다. 실무에서는 요청 사양과 실제 조회한 사양을 구분하는 것도 고려할 수 있다.

## 3. 자동화 전용 계정

관리자가 데이터베이스와 테이블을 생성한 뒤 자동화용 계정에 해당 테이블의 INSERT와 SELECT 권한을 부여했다. VM 정보의 추가와 조회만 필요하므로 자동화 스크립트에 데이터베이스 관리자 권한을 줄 필요가 없다.

인증정보는 스크립트와 분리한 MariaDB 옵션 파일을 사용했다. 파일 권한 600은 소유자에게만 읽기·쓰기 권한을 주지만 파일 자체를 암호화하지 않는다. 저장소 업로드나 로그 출력에서 제외하고 소유권 및 권한을 확인해야 한다.

## 4. Bash에서 SQL 실행하기

MariaDB 클라이언트는 `-e` 옵션으로 SQL을 전달받거나 표준 입력을 통해 여러 문장을 처리할 수 있다. Here Document는 셸에서 여러 줄의 내용을 명령의 표준 입력으로 전달하는 문법이다.

다음은 기존 옵션 파일과 테이블이 준비된 테스트 DB에서 조회하는 예시다. 새 리소스를 만들거나 데이터를 변경하지 않는다.

```bash
mysql --defaults-extra-file="$HOME/.clouddb.cnf" -t <<'SQL'
SELECT vmname, os, flavor, vcpus, ram, ipaddr
FROM clouddb.instance;
SQL
```

종결자 `SQL`을 단독 줄에 작성한다. 위처럼 시작 구분자를 인용하면 Bash 변수 확장이 일어나지 않는다. 강의의 INSERT 예제는 사용자 입력을 문자열로 직접 조합했는데, 이는 따옴표 오류나 SQL Injection 위험이 있다. 운영 코드라면 입력 형식 검사와 DB 드라이버의 매개변수 바인딩을 통해 값과 SQL 구문을 분리하는 편이 안전하다.

## 5. 실제 생성 및 저장 결과

![VM 생성과 DB INSERT의 성공·실패를 별도로 관리하는 흐름](../../images/kt-cloud-bootcamp-20261016/provision-db-flow.svg)

수업 최종 화면에서는 virt-install의 `Domain creation completed.` 출력 뒤 DB 저장 성공 메시지가 나타났으며, MariaDB SELECT 결과에서 다음 한 행을 확인했다.

| 항목 | 관측값 |
| --- | --- |
| id | 1 |
| VM 이름 | btlinux1 |
| OS | Rocky8 |
| Flavor | m1.medium |
| vCPU | 1 |
| RAM | 1024(수업 표기 MB) |
| IP | 사설 IPv4 |
| created_at | 2026-10-16 11:48:52 |

OS variant 감지 관련 경고도 표시됐지만 Domain 생성 완료 메시지와는 구분했다. DB에 기록한 값이 실제 할당 사양과 계속 일치하는지는 별도 조회가 필요하다. 이 실행의 게스트 SSH 및 최종 리소스 정리 결과는 확인하지 않았다.

## 6. VM과 DB의 불일치 대응

VM 생성과 DB INSERT는 서로 다른 시스템에서 실행된다. VM이 생성된 뒤 DB 연결이 실패할 수 있고, 반대로 오래된 DB 기록만 남을 수도 있다. DB 트랜잭션만으로 외부 VM 생성까지 원자적으로 되돌릴 수는 없다.

실패 시에는 새 VM을 무조건 다시 생성하기보다 libvirt의 실제 상태와 DB 기록을 조회해 보정하거나 정리해야 한다. 이름 중복, DB 연결 실패, 재시도 시 기존 리소스를 보호하는 조건을 테스트하면 자동화 코드의 재실행 안정성을 높일 수 있다.

## 참고자료

- [MariaDB — GRANT](https://mariadb.com/docs/server/reference/sql-statements/account-management-sql-statements/grant)
- [GNU Bash Reference Manual](https://www.gnu.org/software/bash/manual/bash.pdf)
- [libvirt — virsh](https://libvirt.org/manpages/virsh.html)
