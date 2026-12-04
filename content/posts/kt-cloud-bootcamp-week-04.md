---
title: "KT Cloud 부트캠프 4주차 학습기록"
date: 2026-12-04
draft: false
record_period: "학습 기간 2026.06.01~2026.06.05"
description: "Bash 반복 자동화와 OVS 장애 복구, Ansible 구성관리, HAProxy와 AWS 리소스 자동화, Docker 컨테이너 입문."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 4주차"]
record_type: "weekly"
study_date: "2026-06-01"
tags: ["KT Cloud Bootcamp", "Linux", "Ansible", "AWS", "HAProxy", "Docker", "Automation"]
---

셋째 주에는 공유 스토리지와 가상화, Open vSwitch와 GRE를 다루고 Shell Script로 백업 및 VM 생성 작업을 자동화했다. 넷째 주에는 반복문을 이용해 작업 대상을 늘리고 Ansible로 여러 서버를 관리하는 방법을 공부했다. 주 후반에는 웹 서버와 로드밸런서 구성, AWS 자원 생성, 컨테이너 배포로 범위를 넓혔다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 6월 1일 - Bash 반복 자동화와 Ansible 입문

[6월 1일 상세 학습기록 - Bash 반복 자동화, OVS 경로 복구 및 Ansible 입문](../kt-cloud-bootcamp-20260601/)

- Shell 변수·조건문·반복문, 사용자 관리 메뉴와 VM 이름 자동 생성
- OVS 관리 인터페이스 및 기본 경로 복구
- Ansible 멱등성, Inventory, SSH 접속, ad-hoc 및 첫 Playbook

## 6월 2일 - Ansible 모듈과 환경별 구성관리

[6월 2일 상세 학습기록 - Ansible 구성관리, Git 배포와 Handler·Facts](../kt-cloud-bootcamp-20260602/)

- Terraform과 Ansible, IaC와 CI/CD의 역할 구분
- file·lineinfile·blockinfile·shell·git 모듈
- handler와 notify, facts와 when을 이용한 배포판별 처리

## 6월 4일 - HAProxy와 AWS 인프라 자동화

[6월 4일 상세 학습기록 - Ansible 변수 관리, HAProxy 및 AWS 인프라 자동화](../kt-cloud-bootcamp-20260604/)

- Inventory 변수·group_vars·vars_files, OS별 패키지·웹 루트 분기
- get_url, include_tasks, Jinja2 template 및 HAProxy 구성
- AWS CLI 인증과 Ansible AWS 컬렉션을 이용한 VPC/Subnet 생성 학습

## 6월 5일 - AWS EC2 자동화와 Docker 입문

[6월 5일 상세 학습기록 - Ansible AWS EC2 자동화 및 Docker 컨테이너 입문](../kt-cloud-bootcamp-20260605/)

- EC2 생성·접속·정리 흐름
- Docker Engine, 컨테이너 실행과 이미지·레이어·태그, Registry
- WordPress와 MySQL 컨테이너 연결, 포트 공개 및 데이터 저장

6월 3일은 원본 Daily Review와 메인 노트가 확인되지 않아 별도 상세 기록을 구성하지 않는다. 이번 주는 한 서버의 명령 반복에서 여러 서버의 상태 관리, 클라우드 자원 생성, 애플리케이션 실행 환경의 표준화로 이어졌다. 일별 상세 기록은 원본 학습자료를 바탕으로 순차적으로 연결한다.
