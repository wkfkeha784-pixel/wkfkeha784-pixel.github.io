---
title: "KT Cloud 부트캠프 2주차 학습기록"
date: 2026-12-03
draft: false
record_period: "학습 기간 2026.05.18~2026.05.22"
description: "ACL, VLAN, HSRP, Linux 운영 기초와 AWS VPC·EC2 및 Bastion/NAT/Load Balancer 팀 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 2주차"]
record_type: "weekly"
study_date: "2026-05-18"
tags: ["KT Cloud Bootcamp","Network","Linux","AWS","Security"]
---

첫 주에는 라우팅과 NAT를 통해 패킷이 어떻게 이동하는지 공부했다. 둘째 주에는 네트워크 접근 제어와 고가용성으로 범위를 넓히고, Linux 서버를 직접 설치하고 관리하는 방법을 배웠다. 금요일에는 이 내용을 AWS VPC 기반 웹서비스 팀 실습으로 연결했다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 5월 18일 - ACL과 AWS VPC·EC2 웹서버

[5월 18일 상세 학습기록 - ACL과 AWS VPC·EC2 웹서버 실습](../kt-cloud-bootcamp-20260518/)

- Standard/Extended ACL, Wildcard Mask, 적용 순서와 방향
- GNS3 ACL 세 가지 시나리오, 통신 및 서비스별 허용·차단 확인
- 클라우드 데이터센터의 역할별 구성과 AWS VPC, EC2, Apache 실습

## 5월 19일 - VLAN, HSRP 및 Load Balancer

[5월 19일 상세 학습기록 - VLAN, HSRP 및 AWS Load Balancer 실습](../kt-cloud-bootcamp-20260519/)

- Access/Trunk, 802.1Q, Inter-VLAN Routing
- FHRP/HSRP, 가상 게이트웨이, 고가용성 및 장애 전환
- EC2 웹서버 2대와 Classic Load Balancer, Health Check 및 장애 시험

## 5월 20일 - Linux 설치와 기본 명령어

[5월 20일 상세 학습기록 - Rocky Linux 설치, 초기 설정 및 기본 명령어](../kt-cloud-bootcamp-20260520/)

- Linux Kernel, Shell, 배포판, Rocky Linux GUI/Minimal VM 설치
- 파일시스템·파티셔닝, SSH, IP/Gateway/DNS, hosts 및 스냅샷
- 파일 조작, Pipe, Redirection, awk 및 SSH 키 인증 복습

## 5월 21일 - Linux 운영·권한 및 SSH

[5월 21일 상세 학습기록 - Linux 서비스 운영, 권한 관리 및 SSH 자동화 기초](../kt-cloud-bootcamp-20260521/)

- Shell Script, PATH, Boot Process, Mount, Vim
- Apache httpd, 포트, firewalld, SELinux, 사용자·그룹·권한
- SSH 키 인증, known_hosts, authorized_keys, SSH Config와 자동화

## 5월 22일 - Linux 복습과 AWS 웹서비스 팀 실습

[5월 22일 상세 학습기록 - Linux 복습 및 AWS Bastion, NAT Gateway, Classic Load Balancer 팀 실습](../kt-cloud-bootcamp-20260522/)

- sudo, 표준 입출력, inode와 링크, SSH 인증 및 Static IP 설정
- Public/Private Subnet, Bastion, NAT Gateway, Classic Load Balancer, Private Web 서버
- 팀 실습에서 CLB 설정, 대상 서버 등록 및 DNS 접속 검증 담당

둘째 주에는 연결된 네트워크에서 트래픽을 제어하고, Linux 서비스와 권한을 구성하고, AWS에서 서버의 외부·내부 접근 경로를 나누는 방법을 연결해 공부했다. GNS3의 ACL, Linux 방화벽, AWS Security Group은 같은 목적을 공유하지만 적용 위치와 동작 방식이 다르다는 점을 복습할 필요가 있다.
