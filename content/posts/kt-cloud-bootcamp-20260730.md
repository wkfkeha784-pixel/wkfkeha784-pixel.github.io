---
title: "07.30 - Helm Template과 Prometheus·Grafana·Loki·Kepler 관측"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.30"
description: "Helm 템플릿을 조건과 반복으로 구성하고 Prometheus·Grafana·Loki 및 Kepler 전력 메트릭을 연결했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 12주차"]
record_type: "daily"
study_date: "2026-07-30"
slug: "kt-cloud-bootcamp-20260730"
tags: ["Helm", "Prometheus", "Grafana", "Loki", "Kepler", "Observability"]
---

전날 Helm Chart의 기본 구조와 Release를 실습했다. 이번에는 Go Template의 조건·반복으로 환경별 매니페스트를 생성하고, Helm으로 Kubernetes 관측 환경을 설치해 메트릭과 로그, 전력 정보를 조회했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Helm Template의 조건문과 반복

Helm Template은 Chart를 렌더링할 때 실행되는 Go Template 문법을 사용한다. 값에 따라 리소스를 생성하거나 반복하게 하면 동일한 Chart로 환경별 구성을 관리할 수 있다.

| 문법 | 역할 |
| --- | --- |
| if / else | 값에 따른 조건 분기 |
| range | List 또는 Map 반복 |
| with | 현재 스코프 변경 |
| default | 비어 있는 값에 기본값 지정 |
| required | 필요한 값이 없으면 렌더링 실패 |
| ternary | 두 값 중 조건에 따른 값 선택 |

예를 들어 values.yaml의 service.enabled가 참인 경우에만 Service를 렌더링하도록 구성할 수 있다.

~~~gotemplate
{{- if .Values.service.enabled }}
apiVersion: v1
kind: Service
metadata:
  name: {{ .Release.Name }}
spec:
  selector:
    app: {{ .Release.Name }}
  ports:
    - port: {{ .Values.service.port | default 80 }}
{{- end }}
~~~

이 템플릿은 Deployment 라벨과 값이 맞는다는 전제가 필요하다. with와 range 내부에서는 dot이 가리키는 객체가 달라지므로 루트 컨텍스트를 참조할 때는 변수나 dollar 기호를 활용한다. false 또는 0도 default가 빈 값으로 판단할 수 있어 의도한 값의 의미를 확인한다.

~~~bash
helm lint ./web-chart
helm template test ./web-chart
~~~

당시 Chart를 렌더링하고 test1 및 test2 Release를 설치해 Deployment 2/2와 LoadBalancer Service를 확인했다.

## 2. Metrics Server와 Prometheus

Metrics Server는 kubelet의 리소스 사용량을 Metrics API로 제공하며 kubectl top이나 HPA에서 사용할 수 있다. Prometheus는 Exporter와 애플리케이션의 메트릭을 주기적으로 수집해 시계열로 저장하고 PromQL로 조회한다.

| 도구 | 역할 |
| --- | --- |
| kubelet·cAdvisor 계열 지표 | 노드·컨테이너의 리소스 사용 정보 |
| Metrics Server | 리소스 Metrics API 제공 |
| Node Exporter | 노드 OS 메트릭 제공 |
| kube-state-metrics | Kubernetes 객체 상태를 메트릭으로 표현 |
| Prometheus | 수집·저장·쿼리 및 규칙 평가 |
| Alertmanager | 발생한 알림의 그룹화·라우팅 |
| Grafana | 여러 데이터 소스 조회와 Dashboard |

Metrics Server를 Prometheus의 장기 저장소처럼 사용하지 않는다. HPA의 기본 리소스 메트릭과 Prometheus의 사용자 정의 메트릭을 구분한다.

## 3. kube-prometheus-stack 설치

Helm으로 monitoring Namespace에 kube-prometheus-stack을 설치했다. Prometheus Operator와 Prometheus, Alertmanager, Grafana 등의 구성요소 상태를 확인하고 Grafana Service를 LoadBalancer로 접근할 수 있도록 구성했다.

~~~bash
helm list -n monitoring
kubectl get pods,svc -n monitoring
kubectl get prometheus,servicemonitor -n monitoring
~~~

Grafana에 로그인하고 기본 Prometheus·Alertmanager Data Source와 Dashboard를 확인했다. 외부 접근용 Grafana는 인증, TLS, 네트워크 제한 및 실제 조회 권한을 고려한다. 관리자 비밀번호는 Secret에서 안전하게 관리한다.

## 4. Loki와 로그 조회

Loki는 로그를 라벨 기반으로 조회하는 저장 시스템이고, Grafana는 LogQL로 로그 데이터를 탐색할 수 있다. 당시 grafana/loki-stack으로 Loki·Promtail을 설치했다. 현재 공식 문서 기준 Promtail은 2026-03-02 지원 종료 상태이므로 신규 운영 구성에서는 Grafana Alloy 등 지원되는 수집기를 검토한다. 당시 실습 결과와 신규 운영 권장을 구분한다.

