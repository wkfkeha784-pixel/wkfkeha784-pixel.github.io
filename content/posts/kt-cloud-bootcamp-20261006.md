---
title: 10.06 - Kafka의 분산 로그·Consumer Group과 Docker 실습
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.06
description: Kafka 메시지 구조 및 Replica, 직접 설치와 Python Client를 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 20주차
record_type: daily
study_date: '2026-10-06'
slug: kt-cloud-bootcamp-20261006
tags:
- Kafka
- ZooKeeper
- KRaft
- Docker
- Python
---

서비스가 많아질수록 각각의 애플리케이션을 직접 연결하는 방식은 데이터 소비처를 추가하거나 장애를 처리하기 어렵다. Kafka를 중간에 두면 메시지를 발행하는 쪽과 읽는 쪽을 분리할 수 있다. 이날은 Kafka의 저장 구조부터 직접 설치, Docker Compose와 Python Client까지 학습했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 메시지와 분산 로그

Kafka는 이벤트를 Topic으로 분류하고, 각 Topic을 Partition으로 나누어 저장하는 분산 이벤트 스트리밍 플랫폼이다. Producer는 이벤트를 발행하고 Consumer는 필요한 Topic의 데이터를 읽는다. 데이터는 Consumer가 처리했다고 바로 삭제되지 않는다.

![Kafka Topic의 Partition 및 Consumer Group별 메시지 전달](../../images/kt-cloud-bootcamp-20261006/topic-consumer.svg)

| 구성 | 의미 |
| --- | --- |
| Topic | 이벤트의 논리적 분류 |
| Partition | 순서가 있는 로그 및 병렬 처리 단위 |
| Offset | 한 Partition 안에서 레코드를 식별하는 위치 |
| Key | 기본적인 Partition 선택과 동일 Key 데이터의 처리에 활용 |
| Value·Header·Timestamp | 실제 내용, 부가 정보, 시간 정보 |

Offset은 전체 Topic에 하나씩 부여되는 번호가 아니다. Partition마다 독립되며 순서도 Partition 단위로 보장할 수 있다. Producer는 데이터를 묶어 전송함으로써 처리량을 늘릴 수 있지만 Batch 크기와 대기 시간은 Latency와 균형을 맞춰야 한다.

## 2. Consumer Group, Commit과 Retention

같은 Consumer Group의 Consumer들은 Partition을 나누어 처리한다. 서로 다른 Group은 각자의 Offset을 관리하며 같은 데이터를 독립적으로 읽을 수 있다.

Record Offset은 레코드 위치이고 Committed Offset은 Group이 다음에 읽을 위치를 관리하는 상태다. 애플리케이션 처리 성공과 Offset Commit의 시점이 어긋나면 재처리 또는 누락 위험이 발생한다. 유효한 Commit Offset이 없을 때 적용되는 `earliest`는 가장 오래된 사용 가능한 레코드부터 읽게 한다. 매번 처음부터 읽는 설정은 아니다.

Retention은 시간이나 크기 등의 정책에 따라 로그 데이터를 관리한다. Commit보다 앞선 데이터도 보존 범위에 있으면 다시 읽을 수 있고, 이미 제거된 데이터는 Offset만으로 복구할 수 없다.

## 3. Broker와 복제

![Partition의 Leader와 Follower 복제, Controller의 역할](../../images/kt-cloud-bootcamp-20261006/broker-replication.svg)

Broker는 저장 및 요청 처리를 담당하는 Kafka 서버다. Partition의 Leader가 정상적인 Produce 요청을 처리하고 Follower는 데이터를 복제한다. ISR(In-Sync Replicas)은 Leader와 충분히 동기화된 Replica 집합이다.

Partition 수를 늘리는 것은 병렬성 확대, Replication Factor를 늘리는 것은 복제본을 여러 Broker에 저장하는 목적이다. Controller는 Cluster 메타데이터와 Partition Leader 변경 등 관리 역할을 담당한다. 하나의 Cluster 안에서 복제하는 기능과 서로 다른 Cluster 사이 이벤트를 복제하는 MirrorMaker도 구분할 수 있다.

## 4. 직접 설치: ZooKeeper 기반 실습

수업 당시 OpenJDK 11, ZooKeeper 3.5.9, Kafka 2.7.0으로 직접 설치했다. `test` Topic을 Partition 1, Replication Factor 1로 생성했으며 Describe에는 Leader·Replica·ISR이 모두 Broker ID 0으로 표시됐다. Console Producer와 Consumer 사이 메시지 전달을 확인했다.

이는 과거 버전에 해당하는 구성이다. ZooKeeper 기반 Kafka와 KRaft 기반 Kafka의 Controller 구조가 다르며 Kafka 4.x는 ZooKeeper 모드를 제거했다. 새로운 실습 환경을 구축할 때에는 대상 Kafka 버전의 설치 방식을 따르고 당시 명령이나 이미지 태그를 그대로 운영 기준으로 사용하지 않는다.

## 5. Docker Compose와 Python Client

Compose 실습에는 `confluentinc/cp-kafka:7.0.0`과 `cp-zookeeper:7.0.0` 이미지가 사용됐다. 여기서 7.0.0은 Confluent Platform 이미지 태그로 Apache Kafka 자체 버전과 구분한다.

Bootstrap 주소는 초기 접속에 사용되지만 이후 클라이언트는 Broker가 광고한 Listener 주소로 접속한다. 컨테이너 내부에서는 Docker Network 이름, 외부에서는 호스트에서 도달할 수 있는 주소와 포트를 구분해야 한다.

Python Client에서는 JSON Serialization과 Deserialization, Consumer Group 설정을 학습했다. Producer의 `acks=1`은 Leader의 응답을 기다리는 방식이며 모든 복제본의 동기화까지 기다리지는 않는다. `acks=all`도 ISR 및 최소 ISR 설정과 함께 판단해야 한다.

Producer 실습의 약 6.26초 결과는 반복문 안에서 매 메시지마다 `flush()`한 코드의 측정값이다. 이는 버퍼링·Batch 효과를 제한하므로 Kafka 자체 처리 성능으로 일반화할 수 없다. Python Producer 실행은 확인했지만 해당 Compose 실습의 Python Consumer 실제 수신 로그는 확인하지 못했다.

## 6. 초기 장애 진단

- 명령 입력이 동작하지 않으면 Shell과 Console Producer 입력 상태를 구분한다.
- Python 가상환경은 생성 후 활성화하고, 사용하는 Python 인터프리터에 모듈이 설치됐는지 확인한다.
- Container 상태, 포트 충돌, Listener와 Advertised Listener를 차례대로 점검한다.
- Topic Describe, Producer 결과, Consumer 출력까지 각각 확인한다.

Kafka가 이벤트를 저장·전달하는 계층이라면 Elasticsearch는 검색·집계를 위한 저장소다. 두 서비스를 연결하려면 Logstash나 Kafka Connect 등의 소비·전달 계층이 필요하다.

## 참고자료

- [Apache Kafka — Documentation](https://kafka.apache.org/documentation/)
- [Apache Kafka — Core Concepts](https://kafka.apache.org/41/streams/core-concepts/)
- [Apache Kafka — Kafka 4.0 upgrading](https://kafka.apache.org/40/getting-started/upgrade/)
- [Apache Kafka — Producer configs](https://kafka.apache.org/41/configuration/producer-configs/)
- [Apache Kafka — Consumer configs](https://kafka.apache.org/41/configuration/consumer-configs/)
