---
title: QueuePilot - Kafka Lag를 이용한 Consumer 자동 확장
date: 2026-12-29
draft: false
record_period: "2026.08.09~08.10, 08.13"
description: CPU 대신 Kafka의 처리 대기량을 확장 신호로 사용하고, 노드 자원 문제를 조정한 뒤 외부 HTTP 요청으로 자동 확장을 확인한 기록.
categories:
- Lab & Projects
series:
- QueuePilot
record_type: project
series_order: 2
study_date: '2026-08-09'
slug: queuepilot-kafka-keda-autoscaling
tags:
- Kubernetes
- Kafka
- KEDA
- HPA
- Prometheus
- Grafana
---

[QueuePilot](../queuepilot-project/)에서 수강신청 요청은 Kafka를 거쳐 Consumer가 MariaDB에 반영하도록 구성했다. 요청을 바로 받아줄 수 있어도 Consumer의 처리 속도가 유입 속도를 따라가지 못하면 Kafka에 작업이 쌓인다. 내가 맡은 Kafka/KEDA 운영에서 중요한 질문은 이 적체를 어떤 지표로 감지하고 어떻게 처리 용량을 늘릴 것인가였다.

## CPU 사용률 대신 Kafka Lag를 본 이유

Kubernetes의 HPA(Horizontal Pod Autoscaler)는 지표를 기준으로 Deployment 등의 Replica 수를 변경한다. CPU를 사용하는 HPA도 충분히 유용하지만, CPU 부하와 사용자 요청의 처리 대기량이 항상 같은 방향으로 움직이지는 않는다. 예를 들어 DB 응답을 기다리는 Consumer는 CPU 사용률이 낮아도 처리하지 못한 이벤트가 늘어날 수 있다.

Kafka에는 **Consumer Lag**라는 지표가 있다. 파티션의 최신 Offset과 Consumer Group이 커밋한 Offset 사이의 차이로, 그룹이 아직 소비 완료 위치로 기록하지 못한 이벤트가 얼마나 있는지 파악할 수 있다.

QueuePilot의 실제 설계는 이 Lag를 확장 판단에 사용했다. CPU 기반 확장도 별도 실습에서 확인했지만, 신청 이벤트를 처리하는 Consumer에는 적체량을 직접 보는 편이 작업 특성에 더 잘 맞았다.

당시 환경을 기준으로 다른 확장 방식과 비교하면 다음과 같다.

| 방식 | 적합한 상황 | 고려사항 |
| --- | --- | --- |
| 고정 Replica | 처리량이 일정하거나 부하를 미리 예측할 수 있음 | 유휴 자원과 순간 폭주 대응 사이의 균형 |
| CPU 기반 HPA | 처리량 증가가 CPU 부하와 함께 나타남 | DB 대기나 이벤트 적체를 직접 알기 어려움 |
| 사전 확장 | 수강신청 시작 시각을 알고 있음 | 시작 전부터 리소스 확보 필요 |
| Kafka Lag 기반 KEDA | 이벤트가 불규칙하게 쌓이는 비동기 처리 | 지표 수집·인증, Pod 기동 및 실제 처리 용량 필요 |

사전 확장과 Lag 기반 자동 확장은 서로 배타적인 방식은 아니다. 예측 가능한 폭주에는 사전에 처리 용량을 확보하고 이후의 변동에는 적체량 기반 확장을 활용할 수 있다. 이 프로젝트에서 실제 적용한 것은 Lag 기반 Consumer 확장이었다.

## KEDA와 HPA를 연결한 구성

KEDA(Kubernetes Event-driven Autoscaling)는 Kafka와 같은 외부 이벤트 소스의 지표를 Kubernetes 자동 확장 체계에 연결한다. KEDA가 Kafka의 Topic과 Consumer Group 상태에서 Lag를 읽고 HPA가 이를 바탕으로 Deployment의 Replica 수를 조정하는 구조다.

![외부 HTTP 요청, Kafka backlog, KEDA HPA와 Consumer 확장 관계](../../images/queuepilot-keda-drift-recovery/lag-scaling.svg)

당시 KEDA 2.20.0을 사용했고, 실제 Consumer에 다음 기준을 적용했다.

| 설정 | 당시 값 | 역할 |
| --- | --- | --- |
| Scale Target | Consumer Deployment | 확장할 워크로드 |
| Kafka Topic / Consumer Group | 수강신청 처리 대상 | 어떤 이벤트의 Lag를 읽을지 지정 |
| 최소 / 최대 Replica | 1 / 4 | 확장 가능한 범위 제한 |
| Lag threshold | 5 | 확장 판단에 사용할 목표 적체 수준 |
| Scale-down 안정화 시간 | 60초 | 지표가 잠시 떨어졌다고 바로 축소하지 않도록 함 |

`ScaledObject`에는 확장 대상과 트리거·Replica 범위를 정의했다. `TriggerAuthentication`으로 Kafka 접속에 필요한 인증을 연결하고 실제 자격증명은 Secret으로 관리했다. HPA가 관리하는 1~4개 범위의 축소 안정화 시간은 KEDA가 0개로 축소할 때 사용하는 `cooldownPeriod`와 다른 설정이다.

