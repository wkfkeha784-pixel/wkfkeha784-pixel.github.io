---
title: "07.10 - MetalLB, Pod 배치 제어와 MariaDB 실습"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.10"
description: "MetalLB L2 LoadBalancer와 taint·toleration·nodeSelector, MariaDB 배포 종합 퀴즈, Pod와 Node 자동 확장 예고를 정리했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 9주차"]
record_type: "daily"
study_date: "2026-07-10"
slug: "kt-cloud-bootcamp-20260710"
tags: ["Kubernetes", "MetalLB", "LoadBalancer", "Scheduling", "MariaDB", "HPA"]
---

NodePort 대신 외부 IP와 서비스 포트로 접속하도록 MetalLB를 구성했다. 이어서 특정 노드에 일반 Pod가 배치되지 않도록 제한하고, 예외 Pod를 해당 노드에 배치했다. 마지막에는 두 개념을 MariaDB 배포 퀴즈에 적용했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. kubeadm 환경의 외부 LoadBalancer

클라우드 LoadBalancer 연동이 없는 VM 클러스터에서 LoadBalancer Service의 외부 IP를 제공하려면 별도의 구현이 필요하다. MetalLB는 사용 가능한 주소를 할당하고 네트워크에 해당 주소의 도달 경로를 광고한다.

| 리소스 또는 구성 요소 | 역할 |
| --- | --- |
| IPAddressPool | 서비스에 할당할 주소 범위 |
| L2Advertisement | 지정한 Pool 주소의 L2 광고 설정 |
| controller | Service에 IP 할당 |
| speaker | 네트워크에 할당 IP 광고 |

실습에서는 metallb-native.yaml을 적용했다. Manifest의 릴리스 버전은 확정하지 못했으므로 재설치할 때는 대상 Kubernetes 버전과 공식 MetalLB 설치 지침을 확인한다.

## 2. IPAddressPool과 L2Advertisement

first-pool에는 39개 주소 범위를 설정했고 my-l2로 이를 광고하도록 지정했다. 다음 YAML은 구조를 보여주는 예시로 실제 실습망 주소 대신 문서용 주소를 사용한다. 그대로 실제 네트워크에 적용할 설정은 아니다.

~~~yaml
apiVersion: metallb.io/v1beta1
kind: IPAddressPool
metadata:
  name: first-pool
  namespace: metallb-system
spec:
  addresses:
    - 192.0.2.201-192.0.2.239
---
apiVersion: metallb.io/v1beta1
kind: L2Advertisement
metadata:
  name: my-l2
  namespace: metallb-system
spec:
  ipAddressPools:
    - first-pool
~~~

실제 운영 풀은 네트워크 관리자가 승인한 주소로 설정해야 한다. DHCP 범위나 기존 호스트 IP와 충돌하면 다른 장비의 통신까지 영향을 받을 수 있다.

~~~bash
kubectl get ns metallb-system
kubectl get pods -n metallb-system -o wide
kubectl get ipaddresspools -n metallb-system
kubectl get l2advertisements -n metallb-system
~~~

controller 하나와 master 및 worker 세 대의 speaker가 Running, first-pool의 자동 할당이 활성화된 것을 확인했다.

## 3. nginx LoadBalancer 접속과 트래픽 흐름

![MetalLB controller의 주소 할당과 speaker의 L2 광고, 클라이언트에서 수신 노드를 거쳐 Pod로 전달되는 흐름](../../images/kt-cloud-bootcamp-20260710/metallb-l2-flow.svg)

기존 nginx Deployment의 복제 수는 3이었다. LoadBalancer Service ktsvc에는 Pool의 첫 주소가 할당됐고 서비스 포트 80으로 브라우저 접속하여 Welcome to nginx! 화면을 확인했다. 별도로 자동 NodePort 31856도 생성됐다.

L2 방식에서는 하나의 노드가 해당 서비스 IP를 광고한다. IPv4에서는 ARP(Address Resolution Protocol), IPv6에서는 NDP(Neighbor Discovery Protocol)를 통해 클라이언트가 목적지의 링크 계층 주소를 알 수 있다. 수신 노드에서 서비스 전달 규칙을 통해 적합한 Pod로 연결된다. MetalLB controller가 모든 요청 패킷을 중계하는 방식이 아니다.

당시 iptables NAT 규칙에서 ktsvc의 외부 IP와 HTTP 포트에 해당하는 KUBE-EXT 계열 체인을 확인했다. 실제 확인은 sudo iptables -t nat -L의 읽기 전용 출력으로 수행했다. ClusterIP를 물리적으로 경유한다는 뜻은 아니며 실제 DNAT·SNAT 경로는 kube-proxy 모드와 트래픽 정책에 따라 달라진다.

