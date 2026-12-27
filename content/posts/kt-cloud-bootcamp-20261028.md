---
title: 10.28 - Kubeflow 외부 접근·권한·서비스 장애 보충학습
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.28
description: Gateway·Profile 권한, Service 전환과 Registry 이미지 배포의 검증 기준을 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 23주차
record_type: daily
study_date: '2026-10-28'
slug: kt-cloud-bootcamp-20261028
tags:
- Kubernetes
- Kubeflow
- MLOps
- Registry
---

10월 28일도 결석 이후 자료를 바탕으로 Kubeflow 운영 내용을 보충했다. 전날의 설치·스토리지 내용은 반복하지 않고, 외부 접근과 권한 분리, 파이프라인 UI 장애 및 이미지 저장소에 집중한다. 이날 Kubeflow·MLOps 단원은 종료되었지만 개인 환경의 배포나 복구 성공은 확인되지 않았다.

## 외부 접근과 인증

Kubeflow Dashboard는 클러스터 외부 사용자가 개발환경에 접근하는 입구다. 강사 자료에서는 Istio Ingress Gateway의 Service를 ClusterIP에서 LoadBalancer로 변경하는 예시를 제시했다.

ClusterIP는 클러스터 내부의 Service 주소이고, LoadBalancer는 구현에 따라 외부 접근 주소를 제공한다. 자체 구축 환경의 MetalLB는 주소를 할당하고 네트워크에 알리는 역할을 한다. 사설 IP가 할당됐다고 인터넷에서 접근할 수 있다는 뜻은 아니며 라우팅, 방화벽, 포트와 TLS 인증서 구성이 필요하다.

![Kubeflow 외부 접근과 인증·권한의 관계](../../images/kt-cloud-bootcamp-20261028/access-profile.svg)

Dex는 로그인에 사용되는 신원 제공자다. 로그인 화면에 도달하는 것, 인증에 성공하는 것, 특정 작업공간의 리소스에 접근할 수 있는 것은 별개다.

## Profile과 사용자 작업공간

Kubeflow Profile은 사용자 또는 팀 작업공간을 나타내는 사용자 정의 Kubernetes 리소스다. Profile Controller는 관련 Namespace와 소유자 권한을 관리한다.

| 경계 | 검증 대상 |
| --- | --- |
| 인증(Authentication) | 로그인한 사용자 신원 |
| 인가(Authorization) | 요청한 리소스에 대한 권한 |
| Namespace | 작업공간과 리소스 범위 |
| RBAC | 사용자·역할·RoleBinding 연결 |

RBAC(Role-Based Access Control)는 사용자나 서비스 계정에 역할 기반 권한을 부여한다. Profile에는 소유자와 수정·조회 권한을 갖는 참여자를 지정할 수 있다. Namespace만 만들어도 모든 사용자 격리가 완성되는 것은 아니다. 실제 RBAC와 네트워크 정책, 저장소 접근 경계도 확인해야 한다.

## KFP Artifact UI 장애 사례

강사 자료에서는 사용자 Namespace의 파이프라인 UI 관련 Pod에서 이미지 Pull 문제를 다루었다. 대체 Deployment를 추가하고 기존 Deployment의 복제 수를 0으로 줄인 뒤 Service의 selector를 새 Pod 라벨로 변경했다. 새 Pod가 2/2 Running이라는 출력은 있었지만 실제 아티팩트 조회 기능까지 성공했다는 증거는 없다.

Deployment의 replicas는 유지할 Pod 수를 정하고 Service의 selector는 연결할 Pod를 선택한다. 새 Deployment를 만들었다고 Service가 자동으로 새 Pod에 연결되는 것은 아니다.

![대체 Pod와 Service Selector의 전환](../../images/kt-cloud-bootcamp-20261028/service-switch.svg)

다음은 실제 장애를 재현하는 명령이 아니라 전환 전후에 사용할 읽기 전용 확인 예다. 변수에는 승인된 실습 Namespace와 Service 이름을 넣는다.

```bash
kubectl get pods -n "$NS" --show-labels
kubectl get svc "$SERVICE" -n "$NS" -o yaml
kubectl get endpointslices -n "$NS" \
  -l "kubernetes.io/service-name=$SERVICE" -o wide
```

EndpointSlice는 Service의 백엔드 주소와 포트, 준비 상태를 관리한다. 교체 시 기존 Pod를 먼저 줄이면 연결할 Endpoint가 없는 구간이 발생할 수 있다. 운영에서는 새 Pod 준비와 이미지·Secret·API 호환성 확인 후 Service 대상을 전환하고, 실제 Artifact UI/API 및 오류율을 확인한다. 문제가 생기면 이전 selector와 준비된 백엔드로 돌아갈 수 있어야 한다.

## Private Registry와 노드 이미지 Pull

이미지 Registry는 컨테이너 이미지를 저장하고 배포하는 서버다. 강사 자료에는 Registry를 구축하고 Docker로 Nginx 이미지 태그를 생성해 Push하는 예제가 들어 있었다.

![이미지 Push와 Kubernetes 노드 Pull의 분리](../../images/kt-cloud-bootcamp-20261028/registry-path.svg)

Docker Engine에서 이미지 업로드가 성공해도 Kubernetes 노드의 containerd가 같은 이미지를 가져올 수 있다는 보장은 없다. 노드가 실제로 접속하는 Registry 주소, DNS, TLS 신뢰, 인증과 이미지 태그를 각각 확인해야 한다. Registry UI의 이미지 목록은 저장소에 이미지가 있다는 근거이지 모든 노드가 Pull에 성공했다는 증거가 아니다.

교육 자료의 insecure Registry 설정은 TLS 보호를 우회하는 테스트 구성이다. 운영에서는 TLS와 서버 신원 검증, 최소 권한 인증, 배포 이미지의 버전 또는 digest를 사용하고 노드별 Pull 및 애플리케이션 기동을 확인한다.

## 웹 보안과 Control Plane 자원 격리

강사 자료에는 일부 웹앱의 Secure Cookie 설정 조정과 Control Plane Taint 제거 사례가 등장한다. 두 경우 모두 장애의 근본 원인을 해결하기 전에 안전장치를 완화할 수 있으므로 그대로 운영에 적용하면 안 된다.

- Secure Cookie는 HTTPS에서 세션 쿠키를 전송하도록 제한한다. 로그인 문제가 있으면 TLS 종료 위치, 프록시 전달 헤더, 쿠키 설정과 로그를 먼저 확인한다. 앱별 환경변수는 버전과 구현이 다를 수 있다.
- Taint는 특정 노드에 Pod가 배치되는 것을 제한하는 설정이다. Control Plane에서 작업 Pod까지 실행하게 하면 제어 컴포넌트와 자원 경쟁이 발생할 수 있다. Worker 리소스 증설 또는 요청량 조정 등을 먼저 고려한다.

## 운영 관점에서의 복습

설치가 완료된 상태와 사용자 요청이 정상 처리되는 상태를 구분해야 한다. 접근 경로, 인증, 권한, Service와 Endpoint, 이미지 및 저장소, 실제 기능의 순서로 확인하면 문제 범위를 좁힐 수 있다.

### 참고자료

- [MetalLB — Concepts](https://metallb.io/concepts/)
- [Kubeflow — Profiles and Namespaces](https://www.kubeflow.org/docs/components/central-dash/profiles/)
- [Kubernetes — EndpointSlices](https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/)
- [Docker — dockerd reference](https://docs.docker.com/reference/cli/dockerd/)
- [Kubernetes — Taints and Tolerations](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/)
