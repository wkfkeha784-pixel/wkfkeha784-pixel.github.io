---
title: "09.07 - EKS·ECR·LoadBalancer·EFS CSI"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.07"
description: "EKS에서 컨테이너를 배포하고 EFS의 동적 볼륨 연결 구조를 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 16주차"]
record_type: "daily"
study_date: "2026-09-07"
slug: "kt-cloud-bootcamp-20260907"
tags: ["AWS", "EKS", "ECR", "Kubernetes", "EFS", "CSI"]
---

직접 구성한 Kubernetes에서 사용했던 Pod, Service, PV와 PVC를 AWS 관리형 Kubernetes 및 스토리지 서비스에 연결했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. EKS와 관리형 Control Plane

Amazon EKS(Elastic Kubernetes Service)는 Kubernetes 제어 영역을 AWS에서 관리하는 서비스다. 사용자는 워커 노드 및 애플리케이션 운영, 네트워크와 권한 구성을 검토한다.

수업에서는 도쿄 리전의 Kubernetes 1.31 클러스터를 eksctl로 구성했다. Managed Node Group의 최소·최대 용량은 2·4였고, 워커 노드 두 대가 Ready인 상태를 확인했다. 이 버전은 당시 실습 조건이며 신규 클러스터는 지원 버전을 확인해야 한다.

## 2. Pod 배포와 내부 응답

nginx Pod를 생성한 후 포트 포워딩으로 로컬에서 서비스 응답을 확인했다.

~~~bash
kubectl get nodes
kubectl get pods
kubectl port-forward pod/nginx-pod 8888:80
~~~

위 명령은 클러스터 접근 권한이 있는 환경에서 실행한다. 포트 포워딩이 연결된 동안 다른 터미널에서 curl localhost:8888을 요청해 nginx 페이지가 응답하는지 확인한다. 수업 화면에서는 HTML 응답이 확인되었다.

## 3. ECR과 외부 Load Balancer

Amazon ECR(Elastic Container Registry)은 컨테이너 이미지를 저장하는 레지스트리다. Private Repository에 이미지를 등록하고 Pod의 image를 해당 이미지로 변경했다. 이미지를 올리는 주체와 이를 받는 노드의 IAM 권한은 별개다.

Service를 LoadBalancer 타입으로 생성하면 적절한 컨트롤러가 외부 로드 밸런서와 연결한다. DNS가 할당되고 브라우저에서 Welcome to nginx! 페이지를 확인했다. 생성된 AWS Load Balancer의 유형까지는 확인하지 못했다.

ECR 등록 과정에서는 Registry Host에 로그인한 뒤 이미지에 Repository URI를 태그하고 업로드한다. 아래는 계정 정보를 변수로 바꾼 복습 명령이다. 실제 업로드는 권한과 대상 Repository를 확인한 환경에서만 수행한다.

~~~bash
registry="${AWS_ACCOUNT_ID}.dkr.ecr.ap-northeast-1.amazonaws.com"
aws ecr get-login-password --region ap-northeast-1 |
  docker login --username AWS --password-stdin "$registry"
docker tag nginx:latest "$registry/${REPOSITORY}:latest"
docker push "$registry/${REPOSITORY}:latest"
~~~

수업에서 사용한 Service의 핵심 YAML은 다음과 같다. `selector`가 Pod의 `app: nginx` 라벨과 일치해야 트래픽이 Pod에 전달된다.

~~~yaml
apiVersion: v1
kind: Service
metadata:
  name: nginx-lb
spec:
  type: LoadBalancer
  selector:
    app: nginx
  ports:
    - port: 80
      targetPort: 80
~~~

![ECR 이미지 공급과 외부 HTTP 트래픽 경로의 구분](../../images/kt-cloud-bootcamp-20260907/ecr-eks-service.svg)

ECR 로그인 성공은 이미지 업로드 권한을 확인하는 단계이고, 노드의 이미지 다운로드 및 서비스의 외부 접속은 각각 별도의 확인 대상이다.

## 4. CSI와 Kubernetes의 영속 스토리지

Pod가 교체되어도 데이터가 유지되도록 스토리지 수명과 애플리케이션 수명을 분리한다.

| 구성 | 역할 |
| --- | --- |
| PVC (Persistent Volume Claim) | 애플리케이션의 볼륨 요청 |
| PV (Persistent Volume) | 실제 스토리지와 연결되는 볼륨 객체 |
| StorageClass | 공급할 스토리지의 정책과 Provisioner |
| CSI (Container Storage Interface) | 외부 스토리지 연결 인터페이스 |

