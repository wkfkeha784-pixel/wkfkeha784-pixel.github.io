---
title: "07.13 - HPA와 KEDA 이벤트 기반 자동 확장"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.13"
description: "Metrics Server와 ApacheBench로 HPA 확장을 실습하고 Helm으로 KEDA를 설치해 Cron·CPU 기반 확장 조건을 구성한 기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 10주차"]
record_type: "daily"
study_date: "2026-07-13"
slug: "kt-cloud-bootcamp-20260713"
tags: ["Kubernetes", "HPA", "KEDA", "Helm", "Metrics Server", "ApacheBench"]
---

지난 수업에서 Deployment를 이용해 Pod의 개수를 유지하고 Service로 외부 접근 경로를 구성했다. 이번에는 부하에 따라 그 개수를 자동으로 조절하는 HPA를 실습하고, CPU 이외의 업무량 신호를 사용할 수 있는 KEDA를 배웠다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 자동 확장과 자원 메트릭

HPA(Horizontal Pod Autoscaler)는 Deployment와 같은 확장 가능한 워크로드의 replica 수를 조정한다. 개수를 늘리거나 줄이는 수평 확장(Scale Out/In)과 개체별 CPU·메모리를 조정하는 수직 확장(Scale Up/Down)은 서로 다른 방식이다.

Metrics Server는 kubelet에서 CPU·메모리 사용량을 수집해 Resource Metrics API로 제공한다. HPA와 kubectl top이 이를 사용할 수 있다. 장기 보관이나 상세 애플리케이션 메트릭 수집을 목적으로 하는 Prometheus 등과 역할이 다르다.

~~~bash
kubectl get apiservice v1beta1.metrics.k8s.io
kubectl get pods -n kube-system
kubectl top node
kubectl top pod
~~~

APIService의 Available 상태, Metrics Server Pod와 실제 메트릭 출력을 함께 확인한다. 로컬 실습에서 인증서 오류를 우회할 수 있지만, 운영에서는 kubelet 서버 인증서와 신뢰 경로를 올바르게 설정해야 한다.

## 2. CPU 요청량과 HPA 계산

실습의 자원 설정 예시는 다음과 같다. 이 블록은 Deployment의 Pod 템플릿 내 컨테이너에 들어간다.

~~~yaml
resources:
  requests:
    cpu: "250m"
    memory: "32Mi"
  limits:
    cpu: "500m"
    memory: "64Mi"
~~~

250m(millicpu)는 CPU 0.25에 해당한다. request는 스케줄러가 배치 여부를 판단할 때 쓰이는 요구량이고, limit은 컨테이너에 설정하는 사용 상한이다.

목표 CPU utilization이 40%인 경우, 위 컨테이너의 100m 사용량이 요청량의 40%다. 목표는 노드 전체 CPU의 비율이 아니다. 일반적으로 관련 컨테이너에 CPU request가 없으면 Pod의 사용률을 계산할 수 없다.

기본 계산은 다음과 같다.

~~~text
desiredReplicas = ceil(currentReplicas × currentMetric / targetMetric)
~~~

설명용으로 현재 Pod 3개, 평균 사용률 80%, 목표 40%라면 기본 계산은 6개다. 실제 HPA는 최소·최대 범위, 누락 메트릭, 준비 상태, 허용 오차와 scaling policy를 고려한다.

## 3. HPA 생성과 관찰

당시 ktdeploy의 HPA 설정은 목표 40%, 최소 3개, 최대 10개였다. 동일한 대상을 두 방식으로 중복 생성하지 않는다.

~~~yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: myapp
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: ktdeploy
  minReplicas: 3
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 40
~~~

~~~bash
kubectl get hpa
kubectl describe hpa
kubectl get deployment ktdeploy
kubectl get pod -w
~~~

| HPA 표시 | 의미 |
| --- | --- |
| REFERENCE | 확장 대상 |
| TARGETS | 현재 메트릭과 목표 |
| MINPODS / MAXPODS | 복제 수 범위 |
| REPLICAS | 현재 복제 수 |

HPA가 Pod를 직접 생성하는 것은 아니다. 대상 Deployment의 scale 값을 수정하면 Deployment와 ReplicaSet Controller가 실제 Pod 수를 맞춘다. Service는 selector에 맞는 준비된 Endpoint로 트래픽을 전달한다.

## 4. ApacheBench 부하 실습

