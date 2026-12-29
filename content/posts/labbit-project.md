---
title: Labbit - AWS와 OpenStack을 연결한 클라우드 실습 플랫폼
date: 2026-12-29
draft: false
record_period: 2026.09.16~12.03
description: 사용자별 실습 환경과 웹 Workspace를 연결하고 서비스 장애 대응과 재해 복구 준비에 참여한 팀 프로젝트.
categories:
- Lab & Projects
series:
- Labbit
record_type: project
series_order: 1
study_date: '2026-09-16'
slug: labbit-project
tags:
- AWS
- OpenStack
- Kubernetes
- GitOps
- Disaster Recovery
- React
---

Labbit은 클라우드 교육에서 학생마다 실습 환경을 제공하고, 브라우저에서 파일을 수정하거나 터미널을 사용하는 과정을 하나의 플랫폼으로 연결한 프로젝트다. 실습 환경을 제공하는 것뿐 아니라 사용자가 작업 중인 VM을 관리하고, 장애가 발생했을 때 기존 작업과 새 환경의 상태를 구분하는 것도 중요했다.

2026년 9월 16일부터 12월 3일까지 진행한 7인 팀 프로젝트다. 나는 React 기반 Frontend 개발과 API 연동, 실제 브라우저 검증을 맡았고 후반에는 AWS 오사카 재해 복구(DR, Disaster Recovery)의 배포 준비 및 시험 증거 인수를 담당했다.

## 교육 서비스와 실습 자원을 분리하기

브라우저에서 수업과 실습을 진행하는 웹 서비스와 실제 실습 VM을 실행하는 인프라는 서로 다른 역할을 맡았다. 팀은 AWS EKS(Elastic Kubernetes Service)와 OpenStack을 연계하는 구성을 사용했다.

~~~text
사용자 브라우저
  → Web / Backend API (AWS EKS)
  → Connector / Provider 제어 경로
  → OpenStack 실습 환경

Backend → PostgreSQL (Amazon RDS)
~~~

Web과 Backend는 인증·수업·실습 환경 관리 및 사용자 요청을 처리하는 영역이다. Connector와 Provider는 실습 인프라와 연결되는 제어 영역이다. 학생이 터미널에서 명령을 실행하거나 파일을 읽을 때에는 단순히 웹 페이지가 열리는 것과 달리 올바른 실행 환경과 세션에 접근해야 한다.

OpenStack VM의 생성과 종료처럼 외부 시스템 상태를 바꾸는 작업은 요청이 지연되거나 응답이 중단될 수 있다. 따라서 화면에서 진행 표시가 끝났다는 것과 실제 VM 상태가 변경됐다는 것을 같은 의미로 취급하지 않아야 했다.

| 기술 | 프로젝트에서 맡은 역할 |
| --- | --- |
| React / TypeScript / Vite | 웹 사용자 화면과 API·실시간 연결 |
| Kubernetes / AWS EKS | Web·Backend 컨테이너 실행과 배치 |
| OpenStack | 사용자별 가상 실습 환경 |
| Amazon RDS PostgreSQL | 애플리케이션 데이터 저장 |
| Helm / Argo CD | 환경별 Kubernetes 선언과 배포 관리 |
| AWS 서울·오사카 | 주 서비스와 재해 복구 환경의 분리 설계 |

## Workspace에서 중요한 것은 현재 환경과의 연결이었다

나는 사용자 역할별 수업 화면, Workspace와 Terminal, 파일 접근 및 실시간 공유 화면을 구현했다. 일반 API 요청은 HTTP로 처리하고 터미널처럼 실시간 양방향 통신이 필요한 기능은 WSS(WebSocket Secure)를 사용했다.

실습 환경이 교체되거나 접근 권한이 바뀌면 이전 VM의 파일 캐시와 미저장 초안이 현재 화면에 남을 수 있었다. 환경 세대와 요청 시점을 구분하고, 초안은 명시적으로 복원하며 파일 저장 충돌은 ETag로 제어하도록 구현했다. 일시적 서버 오류와 접근 권한 상실도 별도로 처리했다.

10월 22일에는 강사·학생 계정의 READY Workspace 진입과 File Tree 및 Terminal Targets 응답을 직접 확인했다. 앞서 File API가 오류를 반환했을 때 Backend 담당자가 연결 환경을 수정했고, 나는 복구된 두 계정의 웹 요청을 확인했다. 화면의 오류와 실제 실습 환경의 문제를 나눠 판단하는 작업이었다.

## 서비스 복구를 준비하며 맡은 일

팀은 서울을 주 서비스 지역으로 두고 오사카에 복구 환경을 준비하는 구조를 설계했다. 데이터 복제뿐 아니라 Kubernetes 배포, 네트워크 접근, 기존 작업의 정산과 사용자 서비스 재개까지 함께 고려해야 했다.

나는 오사카 NetworkPolicy 선언을 보안·배포 담당자와 협의한 범위로 분리하고, Helm 회귀 테스트를 보완했다. DR 시험에 필요한 담당자·근거·측정 계획·정리 절차가 빠지지 않았는지 사전에 확인하는 오프라인 도구도 작성했다. 클라우드 전환과 DB 승격은 인프라 담당자의 역할이었다. 나는 전환 조건을 정리하고 팀이 수행한 개별 시험 결과를 독립적으로 검토했다.

또한 Backend 컨테이너 라이브러리 취약점 보완과 PR 전용 이미지 검사·Smoke Test를 추가해 코드 병합까지 마쳤다. 이 검사를 실제 운영 이미지 배포와 분리한 것이 핵심이었다.

개인 기술 업무는 11월 30일 마감했고 12월 3일 프로젝트를 종료했다. 팀이 각각의 복구 경로를 시험한 기록은 남았지만 전체 DR 복구 시간과 데이터 손실 범위는 확정하지 못했다.

## 상세 프로젝트 기록

- [Workspace 환경 교체와 파일 저장 상태 관리](../labbit-workspace-recovery-verification/)
- [서울에서 오사카로 전환할 때 DR 완료를 어떻게 판단하는가](../labbit-dr-recovery/)
- [컨테이너 이미지 취약점 보완과 PR 전용 보안 CI](../labbit-container-image-security-ci/)
