---
title: "07.15 - Blue/Green 배포와 Argo CD GitOps"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.15"
description: "Service selector 전환, Argo CD의 Git 변경 동기화와 Kong Ingress Controller 설치 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 10주차"]
record_type: "daily"
study_date: "2026-07-15"
slug: "kt-cloud-bootcamp-20260715"
tags: ["Kubernetes", "Blue/Green", "GitOps", "Argo CD", "Kong", "Helm"]
---

배포할 때 기존 서비스를 어떻게 유지하면서 새 버전으로 트래픽을 전환할 수 있을까? Blue/Green 배포를 Service의 selector로 구현하고, Git의 변경사항이 Argo CD를 거쳐 클러스터에 반영되는 흐름을 확인했다. 마지막에는 여러 서비스의 외부 접근을 하나의 진입점에서 관리하기 위해 Kong을 설치했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Blue/Green 배포

Blue/Green은 기존 버전(Blue)과 새 버전(Green)을 각각 유지하고 검증 후 트래픽을 전환하는 배포 방식이다. 이번 수업에서는 두 Deployment를 구분하는 Pod 라벨로 `color: blue`, `color: green`을 사용했다. Service는 두 버전 중 selector와 일치하는 Pod를 대상으로 한다.

![Service selector를 변경하여 Blue에서 Green으로 전환하고 Git을 통해 배포를 관리하는 구조](../../images/kt-cloud-bootcamp-20260715/bluegreen-gitops.svg)

| 방식 | 전환 | 주요 고려 사항 |
| --- | --- | --- |
| Blue/Green | 진입점의 대상을 변경 | 두 환경의 자원 비용, 데이터 호환성 |
| RollingUpdate | Pod를 순차 교체 | 두 버전 공존, readiness, 교체 속도 |
| Canary | 일부 트래픽부터 새 버전에 전달 | 트래픽 분배 제어, 관측과 중단 기준 |

Blue/Green은 Service selector만으로 전환을 설명할 수 있지만 무중단을 자동으로 보장하지는 않는다. 새 Pod가 Ready인지, EndpointSlice에 대상이 추가됐는지, 외부 요청이 정상 처리되는지 확인해야 한다. 기존 연결도 즉시 모두 끊어지거나 새 버전으로 이동하는 것은 아니다.

## 2. Service와 Pod의 라벨 관계

실습의 Service 핵심 설정을 단순화하면 다음과 같다. Deployment의 `spec.selector.matchLabels`와 Pod 템플릿의 라벨도 서로 일치해야 한다.

~~~yaml
apiVersion: v1
kind: Service
metadata:
  name: ktcloud-lb
spec:
  type: LoadBalancer
  selector:
    color: blue
  ports:
    - port: 80
      targetPort: 80
~~~

`port`는 Service가 수신하는 포트, `targetPort`는 Pod의 목적지 포트다. 외부 IP 할당은 MetalLB 또는 클라우드 LoadBalancer 구현 등 환경에 따라 달라진다. Service 자체가 외부 로드밸런서를 직접 구현하는 것은 아니다.

관리 노드에서 당시 구성 파일을 적용하고 selector 및 백엔드를 확인한다.

~~~bash
kubectl apply -f bluegreen.yaml
kubectl get pod,deploy,svc
kubectl get pod --show-labels
kubectl describe svc ktcloud-lb
kubectl get endpointslices -l kubernetes.io/service-name=ktcloud-lb
~~~

당시에는 `kubectl get endpoints`도 사용했다. 현재는 EndpointSlice를 조회하는 방식으로 같은 서비스의 백엔드 주소와 준비 상태를 확인할 수 있다.

Green의 준비 상태를 확인한 뒤 YAML의 selector를 `color: green`으로 바꾸어 재적용한다. 문제가 발생하면 Blue가 정상적으로 유지되어 있는지 확인한 뒤 selector를 원복한다. GitOps로 관리하기 시작한 뒤에는 Git의 원본도 같이 수정해야 한다. 데이터베이스 스키마가 이전 버전과 호환되지 않는 변경은 트래픽만 되돌려도 해결되지 않는다.

