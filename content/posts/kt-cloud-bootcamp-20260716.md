---
title: "07.16 - Kong Ingress 라우팅과 NFS 영구 저장소"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.16"
description: "Kong의 Host·Path 라우팅, NFS PV/PVC 정적 연결 및 CSI 동적 프로비저닝의 구조와 설치 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 10주차"]
record_type: "daily"
study_date: "2026-07-16"
slug: "kt-cloud-bootcamp-20260716"
tags: ["Kubernetes", "Ingress", "Kong", "NFS", "PV", "PVC", "CSI"]
---

전날 Kong을 설치한 뒤 이번에는 실제 외부 요청을 서비스별로 분기했다. 이어서 Pod를 외부 저장소와 연결하고, 여러 애플리케이션의 볼륨을 자동으로 만들기 위한 CSI 드라이버의 구조를 배웠다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Monolithic과 MSA

Monolithic은 애플리케이션의 기능을 하나의 배포 단위로 묶는 구조다. MSA(Microservices Architecture)는 업무 기능을 독립적으로 배포할 수 있는 서비스로 분리하는 구조다. 기능마다 확장 규모와 배포 주기를 다르게 가져갈 수 있지만 네트워크 통신, 데이터 일관성, 장애 전파, 관측 복잡성이 증가한다.

| 구분 | Monolithic | MSA |
| --- | --- | --- |
| 배포 | 전체 애플리케이션 단위 | 서비스 단위 |
| 확장 | 동일 애플리케이션을 복제 | 부하가 큰 기능을 선택적으로 확장 |
| 통신 | 프로세스 내부 호출 중심 | 서비스 간 네트워크 호출 증가 |
| 운영 | 초기 구성이 단순 | 분산 시스템 관측과 장애 대응 필요 |

Kubernetes에서는 각 서비스를 Deployment와 ClusterIP Service로 나누어 표현할 수 있다. 모든 서비스에 외부 IP를 할당하는 대신 Ingress가 공통 진입점의 HTTP 라우팅을 맡는다.

## 2. Kong의 Host·Path 기반 라우팅

실습에서는 shop, blog, sports 서비스를 구성했다. Kong Gateway 앞의 LoadBalancer IP는 외부 요청의 진입점이다. Ingress Controller는 Ingress 규칙을 읽어 Kong Gateway 설정에 반영한다.

![외부 요청의 Host 및 Path 조건에 따라 Kong Gateway가 내부 Kubernetes Service로 연결하는 구조](../../images/kt-cloud-bootcamp-20260716/kong-routing.svg)

| 접근 방식 | 예시 | 주요 일치 조건 |
| --- | --- | --- |
| IP + Path | http://192.0.2.20/shop | Path |
| Domain + Path | http://webapp.example.com/shop | Host + Path |
| Subdomain | http://shop.example.com/ | Host |

IP와 도메인은 수업 환경의 값을 문서용 예시로 바꿨다. 실제 접속 시에는 자신의 Gateway 주소와 Host를 사용한다.

## 3. Ingress 규칙 작성

다음은 실습 중 구성한 Host/Path 경로를 설명하기 위해 shop만 추린 예시다. Service와 포트 이름, IngressClass는 현재 클러스터의 리소스에 맞춰 확인한다.

~~~yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: kong-www-ingress
  annotations:
    konghq.com/strip-path: "true"
spec:
  ingressClassName: kong
  rules:
    - host: webapp.example.com
      http:
        paths:
          - path: /shop
            pathType: Prefix
            backend:
              service:
                name: shop-service
                port:
                  number: 80
~~~

`strip-path: "true"`는 매칭된 경로 접두사를 제거하고 백엔드로 전달하도록 하는 Kong 설정이다. 예를 들어 /shop 요청이 내부 애플리케이션의 /로 전달될 수 있다. 백엔드가 /shop을 직접 제공하는 경우 제거 여부를 다르게 설정해야 한다.

Ingress Controller를 여러 개 설치하는 경우 처리할 IngressClass가 겹치지 않도록 구성한다. Helm release 이름만 다르게 만드는 것으로 처리 범위가 자동 분리되는 것은 아니다.

## 4. 라우팅 장애 확인

수업 중 Kong에서 `no Route matched with those values` 응답이 발생했다. 이는 요청이 Kong에 도달했지만 적용된 라우트의 조건과 일치하지 않았다는 의미다. DNS 이름을 해석하지 못했거나 TCP 연결에 실패한 경우와 구분할 수 있다.

관리 노드에서 현재 Ingress 구성과 클래스를 조회하고, DNS 대신 직접 IP에 요청하면서 Host 헤더를 지정한다.

~~~bash
kubectl get ingress
kubectl describe ingress kong-www-ingress
kubectl get ingress kong-www-ingress -o yaml
kubectl get ingressclass
curl -v -H "Host: webapp.example.com" http://192.0.2.20/shop
~~~

