---
title: "09.08 - EKS Node Auto Scaling·Karpenter"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.08"
description: "Pending Pod에 맞춰 Worker Node를 공급하고 축소 및 삭제 실패를 분석했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 16주차"]
record_type: "daily"
study_date: "2026-09-08"
slug: "kt-cloud-bootcamp-20260908"
tags: ["AWS", "EKS", "Karpenter", "Cluster Autoscaler", "Kubernetes", "Spot"]
---

전날 EKS에 배포한 애플리케이션의 용량을 확장하는 방법을 학습했다. Pod를 늘리는 것과 Pod를 실행할 노드를 늘리는 것은 서로 다른 문제다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Pod Scaling과 Node Scaling

| 도구 | 조절 대상 |
| --- | --- |
| HPA (Horizontal Pod Autoscaler) | Pod 복제본 수 |
| VPA (Vertical Pod Autoscaler) | Pod의 CPU·메모리 요청량 등 |
| KEDA (Kubernetes Event-driven Autoscaling) | 이벤트·외부 지표 기반 Pod 확장 |
| Cluster Autoscaler·Karpenter | 워커 노드 용량 |

Pod가 Pending인 이유는 자원 부족만 있는 것은 아니다. 스케줄러 이벤트에서 리소스 요청량, node affinity, taint와 toleration, 스토리지 제약을 함께 확인해야 한다.

## 2. Cluster Autoscaler와 Karpenter

Cluster Autoscaler는 기존 노드 그룹의 크기를 조절하여 스케줄할 자원을 공급한다. Karpenter는 스케줄되지 못한 Pod의 요구 조건에 맞춰 노드 유형과 용량을 선택한다.

두 도구 모두 노드 축소 시 Pod를 이동할 수 있는지, 중단 정책과 스케줄 제약을 고려해야 한다. 빈 노드만 삭제한다거나 항상 비용이 줄어든다고 단정할 수 없다.

## 3. Controller와 IAM

실습 클러스터는 m5.large Managed Node Group 두 대를 기반 용량으로 사용했다. Controller가 동적으로 생성하는 노드에만 의존하면 노드 축소나 장애 시 운영이 어려울 수 있다.

강의에서는 CloudFormation으로 필요한 AWS 자원을 준비하고 OIDC 기반 Service Account와 IAM Role을 연결했다. Controller가 자원 생성 API를 호출할 권한과 새 EC2 노드가 클러스터에 참여할 권한을 구분한다.

## 4. 설치 문제와 Node 정책

당시 Karpenter Chart는 v0.34.0이었다. 자동 설치 중 Controller 문제가 발생해 Helm 렌더링 결과에서 YAML이 아닌 출력 행을 제거하고 자원 요청량과 Node Affinity를 수정했다. Controller가 1/1 Running인 상태를 확인했다.

NodePool은 허용할 인스턴스 범주, 아키텍처, 용량 유형 및 중단 정책을 정의한다. EC2NodeClass는 AWS의 Subnet, Security Group, AMI 및 노드 역할 등 인프라 설정을 지정한다. 실습의 API 버전과 현재 배포 버전에 필요한 필드는 다를 수 있으므로 최신 설정 예제를 그대로 혼합하지 않는다.

당시 NodePool의 요구 조건 일부는 아래와 같았다. Karpenter v0.34.0의 v1beta1 설정을 설명하는 발췌로, 완전한 설치 매니페스트가 아니다.

~~~yaml
apiVersion: karpenter.sh/v1beta1
kind: NodePool
metadata:
  name: default
spec:
  template:
    spec:
      requirements:
        - key: kubernetes.io/arch
          operator: In
          values: ["amd64"]
        - key: kubernetes.io/os
          operator: In
          values: ["linux"]
~~~

NodePool은 스케줄될 수 있는 노드의 조건을 정한다. EC2NodeClass의 Subnet·Security Group 발견 조건과 노드 역할이 실제 EC2 배치 및 참여에 사용된다. 구버전 설정을 최신 API에 바로 적용하지 않는다.

## 5. 확장과 축소 확인

![Pending Pod에서 신규 노드 공급과 축소까지의 흐름](../../images/kt-cloud-bootcamp-20260908/karpenter-scaling.svg)

CPU 1을 요청하는 inflate Deployment의 Replica를 0에서 5로 증가시켰다. 기존 노드에 배치할 공간이 부족해 Pending 상태가 되었다. 이후 c4.2xlarge 한 대가 새로 생성되고 Pod 다섯 개가 모두 Running으로 변경되었다.

Replica를 다시 0으로 줄인 뒤 동적 노드가 제거되고 Managed Node Group의 두 대만 남은 화면을 확인했다. NodePool은 Spot을 지정했지만 EC2 Instance Lifecycle 값 자체는 별도로 확인되지 않았다.

실습에서 사용한 상태 변경과 확인 명령은 다음과 같다. 테스트용 inflate Deployment가 준비된 클러스터에서만 실행하며 실제 EC2 비용이 늘 수 있다.

~~~bash
kubectl scale deploy inflate --replicas 5
kubectl get pods -w
~~~

Pod 대기를 확인한 뒤 다른 터미널에서 `kubectl get nodes -o wide`로 신규 노드를 확인한다. 축소 검증은 실습용 Deployment를 `--replicas 0`으로 조정한 뒤 Pod와 노드를 다시 관찰하는 방식이다.

## 6. Spot과 Consolidation

Spot Instance는 여유 EC2 용량을 활용하는 대신 중단 가능성이 있다. 중단에 대응할 수 있는 워크로드와 여러 인스턴스 유형의 선택 폭을 확보하는 것이 중요하다.

Consolidation은 실행 중인 Pod를 다른 노드로 배치할 수 있는 경우 불필요한 용량을 줄이거나 더 적절한 용량으로 교체하는 정책이다. PodDisruptionBudget, 볼륨 위치와 애플리케이션 가용성 요구사항도 함께 고려한다.

## 7. DELETE_FAILED 대응

실습 종료 시 Karpenter 및 EKS 관련 CloudFormation Stack에서 DELETE_FAILED가 나타났다. 정확한 Status Reason이 확인되지 않아 실패 원인을 하나로 단정할 수 없다.

운영에서는 Stack Events의 실패 리소스를 찾아 권한 문제, 다른 자원의 참조, 삭제 방지 여부를 확인한다. 강의에서는 강제 삭제 기능을 사용했지만 잔여 리소스까지 모두 제거되었다는 의미는 아니다. EKS, EC2, NAT, Load Balancer 등 과금과 의존 자원을 실제 목록에서 재확인해야 한다.

실패 원인을 먼저 좁히려면 원본에서 제시한 읽기 전용 Stack Event 조회를 사용한다. Stack 이름은 실제 대상에 맞춘다.

~~~bash
aws cloudformation describe-stack-events --stack-name example-stack
~~~

삭제 실패 항목의 Status Reason을 확인하고 관련 리소스 의존성을 해제해야 하는지 판단한다. 삭제를 반복하거나 강제 처리하기 전에 영향과 잔여 과금을 확인한다.

## 참고자료

- [Karpenter Upgrade Guide](https://karpenter.sh/preview/upgrading/upgrade-guide/)
