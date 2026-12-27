---
title: "07.31 - Grafana·ELK Query, StatefulSet과 Istio 기초"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.31"
description: "Grafana 장애를 복구하고 PromQL·Elasticsearch DSL을 조회했으며 StatefulSet과 Istio의 구조를 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 12주차"]
record_type: "daily"
study_date: "2026-07-31"
slug: "kt-cloud-bootcamp-20260731"
tags: ["Grafana", "Elasticsearch", "PromQL", "StatefulSet", "Istio", "Kubernetes"]
---

전날 설치한 관측 환경을 점검하다 Grafana 접속 장애를 확인했다. 이를 복구한 뒤 ELK Stack을 연결하고 인프라 메트릭과 비즈니스 데이터를 하나의 Dashboard에서 조회했다. 수업 후반에는 상태를 가진 워크로드와 서비스 간 통신을 관리하는 Kubernetes·Istio 구성을 배웠다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Grafana CrashLoopBackOff와 복구

Grafana Pod는 2/3 CrashLoopBackOff 상태였고 LoadBalancer 접속이 Timeout이었다. Service 정보만 바꾸기보다는 실패한 컨테이너의 상태, 직전 로그와 Event를 먼저 조회해야 한다.

~~~bash
kubectl get pods -n monitoring
kubectl describe pod -n monitoring "$GRAFANA_POD"
kubectl logs -n monitoring "$GRAFANA_POD" -c "$FAILED_CONTAINER" --previous
~~~

실습에서는 강사 안내에 따라 Prometheus와 Loki의 default Data Source 중복 가능성을 확인하고 관련 설정을 정리한 후 Deployment를 재시작했다. Prometheus만 default인 상태와 Grafana 로그인, 기본 Dashboard 복구를 확인했다. 장애 전 두 설정의 실제 값과 실패 컨테이너 로그가 별도로 남지 않아 중복 설정을 확정된 근본 원인으로 단정할 수는 없다.

## 2. Dashboard 영속성

재시작 이후 직접 만든 Dashboard가 사라지고 Recently deleted 목록에도 나타나지 않았다. 기본 Dashboard가 ConfigMap Provisioning으로 복원되는 것과 사용자가 UI에서 만든 Dashboard가 내부 DB에 저장되는 방식은 다르다.

| 저장 방식 | Pod 교체 시 고려 사항 |
| --- | --- |
| 컨테이너 쓰기 레이어 | 새 컨테이너 생성 시 기존 데이터 소실 가능 |
| emptyDir | Pod가 삭제되면 데이터 제거 |
| PVC | 새 Pod에서 기존 볼륨 연결 가능 |
| Dashboard Export | 별도 JSON 파일로 백업 및 복구 가능 |

당시 Dashboard 소실은 확인했지만 당시 Grafana의 정확한 볼륨 타입과 PVC 복구 결과는 추가 확인이 필요했다. 운영에서는 Persistence 구성, 데이터 저장 경로, Dashboard Export와 복원 절차를 검증한 뒤 재시작한다.

~~~bash
kubectl get pvc -n monitoring
kubectl get deploy -n monitoring
~~~

## 3. ELK Stack과 서비스 접근

Elasticsearch, Logstash, Kibana를 Kubernetes에 Deployment와 Service로 배포했다. ELK는 세 도구를 조합한 로그 처리·검색 구조를 의미한다.

| 도구 | 역할 |
| --- | --- |
| Elasticsearch | 문서 색인·검색·집계 |
| Logstash | 데이터 수신·변환·전송 |
| Kibana | Elasticsearch 데이터 조회와 시각화 |

당시 Elasticsearch와 Kibana의 LoadBalancer 접근을 확인했고 Logstash는 ClusterIP와 TCP 5044로 구성했다. Kibana의 초기 server is not ready yet 화면을 지나 정상 UI가 표시됐으며, Sample Ecommerce Index를 생성한 후 _search 응답 200 OK를 확인했다. Logstash에 실제 JSON을 전송해서 Index가 생성되는 전체 입력 과정은 당일 검증되지 않았다.

