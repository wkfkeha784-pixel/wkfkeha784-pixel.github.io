---
title: "KT Cloud Associate 02 - 조직 관리와 IAM"
date: 2026-12-04
draft: false
record_period: "학습일 2026.12.02"
description: "Organization과 Project, RBAC 권한 모델, 모니터링 및 비용 관리의 역할을 비교했다."
categories: ["Learning"]
series: ["kt cloud Certified Associate"]
series_order: 2
weeks: []
record_type: "article"
study_date: "2026-12-02"
tags: ["KT Cloud", "IAM", "RBAC", "Monitoring", "FinOps"]
---

클라우드 자원을 운영하려면 조직의 관리 범위와 권한을 먼저 정해야 한다. KCP의 조직·프로젝트 구조를 이론 중심으로 공부하며 가상의 개발·운영 환경에서 자원을 분리하고 권한을 부여하는 방식을 살펴봤다.

**시리즈:** [01 - 클라우드 개념과 KCP](../kt-cloud-associate-01-introduction/) · **02 - 조직 관리와 IAM** · [03 - 네트워크 구성과 트래픽 흐름](../kt-cloud-associate-03-networking/)

## 1. Organization과 Project

![조직과 운영·개발 프로젝트의 논리 구조](../../images/kt-cloud-associate/organization.svg)

Organization(조직)은 조직 단위의 관리와 결제 설정을 다루는 범위다. Project(프로젝트)는 업무별 자원과 운영 권한을 분리하기 위한 단위다. 예를 들어 개발팀과 운영팀의 자원은 별도 프로젝트로 관리하고 조직 관리 권한은 필요한 관리자에게만 부여할 수 있다.

| 기준 | Organization | Project |
| --- | --- | --- |
| 관리 대상 | 조직 설정, 조직 관리자 | 업무별 자원과 멤버 |
| 예시 | 회사 전체 | 개발·운영 환경 |
| 주의점 | 조직 권한의 영향 범위가 넓음 | 명시적 연결과 권한 범위 확인 |

Project는 네트워크 자체와 동일한 개념이 아니다. 네트워크 연결은 별도 VPC 및 라우팅 정책에서 확인한다.

## 2. 권한을 부여하는 방식

![사용자와 역할, 작업 권한의 관계](../../images/kt-cloud-associate/rbac.svg)

IAM(Identity and Access Management)은 사용자 신원과 자원 접근 권한을 관리하는 체계다. Authentication(인증)은 누가 접속했는지 확인하고 Authorization(인가)은 어떤 작업을 허용할지 판단한다. Audit(감사)은 작업 이력을 확인하는 활동이다.

RBAC(Role-Based Access Control, 역할 기반 접근 제어)는 사용자에게 역할을 부여하고 그 역할의 권한을 이용해 작업을 제어한다.

| 항목 | 의미 | 예시 |
| --- | --- | --- |
| User | 인증된 작업 주체 | 개발 담당자 |
| Permission | 단일 작업 권한 | 서브넷 조회 |
| Role | 권한 묶음 | 네트워크 조회 역할 |
| Scope | 역할을 적용할 범위 | 개발 프로젝트 |

공개 역할 매뉴얼의 권한 표현 예로 `vpc.subnet.list`가 있다. 서비스, 리소스, 작업을 분리해 표현한다. 역할을 할당할 때는 조직 역할인지 프로젝트 역할인지도 확인해야 한다. 조회만 필요한 담당자에게 자원 생성·삭제 권한까지 부여하지 않는 것이 최소 권한 원칙이다.

## 3. 서비스의 범위와 리전

자원의 관리 범위(조직·프로젝트)와 리전은 별개다. KCP 교육 과정과 공공 매뉴얼의 프로젝트 리소스 분류가 일부 다르므로 AWS의 계정 구조나 글로벌·리전 범위를 그대로 대입하지 않는다.

상품별 자원 범위와 현재 제공 상태는 해당 상품 문서와 실제 콘솔에서 확인한다.

## 4. 모니터링과 감사

| 확인 목적 | 필요한 데이터 |
| --- | --- |
| 서버 부하 확인 | CPU 사용률, 메모리, 네트워크 등 메트릭 |
| 요청 오류 분석 | 애플리케이션 로그 |
| 변경 작업 추적 | 누가 언제 어떤 작업을 했는지에 대한 감사 로그 |

Monitoring(모니터링)은 상태와 성능 지표를 관찰하고 임계값에 따라 경보를 발생시키는 방식이다.

예를 들어 웹서버의 응답 오류율이 증가하면 메트릭으로 장애 범위를 좁히고 애플리케이션 로그를 확인한다. 직전에 권한이나 방화벽 변경이 있었다면 감사 로그로 작업 이력을 추적한다. 특정 서비스의 로그 항목과 보관 기간은 상품별 문서에서 확인한다.

## 5. 비용과 운영

FinOps(핀옵스)는 재무와 운영, 개발이 협력하여 클라우드 사용량과 지출을 관리하는 활동이다. 자원을 무조건 줄이기보다 서비스 요구 사항과 비용의 균형을 맞추는 것이 목적이다.

프로젝트별 비용을 확인하고 유휴 인스턴스·볼륨의 사용 목적을 점검한다. 삭제하기 전 의존 관계와 백업을 확인하고, 변경 후 비용 및 서비스 상태를 다시 확인한다. 자동 삭제는 운영 자원에 영향을 줄 수 있으므로 관리 정책과 승인 범위를 먼저 정한다.

## 참고 자료

- [KCP 조직 구조](https://manual.cloud.kt.com/g/kcp/management-organization-structure)
- [IAM 사용자 관리](https://manual.cloud.kt.com/g/kcp/management-iam-user)
- [IAM 역할 관리](https://manual.cloud.kt.com/g/kcp/management-iam-role)

학습일 2026.12.02, 공개 자료 확인일 2026.12.04.
