---
title: "KT Cloud 부트캠프 6주차 학습기록"
date: 2026-12-06
draft: false
record_period: "학습 기간 2026.06.15~2026.06.19"
description: "OpenStack Octavia와 Designate 실습, 프로젝트 멘토링, GitLab Runner와 CI/CD, Ansible 기반 Swarm 배포 및 Private Registry 학습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 6주차"]
record_type: "weekly"
study_date: "2026-06-15"
tags: ["KT Cloud Bootcamp", "OpenStack", "Octavia", "Designate", "GitLab", "CI/CD", "Ansible", "Docker Swarm", "Registry"]
---

다섯째 주에는 OpenStack에서 인스턴스·네트워크·블록 스토리지와 DBaaS를 실습했다. 여섯째 주에는 로드밸런서와 DNS 서비스를 구성하고, 이후 GitLab과 Docker Swarm을 이용한 빌드·배포 자동화로 학습 범위를 넓혔다. 화요일에는 강사 이론 수업 대신 팀 프로젝트 활동을 진행했다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 6월 15일 - Octavia 로드밸런서와 Designate DNSaaS

[6월 15일 상세 학습기록 - OpenStack Octavia 로드밸런서 및 Designate DNSaaS](../kt-cloud-bootcamp-20260615/)

- Octavia LBaaS(Load Balancer as a Service, 서비스형 로드밸런서), Listener·Pool·Member·Health Monitor 구성 및 Floating IP 접속
- Amphora 전용 VM, 관리 네트워크, 이미지·Flavor·인증서 및 프로비저닝 오류 점검
- Designate DNSaaS(DNS as a Service, 서비스형 DNS)와 BIND9, Zone·A Record 실습 및 추가 과제 안내

## 6월 16일 - 프로젝트 멘토링 및 팀 활동

강사 이론 수업 없이 팀 프로젝트의 주제와 구현 방향을 검토하고 역할 분담, Notion 협업 구조, 작업일지·회의록·리소스 대장 등 기록 방식을 논의했다. AWS 기반 인프라 구성 방향과 산출물 증빙도 검토했다.

이날은 별도 기술 강의가 없는 프로젝트 활동일이다. 독립 일별 기록은 확인된 자료 범위가 제한되어 주간 기록에만 정리한다.

## 6월 17일 - OpenStack 최종 실습과 GitLab Runner

[6월 17일 상세 학습기록 - OpenStack LB·DNS 연동 및 GitLab CE·Runner 구성](../kt-cloud-bootcamp-20260617/)

- Octavia·Designate를 연결한 웹 서비스 접속 확인
- GitLab CE(Community Edition, 커뮤니티 에디션) 설치, 그룹·프로젝트·Git push 실습
- GitLab Runner 등록 및 Shell Executor 구성, 자동 빌드·배포 실행 전 준비 단계

## 6월 18일 - GitLab CI와 Docker Swarm 배포

[6월 18일 상세 학습기록 - GitLab CI·Docker Swarm 배포 및 Ansible 연동 준비](../kt-cloud-bootcamp-20260618/)

- CI/CD(Continuous Integration / Continuous Delivery 또는 Deployment, 지속적 통합 및 전달·배포) 파이프라인 작성과 실행
- Docker Hub 이미지 빌드·전송, Runner 권한과 포트 충돌 점검, Swarm Worker에 서비스 배치
- Commit SHA 기반 이미지 태그 적용, Ansible Inventory와 SSH 키 준비

## 6월 19일 - Ansible·Stack 재배포와 Private Registry

[6월 19일 상세 학습기록 - Ansible·Docker Stack 재배포 및 Private Registry](../kt-cloud-bootcamp-20260619/)

- Ansible을 이용한 원격 명령 실행, Docker Stack 재배포 및 환경변수 처리
- Portainer와 Private Registry, 이미지 전송 및 Registry Web 확인
- Harbor의 역할과 TLS 인증서 기반 이미지 저장소 운영 개념

이번 주는 클라우드 서비스 구성에서 코드 저장소와 자동화 실행 환경을 거쳐 이미지 빌드·배포·저장소 관리로 이어졌다. 실제 파이프라인 실행과 Ansible 연동 결과, 이미지 저장소의 동작 범위는 일별 상세 기록에서 구분한다.
