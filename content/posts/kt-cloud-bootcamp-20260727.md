---
title: "07.27 - Jenkinsfile Pipeline과 Kubernetes Jenkins의 NFS 저장소"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.27"
description: "Git 기반 Jenkins Pipeline으로 이미지 빌드·배포를 자동화하고 Jenkins를 Kubernetes Pod로 구성해 NFS PV/PVC를 연결했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 12주차"]
record_type: "daily"
study_date: "2026-07-27"
slug: "kt-cloud-bootcamp-20260727"
tags: ["Jenkins", "CI/CD", "Kubernetes", "NFS", "Pipeline"]
---

전 수업에서는 Freestyle Job을 구간별로 만들어 Git, Docker, Ansible과 Kubernetes의 연결을 확인했다. 이번에는 이를 Jenkinsfile로 정의한 Pipeline으로 이어 붙이고, 이후 Jenkins 자체를 Kubernetes에서 실행하는 구조로 전환했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Rancher와 RKE2, Jenkins의 역할

RKE2는 Kubernetes 배포판이며 Rancher는 여러 Kubernetes 클러스터를 관리하는 플랫폼이다. Jenkins는 소스 검증과 빌드·배포 절차를 실행하는 자동화 서버다. 하나의 서버에 직접 설치하는 방식과 Kubernetes의 Pod로 실행하는 방식은 영속성·실행 권한·장애 복구 조건이 다르다. Rancher와 RKE2는 개념 소개였으며 실제 설치 실습 대상은 Jenkins였다.

## 2. Pipeline as Code

Jenkinsfile은 빌드와 배포 절차를 코드로 정의하는 파일이다. Pipeline script from SCM을 사용하면 Git에서 해당 파일을 내려받아 실행할 수 있다. 변경 이력과 리뷰 대상을 포함해 Pipeline 자체를 관리하는 방법이다.

![Git Checkout에서 이미지 빌드와 Registry Push, 배포 및 외부 응답 확인까지 연결되는 Jenkins Pipeline](../../images/kt-cloud-bootcamp-20260727/jenkins-pipeline-stages.svg)

| Stage | 실제 역할 |
| --- | --- |
| git scm update | 소스 Checkout |
| docker image build | Dockerfile로 이미지 생성 |
| push to docker hub | Registry에 이미지 Push |
| copy deploy.yml to master | Ansible로 배포 파일 복사 |
| deploy to kubernetes | 원격 kubectl apply |
| verify deployment | 배포 상태 확인 |

Jenkinsfile의 각 Stage는 실행할 Step을 담는다. 아래는 당시 이미지 Build 단계에서 개인 Registry 이름을 예시로 바꾼 형태다. Jenkins Workspace에 Dockerfile이 있고 Agent가 Docker를 사용할 수 있어야 한다.

~~~groovy
stage('docker image build') {
    steps {
        sh 'docker build -t example/web:0727 .'
    }
}
~~~

Stage를 구분하면 어느 단계까지 정상인지 Console Output에서 파악하기 쉽다. 하나의 Stage가 성공했다고 이후 배포나 기능 검사까지 성공했다고 볼 수는 없다.

## 3. Docker Hub Push 오류와 해결

이미지 태그 0727의 Build 단계는 성공했지만 Push가 인증 오류로 실패했다. Jenkins의 웹 관리자 계정과 빌드 명령을 실행하는 OS 사용자는 다르므로, 실제 jenkins 사용자의 Docker Registry 로그인 및 인증 상태를 점검했다. 인증 조치 후 Push Digest와 Pipeline 성공을 확인했다.

실습에서 사용한 OS 사용자 로그인은 실행 경계를 파악하는 데 도움이 됐다. 운영에서는 Registry 접근 범위를 필요한 저장소로 제한한 Credential을 Job에 전달하고 비밀번호·토큰·인증 캐시를 로그와 Git에 남기지 않는다.

## 4. 매니페스트 배포와 기능 검증

Ansible로 deploy.yml을 Control Plane에 전달하고 kubectl apply를 실행했다. create를 반복하면 AlreadyExists가 발생할 수 있지만 apply는 선언된 상태를 기준으로 기존 객체를 갱신할 수 있다. 실제 배포는 web-deployment 3/3, web-service의 LoadBalancer IP 할당과 브라우저 hello all 응답까지 확인했다.

~~~bash
kubectl rollout status deployment/web-deployment
kubectl get deploy,pod,svc -o wide
kubectl get endpointslices -l kubernetes.io/service-name=web-service
~~~

배포 대상 이미지는 변경마다 고유 태그나 Digest로 식별하도록 하고, 실제 운영 접근에는 제한된 배포 Identity를 사용한다.