Lag threshold는 전체 파티션의 적체량을 바탕으로 필요한 Consumer 수를 산정할 때 쓰는 목표값이다. 단순하게 보면 적체량이 커질수록 필요한 Replica 수도 늘지만, 최소·최대값, HPA 동작 및 Kafka 파티션 할당 조건의 영향을 받는다. 당시 신청 Topic은 12개 파티션을 사용했으므로 같은 Consumer Group의 Consumer 수를 무조건 늘린다고 처리 병렬성이 계속 증가하는 구조는 아니다.

## 자동 확장 중 노드가 한계에 도달한 문제

8월 9일에는 Kafka에 직접 적체를 만들어 Consumer가 1개에서 4개로 늘어난 뒤 1개로 복귀하는 것을 확인했다. 실제 서비스 진입 경로에서도 동일하게 동작하는지 확인하기 위해 다음 날 Kubernetes 외부에서 HTTP 부하를 발생시켰다.

하지만 앞선 외부 부하·확장 과정에서 Worker의 시스템 메모리 부족(OOM, Out of Memory)과 Kafka Broker의 Pending 상태가 나타났다. Broker 연결 지점이 비어 Consumer와 KEDA 지표에 모두 영향이 생겼다. 적체를 해결하려고 Consumer를 늘리는 과정에서 노드 용량 부족으로 기존 처리 경로까지 영향을 받는 상황이었다.

팀은 KEDA를 일시적으로 멈춰 Consumer를 1개로 유지하고, Producer와 조회 요청의 부하를 줄였다. Broker와 연결 지점을 먼저 복구한 후 Consumer의 배치와 노드 자원 구성을 보강했다.

| 조치 | 이유 |
| --- | --- |
| CPU·메모리 Request와 Limit 설정 | Scheduler가 필요한 자원을 기준으로 배치하도록 하고 과도한 사용을 제한 |
| Node Affinity + Topology Spread | 두 Worker에 Consumer가 고르게 배치되도록 제약 |
| 일부 운영 컴포넌트 재배치 | Local PV로 특정 노드에 고정된 Broker와의 자원 경합 완화 |

Topology Spread의 `maxSkew: 1`과 `DoNotSchedule` 조건은 두 Worker 사이 Consumer 수 차이를 제한했다. 자원이 충분하지 않으면 새 Pod가 Pending으로 남을 수 있지만, 한 노드에 무리하게 몰아넣는 것보다 기존 서비스 경로를 보호하는 쪽이 중요했다.

## 외부 HTTP 요청에서 1 → 4 → 1 확인

8월 10일 최종 팀 시험에서는 Kubernetes에 가입하지 않은 운영 VM에서 신청 HTTP 요청을 발생시켰다. 외부 도메인 호출이 403으로 거절됐을 때 같은 VM에서 Kong의 진입 경로로 직접 요청해 응답을 확인하고, 최종 시험은 해당 경로에서 수행했다.

동시 요청 수 50으로 총 300건을 보냈고, 모두 HTTP 200으로 수락됐다. Consumer는 4개로 늘어나 두 Worker에 2개씩 배치됐다. 나는 Grafana에서 Lag와 Replica 수, Kafka Broker 상태를 함께 확인했다. Broker는 정상 상태를 유지했고, 적체가 줄면서 HPA가 Consumer 수를 다시 1개로 낮췄다.

HTTP 200은 비동기 신청 요청이 수락됐다는 뜻이다. 신청 300건이 MariaDB에 최종 저장됐는지는 이 시험에서 확인한 범위가 아니다.

KEDA를 정상 상태로 되돌리는 과정에서 HPA Metric이 잠깐 `unknown`으로 표시된 적도 있었다. 이때 Deployment가 정상 실행 중인지 함께 확인했고, 초기화 후 지표와 Replica 수가 정상으로 돌아왔다.

자동 확장은 필요한 처리 용량을 더 요청하는 기능이고, Kubernetes가 실제로 그만큼의 자원을 제공할 수 있는지는 별개의 문제다. QueuePilot에서 Consumer 설정과 노드 배치까지 조정하게 된 이유다.

## 정상 동작하는 설정을 다시 만들 수 있도록 코드화하기

8월 13일에는 자동 확장 시험과 별도로 운영 설정의 재현성을 점검했다. 클러스터에는 KEDA 리소스가 있었지만 Git에 해당 설정을 복원할 수 있는 Manifest가 없었다. 클러스터를 다시 구축하면 앞서 검증한 확장 조건도 새로 맞춰야 하는 상태였다.

나는 실행 중인 `TriggerAuthentication`, `ScaledObject`, `NetworkPolicy`를 읽기 전용으로 확인해 하나의 Manifest로 정리했다. 인증정보 원문은 포함하지 않고 기존 Secret 참조를 유지했다. API Server의 스키마와 Admission을 확인하는 server-side dry-run을 통과했고, `kubectl diff`에서도 차이가 없었다. 이미 실행 중인 설정과 Git의 선언이 같았기 때문에 실제 리소스를 다시 적용하지 않았다.

## 참고자료

- [KEDA 2.20 - Apache Kafka Scaler](https://keda.sh/docs/2.20/scalers/apache-kafka/)
- [KEDA 2.20 - ScaledObject specification](https://keda.sh/docs/2.20/reference/scaledobject-spec/)
- [Kubernetes - Horizontal Pod Autoscaling](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/)