ApacheBench(ab)는 HTTP 요청을 만들어 응답 특성과 처리량을 측정하는 도구다. Ubuntu 계열에서는 apache2-utils 패키지에 포함된다. 실습에서는 동시 요청 수 200, 요청 수 인자 100000, 최대 시간 60초를 사용했다. 요청 수와 제한 시간 옵션의 조합은 설치 버전의 도움말을 확인하며, 실제 완료 요청 수는 결과에서 확인해야 한다.

~~~text
ab -c 200 -n 100000 -t 60 http://<승인된-격리-실습-Service>/
~~~

실행하려면 직접 관리하는 격리된 테스트 대상에 한해 소규모 부하부터 확인하고 영향 범위를 제한한다.

~~~bash
watch -n 2 'kubectl get hpa; echo; kubectl get pod'
kubectl top pod
~~~

부하를 발생시킨 뒤 CPU 사용률이 높아지며 Pod가 Scale Out되는 흐름을 확인했다. 최대 10개는 구성 상한이며, 정확히 10개까지 도달했다는 수치나 응답 시간·실패율은 별도 실측 기록 없이 확정하지 않는다. 부하가 줄어든 후에는 안정화 정책과 메트릭 수집 주기가 영향을 주므로 즉각 축소된다고 볼 수 없다.

## 5. HPA만으로 부족한 상황과 KEDA

큐 기반 애플리케이션에서는 CPU가 낮더라도 처리되지 않은 메시지가 쌓일 수 있다. 특정 행사 시간에 미리 처리 용량을 확보해야 하는 경우에도 CPU가 오른 뒤 대응하는 것만으로는 부족할 수 있다.

KEDA(Kubernetes Event-Driven Autoscaling)는 이러한 이벤트와 외부 메트릭을 워크로드 확장에 연결하는 애드온이다.

![KEDA의 이벤트 경로와 기존 CPU 메트릭이 HPA에 연결되고 Deployment와 ReplicaSet이 Pod 수를 조절하는 흐름](../../images/kt-cloud-bootcamp-20260713/keda-scale-flow.svg)

| 확장 신호 | 적용 예시 |
| --- | --- |
| CPU | request 대비 사용률 |
| Kafka lag | Consumer Group의 처리 대기량 |
| SQS·RabbitMQ | 대기 메시지 수 |
| Prometheus | 요청률 또는 업무 지표 |
| Cron | 특정 시간대의 선제 확장 |

KEDA Operator는 ScaledObject를 감시해 HPA를 설정하고 관리한다. 외부 메트릭은 KEDA 메트릭 API를 통해 제공되고 CPU 리소스 메트릭은 일반적으로 Metrics Server를 이용한다. 0과 1 사이의 활성화는 KEDA가 담당하고, 1개 이상에서 일반적인 확장 조정은 HPA를 이용한다. Scale-to-zero 가능 여부는 Trigger 종류와 설정에 따라 다르다.

## 6. Helm으로 KEDA 설치

Helm은 Kubernetes 리소스를 Chart 단위로 패키징하고 설치·업그레이드할 수 있게 한다.

| 용어 | 의미 | 실습 |
| --- | --- | --- |
| Repository | Chart 저장소 | kedacore |
| Chart | 배포 패키지 | keda |
| Release | 설치 인스턴스 | keda |
| Namespace | 배포 위치 | keda |

당시 Helm을 설치한 뒤 다음 명령으로 Chart를 조회하고 KEDA를 구성했다. 신규 환경에서는 설치된 Kubernetes와 호환되는 Chart 버전을 먼저 확인하고, 검증한 버전을 명시한다.

~~~bash
helm repo add kedacore https://kedacore.github.io/charts
helm repo update
helm search repo kedacore
helm show values kedacore/keda
~~~

설치에 사용한 명령은 아래와 같다. 버전은 수업 원본에 고정되어 있지 않다.

~~~bash
helm install keda kedacore/keda --namespace keda --create-namespace
kubectl get pod -n keda
helm list -n keda
~~~

Operator, Metrics API Server, Admission Webhook이 설치 대상이다. Pod의 Running/Ready, Helm Release 상태, CRD 존재 여부를 확인한다. Running 여부만으로 Trigger가 올바르게 동작한다고 단정할 수 없다.

## 7. Cron과 CPU Trigger로 ScaledObject 구성

기존 수동 HPA와 KEDA가 같은 워크로드의 replica 수를 경쟁적으로 조절하지 않도록 관리 주체를 하나로 정해야 한다.

수업의 Cron 설정은 매시간 13분부터 25분까지 5개 Pod를 요구하도록 구성했다. 화면의 최대 replica 수는 10이었지만, 요청 범위를 최대 5개로 맞추는 설명용 예시는 아래와 같다.

