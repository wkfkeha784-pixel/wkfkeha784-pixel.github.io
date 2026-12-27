---
title: "KT Cloud 부트캠프 20주차 학습기록"
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: "학습 기간 2026.10.06~2026.10.08"
description: "Kafka 분산 로그와 Broker 장애 대응에서 Elastic Stack, FastAPI, Faust의 이벤트 분석까지 연결했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 20주차"]
record_type: "weekly"
study_date: "2026-10-06"
slug: "kt-cloud-bootcamp-week-20"
tags: ["KT Cloud Bootcamp", "Kafka", "Logstash", "Elasticsearch", "FastAPI", "Faust"]
---

이번 주에는 Kafka를 이벤트 전달 계층으로 사용하고, 여러 Broker에서 복제 상태를 관리하는 방법을 학습했다. 마지막 수업은 웹서비스의 예약 이벤트를 저장하고 실시간으로 집계하는 파이프라인으로 이어졌다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 10월 6일 - Kafka 메시지와 분산 로그

- Topic, Partition, Offset 및 Consumer Group
- Leader·Follower·ISR과 Retention, ZooKeeper·KRaft
- 당시 버전의 직접 설치 및 Console 메시지 전달, Docker Compose·Python Client

[10월 6일 상세 학습기록](../kt-cloud-bootcamp-20261006/)

## 10월 7일 - Kafka Cluster·ELK·FastAPI

- 3-Broker, Partition 3·RF3 구성과 Broker 장애·복구
- Logstash Consumer Group과 Replay, Elasticsearch·Kibana 문서 확인
- 별도 FastAPI HTTP 요청에서 Kafka Consumer 수신까지 확인

[10월 7일 상세 학습기록](../kt-cloud-bootcamp-20261007/)

## 10월 8일 - Kafka Streams·Faust와 예약 이벤트

- Kafka Streams의 변환·집계 및 Window 개념
- Python Faust로 공연별 누적값과 반복 요청 분석
- 강의자료의 예약 웹페이지 및 ELK·Faust 결과 확인, 분산 집계 정합성 재현 필요

[10월 8일 상세 학습기록](../kt-cloud-bootcamp-20261008/)

10월 9일은 한글날 휴강이다. 이번 주의 상세 기록은 원본이 확인된 10월 6~8일을 다룬다.

## 이번 주 공통 운영 기준

| 영역 | 확인할 것 |
| --- | --- |
| 메시지 전달 | Listener, Topic, Producer 응답과 Consumer 수신 |
| 복제 | Partition Leader, ISR 및 Under Replicated |
| 소비 | Group별 Commit Offset과 Retention, 재처리 범위 |
| 검색 | Logstash 처리, Elasticsearch 문서, Kibana 시간 범위 |
| 실시간 분석 | Key, 상태, Window 경계, Replay 정합성 |
| 웹서비스 | HTTP 응답, 이벤트 전달, 실제 업무 트랜잭션 |

Broker 장애 복구 후 Under-replicated 0%에 도달한 결과와 Logstash→Elasticsearch→Kibana 연결 결과를 확인했다. 별도의 FastAPI 실습에서는 Consumer가 HTTP 요청의 메시지를 수신했다. 10/8 예약·Faust 파이프라인의 결과는 강의자료를 통한 확인이며 개인 환경의 전체 재현은 후속 과제다.

## 복습 질문

- 같은 Consumer Group과 서로 다른 Group은 Partition을 어떻게 소비하는가?
- 서비스가 동작하는 상태와 Replica가 모두 건강한 상태는 왜 다른가?
- 새 Group ID와 earliest 설정은 언제 기존 이벤트를 다시 읽는가?
- Kafka Streams와 Faust, Logstash의 역할은 어떻게 다른가?
- 누적 Count 문서를 합산하거나 10초 고정 Window를 이동 Window처럼 해석하면 어떤 문제가 생기는가?
- HTTP 200과 실제 좌석 예약의 데이터 일관성은 어떻게 구분해야 하는가?
