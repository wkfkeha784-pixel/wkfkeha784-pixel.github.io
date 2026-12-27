---
title: "07.08 - Kubernetes Manifest, Pod 실행과 리소스 관리"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.08"
description: "kubectl과 API 리소스, Control Plane과 Worker의 역할, Pod 생성·상태 확인 및 리소스 변경 오류를 정리한 학습기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 9주차"]
record_type: "daily"
study_date: "2026-07-08"
slug: "kt-cloud-bootcamp-20260708"
tags: ["Kubernetes", "kubectl", "Pod", "Manifest", "Calico", "Linux"]
---

전날 kubeadm으로 구성한 클러스터에서 직접 Pod를 만들었다. 명령어로 컨테이너를 실행하는 것에서 시작해 YAML로 원하는 상태를 선언하고, 그 요청이 실제 컨테이너 실행으로 이어지는 과정을 살펴봤다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Manifest와 선언형 관리

Manifest(매니페스트)는 Kubernetes 리소스가 가져야 할 상태를 기술한 문서다. YAML 파일로 관리하면 같은 구성을 반복 적용하고 Git에서 변경 내용을 비교할 수 있다. API(Application Programming Interface)는 이 선언을 제출하고 리소스의 상태를 조회하는 통신 규격이다.

| 명령 | 대상이 없을 때 | 대상이 있을 때 |
| --- | --- | --- |
| `kubectl apply -f` | 생성 | 허용된 필드 변경 |
| `kubectl create -f` | 생성 | 같은 이름이면 충돌 |
| `kubectl delete -f` | 삭제 대상 없음 | 파일에 정의된 리소스 삭제 |

`delete -f`는 YAML 파일을 삭제하는 명령이 아니다. 파일에 정의된 클러스터 리소스를 삭제하므로 적용 대상과 Namespace를 먼저 확인해야 한다.

Swarm에서는 Service가 Task를 통해 컨테이너를 실행한다. Kubernetes에서는 하나 이상의 컨테이너를 묶은 Pod가 가장 작은 배치 단위다. 여러 Pod의 수명과 개수는 Deployment 같은 상위 리소스로 관리한다.

## 2. API 리소스와 Namespace

실습에서는 `kubectl`을 짧게 쓰기 위해 alias를 설정했다.

~~~bash
alias k='kubectl'
type k
k get ns
k api-resources
~~~

`api-resources`는 연결된 클러스터가 제공하는 API 리소스를 보여준다. API 그룹과 버전, 리소스 축약어, Namespace 소속 여부를 확인할 수 있다.

| NAME | SHORTNAMES | NAMESPACED | KIND |
| --- | --- | --- | --- |
| pods | po | true | Pod |
| services | svc | true | Service |
| namespaces | ns | false | Namespace |
| nodes | no | false | Node |
| persistentvolumes | pv | false | PersistentVolume |
| persistentvolumeclaims | pvc | true | PersistentVolumeClaim |

Namespace는 한 클러스터의 리소스를 논리적으로 나누는 작업 공간이다. Linux 커널의 namespace는 프로세스가 보는 네트워크·PID 등을 격리하는 기능이므로 목적이 다르다. Kubernetes Namespace만으로 네트워크나 권한이 자동 격리되는 것은 아니다.

기본 Namespace로 `default`, `kube-system`, `kube-public`, `kube-node-lease`를 확인했다. Node와 PV는 특정 Namespace에 속하지 않는 클러스터 범위 리소스다.

## 3. Control Plane과 Worker Node

![API Server를 중심으로 Scheduler와 Controller가 상태를 조정하고 Worker의 kubelet과 runtime이 Pod를 실행하는 흐름](../../images/kt-cloud-bootcamp-20260708/pod-control-flow.svg)

| 구성 요소 | 역할 |
| --- | --- |
| kube-apiserver | 요청 인증·인가·검증 및 API 제공 |
| etcd | 클러스터 상태를 저장하는 분산 키-값 저장소 |
| kube-scheduler | 미배치 Pod에 적합한 Node 선택 |
| kube-controller-manager | 원하는 상태와 실제 상태의 차이 조정 |
| kubelet | 배정된 Pod의 실행 상태 관리 및 보고 |
| container runtime | 컨테이너 이미지 준비와 실제 실행 |
| CoreDNS | 클러스터 내 이름 해석 |
| kube-proxy | Service 전달 규칙 관리(해당 구현을 쓰는 경우) |

