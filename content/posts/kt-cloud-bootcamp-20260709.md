---
title: "07.09 - Kubernetes Deployment, 롤링 업데이트와 NodePort"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.09"
description: "Metrics API 장애 해결, Namespace와 exec, Deployment의 복제·업데이트·롤백 및 NodePort 접속 실습을 정리했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 9주차"]
record_type: "daily"
study_date: "2026-07-09"
slug: "kt-cloud-bootcamp-20260709"
tags: ["Kubernetes", "Deployment", "ReplicaSet", "Service", "Metrics Server"]
---

단독 Pod를 만들고 삭제했던 전날과 달리, 오늘은 복제된 Pod를 Deployment로 관리하고 Service를 통해 접근하는 과정을 실습했다. 수업 초반에는 클러스터 시각화 도구에서 메트릭이 조회되지 않는 문제부터 해결했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. kube-ops-view와 Metrics API 장애

kube-ops-view는 노드와 Pod의 배치를 시각화하는 도구다. 실습에서는 Docker 컨테이너로 실행하고 kubectl proxy를 통해 Kubernetes API에 접근했다.

~~~text
Failed to query node metrics localhost:8001: 404 Not Found
Failed to query pod metrics for cluster localhost:8001: 404 Not Found
~~~

8001은 API 프록시, 8080은 웹 UI 포트다. UI 컨테이너가 실행 중이어도 메트릭 API가 제공되지 않으면 CPU·메모리 정보는 표시되지 않는다.

~~~bash
kubectl get apiservice | grep metrics
kubectl top node
kubectl top pod -A
kubectl get pods -n kube-system | grep metrics
~~~

top 명령에서 Metrics API not available 오류가 났고 metrics-server Pod도 없었다. Metrics Server는 kubelet이 제공하는 자원 사용량을 수집하여 API aggregation 계층을 통해 노출한다. 장기간 메트릭 저장이나 범용 모니터링 시스템을 대신하는 것은 아니다.

## 2. 설치 이후 인증서 오류

실습에서는 Metrics Server의 릴리스 Manifest를 적용했다. 처음에는 Pod가 ContainerCreating, APIService가 False(MissingEndpoints)였으므로 리소스 생성 자체만으로 성공을 판단할 수 없었다. 새로운 환경에서는 클러스터 버전과 호환되는 릴리스를 지정해 검토한 후 설치해야 한다.

~~~bash
kubectl get deployment metrics-server -n kube-system
kubectl logs -n kube-system deploy/metrics-server
kubectl get apiservice v1beta1.metrics.k8s.io
~~~

로그에서 kubelet 인증서에 접속 IP에 해당하는 SAN(Subject Alternative Name, 인증서의 대체 이름)이 없다는 x509 검증 오류를 확인했다. 당시에는 격리된 실습 환경에서 Metrics Server 인수에 `--kubelet-insecure-tls`를 추가했다. 이 옵션은 kubelet 서버 인증서 검증을 생략하는 테스트용 우회이지 운영 해결책이 아니다.

운영에서는 신뢰 가능한 CA가 발급한 kubelet serving certificate에 실제 접속 주소를 포함하고 Metrics Server가 이를 검증하도록 구성해야 한다. API Server와 Metrics Server 사이의 별도 TLS 신뢰 관계도 점검한다.

~~~bash
kubectl rollout status deployment metrics-server -n kube-system
kubectl get apiservice v1beta1.metrics.k8s.io
kubectl top node
kubectl top pod -A
~~~

변경 이후 Metrics Server가 1/1 Running, APIService가 True가 됐고 노드와 Pod의 자원 사용량이 출력됐다. kube-ops-view에서도 네 노드를 확인했다.

웹 화면의 연결 거부는 별도 원인이었다. 대화형 컨테이너를 종료하자 8080의 listener가 사라진 것이다. 백그라운드 실행으로 화면을 다시 확인했다. API 프록시를 모든 인터페이스에 공개하거나 호스트 제한을 풀면 클러스터 권한이 노출될 수 있으므로 운영에서는 loopback 접근과 인증·권한 통제를 유지한다.

## 3. Namespace와 Pod를 한 파일로 생성

Metrics Server 설치 이후 api-resources에서 pods라는 이름이 두 번 나타났다. 하나는 코어 API의 Pod, 하나는 metrics.k8s.io/v1beta1의 PodMetrics였다.

실습용 test_ns_pod.yml에는 두 리소스를 YAML 문서 구분자(---)로 연결했다.

