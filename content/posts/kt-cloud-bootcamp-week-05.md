---
title: "KT Cloud 부트캠프 5주차 학습기록"
date: 2026-12-04
draft: false
record_period: "학습 기간 2026.06.08~2026.06.12"
description: "Dockerfile과 이미지 빌드, Compose와 Swarm 서비스 운영, 공유 스토리지와 배포 전략, OpenStack 구축 및 인스턴스·네트워크·스토리지·DBaaS 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 5주차"]
record_type: "weekly"
study_date: "2026-06-08"
tags: ["KT Cloud Bootcamp", "Docker", "Docker Compose", "Docker Swarm", "OpenStack", "NFS", "FinOps"]
---

넷째 주에는 Ansible로 서버와 AWS 자원을 관리하고 Docker 컨테이너를 처음 실행했다. 다섯째 주에는 Dockerfile로 이미지의 빌드 과정을 정의하고, Compose로 여러 컨테이너를 구성한 뒤 Swarm으로 여러 노드에 서비스를 배포하는 실습을 진행했다. 주 후반에는 OpenStack을 이용한 클라우드 자원 관리로 범위를 넓혔다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 6월 8일 - Dockerfile, 이미지 Registry와 컨테이너 네트워크

[6월 8일 상세 학습기록 - Dockerfile 이미지 빌드, Private Registry 및 컨테이너 네트워크](../kt-cloud-bootcamp-20260608/)

- WordPress·MySQL, httpd·MariaDB 실습과 Volume·Bind Mount를 이용한 데이터 보존
- Dockerfile 작성과 이미지 빌드, CMD·ENTRYPOINT·ONBUILD의 역할
- Private Registry와 Docker Hub 이미지 전송, HTTP/HTTPS 오류 점검, 사용자 정의 Bridge Network

## 6월 9일 - Docker Compose와 Swarm 입문

[6월 9일 상세 학습기록 - Docker Compose 다중 서비스 배포 및 Swarm Routing Mesh](../kt-cloud-bootcamp-20260609/)

- Dockerfile 명령 복습, Compose로 nginx·WordPress/MySQL·Elasticsearch/Kibana 구성
- Replica와 컨테이너 이름·포트 충돌, 서비스 시작 순서와 데이터베이스 준비 상태
- Underlay·Overlay 네트워크, Swarm Manager/Worker와 Service·Routing Mesh

## 6월 10일 - Swarm 서비스 배치, 공유 스토리지와 배포 전략

[6월 10일 상세 학습기록 - Swarm 서비스 배치, NFS 공유 스토리지 및 업데이트·롤백](../kt-cloud-bootcamp-20260610/)

- Linux 기본 설정 복습, Swarm Overlay Network와 Node Label·Placement Constraint
- NFS(Network File System, 네트워크 파일 시스템)를 활용한 공유 데이터 저장과 Stack 구성
- Service Update·Rollback 실습, Rolling Update와 Blue-Green 배포 전략 비교

이날 별도 특강에서는 FinOps(핀옵스, 클라우드 재무 운영)를 중심으로 IaaS(Infrastructure as a Service, 서비스형 인프라) 및 Kubernetes 비용 최적화, 자원 사용량 기반 용량 조정, 비용 배분과 거버넌스를 공부했다.

## 6월 11일 - Swarm Config·Secret·Stack과 OpenStack 구축

[6월 11일 상세 학습기록 - Swarm Config·Secret·Stack 및 OpenStack 1-node 구축](../kt-cloud-bootcamp-20260611/)

- Config와 Secret을 이용한 설정 및 비밀정보 전달, Elasticsearch/Kibana Stack 실습
- HAProxy·Nginx·Portainer 구성 과제 사전 학습, 클라우드 서비스 모델과 OpenStack 구성요소
- Kolla-Ansible을 이용한 단일 노드 OpenStack 구축 시도 및 배포 오류 점검

## 6월 12일 - OpenStack 인스턴스·네트워크·스토리지 실습

[6월 12일 상세 학습기록 - OpenStack 인스턴스·네트워크·스토리지 및 Trove DBaaS 실습](../kt-cloud-bootcamp-20260612/)

- 사용자·Flavor·Glance 이미지 등록, Neutron 외부·내부 네트워크와 Router 구성
- Nova 인스턴스 생성, Security Group·Key Pair·Floating IP를 이용한 접속
- Cinder 볼륨 기반 부팅과 추가 볼륨 연결, Trove DBaaS(Database as a Service, 서비스형 데이터베이스) 구성 및 오류 점검

이번 주는 단일 컨테이너 실행에서 이미지 빌드, 다중 서비스 구성, 클러스터 운영을 거쳐 클라우드 인프라 서비스 활용으로 이어졌다. 6월 11일 단일 노드 OpenStack 구축은 오류로 보류되었으며, 6월 12일에는 OpenStack 환경에서 클라우드 자원 생성 및 관리 실습을 진행했다. 6월 12일 Trove는 Datastore 등록까지 확인했으나 데이터베이스 인스턴스 생성은 완료하지 못했다. 일별 상세 기록은 원본 학습자료를 바탕으로 순차적으로 연결한다.
