---
title: 10.27 - ML·MLOps·Kubeflow 설치와 스토리지 보충학습
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.27
description: ML 작업 흐름, Kubeflow 구성 요소와 설치 버전, NFS 및 이미지 장애를 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 23주차
record_type: daily
study_date: '2026-10-27'
slug: kt-cloud-bootcamp-20261027
tags:
- Kubernetes
- Kubeflow
- MLOps
- NFS
---

10월 27일은 결석하여 ML·MLOps 및 Kubeflow 설치 자료를 중심으로 보충했다. 이전에 다룬 Kubernetes, 컨테이너 이미지, 스토리지를 머신러닝 작업의 운영에 연결하는 내용이다. 아래 설치 구성은 강사 자료 기준이며 직접 구축 결과는 아니다.

## 머신러닝과 MLOps

일반적인 프로그램은 사람이 명시적으로 표현한 규칙에 따라 입력을 처리한다. 머신러닝(Machine Learning, ML)은 데이터와 학습 목표를 이용해 모델의 파라미터를 조정하고, 새로운 입력에 대해 예측할 수 있도록 한다. 딥러닝은 여러 층의 신경망을 활용하는 ML의 한 분야다.

모델 학습(Training)은 파라미터를 갱신하는 과정이고, 추론(Inference)은 학습된 모델로 예측 요청을 처리하는 과정이다. GPU는 병렬 연산이 많은 작업에 유리하지만 비용과 모델 크기, 처리량에 따라 CPU만으로도 충분할 수 있다.

**MLOps**(Machine Learning Operations)는 데이터·학습·평가·배포·관측을 반복 가능하게 관리하는 운영 방식이다. 학습에 사용한 데이터와 코드의 버전, 실행 환경, 모델 파일, 평가 결과를 연결해야 이전 결과를 재현하고 새 모델을 비교할 수 있다.

![학습에서 평가·서빙·운영 관측으로 이어지는 흐름](../../images/kt-cloud-bootcamp-20261027/ml-lifecycle.svg)

## Kubeflow 구성과 역할

Kubeflow는 Kubernetes 기반의 머신러닝 플랫폼이다. 모델을 직접 만들어주는 단일 애플리케이션이라기보다 데이터 과학자와 플랫폼 운영자가 여러 작업을 연결할 수 있도록 구성 요소를 제공한다.

| 구성 요소 | 역할 |
| --- | --- |
| Notebook | 대화형 코드 작성·실행 |
| Kubeflow Pipelines(KFP) | 데이터 처리·학습·평가 등 작업 흐름 |
| Katib | 하이퍼파라미터 탐색 |
| Training Operator | 학습 작업의 실행·관리 |
| KServe | 모델의 추론 서비스 관리 |
| Central Dashboard | 사용자 작업공간 진입 |
| Object Storage·DB | 산출물과 메타데이터 저장 |

아티팩트(Artifact)는 학습 모델, 결과 보고서 등 실행 결과물이다. 강사 자료에서 다룬 MinIO와 MySQL의 구성에서는 각각 객체 데이터와 메타데이터 저장 역할을 구분한다. 모든 배포가 동일한 저장소 구성을 쓰는 것은 아니다. Model Registry는 모델의 이름·버전·파일 위치 등 정보를 관리하는 역할이며 실제 모델 파일 저장소와 구분된다.

## 설치 환경과 버전 호환

강사 자료는 Control Plane 1대와 Worker 2대를 예시로 사용했다. Kubeflow 매니페스트 1.9.0과 Kubernetes 1.31, Kustomize 5.2.1 및 cert-manager 1.13.0이 제시되었다.

| 항목 | 강사 자료 | Kubeflow 1.9.0 공식 검증·포함 버전 |
| --- | --- | --- |
| Kubernetes | 1.31 | 1.29 |
| Kustomize | 5.2.1 | 5.2.1 |
| cert-manager | 1.13.0 | 1.14.5 |

Kubernetes 1.31에서 구동될 가능성과 공식 검증이 완료된 조합은 같은 의미가 아니다. 이 표는 1.9.0 당시의 버전 비교이며 현재 신규 설치 권장 조합을 뜻하지 않는다. 실제 구축 전에는 선택한 배포판의 릴리스 문서와 지원 버전을 확인해야 한다.