API Server가 직접 컨테이너를 실행하는 것은 아니다. Scheduler는 API를 통해 배치 결정을 기록하고 kubelet은 자신에게 배정된 Pod를 감시한다. Controller는 Deployment 등 상위 리소스의 선언을 바탕으로 필요한 객체를 조정한다. 단독 Pod에는 Deployment처럼 삭제된 Pod를 대신 만들어 주는 상위 컨트롤러가 없다.

## 4. 실행·네트워크·스토리지의 인터페이스

| 약자 | 원어 | 담당 |
| --- | --- | --- |
| CRI | Container Runtime Interface | kubelet과 컨테이너 런타임 연동 |
| CNI | Container Network Interface | Pod 네트워크 구성 |
| CSI | Container Storage Interface | 스토리지 드라이버 연동 |

실습 클러스터는 containerd와 Calico를 사용했다. `describe` 결과에서 Calico 관련 annotation을 볼 수 있었다. Service는 변하는 Pod IP에 안정적인 접근점을 제공하고, 일반적인 kube-proxy 구성에서는 iptables 또는 IPVS 등의 규칙으로 트래픽을 전달한다. CNI가 담당하는 Pod 간 네트워크와는 역할이 다르다.

NFS(Network File System) 스토리지를 PV/PVC로 연결하는 수업 퀴즈에서는 NFS 클라이언트가 어디에 필요한지 다뤘다. 일반적인 NFS 볼륨은 Pod가 배치된 Node에서 마운트하고 컨테이너에 연결한다. 배치 가능 Node에 적절한 클라이언트 도구와 네트워크 접근 권한이 필요하다. Ubuntu에서는 `nfs-common`, RHEL 계열에서는 `nfs-utils`가 대표적이다. 스토리지 드라이버별 요구사항은 별도로 확인한다.

## 5. 시스템 Pod와 일회성 Pod 확인

~~~bash
k get pods -n kube-system
k run hello-world --image=hello-world --restart=Never
k get pod -n default
~~~

시스템 Namespace에서 Calico, CoreDNS, etcd, API Server, Controller Manager, kube-proxy, Scheduler 등 주요 구성 요소를 확인했다. 모두 동일한 실행 방식이나 복제 개수를 갖는 것은 아니다.

hello-world는 실습에서 `0/1 Completed`, 재시작 0으로 표시됐다. 계속 요청을 받는 서버가 아니라 메시지를 출력하고 종료하는 이미지이므로 정상 종료가 가능한 상태다. Ready 수만 보고 실패로 판단하지 말고 Pod phase와 컨테이너 종료 이유를 함께 확인한다.

## 6. nginx Pod Manifest 작성

처음에는 `pod1.yml`에 이미지와 이름, Label만 지정했다.

~~~yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx01
  labels:
    app: nginx
spec:
  containers:
    - name: nginx-test-01
      image: nginx
~~~

| 필드 | 의미 |
| --- | --- |
| apiVersion | 사용할 API 그룹 및 버전 |
| kind | 객체 종류 |
| metadata | 이름, Namespace, Label 등 식별 정보 |
| spec | 선언한 실행 구성 |

~~~bash
k apply -f pod1.yml
k get pod -w
k describe pod nginx01
~~~

nginx01은 `1/1 Running`이 됐으며, describe에서 default Namespace, node3 배치, app=nginx Label과 Ready 상태를 확인했다. Event에서는 배정, 이미지 다운로드, 컨테이너 생성, 시작 순서가 보였다.

이미지 태그를 생략한 것은 당시 실습 구성이다. 운영 환경에서는 검증된 버전 또는 digest를 고정하고 이미지 출처를 확인하는 편이 재현성에 유리하다.

## 7. containerPort와 외부 접근

`containerPort: 80`은 애플리케이션이 사용하는 컨테이너 포트를 표시한다. 이 설정이 프로세스를 시작하거나 외부 포트를 열지는 않는다.

| 설정 | 역할 |
| --- | --- |
| containerPort | 컨테이너 포트 선언 |
| Docker -p 8001:80 | 호스트 포트와 컨테이너 포트 매핑 |
| Service | Pod 집합에 안정적인 접근점 제공 |
| NodePort / LoadBalancer | 외부 접근 경로 구성 |