~~~yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: cron-scaler
  namespace: default
spec:
  scaleTargetRef:
    name: ktdeploy
  pollingInterval: 15
  cooldownPeriod: 300
  minReplicaCount: 1
  maxReplicaCount: 5
  triggers:
    - type: cron
      metadata:
        timezone: "Asia/Seoul"
        start: "13 * * * *"
        end: "25 * * * *"
        desiredReplicas: "5"
    - type: cpu
      metricType: Utilization
      metadata:
        value: "40"
~~~

| 필드 | 역할 |
| --- | --- |
| scaleTargetRef | 대상 워크로드 |
| pollingInterval | KEDA의 Trigger 확인 간격 |
| minReplicaCount / maxReplicaCount | 확장 범위 |
| desiredReplicas | Cron 활성 시간의 동적 최소 요구량 |
| cooldownPeriod | Trigger 비활성 후 0으로 축소하기 전 대기 |
| CPU value | 평균 목표 사용률 |

Cron 시간에는 CPU가 낮아도 5개를 요구한다. 여러 메트릭이 있으면 HPA는 계산된 요구 replica 수 중 가장 큰 값을 선택한다. 따라서 상한이 10이라면 Cron의 5개를 넘어설 수 있다.

중요한 차이는 cooldownPeriod가 0으로 축소하는 경우에 적용된다는 점이다. 이 예시는 최소 1개이므로 5개에서 1개로 돌아가는 과정은 주로 HPA의 scale-down 안정화 정책과 메트릭 상태에 영향을 받는다. 종료 시각 직후 정확히 1개가 되거나 300초 후 반드시 1개가 된다고 단정할 수 없다.

## 8. 적용 후 상태 검증과 복구

~~~bash
kubectl apply -f keda-object.yaml
kubectl get scaledobject
kubectl describe scaledobject cron-scaler
kubectl get hpa
kubectl get deploy ktdeploy
kubectl get pod -w
~~~

검증은 ScaledObject의 Ready·Active 상태, 자동 생성된 HPA의 대상과 메트릭, 실제 Pod 수를 순서대로 확인한다. Cron 활성·비활성 시각 및 CPU 부하를 따로 기록하면 원인을 구분할 수 있다.

수업에서는 Cron 및 CPU Trigger 구성을 학습했다. 시간대별 Pod 수 변화와 축소의 정확한 소요 시간은 별도의 실측 로그가 없어 성공값으로 제시하지 않는다.

| 증상 | 우선 확인 |
| --- | --- |
| HPA TARGETS unknown | Metrics API, CPU requests, 준비 상태 |
| ScaledObject Ready=False | 대상 이름·Namespace·Trigger 설정 |
| 시간대 불일치 | timezone 및 cron 표현식 |
| replica가 기대값과 다름 | 기존 HPA 중복, 최소·최대, 메트릭 오류 |
| 확장했지만 Pending | 스케줄러 Event와 Node 용량 |

실습 리소스의 제거 전에는 대상과 영향 범위를 확인한다. ScaledObject를 삭제해도 현재 replica가 원래 값으로 자동 복원되지 않을 수 있으므로, 관리 주체가 더 이상 남아 있지 않은지 확인한 후 원래 복제 수를 명시적으로 복원한다.

## 9. 다음 수업 연결: GitOps와 배포 전략

이날은 자동 확장에서 배포 자동화로 이어지는 개념을 예고했다. Argo CD로 Git의 선언 상태와 실제 클러스터 상태를 비교·동기화하는 작업, 배포 전략, Ingress를 다음 실습에서 다룰 예정이다.

| 전략 | 특징 |
| --- | --- |
| Recreate | 기존 버전 종료 후 새 버전 생성 |
| RollingUpdate | 점진적 교체, 동시 버전 호환 필요 |
| Blue/Green | 두 환경 준비 후 트래픽 전환 |
| Canary | 일부 트래픽에서 새 버전 검증 |

Ingress는 HTTP(S)의 Host·Path 기반 라우팅 규칙을 표현하는 객체이며 실제 처리를 위해 Controller가 필요하다. 이 개념은 다음 학습일의 실습 내용과 구분한다.

## 참고자료

- [Horizontal Pod Autoscaling](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/)
- [ApacheBench](https://httpd.apache.org/docs/2.4/programs/ab.html)
- [Using Helm](https://helm.sh/docs/intro/using_helm/)
- [KEDA ScaledObject specification](https://keda.sh/docs/2.21/reference/scaledobject-spec/)
- [KEDA Cron scaler](https://keda.sh/docs/2.21/scalers/cron/)
