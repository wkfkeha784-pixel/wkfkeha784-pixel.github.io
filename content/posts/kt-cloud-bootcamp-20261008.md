---
title: 10.08 - Kafka Streams·Faust와 예약 이벤트 분석
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.08
description: 예약 이벤트의 저장과 스트림 집계, Tumbling Window 및 실제 예약 처리의 차이를 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 20주차
record_type: daily
study_date: '2026-10-08'
slug: kt-cloud-bootcamp-20261008
tags:
- Kafka
- Faust
- FastAPI
- ELK
- Streaming
---

FastAPI로 메시지를 발행하는 예제를 콘서트 예약 웹페이지로 확장하고, 이벤트를 저장하면서 동시에 공연별 요청 수와 반복 요청을 분석하는 구성을 학습했다. 이날 일부 실습은 수업 후 강의자료의 코드와 화면을 통해 복습했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Kafka Streams와 Faust

Kafka Streams는 Kafka 데이터를 읽고 변환·집계한 뒤 다른 Topic으로 출력할 수 있는 Java/JVM 라이브러리다. Broker 안에서 집계가 실행되는 기능은 아니다. 이날 Python 구현에서는 별도 프레임워크인 Faust를 사용했다.

| 연산 | 의미 | 필요한 상태 |
| --- | --- | --- |
| Filter | 조건에 맞는 이벤트 선택 | 일반적으로 없음 |
| Map | 이벤트의 형태 변경 | 일반적으로 없음 |
| Group / Count | Key별 집계 | 이전 집계 상태 |
| Window | 시간 구간별 집계 | 구간별 상태 |
| Join | 다른 데이터와 Key 기반 결합 | 연산 종류에 따라 상태 필요 |

Stateless 연산은 이벤트 하나만으로 판단할 수 있지만 Stateful 연산은 이전 이벤트의 값과 시간 범위 등을 기억한다. 분산 실행 시 Key와 Partition 배치가 상태 정합성에 영향을 준다.

## 2. 콘서트 예약 이벤트의 두 소비 경로

![예약 이벤트를 저장하는 ELK 경로와 실시간 분석하는 Faust 경로](../../images/kt-cloud-bootcamp-20261008/concert-pipeline.svg)

HTML Form에서 예약 정보를 입력하면 FastAPI의 `/reserve`로 전달하고 Producer가 Kafka `my-topic`에 이벤트를 발행한다. 두 소비 경로는 역할이 다르다.

- Logstash: 예약 원본을 Elasticsearch에 저장하고 Kibana에서 검색·시각화한다.
- Faust: 같은 원본 이벤트를 분석해 공연별 누적값과 반복 요청 경고를 각각 별도 Topic으로 발행한다.

강의 화면에서는 Docker 구성, Uvicorn 기동, Logstash 이벤트 출력, Kibana Discover 및 공연별 도넛 차트가 확인됐다. 이 화면은 개인 환경에서 전체 파이프라인을 직접 재현한 결과와 구분한다.

## 3. 공연별 누적 집계

Faust 코드에는 공연별 누적 건수를 관리하고 `concert-counts` Topic으로 변경된 상태를 발행하는 흐름이 있었다. 동일 공연의 누적값이 1, 2, 3으로 출력됐을 때 각 값을 더하면 6이지만 실제 최신 누적값은 3이다.

검색 저장소에 누적값을 이벤트로 계속 기록한다면 Document 수와 값의 합계, 최신 상태를 구분해야 한다. 최신 상태를 표시하려면 공연 Key별 최신 이벤트나 별도 상태 저장 구조가 필요하다.

## 4. 10초 고정 구간의 반복 요청 탐지

![10초 Tumbling Window 경계를 걸치는 요청의 탐지 차이](../../images/kt-cloud-bootcamp-20261008/tumbling-window.svg)