## 5. Jenkins 자체를 Kubernetes로 이동

기존 Jenkins VM은 NFS(Network File System) 서버로 전환했다. Pod로 옮긴 Jenkins의 설정·Job·Plugin 등의 데이터는 컨테이너 내부 쓰기 레이어가 아니라 외부 저장소에 두어야 한다.

당시 NFS Export /jenkins를 조회하고 Jenkins용 Namespace·PV·PVC를 생성했다. PV 용량은 5Gi, PVC 요청은 3Gi로 구성했다. 바인딩 조건이 맞으므로 더 큰 PV에 연결될 수 있다.

| 요소 | 역할 |
| --- | --- |
| NFS Server | Jenkins 설정이 저장될 외부 파일시스템 제공 |
| PV | 서버·공유 경로·접근 모드 등 저장소 연결 정보 |
| PVC | Pod가 사용할 저장소 요청 |
| /var/jenkins_home | Jenkins Home 마운트 위치 |

PVC의 volumeName을 jenkins-pv로 지정해 미리 만든 PV를 요청하고, Deployment에서는 claimName으로 jenkins-pvc를 참조했다. 두 객체는 접근 모드가 ReadWriteOnce(RWO)였다. RWO는 한 노드에서 읽기·쓰기로 마운트할 수 있다는 뜻이며, 한 Pod로의 제한과는 다르다.

당시 공유 디렉터리에는 넓은 쓰기 권한과 no_root_squash를 사용했다. 이는 실습 편의를 위한 설정으로, 운영 환경에서는 NFS 클라이언트 범위와 Jenkins UID/GID에 맞춰 접근을 제한하고 root_squash 및 저장소 백업 등 보호 설정을 검토해야 한다.

실제 PVC 및 PV의 Bound를 확인했다. 강사 화면에서는 NFS 저장 파일도 확인했으나 사용자 환경에서 Pod 교체 후 Job 유지까지 추가 검증한 것은 아니다. PVC가 Bound여도 실제 파일 쓰기, 권한, 재생성 후 연결은 별도 확인한다.

## 6. Control Plane 배치와 볼륨 참조

당시 Jenkins는 Control Plane 노드에 배치했다. nodeSelector는 라벨이 일치하는 노드로 배치 후보를 제한하고, Toleration은 해당 Taint를 허용한다. Toleration만으로 특정 노드가 선택되지는 않는다.

~~~yaml
spec:
  nodeSelector:
    node-role.kubernetes.io/control-plane: ""
  tolerations:
    - key: node-role.kubernetes.io/control-plane
      operator: Exists
      effect: NoSchedule
~~~

이 스케줄링 조각은 일반적인 kubeadm 라벨·Taint 예시다. 적용 전 실제 노드 라벨과 Taint를 확인한다. 당일 Jenkins Pod가 master에 1/1 Running인 것을 확인했다.

## 7. Docker Socket과 hostPath의 위험

Pod에서 Docker CLI를 실행한다고 Docker 데몬도 Pod 안에 있는 것은 아니다. 실습에서는 호스트의 Docker 실행 파일과 Unix Socket을 hostPath로 연결하는 구조를 학습했다. 이 방법은 컨테이너가 호스트 Docker 데몬을 제어할 수 있게 해 매우 강한 권한을 부여한다.

운영 환경에서는 Control Plane에 빌드 부하를 집중하거나 Docker Socket을 전달하기보다 별도 빌드 Agent, 격리된 빌드 서비스 및 최소 권한을 검토한다. hostPath는 노드의 파일 경로에 의존하므로 이동성과 보안도 고려해야 한다. Pod에서 Docker Build 및 kubectl API 접근이 동작하는지는 다음 수업에서 별도로 확인했다.

## 8. 오류 대응과 당일 완료 범위

PVC YAML의 들여쓰기, kind 대소문자 및 Toleration·NodeSelector 오타를 수정했다. PV/PVC가 Bound인지, Pod가 원하는 노드에 배치됐는지 실제 조회한 뒤 판단했다.

~~~bash
kubectl get pv,pvc -A
kubectl get pods -n jenkins -o wide
kubectl get svc -n jenkins
~~~

기존 VM Jenkins의 Pipeline과 웹 배포는 완료됐다. 새 Jenkins Pod는 실행 상태까지 확인했으며 외부 접속용 Service, 초기 설정 및 Pod 내부의 API 권한 검증은 다음 학습일로 남았다.

참고자료 (2026-12-26 확인)

- [Jenkinsfile](https://www.jenkins.io/doc/book/pipeline/jenkinsfile/)
- [Kubernetes Volumes](https://kubernetes.io/docs/concepts/storage/volumes/)
- [Kubernetes Taints and Tolerations](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/)