Grafana와 Elasticsearch의 Namespace가 다른 경우 Service DNS에 Namespace를 포함해서 연결할 수 있다. Elasticsearch의 데이터는 실습에서 emptyDir에 저장했으므로 Pod 교체 시 유실될 수 있고 운영에서는 데이터 볼륨과 복제, Snapshot 정책을 검증해야 한다.

## 4. 하나의 Dashboard, 여러 Query 언어

![Prometheus와 Loki, Elasticsearch의 독립된 데이터 및 쿼리 경로를 Grafana Dashboard에서 결합하는 구조](../../images/kt-cloud-bootcamp-20260731/grafana-datasources.svg)

Grafana는 여러 데이터 소스의 결과를 하나의 화면에 배치할 수 있다. 하지만 각 데이터 소스가 사용하는 Query 언어와 의미가 하나로 통합되는 것은 아니다.

| 데이터 소스 | 주요 조회 방식 | 실습 활용 |
| --- | --- | --- |
| Prometheus | PromQL | CPU·Memory·Pod 메트릭 |
| Loki | LogQL | 로그 라벨 및 내용 조회 |
| Elasticsearch | Lucene / Query DSL 등 | Ecommerce 데이터 검색·집계 |

## 5. PromQL Counter와 Gauge

node_cpu_seconds_total은 CPU가 각 모드에서 사용한 누적 시간 Counter다. CPU 사용률을 계산하려면 일정 범위의 증가율을 구하고 idle 비율을 전체에서 빼는 방법을 사용할 수 있다.

~~~promql
100 * (1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m])))
~~~

rate()는 범위 안의 Counter 증가 속도, irate()는 최근 두 표본의 순간 증가 속도, increase()는 해당 범위의 증가량을 나타낸다. CPU 코어별 idle 값을 평균하는 예시이므로 메트릭의 단위와 instance·cpu 라벨을 확인한다.

메모리는 현재 값을 나타내는 Gauge를 활용한다. 총 메모리와 사용 가능한 메모리를 비교한다.

~~~promql
100 * (1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)
~~~

실습에서는 node-exporter Target 네 개가 up=1인 것을 확인했고 CPU 및 Memory Time Series, Pod Memory Gauge를 만들었다. Byte를 MiB/GiB로 표현할 때 각각 1024의 제곱·세제곱 단위로 변환하거나 Grafana의 단위 설정을 활용한다.

## 6. Elasticsearch Mapping과 Query DSL

Mapping은 필드의 자료형과 검색·색인 동작을 결정한다. text는 분석기를 통한 전문 검색, keyword는 정확한 값 일치·집계에 적합한 경우가 많다. 숫자와 날짜에는 범위·통계 집계를 활용한다.

| Query 또는 Aggregation | 사용 목적 |
| --- | --- |
| match | 분석된 텍스트 검색 |
| term | 정확한 색인 값 일치 |
| range | 숫자·날짜 범위 |
| bool | 조건 결합 |
| terms | 값별 버킷 집계 |
| sum / avg | 수치 합계 및 평균 |
| date_histogram | 날짜 구간별 집계 |

다음은 성별 주문 건수를 확인하는 집계 예시다. 실제 Index Mapping에서 집계 가능한 필드인지 확인한다.

~~~json
{
  "size": 0,
  "aggs": {
    "gender_count": {
      "terms": { "field": "customer_gender" }
    }
  }
}
~~~

당시 Grafana에서 Ecommerce Index의 성별 주문 건수와 요일별 taxful_total_price 합계를 비교했다. 문서 수와 매출액 합계는 서로 다른 지표다. Time Field를 order_date로 지정하고 Dashboard의 시간 범위가 달라지면 집계 대상 문서도 바뀌는 것을 확인했다.