수업 코드에서는 Faust Table에 `.tumbling(10초)`를 설정하고 같은 사용자의 반복 예약 요청이 5회 이상일 때 `abuse-alerts`로 경고를 발행하는 방식이었다. Tumbling Window는 겹치지 않는 고정 시간 구간이다.

예를 들어 10초 경계 전후의 6초 동안 요청이 5건 들어와도 첫 구간 3건, 다음 구간 2건으로 나뉘면 어느 구간도 5회에 도달하지 않을 수 있다. 매 시점의 직전 10초 요청을 기준으로 판단하려면 Sliding 또는 Rolling Window 등의 별도 설계가 필요하다.

고정 구간과 최근 10초의 차이는 작은 Python 예제로도 확인할 수 있다. 아래는 Faust 실행 대신 경계의 의미만 살펴보는 복습용 예제다. 초 단위의 가상 요청 시간을 사용한다.

```python
from collections import Counter

requests = [7, 8, 9, 10, 11]
fixed = Counter(t // 10 for t in requests)
recent = sum(11 - 10 < t <= 11 for t in requests)
print(dict(fixed), recent)
```

실행 결과는 `{0: 3, 1: 2} 5`다. 고정 구간에서는 경고 기준에 도달한 구간이 없지만, 마지막 요청 시점의 최근 10초에는 5건이 포함된다. 실제 Faust 시간 기준이나 상태 복원까지 검증하는 코드는 아니다.

사용자 이름만으로 요청자를 식별하면 이름이 같은 사용자를 한 사람으로 처리할 수도 있다. 사용자 식별자와 Key 기준을 명확하게 정해야 한다. 경고 Topic 발행은 자동으로 계정을 차단하는 기능과 다르다.

## 5. 실제 예약 서비스와 이벤트 처리의 차이

강의 예제는 이벤트 접수·전달·분석 파이프라인을 보여준다. HTTP 200과 `RESERVED` 응답 자체가 실제 좌석을 확보하거나 결제했다는 의미는 아니다.

| 실제 운영 요구사항 | 추가 설계 |
| --- | --- |
| 중복 예약 방지 | Idempotency Key, 고유 제약, 상태 검증 |
| 좌석 동시성 | 재고 상태와 DB 트랜잭션 |
| 이벤트 처리 보장 | Ack·오류 응답·재시도 및 중복 처리 |
| 분석 정합성 | Key·Partition·Worker 상태, Replay 테스트 |
| 계정 차단 | 인증 서버와 정책 연동, 해제 기준 |

강의자료에서 인증 서버와 Blacklist 연계는 제안 수준이며 실제 구현된 기능으로 확인되지 않았다. 대시보드 예제의 고정 문자열도 실제 실시간 집계 결과를 나타내는 API와 다르다.

## 6. 재현 시 확인할 항목

예약 웹페이지에서 요청 하나를 전송한 뒤 Kafka의 원본 Topic, Logstash 출력, Elasticsearch의 검색 문서, Faust의 출력 Topic 순으로 확인한다. 동일 공연의 누적 건수가 실제 입력 건수에 맞게 증가하는지, 시간 경계 전후의 반복 요청이 의도한 정책대로 분류되는지 별도로 시험할 필요가 있다. Worker 재시작 및 이벤트 Replay에서도 집계가 중복되지 않는지 확인한다.

이날 강의 화면에는 `concert-counts`, `concert-abuse-alerts` 관련 Kibana 화면이 있었지만, 개인 환경의 전체 E2E 및 분산 상태 정합성은 직접 재현할 후속 학습으로 남겼다.

## 참고자료

- [Apache Kafka — Streams Core Concepts](https://kafka.apache.org/41/streams/core-concepts/)
- [Faust — Tables and Windowing](https://faust-streaming.github.io/faust/userguide/tables.html)
- [Elastic — Kafka input plugin](https://www.elastic.co/docs/reference/logstash/plugins/plugins-inputs-kafka)
