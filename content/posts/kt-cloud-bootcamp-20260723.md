---
title: "07.23 - ConfigMap·Secret과 MariaDB 연결, Git·CI/CD 기초"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.23"
description: "Kubernetes 설정 및 Registry 인증을 분리하고 MariaDB 외부 접속을 검증한 뒤 Git과 Jenkins 배포 흐름을 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 11주차"]
record_type: "daily"
study_date: "2026-07-23"
slug: "kt-cloud-bootcamp-20260723"
tags: ["Kubernetes", "ConfigMap", "Secret", "MariaDB", "Git", "Jenkins", "CI/CD"]
---

애플리케이션을 배포할 때 실행 이미지와 환경별 설정, 인증정보를 분리하면 동일한 이미지를 환경에 맞게 재사용할 수 있다. MariaDB Pod에 Secret을 연결하고 LoadBalancer를 통한 외부 접속을 확인한 뒤, 코드 변경을 자동 배포로 연결하는 Git과 Jenkins의 역할을 배웠다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. ConfigMap과 Secret

ConfigMap은 비민감 설정을 저장하는 Kubernetes 리소스다. Secret은 비밀번호, 토큰, 인증서 등 민감정보를 애플리케이션과 분리하기 위한 리소스다. Secret의 data 필드에 사용하는 Base64는 암호화가 아니므로 저장소에 평문으로 올리거나 로그에 출력하지 않는다.

| 리소스 | 사용 예 |
| --- | --- |
| ConfigMap | 환경 이름, 서비스 주소, 설정 파일 |
| Secret | DB 비밀번호, 인증 토큰, 인증서 |
| Registry Secret | Container Registry 이미지 다운로드 인증 |

환경변수에는 configMapKeyRef 또는 secretKeyRef로 특정 키를 주입할 수 있고, envFrom으로 여러 키를 읽거나 볼륨 파일로 마운트할 수 있다. 환경변수로 주입된 값의 변경은 기존 프로세스에 자동 반영되지 않는다. 파일 마운트 역시 subPath 사용 여부 및 애플리케이션의 설정 재로드 방식을 확인해야 한다.

~~~yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  APP_MODE: development
~~~

위 예시는 민감정보가 없는 환경 설정이다. 실제 Secret은 접근 가능한 비밀관리 체계에서 안전하게 생성하고 RBAC, 저장 시 암호화, 사용 내역과 교체 방법을 관리한다.

## 2. DB 인증과 이미지 다운로드 인증

실습에서 dbsec Secret의 dbrootpwd 키를 MariaDB의 MARIADB_ROOT_PASSWORD 환경변수로 참조했다. dockersec은 Registry 인증에 사용하도록 지정했다.

![Registry 이미지 다운로드 인증, DB 초기화 인증, LoadBalancer 연결 관계](../../images/kt-cloud-bootcamp-20260723/db-secret-service-flow.svg)

| 필드 | 역할 |
| --- | --- |
| secretKeyRef | 컨테이너가 사용하는 환경변수의 Secret 키 참조 |
| imagePullSecrets | kubelet이 사용하는 Registry 인증정보 참조 |
| metadata.namespace | Secret 및 이를 사용하는 Pod의 범위 |

Private Registry 인증 Secret은 실습에서 kubernetes.io/dockerconfigjson 유형을 사용했다. MariaDB의 root 비밀번호 환경변수는 최초 데이터 디렉터리 초기화에 쓰인다. 이미 초기화된 데이터가 존재하는 환경에서 Secret 값만 변경한다고 기존 DB 계정 비밀번호가 변경됐다고 판단하지 말고 DB 계정 자체의 변경 결과를 확인한다.

두 Secret의 역할은 다르다. Docker Registry 인증 오류를 DB 비밀번호 변경으로 해결할 수 없으며, DB 로그인 오류를 Registry Secret으로 해결할 수도 없다. Secret과 Pod는 같은 네임스페이스를 사용해야 한다.

## 3. MariaDB Pod와 Service 구성

이번 실습은 MariaDB 10.3 이미지를 사용했다. 아래 매니페스트는 당시 연결 관계를 설명하며 Secret 값은 포함하지 않았다. 과거 이미지 버전은 현재 운영용으로 권장한다는 의미가 아니다. 신규 설치는 유지보수 중인 버전, 마이그레이션과 호환성을 확인한다.

