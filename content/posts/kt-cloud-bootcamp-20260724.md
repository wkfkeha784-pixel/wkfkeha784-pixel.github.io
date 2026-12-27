---
title: "07.24 - Jenkins·Docker·Ansible 기반 Kubernetes CI/CD 실습"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.24"
description: "Jenkins Freestyle로 Git Checkout, Docker 이미지 빌드·Push와 Ansible 원격 연결을 검증하고 Kubernetes 배포 및 HTTP 응답을 확인했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 11주차"]
record_type: "daily"
study_date: "2026-07-24"
slug: "kt-cloud-bootcamp-20260724"
tags: ["Jenkins", "CI/CD", "Docker", "Ansible", "Kubernetes", "Git"]
---

전날 Git과 CI/CD의 기본 구조를 배웠다. 이번에는 관리 VM의 Jenkins에서 Git 소스를 내려받고 Docker 이미지를 빌드해 Registry에 올렸다. 이후 Jenkins 실행 사용자로 Ansible 원격 연결을 확인하고 Kubernetes에 이미지를 배포해 실제 웹 응답까지 검증했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 실습 환경과 전체 흐름

관리 VM에서 Jenkins와 Docker를 실행하고, 별도의 Control Plane 1대와 Worker 3대로 구성된 Kubernetes 클러스터를 배포 대상으로 사용했다. Jenkins Web UI는 8888 포트, Docker 컨테이너 기능 검증은 관리 VM의 8001 포트를 사용했다.

![Jenkins의 Git Checkout과 Docker Image 빌드부터 Ansible을 통한 Kubernetes 배포 및 HTTP 검증까지의 단계](../../images/kt-cloud-bootcamp-20260724/jenkins-cicd-flow.svg)

| 단계 | 확인한 내용 |
| --- | --- |
| test1 | GitHub 소스 Checkout 및 Shell 실행 |
| test2 | Docker Image Build, Registry 인증, Push |
| test3 | Ansible 원격 명령으로 Kubernetes Node 4대 Ready 확인 |
| 후속 배포 | 동일 Jenkins 사용자 기준 Ansible 배포·Service 생성 |
| 기능 확인 | Deployment 3/3 및 외부 웹 요청 성공 |

Freestyle Job 세 개를 사용해 단계별 연결을 확인했다. 단일 Jenkinsfile로 모든 단계를 자동화하거나 Webhook으로 무인 운영 배포까지 검증한 실습은 아니었다.

## 2. Jenkins Web UI와 OS 실행 사용자

Jenkins Controller는 Job, Plugin, Credential, 실행 일정과 Agent를 관리한다. 실제 Job의 명령은 실행 노드의 운영체제 사용자 권한으로 실행된다.

실습에서는 Linux 서비스가 active이고 관리 VM의 8888 포트에서 Jenkins Web UI에 접속할 수 있었다. 사용자 로그인과 Linux 파일·Docker Socket·SSH 접근 권한은 별개다.

~~~bash
systemctl status jenkins
sudo ss -lntp | grep 8888
id jenkins
~~~

| 구성 | 의미 |
| --- | --- |
| Job | 실행할 작업 정의 |
| Build | Job의 개별 실행 |
| Workspace | 소스와 빌드 파일을 다루는 작업 경로 |
| Credential | 인증정보의 저장·참조 |
| Agent | 실제 실행을 담당하는 환경 |

운영 환경에서는 Controller에서 모든 빌드를 실행하기보다 별도의 Agent와 최소 권한을 적용한다. Web UI를 외부에 노출할 때는 TLS, 접근 제한 및 인증 정책이 필요하다.

## 3. test1 — GitHub Checkout과 Workspace

Freestyle Project의 Source Code Management에 Git 저장소와 브랜치를 구성하고 Execute Shell로 작업 디렉터리를 확인했다. Git Checkout 결과 Dockerfile, index.html, Jenkinsfile과 blog·shop 디렉터리가 Workspace에 존재했다.

~~~bash
pwd
whoami
ls -la
git rev-parse HEAD
~~~

당시 Workspace는 /var/lib/jenkins/workspace/test1이었고 실행 사용자는 jenkins였다. Console Output의 Finished: SUCCESS로 Git 소스 연결과 명령 실행이 정상임을 확인했다. Private Repository라면 읽기 권한 범위를 제한한 Credential이 추가로 필요하다.

## 4. Docker 권한 오류 해결

Docker 서비스가 active여도 Jenkins Job에 Docker Socket 접근 권한이 없으면 docker 명령은 실패할 수 있다. 이번에는 OS 사용자의 그룹 권한을 확인한 뒤 Jenkins 실행 사용자로 docker ps가 정상 동작하는 것을 검증했다.

~~~bash
systemctl status docker
id jenkins
sudo -u jenkins -H docker ps
~~~

