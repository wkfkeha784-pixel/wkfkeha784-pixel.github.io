---
title: QueuePilot - Terraform Drift 탐지와 Worker VM 복구
date: 2026-12-29
draft: false
record_period: 2026.08.12~08.13
description: OpenStack Worker VM 부재와 Kubernetes Node 등록 문제를 구분하고 Terraform으로 단일 VM을 복구한 기록.
categories:
- Lab & Projects
series:
- QueuePilot
record_type: project
series_order: 3
study_date: '2026-08-12'
slug: queuepilot-terraform-drift-recovery
tags:
- Terraform
- OpenStack
- Kubernetes
---

[QueuePilot](../queuepilot-project/)에서 Kubernetes 운영과 Terraform을 담당하면서 이틀 연속 `worker-03`이 정상적으로 등록되지 않은 상황을 경험했다. 화면에서 보이는 증상은 비슷했지만 첫날은 Kubernetes의 Node 등록 문제였고, 다음 날은 OpenStack에서 VM 자체가 사라진 문제였다. 같은 복구 절차를 적용할 수 없었다.

## VM 생성부터 Kubernetes 가입까지

기존 OpenStack 환경에 Worker를 추가할 때는 콘솔에서 수동으로 VM을 만드는 대신 Terraform을 사용했다. VM 구성을 코드에 남겨 두면 새로 만들거나 교체할 때도 같은 기준을 적용할 수 있기 때문이다.

8월 12일에는 Terraform으로 Worker VM을 생성한 뒤 Bootstrap(초기 환경 구성), `kubeadm join`, Node 등록 순서로 진행했다. 가입에 필요한 입력과 OpenStack 인증정보는 코드에 직접 넣지 않고 Git에서 제외되는 변수 입력으로 분리했다.

VM의 OpenStack 상태가 `ACTIVE`인 것만으로는 Worker 구성이 끝났다고 볼 수 없다. Kubernetes에서 Node가 `Ready`까지 도달하는 것을 확인한 뒤 기존 서비스의 Pod 배치에 영향을 주지 않도록 cordon 상태로 보존했다.

## 8월 12일: VM은 살아 있는데 Node가 사라졌다

초기 가입이 성공한 이후 `kubectl get nodes`에서 `worker-03`이 보이지 않았다. VM을 다시 만들기 전에 각 계층의 상태를 확인했다.

| 확인한 위치 | 당시 상태 |
| --- | --- |
| OpenStack | VM ACTIVE, 네트워크 정상 |
| VM 내부 | OS, kubelet, kubelet 인증서 정상 |
| Kubernetes API | 기존 Worker의 Node 객체가 없음 |

OpenStack의 VM은 실제 컴퓨팅 자원이고, Kubernetes의 Node는 클러스터가 해당 머신을 Worker로 인식하기 위해 API 서버에 등록하는 객체다. VM이 살아 있어도 Node 객체만 사라질 수 있다.

기존 VM과 인증서가 정상인 상황에서 Terraform으로 VM을 교체하면 장애가 없던 계층까지 변경하게 된다. kubelet을 재시작해 API 서버에 다시 접속하도록 했고, kubelet의 self-registration(자체 등록)으로 Node 객체가 생성되어 Ready 상태로 돌아왔다.

당시 Kubernetes API 감사 로그가 없었으므로 누가 어떤 경로로 Node 객체를 제거했는지는 특정하지 못했다. 복구에는 확인한 상태만을 근거로 사용했다.

## 8월 13일: 실제 인프라가 코드와 달라졌다

다음 날에는 OpenStack에서 `worker-03` VM과 기존 네트워크 Port를 찾을 수 없었다. OpenStack 기록에서는 기존 VM에 대한 DELETE 요청을 확인했다. 전날과 달리 kubelet을 실행할 머신 자체가 없었다. Terraform이 관리 대상으로 추적하던 VM이 Terraform 외부에서 삭제된 Drift 사례였다.

Terraform의 동작을 이해하려면 다음 세 가지를 구분해야 한다.

| 구분 | 역할 | 당시 상태 |
| --- | --- | --- |
| Configuration | HCL(Terraform 구성 언어)로 정의한 목표 상태 | Worker VM이 존재해야 함 |
| Terraform State | 구성의 리소스 주소와 실제 자원 식별자·속성 등을 연결하는 관리 기록 | 기존 Worker VM을 관리 대상으로 추적 중 |
| Actual State | Provider가 OpenStack API 등을 통해 확인하는 실제 인프라 상태 | VM과 Port 부재 |

State에 리소스 정보가 있다고 해서 실제 VM이 존재한다는 뜻은 아니다. **목표 상태의 기준은 Configuration이고, State는 관리 대상을 식별하기 위한 기록이다.** Terraform은 일반적인 Plan에서 Provider를 통해 실제 상태를 조회하고 Configuration과 비교해 차이를 해소할 변경안을 계산한다.

Kubernetes Controller도 선언된 상태에 맞추어 실제 상태를 조정하지만, Terraform 자체는 기본적으로 상시 조정하는 Controller가 아니다. 사용자가 실행하거나 CI가 호출할 때 Plan과 Apply가 이루어진다.

### 복구 방법을 정하기

