---
title: "KT Cloud 부트캠프 3주차 학습기록"
date: 2026-12-03
draft: false
record_period: "학습 기간 2026.05.26~2026.05.29"
description: "NFS와 클라우드 스토리지, DNS·Route 53·ALB, KVM 가상화와 Live Migration, OpenStack 네트워크·OVS 및 운영 자동화."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 3주차"]
record_type: "weekly"
study_date: "2026-05-26"
tags: ["KT Cloud Bootcamp", "Linux", "AWS", "Storage", "Virtualization", "OpenStack", "Network"]
---

둘째 주에는 Linux 서버와 AWS의 웹서비스 접근 경로를 구성했다. 셋째 주에는 여러 서버가 데이터를 공유하는 방법과 도메인 기반 접속을 공부한 뒤, KVM을 이용해 가상 머신을 직접 생성하고 이동시키는 실습으로 범위를 넓혔다. 주 후반에는 OpenStack의 네트워크 가상화에 필요한 Linux Bridge, Open vSwitch와 GRE를 다뤘다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 5월 26일 - 공유 스토리지와 도메인 기반 웹서비스

[5월 26일 상세 학습기록 - NFS 공유 스토리지, DNS·Route 53 및 ALB 실습](../kt-cloud-bootcamp-20260526/)

- ELB·ASG·Queue 복습, 클라우드 플랫폼의 노드와 스토리지 역할
- File/Block/Object Storage, NFS 공유·파일 검증 및 fstab 자동 마운트
- DNS 위임, Route 53, EC2 User Data, ALB와 Target Group 장애 점검

## 5월 27일 - KVM 가상화와 Live Migration

[5월 27일 상세 학습기록 - KVM 가상화, 공유 스토리지 기반 Live Migration 및 Rocky 이미지 구성](../kt-cloud-bootcamp-20260527/)

- VMware 기반 컴퓨트·스토리지 실습 환경과 KVM·QEMU·libvirt
- NFS 공유 디스크, Cloud Image 기반 인스턴스 생성
- 가상 네트워크 및 Live Migration, Rocky Cloud Image 커스터마이징

## 5월 28일 - OpenStack 노드와 가상 네트워크

[5월 28일 상세 학습기록 - OpenStack 구조, VXLAN과 Linux Bridge, OVS 설치](../kt-cloud-bootcamp-20260528/)

- Control/Compute/Network/Storage 역할 및 Overlay·VXLAN·Tenant Network
- KVM 이미지 수정, Linux Bridge 구성과 VM 네트워크 이동
- Open vSwitch 설치 및 저장소 문제 점검

## 5월 29일 - OVS Overlay와 운영 자동화

[5월 29일 상세 학습기록 - OVS·GRE Overlay, RAID와 Linux 운영 자동화](../kt-cloud-bootcamp-20260529/)

- Open vSwitch Bridge와 GRE Tunnel을 이용한 Overlay 통신
- RAID·스토리지 클러스터, Ceph·GlusterFS 개념
- RPM·DNF, tar·cron 및 Shell Script 자동화

이번 주는 공유 저장소에서 시작해 가상 머신의 실행 위치와 네트워크를 다루고, 반복되는 운영 작업을 자동화하는 흐름으로 이어졌다. 일별 상세 기록은 원본 학습자료를 바탕으로 모두 연결했다.
