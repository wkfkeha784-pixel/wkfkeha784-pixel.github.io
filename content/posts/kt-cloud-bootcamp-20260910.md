---
title: "09.10 - CloudWatch·DynamoDB·Serverless 비용"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.10"
description: "모니터링과 NoSQL 조회 모델, 실제 Query·Scan 비교 및 백엔드 비용 구조를 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 16주차"]
record_type: "daily"
study_date: "2026-09-10"
slug: "kt-cloud-bootcamp-20260910"
tags: ["AWS", "CloudWatch", "RDS", "DynamoDB", "Lambda", "API Gateway"]
---

AWS 애플리케이션 운영에 필요한 모니터링, 데이터베이스, 백엔드 실행 환경을 살펴봤다. DynamoDB에서는 데이터를 넣기 전에 조회 방법을 결정하는 것이 중요했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. CloudWatch와 상태 관측

CloudWatch는 메트릭, 로그, 대시보드와 알람 등을 제공하는 AWS 관측 서비스다. 메트릭은 일정 시간 동안 수집된 수치 데이터이며, Alarm은 설정한 평가 조건에 따라 상태를 변경하고 연결된 동작을 수행할 수 있다.

수업에서는 Ubuntu 24.04 EC2의 CPU 부하를 올리는 실습을 준비했다. 실제 Alarm Trigger 결과는 확인되지 않았다. 운영에서는 메트릭 수집 주기, 평가 기간, 누락 데이터 처리, 알림 대상과 실제 알림 수신을 점검한다.

## 2. RDS와 DynamoDB

RDS(Relational Database Service)는 관계형 데이터베이스 운영을 지원하며, DynamoDB는 Key-Value 및 Document 기반 데이터 모델을 지원하는 관리형 데이터베이스다.

관계와 다양한 조건의 조회가 중요할 때는 관계형 모델을 검토하고, 예측 가능한 키 기반 접근이 중요할 때는 DynamoDB를 고려한다. 데이터 구조가 유연해도 Primary Key와 조회 패턴 설계는 필요하다.

## 3. Partition Key와 Sort Key

Partition Key(PK)는 데이터 분산과 조회 범위를 정하는 핵심 입력이다. Sort Key(SK)는 동일 PK의 Item을 구분하고 정렬 및 범위 조회에 사용한다. 복합 기본키에서는 PK와 SK 조합이 한 Item을 식별한다.

| 인덱스 | Partition Key | Sort Key |
| --- | --- | --- |
| Base Table | 기본 PK | 선택적 기본 SK |
| GSI (Global Secondary Index) | 다른 속성으로 지정 가능 | 선택적 다른 SK |
| LSI (Local Secondary Index) | Base와 동일 | 다른 SK |

GSI는 테이블과 별도의 조회 경로를 만든다. LSI는 테이블 생성 시 설계한다. GSI의 읽기는 최종 일관성 모델을 사용하며 Base Table과 LSI는 강한 일관성 읽기를 요청할 수 있다.

## 4. StudentScore 데이터 모델

![학생별 조회와 과목별 점수 조회에 사용하는 키 구조 비교](../../images/kt-cloud-bootcamp-20260910/dynamodb-access-pattern.svg)

학생별 세 과목과 과목별 점수순 조회를 지원하도록 StudentScore 테이블을 설계했다.

| 조회 조건 | PK | SK |
| --- | --- | --- |
| 학생별 과목 | id (Number) | subject (String) |
| 과목별 점수 GSI | subject (String) | score (Number) |

GSI subject-score-index는 과목 하나에 속하는 점수를 정렬하여 읽는 경로다. 여러 학생의 점수가 같을 수 있으므로 GSI Key 조합이 항상 유일하다고 가정하면 안 된다.

## 5. Query와 Scan 실습

Query는 지정한 PK를 기준으로 읽고 SK 조건으로 범위를 좁힐 수 있다. Scan은 테이블 또는 인덱스를 페이지 단위로 순회하며 FilterExpression은 이미 읽은 결과에서 조건에 맞는 항목을 반환한다.

| 실습 | 읽거나 반환한 결과 |
| --- | --- |
| 전체 데이터 | 9개 Item |
| Base Query id=1 | 3개 반환 |
| GSI Query subject=Math | 3개, 점수 86·95·100 |
| Scan | 9개 반환 |
| Scan + id=1 Filter | 9개 검사, 3개 반환 |

Scan의 반환 비율은 3/9인 33.33%였다. Filter로 결과를 줄여도 읽기 작업 자체가 그만큼 줄어드는 것은 아니다. 실제 비용은 읽은 데이터 크기, 일관성 및 용량 모드 등과 함께 판단한다.

아래는 같은 조회 패턴을 AWS CLI로 표현한 복습 예시다. 수업에서는 데이터베이스 화면에서 결과를 확인했다. 실제 계정에서의 CLI 실행 결과는 아니다.

~~~bash
aws dynamodb query --table-name StudentScore \
  --key-condition-expression 'id = :id' \
  --expression-attribute-values '{":id":{"N":"1"}}'

aws dynamodb query --table-name StudentScore \
  --index-name subject-score-index \
  --key-condition-expression 'subject = :subject' \
  --expression-attribute-values '{":subject":{"S":"Math"}}'
~~~

첫 Query는 학생 ID가 1인 데이터, 두 번째는 Math 과목의 점수를 GSI의 Sort Key 순서대로 조회한다. 실제 데이터·테이블 이름·리전 및 읽기 권한을 확인한다. Scan은 페이지별 `ScannedCount`와 `Count`를 구분하면 필터가 검사량을 얼마나 줄이지 못했는지 볼 수 있다.

## 6. 일관성과 캐시

Eventually Consistent Read는 최근 쓰기 결과가 즉시 보이지 않을 수 있다. Strongly Consistent Read는 지원되는 읽기에서 완료된 쓰기를 반영하며 비용 모델이 다르다. DAX(DynamoDB Accelerator)는 반복적인 읽기에 활용할 수 있는 캐시 서비스이며, 일관성 및 캐시 미스 동작을 함께 고려해야 한다.

## 7. 백엔드 비용 구조

Backend는 사용자의 요청을 해석하고 데이터베이스를 읽거나 변경한다. API Gateway와 Lambda를 이용하면 요청과 함수 실행을 중심으로 비용을 계산하고, EC2 기반 서비스는 실행 용량과 시간에 따라 비용이 발생한다.

강의에서는 가정된 트래픽에 따라 EC2와 Lambda·API Gateway 비용 차이가 크게 달라지는 사례를 비교했다. 실제 비용은 리전, 요청 횟수·실행 시간, 메모리, 데이터 전송, 유휴 시간 및 가용성 요구사항에 맞춰 계산해야 한다. Lambda가 언제나 저렴하거나 EC2 비용이 항상 일정한 것은 아니다.

## 8. 학습 결과

StudentScore의 두 조회 패턴과 Scan Filter 결과를 확인했다. 과목 조건 Scan Filter의 최종 화면, 테이블 삭제 완료와 CloudWatch Alarm 발생까지는 확인되지 않았다.

## 참고자료

- [DynamoDB 인덱스 비교](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/SQLtoNoSQL.Indexes.html)
- [DynamoDB Query와 Scan](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-query-scan.html)
