---
title: "KT Cloud 부트캠프 8주차 학습기록"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습 기간 2026.06.29~2026.07.03"
description: "Elasticsearch 집계와 Kibana 시각화, Logstash 로그 처리, Beats를 이용한 서버·서비스·컨테이너 모니터링 학습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 8주차"]
record_type: "weekly"
study_date: "2026-06-29"
slug: "kt-cloud-bootcamp-week-08"
tags: ["KT Cloud Bootcamp", "Elastic Stack", "Elasticsearch", "Kibana", "Logstash", "Beats"]
---

일곱째 주에는 Elasticsearch에 저장된 데이터를 검색하는 방법을 배웠다. 이번 주에는 검색 결과를 집계하고 그래프로 시각화하는 데서 시작해, 실제 서버의 로그와 메트릭을 수집하는 과정으로 이어갔다. 정규 수업은 월·화·수·금요일에 진행됐고 목요일에는 멘토링과 프로젝트 점검이 있었다.

[KT Cloud 부트캠프 공부기록 전체 목차](../kt-cloud-bootcamp/) · [7주차 학습기록](../kt-cloud-bootcamp-week-07/)

## 6월 29일 - Elasticsearch 집계, Kibana 시각화와 Logstash 입문

- 필드 매핑에 따라 Query DSL의 match, term, range, bool 조건 선택
- Bucket·Metric Aggregation으로 문서 그룹화와 통계 계산
- Kibana 샘플 주문 데이터 시각화, Logstash의 stdin·stdout 파이프라인

[6월 29일 상세 학습기록](../kt-cloud-bootcamp-20260629/)

## 6월 30일 - Logstash 로그 수집과 파싱

- cardinality로 고유값 개수를 구하고 terms 집계와 비교
- file input과 sincedb를 이용한 파일 읽기, mutate로 필드 추출 및 Elasticsearch 저장
- dissect·grok의 로그 형식별 선택, 정규표현식과 시간 변환

[6월 30일 상세 학습기록](../kt-cloud-bootcamp-20260630/)

## 7월 1일 - MariaDB 로그 수집과 Kibana 시계열 분석

- MariaDB 로그 종류와 저장 경로, 로그 접근 권한
- error log를 Logstash로 구조화하고 날짜 필드와 수집 시각 구분
- Elasticsearch 인덱스 저장, Kibana Discover와 TSVB 집계

[7월 1일 상세 학습기록](../kt-cloud-bootcamp-20260701/)

## 7월 2일 - 멘토링 및 프로젝트 점검

정규 수업 진도는 나가지 않았다. 별도의 팀 프로젝트 점검을 진행했다.

## 7월 3일 - Beats 로그와 메트릭 수집

- Filebeat로 MariaDB·Apache 로그 파일 수집
- Metricbeat로 DB 상태, Apache 상태 페이지, Docker 컨테이너 메트릭 수집
- Metricbeat 시작 실패 시 활성 모듈·설정·전송 경로 확인, APT 설치 오류와 잠금 대응

[7월 3일 상세 학습기록](../kt-cloud-bootcamp-20260703/)

## 주간 복습 - 검색부터 데이터 수집까지

| 단계 | 도구 | 확인할 내용 |
| --- | --- | --- |
| 검색 | Elasticsearch Query DSL | 매핑과 조건에 맞는 문서 |
| 분석 | Aggregation, Kibana | 그룹별 문서 수·통계, 시간에 따른 변화 |
| 가공 | Logstash | 원본 문자열에서 시간·로그 레벨·메시지 추출 |
| 수집 | Filebeat, Metricbeat | 로그 파일과 서비스 상태, 컨테이너 자원 |

로그를 구조화하면 오류 발생 시간이나 서비스 이름을 기준으로 검색하고 집계할 수 있다. 메트릭은 같은 시간대의 CPU·연결 수 등 상태 변화를 보여준다. 두 데이터를 함께 사용하면 장애가 시작된 시점과 영향을 받은 서비스를 좁히는 데 도움이 된다.

Kibana에 데이터가 보이지 않을 때는 원본 이벤트 생성 여부, 수집기와 파싱 결과, Elasticsearch 전송 및 저장 상태, 마지막으로 데이터 뷰와 시간 범위를 나누어 확인한다. 서비스가 실행 중이라는 사실과 데이터가 정상 수집된다는 사실은 구분해야 한다.

실습 환경은 Elastic Stack 7.10.1이었다. 신규 환경에서는 지원 중인 버전과 호환성, 암호화·인증·수집 권한을 확인하고 로그에 민감정보가 포함되지 않도록 구성한다.