| 광고 방식 | 원리 | 제약 |
| --- | --- | --- |
| L2 | 로컬 네트워크에서 ARP/NDP 응답 | 한 서비스 IP의 수신 노드 병목, 이웃 캐시 갱신 |
| BGP | 라우터와 경로 교환 | BGP 피어·라우팅 정책 및 운영 역량 필요 |

## 4. Taint와 Toleration

Taint(테인트)는 Node에 설정하는 배치 제한이다. Toleration(톨러레이션)은 Pod가 그 제한을 허용한다는 조건이며, 특정 노드로 끌어당기는 조건은 아니다.

| effect | 동작 |
| --- | --- |
| NoSchedule | 허용하지 않는 신규 Pod의 스케줄링 제한 |
| PreferNoSchedule | 가능한 한 해당 노드 회피 |
| NoExecute | 맞는 toleration 없는 Pod의 신규 배치 제한과 기존 Pod 축출 |

실습에서 master에는 control-plane NoSchedule taint가 있었다. node1에는 special=only:NoSchedule을 추가했다. 이 변경은 공유 클러스터의 신규 배치에 영향을 미치므로 운영에서는 대상·현재 부하·복구 계획을 확인한다.

~~~bash
kubectl describe node master
kubectl taint nodes node1 special=only:NoSchedule
kubectl describe node node1
~~~

일반 nginx Deployment를 재생성하자 새 Pod 세 개가 node2와 node3에 배치됐다. NoSchedule은 원래 실행 중인 Pod를 자동으로 내보내는 기능이 아니므로 이 실습에서는 재생성 후 신규 배치를 비교했다.

## 5. nodeSelector와 예외 Pod

nodeSelector는 특정 Label을 가진 Node만 배치 후보로 남긴다. 선택한 Node에 다른 taint나 리소스 부족이 있으면 여전히 스케줄링이 실패할 수 있다.

~~~yaml
apiVersion: v1
kind: Pod
metadata:
  name: test1
spec:
  nodeSelector:
    kubernetes.io/hostname: node1
  tolerations:
    - key: special
      operator: Equal
      value: only
      effect: NoSchedule
  containers:
    - name: nginx
      image: nginx
~~~

~~~bash
kubectl apply -f test_taint_toleration.yml
kubectl get pod test1 -o wide
~~~

test1이 node1에서 1/1 Running이 된 것을 확인했다. Equal은 key와 value, effect를 비교하며 Exists는 해당 key의 값과 관계없이 허용한다(나머지 조건 일치 필요).

실습용 taint의 제거 명령은 아래와 같다. 이날 최종 삭제 여부는 확인되지 않았다.

~~~bash
kubectl taint nodes node1 special=only:NoSchedule-
kubectl describe node node1
~~~

## 6. MariaDB 종합 퀴즈

요구사항은 MariaDB 10.4 Pod 한 개를 master에 배치하고 LoadBalancer Service의 3306 포트를 통하여 외부 DB 클라이언트가 접근할 수 있도록 경로를 구성하는 것이었다. 10.4는 2024년 6월에 커뮤니티 지원이 종료된 버전이므로 신규 환경에 사용하기에는 적합하지 않다.

실습 조건과 달리 운영에서는 control plane에 일반 DB를 배치하거나 DB 포트를 공개 인터넷에 직접 노출하지 않는다. 아래는 강사 답안의 구조를 유지하면서 비밀번호를 기존 Secret 참조로 바꾼 설명용 예시다. 실제 배포 전 같은 Namespace에 적절한 Secret을 안전하게 생성해야 한다.

~~~yaml
apiVersion: v1
kind: Namespace
metadata:
  name: ktcloud
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mariadb-deploy
  namespace: ktcloud
spec:
  replicas: 1
  selector:
    matchLabels:
      app: db
  template:
    metadata:
      labels:
        app: db
    spec:
      nodeSelector:
        kubernetes.io/hostname: master
      tolerations:
        - key: node-role.kubernetes.io/control-plane
          operator: Equal
          value: ""
          effect: NoSchedule
      containers:
        - name: mariadb-ctn
          image: mariadb:10.4
          env:
            - name: MARIADB_ROOT_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: db-credentials
                  key: root-password
          ports:
            - containerPort: 3306
---
apiVersion: v1
kind: Service
metadata:
  name: mariadb-svc
  namespace: ktcloud
spec:
  type: LoadBalancer
  selector:
    app: db
  ports:
    - protocol: TCP
      port: 3306
      targetPort: 3306
~~~

DB 컨테이너의 root 비밀번호는 최초 초기화 조건에 관여하며 기존 데이터 디렉터리에 대한 비밀번호 변경 수단과 동일하지 않다. Secret도 기본적으로 base64 인코딩일 뿐이므로 RBAC, 저장 시 암호화, 외부 비밀 관리 등 추가 보호가 필요하다.

## 7. 내 구성과 강사 답안 비교