~~~yaml
apiVersion: v1
kind: Pod
metadata:
  name: mydb
  labels:
    app: db
spec:
  imagePullSecrets:
    - name: dockersec
  containers:
    - name: mariadb
      image: mariadb:10.3
      ports:
        - containerPort: 3306
      env:
        - name: MARIADB_ROOT_PASSWORD
          valueFrom:
            secretKeyRef:
              name: dbsec
              key: dbrootpwd
---
apiVersion: v1
kind: Service
metadata:
  name: mydb-lb
spec:
  type: LoadBalancer
  selector:
    app: db
  ports:
    - port: 33061
      targetPort: 3306
~~~

리소스가 존재하는 환경에서 필요한 Secret 이름과 키, 네임스페이스를 먼저 확인한다. containerPort는 포트의 메타데이터이며 애플리케이션 Listen을 설정하거나 외부 포트를 개방하는 것 자체가 아니다.

## 4. LoadBalancer의 포트 흐름

Service selector app=db와 Pod label이 일치해야 해당 Pod가 백엔드가 된다. 실습에서 MetalLB가 할당한 External IP와 Service 포트 33061을 통해 MariaDB의 Listen 포트 3306으로 요청을 전달했다.

| 값 | 실습에서의 역할 |
| --- | --- |
| 33061 | Service port |
| 32145 | 할당된 NodePort |
| 3306 | targetPort 및 MariaDB 수신 포트 |

kubectl 출력 33061:32145/TCP는 Service port와 NodePort의 쌍이다. HeidiSQL 클라이언트는 External IP와 33061로 접속했다. LoadBalancer 구현에 따라 NodePort 사용 여부는 달라질 수 있다.

## 5. 오류 해결과 검증

처음에는 imagePullSecret으로 작성해 API Server의 스키마 검증에서 unknown field 오류가 발생했다. 올바른 필드명은 복수형 imagePullSecrets이다. 객체 생성이 거부됐기 때문에 Pod 조회에서도 not found가 나타났다.

~~~bash
kubectl explain pod.spec.imagePullSecrets
kubectl get pod mydb -o wide
kubectl describe pod mydb
kubectl logs mydb
kubectl get svc mydb-lb
kubectl get endpointslices -l kubernetes.io/service-name=mydb-lb
~~~

수정 후 Pod는 1/1 Running이었고 MariaDB 로그에서 연결을 받을 준비가 된 것을 확인했다. Service의 Endpoint에 Pod의 3306 포트가 연결됐고 HeidiSQL로 실제 로그인 및 기본 데이터베이스 조회까지 성공했다.

SQL 문장은 Linux Shell이 아니라 DB 클라이언트 세션에서 실행해야 한다. 예를 들어 SHOW DATABASES는 MariaDB에 로그인한 후 입력한다.

~~~sql
SHOW DATABASES;
~~~

실습과 운영 환경은 구분한다. 운영 DB를 외부에 노출할 필요가 없다면 사설 네트워크·접근 제어를 우선 적용하고, root 대신 필요한 권한만 가진 계정을 사용한다. 영구 저장소, 백업 및 복구도 별도로 구성해야 한다.

## 6. Kubernetes 주변 기술

| 기술 | 주요 역할 |
| --- | --- |
| EKS / AKS | AWS / Azure의 관리형 Kubernetes |
| Prometheus | 메트릭 수집·조회 |
| Loki | 로그 수집 및 조회 |
| Grafana | 메트릭·로그 등 데이터 시각화 |
| SRE | 서비스 신뢰성을 엔지니어링으로 관리하는 접근 |
| Bash | Linux 명령과 작업 절차 자동화에 사용하는 Shell |

관측 도구는 장애를 판단할 근거를 제공하고, SRE(Site Reliability Engineering)는 목표 신뢰성과 운영 부담·변경 위험을 함께 관리한다. SLI는 측정 지표, SLO는 목표 수준, Error Budget은 목표 신뢰성에서 허용되는 실패 여유를 뜻한다.

## 7. Git의 로컬 기록과 원격 저장소

Git은 변경 이력을 관리하는 분산 버전 관리 시스템이고 GitHub는 Git 저장소 공유와 협업을 돕는 플랫폼이다. Working Tree에서 파일을 수정하고 Staging Area에 커밋할 변경을 선택한 뒤 Local Repository에 Commit을 기록한다.