Dashboard Share externally는 Backup 기능이 아니다. 링크를 아는 사람이 접근할 수 있는 설정을 활성화하면 필요 없을 때 권한을 철회해야 한다. 당일 공유 해제 완료 여부는 확인되지 않았다.

## 7. Deployment와 StatefulSet

Deployment의 Replica는 일반적으로 서로 교체 가능한 인스턴스다. StatefulSet은 일관된 Pod 이름(Ordinal), 네트워크 Identity 및 Pod별 스토리지 연결이 필요한 워크로드를 관리한다.

| Controller | 주요 목적 |
| --- | --- |
| Deployment | 교체 가능한 Replica와 무상태 서비스 |
| StatefulSet | 안정적인 Pod Identity 및 저장소 연결 |
| Job | 완료될 때까지 작업 실행 |
| CronJob | 일정에 따라 Job 생성 |

Headless Service는 clusterIP: None으로 대표 가상 IP를 할당하지 않는 Service다. StatefulSet에서 serviceName으로 Headless Service를 지정하면 개별 Pod의 안정적 DNS 이름을 사용하는 구조를 구성할 수 있다. 명칭이 안정적이라고 데이터 복제나 장애 조치가 자동으로 구성되는 것은 아니다.

~~~yaml
apiVersion: v1
kind: Service
metadata:
  name: db-members
spec:
  clusterIP: None
  selector:
    app: db
  ports:
    - port: 3306
~~~

StatefulSet의 Pod 라벨과 Service selector가 일치해야 하고 실제 애플리케이션에 적합한 복제·백업 방식이 필요하다. 당일은 Workload 유형과 구성 관계를 학습한 단계다.

## 8. Service Mesh와 Istio

MSA(Microservices Architecture)에서는 여러 서비스 간 통신이 늘면서 라우팅, 서비스 인증, 장애 관측이 복잡해진다. Service Mesh는 이러한 기능을 애플리케이션 코드와 분리해 통신 계층에서 관리할 수 있는 구조다.

| 구성 | 역할 |
| --- | --- |
| Envoy | Data Plane에서 실제 네트워크 트래픽 처리 |
| istiod | Control Plane에서 정책·프록시 설정 관리 |
| Ingress / Egress Gateway | Mesh 외부와의 진입·출구 경로 |
| Kiali | 서비스 토폴로지 관찰 |
| Jaeger | 분산 트레이스 조사 |

수업의 Sidecar 방식에서는 애플리케이션 Pod에 Envoy Proxy를 함께 배치하는 구성을 학습했다. Istio는 Kubernetes의 스케줄링·저장소·Service를 대신하는 것이 아니라 서비스 통신을 보완한다. 설치 시 리소스 비용, 프록시 처리 지연, 운영 복잡성도 고려해야 한다. 모든 서비스에 Mesh를 적용하는 것이 항상 최선은 아니다.

## 9. 설치 예고와 남은 검증

Istio 설치 절차는 버전 호환성 검토, istioctl 사전 점검, 설치 Profile 결정, istio-system 리소스 확인, Sidecar 주입 및 통신 검증 순서로 학습했다. 실제 설치나 Sidecar 2/2, 트래픽 분배, Kiali·Jaeger 검증은 아직 수행하지 않았다.

이번 주의 관측 실습은 Grafana의 실제 접속과 Query 결과까지 확인했다. 남은 것은 Dashboard와 Elasticsearch 데이터의 영속성, Logstash 실제 입력 경로, 외부 Dashboard 공유 철회 여부와 Istio 실습이다.

참고자료 (2026-12-26 확인)

- [Prometheus Query Functions](https://prometheus.io/docs/prometheus/latest/querying/functions/)
- [Elasticsearch Query DSL](https://www.elastic.co/docs/explore-analyze/query-filter/languages/querydsl)
- [Grafana Elasticsearch Data Source](https://grafana.com/docs/grafana/latest/datasources/elasticsearch/)
- [Kubernetes StatefulSets](https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/)
- [Istio Architecture](https://istio.io/latest/docs/ops/deployment/architecture/)