Kustomize는 여러 YAML 선언과 패치를 합쳐 적용할 매니페스트를 만든다. cert-manager는 인증서 발급·갱신 관련 리소스를 관리한다. 필요한 CRD(사용자 정의 리소스 정의), 컨트롤러, Webhook, 스토리지와 네트워크가 준비됐는지 순차 확인하고 다음 구성으로 넘어가는 편이 안전하다.

## NFS와 동적 프로비저닝

Pod는 언제든 다시 생성될 수 있으므로 Notebook 자료와 학습 산출물을 컨테이너 파일 시스템에만 저장하면 보존되지 않을 수 있다. NFS(Network File System)는 네트워크로 파일 경로를 공유한다.

![PVC 요청과 NFS 동적 프로비저닝의 관계](../../images/kt-cloud-bootcamp-20261027/nfs-provisioning.svg)

PVC(PersistentVolumeClaim)는 저장 공간 요청, PV(PersistentVolume)는 클러스터의 볼륨 리소스다. 강사 자료의 NFS 외부 프로비저너는 StorageClass의 provisioner 이름에 맞춰 요청된 볼륨의 하위 디렉터리를 준비한다. Pod는 PVC를 통해 볼륨을 마운트한다.

- StorageClass의 provisioner 값과 Deployment의 PROVISIONER_NAME을 일치시킨다.
- 프로비저너 서비스 계정에 필요한 API 권한 및 NFS 서버 접근을 확인한다.
- PVC의 Bound 여부와 실제 마운트·읽기·쓰기·재시작 이후 보존을 구분한다.

기본 StorageClass 변경은 새 PVC뿐 아니라 클래스가 지정되지 않은 기존 PVC에도 영향을 줄 수 있다. 자료 속 광범위한 NFS 쓰기 권한과 root 권한 보존 설정은 교육용 예시로, 운영에서는 접근 범위와 권한을 최소화한다. PVC 삭제 전 PV의 회수 정책과 프로비저너의 데이터 삭제 옵션을 함께 확인해야 한다.

## 매니페스트 배포와 이미지 장애 진단

강사 자료에서 Kubeflow 설치는 매니페스트를 버전별로 가져온 뒤 Kustomize 결과를 Kubernetes API에 적용하는 흐름이다. 여러 리소스의 생성 여부와 준비 여부가 다르므로 실패 원인을 확인하지 않은 반복 적용이나 임의 이미지 교체는 피한다.

![이미지 Pull 실패의 진단 분기](../../images/kt-cloud-bootcamp-20261027/image-diagnosis.svg)

ImagePullBackOff는 노드가 컨테이너 이미지를 가져오지 못해 간격을 늘리며 재시도하는 상태다. 먼저 Pod 이벤트에서 이미지명·태그 오류, 인증 실패, 연결 시간 초과 등의 근거를 확인한다.

승인된 테스트 클러스터에서 사용할 읽기 전용 확인 명령은 다음과 같다. 이번 보충학습에서는 실제 클러스터 실행을 확인하지 않았다.

```bash
kubectl config current-context
kubectl get nodes
kubectl get pods -n kubeflow
kubectl get pvc -A
kubectl get events -n kubeflow --sort-by=.lastTimestamp
```

이미지 태그를 바꾸는 조치는 호환성 확인, 선언형 설정 반영, 롤백 경로가 있어야 한다. Deployment rollout과 Pod Ready가 정상이어도 Dashboard 로그인·Notebook 생성·실제 Pipeline 실행 등 기능 검증은 별도로 필요하다.

Pandas는 함께 받은 데이터 분석 참고자료로, 실제 데이터프레임 실습 진도는 확정되지 않았다.

### 참고자료

- [Kubeflow 1.9 릴리스 정보](https://www.kubeflow.org/docs/kubeflow-distribution/releases/kubeflow-1.9/)
- [Kubernetes — Storage Classes](https://kubernetes.io/docs/concepts/storage/storage-classes/)
- [Kubernetes — Images](https://kubernetes.io/docs/concepts/containers/images/)
