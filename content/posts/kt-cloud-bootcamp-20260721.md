---
title: "07.21 - Kubernetes 복습과 NFS 동적 프로비저닝·스케줄링"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.21"
description: "Pod와 Service 관계를 복습하고 NFS Retain, CSI 동적 볼륨 생성 및 nodeSelector로 Pod 배치를 실습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 11주차"]
record_type: "daily"
study_date: "2026-07-21"
slug: "kt-cloud-bootcamp-20260721"
tags: ["Kubernetes", "NFS", "CSI", "PV", "PVC", "Scheduling"]
---

Kubernetes 리소스를 생성하는 것과 실제 애플리케이션이 정상적으로 동작하는 것은 다르다. 이번 수업에서는 Pod, Deployment, Service 및 저장소를 연결하는 조건을 다시 점검했다. 지난 수업에서 설치한 NFS CSI 드라이버로 실제 볼륨을 생성하고 Pod를 특정 역할의 노드에 배치했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 원하는 상태와 실제 상태

Kubernetes는 선언형으로 리소스를 관리한다. 매니페스트의 spec에 목표 상태를 선언하면 Control Plane의 Controller가 실제 상태와 비교해 차이를 줄이는 Reconciliation(조정)을 수행한다. API Server는 리소스 요청을 처리하고 etcd는 클러스터 상태를 저장한다. Scheduler는 아직 배치되지 않은 Pod의 후보 Node를 평가하고, kubelet은 할당된 Pod를 노드에서 실행하도록 관리한다.

| 리소스 | 역할 |
| --- | --- |
| Pod | 컨테이너와 네트워크·볼륨을 공유하는 실행 단위 |
| ReplicaSet | 지정된 수의 Pod 유지 |
| Deployment | ReplicaSet 관리 및 배포 버전 전환 |
| Service | 안정적인 접근 주소와 백엔드 연결 |
| PVC | 애플리케이션의 영구 저장소 요청 |

API에 객체를 생성했다고 애플리케이션까지 정상인 것은 아니다. 먼저 API 버전과 스키마를 확인한다. 실습에서 Pod의 올바른 API 버전은 v1이고 Deployment는 apps/v1이다.

~~~bash
kubectl api-resources
kubectl explain deployment.spec
kubectl apply --dry-run=server -f example.yaml
~~~

마지막 명령은 예시 매니페스트가 있을 때 서버 측 검증에 사용한다. 실제 적용은 별도이며 서버 접근 권한도 필요하다.

## 2. Deployment와 Service 연결 조건

Deployment의 selector와 Pod template label이 일치해야 한다. Service의 selector와 일치하는 Pod는 EndpointSlice로 연결되며, 준비 상태에 따라 실제 트래픽 대상으로 사용된다.

| 주요 필드 | 의미 |
| --- | --- |
| image | Registry에서 가져올 컨테이너 이미지 |
| selector.matchLabels | Deployment가 관리할 Pod 선택 조건 |
| template.metadata.labels | 생성할 Pod에 붙이는 라벨 |
| Service port | 클라이언트가 접속하는 서비스 포트 |
| targetPort | 백엔드 애플리케이션의 포트 |

이미지 이름 또는 인증이 틀리면 Pod에서 이미지 다운로드 오류가 발생할 수 있고, selector가 잘못되면 리소스 생성이나 백엔드 연결 단계에서 문제를 만난다. 두 경우를 구분해야 한다.

~~~bash
kubectl get deploy,rs,pod,svc
kubectl get pods --show-labels
kubectl get endpointslices
kubectl describe svc
~~~

당시 Kubernetes 1.31 환경에서는 Endpoints 조회도 사용했다. 새로운 환경에서는 EndpointSlice를 우선 확인한다. Service IP·포트가 할당되거나 TCP 접속이 성공했다고 DB 인증과 쿼리도 정상인 것은 아니다.

## 3. MariaDB 정적 볼륨 바인딩 오류

