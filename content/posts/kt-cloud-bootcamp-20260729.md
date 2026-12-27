---
title: "07.29 - Helm Chart·Release·Repository와 Calico CNI 장애 복구"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.29"
description: "Helm Chart로 여러 Release를 설치하고 업그레이드·롤백 및 Repository 배포를 실습하면서 Calico 오류를 진단했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 12주차"]
record_type: "daily"
study_date: "2026-07-29"
slug: "kt-cloud-bootcamp-20260729"
tags: ["Helm", "Kubernetes", "Calico", "CNI", "Artifact Hub"]
---

Jenkins에서 Kubernetes 매니페스트를 적용해 자동 배포를 확인한 뒤, 이번에는 매니페스트를 재사용 가능한 Helm Chart로 묶었다. 동일 Chart의 값을 바꾸어 여러 Release를 설치하고 버전 변경과 롤백, 외부 Repository 설치까지 실습했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Chart, Release, Repository

Helm은 Kubernetes 리소스를 패키지로 관리하는 도구다. Chart에는 매니페스트 템플릿과 기본값 및 메타데이터를 포함하며, Release는 해당 Chart를 특정 설정으로 설치한 인스턴스다.

| 요소 | 의미 |
| --- | --- |
| Chart.yaml | Chart 이름, 버전 및 메타데이터 |
| values.yaml | 템플릿의 기본 설정값 |
| templates | 값에 따라 생성할 Kubernetes 매니페스트 |
| Release | 클러스터에 설치된 Chart 인스턴스 |
| Repository | 패키지와 색인 파일을 제공하는 저장소 |

실습 초기에 Helm 실행 파일이 여러 경로에 존재했다. 실제 사용할 명령과 버전을 확인하고 /usr/local/bin/helm을 사용했다. Repository 별칭 목록은 현재 사용자의 로컬 설정이므로 강사와 다를 수 있다.

~~~bash
command -v helm
helm version
helm repo list
~~~

## 2. Local Chart와 설정 재사용

web-chart를 생성하고 Deployment와 Service 템플릿을 구성했다. 템플릿의 .Values.replicaCount는 values.yaml 또는 설치 때 전달한 덮어쓰기 값을 참조한다. .Release.Name을 이름에 활용하면 동일 Chart의 인스턴스를 구분할 수 있다.

~~~bash
helm create web-chart
helm template nginx-a ./web-chart
helm install nginx-a ./web-chart
helm install nginx-b ./web-chart --set replicaCount=4
~~~

실습에서는 기본 replicaCount 2인 nginx-a와 4로 변경한 nginx-b를 설치했다. 위 명령은 당시 작성한 Chart가 존재한다는 전제이며 단순히 helm create의 기본 Chart와 동일한 내용은 아니다.

![Chart의 기본값과 설치별 Values가 여러 Release로 분리되고 패키지와 Repository를 통해 다시 설치되는 단계](../../images/kt-cloud-bootcamp-20260729/helm-chart-release.svg)

두 Release는 같은 템플릿을 공유하지만 서로 별도 리소스와 변경 이력을 가진다. template로 출력된 YAML과 install로 API에 생성된 실제 상태를 구분해야 한다.

## 3. Calico CNI 오류 진단

nginx-a와 nginx-b의 Pod 중 node3에 배치된 Pod가 ContainerCreating에 머물렀다. Deployment에 설정된 replica 수는 정상인데 특정 노드에 있는 Pod만 실패했다는 점이 원인 범위를 좁히는 단서였다.

~~~bash
kubectl get pods -o wide
kubectl describe pod "$POD_NAME"
kubectl get node node3
kubectl get pods -A -o wide
~~~

위의 POD_NAME 자리는 실제 이름으로 바꿔야 한다. Pod Event에서 FailedCreatePodSandBox와 Calico Unauthorized가 확인됐다. CNI(Container Network Interface)는 Pod의 네트워크 연결을 구성하는 인터페이스이며, 당시 증상은 Nginx 자체나 Service 포트 이전 단계의 Pod 네트워크 생성 실패였다.

| 진단 결과 | 판단 |
| --- | --- |
| 특정 노드에서만 실패 | 노드와 노드별 CNI 구성 집중 점검 |
| FailedCreatePodSandBox | Pod Sandbox·네트워크 생성 단계 확인 |
| Calico Unauthorized | CNI 인증 경로 및 구성 확인 |
| Node Ready | 신규 Pod의 CNI 생성 성공까지 보장하지 않음 |

