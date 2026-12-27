---
title: "08.06 - Kubernetes RBAC와 Terraform 인스턴스 생명주기"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.06"
description: "ServiceAccount의 권한을 검증하고 Terraform으로 OpenStack 인스턴스 생성·수정·교체·삭제를 실습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 13주차"]
record_type: "daily"
study_date: "2026-08-06"
slug: "kt-cloud-bootcamp-20260806"
tags: ["Kubernetes", "RBAC", "Terraform", "OpenStack", "IaC"]
---

Kubernetes 마지막 수업에서 ServiceAccount에 필요한 권한만 제공하는 RBAC를 실습했다. 이후 Terraform으로 넘어가 OpenStack 인스턴스를 코드로 생성하고 설정에 따라 수정 또는 교체되는 과정을 확인했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Kubernetes의 인증과 인가

RBAC(Role-Based Access Control)는 역할 기반 접근 제어다. 인증으로 요청 주체를 식별하고 인가에서 그 주체가 특정 리소스에 특정 동작을 할 수 있는지 결정한다.

Linux root는 OS 사용자이며 Kubernetes의 관리자 인증서 또는 ServiceAccount와 동일한 신원이 아니다. kubeconfig의 Context를 확인해야 실제 API 요청자가 누구인지 판단할 수 있다.

| 리소스 | 적용 범위와 역할 |
| --- | --- |
| Role | Namespace 내 권한 정의 |
| ClusterRole | 클러스터 범위 또는 재사용 가능한 권한 정의 |
| RoleBinding | 특정 Namespace 안에서 Subject와 Role 또는 ClusterRole 연결 |
| ClusterRoleBinding | 클러스터 범위 권한 연결 |

## 2. ServiceAccount 권한 검증

ktinfra Namespace에 dev1 ServiceAccount를 만들고 Pod·Service·Deployment에 대한 Role을 RoleBinding으로 연결했다. core API 그룹의 Pod·Service와 apps 그룹의 Deployment는 구분해서 지정할 수 있다. ServiceAccount 자체가 관리자 권한을 주는 것은 아니다.

수업에서 정의한 권한을 API Group별로 나눈 복습 YAML이다. RoleBinding은 기존 ServiceAccount와 Role이 준비된 Namespace 안에서 권한을 연결한다.

~~~yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: dev1
  namespace: ktinfra