~~~yaml
apiVersion: v1
kind: Namespace
metadata:
  name: ktinfra
---
apiVersion: v1
kind: Pod
metadata:
  name: ktinfrapod
  namespace: ktinfra
spec:
  containers:
    - name: ktinfractn
      image: nginx
~~~

~~~bash
kubectl apply -f test_ns_pod.yml
kubectl get ns
kubectl get pod -n ktinfra
kubectl describe pod ktinfrapod -n ktinfra
~~~

ktinfra가 Active, ktinfrapod가 node2에서 1/1 Running인 것을 확인했다. root로 작업할 때의 ~/k8slab은 /root/k8slab이므로 다른 사용자 홈의 YAML 파일을 찾지 못할 수 있다.

## 4. exec로 컨테이너 내부 응답 확인

~~~bash
kubectl exec -it ktinfrapod -n ktinfra -- curl localhost
kubectl exec -it ktinfrapod -n ktinfra -- /bin/bash
~~~

nginx의 Welcome to nginx! HTML 응답을 확인하고 컨테이너 shell에도 진입했다. 두 개 이상의 컨테이너가 있는 Pod에서는 -c 옵션으로 실행 대상을 지정한다. localhost는 명령이 실행된 Pod의 네트워크 공간을 가리키며, master나 외부 PC가 아니다.

이 테스트는 Pod 내부 HTTP 응답을 확인한다. Service나 외부 방화벽 경로까지 정상이라는 의미는 아니다. 이후 실습 전용 Namespace와 Pod를 파일 기준으로 삭제했다. Namespace 삭제는 그 안의 다른 리소스에도 영향을 주므로 공유 환경에서는 사용하지 않는다.

## 5. Deployment와 ReplicaSet

| 리소스 | 책임 |
| --- | --- |
| Pod | 실제 컨테이너 실행 |
| ReplicaSet | selector에 맞는 Pod의 원하는 수 유지 |
| Deployment | ReplicaSet과 Pod 템플릿의 버전·교체 관리 |

test_deploy.yml에 replicas: 3과 kt=infra selector를 정의했다. Pod 템플릿 라벨도 같은 값으로 설정했다. 수업용 이미지 저장소 대신 아래에는 설명용 이미지 식별자를 사용했다.

~~~yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ktdeploy
spec:
  replicas: 3
  selector:
    matchLabels:
      kt: infra
  template:
    metadata:
      labels:
        kt: infra
    spec:
      containers:
        - name: ktctn
          image: registry.example.com/lab/web:blue
~~~

~~~bash
kubectl apply -f test_deploy.yml
kubectl get pod,rs,deploy
kubectl get pod -o wide
kubectl describe deploy ktdeploy
~~~

실습에서는 ContainerCreating에서 Running으로 바뀌고 Deployment 3/3, ReplicaSet Desired/Current/Ready 3/3/3이 됐다. 세 worker에 분산 배치된 것도 확인했다. 다만 replicas만 지정하면 반드시 노드마다 하나씩 배치되는 것은 아니며 분산을 강제하려면 별도의 스케줄링 조건이 필요하다.

## 6. RollingUpdate와 rollback

![Deployment가 이전 ReplicaSet과 새 ReplicaSet의 Pod 수를 조절하며 교체하는 흐름](../../images/kt-cloud-bootcamp-20260709/rolling-update.svg)

실습 Deployment의 전략은 RollingUpdate였고 maxUnavailable과 maxSurge는 각각 25%였다. replicas 3에서는 기본 비율 계산상 unavailable은 내림하여 0, surge는 올림하여 1이다.

이미지 태그를 blue에서 green으로 변경하고 apply로 반영했다. 기존 Pod와 새 Pod가 잠시 함께 실행됐고, 새 ReplicaSet이 3개를 유지하는 상태로 전환됐다.

~~~bash
kubectl rollout status deploy ktdeploy
kubectl rollout history deploy ktdeploy
kubectl rollout undo deploy ktdeploy
kubectl rollout status deploy ktdeploy
kubectl get deploy ktdeploy -o jsonpath='{.spec.template.spec.containers[*].image}{"\n"}'
~~~

롤백 이후 이미지가 blue로 돌아갔고 revision은 3으로 표시됐다. YAML 전체를 grep image로 확인하면 last-applied-configuration annotation에 남은 green 값까지 함께 출력될 수 있다. 실제 템플릿과 실행 Pod의 이미지 필드를 따로 조회하는 이유다.

