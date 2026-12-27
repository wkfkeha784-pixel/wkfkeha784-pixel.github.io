---
title: "07.28 - Jenkins ServiceAccount·RBAC와 GitHub Webhook 자동 배포"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.28"
description: "Kubernetes 내부 Jenkins에 접근 서비스와 API 권한을 연결하고 Poll SCM·Webhook을 통한 자동 배포를 검증했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 12주차"]
record_type: "daily"
study_date: "2026-07-28"
slug: "kt-cloud-bootcamp-20260728"
tags: ["Jenkins", "Kubernetes", "RBAC", "ServiceAccount", "Webhook", "CI/CD"]
---

전날 NFS PVC를 연결한 Jenkins Pod를 실행했다. 이번에는 외부 접근 경로와 Kubernetes API 권한을 구성하고 Git 변경으로 자동 배포가 시작되는 것을 확인했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Jenkins Service와 초기 설정

LoadBalancer Service를 구성해 Jenkins의 8080 포트로 접속했다. 초기 비밀번호로 잠금을 해제하고 추천 Plugin 설치, 관리자 계정 생성, Jenkins URL 저장을 완료했다. Jenkins PVC는 Bound, Pod는 1/1 Running 상태였다.

Webhook 실습에서는 Service를 고정 NodePort 30080으로 전환했다. Service port는 서비스의 수신 포트, targetPort는 Pod의 수신 포트, nodePort는 노드에서 외부 요청을 받는 포트다.

~~~yaml
apiVersion: v1
kind: Service
metadata:
  name: jenkins-service
  namespace: jenkins
spec:
  type: NodePort
  selector:
    app: jenkins
  ports:
    - port: 8080
      targetPort: 8080
      nodePort: 30080
~~~

위는 연결 구조를 설명하는 예시다. 실제 Deployment의 라벨·포트·네임스페이스를 확인한 뒤 사용하며, 외부 접근은 필요한 네트워크로 제한한다.

## 2. Linux 사용자와 Kubernetes Identity

Linux root가 컨테이너 안에서 kubectl을 실행해도 Kubernetes API의 관리자가 되는 것은 아니다. API는 별도 인증 정보를 확인하고 RBAC(Role-Based Access Control, 역할 기반 접근 제어)로 요청을 허용하거나 거부한다.

| 객체 | 역할 |
| --- | --- |
| ServiceAccount | Pod가 사용할 API Identity |
| Role | Namespace 범위에서 허용할 API 작업 |
| ClusterRole | 여러 범위에서 활용할 수 있는 권한 정의 |
| RoleBinding | 특정 Namespace에서 권한을 주체에 연결 |
| ClusterRoleBinding | 클러스터 범위 권한 연결 |

당일에는 default와 jenkins Namespace의 jenkins ServiceAccount를 cluster-admin에 연결하고 Jenkins Deployment에 serviceAccountName을 지정했다. 이는 실습을 위한 강한 권한이며 운영 환경의 기본 구성으로 사용해서는 안 된다.

## 3. 최소 권한 배포 구조

운영에서는 배포할 Namespace에 필요한 Deployment 및 Service 권한만 Role로 선언하고 Jenkins Namespace의 ServiceAccount를 RoleBinding의 subject로 참조할 수 있다. 예시는 배포 조회 권한의 시작점이다. 실제 변경 작업에 필요한 verb와 resource는 도구의 요청 및 승인 범위로 결정한다.

~~~yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: deployment-reader
  namespace: default
