---
title: "KT Cloud 부트캠프 1주차 학습기록"
date: 2026-12-03
lastmod: 2026-12-03
draft: false
record_period: "학습 기간 2026.05.12~2026.05.15"
description: "네트워크 기초부터 Wireshark 패킷 분석, GNS3 라우팅, Rocky Linux 웹서버, NAT/PAT 및 GRE 터널까지 공부한 첫 주 기록."
categories: ["Learning"]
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

## 5월 15일 - NAT/PAT 및 GRE 터널

Static NAT와 Dynamic NAT, Dynamic PAT의 차이를 공부하고 GNS3 라우터 설정과 연결했다. 내부 서버가 외부로 통신하는 경우와 외부 사용자가 내부 웹서버로 접속하는 경우에 필요한 주소 변환 방식이 다르다는 점을 AWS Elastic IP 및 NAT Gateway 개념과 함께 정리했다.

웹서버의 동작 여부를 확인하는 방법도 복습했다. 서버 내부에서 응답하지 않는다면 서비스와 포트 상태를 먼저 확인하고, 내부 응답은 정상인데 외부에서 접속되지 않는다면 방화벽과 라우팅, NAT 설정을 살펴보는 방식이다.

```bash
systemctl status httpd
curl localhost
ss -lntp
ip route
```

수업 실습에서는 편의상 방화벽을 중지한 경우가 있었지만, 운영 환경에서는 필요한 서비스 포트만 허용하는 것이 적절하다.

이후 Web, WAS, DB를 분리하는 3-Tier 구조와 AWS Public/Private Subnet의 역할을 공부했다. 마지막으로 GRE(Generic Routing Encapsulation) 터널을 구성해 서로 떨어진 사설망 사이의 통신을 확인했다.

Wireshark에서는 GRE 패킷 안에 외부 IP 헤더와 원래 IP 헤더가 함께 나타났다.

```text
Outer IP → GRE → Inner IP → TCP → HTTP
```

GRE 자체에는 암호화 기능이 없어 터널 내부의 HTTP 데이터가 평문으로 보일 수 있다. 통신 경로를 연결하는 GRE와 데이터를 보호하는 IPsec의 역할을 구분해 정리했다.

첫 주에는 서버를 구성하는 것뿐 아니라 패킷이 실제로 이동하는 경로를 확인하는 데 시간을 많이 썼다. 이후 AWS 인프라를 구성할 때도 라우팅과 NAT, 서비스 상태, 접근 제어를 함께 확인할 수 있도록 복습해 두었다.
