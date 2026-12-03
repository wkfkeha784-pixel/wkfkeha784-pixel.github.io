---
title: "KT Cloud 부트캠프 1주차 학습기록"
date: 2026-12-03
lastmod: 2026-12-03
draft: false
record_period: "학습 기간 2026.05.12~2026.05.15"
description: "네트워크 기초부터 Wireshark 패킷 분석, GNS3 라우팅, Rocky Linux 웹서버, NAT/PAT 및 GRE 터널까지 공부한 첫 주 기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 1주차"]
record_type: "weekly"
study_date: "2026-05-12"
tags: ["KT Cloud Bootcamp", "Network", "Linux", "AWS"]
---

부트캠프 첫 주에는 네트워크를 중심으로 클라우드 인프라의 기본 개념을 공부했다. 이론 수업에서 배운 IP, MAC, Subnet, Routing을 GNS3와 VMware 환경에서 확인하고 Linux 웹서버 구성까지 진행했다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 5월 12일 - 네트워크 및 클라우드 기초

[5월 12일 상세 학습기록 - 네트워크, 클라우드 및 가상화 기초](../kt-cloud-bootcamp-20260512/)

- LAN/WAN, IP/MAC, Subnet, Gateway, DHCP
- IaaS/PaaS/SaaS, VM, Container, Ansible
- AWS VPC 및 패킷 전달 경로

## 5월 13일 - OSI 7계층, Wireshark 및 GNS3 실습

[5월 13일 상세 학습기록 - OSI 7계층, Wireshark 및 GNS3 실습](../kt-cloud-bootcamp-20260513/)

- IPv4/IPv6, Underlay/Overlay, VXLAN, OSI/PDU
- TCP/UDP, Wireshark HTTP 패킷 분석, Subnetting
- GNS3 라우팅, AWS Route Table, VMware 및 모니터링

## 5월 14일 - 정적 라우팅, NAT/PAT 및 Linux 웹서버 실습

[5월 14일 상세 학습기록 - 정적 라우팅, NAT/PAT 및 Linux 웹서버 실습](../kt-cloud-bootcamp-20260514/)

- NAT/PAT, Static Route, Default Route 및 GNS3 본사·지사망 구성
- VMware VMnet, Rocky Linux, Apache httpd 및 Full Clone
- ping 실패와 복제 VM 접속 대상 혼동, 네트워크·서비스 점검 순서

## 5월 15일 - NAT/PAT, GRE 터널 및 3-Tier 아키텍처

[5월 15일 상세 학습기록 - NAT/PAT, GRE 터널 및 3-Tier 아키텍처](../kt-cloud-bootcamp-20260515/)

- L4/L7 Load Balancer, ACL, Static NAT 및 Dynamic PAT 설정
- Linux 웹서버 HTTP/SSH 접속, AWS VPC와 Web/WAS/DB 구조
- GRE 터널, Wireshark 평문 패킷 분석, IPsec VPN 및 하이브리드 스토리지

첫 주에는 서버를 구성하는 것뿐 아니라 패킷이 실제로 이동하는 경로를 확인하는 데 시간을 많이 썼다. 이후 AWS 인프라를 구성할 때도 라우팅과 NAT, 서비스 상태, 접근 제어를 함께 확인할 수 있도록 복습해 두었다.
