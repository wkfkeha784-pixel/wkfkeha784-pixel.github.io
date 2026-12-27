---
title: "KT Cloud 부트캠프 11주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.07.21~2026.07.24"
description: "Kubernetes 저장소·스케줄링·Secret을 복습하고 Jenkins·Docker·Ansible로 이미지 빌드부터 실제 서비스 응답까지 검증했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 11주차"]
record_type: "weekly"
study_date: "2026-07-21"
slug: "kt-cloud-bootcamp-week-11"
tags: ["KT Cloud Bootcamp", "Kubernetes", "Jenkins", "Docker", "Ansible", "CI/CD"]
---

이번 주 정규 학습기록은 7월 21일, 23일, 24일이다. Kubernetes 내부 리소스의 연결 조건을 복습한 후 소스 코드 변경에서 이미지 생성, 배포 및 사용자 요청까지 이어지는 CI/CD 흐름을 실습했다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 7월 21일 - Kubernetes 복습과 동적 저장소·스케줄링

- API 버전·Deployment와 Service 연결 및 노드 배치 조건 복습
- NFS PV/PVC의 접근 모드 불일치 해결, MariaDB 데이터 파일과 Retain 정책 확인
- dev1-sc StorageClass 및 PVC 요청으로 PV와 NFS 하위 경로 자동 생성
- nodeSelector로 역할 라벨이 일치하는 노드에 Pod 재배치

[7월 21일 상세 학습기록](../kt-cloud-bootcamp-20260721/)

## 7월 23일 - ConfigMap·Secret, MariaDB와 Git·CI/CD

- 일반 설정, DB 초기화 인증, Registry 이미지 다운로드 인증의 분리
- imagePullSecrets 문법 오류 수정 및 LoadBalancer를 통한 MariaDB 로그인·DB 조회 확인
- Git의 로컬 기록과 원격 저장소, Branch·Merge·PR의 역할 학습
- Jenkins의 CI/CD 단계와 Jenkinsfile, GitOps 배포 방식 개념 정리

[7월 23일 상세 학습기록](../kt-cloud-bootcamp-20260723/)

## 7월 24일 - Jenkins 실제 CI/CD 실습

- 관리 VM에서 Jenkins Freestyle test1로 Git Checkout 및 Shell 실행
- test2 Docker Build·Registry Push 후 관리 VM에서 /와 /blog/ HTTP 응답 확인
- Jenkins 실행 사용자와 SSH Key로 Ansible 연결, test3에서 Kubernetes 노드 4대 Ready 확인
- 후속 배포로 Deployment 3/3과 LoadBalancer 및 외부 웹 요청 확인

[7월 24일 상세 학습기록](../kt-cloud-bootcamp-20260724/)

## 성공 기준을 계층별로 구분하기

| 영역 | 성공 기준 | 대표 실패 원인 |
| --- | --- | --- |
| Git | 소스 Checkout 및 작업 경로 | 브랜치·접근 권한 |
| Build·Registry | 이미지 생성과 Push Digest | Docker Socket, Token |
| 배포 연결 | SSH·Ansible 및 API 호출 | OS Identity, Key, kubeconfig |
| Kubernetes | Rollout·Ready·Endpoint | 이미지·자원·설정·마운트 |
| 기능 | 실제 DB 접속, 웹 HTTP 응답 | 포트·인증·라우팅·앱 |
| 저장소 | Bound 및 실제 데이터 보존 | 접근 모드, StorageClass, 권한 |

리소스를 생성하는 요청이 성공했다고 기능까지 확인한 것은 아니다. PV와 PVC의 Bound 상태가 실제 읽기·쓰기를 보장하지 않으며 Deployment 3/3도 외부 라우팅이나 웹 기능까지 설명하지 않는다.

## 반복 배포를 위해 개선할 점

실습은 Freestyle Job별 연결과 후속 Ansible 배포를 통해 전체 경로를 확인한 단계였다. 하나의 Jenkinsfile로 통합하려면 다음을 고려한다.

- 소스·이미지 태그·매니페스트 변경 이력을 연결하고 빌드 결과를 식별한다.
- Credential을 코드에서 분리하고 Registry·SSH·API 권한을 최소화한다.
- 선언형 매니페스트로 재실행 가능하게 구성한다.
- Rollout 확인, HTTP 검사와 복구 방법을 명시한다.

## 복습 질문

- PVC의 접근 모드가 PV와 다르면 어떻게 되는가? Retain으로 Released 된 PV를 자동 재사용할 수 있는가?
- nodeSelector와 Toleration의 차이는 무엇인가?
- SecretKeyRef와 imagePullSecrets는 어떤 주체가 사용하는가?
- Jenkins Web 관리자와 Linux 실행 사용자는 왜 구분해야 하는가?
- Registry Push 후 컨테이너 실행과 HTTP 응답을 확인하는 이유는 무엇인가?
- SSH 연결은 성공했는데 kubectl이 localhost:8080을 사용한다면 무엇을 확인해야 하는가?

다음 학습에서는 배포 흐름을 Jenkinsfile로 통합하고, Jenkins를 Kubernetes 내부에서 운영할 때 필요한 저장소·Agent·RBAC와 권한 분리를 이어서 살펴본다.
