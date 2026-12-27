---
title: "KT Cloud 부트캠프 12주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.07.27~2026.07.31"
description: "Jenkins Pipeline과 Webhook으로 배포를 자동화하고 Helm으로 관측 환경을 구성해 Grafana와 ELK를 연결했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 12주차"]
record_type: "weekly"
study_date: "2026-07-27"
slug: "kt-cloud-bootcamp-week-12"
tags: ["KT Cloud Bootcamp", "Jenkins", "Helm", "Prometheus", "Grafana", "Kubernetes"]
---

이번 주에는 Jenkins에서 소스 변경을 감지하고 이미지 빌드와 Kubernetes 배포를 실행하는 흐름을 실습했다. 이후 Helm 패키지 관리와 Prometheus·Grafana 기반 관측 환경을 구성하고 메트릭과 로그, 검색 데이터를 함께 조회했다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 7월 27일 - Jenkins Pipeline과 NFS 저장소

- 관리 VM의 Jenkins Pipeline에서 소스 checkout, 이미지 빌드·push, 배포 및 HTTP 응답 확인
- Kubernetes Jenkins의 NFS PV/PVC Bound 및 Pod Running 확인
- Jenkins Service 접속은 후속 실습 범위

[7월 27일 상세 학습기록](../kt-cloud-bootcamp-20260727/)

## 7월 28일 - Jenkins RBAC와 GitHub Webhook

- ServiceAccount와 RBAC가 Jenkins의 Kubernetes API 접근에 미치는 영향 학습
- GitHub Webhook으로 자동 실행 및 배포 후 5/5 상태 확인
- Docker 이미지 빌드 퀴즈는 빌드 단계까지 확인

[7월 28일 상세 학습기록](../kt-cloud-bootcamp-20260728/)

## 7월 29일 - Helm과 CNI 장애 대응

- Chart, Release, Repository 및 values를 이용한 배포 관리
- Calico CNI 장애 대응 후 복구 확인. 정확한 단일 원인은 기록만으로 확정하지 못했다.
- Helm 저장소와 Artifact Hub의 역할 학습

[7월 29일 상세 학습기록](../kt-cloud-bootcamp-20260729/)

## 7월 30일 - Helm Template과 관측

- Helm 템플릿과 Prometheus·Grafana·Loki 구성 학습
- Kepler 메트릭에서 4개 노드와 rate 조회 확인
- 로그와 메트릭은 수집·저장·조회 방식이 다르며 Promtail은 현재 지원 종료 제품이다.

[7월 30일 상세 학습기록](../kt-cloud-bootcamp-20260730/)

## 7월 31일 - Grafana 장애와 ELK 연결

- Grafana 접속 장애를 복구했으나 기존 Dashboard 소실도 확인
- PromQL과 Elasticsearch 쿼리를 이용해 인프라 및 비즈니스 데이터를 조회
- StatefulSet과 Istio의 개념 및 후속 실습 예고

[7월 31일 상세 학습기록](../kt-cloud-bootcamp-20260731/)

## 배포부터 관측까지 점검할 항목

| 계층 | 확인 방법 | 확인 목적 |
| --- | --- | --- |
| Git·Webhook | 전달 결과, Jenkins 실행 이력 | 의도한 커밋으로 자동 실행됐는가 |
| 이미지 | Build 결과, Registry Digest | 배포할 이미지가 생성됐는가 |
| Kubernetes | Rollout, Pod, Service, 실제 HTTP | 서비스가 정상 동작하는가 |
| Helm | Release 상태, 렌더된 매니페스트 | 설정과 실제 리소스의 관계가 맞는가 |
| 관측 | Target 상태, 쿼리 결과, Dashboard | 수집부터 화면까지 데이터가 이어지는가 |
| 지속성 | PV/PVC, 재시작 후 데이터 | 설정과 데이터가 보존되는가 |

배포를 성공적으로 마쳤어도 관측 시스템의 데이터 수집과 지속성은 별도로 확인해야 한다. Grafana 복구 후 Dashboard가 사라진 사례처럼 접속 복구와 데이터 보존은 서로 다른 성공 기준이다.

## 운영에서 주의할 점

- 학습 시 넓은 RBAC 권한을 사용했더라도 운영에서는 Jenkins에 필요한 Namespace와 리소스만 허용한다.
- Helm의 values와 실제 생성된 매니페스트를 구분하고 이미지 태그와 Release 이력을 관리한다.
- Prometheus의 메트릭 수집과 Loki·Elasticsearch의 로그 조회를 분리해 장애 범위를 좁힌다.
- Grafana Dashboard 및 데이터 소스의 설정 보존과 복구 방법을 준비한다.

## 복습 질문

- Webhook 전달 성공과 Jenkins Pipeline 성공은 어떻게 구분하는가?
- ServiceAccount에 RoleBinding을 연결할 때 Namespace는 어떤 의미인가?
- Helm Chart와 Release를 구분해야 하는 이유는 무엇인가?
- Prometheus의 scrape 대상이 정상이어도 Grafana에 값이 나타나지 않는 이유는 무엇인가?
- 누적 카운터에 rate를 적용하는 이유는 무엇인가?
- StatefulSet이 제공하는 안정적인 식별자와 저장소는 Deployment와 무엇이 다른가?

다음 학습에서는 서비스 간 트래픽을 다루는 Istio와 Kubernetes 접근 제어를 이어서 살펴본다.
