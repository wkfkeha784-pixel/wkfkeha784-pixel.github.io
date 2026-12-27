---
title: "KT Cloud 부트캠프 21주차 학습기록"
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: "학습 기간 2026.10.13~2026.10.16"
description: "Bash 변수·조건·함수에서 KVM 가상머신 생성, MariaDB의 VM 정보 자동 저장까지 자동화 흐름을 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 21주차"]
record_type: "weekly"
study_date: "2026-10-13"
slug: "kt-cloud-bootcamp-week-21"
tags: ["KT Cloud Bootcamp", "Linux", "Bash", "KVM", "MariaDB", "Automation"]
---

이번 주에는 Linux 명령을 스크립트로 연결하고 반복 작업을 자동화하는 방법을 학습했다. Bash 메뉴에서 KVM 가상머신을 생성하도록 확장했고, 마지막에는 VM의 정보가 MariaDB에 저장되어 다시 조회되는 과정까지 확인했다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/)

## 10월 13일 - Bash 기초와 VM 메뉴 준비

- 변수, 명령 치환과 산술 확장, 조건문의 종료 상태
- for·while·select·case를 이용한 반복 및 메뉴
- OS와 VM 정보 입력 메뉴 작성, 실제 VM 생성은 다음날 학습

[10월 13일 상세 학습기록](../kt-cloud-bootcamp-20261013/)

## 10월 14일 - 정규표현식과 KVM 생성

- gawk와 전체 일치 정규표현식으로 입력 확인
- QCOW2 복제, 사양 설정, virt-customize 및 virt-install
- 강의 시연 VM의 사설 IP와 SSH 로그인 확인

[10월 14일 상세 학습기록](../kt-cloud-bootcamp-20261014/)

## 10월 15일 - 함수와 자동화 코드 검증

- 위치 인자, stdout 데이터와 종료 상태, 지역 변수
- 공통 함수 파일을 source하고 실제 함수 결과 확인
- 입력·경로·옵션 오류 분석, VM 종료 및 디스크 제거 메시지 확인

[10월 15일 상세 학습기록](../kt-cloud-bootcamp-20261015/)

별도 이력서·자기소개서 특강도 있었으나 세부 강의자료는 확인되지 않아 이 기술 복습에서는 Bash 내용에 집중했다.

## 10월 16일 - MariaDB와 VM 정보 저장

- SQL 기본 작업 및 계정 권한, instance 테이블 설계
- 최소 권한 계정, 인증 옵션 파일, Bash Here Document
- VM 생성 완료 메시지와 DB INSERT 이후 SELECT 결과 확인

[10월 16일 상세 학습기록](../kt-cloud-bootcamp-20261016/)

## 이번 주 공통 운영 기준

| 단계 | 확인할 것 |
| --- | --- |
| 입력 | 유효한 OS·VM 이름·사양, 중복 및 원본 파일 |
| 실행 | 각 명령의 실제 종료 상태, 생성한 리소스 |
| VM 검증 | libvirt 상태, IP 조회, 게스트 SSH·서비스 |
| DB 기록 | 제한된 계정 권한, INSERT와 기대 레코드 조회 |
| 실패 복구 | 기존 리소스 보호, VM·DB의 실제 상태 대조 |
| 정리 | 도메인 정의·디스크·DB 레코드 각각 확인 |

10/14에는 SSH 로그인 화면, 10/16에는 VM 생성 완료와 DB 1행 조회를 확인했다. 서로 다른 실습 결과이며, 10/16 VM의 SSH나 삭제까지 완료됐다는 근거로 합칠 수는 없다. 자동화는 성공 안내를 출력하는 것만이 아니라 각 시스템의 결과를 확인하는 과정까지 포함해야 한다.

## 복습 질문

- Bash의 명령 치환과 산술 확장은 무엇이 다른가?
- `return`으로 큰 정수를 전달하면 왜 값이 달라질 수 있는가?
- 입력 검증을 모두 마친 후 QCOW2를 복사하는 이유는?
- VM running과 SSH 로그인은 왜 다른 성공 기준인가?
- DB 계정의 INSERT·SELECT 권한만으로 어떤 작업을 수행할 수 있는가?
- VM은 생성됐지만 DB INSERT가 실패했을 때 어떻게 상태를 대조할 것인가?