docker 그룹은 일반적인 파일 읽기 권한보다 훨씬 강력하며 호스트에서 root 수준의 제어가 가능할 수 있다. 실습에서는 해당 그룹 권한을 사용했지만 운영에서는 격리된 빌드 Agent, rootless 방식, 원격 빌드 서비스 등 환경에 맞는 접근을 고려한다. Docker Socket을 모든 사용자에게 개방하거나 무조건 chmod 777로 해결하지 않는다.

패키지 목록 조회 중 Jenkins 저장소의 GPG 오류도 발생했다. Docker 서비스와 CLI가 정상 동작했기 때문에 별도 저장소의 서명 오류와 Docker 설치 상태를 구분했다. 저장소 오류는 서명 키와 설정을 확인하며 검증 자체를 끄는 방식으로 해결하지 않는다.

## 5. test2 — 이미지 빌드와 Registry Push

Jenkins가 GitHub에서 가져온 Dockerfile과 Build Context를 사용하여 이미지를 빌드했다. Docker Hub 인증에는 Jenkins Credential에서 전달된 Token을 사용했다.

아래는 인증정보와 저장소명을 직접 노출하지 않는 복습 예시다. 신뢰할 수 있는 빌드 스크립트와 제한된 Registry 권한, Credential Binding, 안전한 Docker 설정 경로를 준비한 상황을 전제로 한다.

~~~bash
set -e
set +x
: "${REGISTRY_USER:?missing Registry user}"
: "${REGISTRY_TOKEN:?missing Registry token}"
: "${IMAGE_REF:?missing Image reference}"
printf '%s' "$REGISTRY_TOKEN" | docker login -u "$REGISTRY_USER" --password-stdin
docker build -t "$IMAGE_REF" .
docker push "$IMAGE_REF"
~~~

실습에서 Login Succeeded, Push Digest 및 Finished: SUCCESS를 확인했다. 이미지 태그는 portal이었다. 같은 태그를 계속 덮어쓰면 배포 환경에서 어느 이미지가 실행 중인지 추적하기 어려워진다. 운영에서는 Git Commit SHA와 Build Number 같은 고유 태그, 필요 시 Digest를 사용한다. Credential을 코드에 하드코딩하지 않고 빌드 로그·임시 파일·인증 캐시도 관리한다.

## 6. Registry Push 이후 기능 검증

이미지를 관리 VM에서 컨테이너로 실행해 Host 8001을 Container 80으로 매핑했다. 기본 경로와 /blog/에 요청하여 실제 웹 페이지 응답을 확인했다. /blog/는 blog page를 반환했다.

~~~bash
curl -f http://localhost:8001/
curl -f http://localhost:8001/blog/
~~~

| 확인 단계 | 의미 |
| --- | --- |
| Build 종료 성공 | Dockerfile과 Build Context 처리 |
| Push Digest | Registry에서 이미지 콘텐츠 식별 |
| 컨테이너 실행 | 런타임이 이미지를 시작 |
| HTTP 응답 | 해당 실행 환경에서 웹 기능 동작 |

로컬 이미지로 컨테이너를 시작했다고 다른 노드가 Registry에서 이미지를 받아 실행할 수 있는 것까지 증명하지는 않는다. 다음 배포 단계에서는 실제 Kubernetes의 Pod 상태와 외부 기능을 확인해야 한다.

## 7. Ansible·SSH 연결과 실행 사용자

Ansible은 Inventory로 대상 호스트를 분류하고 SSH 등을 사용해 원격 작업을 실행한다. 관리 VM에서 Kubernetes Control Plane을 대상으로 등록하고 Jenkins Linux 사용자의 SSH Key로 연결했다.

처음에는 공개키를 대상 Control Plane이 아니라 관리 VM의 root 계정에 등록했다. 터미널의 Hostname을 확인하고 올바른 대상 계정에 공개키를 등록한 뒤 인증을 재검증했다. 일반 사용자로 Ansible 명령을 실행했을 때도 해당 사용자에게 올바른 키가 없어 인증이 실패했다.

~~~bash
sudo -u jenkins -H ansible master -m ansible.builtin.ping
~~~

이 명령은 해당 Inventory와 인증 구성이 준비된 실습 환경에서 사용한 점검이다. 결과는 pong이었다. Ansible ping은 ICMP Ping이 아니라 원격 로그인 및 Python 모듈 실행이 가능한지를 확인하는 모듈이다.

운영 환경에서는 대상 서버의 Host Key 확인을 생략하지 않고 배포 전용 계정 및 제한된 권한을 사용한다. 개인키는 실행 주체의 안전한 저장소에서 관리하고 공개키만 대상 계정에 등록한다.

## 8. SSH는 되는데 kubectl이 실패한 이유

SSH와 Ansible 연결이 성공한 이후 kubectl이 localhost:8080에 연결하려다 실패했다. 원격 비대화형 세션에서 클러스터 접근 설정인 kubeconfig를 찾지 못했기 때문이다.

