---
title: OneReport - 복수 기관을 연결하는 공공신고 플랫폼
date: 2026-12-29
draft: false
record_period: 2026.08.19~08.21 해커톤
description: 시민의 단일 신고를 사건과 기관별 처리 상태로 연결한 공공신고 PoC 프로젝트.
categories:
- Lab & Projects
series:
- OneReport
record_type: project
series_order: 1
study_date: '2026-08-19'
slug: onereport-project
tags:
- FastAPI
- PostgreSQL
- AWS
- REST API
- SSE
---

OneReport는 시민이 신고 유형과 담당기관을 먼저 판단해야 하는 불편을 줄이기 위한 공공신고 플랫폼 PoC(Proof of Concept, 개념 실증)다. 하나의 사고에 경찰, 소방, 도로관리기관 등 여러 기관이 필요할 수도 있고, 생활·공공신고처럼 어디에 연락해야 하는지 명확하지 않을 수도 있다. 시민은 한 번 상황을 전달하고, 서비스가 필요한 기관을 연결해 진행상황을 보여주는 구조를 만들었다.

2026년 8월 19일부터 21일까지 진행한 해커톤에서 Backend 공동 담당으로 참여했다. 신고와 사건의 데이터 모델, Category 기반 기관 배정, 기관별 상태 전이, Timeline REST API와 SSE, 자동분류 등을 공동 개발하고 통합 시험에도 참여했다.

## 시민·기관·관리자가 하나의 사건을 보는 구조

시민은 자연어 설명과 위치, 사진을 입력하고 자동분류의 결과를 확인하거나 직접 수정할 수 있다. 신고가 접수되면 필요한 기관별로 처리 업무가 생성된다. 각각의 기관은 해당 사건을 확인하고 상태를 변경하거나 추가 협업기관을 요청한다. 관리자는 전체 사건의 진행상황을 확인한다.

![신고 원본과 사건, 기관별 처리 상태 및 사건 이력의 관계](../../images/onereport-routing-smoke/incident-model.svg)

Report는 시민의 원본 신고이고 Incident는 기관이 처리하는 사건이다. 여러 기관이 서로 다른 시점에 업무를 수행할 수 있으므로 기관별 참여와 상태는 IncidentAgency로 분리했다. 상태가 바뀌거나 기관이 추가될 때 Timeline에 이력을 남기도록 구성했다.

## 서비스 구성

~~~text
Route 53: 도메인 → EC2 Elastic IP (DNS 해석)
브라우저 → EC2 / Nginx (HTTPS)
  ├─ React Frontend
  └─ FastAPI Backend
       ├─ PostgreSQL (Amazon RDS)
       └─ Amazon S3 (신고 사진)
~~~

팀은 Frontend와 Backend를 Docker 컨테이너로 실행하고 Nginx에서 HTTPS 연결과 요청 전달을 처리했다. FastAPI와 Pydantic으로 API 요청과 응답을 다루고 PostgreSQL에 신고·사건·기관별 상태를 저장했다.

| 기술 | 프로젝트에서 맡은 역할 |
| --- | --- |
| React / TypeScript / Vite | 시민 신고 화면, 기관·관리자 Dashboard |
| FastAPI / Pydantic | REST API와 요청·응답 데이터 검증 |
| SQLAlchemy Async / Alembic | DB 접근 및 스키마 변경 관리 |
| Amazon RDS PostgreSQL | 신고·사건·기관별 처리 상태 저장 |
| Amazon S3 | 사진 저장 및 제한된 시간의 조회 URL 제공 |
| SSE | 기관 상태 변경을 브라우저에 전달 |
| Docker Compose / Nginx | 서비스 실행 및 HTTPS 요청 연결 |
| Terraform / GitHub Actions | 팀 인프라 구성 및 배포·자동 테스트 |

사진은 DB에 파일 전체를 넣지 않고 S3에 객체로 저장했다. DB에는 객체 식별자인 Object Key를 보관하고, 사건 상세 화면에서 조회가 필요할 때 제한된 유효기간의 Presigned URL을 생성했다. 이렇게 사진 파일과 업무 데이터를 분리했다.

기관의 상태 변경은 Timeline에 저장하며 SSE(Server-Sent Events)는 변경 사실을 브라우저에 전달하는 역할을 했다. 이벤트 연결과 영속적인 처리 이력을 분리한 것이 핵심이다.

## 해커톤 기간에 달라진 설계

초기에는 긴급한 복합사고 중심으로 기관 배정을 구성했다. 마지막 날에는 생활·공공신고까지 처리 대상을 넓히면서 두 가지 Track을 정의했다. 긴급 대응과 일반 처리의 업무 의미는 달라도 신고, 기관 배정, 처리 상태, Timeline이라는 기본 데이터 구조를 재사용할 수 있었다.

또한 자동분류에는 LLM이나 이미지 인식 모델을 연결하지 않고 텍스트 Keyword·Phrase 규칙을 사용했다. 분류를 최종 결정으로 취급하지 않고 시민이 수정한 Category에서 기관을 다시 배정하도록 했다.

8월 21일 팀이 배포한 AWS 환경에서 신고 생성, 사진 저장 및 조회, 기관 상태 변경, 협업기관 추가, 관리자 조회까지 이어지는 Smoke Test(주요 기능 연결 확인)를 마쳤다. 실제 공공기관 시스템과 연동하지는 않았다.

## 상세 프로젝트 기록

- [신고 분류와 기관 배정을 일관되게 연결한 방법](../onereport-routing-smoke/)