| 증상 | 우선 확인 |
| --- | --- |
| 이름 해석 실패 | DNS 또는 클라이언트 hosts 설정 |
| 연결 거부·타임아웃 | 외부 IP, 포트, 방화벽, Gateway 상태 |
| Kong의 Route 불일치 | Host, Path, IngressClass, 적용 여부 |
| 라우트 일치 후 백엔드 오류 | Service 포트, EndpointSlice, 앱 응답 |

당시 Ingress 규칙을 수정하고 재적용한 후 실습 도메인의 /shop 요청이 정상 응답했다. 로컬 hosts 등록은 실습에서 이름 해석을 단순화하는 방법이지 공용 DNS 등록을 대신하지 않는다.

## 5. Pod 외부에 데이터를 두는 이유

컨테이너의 쓰기 가능한 레이어에만 저장한 데이터는 Pod를 새로 만들 때 유지되지 않을 수 있다. 영구 저장소는 애플리케이션의 생명주기와 데이터의 생명주기를 분리한다.

PV(PersistentVolume)는 클러스터에 등록된 볼륨, PVC(PersistentVolumeClaim)는 애플리케이션이 사용할 저장소 요청이다. PV는 클러스터 범위, PVC는 네임스페이스 범위 리소스다. Pod는 같은 네임스페이스의 PVC를 참조한다.

![Pod가 PVC를 통해 PV에 연결하고 NFS 서버의 디렉터리를 마운트하는 구조와 CSI 동적 생성 경로](../../images/kt-cloud-bootcamp-20260716/nfs-volume-flow.svg)

| 용어 | 역할 |
| --- | --- |
| NFS (Network File System) | 네트워크를 통해 서버의 파일시스템을 마운트 |
| PV | 실제 저장소를 Kubernetes 리소스로 표현 |
| PVC | 필요한 용량과 접근 모드 등 저장소 요구 선언 |
| StorageClass | 동적 생성 시 사용할 저장소 정책·프로비저너 정의 |
| CSI (Container Storage Interface) | Kubernetes와 저장소 드라이버 간 표준 인터페이스 |

## 6. NFS 서버와 클라이언트 설치

당시 Master에 NFS Server, Worker에 Client 패키지를 설치했다. 패키지명 nfs-kernal-server는 오타였으며, apt 명령을 &로 연결하면 앞 명령이 백그라운드에서 실행될 수 있어 순서가 보장되지 않는다.

Ubuntu 실습 서버와 Worker에서 각각 필요한 패키지를 설치한다.

~~~bash
# NFS 서버
sudo apt update && sudo apt install -y nfs-kernel-server nfs-common
# NFS 클라이언트 노드
sudo apt update && sudo apt install -y nfs-common
~~~

수업에서는 서버의 /storage 디렉터리를 내부 실습 네트워크로 export했다. 당시 chmod 777 및 no_root_squash는 실습 편의를 위한 설정으로, 운영 환경에서는 허용 클라이언트 제한, root_squash, 적절한 UID/GID·파일 권한 및 방화벽 규칙을 적용해야 한다. NFS 서버 단일 장애점과 백업도 고려한다.

## 7. 정적 PV와 PVC 구성

수업에서는 NFS 서버의 /storage를 사용했다. 아래 서버 주소는 문서용 예시다. PV는 100Mi RWX로 등록했다. 아래 예시는 안전하게 보존 여부를 먼저 판단할 수 있도록 reclaimPolicy를 Retain으로 변경한 비교용 예시다. 당시 실습 YAML에는 Delete가 지정되어 있었다.

~~~yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: pv-01
spec:
  capacity:
    storage: 100Mi
  accessModes:
    - ReadWriteMany
  persistentVolumeReclaimPolicy: Retain
  storageClassName: dev1
  nfs:
    server: 192.0.2.10
    path: /storage
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: pvc-01
spec:
  accessModes:
    - ReadWriteMany
  resources:
    requests:
      storage: 100Mi
  storageClassName: dev1
~~~

PVC와 PV는 용량, 접근 모드, StorageClass 등의 조건을 비교해서 바인딩한다. NFS 디렉터리의 실제 파일시스템 용량은 PV의 선언된 100Mi와 다를 수 있다. 100Mi를 선언한다고 자동으로 NFS 용량 제한(Quota)이 적용되는 것이 아니다.

| 접근 모드 | 의미 |
| --- | --- |
| RWO (ReadWriteOnce) | 단일 노드에서 읽기·쓰기 |
| ROX (ReadOnlyMany) | 여러 노드에서 읽기 전용 |
| RWX (ReadWriteMany) | 여러 노드에서 읽기·쓰기 |
| RWOP (ReadWriteOncePod) | 지원되는 CSI 볼륨에서 단일 Pod로 읽기·쓰기 제한 |

## 8. Pod 마운트와 실제 데이터 확인