| 배포 방식 | 동작 | 고려할 점 |
| --- | --- | --- |
| RollingUpdate | 새 Pod를 점진적으로 교체 | readiness·여유 자원·버전 호환 |
| Recreate | 기존 Pod 종료 후 새 Pod 생성 | 서비스 중단 가능성 |
| Blue/Green | 두 환경 준비 후 트래픽 전환 | 추가 자원 및 전환·복구 설계 |

blue/green이라는 이미지 태그를 사용했지만 이번 실습 방식은 RollingUpdate였다. 실제 Blue/Green은 별도의 두 배포 환경과 트래픽 전환을 구성해야 한다.

## 7. Service와 접근 경로

Service는 Pod가 교체되어 IP가 바뀌어도 안정적인 네트워크 접근점을 제공한다.

| 유형 | 역할 |
| --- | --- |
| ClusterIP | 내부 가상 IP |
| NodePort | Node IP와 지정 포트로 접근 |
| LoadBalancer | 외부 LB 구현과 연동 |
| Ingress | 별도 리소스, HTTP(S) 호스트·경로 라우팅 |

Ingress는 Service 타입 자체가 아니며 이를 처리할 Controller가 필요하다. NodePort의 기본 범위는 30000~32767이며 API Server 설정에 따라 달라질 수 있다.

## 8. NodePort Manifest와 접속

기존 Deployment의 selector는 kt=infra였다. 새로운 실습의 app=web으로 바꾸면 apps/v1 Deployment의 immutable selector 제약에 걸리므로 기존 실습 리소스를 정리하고 다시 만들었다.

~~~yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ktdeploy
spec:
  replicas: 3
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: ktctn
          image: nginx
          ports:
            - containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: ktsvc
spec:
  type: NodePort
  selector:
    app: web
  ports:
    - protocol: TCP
      nodePort: 30080
      port: 80
      targetPort: 80
~~~

~~~bash
kubectl apply -f test_nginx_nodeport.yml
kubectl get pod,deploy,svc
kubectl get pod --show-labels
kubectl describe svc ktsvc
kubectl get endpointslices -l kubernetes.io/service-name=ktsvc
~~~

Service의 port는 80, targetPort는 애플리케이션의 80, nodePort는 30080이었다. 초기에는 한 Pod가 ContainerCreating이라 준비된 Endpoint가 두 개였다. 이후 Deployment 3/3을 확인했다. 세 번째 Endpoint의 실제 목록을 별도 확인한 것으로 확대 해석하지 않는다.

node3의 IP와 30080 포트로 브라우저에 접속해 nginx 기본 페이지를 확인했다. 다른 노드로 접근하는 경우에도 일반적인 Cluster 트래픽 정책에서는 준비된 원격 Pod까지 전달할 수 있지만, 방화벽·노드 주소 설정·externalTrafficPolicy에 따라 달라진다.

v1.31 환경에서 Endpoints를 조회했으며 최신 환경에서는 v1.33부터 deprecated된 Endpoints 대신 EndpointSlice와 ready 조건을 확인하는 것이 좋다.

## 9. LoadBalancer와 실습 정리

kubeadm VM 클러스터에는 클라우드 provider의 LB 연동이 자동으로 설치되지 않는다. 따라서 LoadBalancer Service를 만들더라도 외부 IP가 pending에 머물 수 있다. MetalLB는 자체 네트워크에서 주소 할당과 광고를 제공하는 구현이다. 실제 MetalLB 구성은 다음 학습일의 실습 주제다.

수업 마지막에는 실습용 Deployment·Service·Namespace를 정리했다. pod1.yml은 현재 디렉터리에 없어 경로 오류가 발생했다. --ignore-not-found는 API 리소스가 없을 때만 무시하며 로컬 파일 부재까지 무시하지 않는다.

## 참고자료

- [Metrics Server 명령행 옵션](https://github.com/kubernetes-sigs/metrics-server/blob/master/docs/command-line-flags.txt)
- [Metrics Server FAQ](https://github.com/kubernetes-sigs/metrics-server/blob/master/FAQ.md)
- [kubectl exec](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_exec/)
- [Deployment API 변경 기준](https://v1-33.docs.kubernetes.io/docs/reference/using-api/deprecation-guide/)
- [Service 및 EndpointSlice](https://kubernetes.io/docs/concepts/services-networking/service/)
- [MetalLB Layer 2](https://metallb.io/concepts/layer2/index.html)