rules:
  - apiGroups: [""]
    resources: ["pods", "services"]
    verbs: ["create", "delete", "get", "patch", "list", "watch"]
  - apiGroups: ["apps"]
    resources: ["deployments"]
    verbs: ["create", "delete", "get", "patch", "list", "watch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: dev1
  namespace: ktinfra
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: dev1
subjects:
  - kind: ServiceAccount
    name: dev1
    namespace: ktinfra
~~~

![ServiceAccount에 Namespace Role을 연결하는 RoleBinding과 권한 범위](../../images/kt-cloud-bootcamp-20260806/rbac-rolebinding.svg)

실습에서는 관리자가 --as 옵션으로 해당 ServiceAccount를 가장해 실제 get 요청을 검사했다. 실제 토큰을 이용한 로그인은 아니며 요청자에게 impersonate 권한이 필요하다. 아래 can-i는 권한 판정을 직접 확인하는 복습 명령으로, 실제 get의 결과와 구분한다.

~~~bash
kubectl auth can-i list pods -n ktinfra --as=system:serviceaccount:ktinfra:dev1
kubectl auth can-i list persistentvolumes --as=system:serviceaccount:ktinfra:dev1
kubectl auth can-i list persistentvolumeclaims -n ktinfra --as=system:serviceaccount:ktinfra:dev1
~~~

| 대상 | 실제 조회 결과 |
| --- | --- |
| ktinfra Service·Deployment·Pod | 권한 통과, 리소스 없음 |
| PersistentVolume | Forbidden |
| PersistentVolumeClaim | Forbidden |
| 다른 Namespace Service | Forbidden |

PV는 클러스터 범위이며 PVC는 Namespace 범위지만 이번 Role에는 PVC 권한이 없었다. No resources found는 권한 오류와 다르다.

실제 명령 중 하나는 다음과 같았다. `--as`를 빼고 계정 이름을 위치 인수로 전달하면 리소스 이름처럼 해석되어 NotFound가 나올 수 있다. NotFound를 권한 거부로 해석하지 않는다.

~~~bash
kubectl get services -n ktinfra --as=system:serviceaccount:ktinfra:dev1
kubectl get pv --as=system:serviceaccount:ktinfra:dev1
kubectl get pvc -n ktinfra --as=system:serviceaccount:ktinfra:dev1
~~~

## 3. Terraform으로 전환

IaC(Infrastructure as Code)는 인프라 구성을 코드로 관리하는 방식이다. Terraform은 선언형 설정과 상태를 바탕으로 Provider를 통해 필요한 변경을 수행한다. HCL(HashiCorp Configuration Language)은 설정을 작성하는 언어다.

| 구성 | 역할 |
| --- | --- |
| terraform | CLI 및 Provider 요구 조건 |
| provider | API 연결 및 인증 구성 |
| resource | Terraform이 관리할 대상 |
| data | 기존 정보 조회 |
| output | 결과 값 출력 |

관리 VM에서 Terraform을 준비하고 OpenStack CLI 인증을 확인했다. 실습에서 OpenStack Provider 1.42.0을 설치했다. 인증값은 원고와 코드에 저장하지 않는다.

## 4. Plan과 Apply의 차이

~~~bash
terraform init
terraform fmt
terraform validate
terraform plan
~~~

init은 Provider와 의존성을 준비하며 validate는 설정의 형식과 내부 일관성을 확인한다. plan은 예상 변경을 보여준다. apply는 실제 API 호출을 일으키므로 대상 Project·Region·기존 객체와 비용, 삭제 영향을 확인한 뒤 승인해야 한다.

처음에는 Network 이름 오타로 생성이 실패했다. 설정 문자열이 문법상 유효하더라도 API에서 실제 Network가 존재한다는 뜻은 아니다. 이름을 수정한 후 Instance 생성에 성공했다. 불필요한 오류를 줄이려면 이름이나 UUID를 CLI로 확인하거나 Data Source를 사용한다.

## 5. 인스턴스 생명주기 실습

![Terraform 인스턴스 생성, 제자리 변경, 교체 및 삭제의 관계](../../images/kt-cloud-bootcamp-20260806/terraform-lifecycle.svg)

| 조작 | 실제 Terraform 결과 | 의미 |
| --- | --- | --- |
| 첫 생성 | 1 added | 인스턴스 생성 |
| Security Group 변경 | 1 changed | 인스턴스 유지, IP 유지 |
| Network 변경 | 1 added, 1 destroyed | 인스턴스 교체, IP 변경 |
| 정리 | 1 destroyed | 관리 인스턴스 삭제 |

이 결과는 해당 Provider 버전과 리소스 설정에서 관찰한 것이다. 모든 Network 변경이 모든 플랫폼에서 교체를 요구한다고 일반화할 수 없다. 교체 시 데이터와 접근 경로의 영향을 Plan에서 확인해야 한다.

## 6. State와 실제 데이터

State는 Terraform 리소스 주소를 실제 OpenStack 객체 ID와 연결하고 관리에 필요한 속성을 저장한다. Backup State는 VM 디스크의 Snapshot이 아니다. State에 비밀값이 포함될 수 있으므로 일반 Git 저장소에 커밋하지 않고 접근을 제한한다.

Horizon에서 삭제된 인스턴스가 잠시 보였던 경우에는 API와 State를 다시 조회해 정리 상태를 구분한다.

## 7. OpenStack 시작 장애와 보강 실습 구분

OpenStack 기동 직후 Horizon에서 HTTP 503이 나타났다. 웹 진입점까지 도달했으나 Backend가 준비되지 않았을 가능성이 있다. 정확한 원인은 로그 없이 확정할 수 없다. VM 부팅, 자원, 서비스 상태, API 인증을 순서대로 확인한다.

별도 Istio 보강에서는 Webhook 연결 실패와 NodeNotReady를 조사해 Worker의 System OOM을 확인했다. 불안정한 노드를 격리하고 Istio Control Plane을 안정적인 노드로 이동한 뒤 Gateway 생성 및 HTTP 응답을 확인했다. 재부하 시 장애가 재발해 전체 노드 정상화까지 완료한 것은 아니다. 이는 정규 RBAC·Terraform 진도와 구분되는 복구 기록이다.

## 참고자료

- [Kubernetes RBAC Authorization](https://kubernetes.io/docs/reference/access-authn-authz/rbac/)
- [Terraform Dependency Graph](https://developer.hashicorp.com/terraform/internals/graph)