Loki Data Source에서 No labels found가 발생했다. Service DNS에 실제 포트 3100을 포함하도록 설정한 뒤 Label Browser에 라벨이 나타났다. DNS 이름이 올바르더라도 서비스 포트와 실제 경로가 맞아야 한다.

## 5. Kepler DaemonSet 배치 문제

Kepler는 컨테이너 및 노드 등의 에너지 소비량을 메트릭으로 제공하는 도구다. 실습에서는 DaemonSet으로 설치했지만 네 노드 중 세 곳에만 Pod가 배치됐다.

node1의 Taint special=only:NoSchedule과 Kepler Pod의 Toleration을 비교하여 해당 조건을 추가했다. 이후 DaemonSet Rollout에서 4개 노드에 배치가 완료됐음을 확인했다.

~~~bash
kubectl get ds -n kepler
kubectl get pods -n kepler -o wide
kubectl describe node node1
~~~

DaemonSet Desired가 노드 수보다 적을 때 단순 replica 조정부터 하지 않고 Taint·Toleration, 라벨, Affinity 등 스케줄링 조건을 확인한다.

## 6. ServiceMonitor의 두 단계 선택

Prometheus Operator에서는 ServiceMonitor를 사용해 Prometheus의 수집 대상을 정의할 수 있다. ServiceMonitor가 있다고 무조건 Prometheus가 이를 선택하는 것은 아니다.

![Kepler 메트릭 수집을 위한 Prometheus와 ServiceMonitor 및 Service의 두 단계 라벨 선택 관계](../../images/kt-cloud-bootcamp-20260730/kepler-scrape-flow.svg)

실습의 Prometheus는 release=kube-prometheus-stack 라벨을 가진 ServiceMonitor를 선택했다. 해당 ServiceMonitor는 kepler Namespace의 app.kubernetes.io/name=kepler Service를 선택하고, 이름이 http인 포트를 대상으로 /metrics를 15초 간격으로 수집하게 했다.

~~~yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: kepler
  namespace: monitoring
  labels:
    release: kube-prometheus-stack
spec:
  namespaceSelector:
    matchNames:
      - kepler
  selector:
    matchLabels:
      app.kubernetes.io/name: kepler
  endpoints:
    - port: http
      path: /metrics
      interval: 15s
~~~

ServiceMonitor의 endpoints.port는 Service의 포트 이름을 참조한다. 실습에서는 9102라는 숫자가 아니라 http였다. Prometheus의 ServiceMonitor 선택 범위와 ServiceMonitor의 대상 Namespace 선택도 서로 구분한다.

~~~bash
kubectl get servicemonitor -n monitoring kepler
kubectl get svc -n kepler kepler --show-labels
kubectl get endpointslices -n kepler -l kubernetes.io/service-name=kepler
~~~

당시 Service에 네 Endpoint가 연결됐고 Grafana에서 kepler_container_joules_total 시리즈가 조회됐다. 실제 수집 성공은 Pod Running뿐 아니라 수집 대상과 Query 결과까지 확인해야 한다.

## 7. 누적 에너지와 전력

Joule(J)은 에너지의 단위이며 Watt(W)는 초당 Joule이다. Counter는 누적되는 값이다. PromQL에서 rate()는 지정한 구간에 대해 초당 평균 증가율을 계산하고 Counter Reset을 고려한다.

~~~promql
sum by (instance) (rate(kepler_node_package_joules_total[5m]))
~~~

당시 실습에서는 Node 및 Namespace 단위로 전력 추세를 시각화했다. Namespace별 예시는 다음과 같다. 실제 메트릭 이름·라벨은 설치한 Kepler 버전과 수집 환경에 따라 확인한다.

~~~promql
sum by (container_namespace) (rate(kepler_container_joules_total[5m]))
~~~

실제 소비 전력의 측정·추정 방식은 Kepler와 하드웨어 환경에 따라 달라질 수 있다. Dashboard 값이 물리 계량기로 측정한 절대 전력과 항상 동일하다는 뜻은 아니다. 범례 중복은 Query Type Both가 Instant와 Range 결과를 함께 표시하는 경우도 확인한다.

## 8. 학습 정리

Helm은 설치 구성을 표준화하지만 운영 상태까지 자동으로 보장하지 않는다. 실제 관측에서는 DaemonSet의 배치, Service와 Endpoint, Prometheus의 수집 설정 및 Query 결과를 차례로 확인했다. 로그와 메트릭 수집을 연결하면서 서로 다른 데이터 소스의 동작 방식도 구분할 수 있었다.

참고자료 (2026-12-26 확인)

- [Helm Template Function List](https://helm.sh/docs/chart_template_guide/function_list/)
- [Kubernetes Resource metrics pipeline](https://kubernetes.io/docs/tasks/debug/debug-cluster/resource-metrics-pipeline/)
- [Prometheus Operator Design](https://prometheus-operator.dev/docs/getting-started/design/)
- [Prometheus Query Functions](https://prometheus.io/docs/prometheus/latest/querying/functions/)
- [Grafana Promtail 지원 종료 및 마이그레이션 안내](https://grafana.com/docs/loki/latest/send-data/promtail/)
