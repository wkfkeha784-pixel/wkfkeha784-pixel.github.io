---
title: 10.07 - Kafka 다중 Broker·ELK 파이프라인과 FastAPI
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.07
description: Broker 장애·복구, Kafka에서 ELK로 전달하는 흐름과 HTTP 이벤트 전달을 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 20주차
record_type: daily
study_date: '2026-10-07'
slug: kt-cloud-bootcamp-20261007
tags:
- Kafka
- Replication
- Logstash
- Elasticsearch
- Kibana
- FastAPI
---

전날 단일 Broker에서 메시지를 전달했다면 이날은 Broker 3대로 Cluster를 만들고 장애와 복구를 관찰했다. 이후 Kafka를 Elastic Stack과 연결하고 별도의 FastAPI 예제로 HTTP 요청부터 Consumer 수신까지 확인했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Multi-Broker Cluster 구성

수업에서는 Broker마다 다른 Listener 포트를 사용했다.

| Broker | 내부 접속 주소 |
| --- | --- |
| 1 | daa-kafka1:19092 |
| 2 | daa-kafka2:19093 |
| 3 | daa-kafka3:19094 |

`my-topic1`은 Partition 3, Replication Factor 3으로 구성했다. 논리적 Partition은 3개이고 각 Partition마다 Replica 3개가 있으므로 Replica 배치는 총 9개다.

![3개 Broker와 Partition 3·Replication 3, 장애 도중 ISR 변화](../../images/kt-cloud-bootcamp-20261007/broker-health.svg)

Kafka Manager에서 최종적으로 P0 Leader는 Broker 3, P1 Leader는 Broker 1, P2 Leader는 Broker 2로 분산된 상태를 확인했다. Leader가 분산되어 있다고 모든 Broker의 실제 처리량이 동일하다는 뜻은 아니다.

## 2. Broker 장애와 복제 건강

실습 중 Broker가 누락되었을 때 Under Replicated 100%가 관찰됐다. 누락된 Broker 3을 다시 실행한 뒤 Broker 3대, Preferred Replicas 100%, Under-replicated 0%를 확인했다.

Preferred Replica Election은 선호 Replica가 Leader가 되도록 재조정하는 기능이다. 단순히 Replica가 존재하는지뿐 아니라 현재 ISR에 포함되는지를 함께 확인해야 한다.

후반의 파이프라인 실습에서는 Broker가 2대로 축소됐다. 정상 Leader와 필요한 ISR 조건을 유지하는 동안 서비스는 계속 동작할 수 있지만, 2대만으로 RF3의 모든 Replica가 In-Sync 상태일 수는 없다. 당시 2-Broker 단계의 Under Replicated 수치까지 다시 확인한 것은 아니다.

## 3. Kafka → Logstash → Elasticsearch → Kibana

![Kafka 로그 파이프라인의 각 단계와 별도 FastAPI 예제](../../images/kt-cloud-bootcamp-20261007/log-pipeline.svg)

Kafka의 로그를 검색 가능한 형태로 사용하려면 소비 및 변환 단계가 필요하다. 수업에서는 Logstash가 Kafka Consumer로 동작하고 Elasticsearch로 데이터를 전달했다.

| 계층 | 역할 | 점검 대상 |
| --- | --- | --- |
| Kafka | 이벤트 저장·전달 | Topic, Partition, Offset |
| Logstash | 소비·파싱·변환·전달 | Input, Filter, Output |
| Elasticsearch | 색인 및 검색 | Index, Document, Cluster 상태 |
| Kibana | 탐색 및 시각화 | Data View, 시간 범위, 검색 필터 |

Logstash에는 새로운 Group ID인 `logstash-group-v2`, `auto_offset_reset => "earliest"`를 설정했다. 실제 로그에는 Commit Offset을 찾지 못한 뒤 Partition 0, 1, 2의 Offset 0부터 읽는 상태가 나타났다. Group ID 변경은 기존 소비 위치를 사용하는 단순 이름 변경이 아니라 재처리 범위에 영향을 주는 변경이다.

Elasticsearch의 `kafka-app-log-2026.10.07` 인덱스에서는 문서 13개가 확인됐다. Python Producer에서 보낸 `{"name":"kim","age":30}` 메시지도 Kibana 검색에 나타났다. JSON이 문자열로 들어갈 경우 필드 단위 검색을 위해 별도 파싱이 필요할 수 있다.

## 4. FastAPI와 Kafka의 메시지 전달

별도 실습 환경에서는 HTTP POST `/produce/` 요청을 받으면 FastAPI가 Kafka Producer로 Topic에 메시지를 보냈다. Consumer는 `test-topic`을 구독했다.

```bash
curl -X POST "http://127.0.0.1:8000/produce/" \
  -H "Content-Type: application/json" \
  -d '{"topic":"test-topic","message":"Hello, Gildong!"}'
```

이 명령은 해당 실습 환경의 FastAPI 서버와 Kafka가 실행된 상태에서 사용했다. HTTP 200 OK와 Consumer의 `Consumed message: Hello, Gildong!` 출력을 확인했다. 이 환경은 앞선 로그 파이프라인과 Topic 및 Broker 구성이 다른 별도 예제였다.

요청 함수 안에서 `producer.flush()`를 호출하는 구조는 Pending 전송 완료를 기다리므로 Kafka를 붙였다는 이유만으로 요청 처리가 완전히 비동기화되지는 않는다. 전달 성공 여부를 중요한 기준으로 삼는다면 Delivery Callback·Ack·재시도, 오류 응답과 중복 처리 정책을 함께 검토한다.

## 5. 오류를 확인한 순서

| 증상 | 원인·조치 |
| --- | --- |
| Broker 2 연결 실패 | 19092가 아닌 19093 사용 |
| Container not running | Docker 상태 확인, 누락된 서비스 기동 |
| Compose 파일 인식 실패 | 파일명 `docker-compose.yml` 확인 |
| Python 모듈 import 실패 | Kafka 라이브러리가 설치된 가상환경 활성화 |

Broker 재시작이 서비스 복구와 복제 건강을 동시에 보장하지는 않는다. Container, Broker, Partition Leader·ISR, 실제 Producer·Consumer, 최종 저장소를 연결 흐름대로 점검하는 것이 핵심이다.

## 참고자료

- [Apache Kafka — Documentation](https://kafka.apache.org/documentation/)
- [Elastic — Kafka input plugin](https://www.elastic.co/docs/reference/logstash/plugins/plugins-inputs-kafka)
- [FastAPI — Request Body](https://fastapi.tiangolo.com/tutorial/body/)
