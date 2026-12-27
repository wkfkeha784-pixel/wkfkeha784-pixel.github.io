---
title: "KT Cloud 부트캠프 9주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.07.06~2026.07.10"
description: "Elastic Stack 학습을 마무리하고 kubeadm 클러스터 구축, Pod·Deployment·Service·MetalLB와 스케줄링을 실습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 9주차"]
record_type: "weekly"
study_date: "2026-07-06"
slug: "kt-cloud-bootcamp-week-09"
tags: ["KT Cloud Bootcamp", "Logstash", "Elasticsearch", "Kubernetes", "MetalLB"]
---

월요일에는 공공데이터를 수집하여 지도에 표시하는 과정으로 Elastic Stack 수업을 마무리했다. 화요일부터는 Kubernetes 클러스터를 직접 구성하고 애플리케이션을 배포해 외부에서 접근하는 과정까지 실습했다. 마지막에는 부하에 따라 배포 규모를 조정하는 자동 확장 개념을 살펴봤다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 7월 6일 - Logstash 다중 파이프라인과 OpenAPI 지도 시각화

- systemd 서비스로 Logstash를 운영하고 pipelines.yml과 개별 설정 파일로 이벤트 흐름 분리
- 서울시 공공 WiFi API의 XML 데이터를 Python으로 수집, Elasticsearch bulk 색인 구성
- Nori 한국어 분석기와 text/keyword/geo_point 매핑, Kibana 지도 표현

[7월 6일 상세 학습기록](../kt-cloud-bootcamp-20260706/)

## 7월 7일 - Kubernetes 도입과 kubeadm 클러스터 구축

- Cloud Native, 컨테이너 오케스트레이션과 관리형·직접 구축형 클러스터 비교
- Ubuntu VM 4대에 containerd, kubeadm, kubelet 구성 및 master 초기화와 worker 가입
- Calico 설치 후 네 노드 Ready 상태 확인, 원격 YAML 편집 환경 준비

[7월 7일 상세 학습기록](../kt-cloud-bootcamp-20260707/)

## 7월 8일 - Manifest와 Pod 실행

- API 리소스, Namespace, Control Plane과 Worker의 역할 구분
- hello-world의 정상 종료 및 nginx Pod 실행 상태와 Event 확인
- requests와 limits 설정, 파일 경로·immutable 필드 오류 후 실습 Pod 재생성

[7월 8일 상세 학습기록](../kt-cloud-bootcamp-20260708/)

## 7월 9일 - Deployment와 NodePort

- Metrics API 미제공 및 kubelet 인증서 오류 분리, top과 시각화 도구 응답 확인
- Namespace 안에 Pod를 생성하고 exec로 nginx 내부 HTTP 응답 확인
- Deployment의 복제 수 유지, RollingUpdate와 rollback, NodePort 30080으로 nginx 접속

[7월 9일 상세 학습기록](../kt-cloud-bootcamp-20260709/)

## 7월 10일 - MetalLB와 스케줄링

- IPAddressPool과 L2Advertisement, LoadBalancer 외부 IP를 이용한 nginx 접속 확인
- taint·toleration·nodeSelector를 이용해 일반 Pod의 배치 제한과 예외 Pod 배치
- MariaDB 종합 퀴즈에서 master 배치, Service Endpoint와 서버 로그 확인
- HPA·VPA·Node Autoscaling의 원리와 다음 실습 목표

[7월 10일 상세 학습기록](../kt-cloud-bootcamp-20260710/)

## 주간 핵심 연결

| 주제 | 학습에서 확인한 역할 |
| --- | --- |
| 클러스터 구축 | API Server와 worker 가입, CNI를 통해 실행 기반 구성 |
| 선언형 관리 | Manifest로 원하는 구성 제출, API가 허용하는 범위에서 업데이트 |
| 배포 | Deployment가 ReplicaSet을 통해 Pod 개수와 버전을 관리 |
| 서비스 연결 | NodePort·LoadBalancer가 변하는 Pod 앞에 안정적인 접근점 제공 |
| 배치 제어 | nodeSelector는 선택, toleration은 taint의 예외 허용 |
| 자동 확장 | Metrics API를 바탕으로 replica를 조정하는 원리 학습 |

## 실습에서 확인한 것과 다음 단계

| 검증 대상 | 당시 확인 범위 |
| --- | --- |
| 클러스터 | 4개 Node Ready, 시스템 Pod 실행 |
| Pod | hello-world 종료, nginx Running·exec HTTP 응답 |
| Deployment | 3개 Pod 유지와 이미지 롤백 |
| 외부 접근 | NodePort 및 MetalLB 주소로 nginx 페이지 응답 |
| MariaDB | master 배치, LoadBalancer IP와 Endpoint, DB 서버 준비 로그 |
| 메트릭 | Metrics API True, kubectl top 출력 |
| 후속 확인 | HeidiSQL 로그인, HPA 실제 scale out/in |

실습에서 자주 발생한 문제는 서로 다른 계층의 성공을 혼동하면 원인 범위를 좁히기 어렵다는 점이었다. Pod Running은 애플리케이션 응답을 보장하지 않으며, Service IP 할당은 실제 연결이나 인증 성공을 보장하지 않는다. API 리소스 상태에서 시작해 Endpoint, 네트워크, 애플리케이션과 클라이언트까지 단계별로 확인하는 방법을 정리했다.

운영 환경에서는 kubelet 인증서 검증, control plane의 자원 보호, DB 접근 제한과 영속화, 지원 버전 선택, readiness와 자원 설정이 추가로 필요하다. 다음 주에는 실제 부하를 사용해 HPA가 replica를 늘리고 줄이는 과정을 관찰할 예정이다.

## 복습 질문

1. Deployment가 생성된 후 어떤 컴포넌트가 Pod를 만들고 Node를 선택하는가? → Deployment·ReplicaSet Controller가 객체 수를 조정하고 Scheduler가 Node를 선택하며 kubelet과 런타임이 실행한다.
2. Service의 IP가 할당됐지만 요청이 실패하면? → 준비된 Endpoint, selector, 네트워크 도달성, 애플리케이션 listen과 실제 응답을 순서대로 확인한다.
3. taint가 있는 Node로 Pod를 보내려면? → 맞는 toleration으로 제한을 통과하고 nodeSelector 등으로 Node를 선택한다. 여유 자원 등 다른 조건도 충족해야 한다.
4. HPA가 replica를 늘려도 새 Pod가 Pending이면? → Scheduler의 배치 실패 이벤트를 확인하고 Node 용량과 배치 조건을 점검한다.
