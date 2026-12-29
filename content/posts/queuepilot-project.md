---
title: QueuePilot - 수강신청 폭주를 제어하는 대기열 플랫폼
date: 2026-12-29
draft: false
record_period: 2026.07.15~08.18
description: OpenStack과 Kubernetes 환경에서 사용자 진입 제어, 비동기 처리, 자동 확장 및 운영 복구를 연결한 팀 프로젝트.
categories:
- Lab & Projects
series:
- QueuePilot
record_type: project
series_order: 1
study_date: '2026-07-15'
slug: queuepilot-project
tags:
- OpenStack
- Kubernetes
- Redis
- Kafka
- KEDA
- Terraform
---

수강신청은 시작하는 순간에 요청이 몰린다. 사용자가 많아지는 것 자체보다 짧은 시간에 너무 많은 요청이 API와 데이터베이스까지 도달하는 것이 문제였다. Durian 팀의 2차 프로젝트 QueuePilot은 이 문제를 한 곳에서 해결하기보다 진입, 신청 수락, 실제 처리의 세 단계를 나눠 제어하는 플랫폼으로 구성했다.

2026년 7월 15일부터 8월 18일까지 진행한 팀 프로젝트다. 나는 Kubernetes·Redis·Kafka/KEDA 운영, 모니터링 인수 후 복구와 관측, Terraform 기반 VM 복구 및 운영 설정의 Git 정합성을 맡았다. OpenStack 환경과 사용자 서비스, DB 및 전체 배포 파이프라인은 다른 팀원들의 작업을 포함한 팀 성과다.

## 요청이 집중되는 순간을 나누어 제어하기

실행 환경은 OpenStack 위에 구축한 Kubernetes 클러스터다. 사용자가 서비스에 들어오는 경로와 수강신청 이벤트가 처리되는 경로는 다음과 같다.

~~~text
사용자 → Kong Ingress → Waiting Room → 입장 토큰
  → 수강신청 화면 → CAPTCHA → Producer
  → Redis 신청 제어 → Kafka → Consumer → MariaDB
~~~

Kong Ingress는 외부 HTTP 요청을 서비스로 연결하는 진입점이다. 강좌 조회는 Query API와 MariaDB를 통해 처리하고, 수강신청은 별도의 비동기 경로를 사용했다.

### 진입 속도와 처리 속도를 분리

Waiting Room은 사용자의 입장 순서와 입장량을 제어한다. Redis에 대기 상태와 토큰을 관리하고, 입장 권한이 확인된 요청만 신청 경로로 넘긴다. CAPTCHA는 자동화된 요청을 억제하는 수단으로 사용했다.

Waiting Room에서 입장을 제한하더라도 입장한 사용자의 신청이 동시에 몰릴 수 있다. Kafka는 허용된 신청 이벤트를 저장하고 Producer(이벤트를 보내는 쪽)와 Consumer(이벤트를 처리하는 쪽)의 속도를 분리한다. Waiting Room과 Kafka를 함께 사용한 이유는 두 기술이 서로 다른 지점의 부하를 제어하기 때문이다.

단순한 동기 API는 구조가 간결하고 결과를 즉시 반환할 수 있지만, 순간적으로 요청이 집중되면 뒤쪽 처리 용량에 직접 영향을 받는다. 비동기 방식은 작업을 기다리게 할 수 있는 대신 신청 수락과 최종 처리 결과를 별도로 관리해야 한다.

### Redis와 MariaDB의 역할

Redis에는 사용자 대기 상태뿐 아니라 강좌별 잔여석과 중복 신청을 검사하는 로직도 구성했다. 신청 제어에서는 중복 여부 확인과 잔여석 차감을 Lua 스크립트로 원자적으로 처리했다. 여러 요청이 동시에 동일한 값을 조회할 때 생길 수 있는 경쟁 조건을 줄이기 위한 구조다.

MariaDB는 최종 수강신청 원장이다. Redis의 빠른 판정과 관계형 DB의 최종 저장은 서로 대체하는 관계가 아니다. 요청 수락에 사용한 Redis 상태와 최종 DB 처리 결과가 다를 수 있기 때문에 각 단계를 구분해서 다뤄야 한다.

## 인프라와 운영 구성

| 기술 | 프로젝트에서 맡은 역할 |
| --- | --- |
| OpenStack | Kubernetes 실행 VM 구성 |
| Kubernetes | 서비스 배치, 실행 상태와 Replica 관리 |
| KEDA / HPA | Kafka Consumer Lag에 따라 Consumer 수 조정 |
| Cinder / PVC | Redis와 MariaDB 데이터 영속화 |
| Prometheus / Grafana | 인프라 상태와 서비스 지표 관측 |
| Jenkins | 이미지 빌드·푸시·Kubernetes 배포 |
| Terraform | 관리 대상 Worker VM의 생성 및 Drift 복구 |

KEDA(Kubernetes Event-driven Autoscaling)는 Kafka에 남아 있는 처리 대기량을 확장 신호로 전달하고, HPA(Horizontal Pod Autoscaler)는 Consumer의 Replica 수를 조정한다. Kafka Broker 자체는 단일 구성으로 운영했으므로 Consumer 자동 확장이 곧 Kafka나 DB의 고가용성(HA)을 뜻하지는 않는다.

운영 중에는 Redis와 MariaDB의 데이터를 Cinder 볼륨에 연결하고, Pod 재생성 후에도 데이터가 유지되는지 확인했다. 컨테이너 실행 상태만으로 서비스 상태를 판단하기 어려웠기 때문에 Prometheus와 Grafana로 Kafka Lag, Consumer 수, Broker와 노드 상태를 함께 관찰했다.

## 내가 맡은 운영 작업

Kafka와 모니터링은 초기 구축 작업을 인수해 운영 단계에서 문제를 해결했다.

- Kafka Lag 기반 Consumer 자동 확장: 실제 외부 HTTP 부하를 사용해 요청이 서비스 경로를 지나 Consumer 수가 늘어나고 줄어드는 흐름을 확인했다.
- Terraform을 이용한 단일 Worker 복구: VM 삭제로 발생한 Drift를 확인하고, Terraform Plan으로 복구 범위를 단일 VM으로 제한했다. 새 VM의 재생성과 Kubernetes 재가입·Ready 상태를 검증했다. 복구한 노드는 스케줄링 제한 상태로 유지했다.
- Runtime과 Git 정합성: 정상 동작 중인 KEDA 설정이 Git에 없으면 환경을 다시 만들기 어렵다. 운영 중인 설정을 Manifest로 정리해 Git과 비교했다.

기술 작업은 8월 13일 최종 상태를 기준으로 마감했고, 8월 18일 최종 발표로 프로젝트를 종료했다.

## 상세 프로젝트 기록

- [Kafka Lag로 Consumer를 자동 확장한 이유와 운영 과정](../queuepilot-kafka-keda-autoscaling/)
- [Terraform Drift 탐지와 Worker VM 복구](../queuepilot-terraform-drift-recovery/)