MariaDB의 데이터를 NFS(Network File System)에 보존하는 실습에서 PV(PersistentVolume)와 PVC(PersistentVolumeClaim)의 접근 모드가 달랐다. PV는 RWO(ReadWriteOnce), PVC는 RWX(ReadWriteMany)로 요청했기 때문에 PVC가 Pending 상태였다. volumeName을 지정해도 바인딩 조건을 건너뛰지 않는다.

두 리소스의 접근 모드를 RWX로 맞춘 후 PV와 PVC가 Bound 되었다. PV 용량은 1Gi였으며 반환 정책은 Retain으로 설정했다.

~~~bash
kubectl get pv,pvc -A
kubectl describe pvc -n ktcloud
kubectl get pods -n ktcloud -o wide
~~~

Deployment의 템플릿을 새 PVC에 연결할 때 새 Pod가 Pending이면 RollingUpdate가 기존 Ready Pod를 유지할 수 있다. Deployment 이름으로 exec하면 기존 Pod를 선택할 가능성이 있어, 새 설정을 검증할 때 대상 Pod 이름과 생성 시점·rollout 상태를 확인해야 한다. 실습 중 새 비밀번호를 사용했음에도 이전 Pod에서 인증을 시도해 실패한 이유가 이 부분이었다.

## 4. 실제 데이터 영속성과 Retain 검증

MariaDB 배포를 정상화한 후 데이터베이스를 생성했고 NFS 서버 경로에서 실제 데이터 파일이 생성됐음을 확인했다. 테스트 PVC 삭제 후 PV는 Released로 남았고 NFS 데이터도 보존됐다.

| 상태 | 의미 |
| --- | --- |
| Available | 아직 PVC와 연결되지 않은 PV |
| Bound | 특정 PVC와 연결된 PV |
| Released | 이전 Claim이 삭제됐으나 아직 재사용할 준비가 되지 않은 PV |

Retain은 관리자가 데이터를 처리할 수 있도록 볼륨을 남기는 정책이지 자동 복구·백업 기능이 아니다. 기존 데이터를 새 PVC에 연결하려면 데이터 소유권, 재사용 절차 및 claimRef를 확인해야 한다. 실제 운영 저장소의 PVC를 무작정 삭제해서 정책을 시험하지 않는다.

## 5. NFS CSI 동적 프로비저닝

지난 수업에서는 CSI(Container Storage Interface) 드라이버의 설치와 구성요소를 확인했다. 이번에는 StorageClass를 통해 PVC가 요청될 때 PV와 NFS 하위 경로가 자동 생성되는 것을 확인했다.

![PVC가 StorageClass의 정책을 선택하고 CSI를 통해 PV와 NFS 하위 경로가 생성되는 구조](../../images/kt-cloud-bootcamp-20260721/nfs-dynamic-provisioning.svg)

StorageClass는 어떤 프로비저너와 정책을 사용할지 선언한다. External Provisioner는 PVC 요청을 감시하고 CSI Controller에 볼륨 생성을 요청한다. Node Plugin은 Pod가 실행될 노드에서 해당 볼륨을 마운트한다.

실습에서는 dev1-sc StorageClass, nfs.csi.k8s.io 프로비저너, dev1-pvc PVC를 사용했다. 아래는 주소를 예시로 대체하고 보존 정책을 명시한 복습 구성이다. 당시 최종 reclaimPolicy와 binding mode는 별도 조회가 필요하다.

~~~yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: dev1-sc
provisioner: nfs.csi.k8s.io
parameters:
  server: 192.0.2.10
  share: /storage
reclaimPolicy: Retain
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: dev1-pvc
spec:
  storageClassName: dev1-sc
  accessModes:
    - ReadWriteMany
  resources:
    requests:
      storage: 1Gi
~~~

실제 NFS 서버와 공유 경로·권한을 준비해야 하며, 예시 주소로 실행하는 구성은 아니다. 1Gi PVC가 NFS 파일시스템의 물리적인 용량 제한을 자동으로 보장하지도 않는다. 사용량 제한은 서버의 Quota 지원과 설정을 확인한다.

