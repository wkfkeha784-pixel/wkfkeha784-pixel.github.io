---
title: "08.26 - Public Cloud·IAM·VPC 연결"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.26"
description: "Public Cloud 인프라와 관리형 서비스, IAM 정책 및 VPC 연결 방식의 차이를 정리했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 15주차"]
record_type: "daily"
study_date: "2026-08-26"
slug: "kt-cloud-bootcamp-20260826"
tags: ["AWS", "kt cloud", "IAM", "VPC Peering", "VPC Endpoint", "CDN"]
---

Public Cloud의 인프라와 서비스 운영 범위를 살펴보고, AWS에서 권한과 네트워크 경로를 구성하는 방법을 배웠다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Region·AZ·Edge

Region은 지리적으로 구분된 클라우드 인프라 범위다. Availability Zone(AZ)은 Region 안에서 장애 범위를 분리하는 단위다. Edge Location은 사용자 가까이에서 콘텐츠 전달 등을 처리하는 거점이다.

CDN(Content Delivery Network)은 원본 서버의 콘텐츠를 Edge에 캐시하여 반복 요청의 지연과 원본 부하를 줄인다. Anycast는 동일한 IP 주소를 여러 거점에서 광고하여 네트워크 경로에 따라 적절한 거점으로 트래픽을 보낸다. 물리적으로 가장 가까운 거점이 언제나 선택된다는 뜻은 아니다.

## 2. 관리형 서비스와 운영 책임

| 서비스 | 운영 관점 |
| --- | --- |
| EC2 | 가상 서버의 OS와 애플리케이션을 직접 관리 |
| RDS | 데이터베이스 인프라와 일부 관리 작업을 서비스에 위임 |
| EKS | Kubernetes 제어 영역을 관리형 서비스로 이용 |
| S3 | 객체 저장소를 API로 사용 |
| Fargate·Lambda | 서버 관리 범위를 줄이고 작업이나 함수 실행에 집중 |

관리형 서비스에서도 데이터, 접근 정책, 애플리케이션 설정과 비용에 대한 사용자의 책임은 남는다.

## 3. IAM User·Role·Policy

IAM(Identity and Access Management)은 누가 어떤 AWS API를 호출할 수 있는지 관리한다. User는 지속적인 IAM 인증 주체이며 Role은 신뢰 관계에 따라 임시 자격증명을 받아 사용하는 주체다.

Policy의 Action은 허용 또는 거부할 동작을, Resource는 적용 대상을 표현한다. Role의 Trust Policy는 누가 Role을 사용할 수 있는지 정하고 Permission Policy는 사용한 Role로 무엇을 할 수 있는지 정한다.

EKS의 IRSA(IAM Roles for Service Accounts)는 Kubernetes Service Account를 IAM Role과 연결하며 OIDC 기반으로 임시 자격증명을 받는다. EKS Pod Identity도 별도의 지원 방식이다. 노드 전체에 광범위한 권한을 주기보다 워크로드마다 필요한 권한을 구분한다.

## 4. VPC Peering과 Endpoint

![VPC Peering 요청에서 양쪽 경로와 접근 정책까지 확인하는 흐름](../../images/kt-cloud-bootcamp-20260826/vpc-peering-check.svg)

VPC Peering은 서로 다른 VPC 사이에서 사설 IP로 통신할 수 있도록 연결한다. 두 VPC의 CIDR이 중복되어서는 안 되며, 연결이 Active여도 왕복 Route가 있어야 한다. A와 B, B와 C를 연결해도 A에서 B를 경유해 C에 접근하는 전이적 연결은 지원하지 않는다.

VPC Endpoint는 지원되는 AWS 서비스 등에 사설 네트워크 경로를 제공한다. 네트워크 경로 확보와 IAM 권한 부여는 별개이며 Endpoint Policy와 서비스 정책도 고려할 수 있다.

## 5. Security Group과 NACL

| 항목 | Security Group | Network ACL |
| --- | --- | --- |
| 적용 범위 | 네트워크 인터페이스 등 | Subnet |
| 상태 추적 | Stateful | Stateless |
| 규칙 | 허용 규칙 | 허용·거부 규칙 |

Stateful인 Security Group은 허용된 통신의 응답을 추적한다. Stateless인 NACL은 왕복 방향에 필요한 규칙을 각각 검토해야 한다. Route가 정상이어도 접근 정책이 막혀 있으면 연결되지 않는다.

## 6. kt cloud VM 실습

강사 실습은 Key Pair 생성, VM 생성 시 User Data 지정, Public IP·Port 설정, SSH·HTTP 접속 순서로 진행했다. User Data는 초기 부팅 시 설치나 설정을 자동화하는 용도로 사용한다.

개인 콘솔에서는 결제 수단 미등록으로 일부 메뉴가 보이지 않는 문제를 확인했다. 개인 환경의 SSH와 HTTP 접속 성공은 확인하지 못했다.

## 7. Backup VPC 준비

AWS 실습에서는 Default VPC와 별도로 Backup VPC 및 Subnet, Internet Gateway, Route를 준비했다. 당시 Backup VPC 주소 범위는 172.32.0.0/16으로 기록되어 있다. 이 범위는 RFC 1918 사설 주소 범위에 속하지 않으므로 신규 사설망 설계에서 그대로 사용하는 것은 피한다.

강사 화면에서 확인한 준비 구성은 다음과 같다.

| 항목 | 당시 설정 |
| --- | --- |
| Default VPC | 172.31.0.0/16 |
| Backup VPC | 172.32.0.0/16 |
| Backup Subnet | 172.32.1.0/24, 172.32.2.0/24 |
| Backup Route | VPC CIDR → local, 0.0.0.0/0 → IGW |

IGW 경로는 Internet 연결용이며 Peering 경로가 아니다. 직접 Internet 통신에는 Subnet의 Route Table 연결, Public IP와 접근 정책이 추가로 필요하다. Peering 이후에는 각 VPC의 Route Table에 상대 CIDR을 Peering Connection 대상으로 추가해 왕복 경로를 검증한다.

이날은 연결 준비 단계였다. Peering 요청·수락 및 Private IP 통신 검증은 후속 실습 범위다.

## 참고자료

- [AWS VPC Peering 동작](https://docs.aws.amazon.com/vpc/latest/peering/vpc-peering-basics.html)
- [Amazon EKS IAM Service Accounts](https://docs.aws.amazon.com/eks/latest/eksctl/iamserviceaccounts.html)
