---
title: "KT Cloud 부트캠프 1주차 - 네트워크 기초 및 Linux 웹서버 실습"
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

첫날은 LAN과 WAN, IP와 MAC 주소, Subnet, Gateway, DHCP 등 네트워크의 기본 개념부터 정리했다.

IP 주소는 네트워크에서 통신 대상을 구분하는 논리 주소이고, MAC 주소는 로컬 링크에서 프레임을 전달할 때 사용한다. 목적지가 다른 네트워크에 있으면 Gateway를 통해 전달한다. 이 구조를 AWS VPC, Subnet, Route Table의 역할과 연결해서 공부했다.

클라우드 서비스 모델인 IaaS, PaaS, SaaS와 VM, Hypervisor, Container의 차이도 함께 정리했다. Docker, Ansible, Kolla-Ansible은 이후 실습에서 다룰 기술로 기본 개념을 먼저 살펴봤다.

## 5월 13일 - Wireshark 및 GNS3 실습

OSI 7계층과 TCP/IP의 통신 구조를 공부한 뒤 Wireshark로 HTTP 패킷을 분석했다. `tcp.port == 80` 필터를 사용해 TCP 연결이 생성되고 HTTP 요청과 응답이 오가는 흐름을 확인했다.

```text
SYN → SYN, ACK → ACK
HTTP GET → HTTP/1.1 200 OK
```

패킷 상세 정보에서 Ethernet, IP, TCP, HTTP 헤더를 구분하고, 계층별로 어떤 정보가 포함되는지 정리했다.

GNS3에서는 서로 다른 서브넷에 PC를 배치하고 라우터를 통해 ping을 보내는 실습을 했다. 라우터 양쪽 링크에서 캡처한 패킷을 비교하면 일반적인 라우팅에서는 출발지·목적지 IP 주소가 유지되는 반면 Ethernet의 MAC 주소는 전달 구간에 따라 달라진다.

라우팅 테이블에 목적지 경로가 없을 때 통신이 실패하는 경우도 살펴봤다. 라우터에서 사용한 경로 확인 명령은 `show ip route`다. 이 개념을 AWS Route Table과 연결했다.

## 5월 14일 - 정적 라우팅 및 Linux 웹서버

GNS3에서 본사망과 지사망, 인터넷 방향 네트워크를 구성하고 Static Route와 Default Route를 설정했다. VMware에서는 본사와 지사 네트워크를 각각 별도의 VMnet으로 구분하고, 인터넷 방향 연결에는 NAT 네트워크를 사용했다.

```text
본사 웹서버 ─ 본사 라우터 ─ 중간 라우터 ─ 지사 라우터 ─ 지사 클라이언트
```

Rocky Linux에 Apache httpd를 설치하고 `/var/www/html/index.html`에 테스트 페이지를 작성했다. 웹서버 서비스의 즉시 실행과 부팅 시 자동 실행 설정도 구분해서 공부했다.

```bash
systemctl start httpd
systemctl enable httpd
```

본사 웹서버 VM을 Full Clone해 지사 클라이언트를 만드는 과정에서 IP 설정을 수정하기 전에도 같은 웹페이지가 표시되어 접속 대상을 구분하기 어려웠다. Clone 과정에서 웹 문서와 네트워크 설정까지 복사되었을 수 있고, 브라우저 캐시도 가능한 원인이었다.

당시 기록에는 원인을 하나로 확정한 결과가 없다. 대신 VM 복제 후 IP와 Gateway, Hostname, 네트워크 어댑터, 서비스 상태를 다시 확인하는 방법을 정리했다. 서버마다 테스트 페이지의 내용을 다르게 설정하면 실제 어느 서버에서 응답했는지 구분하기도 쉽다.

Windows Host에서 GNS3 라우터로 ping이 실패한 문제도 있었다. 점검 순서는 IP와 Gateway, VMnet 연결, 라우터 인터페이스, Routing Table, 방화벽 순으로 정리했다.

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
