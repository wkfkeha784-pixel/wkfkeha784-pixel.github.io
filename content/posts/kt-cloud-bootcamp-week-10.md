---
title: "KT Cloud 부트캠프 10주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.07.13~2026.07.16"
description: "HPA와 KEDA 자동 확장, Blue/Green과 Argo CD, Kong 라우팅 및 NFS 영구 저장소를 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 10주차"]
record_type: "weekly"
study_date: "2026-07-13"
slug: "kt-cloud-bootcamp-week-10"
tags: ["KT Cloud Bootcamp", "Kubernetes", "HPA", "KEDA", "GitOps", "Kong", "NFS", "CSI"]
---

이번 주에는 서비스 규모를 자동으로 조절하는 방법, 배포 설정을 Git으로 관리하는 방법, 외부 요청이 내부 서비스에 도착하는 경로와 영구 저장소 연결을 학습했다. 7월 14일은 1차 프로젝트 최종 발표일이고, 17일은 공휴일이어서 정규 수업은 13·15·16일에 진행했다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 7월 13일 - HPA와 KEDA

- Metrics Server를 통해 리소스 사용량을 조회하고 ApacheBench 부하로 HPA의 replica 증가 확인
- HPA의 수평 확장 원리와 KEDA의 이벤트 기반 메트릭 처리 구조 비교
- Helm으로 KEDA 설치, ScaledObject의 Cron 및 CPU trigger 설정 학습
- Argo CD와 GitOps 배포 방식 예고

[7월 13일 상세 학습기록](../kt-cloud-bootcamp-20260713/)

## 7월 15일 - Blue/Green, Argo CD와 Kong

- Service selector에 따라 Blue 및 Green Deployment로 요청 전환
- Git에서 Green replica를 3에서 5로 변경한 후 Argo CD OutOfSync 감지 및 수동 Sync 확인
- Application 매니페스트와 동기화·삭제 옵션 구분
- Helm 저장소, values 설정 및 release 이름 오류를 해결하고 Kong 설치

[7월 15일 상세 학습기록](../kt-cloud-bootcamp-20260715/)

## 7월 16일 - Ingress 라우팅과 영구 저장소

- Kong의 IP/Path, Domain/Path 및 Subdomain 라우팅 학습, Host/Path 규칙 수정으로 요청 오류 해결
- NFS 서버와 클라이언트 설치, 정적 PV/PVC Bound 및 Pod 파일의 NFS 서버 저장 확인
- StorageClass 및 CSI의 동적 프로비저닝 원리, NFS CSI Driver 설치

[7월 16일 상세 학습기록](../kt-cloud-bootcamp-20260716/)

## 네 가지 운영 문제 비교

| 운영 문제 | 주요 구성 | 확인할 상태 |
| --- | --- | --- |
| 부하 대응 | HPA, KEDA | 메트릭, replica, Pod readiness |
| 안전한 변경 | Blue/Green, Argo CD | selector, Healthy/Synced, Git 변경 |
| 외부 접근 | Kong, Ingress, Service | Host/Path, 외부 IP, EndpointSlice |
| 데이터 영속성 | NFS, PV/PVC, CSI | Bound, 마운트, 실제 파일 |

각 구성의 성공 조건이 다르다. Pod가 Running이어도 HTTP 요청이 정상이라는 뜻은 아니고, PVC가 Bound여도 Pod가 실제 쓰기에 성공했다는 뜻은 아니다. Argo CD에서 Healthy와 Synced 역시 별도의 상태다.

## 실습에서 구분한 결과

| 항목 | 실제 확인 또는 범위 |
| --- | --- |
| HPA | 부하에 따른 replica 증가, 정확한 최대치 미확인 |
| KEDA | 설치와 Cron·CPU 조건 구성, 시각별 확장 실측 미확인 |
| Argo CD | 수동 Sync 후 Green 5개 및 Healthy/Synced |
| Kong | 설치 및 Host/Path 수정 후 정상 응답 |
| NFS 정적 PV/PVC | Bound 및 Pod에서 만든 파일의 서버 저장 |
| NFS CSI | 드라이버 설치 확인, 실제 동적 PVC/PV 생성 미확인 |

## 복습 질문

- HPA와 KEDA는 어떤 메트릭을 바탕으로 확장을 요청하는가?
- Blue/Green에서 Service selector를 원복할 때 데이터 호환성 확인이 필요한 이유는 무엇인가?
- Argo CD에서 Healthy이면서 OutOfSync가 가능한 상황은 무엇인가?
- Kong의 Route 불일치와 DNS 실패를 어떻게 구분하는가?
- PVC의 Bound 상태와 볼륨 마운트 성공을 각각 어떤 명령으로 확인하는가?
- CSI 설치와 동적 볼륨 생성에 성공하는 것은 왜 다른가?

다음 학습에서는 설치한 CSI를 사용해 StorageClass와 PVC를 구성하고, 실제 PV 생성과 애플리케이션 마운트 결과를 확인하는 흐름을 이어간다.