당시 pv-01과 pvc-01이 Bound가 된 뒤 Pod의 /ktcloud에 볼륨을 마운트했다. Pod YAML의 볼륨 관련 부분은 다음과 같은 구조다.

~~~yaml
spec:
  containers:
    - name: app
      image: nginx
      volumeMounts:
        - name: nfs-data
          mountPath: /ktcloud
  volumes:
    - name: nfs-data
      persistentVolumeClaim:
        claimName: pvc-01
~~~

~~~bash
kubectl get pod,pv,pvc
kubectl describe pod pod-01
kubectl exec pod-01 -- df -h /ktcloud
kubectl exec pod-01 -- mount | grep ktcloud
kubectl exec pod-01 -- touch /ktcloud/test.txt
~~~

Pod에서 생성한 /ktcloud/test.txt가 NFS 서버의 /storage/test.txt에서도 확인됐다. 이것이 실제 외부 저장소 연결의 증거다. Pod 삭제 후 재생성하여 같은 파일이 남는지 확인하는 절차도 학습했다. 개별 재생성 전후의 출력은 당시 기록에 별도로 남아 있지 않아 그 검증을 추가 수행 결과로 단정하지 않는다.

## 9. 볼륨 장애와 삭제 정책

ContainerCreating 상태만으로 NFS 마운트 실패라고 판단할 수 없다. 이미지 다운로드, 스케줄링 후 초기화 및 마운트 진행도 포함한다.

~~~bash
kubectl describe pod pod-01
kubectl get events --sort-by=.metadata.creationTimestamp | tail -20
~~~

FailedMount가 있으면 해당 Worker의 NFS 클라이언트 설치, 서버 네트워크, export 경로와 접근 권한을 확인한다. PVC가 Pending이면 StorageClass, 용량, 접근 모드와 사용 가능한 PV를 먼저 점검한다.

Reclaim Policy는 PVC 해제 후 볼륨 자원의 처리 방법을 정의한다. Retain은 관리자가 저장소를 재사용하거나 정리할 수 있도록 보존하는 방식이고, Delete의 실제 삭제 동작은 볼륨 플러그인과 프로비저너의 지원에 따라 달라진다. 정적 NFS PV의 Delete가 원격 디렉터리 내 데이터까지 무조건 삭제한다는 뜻은 아니다.

## 10. 동적 프로비저닝과 CSI

정적 방식은 관리자가 PV를 미리 생성하지만 동적 방식은 PVC 요청을 기반으로 프로비저너가 볼륨을 생성한다. CSI는 저장소별 기능을 공통 인터페이스로 제공한다.

| 구성 | 역할 |
| --- | --- |
| External Provisioner | PVC를 감시하고 CSI CreateVolume 호출 |
| CSI Controller | 볼륨 생성·삭제 등 저장소 제어 |
| CSI Node Plugin | 노드에서 볼륨 마운트·해제 |
| StorageClass | 프로비저너 및 설정 전달 |

당시 NFS CSI Driver v4.7.0을 설치하고 Controller Deployment와 Node DaemonSet이 생성된 상태를 확인했다. 드라이버 설치와 실제 동적 PV 생성 성공은 별개다.

~~~bash
kubectl get csidriver
kubectl get deployment -A | grep csi-nfs
kubectl get daemonset -A | grep csi-nfs
kubectl get pod -A | grep csi-nfs
~~~

NFS CSI 동적 프로비저닝은 기존 NFS 서버와 공유 경로에서 PVC별 하위 디렉터리를 만들 수 있다. 신규 NFS 서버까지 자동 생성하는 것은 아니다. StorageClass의 server, share 및 삭제 정책을 실제 관리 환경에 맞춰 확인한 후 PVC Bound, PV 생성, 연결된 Pod의 쓰기 및 재연결을 검증해야 한다. 당일에는 드라이버 설치까지 확인했고 실제 동적 StorageClass/PVC 생성 결과는 확인되지 않았다.

## 11. 학습 정리

Kong 라우팅은 외부 요청의 경로를 제어하고, PV/PVC는 Pod가 사용할 데이터의 위치를 관리한다. 라우팅 장애에서는 DNS·Gateway·Service·Pod의 순서로 범위를 좁히고, 스토리지 장애에서는 PVC 바인딩과 노드 마운트 및 서버 권한을 분리해서 점검한다. 각각의 추상화가 실제 네트워크 및 파일시스템과 어떻게 연결되는지 확인한 실습이었다.

참고자료 (2026-12-26 확인)

- [Kubernetes Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/)
- [Kong Ingress Controller](https://developer.konghq.com/kubernetes-ingress-controller/)
- [Kubernetes Persistent Volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)
- [NFS CSI Driver 예제](https://github.com/kubernetes-csi/csi-driver-nfs/blob/master/deploy/example/README.md)
- [NFS CSI Driver 설정](https://github.com/kubernetes-csi/csi-driver-nfs/blob/master/docs/driver-parameters.md)