## 4. 복구 조치와 재검증

당시 node3를 cordon하여 새로운 일반 Pod의 배치를 제한하고, 해당 노드의 calico-node Pod를 재생성했다. 새 Pod의 install-cni Init Container 로그에서 바이너리와 10-calico.conflist가 재구성된 것을 확인했다. 이후 실패했던 Pod가 Running으로 바뀌었고 uncordon하여 스케줄링을 재개했다.

두 Deployment 모두 목표 수인 2/2와 4/4를 만족했으며 두 LoadBalancer 주소에서 Nginx 응답을 확인했다. 정확한 인증 실패의 근본 원인까지 독립적으로 확정하거나 재부팅 이후의 영속성을 입증한 것은 아니다.

운영 환경에서 CNI 구성요소를 재시작하면 노드 네트워크에 영향을 줄 수 있다. 복구 전 해당 노드와 워크로드 영향, 장애 시 복구 방법을 확인하고 동시 재시작을 피한다. cordon은 이미 실행 중인 Pod를 옮기는 명령이 아니다.

## 5. Release Revision과 Rollback

새 nginx-c Release를 설치해 Revision 1과 Pod 2개를 확인했다. replicaCount를 3으로 바꾸어 upgrade하고 Revision 2 및 Pod 3개를 확인했다. 첫 번째 설정으로 rollback한 후 이전 목표 상태와 새 Revision이 생기는 것을 확인했다.

~~~bash
helm install nginx-c ./web-chart
helm history nginx-c
helm upgrade nginx-c ./web-chart --set replicaCount=3
helm history nginx-c
helm rollback nginx-c 1
helm history nginx-c
~~~

Rollback은 현재 Revision 번호를 과거 번호로 되돌리는 것이 아니라 과거 Release 구성을 새 Revision으로 반영하는 작업이다. 데이터베이스 변경이나 PVC 내부 데이터까지 되돌린다는 뜻은 아니다.

| 명령 | 역할 |
| --- | --- |
| helm install | 새 Release 생성 |
| helm upgrade | 기존 Release 변경 |
| helm rollback | 이전 Revision의 설정을 다시 적용 |
| helm uninstall | Release와 관리 대상 리소스를 정리 |
| helm repo remove | 로컬 Repository 별칭 제거 |

Release 삭제와 Repository 별칭 제거는 독립적이다. 운영에서는 삭제되는 리소스와 데이터 보존 여부를 먼저 확인한다.

## 6. Chart 패키지와 Repository

당시 web-chart 버전 0.1.0을 .tgz로 패키징하고 index.yaml을 생성했다. HTTP(S)로 패키지와 색인을 제공하면 Helm Repository로 사용할 수 있다. 아래 URL은 동작을 설명하기 위한 예시 주소다.

~~~bash
helm package ./web-chart
helm repo index . --url https://charts.example.com
~~~

GitHub Pages로 Chart Repository 파일을 제공하고 Artifact Hub에 Repository를 등록했다. Artifact Hub는 Chart 메타데이터를 검색·발견할 수 있게 하는 서비스이며 실제 Chart 패키지 호스팅과는 별개다.

## 7. 원격 Chart 설치와 최종 검증

실습에서는 원격 Repository를 weblocal이라는 이름으로 등록하고 검색·상세 조회를 거쳐 firstweb Release를 설치했다.

~~~bash
helm repo add weblocal https://charts.example.com
helm repo update
helm search repo weblocal
helm show values weblocal/web-chart
helm install firstweb weblocal/web-chart --version 0.1.0
~~~

실제 실습 Repository에서 Deployment 2/2, LoadBalancer External IP, 브라우저 Nginx 응답을 확인했다. 실습 종료 후 firstweb Release와 weblocal 로컬 별칭을 제거했다. 기존 Repository가 공개됐다는 사실과 모든 Chart 내용이 안전하다는 판단은 별개이므로 공개 전 Secret이나 내부 주소가 템플릿에 포함되지 않았는지 확인한다.

참고자료 (2026-12-26 확인)

- [Using Helm](https://helm.sh/docs/intro/using_helm/)
- [Helm Chart Repository Guide](https://helm.sh/docs/topics/chart_repository/)
- [Calico Troubleshooting](https://docs.tigera.io/calico/latest/operations/troubleshoot/troubleshooting)