## 3. GitOps와 Argo CD

GitOps는 선언형 설정을 Git에서 관리하고, 그 설정과 실제 시스템 상태를 비교하여 차이를 조정하는 운영 방식이다. 개발자가 클러스터에 직접 접속해 변경하는 대신 리뷰 가능한 커밋을 남기고 변경을 적용하는 구조다.

Argo CD는 Kubernetes용 지속적 배포(CD, Continuous Delivery) 도구다. 저장소에 정의된 리소스를 읽고 대상 클러스터의 상태와 비교하며 동기화를 수행한다. 애플리케이션 바이너리를 직접 빌드하는 CI 도구와는 역할이 다르다.

| 구성 | 역할 |
| --- | --- |
| API Server | UI, CLI 요청 및 인증 |
| Repository Server | Git/Helm 등의 설정으로 배포 매니페스트 생성 |
| Application Controller | 목표 상태와 실제 상태 비교, 동기화 수행 |
| Git 저장소 | 배포 설정과 변경 이력 |

## 4. Argo CD 설치와 접근

당시 설치 매니페스트를 관리 노드에서 준비하고 다음 순서로 적용했다. 설치 파일은 클러스터 버전과 호환되는 릴리스로 고정하는 것이 좋다.

~~~bash
kubectl create namespace argocd
kubectl apply --server-side -f install.yaml
kubectl get pod,svc -n argocd
~~~

실습에서는 argocd-server Service를 LoadBalancer로 변경해 UI에 접근했다. 운영 환경에서는 관리 UI를 무분별하게 외부에 노출하지 않고 RBAC, TLS, 접근 네트워크와 인증 정책을 함께 설계한다. 초기 관리자 비밀번호는 Secret으로 조회할 수 있으나 학습기록에 값을 남기지 않는다.

## 5. Application 선언과 동기화

Application은 어느 저장소의 어느 경로를 어느 클러스터와 네임스페이스에 배포할 것인지 정의하는 Argo CD 리소스다. 다음은 당시 수업의 master 브랜치 예시에서 개인 저장소 주소를 예시 주소로 대체한 구성이다.

~~~yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: bluegreen
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/example-org/example-config.git
    targetRevision: master
    path: ./
  destination:
    server: https://kubernetes.default.svc
    namespace: default
~~~

실제 적용 시 자신의 저장소 URL과 브랜치, 경로를 확인한다. 자동 동기화 설정을 생략한 이 예시는 수동 동기화 흐름을 설명한다.

| 상태 | 의미 |
| --- | --- |
| Healthy | 리소스가 정상적으로 동작한다고 평가 |
| Synced | 목표 매니페스트와 Live 상태가 일치 |
| OutOfSync | 배포 구성이 목표 상태와 다름 |

Healthy이면서 OutOfSync인 경우가 가능하다. 기존 3개 Pod가 정상적으로 서비스하는 상태에서 Git에 replica 5개가 선언되었다면 아직 새 설정이 반영되지 않은 것이다.

## 6. Git 변경 후 Manual Sync 실습

수업에서는 Green Deployment의 replica 값을 3에서 5로 변경하고 GitHub에 올렸다. Argo CD가 차이를 감지해 OutOfSync를 표시했다. 수동으로 Sync한 후 Green Pod가 5개로 늘고 Healthy / Synced가 된 것을 확인했다.

~~~bash
kubectl get deploy
kubectl get pod -l color=green
~~~

직접 `kubectl edit`로 수정하면 Git의 상태와 다른 구성 드리프트(drift)가 생길 수 있다. 동기화 방식에 따라 Argo CD가 차이를 표시하거나 Git의 설정으로 되돌린다. 운영 중 긴급 조치 후에는 Git에도 변경 이력을 반영해야 한다.

## 7. 동기화 옵션에서 주의할 점