동적 프로비저닝은 PVC 요청에 맞춰 드라이버가 필요한 볼륨을 공급하고 연결하는 방식이다.

## 5. EBS와 EFS 비교

| 항목 | EBS | EFS |
| --- | --- | --- |
| 저장 방식 | 블록 스토리지 | NFS 기반 공유 파일 시스템 |
| 사용 범위 | 일반적으로 특정 AZ의 볼륨 | 여러 노드에서 공유 가능 |
| 일반적인 접근 방식 | RWO 중심 | RWX 지원 |

ReadWriteOnce(RWO)는 한 노드에서 읽기·쓰기가 가능한 접근 모드이며, ReadWriteMany(RWX)는 여러 노드에서 읽기·쓰기가 가능하다. 스토리지 백엔드와 드라이버의 지원 조건에 따라 실제 동작이 결정된다.

## 6. EFS CSI 동적 프로비저닝

![PVC에서 EFS Access Point와 PV가 연결되는 흐름](../../images/kt-cloud-bootcamp-20260907/efs-csi-flow.svg)

수업에서는 OIDC(OpenID Connect) 기반 IAM Service Account를 생성하고 Helm으로 EFS CSI Driver를 설치했다. EFS File System과 Mount Target을 준비하고 보안 그룹에 NFS TCP 2049 통신을 허용했다.

efs-sc StorageClass는 efs.csi.aws.com Provisioner를 사용했다. 기존 EFS 파일 시스템에 Access Point를 생성하고 PV로 연결하는 방식이다. PVC의 5Gi 요청은 EFS에서 별도의 5Gi 물리 볼륨이나 강제 용량 제한이 만들어진다는 뜻이 아니다.

다음은 실습 StorageClass와 PVC의 핵심 설정을 재현한 예시다. 실제 EFS 파일 시스템 ID를 사용할 환경의 값으로 바꿔야 하며, CSI Driver와 Mount Target이 먼저 준비되어야 한다.

~~~yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: efs-sc
provisioner: efs.csi.aws.com
parameters:
  provisioningMode: efs-ap
  fileSystemId: "<EFS_FILE_SYSTEM_ID>"
  directoryPerms: "700"
  gidRangeStart: "1000"
  gidRangeEnd: "2000"
  basePath: "/dynamic_provisioning"
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: efs-claim
spec:
  accessModes:
    - ReadWriteMany
  storageClassName: efs-sc
  resources:
    requests:
      storage: 5Gi
~~~

Pod에서는 `volumes[].persistentVolumeClaim.claimName`으로 PVC를 지정하고 컨테이너의 `volumeMounts[].mountPath`를 `/data`로 설정했다. 강의에서는 주기적으로 날짜를 `/data/out`에 기록하는 컨테이너를 사용했다.

## 7. 검증 기준

RWX PVC가 Bound이고 /data에 마운트하는 Pod가 Running인 화면을 확인했다. 실제 /data/out의 누적 기록과 여러 Pod 사이의 데이터 공유 성공은 별도로 검증할 필요가 있다.

운영에서는 CSI Controller 권한, Mount Target의 AZ 및 네트워크 경로, NFS 접근 정책, PVC 이벤트, 컨테이너 내부 읽기·쓰기까지 구분해 점검한다.

| 증상 | 먼저 확인할 곳 |
| --- | --- |
| ImagePullBackOff | 이미지 URI·Tag·노드 IAM·레지스트리 접근 |
| 외부 DNS는 있지만 연결 실패 | Service Selector·Endpoint·대상 상태·보안 그룹 |
| PVC Pending | StorageClass·CSI Controller·IAM·EFS ID |
| Bound인데 Mount 실패 | Mount Target·TCP 2049·Node Plugin·Pod Event |

읽기 전용 점검 명령은 다음과 같다. 마지막 명령은 데이터 기록을 확인하는 추가 검증이며, 수업에서 그 출력까지 확인한 것은 아니다.

~~~bash
kubectl get sc
kubectl get pv,pvc,pod
kubectl describe pvc efs-claim
kubectl describe pod efs-app
kubectl exec efs-app -- tail /data/out
~~~

## 참고자료

- [Amazon EKS 스토리지 선택](https://docs.aws.amazon.com/eks/latest/best-practices/cost-opt-storage.html)
