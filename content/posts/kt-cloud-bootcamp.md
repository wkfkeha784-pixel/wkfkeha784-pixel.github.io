---
title: "KT Cloud 부트캠프 공부기록"
date: 2026-12-03
draft: false
record_period: "학습 기간 2026.05~2026.11"
description: "KT Cloud 부트캠프에서 공부한 수업 내용과 실습, 세 차례 팀 프로젝트 및 해커톤 기록을 정리한다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
record_type: "index"
study_date: "2026-05-12"
tags: ["KT Cloud Bootcamp"]
---

2026년 5월부터 11월까지 KT Cloud 부트캠프에서 클라우드 인프라와 시스템 운영을 공부했다. 네트워크와 Linux부터 시작해 가상화, 클라우드, 컨테이너, 배포 자동화, 모니터링 등을 배웠고, 교육 과정에서 세 차례 팀 프로젝트와 해커톤에 참여했다.

[프로젝트 경험](#프로젝트) · [웹 포트폴리오 안내](../../about/)

## 수업 및 실습

### 5~6월

| 학습 기간 | 학습 내용 |
| --- | --- |
| 05.12~05.15 | [네트워크 기초, OSI 7계층, 라우팅, NAT/PAT, Linux 웹서버](../kt-cloud-bootcamp-week-01/) |
| 05.18~05.22 | [ACL, VLAN, HSRP, Linux 계정·권한, AWS VPC·EC2](../kt-cloud-bootcamp-week-02/) |
| 05.26~05.29 | [NFS, DNS, KVM, VM Migration, OpenStack 네트워크, OVS](../kt-cloud-bootcamp-week-03/) |
| 06.01~06.05 | [Bash, Ansible, HAProxy, AWS 자동화, Docker 기초](../kt-cloud-bootcamp-week-04/) |
| 06.08~06.12 | [Dockerfile, Compose, Swarm, OpenStack 구축 시도 및 자원 관리](../kt-cloud-bootcamp-week-05/) |
| 06.15~06.19 | [OpenStack LB/DNS, GitLab CI/CD, Swarm 배포, Registry](../kt-cloud-bootcamp-week-06/) |
| 06.23~06.26 | [Git/GitHub 협업, Elasticsearch·Kibana, 한글 분석 및 검색 쿼리](../kt-cloud-bootcamp-week-07/) |
| 06.29~07.03 | [Elasticsearch 집계, Kibana, Logstash, Beats](../kt-cloud-bootcamp-week-08/) |

### 7~8월

| 학습 기간 | 학습 내용 |
| --- | --- |
| 07.06~07.10 | [Elastic Stack 마무리, Kubernetes 구축·배포·Service](../kt-cloud-bootcamp-week-09/) |
| 07.13~07.16 | [HPA·KEDA, Blue/Green, Argo CD, Kong, PV/PVC·CSI](../kt-cloud-bootcamp-week-10/) |
| 07.21~07.24 | [Kubernetes 복습, Jenkins, Docker Image 빌드 및 배포](../kt-cloud-bootcamp-week-11/) |
| 07.27~07.31 | [Jenkins Pipeline, Helm, Prometheus·Grafana, StatefulSet, Istio](../kt-cloud-bootcamp-week-12/) |
| 08.03~08.07 | [Istio, RBAC, Terraform OpenStack 자원 관리](../kt-cloud-bootcamp-week-13/) |
| 08.10~08.14 | [Terraform Lifecycle, AWS ASG·ALB, Remote State](../kt-cloud-bootcamp-week-14/) |
| 08.24~08.28 | [Terraform Resource Identity, IAM, VPC Peering, S3·CloudFront·DNS](../kt-cloud-bootcamp-week-15/) |

### 9~10월

| 학습 기간 | 학습 내용 |
| --- | --- |
| 09.07~09.11 | [EKS, Karpenter, ECS·Fargate, CloudWatch, DynamoDB, Lambda, CI/CD](../kt-cloud-bootcamp-week-16/) |
| 09.14~09.18 | [AWS VPN, Cognito, ALB·FastAPI·RDS, Azure 기초](../kt-cloud-bootcamp-week-17/) |
| 09.21~09.23 | [Azure Identity·RBAC, VNet·VM, Storage, AWS–Azure VPN](../kt-cloud-bootcamp-week-18/) |
| 09.28~10.02 | [Azure HA·VMSS, OSPF, BGP, MPLS L3VPN, SD-WAN](../kt-cloud-bootcamp-week-19/) |
| 10.06~10.08 | [Kafka, Multi-Broker, 로그 수집, FastAPI, 스트림 처리](../kt-cloud-bootcamp-week-20/) |
| 10.13~10.16 | [Bash, 정규표현식, KVM 자동화, MariaDB](../kt-cloud-bootcamp-week-21/) |
| 10.19~10.23 | [Python 기초, 함수, 예외 처리, 객체지향](../kt-cloud-bootcamp-week-22/) |
| 10.26~10.28 | [Python·Kubeflow·MLOps 보충학습](../kt-cloud-bootcamp-week-23/) |

10월 26~28일은 수업에 참석하지 못해 제공된 자료로 보충학습했다.

## 프로젝트

### 1차 프로젝트 Bluebell

AWS Web/WAS와 로컬 DB를 연결한 3-Tier 인프라 구성 및 운영 자동화 프로젝트. 팀장으로 통합 진행과 Web–WAS 연결, 배포 및 복구 검증을 담당했다.

- 1~4주차 개발일지
- [Bluebell 프로젝트 개요 및 상세 기록](../bluebell-project/) — Ansible·Docker Swarm 배포와 ASG 서버 교체
- HTTP 연결 경로와 실제 서비스 상태 확인
- 7월 14일 최종 발표 및 회고

### 2차 프로젝트 Durian QueuePilot

OpenStack과 Kubernetes를 기반으로 수강신청 트래픽 폭주에 대응하는 대기열 서비스 프로젝트. Kubernetes·Redis·Kafka/KEDA 운영, 복구, 모니터링 및 Terraform을 다뤘다.

- 1~5주차 개발일지
- [QueuePilot 프로젝트 개요 및 상세 기록](../queuepilot-project/) — Kafka Lag 기반 자동 확장 검증
- Terraform Drift 탐지 및 Worker Node 복구
- Runtime과 Git 정합성 점검
- 8월 18일 최종 발표 및 회고

### OneReport 해커톤

8월 19~21일 진행한 공공신고 통합 서비스 PoC. Backend 공동 담당으로 신고·상태 관리, 규칙 기반 분류, API 및 통합 검증에 참여했다.

- 주제 선정 및 설계
- [OneReport 프로젝트 개요 및 상세 기록](../onereport-project/) — Backend 개발 및 API 연동
- 팀 통합 테스트 및 최종 발표

### 3차 프로젝트 Labbit

클라우드 기반 실습 환경을 제공하는 Virtual Lab Platform 프로젝트. Frontend 개발과 API 연동, 통합 검증, 코드 리뷰 및 DR 관련 독립 QA를 담당했다.

- 주제 선정 및 설계
- Frontend 개발, 인증·권한 및 API 연동
- 통합 테스트 및 배포 검증
- [Labbit 프로젝트 개요 및 상세 기록](../labbit-project/) — 보안 검토 및 DR 검증
- 최종 발표 및 회고

## 관련 기술 기록

기술별 학습 내용은 위 주차별 수업 및 실습 기록에서 확인할 수 있다.