| 구분 | 내 실습 | 강사 답안 |
| --- | --- | --- |
| Namespace | default | ktcloud |
| Pod label | app=mariadb | app=db |
| Service | mariadb-lb | mariadb-svc |
| 비밀번호 환경변수 | MYSQL_ROOT_PASSWORD | MARIADB_ROOT_PASSWORD |
| toleration | Exists | Equal, 빈 값 |
| 배치 | master | master |
| 외부 포트 | 3306 | 3306 |

두 구성에서 독립적인 Pool 주소가 할당되고 Pod와 Service의 연결이 확인됐다. 내 Service의 L2 광고 이벤트는 node3에서 발생했으며 MariaDB Pod는 master에 배치됐다. 광고 노드와 실행 노드가 같아야 하는 것은 아니다.

나의 MariaDB Pod는 1/1 Running이었고 Endpoint가 Pod IP의 3306을 가리켰다. 로그에서는 초기화 임시 서버가 종료된 뒤 최종 서버의 ready for connections와 port 3306을 확인했다. 강사 답안도 master 배치 및 외부 IP 할당을 확인했다. 실제 HeidiSQL 로그인 성공 화면은 확인 범위에 포함되지 않았으므로 DB 외부 세션 접속까지 성공했다고 단정하지 않는다.

## 8. 실패 지점 분리

~~~bash
kubectl get pod -n ktcloud -o wide
kubectl describe deploy mariadb-deploy -n ktcloud
kubectl logs -n ktcloud deploy/mariadb-deploy
kubectl describe svc mariadb-svc -n ktcloud
kubectl get endpointslices -n ktcloud -l kubernetes.io/service-name=mariadb-svc
~~~

| 증상 | 우선 확인할 조건 |
| --- | --- |
| Pending | Scheduler Event, Node label·taint, requests |
| CrashLoopBackOff | 로그·초기화·설정·볼륨 권한 |
| 준비된 Endpoint 없음 | Namespace, selector, label, readiness |
| 외부 IP pending | MetalLB controller·Pool·주소 부족 |
| TCP 접속 실패 | speaker·L2 경로·방화벽·DB listen |
| 로그인 실패 | 계정·인증·권한 |

운영 DB라면 PVC를 이용한 데이터 영속화, 백업·복구 검증, 전용 노드, 내부 네트워크·VPN·최소 권한 계정 및 복제 전략이 추가로 필요하다. Pod 수를 늘리는 것만으로 데이터 복제가 이뤄지는 것은 아니다.

## 9. 다음 수업 예고: Autoscaling

수강신청과 같은 부하 급증 상황으로 자동 확장을 설명했다. 이날 HPA나 VPA의 실제 확장 실험은 하지 않았다.

| 기능 | 변경 대상 |
| --- | --- |
| HPA (Horizontal Pod Autoscaler) | 워크로드의 replica 수 |
| VPA (Vertical Pod Autoscaler) | CPU·메모리 requests 추천 또는 조정 |
| Node Autoscaling | 클러스터 노드 용량 |

CPU request가 500m인 Pod에서 실제 사용량이 400m라면 CPU utilization은 80%다. 예시로 replicas 5, 평균 90%, 목표 60%이면 기본 비율식에 따라 ceil(5 × 90 / 60) = 8이 된다. 실제 HPA는 누락 메트릭, 안정화 정책, 최소·최대 수와 준비 상태를 고려한다.

Metrics Server는 kubelet에서 리소스 메트릭을 수집해 Metrics API를 제공한다. 일반적인 최신 Metrics Server는 kubelet의 /metrics/resource를 사용한다. 전날 확인한 kubectl top은 이 API가 실제 응답하는지 확인하는 방법이다.

HPA가 replica를 늘려도 배치 가능한 노드가 없으면 Pod는 Pending 상태가 될 수 있다. Node Autoscaling은 인프라 연동이 가능한 환경에서 이러한 배치 수요를 바탕으로 용량을 확보한다. 로컬 kubeadm VM에서는 별도 자동화 없이 새 Node가 생기지 않는다. VPA는 별도 add-on이며 변경 방식은 설치 버전과 정책에 따라 다르다.

## 참고자료

- [MetalLB Configuration](https://metallb.io/configuration/)
- [MetalLB Layer 2 mode](https://metallb.io/concepts/layer2/index.html)
- [Taints and Tolerations](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/)
- [MariaDB 10.4 Changes & Improvements](https://mariadb.com/docs/release-notes/community-server/old-releases/10.4/what-is-mariadb-104)
- [Service](https://kubernetes.io/docs/concepts/services-networking/service/)
- [Metrics Server FAQ](https://github.com/kubernetes-sigs/metrics-server/blob/master/FAQ.md)
- [Horizontal Pod Autoscaling](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- [Resource Metrics Pipeline](https://kubernetes.io/docs/tasks/debug/debug-cluster/resource-metrics-pipeline/)