실제 접근 가능성은 애플리케이션 listen 상태와 Service 설정, 방화벽 및 네트워크 정책에 따라 달라진다.

## 8. requests와 limits

기존 Manifest에 포트와 다음 리소스 설정을 추가했다.

~~~yaml
ports:
  - containerPort: 80
resources:
  requests:
    cpu: "100m"
    memory: "32Mi"
  limits:
    cpu: "250m"
    memory: "64Mi"
~~~

이 블록은 `spec.containers[0]` 아래에 위치한다.

| 필드 | 값 | 의미 |
| --- | --- | --- |
| requests.cpu | 100m | 0.1 CPU, 배치 판단의 기준 |
| requests.memory | 32Mi | 32MiB, 배치 판단의 기준 |
| limits.cpu | 250m | 0.25 CPU, 제한 시 throttling |
| limits.memory | 64Mi | 64MiB, 초과 시 OOM 종료 가능 |

request는 실제 순간 사용량이나 항상 독점하는 물리 자원과 동일하지 않다. Scheduler는 요청량을 기준으로 배치 가능성을 판단하며, CPU request는 경합 시 상대적 할당에도 관여한다. CPU limit은 처리 속도를 제한할 수 있고 메모리 limit은 커널의 OOM 처리로 이어질 수 있다.

실제 사용량을 관측해 request와 limit을 정해야 자원 낭비와 성능 저하를 줄일 수 있다. CPU 사용률 기반 HPA에도 request가 계산 기준으로 쓰인다.

## 9. 파일 경로 오류와 immutable 필드

처음에는 Pod 이름을 파일 경로 대신 입력했다.

~~~bash
k apply -f nginx01
~~~

~~~text
error: the path "nginx01" does not exist
~~~

파일명을 pod1.yml로 고쳐 적용하자 이번에는 기존 Pod의 변경 제한에 걸렸다. 오류에는 다음 내용이 포함됐다.

~~~text
The Pod "nginx01" is invalid
pod updates may not change fields other than ...
metadata: Invalid value: "BestEffort": Pod QoS is immutable
~~~

QoS(Quality of Service)는 리소스 선언에 따른 Pod 분류다. 기존에는 request와 limit이 없어 BestEffort였고, 수정한 설정은 Burstable에 해당했다. Guaranteed는 모든 컨테이너의 CPU·메모리 request와 limit이 각각 일치하는 등의 조건을 만족해야 한다.

당시 v1.31 환경에서는 일반적인 apply로 기존 단독 Pod에 포트와 위 리소스 설정을 직접 반영할 수 없었다. 최신 Kubernetes에는 일부 CPU·메모리 값을 별도 resize 서브리소스로 조정하는 기능이 있지만, 사용 버전과 기능 조건을 확인해야 하며 QoS 클래스 변경이 허용되는 것은 아니다.

## 10. 삭제 후 재생성과 운영용 Deployment

실습용 단독 Pod이므로 삭제 후 수정된 Manifest로 다시 만들었다.

~~~bash
k delete pod nginx01
k apply -f pod1.yml
k get pod
~~~

ContainerCreating을 거쳐 Running 상태를 확인했다. 실습 마지막에는 hello-world와 Manifest로 정의한 nginx01을 삭제했다.

운영 중인 단독 Pod를 같은 방식으로 삭제하면 서비스가 중단되거나 임시 데이터가 사라질 수 있다. 일반적인 stateless 서비스는 Deployment로 원하는 복제 수와 Pod 템플릿을 관리하고, 업데이트 시 새 Pod로 교체하는 방식이 적합하다. 무중단 여부는 복제 수, readiness probe, 가용 자원과 업데이트 전략을 함께 검증해야 한다.

## 참고자료

- [Kubernetes Pods](https://kubernetes.io/docs/concepts/workloads/pods/)
- [Pod Quality of Service Classes](https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/)
- [Resize CPU and Memory Resources assigned to Containers](https://kubernetes.io/docs/tasks/configure-pod-container/resize-container-resources/)
- [Persistent Volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)
- [Service](https://kubernetes.io/docs/concepts/services-networking/service/)