rules:
  - apiGroups: ["apps"]
    resources: ["deployments"]
    verbs: ["get", "list", "watch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: jenkins-deployment-reader
  namespace: default
subjects:
  - kind: ServiceAccount
    name: jenkins
    namespace: jenkins
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: deployment-reader
~~~

위 읽기 권한만으로 kubectl apply를 수행할 수는 없다. 배포에 필요한 변경 권한을 명시적으로 추가해야 한다. 변경 전 테스트 클러스터에서 권한을 확인한다.

~~~bash
kubectl auth whoami
kubectl auth can-i get deployments -n default
kubectl get pod -n jenkins -o wide
~~~

Pod의 ServiceAccount를 변경하면 Deployment에서 새 Pod를 생성해 해당 Identity를 사용한다.

## 4. Poll SCM과 Webhook

Polling은 Jenkins가 일정 간격으로 Git 저장소를 확인하는 방식이고 Webhook은 GitHub가 이벤트를 HTTP 요청으로 전달하는 방식이다. Poll SCM으로 replica 3에서 5로 변경이 자동 반영되는 것부터 확인했다.

| 방식 | 실행 조건 | 고려할 점 |
| --- | --- | --- |
| Manual | 사용자 직접 실행 | 초기 테스트·승인 |
| Poll SCM | 주기적 SCM 변경 확인 | 지연·조회 부하 |
| Webhook | Git Push 등의 이벤트 | 전달 경로·인증·중복 처리 |

내부 Jenkins로 GitHub의 이벤트를 전달하기 위해 ngrok HTTP Tunnel을 사용했다. 실습에서는 NodePort 30080으로 전달하고 GitHub Webhook의 /github-webhook/ 경로를 등록했다.

![GitHub Push 이벤트가 HTTPS 터널로 전달되고 Jenkins Pod의 ServiceAccount를 통해 Kubernetes API에 적용되는 경로](../../images/kt-cloud-bootcamp-20260728/webhook-api-flow.svg)

실제 공개 Tunnel은 외부에서 Jenkins에 접근할 수 있는 경로를 만들므로 실습 종료 후 정리하고 사용자 인증, Webhook Secret 검증, TLS, 네트워크 접근 범위 및 등록된 이벤트를 관리해야 한다. Tunnel을 열었다고 모든 접속을 신뢰해서는 안 된다.

## 5. Pipeline 오류 수정 및 자동 배포 확인

GitHub의 소스 Checkout 후 kubectl apply를 실행하는 Pipeline에서 ssh를 잘못 사용해 실패했다. Jenkins Pipeline에서 로컬 Shell 명령을 실행하는 기본 Step은 sh다.

~~~groovy
pipeline {
    agent any
    stages {
        stage('Validate') {
            steps {
                sh 'kubectl apply --dry-run=server -f webhook1.yml'
            }
        }
    }
}
~~~

위 예시는 서버 Dry Run 단계만 표현한 복습 코드다. 실제 배포에서는 이후 승인된 적용과 Rollout 검사를 분리한다.

오타 수정 후 수동 Build #2가 성공했다. 이후 GitHub Push로 Build #3이 자동 시작됐으며 Console의 Started by GitHub push와 nginx-deploy 5/5, Pod 5개 Running을 확인했다. 매니페스트 변경과 Trigger의 증거를 별도로 확인한 셈이다.

kubectl apply의 created는 새 객체 생성, configured는 변경 반영, unchanged는 적용할 변경이 없다는 뜻이다. unchanged라도 목표 상태가 맞는지 별도로 확인한다.

## 6. Docker Build Quiz와 검증 경계

별도 Quiz에서 소스의 Dockerfile과 index.html을 이용해 0728-webhook 태그의 커스텀 Nginx 이미지를 빌드했다. 해당 이미지가 호스트 Docker 데몬에 나타나는 것과 Build SUCCESS를 확인했다. 새 이미지의 Docker Hub Push 및 해당 이미지를 사용한 Kubernetes Rollout은 당일 수행하지 않았다.

## 7. 장애 확인 순서

| 현상 | 확인 범위 |
| --- | --- |
| API Forbidden | ServiceAccount·Namespace·RBAC |
| Webhook 전달 안 됨 | GitHub Delivery·Tunnel·NodePort |
| 전달은 됐지만 Build 없음 | Job Trigger·SCM·이벤트 조건 |
| Pipeline 오류 | Step 이름·Console Output |
| Pod 수 변경 안 됨 | 적용 파일·Namespace·Deployment 상태 |

실습의 자동화는 Git 변경에서 실제 replica 변경을 확인하는 데 초점이 있었다. 운영 배포에서는 보호 브랜치, 테스트, 검증된 이미지 식별자, 승인 또는 자동 승격 조건, 롤백 계획을 함께 둔다.

참고자료 (2026-12-26 확인)

- [Kubernetes RBAC](https://kubernetes.io/docs/reference/access-authn-authz/rbac/)
- [GitHub Webhook delivery 검증](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries)
- [Jenkinsfile](https://www.jenkins.io/doc/book/pipeline/jenkinsfile/)