## 6. 볼륨 생성과 애플리케이션 검증

실습의 nginx Pod는 dev1-pvc를 /usr/share/nginx/html에 마운트했다. PVC와 PV가 Bound 된 뒤 NFS 서버에 고유 하위 디렉터리가 생성됐으며, Pod IP로 HTTP 요청하여 hello all 응답을 확인했다.

~~~bash
kubectl get sc dev1-sc
kubectl get pvc dev1-pvc
kubectl get pv
kubectl describe pod mypod
kubectl exec mypod -- cat /usr/share/nginx/html/index.html
~~~

이 결과는 제어 평면의 볼륨 연결뿐 아니라 애플리케이션에서 실제 파일을 읽는 경로가 동작했음을 보여준다. PVC Pending이면 프로비저너·StorageClass·이벤트를 확인하고, Bound인데 Pod가 ContainerCreating에 머문다면 노드 마운트·NFS 연결·권한을 확인한다.

## 7. nodeSelector로 Pod 배치 조건 지정

노드의 역할을 Label로 분리하고 Pod spec.nodeSelector에 조건을 지정하면 Scheduler가 해당 라벨을 가진 노드로 후보를 제한한다. 실습에서는 node1과 node3을 gpu 역할, node2를 cpu 역할로 구분했다.

~~~yaml
spec:
  nodeSelector:
    server: gpu
  containers:
    - name: nginx
      image: nginx
~~~

현재 노드 라벨과 Pod 설정을 조회하여 실제 배치 위치와 비교한다.

~~~bash
kubectl get nodes -L server
kubectl get pod mypod -o wide
kubectl get pod mypod -o jsonpath='{.spec.nodeSelector}'
~~~

당시 node2에 있던 독립 Pod를 삭제하고 PVC는 유지한 채 재생성했다. 이후 node3에서 1/1 Running인 것을 확인했다. nodeSelector는 이미 실행 중인 Pod를 자동으로 이동시키는 기능이 아니다. Deployment 관리 대상이라면 Pod 템플릿을 수정하고 rollout으로 새 Pod를 배치하는 방식을 사용한다.

## 8. 역할 라벨과 실제 GPU 리소스

server=gpu는 수업에서 노드 역할을 구분하기 위한 사용자 라벨이었다. 라벨만 붙인다고 GPU 하드웨어나 장치 접근 권한이 만들어지지 않는다. 실제 GPU를 사용하는 환경은 장치 플러그인, 드라이버 및 광고된 확장 리소스를 확인하고 적절한 리소스 요청을 지정해야 한다.

| 조건 | 역할 |
| --- | --- |
| nodeSelector | 일치하는 노드로 후보 제한 |
| Node Affinity | 조건식과 선호도 기반 배치 |
| Taint | 해당 조건을 허용하지 않는 Pod의 배치 제한 |
| Toleration | 관련 Taint의 제한을 허용 |
| Resource Request | 실제 스케줄링 자원 요구량 |

Toleration 자체가 특정 노드를 선택하는 것은 아니다. 역할 라벨과 자원 요청, taint 정책을 함께 고려한다.

## 9. 학습 정리

정적 볼륨과 동적 볼륨 모두 PVC가 Bound 된 이후에도 실제 데이터 읽기·쓰기를 확인해야 한다. 스케줄링은 Pod 배치를 결정하지만 데이터가 Pod와 함께 이동하는 것은 아니다. 이번 실습에서는 NFS를 외부 저장소로 유지하면서 새 노드에 Pod를 배치할 수 있는 구조를 확인했다.

참고자료 (2026-12-26 확인)

- [Kubernetes Storage Classes](https://kubernetes.io/docs/concepts/storage/storage-classes/)
- [Kubernetes Persistent Volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)
- [Kubernetes Assigning Pods to Nodes](https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/)
- [PV 반환 정책 변경](https://kubernetes.io/docs/tasks/administer-cluster/change-pv-reclaim-policy/)
