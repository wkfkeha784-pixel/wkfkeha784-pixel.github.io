---
title: "KT Cloud 부트캠프 23주차 보충학습 기록"
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: "학습 기간 2026.10.26~2026.10.28"
description: "Python 객체지향과 데이터베이스, ML·MLOps 및 Kubeflow 설치와 운영 개념을 보충한다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 23주차"]
record_type: "weekly"
study_date: "2026-10-26"
slug: "kt-cloud-bootcamp-week-23"
tags: ["KT Cloud Bootcamp", "Python", "Kubernetes", "Kubeflow", "MLOps"]
---

10월 26~28일에는 정규 수업에 참석하지 못해 제공된 자료로 Python과 Kubeflow·MLOps 내용을 보충했다. 실제 강의 진도나 개인 배포 성공과는 구분하여 복습한다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 10월 26일 - Student 클래스와 DB 연결

- 인스턴스별 점수, 총점·평균 계산 메서드 및 문자열 표현
- 클래스 속성과 클래스 메서드를 이용한 등록 목록
- PyMySQL 연결 개념, COMMIT과 ROLLBACK의 차이

[10월 26일 보충학습 기록](../kt-cloud-bootcamp-20261026/)

## 10월 27일 - MLOps와 Kubeflow 설치

- 모델 학습·추론, Kubeflow Notebook·Pipeline·Katib·KServe
- 매니페스트 및 버전 호환, NFS StorageClass와 PVC
- 이미지 Pull 실패를 이벤트에서 진단하고 실제 기능 확인

[10월 27일 보충학습 기록](../kt-cloud-bootcamp-20261027/)

## 10월 28일 - Kubeflow 운영과 장애 대응

- Istio Gateway·MetalLB·Dex 및 Profile 권한
- KFP Artifact UI의 대체 Pod와 Service Selector 전환
- Docker Push와 노드 Pull, TLS·Cookie 및 Control Plane 격리

[10월 28일 보충학습 기록](../kt-cloud-bootcamp-20261028/)

## 핵심 복습

| 구분 | 핵심 판단 |
| --- | --- |
| Python 객체 | 공유 클래스 속성과 개별 인스턴스 구분 |
| 트랜잭션 | SQL 실행 성공과 커밋 완료 구분 |
| ML 운영 | 학습·평가·서빙 이력 및 재현성 |
| 스토리지 | PVC Bound와 실제 데이터 보존 구분 |
| 사용자 접근 | 네트워크·인증·인가 구분 |
| 장애 대응 | Pod Ready·Endpoint·실제 사용자 기능 구분 |
| 이미지 관리 | Registry Push와 각 노드 Pull 구분 |

프로그램의 메모리 상태, 데이터베이스 확정 상태, Kubernetes의 선언 상태와 관찰 상태는 서로 다른 계층이다. 운영에서는 각 계층의 실제 결과를 확인해야 한다. 10월 28일로 Kubeflow·MLOps 주제 수업이 종료되었다. Pandas는 참고자료로만 확인했으며 개인 DB·Kubeflow 구축 및 복구 실습은 별도 검증이 필요하다.