당시에는 Control Plane root 계정에서 /etc/kubernetes/admin.conf를 지정해 API Server 주소와 인증정보를 제공했다. Jenkins의 test3 Job에서 원격 명령을 실행한 결과 Kubernetes 노드 4대가 Ready로 나타났고 Build가 SUCCESS로 끝났다.

원격 SSH 인증 성공은 클러스터 API 인증 및 권한 성공과 별개다. admin.conf는 강한 관리자 권한을 부여하므로 운영 Jenkins에 복사해 상시 사용하지 않는다. 배포 전용 Identity, 네임스페이스 범위 RBAC(Role-Based Access Control), 안전한 kubeconfig 보관을 구성한다.

## 9. Kubernetes Deployment와 LoadBalancer

동일 Jenkins 사용자로 Ansible을 실행해 Control Plane에서 jenkins-deploy Deployment를 replica 3으로 생성했다. 이후 jenkinstest LoadBalancer Service를 연결했다. 당일에는 create와 expose 형태의 명령을 사용했다.

아래는 반복 실행에 적합한 선언형 구성으로 바꾼 예시다. 실제 이미지명은 배포가 승인된 Registry와 고유 태그로 바꿔 사용한다.

~~~yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: jenkins-deploy
spec:
  replicas: 3
  selector:
    matchLabels:
      app: jenkins-deploy
  template:
    metadata:
      labels:
        app: jenkins-deploy
    spec:
      containers:
        - name: web
          image: example-org/example-web:build-001
          ports:
            - containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: jenkinstest
spec:
  type: LoadBalancer
  selector:
    app: jenkins-deploy
  ports:
    - port: 80
      targetPort: 80
~~~

배포 명령을 전달하는 Jenkins와 실제 Pod를 생성하는 Kubernetes의 역할은 다르다. Kubernetes API Server가 리소스를 받고 Controller, Scheduler, kubelet이 목표 상태를 구현한다.

## 10. 배포 상태 및 실제 외부 접속

Deployment 생성 직후 0/3과 ContainerCreating 상태가 관찰됐다. 이 상태만으로 배포 실패라고 판단하지 않고 Event와 Rollout 상태를 확인했다. 이후 Deployment는 3/3, Pod 세 개는 Running이었고 Service에 External IP가 할당됐다. 외부 브라우저 및 curl로 /와 /blog/가 응답하는 것을 실제 확인했다.

다음 명령들은 접근이 승인된 배포 환경에서 실행하는 읽기 전용 점검 예시다.

~~~bash
kubectl rollout status deployment/jenkins-deploy --timeout=120s
kubectl get deploy,pod,svc -o wide
kubectl get endpointslices -l kubernetes.io/service-name=jenkinstest
~~~

| 증상 | 확인할 계층 |
| --- | --- |
| Docker Socket Permission denied | OS 실행 사용자 및 권한 |
| SSH 인증 실패 | 접속 대상, 사용자, Key 및 Host Key |
| localhost:8080 연결 실패 | kubeconfig와 API Server 설정 |
| ContainerCreating 장기 지속 | Pod Event, 이미지·볼륨·네트워크 |
| 외부 요청 실패 | LoadBalancer, EndpointSlice 및 실제 앱 응답 |

## 11. 반복 실행 가능한 CI/CD 설계

이번 Freestyle 실습은 구간마다 실행 주체와 성공 조건을 연결하는 데 의미가 있었다. 반복 배포용으로는 다음을 개선할 수 있다.

- Git에 Jenkinsfile과 배포 매니페스트를 버전 관리한다.
- 빌드 이미지에는 불변에 가까운 고유 태그나 Digest를 사용한다.
- Registry와 Kubernetes 배포 권한을 분리하고 배포 Identity에 최소 권한을 준다.
- create/expose 대신 선언형 매니페스트를 apply하는 구조를 이용한다.
- Rollout, 준비 상태, 대표 HTTP 응답 검사를 다음 배포 단계의 Gate로 둔다.
- 실패하면 이전 검증된 이미지와 설정으로의 복구 경로를 준비한다.

단일 Pipeline 통합과 Kubernetes 내부 Jenkins 배포·영구 저장소 등은 다음 학습 주제다. 당일에는 Git Checkout, 이미지 Build·Push, Ansible 원격 점검과 실제 Kubernetes 외부 웹 응답까지 연결했다.

참고자료 (2026-12-26 확인)

- [Jenkins Credentials](https://www.jenkins.io/doc/book/using/using-credentials/)
- [Docker Linux post-installation steps](https://docs.docker.com/engine/install/linux-postinstall/)
- [Docker login](https://docs.docker.com/reference/cli/docker/login/)
- [Ansible ping module](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/ping_module.html)
- [Kubernetes kubeconfig](https://kubernetes.io/docs/concepts/configuration/organize-cluster-access-kubeconfig/)