OpenStack 콘솔에서 VM을 수동 생성하는 방법도 가능하다. 하지만 Terraform이 이미 해당 리소스를 관리하고 있었으므로 수동 생성 후에는 새 VM의 구성이 HCL과 일치하는지 확인하고 관리 관계도 다시 맞춰야 한다.

State만 갱신하는 Refresh-only 방식은 외부 변경을 관리 기록에 반영하는 데 사용할 수 있지만, 그 자체로 VM을 다시 만들지는 않는다. 이번 목표는 삭제된 VM을 그대로 두는 것이 아니라 구성에 정의된 Worker를 되살리는 것이었다.

따라서 기존 Configuration을 기준으로 일반 Plan을 실행하고, 필요한 변경이 단일 VM 생성인지 확인한 뒤 그 계획을 적용하는 방식을 선택했다. 전체 인프라를 초기화하거나 State를 임의로 지울 필요가 없었다.

## Plan으로 변경 범위를 확인하고 재생성하기

기존 서비스가 동작 중이었기 때문에 복구할 VM의 생성만큼 중요한 것이 다른 정상 자원을 변경하지 않는 일이었다.

먼저 원격 저장소의 main과 로컬 코드를 확인하고 Terraform State와 관련 파일을 백업했다. 필요한 변수의 일치 여부는 비밀값을 출력하지 않고 확인했다. VM과 Port가 실제로 없는 상태를 재확인한 후 Plan을 파일에 저장했다.

당시 작업 기록에 남은 Plan의 결과는 다음과 같다.

~~~text
1 to add
0 to change
0 to destroy
~~~

추가 대상은 `openstack_compute_instance_v2`로 관리하던 Worker VM 한 대였다. 기존 자원의 변경이나 삭제가 계획에 포함되지 않았기 때문에 복구 범위를 단일 Worker로 제한할 수 있었다.

저장한 Plan을 사용하는 일반적인 Terraform CLI 흐름은 다음과 같다. 파일명은 설명을 위한 예시다.

~~~bash
terraform plan -out=recovery.tfplan
terraform show recovery.tfplan
# 대상과 변경 범위를 확인한 뒤
terraform apply recovery.tfplan
~~~

Plan을 확인하고 별도의 Apply에서 새 Plan을 만들게 두기보다 저장해 둔 계획을 적용하면 검토한 변경안을 기준으로 실행할 수 있다. State와 Plan에는 민감한 정보가 포함될 수 있으므로 공개 저장소에 올리지 않는다.

![Terraform Drift 탐지부터 Worker 재가입과 상태 확인까지](../../images/queuepilot-keda-drift-recovery/drift-recovery.svg)

실제 복구에서는 기존 VM과 연결돼 있던 stale Node 객체를 정리한 뒤 확인한 Plan을 적용했다. OpenStack에 Worker VM이 다시 생성되었고 기존 VM과 다른 식별자와 IP가 할당됐다.

이 과정에서 Terraform은 VM을 다시 만드는 역할을 했다. 저장된 VM 상태를 복원하거나 Kubernetes Node 객체 자체를 복구하는 작업과는 구분된다.

## Kubernetes 재가입과 복구 노드의 상태

새 VM이 생긴 다음에는 `kubeadm join`을 통해 클러스터에 가입시켰다. 일반적으로 kubeadm의 Worker 가입 과정에서는 클러스터 정보를 확인하고 kubelet의 TLS 인증을 구성해 API 서버와 통신할 수 있도록 한다.

전날의 복구에서는 이미 가입된 VM의 kubelet을 재시작하면 됐지만, 이번에는 새 머신이므로 클러스터 가입부터 다시 진행해야 했다.

최종 작업 기록에 남은 Node 상태는 다음과 같다.

~~~text
Ready,SchedulingDisabled
~~~

Ready는 Kubernetes에 Node가 등록되어 정상 상태임을 나타낸다. SchedulingDisabled는 cordon을 통해 일반 Pod가 새로 배치되지 않게 설정한 상태다. cordon은 이미 실행 중인 Pod를 내보내는 drain과도 다르다.

복구한 Worker는 발표 당시 운영 경로의 안정을 위해 cordon 상태를 유지했다. 이 노드에 QueuePilot 애플리케이션 Pod를 새로 배치하지 않았다. 따라서 이번 복구에서 확인한 결과는 VM 재생성과 클러스터 재가입까지다.

## 담당한 작업 범위

팀이 구축한 OpenStack·Kubernetes 환경에서 나는 Worker 상태를 진단하고 Plan의 변경 범위를 확인했다. 이번 Terraform 적용 대상은 단일 Worker Compute Instance였다. 나는 VM 재생성과 Kubernetes 재가입·Ready 상태를 검증했다. 전체 서비스와 클러스터 구축, 최종 상태 시험은 팀 성과다.

## 참고자료

- [HashiCorp - Purpose of Terraform State](https://developer.hashicorp.com/terraform/language/state/purpose)
- [HashiCorp - terraform plan](https://developer.hashicorp.com/terraform/cli/commands/plan)
- [Kubernetes - Nodes](https://kubernetes.io/docs/concepts/architecture/nodes/)
- [Kubernetes - kubeadm join](https://kubernetes.io/docs/reference/setup-tools/kubeadm/kubeadm-join/)