| 명령 | 기능 |
| --- | --- |
| git status | 작업 및 스테이징 상태 |
| git add | 커밋할 변경 선택 |
| git commit | 로컬 이력 기록 |
| git push | 로컬 이력을 원격으로 전송 |
| git fetch | 원격 정보를 로컬에 내려받음 |
| git pull | 원격 변경을 가져와 현재 브랜치에 통합 |

Commit은 아직 원격 저장소에 전달됐다는 뜻이 아니다. Fetch는 현재 작업 브랜치를 바로 통합하지 않지만 Pull은 설정과 옵션에 따라 merge·rebase 등의 통합을 수행한다. 협업 중 원격 이력이 앞서 있으면 강제 push보다 변경사항을 먼저 확인한다.

~~~bash
git status
git diff
git diff --cached
git fetch origin
git log --oneline --all -10
~~~

Branch는 독립된 변경 흐름을 관리하고 Pull Request는 변경 내용을 리뷰하고 병합을 요청하는 협업 방식이다. 충돌이 발생하면 변경 의도를 확인한 뒤 해결하고 검증한다.

## 8. CI와 CD

CI(Continuous Integration, 지속적 통합)는 변경을 자주 통합하고 build·test로 품질을 확인하는 방식이다. CD는 Continuous Delivery(지속적 전달) 또는 Continuous Deployment(지속적 배포)를 가리킨다.

| 단계 | 핵심 |
| --- | --- |
| CI | 소스 검사, 빌드, 테스트, 이미지 생성 |
| Continuous Delivery | 배포 가능한 결과물을 유지, 운영 반영 승인 가능 |
| Continuous Deployment | 검증을 통과한 변경의 운영 배포까지 자동화 |

배포 파이프라인은 각 단계의 성공을 확인하고 다음 단계로 진행한다. 예를 들어 Docker Image를 빌드하고 Registry에 Push한 것은 배포 전 준비가 성공했다는 의미이며 사용자가 접속하는 서비스가 정상임을 증명하지는 않는다.

## 9. Jenkins와 Argo CD의 역할

Jenkins는 Job 또는 Pipeline을 실행하는 자동화 서버다. Jenkinsfile은 Pipeline의 Stage와 작업을 코드로 정의하여 Git에서 변경 이력을 관리할 수 있게 한다. 다음은 실행 구조만 보여주는 예시다.

~~~groovy
pipeline {
    agent any
    stages {
        stage('Check') {
            steps {
                echo 'Check source'
            }
        }
        stage('Build') {
            steps {
                echo 'Build artifact'
            }
        }
    }
}
~~~

위 예시는 실제 이미지를 만들거나 배포하지 않는다. Trigger는 수동 실행, Webhook 또는 Polling으로 구성할 수 있다. Jenkins는 VM이나 Kubernetes에 배포할 수 있고, 실행 Agent·Workspace·Credential·필요한 도구와 자원 권한을 별도로 관리한다.

Jenkins가 CI 결과물을 Registry에 올린 뒤 직접 배포할 수 있지만, GitOps에서는 검증된 이미지 태그를 매니페스트 저장소에 커밋하고 Argo CD가 목표 상태를 동기화하는 구조도 활용할 수 있다. 어느 방식이든 동일 리소스에 상충하는 변경 권한을 부여하지 않는 것이 중요하다.

## 10. 학습 정리

이번에는 Secret과 MariaDB의 데이터 경로, 실제 외부 접근을 확인했다. Git과 CI/CD는 이 배포 구성을 반복할 수 있도록 변경 이력과 자동화 단계를 연결하는 개념으로 학습했다. Jenkins를 사용한 Git Checkout과 Docker Build, 실제 배포는 다음 수업에서 진행했다.

참고자료 (2026-12-26 확인)

- [Kubernetes ConfigMaps](https://kubernetes.io/docs/concepts/configuration/configmap/)
- [Kubernetes Secrets](https://kubernetes.io/docs/concepts/configuration/secret/)
- [Kubernetes Service](https://kubernetes.io/docs/concepts/services-networking/service/)
- [Git pull](https://git-scm.com/docs/git-pull)
- [Jenkinsfile](https://www.jenkins.io/doc/book/pipeline/jenkinsfile/)