| 옵션 | 적용 효과 |
| --- | --- |
| Prune | Git의 목표 상태에서 제거된 관리 리소스 삭제 |
| Self Heal | 실제 상태의 드리프트를 자동 동기화로 교정 |
| Dry Run | 실제 변경 없이 적용 가능 여부 확인 |
| Apply Out of Sync Only | 차이가 있는 리소스 중심으로 적용 |
| Server-Side Apply | API 서버에서 필드 소유권을 관리하며 적용 |
| CreateNamespace | 대상 네임스페이스가 없으면 생성 |
| Prune Last | 삭제를 동기화의 마지막 단계에 처리 |

자동 동기화, 자동 Prune, Self Heal은 별도의 의사결정이다. 특히 삭제가 가능한 Prune이나 강제 교체 계열 옵션은 영향 범위와 복구 방법을 확인한 후 사용한다. Application 삭제 시 관리 리소스를 함께 삭제할지 여부도 구분해야 한다. 이번 실습에서 확인한 것은 수동 동기화이며 각 옵션을 모두 실행한 것은 아니다.

## 8. Ingress와 Kong의 역할

Ingress는 HTTP(S) 요청의 Host와 Path 조건을 기반으로 Kubernetes Service로 연결하는 규칙을 정의한다. Ingress Controller는 이 규칙을 읽고 실제 프록시를 구성한다. Kong Ingress Controller는 Kubernetes 리소스를 Kong Gateway의 라우팅 설정으로 변환한다. 외부 요청을 실제로 처리하는 Gateway와 그 설정을 조정하는 Controller의 역할을 구분한다.

서비스마다 외부 IP를 별도로 할당하는 방식에 비해 공통 진입점에서 도메인·경로·TLS 정책을 관리하기 쉽다. Ingress API는 유지되지만 기능 확장에는 Gateway API도 고려할 수 있다.

## 9. Helm으로 Kong 설치

실습 중 차트 저장소 미등록으로 `repo kong not found`가 발생했다. 저장소를 추가하고 인덱스를 갱신한 뒤 차트를 내려받았다.

~~~bash
helm repo add kong https://charts.konghq.com
helm repo update
helm repo list
helm pull kong/kong --untar
~~~

당시 values 파일의 핵심은 프록시 Service를 LoadBalancer로 설정하는 것이었다. chart 버전마다 values 구조가 다를 수 있어 실제 설치 버전의 `helm show values` 결과를 먼저 확인한다.

~~~yaml
proxy:
  type: LoadBalancer
~~~

~~~bash
helm install kong kong/kong -n kong --create-namespace -f values.yml
helm list -n kong
kubectl get pod,svc -n kong
~~~

| 오류 | 확인 및 대응 |
| --- | --- |
| unknown shorthand flag | 숫자 0과 영문 O, 단일·이중 하이픈 확인 |
| repo kong not found | helm repo add / update |
| Unsupported value: LoadBalencer | 정확한 Service type은 LoadBalancer |
| cannot reuse a name that is still in use | 기존 release 상태와 리소스 조회 후 업그레이드 또는 정리 여부 결정 |

설치 실패 후 이름을 재사용하기 위해 기존 release를 제거하는 경우에도 어떤 리소스가 삭제되는지 먼저 확인한다. 당시 Kong proxy가 LoadBalancer, Manager가 NodePort로 구성된 상태를 확인했다. 실제 Host/Path 라우팅은 다음 학습일에 진행했다.

## 10. 학습 정리

Blue/Green에서 전환하는 것은 Service의 대상이고, GitOps에서 관리하는 것은 클러스터의 목표 상태다. Ingress는 외부 요청이 어느 Service에 도착해야 하는지를 제어한다. 세 가지를 조합하면 배포 버전, 설정 변경, 외부 진입점을 분리해 관리할 수 있다.

참고자료 (2026-12-26 확인)

- [Kubernetes EndpointSlices](https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/)
- [Argo CD Sync Options](https://argo-cd.readthedocs.io/en/stable/user-guide/sync-options/)
- [Argo CD Automated Sync Policy](https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/)
- [Kubernetes Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/)
- [Kong Ingress Controller](https://developer.konghq.com/kubernetes-ingress-controller/)
