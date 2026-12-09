---
title: "06.25 - Elasticsearch Mapping과 문자열 검색, Template·Analyzer"
date: 2026-12-07
draft: false
record_period: "학습일 2026.06.25"
description: "모니터링 도구 비교에서 시작해 Elasticsearch의 문서 구조, 매핑, 문자열 검색, 템플릿과 분석기를 공부한 기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 7주차"]
record_type: "daily"
study_date: "2026-06-25"
slug: "kt-cloud-bootcamp-20260625"
tags: ["KT Cloud Bootcamp", "Elastic Stack", "Elasticsearch", "Kibana", "Prometheus", "InfluxDB", "Grafana"]
---

전날에는 Ubuntu VM에 Elasticsearch와 Kibana 7.10.1을 설치하고 샘플 데이터를 추가했다. 25일에는 로그 분석 도구와 메트릭 수집 도구의 차이를 살펴본 뒤 Elasticsearch에 문서를 넣고, 필드 타입과 분석 방식에 따라 검색 결과가 어떻게 달라지는지 공부했다.

[7주차 학습기록](../kt-cloud-bootcamp-week-07/) · [전체 학습기록](../kt-cloud-bootcamp/)

당시 메인 노트와 일일·주간 복습에 근거한 기록이다. 수업에서 사용한 환경과 현재 공식 문서의 설명을 구분하며, 예제와 실제 관찰 결과는 각각 표시한다. 용어의 한글 발음은 근사 표기다.

## 1. 전날 ELK에서 검색 설계로

[6월 24일 학습기록](../kt-cloud-bootcamp-20260624/)에서는 Elastic Stack의 구성요소와 Kubernetes 배포 예시를 살펴보고 Kibana Dev Tools에서 샘플 인덱스를 확인했다. 이번 수업은 그 데이터를 어떻게 저장하고 검색할 것인지 이해하는 과정이었다.

| 학습 순서 | 주요 내용 |
| --- | --- |
| 모니터링 도구 비교 | ELK, Prometheus, InfluxDB의 데이터와 수집 방식 |
| 문서 저장 구조 | Index, Document, Field, Mapping, REST API |
| 문자열 검색 | text, keyword, Multi Field |
| 반복 설정과 분석 | Index Template, Dynamic Template, Analyzer |
| 검색 조건 | Query Context와 Filter Context 기초 |

첫 번째 주제에서 중요했던 것은 도구 이름보다 운영 중 답을 찾고 싶은 질문을 먼저 구분하는 일이었다. 같은 서버라도 장애 원인을 찾기 위해 필요한 로그와 상태 변화를 감시하기 위한 수치가 다르다.

모니터링 도구 비교는 강의와 복습 중심이었다. 이날 Prometheus나 InfluxDB를 별도로 설치하고 실제 메트릭을 수집했다는 기록은 없다.

## 2. 로그·메트릭·이벤트·트레이스

시스템 운영에서 상태를 확인할 때 수치와 사건 기록, 요청 경로를 서로 연결할 수 있다.

| 데이터 | 의미 | 인프라 운영 예시 |
| --- | --- | --- |
| Log(로그) | 특정 시점에 발생한 일을 기록 | 웹 접근 기록, 애플리케이션 예외, 로그인 실패 |
| Metric(메트릭) | 시간에 따라 측정하는 수치 | CPU 사용률, 메모리, 디스크, 요청 수 |
| Event(이벤트) | 특정 사건이나 상태 변화의 기록 | 배포 완료, Pod 재시작, 장애 알림 |
| Trace(트레이스) | 하나의 요청이 처리되는 경로와 소요 시간 | Web → WAS → DB 요청 추적 |

**Observability**(옵저버빌리티, 관측 가능성)는 시스템이 외부로 내보내는 정보를 바탕으로 내부 상태와 문제의 원인을 이해하는 능력이다. Monitoring(모니터링)은 관측 대상의 상태를 지속적으로 확인하는 활동이다.

OpenTelemetry(오픈텔레메트리)는 관측 데이터를 수집·처리·전달하기 위한 표준과 도구 모음이다. Trace는 여러 Span(스팬, 개별 작업 구간)으로 구성될 수 있으며, 이벤트는 로그로 표현되는 경우도 있다. 네 종류를 서로 완전히 배타적인 저장 형식으로 볼 필요는 없다.

### 장애 상황에 적용하는 예시

예를 들어 웹 서비스에서 HTTP 500 오류가 증가한다고 가정한다. 당시 실제 장애를 재현한 결과가 아니라 도구별 역할을 설명하기 위한 예시다.

1. 메트릭에서 오류율과 응답 시간이 증가한 시점을 찾는다.
2. 같은 시간대의 애플리케이션 로그에서 DB 연결 실패 메시지를 확인한다.
3. 배포 및 재시작 이벤트와 시간 순서를 비교한다.
4. Trace가 수집되어 있다면 요청이 어느 구간에서 지연됐는지 조사한다.

수치가 높아진 시점과 로그 발생 시간이 일치하더라도 그것만으로 원인을 확정할 수는 없다. 시간 기준, 요청 식별자, 실제 연결 상태 등의 근거를 추가로 확인해야 한다.

## 3. ELK·Prometheus·InfluxDB의 역할

### ELK와 Elasticsearch

ELK는 Elasticsearch, Logstash, Kibana를 뜻한다. 수업에서는 Beats를 포함한 Elastic Stack의 대표적인 수집 구조를 배웠다.

- Beats(비츠): 호스트에서 로그와 메트릭 등을 수집한다.
- Logstash(로그스태시): 수집한 이벤트를 파싱·변환해 전달한다.
- Elasticsearch(일래스틱서치): 데이터를 문서로 색인하고 검색·분석한다.
- Kibana(키바나): Elasticsearch를 질의하고 관리·시각화한다.

이 구성의 자세한 흐름은 전날 기록에서 다뤘다. Beats와 Logstash를 반드시 모두 거쳐야 하는 것은 아니며, 현재 공식 문서에서도 Elastic Agent를 이용한 수집이나 필요에 따른 Logstash 구성을 설명한다.

Elasticsearch는 JSON(JavaScript Object Notation, 제이슨) 문서와 REST API(Representational State Transfer Application Programming Interface, 레스트 API)를 이용해 로그, 이벤트, 일반 문서 등을 검색할 수 있다. 전문 검색을 위한 역인덱스 등 자료 구조를 사용하며, 색인된 데이터는 일반적으로 갱신 주기 이후 검색에 반영된다.

### Prometheus

**Prometheus**(프로메테우스)는 시간에 따른 수치 데이터를 수집·저장하고 조건을 평가하는 모니터링 시스템이다. 메트릭 이름과 Label(레이블, 대상을 구분하는 속성)을 이용해 시계열을 구분한다.

| 관찰 대상 | 메트릭 예시 |
| --- | --- |
| 서버 자원 | CPU 사용률, 메모리, 디스크, 네트워크 |
| HTTP 서비스 | 요청 수, 오류율, 응답 시간 |
| 애플리케이션 | JVM 메모리, DB 연결 풀 |
| Kubernetes | Pod Ready 상태, 재시작 횟수 |

PromQL(Prometheus Query Language, 프롬큐엘)은 메트릭의 변화량이나 특정 기간의 평균 등을 질의하는 언어다. Prometheus의 규칙은 알림 조건을 평가하고, Alertmanager(얼럿매니저)는 알림 그룹화·중복 제거·전달 등을 담당한다.

### InfluxDB

**InfluxDB**(인플럭스디비)는 TSDB(Time Series Database, 타임 시리즈 데이터베이스), 즉 시계열 데이터베이스다. 시간값이 중요한 센서 측정값, 장비 상태, 이벤트성 데이터 등의 저장과 분석에 사용할 수 있다.

예를 들어 CPU 측정값 30%, 35%, 80%, 50%를 각각의 측정 시간과 함께 저장하면 시간대별 변화나 평균을 조회할 수 있다. 온도·습도·전력량 같은 IoT(Internet of Things, 사물인터넷) 데이터도 같은 방식으로 다룰 수 있다.

### 도구별 비교

| 항목 | ELK | Prometheus | InfluxDB |
| --- | --- | --- | --- |
| 강의의 중심 데이터 | 로그·이벤트·문서 | 메트릭 | 시계열 데이터 |
| 주 용도 | 검색·원인 분석 | 상태 감시·알림 | 시간 기준 저장·분석 |
| 대표 수집 경로 | 에이전트·파이프라인 | HTTP Pull | 생산자·에이전트 Write |
| 질의 언어 | Elasticsearch Query DSL | PromQL | 버전별 InfluxQL·Flux·SQL |
| 대표 화면 | Kibana | Grafana | Grafana |

Query DSL(Domain-Specific Language, 도메인 특화 언어)은 Elasticsearch에서 검색 조건을 구조화하는 질의 방식이다.

> [!NOTE]
> 이 비교는 수업에서 다룬 대표적인 역할을 기준으로 한다. Elasticsearch도 메트릭과 시계열 데이터를 다룰 수 있고, 현재 Elastic Observability는 로그·메트릭·트레이스를 함께 분석하는 기능을 제공한다. Prometheus가 모든 로그를 처리하거나 InfluxDB가 반드시 모든 데이터를 직접 Push로 받아야 한다는 뜻은 아니다.

### InfluxDB 버전에 따른 질의 언어

당시 노트에는 InfluxQL과 Flux가 대표 질의 언어로 정리되어 있다. 2026년 12월 7일 공식 문서 조회 기준, 실제 도입 시에는 제품 계열과 버전을 먼저 확인해야 한다.

| 제품 계열 | 대표 질의 언어와 확인 사항 |
| --- | --- |
| InfluxDB 1.x | InfluxQL 중심; 일부 버전에서 별도 Flux 지원 여부 확인 |
| InfluxDB OSS 2.x | Flux 및 호환 API를 통한 InfluxQL; DBRP 매핑 등 전제 확인 |
| InfluxDB 3 Core | SQL과 InfluxQL 지원; Flux 미지원 |

SQL(Structured Query Language, 에스큐엘)은 구조화된 데이터에 대한 질의 언어다. InfluxQL은 시계열 질의에 맞춘 SQL 유사 언어이고, Flux는 데이터 조회와 처리를 위한 함수형 스크립트 언어다. DBRP(Database and Retention Policy)는 이전 버전의 데이터베이스와 보존 정책을 의미한다.

2.x의 Task·알림 기능이나 3 계열의 기능을 하나의 공통 기능으로 가정하지 않는다. 장기 보관, 쿼리 범위, 데이터 수집 API 및 알림 요구사항은 선택한 제품의 공식 문서로 확인해야 한다. 이날 InfluxDB의 실제 버전이나 설치 결과는 기록되지 않았다.

## 4. Pull과 Push 수집 방식

### Prometheus의 Pull Model

Pull(풀)은 수집기가 대상에 요청을 보내 데이터를 가져오는 방식이다. Prometheus에서는 HTTP를 통한 주기적 수집을 Scrape(스크레이프)라고 한다.

1. 애플리케이션 또는 Exporter가 메트릭 Endpoint(엔드포인트, 접근 주소)를 제공한다.
2. Prometheus에 수집 대상과 주기를 설정한다.
3. Prometheus가 대상에 HTTP 요청을 보내고 메트릭 응답을 받는다.
4. 수집한 시계열을 저장하고 PromQL 질의나 알림 규칙에 사용한다.

Exporter(익스포터)는 기존 시스템의 상태 정보를 Prometheus가 수집할 수 있는 형식으로 노출하는 구성요소다. Service Discovery(서비스 디스커버리)는 Kubernetes처럼 대상이 변하는 환경에서 수집 대상을 발견하는 방법이다.

당시 수업에서 제시한 접근 주소를 일반 예시로 정리하면 다음과 같다.

| 설명용 대상 | Endpoint 예시 |
| --- | --- |
| WAS 호스트의 Node Exporter | http://was-01:9100/metrics |
| 웹 서버용 Exporter | http://web-01:9113/metrics |
| DB용 Exporter | http://db-01:9104/metrics |

포트는 해당 Exporter의 구성에 따라 달라진다. 이 주소들은 수집 방향을 설명하는 예시이며 당시 실제 접속 성공 주소가 아니다.

### InfluxDB의 Push Model

Push(푸시)는 데이터 생산자나 수집 에이전트가 저장소에 데이터를 전송하는 방식이다. 센서나 애플리케이션이 직접 전송할 수도 있고, Telegraf(텔레그래프) 같은 에이전트가 데이터를 수집·변환해 전달할 수도 있다.

1. 센서 또는 에이전트가 측정값과 시간을 준비한다.
2. 필요한 필드와 단위, 전송 형식을 정한다.
3. InfluxDB의 해당 버전 Write API로 데이터를 전송한다.
4. 저장 후 시간 범위와 조건을 기준으로 조회한다.

InfluxDB 3 Core의 공식 문서는 Line Protocol이라는 쓰기 형식과 HTTP API, 클라이언트 라이브러리, Telegraf를 통한 입력 방식을 설명한다. 신규 3 Core 쓰기 작업과 이전 버전 호환 쓰기 API는 구분한다.

Telegraf는 입력 플러그인에 따라 주기적으로 데이터를 가져올 수도 있다. 따라서 저장소에 데이터를 Push한다는 설명은 전체 수집 경로의 마지막 전달 방향을 설명하는 것이지 모든 입력 방식이 Push라는 뜻은 아니다.

### 운영 조건 비교

| 항목 | Pull | Push |
| --- | --- | --- |
| 연결 시작 | 수집기 | 생산자·에이전트 |
| 주요 네트워크 조건 | 수집기에서 대상 Endpoint 접근 | 생산자에서 저장소 쓰기 Endpoint 접근 |
| 수집 제어 | 중앙 수집 설정과 주기 | 생산자·에이전트 전송 설정 |
| 누락 점검 | Scrape 실패 및 대상 상태 | 마지막 수신 시각, 전송 오류, 큐 상태 |
| 장애 대응 | 대상 설정·방화벽·인증 확인 | 인증·재시도·버퍼·전송량 확인 |

Pull 방식에서는 Prometheus가 대상에 연결할 수 있어야 한다. 방화벽, Security Group(보안 그룹), Kubernetes 서비스 및 네트워크 정책을 확인하고, 메트릭 접근 권한도 필요 범위로 제한한다. 정상적인 Scrape 여부를 보여주는 지표와 애플리케이션 자체의 정상 동작은 서로 다른 검사다.

Push 방식에서는 저장소에 도달할 수 있어야 하고, 전송 실패에 대비한 버퍼와 재시도 정책이 필요하다. 재시도에 따른 중복 데이터 처리, 저장소 과부하, 인증 토큰 보호도 함께 고려한다. 데이터가 들어오지 않는 상태를 별도로 감시할 필요가 있다.

> [!IMPORTANT]
> Prometheus의 기본 모델은 Pull이지만 예외적으로 짧게 실행되는 서비스 단위 배치 작업의 결과를 Pushgateway(푸시게이트웨이)에 전달할 수 있다. Prometheus는 그 Gateway를 다시 Scrape한다. 일반 서버의 접근 문제를 무조건 Pushgateway로 해결하는 방식은 적절하지 않다. 오래된 메트릭의 수명 관리와 대상 상태 감시가 달라지기 때문이다.

Pull과 Push는 어느 한쪽이 항상 우수한 구조가 아니다. 수집 대상의 수명, 접근 방향, 전송 주기, 누락 감지 방법과 운영 책임을 기준으로 선택한다.

![Prometheus의 HTTP scrape 요청과 메트릭 응답 방향 및 InfluxDB의 생산자 주도 쓰기 경로 비교](../../images/kt-cloud-bootcamp-20260625/pull-push-collection.svg)

## 5. Kibana·Grafana와 목적별 도구 선택

Kibana는 Elasticsearch의 데이터 탐색, API 요청, 관리와 시각화를 지원한다. Grafana(그라파나)는 여러 Data Source(데이터 소스, 조회 대상)의 데이터를 질의해 대시보드와 알림을 구성하는 도구다.

| 구분 | Kibana | Grafana |
| --- | --- | --- |
| 주 연결 대상 | Elasticsearch | Prometheus, InfluxDB, Loki, Elasticsearch 등 |
| 대표 기능 | Discover, Dev Tools, Dashboard | 데이터 소스별 질의, Dashboard, Alerting |
| 수업의 사용 맥락 | 로그·문서 검색과 분석 | 메트릭 변화와 서버 상태 시각화 |

Grafana도 로그와 트레이스를 조회할 수 있고, Kibana도 메트릭을 시각화할 수 있다. 화면에 차트가 나타난다고 실제 데이터 수집 경로, 알림 전달 또는 장애 대응까지 검증한 것은 아니다.

### 질문에 따른 선택

| 확인하려는 내용 | 대표 구성 |
| --- | --- |
| DB 연결 실패 메시지가 언제 발생했는가 | ELK |
| CPU 사용률이 언제 증가했는가 | Prometheus + Grafana |
| 장시간 센서 측정값을 분석하려면 | InfluxDB + Grafana |
| 요청이 지연된 구간은 어디인가 | OpenTelemetry 수집 + Jaeger 등 Trace 백엔드 |
| Kubernetes 상태와 알림을 관리하려면 | Prometheus + Alertmanager, 필요 시 Prometheus Operator |

당시 노트에는 Loki + Promtail + Grafana를 로그 수집·조회 조합으로도 소개했다. Loki(로키)는 로그 저장·질의 시스템이며 Promtail(프롬테일)은 로그 수집 에이전트였다.

> [!NOTE]
> 공식 문서상 Promtail은 2026년 3월 2일 지원 종료(EOL, End of Life)에 도달했다. 6월 수업 노트의 조합은 당시 정리한 예시로 보존하되, 신규 구성에는 Grafana Alloy(앨로이) 또는 다른 지원되는 수집기를 선택한다. 실제 이전 작업을 수행한 기록은 아니다.

### 3-Tier 프로젝트에 연결하기

Bluebell 프로젝트의 Web, WAS(Web Application Server, 웹 애플리케이션 서버), DB(Database, 데이터베이스) 계층을 예로 들어 수집 목적을 나눴다.

| 계층 | 로그 분석 예시 | 메트릭 관찰 예시 |
| --- | --- | --- |
| Web | 접근·오류 로그 | 요청 수, 응답 시간 |
| WAS | 애플리케이션 오류, API 실패 | CPU·메모리, 프로세스 상태 |
| DB | 연결 실패, 쿼리 오류 | 연결 수, 디스크, 느린 쿼리 수 |
| Bastion | SSH 접속 기록 | 자원 사용량, 접속 상태 |

로그는 Filebeat·Logstash 등을 이용해 Elasticsearch에 전달하고 Kibana에서 조사하는 구성을, 메트릭은 Exporter에서 Prometheus가 수집하고 Grafana로 조회하는 구성을 생각해 볼 수 있다. 센서 등 시계열 저장이 주목적이면 Telegraf와 InfluxDB도 선택지가 된다.

이 내용은 프로젝트에 적용할 설계 예시이며 그날 실제로 통합 모니터링을 구축·검증했다는 의미는 아니다. 다음 실습은 Elasticsearch에서 문서를 직접 만들고 필드 정의와 검색 조건의 관계를 확인하는 과정으로 이어졌다.

## 6. Index·Document·Field·Mapping

Elasticsearch에 로그를 수집하면 각각의 로그가 JSON 문서로 색인된다. 이번 실습에서는 작은 예제 데이터를 직접 입력하여 저장 구조부터 확인했다.

| Elasticsearch 용어 | 의미 | RDBMS의 유사 개념 |
| --- | --- | --- |
| Index(인덱스) | 관련 문서를 관리하는 논리적 저장·검색 단위 | Table |
| Document(도큐먼트) | JSON 데이터 한 건 | Row 또는 Record |
| Field(필드) | 문서 내 속성 | Column |
| Mapping(매핑) | 필드의 타입과 색인·검색 방법을 정의하는 설정 | Schema |
| Value(밸류) | 필드에 들어가는 값 | Value |

RDBMS(Relational Database Management System, 관계형 데이터베이스 관리 시스템)와의 비교는 이해를 위한 비유다. Index에는 샤드 구성과 검색용 자료 구조도 연결되며, 관계형 테이블처럼 고정된 모든 컬럼을 각 문서에 요구하지 않는다. Cluster(클러스터)를 Database와 정확하게 일대일로 대응시킬 수도 없다.

예를 들어 `was-log-2026.06.25`라는 인덱스에는 WAS 로그 문서 여러 건이 들어갈 수 있다. 날짜별 이름은 설명용 예시이며 실제 운영 인덱스를 만든 기록은 아니다.

### Mapping이 중요한 이유

| 필드 | 타입 설계 예시 | 목적 |
| --- | --- | --- |
| `message` | `text` | 메시지 내 단어 검색 |
| `level` | `keyword` | 로그 레벨 필터·집계 |
| `status_code` | `short` 또는 `integer` | 숫자 조건과 집계 |
| `timestamp` | `date` | 시간 범위 검색 |

Mapping은 값의 타입뿐 아니라 검색, 정렬, 집계에 사용할 수 있는 방식에도 영향을 준다. 예를 들어 오류 메시지 전체와 로그 레벨을 동일하게 문자열로 취급하더라도, 실제 필요한 검색 방식은 다르다. 구체적인 문자열 검색 차이는 뒤의 실습에서 다룬다.

![인덱스 안의 서로 다른 문서 ID와 필드 타입을 정의하는 매핑의 논리적 관계](../../images/kt-cloud-bootcamp-20260625/index-document-mapping.svg)

## 7. Kibana Dev Tools에서 Index 생성·조회·삭제

REST API에서는 HTTP Method(메서드, 요청 동작)와 URI(Uniform Resource Identifier, 리소스 식별자)를 통해 요청 대상을 지정한다.

| 메서드 | 수업 예시 | 동작 |
| --- | --- | --- |
| GET | `GET index1` | 인덱스 정보 조회 |
| PUT | `PUT index1` | 인덱스 생성 |
| POST | `POST index/_doc` | 자동 ID로 문서 생성 |
| DELETE | `DELETE index1` | 인덱스 삭제 |

메서드만으로 동작을 확정할 수는 없다. 같은 PUT이라도 인덱스 생성 API와 문서 색인 API는 대상 경로와 처리 방식이 다르다.

### 당시 실습

전날 설치한 Elasticsearch와 Kibana 7.10.1 환경을 이어서 사용했다. 메인 노트에는 Kibana Dev Tools에서 `index1`을 생성하고 조회한 뒤 삭제했다고 기록되어 있다.

다음은 당시 명령이다. 이후의 요청은 앞선 응답을 확인한 뒤 각각 실행한다.

~~~http
PUT index1

GET index1

GET _cat/indices
~~~

Dev Tools Console은 위 요청을 Elasticsearch에 전달한다. 예를 들어 Elasticsearch가 같은 호스트의 9200 포트에서 인증 없는 HTTP로 동작하는 격리 실습 환경이라면 터미널에서 다음과 같이 조회할 수도 있다.

~~~bash
curl -X GET http://localhost:9200/index1
~~~

이 curl 명령은 비교용 예시이며 당시 별도 실행 결과가 아니다. 실제 보안 설정이 적용된 환경에서는 올바른 HTTPS 주소, CA 인증서와 인증 수단, 필요한 권한을 사용한다. 수업 환경의 평문 HTTP를 신규 운영 환경의 기본값으로 삼지 않는다.

### 인덱스 설정 확인

`GET index1`은 설정, 매핑, 별칭을 확인하는 요청이다. 당시 노트에는 다음 설정 항목이 정리되어 있다.

| 설정 항목 | 의미 |
| --- | --- |
| `number_of_shards` | Primary Shard 개수 |
| `number_of_replicas` | Primary 하나당 설정된 Replica 수 |
| `provided_name` | 인덱스 생성에 사용한 이름 |
| `creation_date` | 생성 시각 |
| `uuid` | 인덱스 식별자 |
| `version.created` | 생성 당시 버전 정보 |

Shard(샤드)는 인덱스를 분할하는 저장·검색 단위이고, Primary는 원본 샤드, Replica는 복제 샤드다. Replica가 설정되었다고 실제 할당까지 끝난 것은 아니다. 단일 노드에서는 동일 Primary의 Replica를 같은 노드에 배치하지 못할 수 있다. 샤드 구조는 6월 24일 기록에서 다뤘다. 이번 실습의 정확한 샤드 수와 할당 상태를 보여주는 원시 응답은 남아 있지 않다.

### 삭제와 404 응답

> [!WARNING]
> 아래 DELETE는 폐기 가능한 실습 전용 인덱스에만 실행한다. 인덱스 삭제는 문서와 샤드, 메타데이터까지 제거한다. 운영 인덱스 또는 다른 사용자의 데이터가 포함된 대상에 실행하지 않는다.

~~~http
DELETE index1
~~~

삭제 여부를 확인할 때는 다시 조회한다.

~~~http
GET index1

GET _cat/indices?v
~~~

당시 노트에 정리된 삭제 후 오류 예시는 다음과 같다. 실제 HTTP 응답 원문을 보존한 것은 아니다.

~~~text
404 - Not Found
index_not_found_exception
no such index [index1]
~~~

삭제가 의도한 작업이었다면 대상이 없다는 응답은 예상된 결과다. 반대로 삭제하지 않은 인덱스에 같은 오류가 나오면 이름 오타, 대상 클러스터, 생성 요청 결과와 인덱스 목록을 먼저 확인한다. `?v`는 CAT API의 컬럼 헤더를 함께 출력하도록 요청한다. 삭제 후 404라는 사실만으로 삭제 요청 자체의 성공을 소급하여 확정하지는 않는다.

## 8. index2 문서 입력과 ID

다음 실습에서는 `index2`에 두 문서를 직접 입력했다. 이름과 국가, 나이, 성별은 수업에 사용한 교육용 예제 값이다.

### 당시 입력 명령

~~~http
GET index2

PUT index2/_doc/1
{
  "name": "chulsoo",
  "country": "korea"
}

PUT index2/_doc/2
{
  "name": "younghee",
  "country": "korea",
  "age": 25,
  "gender": "female"
}
~~~

| 경로 구성 | 의미 |
| --- | --- |
| `index2` | 저장할 인덱스 |
| `_doc` | 문서 API의 경로 |
| `1`, `2` | 문서 ID |

7.10에서는 과거 Mapping Type을 지정하는 방식이 이미 폐기 예정이었다. 당시 응답의 `_type: "_doc"`은 7.x 호환 형식이다. 현재 API도 문서 경로에 `_doc`을 사용하지만 사용자가 임의의 Mapping Type을 선택하는 자리는 아니며, 현행 응답에 과거의 `_type` 필드가 있다고 가정해서는 안 된다.

대상 인덱스가 없다면 일반 인덱스의 문서 입력 과정에서 자동으로 생성될 수 있다. 7.10의 `action.auto_create_index` 기본값은 true이지만 실제 설정, 일치하는 템플릿, 권한에 따라 결과가 달라진다. 자동 인덱스 생성과 신규 필드의 Dynamic Mapping은 구분해야 한다.

### 같은 ID를 다시 입력하면

일반 인덱스에서 `PUT index2/_doc/1`은 해당 ID가 없으면 문서를 생성하고, 있으면 전체 문서를 새 내용으로 대체한다. 두 번째 문서에만 `age`와 `gender`가 있다는 점도 중요하다. 첫 번째 문서가 동일한 필드를 모두 가지고 있어야 하는 것은 아니다.

| 요청 | 용도 |
| --- | --- |
| `PUT index2/_doc/1` | 지정 ID 생성 또는 전체 교체 |
| `PUT index2/_create/1` | 해당 ID가 없을 때만 생성 |
| `POST index2/_doc` | ID 자동 생성 |
| `POST index2/_update/1` | 일부 필드 변경 등 Update API 사용 |

위 표의 추가 API는 복습용 비교다. 당시 모두 실행했다는 뜻은 아니다. Data Stream(데이터 스트림)의 쓰기 제약은 일반 인덱스와 다르므로 이번 예제의 덮어쓰기 동작을 모든 대상에 그대로 적용하지 않는다.

## 9. 문서 조회와 응답 메타데이터

### 입력 응답 해석

다음 JSON은 S2에 남은 7.x 형식의 응답 예시다. 실제 문서 2가 몇 번 갱신되었는지 입증하는 원시 기록은 아니다.

~~~json
{
  "_index": "index2",
  "_type": "_doc",
  "_id": "2",
  "_version": 2,
  "result": "updated",
  "_shards": {
    "total": 2,
    "successful": 1,
    "failed": 0
  },
  "_seq_no": 2,
  "_primary_term": 1
}
~~~

| 항목 | 의미 |
| --- | --- |
| `_index`, `_id` | 대상 인덱스와 문서 식별자 |
| `_version` | 문서 버전 |
| `result` | created(생성) 또는 updated(갱신) 등 처리 결과 |
| `_shards.total` | 작업 대상 샤드 복사본 수 |
| `_shards.successful` | 작업에 성공한 샤드 복사본 수 |
| `_shards.failed` | 작업에 실패한 샤드 복사본 수 |
| `_seq_no` | 변경 작업의 순서 번호 |
| `_primary_term` | Primary 샤드의 세대 정보 |

`total: 2`, `successful: 1`, `failed: 0`은 모든 복사본이 정상적으로 기록되었다는 의미가 아니다. 할당되지 않은 Replica가 있는 경우에도 이런 형태가 가능하다. 예시만으로 실제 클러스터 상태를 판정할 수는 없다.

Sequence Number(시퀀스 넘버)와 Primary Term(프라이머리 텀)은 동시 수정 충돌을 감지하는 조건으로 사용할 수 있다. 변경 전 확인한 두 값을 `if_seq_no`와 `if_primary_term`으로 전달하면 그 사이에 다른 변경이 생긴 경우 기존 데이터를 무조건 덮어쓰는 것을 막을 수 있다. 이는 공식 API에 기반한 보충 설명이며 당시 동시성 테스트를 했다는 기록은 없다.

### 당시 조회 명령

~~~http
GET index2/_doc/1

GET index2/_doc/2
~~~

메인 노트에 기록된 문서 1의 조회 응답 예시는 다음과 같다.

~~~json
{
  "_index": "index2",
  "_type": "_doc",
  "_id": "1",
  "_version": 1,
  "found": true,
  "_source": {
    "name": "chulsoo",
    "country": "korea"
  }
}
~~~

`found`는 해당 문서를 찾았는지 나타내고, `_source`는 기본적인 저장 설정에서 문서 입력 내용을 확인하는 데 쓰인다. 검색용 역인덱스와 동일한 구조는 아니다. 위 예시는 전체 응답의 필수 항목 목록이 아니며 버전과 설정에 따라 출력이 달라질 수 있다.

### ID 조회와 검색 결과의 시간 차이

`GET index2/_doc/1`은 기본적으로 실시간 조회다. 반면 `GET index2/_search`의 검색 결과는 Refresh(리프레시, 새 색인 내용을 검색 가능하게 만드는 과정) 이후에 반영된다. 입력 직후 ID 조회는 되지만 검색에서 아직 보이지 않는 상황이 가능하다.

검색으로 즉시 검증할 필요가 있다면 색인 요청에서 `refresh=wait_for`를 사용할 수 있다. 반복적인 강제 refresh는 처리 비용이 생기므로 일반 운영 요청마다 적용하지 않는다.

문서 조회에 실패하면 인덱스 존재 여부, 정확한 ID, 입력 응답을 먼저 확인한다. 검색 결과를 이용할 경우 refresh 시점도 고려한다. 당시 별도 refresh 비교 실험이나 문서 조회 실패의 원시 로그는 확인되지 않았다.

## 10. Dynamic Mapping과 숫자·문자열 타입

Dynamic Mapping(다이내믹 매핑, 자동 매핑)은 새 필드가 입력될 때 값의 형태와 설정에 따라 필드 정의를 추가하는 기능이다.

당시 실습에서 다음 요청으로 `index2`의 매핑을 확인했다.

~~~http
GET index2

GET index2/_mapping
~~~

수업 노트에 정리된 자동 매핑 예시는 다음과 같다. 응답 중 age와 name 부분만 발췌한 설명용 JSON이다.

~~~json
{
  "mappings": {
    "properties": {
      "age": {
        "type": "long"
      },
      "name": {
        "type": "text",
        "fields": {
          "keyword": {
            "type": "keyword",
            "ignore_above": 256
          }
        }
      }
    }
  }
}
~~~

| 필드 | 입력값 예시 | 기록된 자동 매핑 예시 |
| --- | --- | --- |
| `name` | "chulsoo", "younghee" | text + keyword |
| `country` | "korea" | text + keyword |
| `age` | 25 | long |
| `gender` | "female" | text + keyword |

`fields.keyword`는 같은 문자열 값을 다른 방식으로 색인하는 하위 필드다. `ignore_above: 256`은 해당 길이를 초과하는 값이 이 keyword 필드에 색인되지 않도록 하는 제한이다. 원본 JSON 값 자체를 삭제하는 설정은 아니다.

### 정수 타입 선택

| 타입 | 비트 | 표현 범위 | 사용 예시 |
| --- | ---: | --- | --- |
| byte | 8 | -128 ~ 127 | 작은 정수 |
| short | 16 | -32,768 ~ 32,767 | 나이, HTTP 상태 코드 |
| integer | 32 | -2³¹ ~ 2³¹-1 | 일반 정수 |
| long | 64 | -2⁶³ ~ 2⁶³-1 | 큰 카운터 |

JSON 정수 `25`는 기본 자동 매핑에서 long으로 추론될 수 있다. 나이처럼 값의 범위가 정해진 데이터에는 short도 충분하다. 단, 실제 값의 범위와 의미, 향후 변경 가능성을 고려해야 한다.

당시 노트에는 작은 타입을 사용하면 저장공간을 줄일 수 있다는 취지의 설명이 있다. Elastic 7.10과 현행 숫자 타입 문서를 대조하면 정수 저장은 실제 값에 따라 최적화되므로, long을 short로 바꾼다고 디스크 사용량이 비트 수의 비율만큼 줄어들지는 않는다. 적절한 범위의 타입은 색인·검색 효율과 데이터 계약 측면에서 선택하며, 이번 수업에서 저장량이나 메모리를 측정한 기록은 없다.

### 자동 매핑의 장점과 한계

| 상황 | 확인할 점 |
| --- | --- |
| JSON 숫자와 숫자 문자열 | `500`과 `"500"`은 입력 타입이 다름 |
| 날짜 문자열 | 날짜 감지 규칙과 형식이 맞는지 확인 |
| 일반 문자열 | text 및 keyword 하위 필드가 모두 필요한지 검토 |
| 계속 증가하는 새 필드 | 불필요한 필드 정의와 mapping explosion 방지 |

기본 숫자 감지는 비활성화되어 있어 문자열 숫자가 반드시 숫자 타입으로 매핑되는 것은 아니다. 날짜 감지, 숫자 감지, 템플릿 및 명시적 필드 정의에 따라 달라진다.

자동 매핑은 빠른 실습과 데이터 탐색에 유용하다. 운영에서는 중요한 필드를 미리 정의하고 필요한 경우 `dynamic: false`로 새 필드의 색인을 제한하거나 `dynamic: strict`로 미정의 필드를 가진 요청을 거부할 수 있다. false는 기본 _source에서 해당 입력 값을 제거한다는 뜻이 아니다. 현행 버전의 runtime 매핑 방식은 별도 기능이며 이번 7.10.1 실습에 소급 적용하지 않는다.

## 11. Explicit Mapping으로 index3 만들기

Explicit Mapping(익스플리싯 매핑, 명시적 매핑)은 필드 타입과 필요한 옵션을 직접 지정하는 방식이다. 수업에서는 이를 정적 Mapping이라고 불렀다.

### 수업 예제와 확인 절차

아래 명령은 아직 존재하지 않는 폐기 가능한 `index3`을 전제로 한다. 실제로 기존 인덱스가 있다면 먼저 읽기 전용 조회로 확인하고, 다음 절의 장애 대응을 참고한다.

~~~http
PUT index3
{
  "mappings": {
    "properties": {
      "name": { "type": "text" },
      "age": { "type": "short" }
    }
  }
}
~~~

`mappings.properties` 안에서 name은 text, age는 short로 지정했다. 인덱스 생성 응답을 확인한 다음 문서를 넣기 전에 매핑을 확인한다.

~~~http
GET index3/_mapping
~~~

이후의 입력과 조회는 원본에 정리된 실습 명령이다.

~~~http
PUT index3/_doc/1
{
  "name": "chulsoo",
  "age": 25
}

GET index3/_mapping

GET index3/_doc/1
~~~

성공 기준은 age의 타입이 아래 예시처럼 short로 나타나고, 문서 조회에서 age 값이 25로 확인되는 것이다.

~~~json
{
  "age": {
    "type": "short"
  }
}
~~~

이 JSON은 정상 설정에서 기대하는 매핑 일부이지 당시 복구 완료 응답이 아니다. 다음 절의 수업 기록에는 short를 지정했지만 long으로 나타난 문제가 남아 있다.

명시적 매핑을 사용해도 지정하지 않은 새 필드는 dynamic 설정에 따라 추가될 수 있다. 모든 미정의 필드를 자동으로 거부한다는 의미는 아니다.

## 12. age가 long으로 남았던 문제와 대응

### 실제 관찰과 원인 후보

수업 중 age를 short로 지정했는데 매핑을 조회하니 long으로 나타나는 상황이 있었다. 당시 일일 복습에서는 기존 필드가 이미 long으로 생성되었을 가능성을 주요 원인으로 정리했다.

| 구분 | 확인 내용 |
| --- | --- |
| 관찰 | short 지정 시도 이후 매핑 조회에서 long 표시 |
| 유력한 추정 | 문서가 먼저 입력되어 age가 long으로 생성됨 |
| 다른 점검 사항 | 기존 인덱스 존재, 생성 요청 실패, 대상 이름·클러스터 불일치 |
| 미확인 | 정확한 명령 순서, 오류 코드와 원시 응답, 조치 후 매핑 |

먼저 현재 상태를 읽기 전용으로 확인한다.

~~~http
GET _cat/indices?v

GET index3

GET index3/_mapping

GET index3/_doc/1
~~~

예상 가능한 실패 흐름은 인덱스 또는 문서가 먼저 생성되고, 그 뒤에 short로 바꾸려 시도하는 경우다. `PUT index3`은 기존 인덱스의 매핑을 수정하는 요청이 아니라 새 인덱스 생성 요청이다. 이미 존재한다면 일반적으로 `resource_already_exists_exception`이 발생한다. 이 오류명은 API 동작을 설명하는 예시이며 당시 실제 오류 로그는 아니다.

기존 인덱스에 매핑을 추가하는 API는 `PUT index3/_mapping`이다. 그러나 이미 존재하는 필드의 타입을 long에서 short로 교체하는 용도로는 사용할 수 없다.

| 변경 요청 | 가능 여부 |
| --- | --- |
| 새 필드 정의 추가 | 가능 |
| 지원되는 매핑 파라미터 변경 | 조건부 가능 |
| 기존 age: long → short | 불가 |
| 기존 name: text → keyword | 불가 |
| 기존 status_code: text → integer | 불가 |

이미 만들어진 검색용 자료 구조와 새 타입의 해석이 달라질 수 있기 때문이다. 모든 매핑 변경이 불가능한 것이 아니라 기존 필드의 타입 자체를 바꿀 수 없다는 점을 구분한다.

### 폐기 가능한 실습 인덱스의 재생성

> [!WARNING]
> 아래는 원본에서 제안한 실습 복구 절차다. 대상이 전용 테스트 인덱스이고 삭제 가능한 데이터인지 확인한 경우에만 적용한다. 운영 데이터가 있거나 용도를 모르면 삭제하지 않는다.

~~~http
DELETE index3
~~~

삭제 응답과 대상 부재를 확인한 뒤, 앞 절의 명시적 매핑 생성 요청을 실행하고 문서 입력 전에 `GET index3/_mapping`에서 short를 확인한다. 그 다음 원본 예제 문서를 입력하고 매핑과 문서를 다시 조회한다.

이 순서에서는 문서가 먼저 들어와 long으로 자동 매핑되는 상황을 방지할 수 있다. 당시 노트에는 이 해결 절차가 정리되어 있지만 재생성 성공 응답과 최종 short 확인 결과는 없다. 따라서 원인은 유력한 추정, 정상화는 미검증 상태로 남긴다.

### 운영 환경이라면: 새 인덱스와 Reindex

Reindex(리인덱스)는 기존 문서를 다른 인덱스로 복사하여 대상 매핑에 맞춰 다시 색인하는 작업이다. 아래는 공식 API에 기반한 복습용 절차이며 당시 실제 운영 마이그레이션을 수행한 결과가 아니다.

1. 기존 매핑, 데이터 범위, 쓰기 경로와 백업을 확인한다. age 값 전체가 short 범위 안에 있는지와 문자열·소수 등 변환이 필요한 입력도 조사한다.
2. 별도의 대상 인덱스를 원하는 매핑·설정·분석기로 생성한다. 원본의 설정과 매핑은 Reindex만으로 자동 복제되지 않는다.
3. 원본 _source 활성 여부와 읽기·쓰기 권한, 여유 공간을 확인한 뒤 문서를 복사한다.
4. 실패 건수, 문서 수, ID와 대표 문서 내용, 매핑, 검색 결과를 비교한다. 복사 중 발생한 신규 입력이나 갱신도 별도로 반영해야 한다.
5. 검증 후 쓰기·읽기 대상이나 Alias(앨리어스, 인덱스 별칭)를 전환하고, 이전 데이터는 복구 계획에 따라 보존한다.

예를 들어 원본이 index3이고 미리 검증·생성한 새 대상이 index3-v2라면 다음 형태의 요청을 사용할 수 있다.

~~~http
POST _reindex
{
  "source": { "index": "index3" },
  "dest": {
    "index": "index3-v2",
    "op_type": "create"
  }
}
~~~

대상은 비어 있는 전용 신규 인덱스라는 전제다. Reindex 완료 응답만으로 전체 데이터가 안전하게 이전되었다고 판정하지 않는다. 쓰기가 계속되는 서비스에서는 쓰기 일시 중지 또는 별도의 변경 동기화와 전환 계획이 필요하다.

이번 실습에서 얻은 핵심은 문서를 넣기 전에 필요한 매핑을 확인하고, 문제가 생기면 실제 요청 응답과 현재 매핑부터 비교해야 한다는 점이다. 단순히 인덱스를 삭제하여 오류를 없애는 방법을 운영 장애 대응으로 일반화하지 않는다.

![age가 long으로 관찰된 문제와 원인 미확정 상태에서 실습 초기화 또는 운영 새 인덱스 재색인을 선택하는 대응 절차](../../images/kt-cloud-bootcamp-20260625/mapping-recovery.svg)

## 13. text와 keyword: 문자열을 검색하는 두 가지 방식

앞 실습에서는 필드의 타입을 미리 정하는 이유를 살펴봤다. 이번에는 같은 문자열이라도 매핑에 따라 검색 결과가 달라지는 것을 직접 확인했다.

예를 들어 로그의 message는 문장 안의 단어를 찾는 데 사용하고, level은 ERROR나 WARN처럼 정해진 값을 기준으로 필터링한다. 두 필드 모두 문자열이지만 필요한 검색 구조가 다르다.

| 구분 | `text`(텍스트) | `keyword`(키워드) |
| --- | --- | --- |
| 색인 방식 | 분석을 거쳐 여러 검색 용어 생성 | 기본적으로 값 하나를 하나의 용어로 색인 |
| 주 용도 | 전문 검색(Full-text Search) | 정확 매칭, 필터, 집계, 정렬 |
| 대표 질의 | match | term, match |
| 예시 | 로그 메시지, 상품 설명, 게시글 | 서버명, 브랜드, 로그 레벨 |
| 집계·정렬 | 일반적인 값 단위 처리에 부적합 | 기본 설정에서 적합 |

### Analyzer와 Token·Term

Analyzer(애널라이저, 분석기)는 문자열을 검색하기 적합한 형태로 바꾼다. 일반적인 분석 과정은 문자를 전처리하고, 토큰으로 분리하고, 토큰을 변환하는 순서로 이루어진다.

| 구성요소 | 역할 |
| --- | --- |
| Character Filter(캐릭터 필터) | 토큰화 전 문자 전처리 |
| Tokenizer(토크나이저) | 문자열을 토큰으로 분리 |
| Token Filter(토큰 필터) | 소문자 변환, 불용어 처리 등 |

수업의 `Cute dog` 예시를 기본 standard 분석기의 동작에 맞춰 정리하면 다음과 같다.

~~~text
입력: Cute dog
토큰화: Cute, dog
소문자 변환: cute, dog
색인에 사용되는 용어: cute, dog
~~~

위 내용은 원리 설명용 예시이며 당시 해당 입력의 Analyze API 원시 출력은 아니다.

- **Token(토큰)**: 분석 과정에서 생성되는 검색 단위다. 텍스트 값 외에 위치와 원문 내 범위 같은 정보도 가질 수 있다.
- **Term(텀, 색인 용어)**: 검색 대상 필드의 색인에 들어 있는 용어다. 분석을 마친 토큰의 값이 색인 용어가 될 수 있다.

수업에서는 Token을 분석 중간 결과, Term을 최종 검색 단위로 구분해 이해했다. 다만 토큰이라는 말이 최종 분석 결과에 사용되지 않는다는 뜻은 아니다. 역인덱스(Inverted Index)는 색인된 용어에서 해당 문서를 찾는 구조로, 전날 학습한 내용을 문자열 분석과 연결할 수 있다.

`text`는 단어 단위의 검색에 적합하지만 임의의 문자열 일부가 항상 검색되는 것은 아니다. 실제 매칭 여부는 색인 분석기와 검색 분석기가 만들어 낸 용어에 따라 결정된다. 한글의 경우에도 단순히 모든 부분 문자열을 검색할 수 있다고 가정하지 않는다.

### keyword와 Normalizer

기본 keyword 매핑은 공백을 포함한 문자열 전체를 하나의 검색 용어로 처리한다. 따라서 `아디다스 모자`와 `아디다스`는 서로 다른 값이다.

다만 Elastic 7.10과 현행 공식 문서에는 **Normalizer**(노멀라이저)를 이용한 정규화도 설명되어 있다. 이는 여러 단어로 분리하는 대신 단일 토큰을 유지하면서 소문자 변환 등의 처리를 적용하는 방식이다. 설정했다면 색인과 match·term 검색에서 정규화된 값을 기준으로 비교한다.

이번 실습 매핑에는 별도 normalizer를 지정하지 않았다. 7.10의 keyword 옵션 중 검색어를 공백으로 분리하는 설정도 기본적으로 비활성화되어 있다. 수업의 정확 매칭 결과는 이러한 기본 설정의 맥락에서 이해해야 한다.

또한 keyword도 검색 점수를 산출할 수 있다. 점수 계산 여부는 필드 타입만이 아니라 질의와 실행 문맥에 따라 달라진다. 이후 Query와 Filter의 차이를 이해할 때 필요한 부분이다.

## 14. keyword_index 실습: 전체 검색 1건과 match 검색 0건

### 매핑과 문서 생성

Kibana Dev Tools에서 content를 keyword로 지정한 인덱스를 생성했다. 아래는 당시 7.10.1 실습 노트의 요청이다. 재실습 시에는 같은 이름의 기존 인덱스가 없는지 확인하고, 폐기 가능한 별도 실습 환경에서 실행한다.

~~~http
PUT keyword_index
{
  "mappings": {
    "properties": {
      "content": { "type": "keyword" }
    }
  }
}

GET keyword_index/_mapping
~~~

노트에 정리된 확인 결과는 content의 타입이 keyword라는 것이다. 매핑 전체 응답을 보존한 것은 아니다.

~~~json
{
  "content": {
    "type": "keyword"
  }
}
~~~

다음 문서를 입력했다.

~~~http
PUT keyword_index/_doc/1
{
  "content": "adidas"
}
~~~

### 전체 검색

~~~http
GET keyword_index/_search
~~~

당시 노트에 기록된 검색 결과 요약이다.

~~~text
hits.total.value: 1
_source.content: "adidas"
~~~

조건 없는 검색은 저장된 문서를 조회하는 동작이다. 이 결과는 adidas가 들어 있는 문서가 검색 가능하다는 것을 보여주지만, 문자열의 일부를 검색할 수 있다는 의미는 아니다.

### adidas hat 검색

~~~http
GET keyword_index/_search
{
  "query": {
    "match": {
      "content": "adidas hat"
    }
  }
}
~~~

당시 직접 확인한 결과는 다음과 같다.

~~~text
hits.total.value: 0
hits: []
~~~

| 비교 대상 | 값 |
| --- | --- |
| 색인된 keyword | adidas |
| match 검색값 | adidas hat |
| 결과 | 0건 |

이 설정에서는 검색값을 adidas와 hat으로 분리해 각각을 찾지 않는다. 전체 검색 용어가 다르므로 일치하는 문서가 없는 것이다.

> [!NOTE]
> 이 0건은 실습에서 확인하려던 정상적인 비교 결과다. 서비스 오류나 색인 장애를 발견한 것이 아니다. 검색 요청의 오류 응답과 성공 응답에 포함된 빈 결과를 구분해야 한다.

검색 결과 수와 값은 당시 S3 노트에 남은 관찰 요약이다. HTTP 상태 코드, took, 샤드별 응답 등 전체 원시 JSON은 보존되어 있지 않으므로 임의로 만들어 넣지 않았다.

### 정확 매칭에 사용하는 질의

수업에서는 match를 사용했다. 다음은 동일한 실습 데이터를 전제로 작성한 복습용 term 질의다.

~~~http
GET keyword_index/_search
{
  "query": {
    "term": {
      "content": "adidas"
    }
  }
}
~~~

기존 데이터와 매핑이 그대로이고 검색에 반영된 상태라면 문서 1이 검색될 것으로 예상된다. 당시 이 term 요청을 별도로 실행한 결과는 기록되어 있지 않다.

keyword에 대한 정확 비교는 term으로 명확하게 표현할 수 있다. 다만 prefix나 wildcard 같은 다른 질의도 존재하므로 keyword가 어떤 부분 일치 검색도 지원하지 않는다는 의미는 아니다.

## 15. Multi Field 매핑과 multi_index의 세 문서

하나의 상품명을 검색창에서도 사용하고, 상품명별 집계에도 사용하려면 두 종류의 색인 방식이 필요하다.

**Multi Field**(멀티 필드)는 하나의 입력 필드를 서로 다른 매핑을 가진 하위 필드로 함께 색인하는 기능이다.

### 당시 매핑 설정

~~~http
PUT multi_index
{
  "mappings": {
    "properties": {
      "content": {
        "type": "text",
        "fields": {
          "keyword": { "type": "keyword" }
        }
      }
    }
  }
}
~~~

| 검색 대상 | 타입 | 사용 목적 |
| --- | --- | --- |
| `content` | text | 상품명에서 단어 검색 |
| `content.keyword` | keyword | 전체 상품명 비교·집계·정렬 |

fields 안의 keyword는 이 예제에서 지정한 하위 필드 이름이다. 자동으로 모든 text 필드에 존재하는 고정 이름은 아니다. 예를 들어 10절에서 본 기본 동적 매핑은 text와 keyword 하위 필드를 함께 만들 수 있지만, 명시적 매핑에서는 실제 설정에 따라 하위 필드가 없거나 다른 이름을 가질 수 있다.

### 문서 입력

수업에서 다음 세 문서를 입력했다.

~~~http
PUT multi_index/_doc/1
{
  "content": "아디다스 모자"
}

PUT multi_index/_doc/2
{
  "content": "아디다스 신발"
}

PUT multi_index/_doc/3
{
  "content": "아디다스 모자"
}
~~~

| 문서 ID | 입력한 content |
| --- | --- |
| 1 | 아디다스 모자 |
| 2 | 아디다스 신발 |
| 3 | 아디다스 모자 |

ID 1과 3은 content 값이 같지만 서로 다른 문서다. 반대로 같은 ID에 다시 PUT하면 8절에서 다룬 전체 교체가 일어나므로 문서 수가 늘어나지 않는다.

### 원본 데이터와 색인 구조의 차이

Multi Field를 사용해도 기본 원본 JSON에는 content라는 입력 필드 하나만 있다. content.keyword를 사용하기 위해 원본에 같은 값을 두 번 입력할 필요가 없다.

~~~json
{
  "content": "아디다스 모자"
}
~~~

이 원본을 text와 keyword 방식으로 각각 색인한다. 다음 절의 검색은 이렇게 만들어진 두 필드를 사용한다.

하위 필드의 매핑은 상위 필드의 옵션을 자동 상속하는 구조가 아니다. 현행 문서도 원본 _source에 새로운 입력 필드를 추가하지 않는다는 점을 명시한다. 여러 분석기나 다른 타입으로 같은 값을 색인하는 데도 Multi Field를 활용할 수 있다.

> [!IMPORTANT]
> 이미 문서가 들어 있는 인덱스에 나중에 Multi Field를 추가할 수는 있지만 기존 문서의 새 하위 필드는 자동으로 채워지지 않는다. 기존 데이터를 다시 색인해야 하며, 필요한 경우 Update by Query 또는 새 인덱스로 Reindex하는 방식을 검토한다. 이번 수업에서는 기존 문서에 대한 소급 적용이나 운영 데이터 재색인 실험을 수행한 기록이 없다.

## 16. text 검색 3건과 keyword 검색 2건

이전 절에서 만든 세 문서를 대상으로 두 번의 검색을 수행했다. 당시 학습의 핵심은 두 질의가 바라보는 필드와 검색어의 차이였다.

### content에서 아디다스 검색

~~~http
GET multi_index/_search
{
  "query": {
    "match": {
      "content": "아디다스"
    }
  }
}
~~~

관찰 기록은 `hits.total.value: 3`이다.

| 반환된 문서 ID | content |
| --- | --- |
| 1 | 아디다스 모자 |
| 2 | 아디다스 신발 |
| 3 | 아디다스 모자 |

content는 text 타입이고 별도 analyzer가 지정되지 않았다. 일반적인 기본 분석기의 동작에 따라 아디다스라는 검색 용어가 두 종류의 상품명에서 공통으로 매칭되는 것으로 설명할 수 있다.

이는 기록된 검색 결과를 매핑과 분석 원리에 따라 해석한 것이다. 해당 인덱스에서 실제로 생성된 모든 토큰과 위치 정보를 별도로 확인한 원시 기록은 없다.

### content.keyword에서 아디다스 모자 검색

~~~http
GET multi_index/_search
{
  "query": {
    "match": {
      "content.keyword": "아디다스 모자"
    }
  }
}
~~~

관찰 기록은 `hits.total.value: 2`이다.

| 반환된 문서 ID | content |
| --- | --- |
| 1 | 아디다스 모자 |
| 3 | 아디다스 모자 |

이 하위 필드는 keyword 타입이고 별도의 normalizer가 없다. 아디다스 신발은 전체 값이 다르므로 문서 2가 제외된다.

### 결과 비교

| 인덱스 | 필드·질의 | 검색어 | 기록된 건수 |
| --- | --- | --- | ---: |
| keyword_index | 조건 없음 | 전체 검색 | 1 |
| keyword_index | content / match | adidas hat | 0 |
| multi_index | content / match | 아디다스 | 3 |
| multi_index | content.keyword / match | 아디다스 모자 | 2 |

같은 match 질의를 사용하더라도 필드 매핑에 따라 검색값을 해석하는 방식이 달라진다. 다만 multi_index의 두 요청은 검색어와 필드가 함께 바뀌었으므로, 이 결과만으로 동일 검색어에 대한 필드별 차이를 독립적으로 측정했다고 할 수는 없다.

위 문서 ID는 반환된 문서의 구성만 나타낸다. 실제 반환 순서와 _score, 전체 응답은 원시 기록이 없어 확정하지 않는다. 여기까지의 네 검색 결과는 수업 중 직접 확인한 기록을 옮긴 것이며 이번 원고 작성에서 다시 실행한 결과가 아니다.

### 동일 검색어를 비교하는 추가 복습

다음 두 요청은 위 실습을 더 명확하게 비교하기 위한 미실행 예시다.

~~~http
GET multi_index/_search
{
  "query": {
    "match": {
      "content.keyword": "아디다스"
    }
  }
}

GET multi_index/_search
{
  "query": {
    "term": {
      "content.keyword": "아디다스 모자"
    }
  }
}
~~~

기존 문서 세 건과 매핑이 그대로라면 첫 요청은 0건, 둘째 요청은 ID 1과 3의 2건이 예상된다. 이 수치는 위 표의 실제 관찰값에 합산하지 않는다.

![content와 content.keyword의 두 검색 경로 및 실제 기록된 3건과 2건 결과와 문서 ID 비교](../../images/kt-cloud-bootcamp-20260625/multi-field-search.svg)

## 17. 검색·집계·정렬 필드 선택과 0건 진단

### match와 term 선택

| 목적 | 적합한 질의 | 확인할 사항 |
| --- | --- | --- |
| 문장에 특정 단어가 있는 문서 찾기 | text의 match | 색인·검색 분석기 |
| 정확한 브랜드나 로그 레벨 비교 | keyword의 term | 대소문자, 공백, normalizer |
| 여러 단어의 구문 검색 | text의 match_phrase | 분석 후 용어 위치 |
| 문자열 접두어·패턴 검색 | prefix, wildcard 등 | 필드 타입, 검색 비용 |

match는 text 필드에서 검색어도 분석하여 색인 용어와 비교한다. 여러 단어를 입력할 때 기본 match의 OR 조건과 AND 조건, 구문 검색의 차이도 고려해야 한다.

term은 기본적으로 입력 문장을 전문 검색용 토큰으로 나누지 않고 색인 용어를 찾는다. 따라서 text의 원문 전체에 term을 요청하면 원하는 결과를 얻지 못할 수 있다. 반대로 keyword의 normalizer가 적용되는 경우에는 정규화된 값이 비교 대상이다. 7.10부터 제공되는 term의 case_insensitive 옵션도 기본값은 false이며, 당시 실습에는 적용하지 않았다.

### 집계와 정렬

Aggregation(애그리게이션, 집계)은 문서를 분류하고 개수나 통계값을 계산하는 기능이다. 정확한 값별 집계에는 일반적으로 keyword를 사용한다.

keyword는 기본적으로 Doc Values(독 밸류스, 열 지향 형태의 디스크 기반 필드 자료 구조)를 제공해 집계와 정렬에 활용할 수 있다.

반면 text는 일반적인 값별 집계와 정렬에 기본적으로 사용할 수 없다. fielddata를 활성화해 분석된 용어에 대한 집계를 수행하는 예외가 있지만, 원본 문자열 단위 집계와 의미가 다르고 JVM Heap(힙) 사용량과 지연 시간이 증가할 수 있다. 무조건 fielddata를 켜기보다 필요한 keyword 하위 필드를 설계하는 편이 적절하다.

다음은 수업에서 배운 Multi Field의 활용 방식을 확장한 복습용 요청이다.

~~~http
GET multi_index/_search
{
  "size": 0,
  "aggs": {
    "by_product": {
      "terms": {
        "field": "content.keyword",
        "size": 10
      }
    }
  }
}
~~~

size: 0은 개별 검색 문서 반환을 생략하고, terms 집계는 지정한 필드의 값별 버킷을 요청한다. 위 세 문서만 존재하고 검색에 반영되어 있다면 아디다스 모자 2건, 아디다스 신발 1건이 예상된다. 당시 실제 집계 응답이나 Kibana Dashboard 구성 성공은 확인되지 않았다.

정렬 역시 content.keyword에 대해 `sort`를 지정하는 방식을 고려할 수 있다. 단, 문자열 정렬은 일반적으로 색인된 값 기준이며 한국어 사전식 정렬이나 동일 값 문서의 안정적인 순서까지 보장한다는 의미는 아니다.

### 운영 데이터의 필드 선택

| 필드 | 일반적인 선택 | 이유 |
| --- | --- | --- |
| message | text | 문장 검색 |
| level, server, service | keyword | 동일 값 필터·집계 |
| 상품명 | text + keyword | 전문 검색과 정확한 값별 집계 |
| status_code | short 또는 integer | 숫자 조건·집계 |
| timestamp | date | 시간 범위·시간순 정렬 |

로그 메시지의 성격에 따라 현행 Elastic에서 제공하는 기계 생성 문자열용 다른 타입도 고려할 수 있다. 이 표는 이번 실습의 text/keyword 선택 원리를 정리한 예시이며 실제 Bluebell 운영 매핑의 구축 결과는 아니다.

Kibana에서 서버별 오류 개수나 브랜드별 판매량을 시각화하려면 필드의 검색 가능 여부뿐 아니라 집계 가능 여부를 확인해야 한다. 서버명이 처음부터 keyword로 지정되어 있으면 server를, 실제 Multi Field가 존재하면 server.keyword를 사용한다.

### 예상하지 못한 검색 0건이 발생한다면

keyword_index의 0건처럼 의도된 결과인지, 원래 찾으려던 문서가 사라진 것인지 먼저 구분한다. 후자라면 다음 순서로 확인할 수 있다.

| 점검 대상 | 확인 내용 |
| --- | --- |
| 대상 인덱스 | 실제 이름·별칭·클러스터가 맞는지 |
| 매핑 | content와 content.keyword의 존재 및 타입 |
| 원본 데이터 | ID, 값, 덮어쓰기 및 입력 성공 여부 |
| 검색 조건 | match/term 선택, 공백·대소문자·normalizer |
| 검색 반영 | Refresh 및 검색 응답의 샤드 실패 여부 |
| 필드 제한 | ignore_above, index 설정, 하위 필드 추가 시점 |

먼저 읽기 전용 요청으로 당시 사용한 인덱스의 데이터를 조사한다.

~~~http
GET _cat/indices?v

GET multi_index/_mapping

GET multi_index/_search

GET multi_index/_doc/1

GET multi_index/_doc/2

GET multi_index/_doc/3
~~~

원본 문서에 값이 있더라도 하위 keyword의 ignore_above 제한을 초과했거나 하위 필드가 문서 입력 후 추가되었다면 그 필드로 검색되지 않을 수 있다. 10절의 자동 매핑 예시에서는 ignore_above: 256이 있었지만 이번 multi_index의 명시적 매핑에는 이 옵션을 지정하지 않았다. 실제 설정을 조회하여 구분한다.

9절에서 다뤘듯 문서 ID 조회 성공과 검색 반영 완료도 별개다. 새 입력을 검증할 때는 필요한 경우 색인 요청의 refresh=wait_for를 이용하고, 불필요하게 반복적인 강제 Refresh를 실행하지 않는다.

분석 방식이 의심된다면 다음 요청으로 필드의 분석 결과를 확인할 수 있다. 이 요청과 결과 확인은 당시 S3 관찰값이 아니라 추가 진단 방법이다.

~~~http
POST multi_index/_analyze
{
  "field": "content",
  "text": "아디다스 모자"
}
~~~

이 API는 필드의 분석 결과를 조사하는 데 도움을 준다. 실제 검색 시 search_analyzer가 따로 지정되어 있다면 그 설정도 비교해야 하며, 분석 결과만으로 전체 검색 조건이 올바르다고 판정할 수는 없다.

재실습 중 resource_already_exists_exception이 발생하면 기존 인덱스의 매핑과 데이터를 먼저 조회한다. 해당 오류는 S3에서 제시한 문제 해결 예시이지 이날 실제로 발생했다는 기록은 아니다. 기존 인덱스를 무조건 삭제하지 않고, 필요하면 새 이름의 실습 전용 인덱스로 검증한다.

이번 실습에서 확인한 것은 문자열 필드의 타입에 따라 같은 match 질의도 서로 다른 결과를 반환한다는 점이다. 단순히 결과가 나오는지만 확인하기보다 어떤 필드를 대상으로 어떤 용어를 검색했는지 설명할 수 있어야 한다.

## 18. Index Template으로 반복되는 인덱스 설정 관리

Index Template(인덱스 템플릿)은 새 인덱스를 만들 때 이름 패턴에 따라 설정과 매핑 등을 적용하는 규칙이다. 날짜별로 로그 인덱스를 생성한다면 매번 같은 매핑을 수동으로 입력하기보다 공통 설정을 먼저 정의할 수 있다.

예를 들어 날짜마다 status_code의 타입이 short, text, long으로 달라지면 여러 인덱스를 함께 검색하거나 Kibana에서 집계할 때 필드 타입 충돌이 발생할 수 있다. 앞서 경험한 long과 short 문제를 반복하지 않도록 생성 단계부터 일관성을 확보하는 것이다.

### 수업에서 사용한 ec2_template

당시 Elasticsearch 7.10.1의 Kibana Dev Tools에서 사용한 설정 예제다.

~~~http
PUT _index_template/ec2_template
{
  "index_patterns": ["ec2_index_*"],
  "priority": 1,
  "template": {
    "settings": {
      "number_of_shards": 1,
      "number_of_replicas": 1
    },
    "mappings": {
      "properties": {
        "name": { "type": "text" },
        "age": { "type": "short" },
        "flavor": { "type": "keyword" }
      }
    }
  }
}
~~~

| 설정 | 의미 |
| --- | --- |
| `ec2_template` | 템플릿 이름 |
| `index_patterns` | 적용할 인덱스 이름의 패턴 |
| `priority` | 일치하는 composable 템플릿 간 우선순위 |
| `template.settings` | 인덱스의 샤드 등 설정 |
| `template.mappings.properties` | 개별 필드 매핑 |
| `number_of_shards: 1` | Primary Shard 한 개 |
| `number_of_replicas: 1` | Primary당 Replica 한 개 |

name은 전문 검색, age는 작은 범위의 정수, flavor는 정확 비교와 집계에 사용할 문자열로 정의했다.

Replica 설정값이 1이라고 실제 Replica가 할당되었다는 뜻은 아니다. 단일 노드라면 같은 Primary의 복제본을 그 노드에 함께 배치할 수 없다. 당시 실제 샤드 배치나 클러스터 상태를 검증한 결과는 이 예제에 남아 있지 않다.

### 7.10과 현행 템플릿 방식

수업의 `_index_template`은 Elasticsearch 7.8부터 도입된 Composable Index Template(조합형 인덱스 템플릿) API다. 과거 `_template` API의 Legacy Template과 구분한다.

| 종류 | 역할 |
| --- | --- |
| Index Template | 인덱스 이름 패턴과 적용 설정 지정 |
| Component Template | 재사용할 설정·매핑·별칭의 묶음 |
| Legacy Template | 과거 방식의 인덱스 템플릿 |

7.10 및 현행 공식 문서에서는 composable 템플릿이 legacy보다 우선하며, 여러 composable 템플릿이 일치하면 가장 높은 priority의 템플릿을 사용한다고 설명한다.

Component Template은 인덱스에 직접 적용되지 않고 Index Template이 참조하여 구성한다. 인덱스 생성 요청에서 명시한 설정과 템플릿 설정의 우선순위도 확인해야 한다.

이번 수업 예제는 별도의 Component Template이나 Data Stream을 사용하지 않았다. 현재 운영 구성에서는 기존 Elastic 내장 템플릿 및 수집 통합 기능과 패턴이 충돌하지 않는지 확인한다. 수업의 priority 1을 모든 환경의 공통 권장값으로 사용하지 않는다.

## 19. 새 인덱스에 템플릿 적용 확인

### 당시 인덱스 생성과 매핑 조회

템플릿을 등록한 뒤 패턴에 일치하는 두 인덱스를 생성한 것으로 수업 노트에 기록되어 있다.

~~~http
PUT ec2_index_2026_1

PUT ec2_index_2026_2
~~~

두 이름은 모두 ec2_index_* 패턴에 해당한다. 다음 요청으로 각 인덱스의 매핑을 확인한다.

~~~http
GET ec2_index_2026_1/_mapping

GET ec2_index_2026_2/_mapping
~~~

메인 노트에는 다음과 같은 매핑 결과 예시가 정리되어 있다.

~~~json
{
  "ec2_index_2026_1": {
    "mappings": {
      "properties": {
        "age": { "type": "short" },
        "flavor": { "type": "keyword" },
        "name": { "type": "text" }
      }
    }
  }
}
~~~

age가 short로 정의되고 나머지 필드도 지정한 타입과 일치하면 템플릿 적용의 성공 기준을 충족한다. 다만 두 인덱스 각각의 전체 응답, 생성 승인 응답 및 실제 Replica 배치 결과는 기록되어 있지 않으므로 모든 검증이 성공했다고 확정하지 않는다.

### 적용 범위와 우선순위

| 새 인덱스 이름 | ec2_index_* 일치 여부 |
| --- | --- |
| ec2_index_2026_1 | 일치 |
| ec2_index_2026_2 | 일치 |
| ec2_index_2026_01_01 | 일치 |
| ec2_log_2026_1 | 불일치 |
| train_index1 | 불일치 |

수업에서는 test_* 패턴의 예도 다뤘다. 해당 템플릿이 등록되어 있고 대상 인덱스가 아직 존재하지 않는다면, 자동 인덱스 생성이 허용된 환경에서 test_index1에 문서를 처음 넣을 때 템플릿이 적용될 수 있다. train_index1은 그 패턴의 적용 대상이 아니다.

또 다른 설명 예시는 ec2_* 패턴의 priority 1 템플릿과 ec2_index_* 패턴의 priority 10 템플릿이 동시에 일치하는 상황이다. 그 둘만 일치한다면 priority 10 템플릿이 선택된다. 패턴 일치 여부만으로 실제 최종 설정을 확정하지 않고 다른 템플릿도 확인해야 한다.

### 템플릿이 적용되지 않을 때

| 원인 후보 | 점검할 내용 |
| --- | --- |
| 이름 패턴 불일치 | 인덱스 이름과 index_patterns |
| 생성 순서 문제 | 인덱스가 이미 존재했는지 |
| 템플릿 요청 실패 | 등록 결과와 저장된 템플릿 |
| 다른 템플릿과 충돌 | 일치하는 템플릿의 priority |
| 명시적 생성 설정 | 인덱스 생성 요청에 포함된 설정 |

다음은 읽기 전용 점검과 설정 시뮬레이션을 위한 요청이다. 시뮬레이션은 공식 문서를 참고한 추가 확인 방법이다.

~~~http
GET _index_template

GET _index_template/ec2_template

GET ec2_index_2026_1/_mapping

GET _cat/indices?v

POST _index_template/_simulate_index/ec2_index_2026_1
~~~

마지막 요청은 실제 인덱스를 생성하지 않고 해당 이름으로 새 인덱스를 만들 경우 적용될 템플릿 구성을 조사한다. 이미 존재하는 인덱스의 실제 매핑과는 별개로 비교해야 한다. 필요한 관리 권한과 API 지원 여부는 설치 버전에 맞춰 확인한다.

### 매핑에 맞지 않는 값과 템플릿 삭제

다음은 수업의 타입 불일치 설명 예시다. test_index2에 age가 short로 정의되어 있다고 가정한다.

~~~http
PUT test_index2/_doc/1
{
  "name": "lee",
  "age": "19 years"
}
~~~

기본 숫자 매핑에서는 변환할 수 없는 문자열로 인해 색인 요청이 거부될 수 있다. 숫자로 변환 가능한 문자열의 처리도 coerce 등 설정에 따라 달라진다. 당시 이 요청의 실제 오류 코드와 로그는 확인되지 않았다.

운영 로그라면 수집 단계에서 값과 타입을 검증하고, 변환할 수 없는 값은 오류 경로로 분리하여 조사할 수 있게 한다.

다음 명령은 수업에서 다룬 템플릿 삭제 예시다.

~~~http
DELETE _index_template/test_template
~~~

> [!WARNING]
> 템플릿 삭제는 향후 인덱스의 생성 설정에 영향을 주는 관리 작업이다. 실제 삭제 전에 사용 중인 인덱스 패턴, 수집 파이프라인, 대체 템플릿을 확인한다. 이미 생성된 인덱스의 매핑과 문서는 이 요청으로 삭제되거나 이전 상태로 되돌아가지 않는다.

기존 인덱스의 매핑을 바꾸고 싶다면 12절의 새 인덱스 및 Reindex 절차를 검토한다. 템플릿이 자동으로 기존 데이터를 수정한다고 가정하지 않는다.

## 20. Dynamic Template으로 새 필드의 매핑 제어

Dynamic Template(다이내믹 템플릿)은 아직 매핑되지 않은 필드가 들어올 때 감지된 타입이나 이름 조건에 따라 매핑을 결정하는 규칙이다.

| 구분 | Index Template | Dynamic Template |
| --- | --- | --- |
| 적용 시점 | 새 인덱스 생성 | 새 필드의 동적 매핑 |
| 기준 | 인덱스 이름 패턴 | 감지 타입·필드명·경로 |
| 설정 위치 | _index_template | mappings.dynamic_templates |
| 목적 | 반복 생성되는 인덱스의 일관성 | 미정의 필드의 타입 제어 |

두 방식은 함께 사용할 수도 있다. 예를 들어 Index Template의 mappings 안에 Dynamic Template을 정의하여 새 로그 인덱스에서도 동일한 필드 생성 규칙을 사용할 수 있다.

### dynamic_index1 예제

~~~http
PUT dynamic_index1
{
  "mappings": {
    "dynamic_templates": [
      {
        "my_string_fields": {
          "match_mapping_type": "string",
          "mapping": {
            "type": "keyword"
          }
        }
      }
    ]
  }
}
~~~

| 설정 | 의미 |
| --- | --- |
| dynamic_templates | 동적 매핑 규칙의 배열 |
| my_string_fields | 규칙을 식별하는 이름 |
| match_mapping_type: string | 새 필드가 문자열 타입으로 감지되면 일치 |
| mapping.type: keyword | 일치한 필드에 적용할 타입 |

수업에서는 다음 데이터로 동작을 설명했다.

~~~http
PUT dynamic_index1/_doc/1
{
  "name": "kim",
  "age": 40
}

GET dynamic_index1/_mapping
~~~

별도의 명시적 매핑이나 충돌하는 조건이 없는 경우 기대하는 매핑은 다음과 같다.

| 필드 | 입력값 | 예상 타입 |
| --- | --- | --- |
| name | "kim" | keyword |
| age | 40 | long |

name에는 문자열 규칙이 적용되고 age는 기존 기본 동적 매핑 규칙에 따라 정수 타입으로 추론된다. 이 표는 S4 및 일일 복습의 예상 결과를 정리한 것으로 실제 전체 매핑 응답은 아니다.

### 적용 조건과 운영상의 주의점

- `match_mapping_type`은 JSON 입력과 감지 규칙에 따라 판별된 타입을 대상으로 한다. 날짜로 감지된 문자열까지 항상 string으로 처리하는 것은 아니다.
- `match`와 `unmatch`는 필드명 조건, `path_match`와 `path_unmatch`는 전체 필드 경로 조건을 지정한다.
- 여러 규칙이 일치하면 배열에서 먼저 일치하는 규칙을 적용한다. 매핑 업데이트로 dynamic_templates를 새로 전달하면 기존 규칙 배열을 교체하므로 순서와 누락을 확인해야 한다.
- 값이 null 또는 빈 배열인 경우에는 일반적으로 해당 값만으로 새 동적 매핑이 생성되지 않는다.

현행 공식 문서에는 runtime 방식도 설명되지만 당시 7.10.1 예제에는 사용하지 않았다.

문자열의 불필요한 Multi Field 생성을 줄이더라도 신규 필드 이름이 계속 증가하는 Mapping Explosion(매핑 폭증) 자체를 막는 것은 아니다. 동적 규칙의 범위와 필드 개수 제한을 관리하고 중요한 필드는 명시적으로 정의한다.

모든 문자열을 keyword로 만드는 규칙 역시 message나 error_message처럼 전문 검색이 필요한 필드에는 부적합할 수 있다. 먼저 중요한 필드를 정한 뒤 동적 규칙은 예측하기 어려운 나머지 입력에 제한적으로 적용하는 것이 안전하다.

![새 인덱스 생성에 적용되는 Index Template과 새 필드에 적용되는 Dynamic Template의 별도 예시 및 예상 매핑](../../images/kt-cloud-bootcamp-20260625/index-dynamic-template.svg)

## 21. Analyzer 구성과 Tokenizer·Token Filter

13절에서 분석기와 Token·Term의 관계를 살펴봤다. 이번 수업에서는 분석 결과를 바꾸는 구성요소의 역할과 선택 기준을 더 자세히 공부했다.

Custom Analyzer는 Character Filter 0개 이상, Tokenizer 한 개, Token Filter 0개 이상으로 구성할 수 있다. 각 Filter의 순서는 분석 결과에 영향을 준다.

### Character Filter

Character Filter는 토큰화하기 전에 문자열을 변환한다. 예를 들어 html_strip은 HTML 태그를 제거하고 HTML 엔티티를 처리할 수 있으며, mapping 방식의 필터는 지정한 문자 치환을 수행한다.

~~~text
원문: hello&nbsp;world
전처리 예시: hello world
~~~

이는 전처리 원리를 보여주는 예시다. 실제 공백의 문자 종류나 원문 위치 정보는 사용하는 필터와 설정을 기준으로 확인한다.

### Tokenizer

수업에서 비교한 Tokenizer는 다음과 같다.

| 종류 | 역할과 특징 |
| --- | --- |
| standard | 유니코드 텍스트 분할 규칙에 따른 일반적인 토큰화 |
| whitespace | 공백 문자 기준 분리 |
| ngram | 지정한 길이의 연속 문자 조각 생성 |
| uax_url_email | URL과 이메일 주소를 하나의 토큰으로 인식 |

원문이 The 10 most loving dog breeds.일 때 기본 설정을 전제로 예상되는 토큰은 다음과 같다.

| Tokenizer | 예상 결과 |
| --- | --- |
| standard | The, 10, most, loving, dog, breeds |
| whitespace | The, 10, most, loving, dog, breeds. |

여기서는 Tokenizer만 비교한다. 소문자 변환은 별도 구성요소나 Analyzer에 의해 수행될 수 있다. standard가 모든 문장부호를 무조건 제거한다는 의미는 아니다.

ngram(엔그램)은 부분 문자열 검색을 위한 설계에 활용할 수 있다. min_gram과 max_gram을 모두 2로 지정한 경우 엘라스틱서치라는 문자열의 예상 조각은 다음과 같다.

~~~text
엘라, 라스, 스틱, 틱서, 서치
~~~

기본 ngram의 길이 설정을 그대로 사용하는 것과는 구분한다. 토큰 수와 인덱스 크기가 증가할 수 있으므로 검색 대상 필드, 색인·검색 분석기의 조합, 데이터량을 고려한다. 이 예제의 실제 저장 용량이나 검색 성능을 측정한 기록은 없다.

### Token Filter

| 종류 | 역할 |
| --- | --- |
| lowercase | 토큰을 소문자로 변환 |
| uppercase | 토큰을 대문자로 변환 |
| stop | 지정된 불용어 제거 |
| stemmer | 언어별 어간 추출 알고리즘 적용 |

Stemmer(스템머)는 단어의 형태가 달라져도 유사한 어간으로 검색할 수 있게 돕는다. 원본에서 loving, loved를 love와 연결해 설명했지만, 실제 Porter 방식의 출력이 반드시 사전에 있는 기본형인 것은 아니다. 알고리즘과 언어 설정에 따라 달라지므로 Analyze API 결과로 검증해야 한다.

영어의 stop 또는 stemmer 설정을 그대로 한국어에 적용한다고 한글 형태소 분석 문제가 해결되는 것도 아니다.

### 기본 Analyzer 비교

다음 표는 같은 원문에 대한 기본 설정의 예상 결과다. 당시 전체 토큰 응답을 새로 확보한 것은 아니다.

| Analyzer | 예상 토큰 |
| --- | --- |
| standard | the, 10, most, loving, dog, breeds |
| simple | the, most, loving, dog, breeds |
| whitespace | The, 10, most, loving, dog, breeds. |
| stop | most, loving, dog, breeds |

7.10 공식 문서와 현행 설명을 대조하면 standard의 기본 stopwords는 _none_이다. 반면 stop 분석기는 simple 계열의 소문자 토큰화에 기본 영어 불용어 제거를 추가한다.

따라서 숫자 10이 stop 분석기에서 사라지는 이유는 숫자를 불용어로 지정했기 때문이 아니라 문자 기반 토큰화 과정에서 제외되기 때문이다. the는 영어 불용어 제거의 결과다.

## 22. Analyze API와 Custom Analyzer 테스트

### stop Analyzer 확인

Analyze API는 입력 문자열에 분석기를 적용한 토큰과 관련 정보를 반환한다. 수업에서 사용한 요청은 다음과 같다.

~~~http
POST _analyze
{
  "analyzer": "stop",
  "text": "The 10 most loving dog breeds."
}
~~~

당시 메인 노트와 복습 자료에 정리된 결과 예시는 다음과 같다.

~~~text
most
loving
dog
breeds
~~~

앞 절의 토큰화 및 불용어 처리 방식에 부합하는 예시다. 전체 응답의 position, start_offset, end_offset 등 실제 속성값은 남아 있지 않다.

### Tokenizer와 Filter 직접 지정

기존 Analyzer를 선택하는 대신 요청에서 분석 구성요소를 지정할 수도 있다.

~~~http
POST _analyze
{
  "tokenizer": "standard",
  "filter": ["uppercase"],
  "text": "The 10 most loving dog breeds."
}
~~~

수업 예제의 예상 토큰이다.

~~~text
THE
10
MOST
LOVING
DOG
BREEDS
~~~

filter는 토큰화 이후 처리하는 Token Filter를 지정한다. 토큰화 전 문자 변환은 char_filter에 지정한다. 두 설정은 서로 다른 처리 단계다.

### customer_analyzer의 사용자 정의 분석기

다음은 수업의 Custom Analyzer 설정 원문이다.

~~~http
PUT customer_analyzer
{
  "settings": {
    "analysis": {
      "filter": {
        "my_stopwords": {
          "type": "stop",
          "stopwords": ["lions"]
        }
      },
      "analyzer": {
        "my_analyzer": {
          "type": "custom",
          "char_filter": [],
          "tokenizer": "standard",
          "filter": ["lowercase", "my_stopwords"]
        }
      }
    }
  }
}
~~~

| 설정 | 역할 |
| --- | --- |
| settings.analysis | 인덱스의 분석 관련 설정 |
| my_stopwords | 이름을 지정한 stop Filter |
| stopwords: ["lions"] | 제거할 토큰 |
| my_analyzer | 사용자 정의 Analyzer 이름 |
| char_filter: [] | 문자 전처리 없음 |
| tokenizer: standard | 일반 토큰화 |
| filter | lowercase 이후 my_stopwords 적용 |

분석기가 등록되었다고 모든 text 필드에 자동으로 사용되는 것은 아니다. 이 설정은 이름이 my_analyzer인 분석기를 정의한 것이다. 특정 필드에 사용하려면 해당 text 매핑의 analyzer로 지정하거나 인덱스의 기본 분석기 등 적절한 설정을 별도로 구성한다.

당시 노트의 테스트 요청은 다음과 같다.

~~~http
GET customer_analyzer/_analyze
{
  "analyzer": "my_analyzer",
  "text": "Tigers Lions Eagles Giants"
}
~~~

공식 문서는 Analyze API의 GET과 POST 방식을 설명한다. 인덱스에 정의한 사용자 분석기를 시험하므로 여기서는 인덱스 이름을 포함한다.

~~~text
예상: tigers, eagles, giants
~~~

먼저 standard로 토큰을 분리하고 lowercase를 거쳐 Lions가 lions로 변환된다. 이어서 my_stopwords에 해당하므로 제거되는 흐름이다. 필터를 반대 순서로 구성했다면 대소문자에 따라 결과가 달라질 수 있다.

이 결과는 원본의 예상 흐름과 일치하지만 당시 전체 응답을 직접 보존한 기록은 없다. 이번 원고 작성에서 분석기를 새로 생성하거나 요청을 재실행한 것도 아니다.

![my_analyzer의 standard 토큰화·lowercase·my_stopwords 적용과 예상 토큰 tigers·eagles·giants 처리 흐름](../../images/kt-cloud-bootcamp-20260625/custom-analyzer-flow.svg)

## 23. 분석기 설정의 변경과 한글 검색의 한계

### 분석기 삭제 시 주의할 점

당시 수업 화면에서 다음과 유사한 요청이 보였다고 노트에 기록되어 있다.

~~~http
DELETE customer_analyzer/my_analyzer
~~~

이는 분석기만 삭제하는 올바른 API가 아니다. 실제로 그 요청을 실행했는지, 어떤 오류가 반환되었는지는 확인되지 않았다.

Analyzer는 인덱스의 분석 설정에 포함되는 구성요소다. 사용 중인 필드의 색인 분석기를 임의로 바꾸어 이미 생성된 검색 용어까지 변경할 수는 없다. 색인 분석기 변경과 변경 가능한 일부 검색 분석기 설정도 구분한다.

> [!WARNING]
> 원본은 폐기 가능한 실습 인덱스를 초기화하는 예로 DELETE customer_analyzer를 소개했다. 이 요청은 분석기 하나가 아니라 인덱스 전체와 문서를 삭제하는 작업이다. 운영 데이터가 있는 인덱스에서 실행하지 않는다.

운영 환경의 검색 품질을 수정할 때는 새 분석기를 먼저 시험하고 필요하면 새 인덱스에 매핑을 정의하여 데이터를 다시 색인한다. 기존 데이터와 검색 결과를 비교한 후 전환하며, 분석기 변경만으로 과거 색인 데이터가 자동 재분석된다고 가정하지 않는다.

### standard Analyzer와 한국어

기본 standard는 유니코드 텍스트 분할 규칙을 이용한다. 한국어를 처리할 수 없는 것은 아니지만 조사, 어미, 복합명사와 같은 형태소의 의미를 충분히 구분하지 못할 수 있다.

수업에서는 한국병원이라는 복합 문자열을 예로 들었다. 이 문자열이 통째로 하나의 토큰으로 남으면 한국이나 병원만 검색했을 때 매칭되지 않을 수 있다.

공백과 문장부호, 분석 설정에 따라 결과는 달라질 수 있다. 따라서 아래는 해당 문제를 조사하기 위한 추가 확인 요청이다.

~~~http
POST _analyze
{
  "analyzer": "standard",
  "text": "한국병원"
}
~~~

실제 토큰 결과를 확인한 뒤 필요한 검색어에 대한 검증을 이어가는 것이 적절하다. 이 요청은 복습용으로 추가했으며 당시 결과를 재현한 것은 아니다.

| 요구사항 | 고려할 분석 방식 |
| --- | --- |
| 일반 영어 로그 검색 | standard 등 기본 분석기 |
| 한국어 문장·복합명사 검색 | Nori 등 한국어 형태소 분석 |
| 문자열 일부 검색 | 요구사항에 맞춘 ngram 등 |
| 상태값·식별자 정확 비교 | keyword 또는 필요한 Normalizer |

Nori(노리)는 Lucene의 한국어 형태소 분석 기능을 Elasticsearch에서 사용할 수 있도록 제공하는 공식 분석 플러그인이다. 수업에서 Arirang이라는 한국어 분석기도 함께 언급했지만, 특정 버전과 배포 환경의 호환성은 이번 기록에서 확인하지 않았다.

현행 공식 문서에서 자체 관리형 Elasticsearch의 플러그인은 실행 중인 버전에 맞춰 설치하고 노드별 적용 및 재시작 조건을 확인해야 한다고 설명한다. 실제 설치와 검색 품질 검증은 이후 학습 주제이며 이번 수업의 실습 성과로 포함하지 않는다.

### 예상과 다른 분석 결과를 조사하는 순서

1. 실제 인덱스의 settings와 mapping에서 분석기 이름 및 대상 필드를 확인한다.
2. 원문과 검색어를 각각 분석하여 나온 토큰을 비교한다.
3. Character Filter, Tokenizer, Token Filter 순서와 대소문자 변환 및 불용어 설정을 확인한다.
4. 색인 분석기와 검색 분석기가 다르다면 의도한 차이인지 확인한다.

분석 결과만으로 전체 검색 성공을 판단할 수는 없다. 기존 문서가 해당 분석기로 색인되었는지와 실제 질의 결과도 별도로 확인해야 한다.

## 24. Query Context와 Filter Context

수업 후반에는 조건에 맞는 문서를 찾는 것과 관련성이 높은 문서를 먼저 보여주는 것이 어떻게 다른지 살펴봤다.

| 구분 | Query Context | Filter Context |
| --- | --- | --- |
| 판단 | 조건 일치와 관련도 | 조건 일치 여부 |
| Score | 질의에 따른 점수 계산 | 해당 조건의 점수 계산 생략 |
| 대표 용도 | 로그 메시지·상품 설명 검색 | 상태값·날짜·숫자 조건 |
| 실행 비용 | 점수 산출 비용이 발생할 수 있음 | 점수 생략 및 일부 캐시 활용 가능 |

Query Context(쿼리 컨텍스트)는 조건이 문서와 얼마나 잘 일치하는지 평가한다. Filter Context(필터 컨텍스트)는 해당 문서가 조건을 충족하는지를 판별하되 관련도 점수를 산출하지 않는다.

text 필드는 Query, keyword 필드는 Filter로만 사용해야 한다는 뜻은 아니다. 질의가 어느 문맥에서 실행되는지와 어떤 필드 타입을 사용하는지는 구분해야 한다.

### Query Context 예제

전날 추가한 Kibana 전자상거래 샘플 데이터를 대상으로 소개한 수업 예제다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match": {
      "category": "clothing"
    }
  }
}
~~~

match를 query 아래에 지정하여 일치하는 문서와 관련도를 평가한다. 실제 검색 가능 여부와 결과는 해당 데이터의 category 매핑과 입력값에 따라 달라진다.

수업에서는 문서별 점수 4.5, 2.1, 0.8과 같은 예를 들어 관련도 순서를 설명했다. 이 값들은 해당 샘플 데이터를 조회하여 확보한 실제 score가 아니다. 별도의 정렬 설정이 없다면 일반적으로 관련도 기준으로 정렬하지만, 모든 요청이 같은 점수 계산식을 사용하지는 않는다.

### Filter Context 예제

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": {
        "term": {
          "day_of_week": "Sunday"
        }
      }
    }
  }
}
~~~

이 요청은 해당 필드에 Sunday라는 용어가 일치하는지 판별하는 조건이다. 의도한 전체 값 비교가 되려면 day_of_week의 실제 매핑을 먼저 확인해야 한다.

bool의 filter 안에 있는 조건은 결과의 관련도 점수에 기여하지 않는다. filter만 있는 bool 질의에서는 일반적으로 score가 0인 결과가 반환될 수 있다. 이는 결과가 없거나 검색에 실패했다는 뜻이 아니다.

7.10의 문서와 현행 설명에서 Filter Context는 점수 계산을 줄이고 조건에 따라 캐시를 활용할 수 있다고 설명한다. 다만 모든 필터가 캐시되는 것은 아니다. 현행 Node Query Cache 문서에서도 term 질의 자체는 캐시 대상이 아니며, 캐시 적격성은 사용 빈도와 세그먼트 등의 조건을 따른다고 설명한다. 무조건 더 빠르다고 단정하지 않고 실제 질의와 데이터로 측정한다.

당시 category와 day_of_week 예제의 정확한 검색 건수, 응답 시간 및 점수 분포는 기록되어 있지 않다.

### 로그 검색에서 두 문맥을 결합하기

다음은 S4에서 소개한 로그 검색 구성 예시다. 실제 Bluebell 운영 인덱스에 실행한 요청이 아니다. message가 text이고 level과 server가 keyword로 매핑된 일반 로그 인덱스를 가정한다.

~~~http
GET app-log-*/_search
{
  "query": {
    "bool": {
      "must": [
        {
          "match": {
            "message": "DB connection failed"
          }
        }
      ],
      "filter": [
        {
          "term": {
            "level": "ERROR"
          }
        },
        {
          "term": {
            "server": "was-01"
          }
        }
      ]
    }
  }
}
~~~

| 조건 | 역할 |
| --- | --- |
| must / match | 메시지의 검색 조건 및 관련도 계산 |
| filter / level | ERROR 조건 충족 여부 |
| filter / server | was-01 조건 충족 여부 |

세 조건을 모두 충족한 문서가 대상이며, filter의 두 조건은 점수에 기여하지 않는다. 기본 match의 여러 단어 검색은 OR 방식일 수 있으므로 DB connection failed라는 구문 전체가 반드시 연속해서 나타난다는 의미는 아니다. 그런 요구사항에는 match_phrase 등을 별도로 검토한다.

이번 수업은 Query와 Filter의 역할을 처음 구분하는 단계였다. 복습 자료에서 금요일 심화 주제로 분류된 Query DSL의 세부 동작과 실제 추가 검색 실험은 이 학습일의 성과에 포함하지 않는다.

![bool must의 message match와 filter의 level ERROR 및 server was-01 조건 결합과 점수 기여 차이](../../images/kt-cloud-bootcamp-20260625/query-filter-context.svg)

## 25. Bluebell 프로젝트에 적용할 로그 수집·검색 설계

5절에서 Web, WAS, DB 계층의 로그와 메트릭 수집 역할을 구분했다. 여기서는 오늘 배운 Elasticsearch 매핑과 검색 방식을 그 구조에 적용해 본다. **당시 수업 노트에 기반한 설계 예시이며, Bluebell에 실제 수집 시스템을 구축하거나 검증한 결과는 아니다.**

### 로그 수집 경로

1. Web·WAS·DB에서 필요한 로그를 발생시킨다.
2. Filebeat 등의 수집기를 사용하고, 필요한 경우 Logstash에서 필드를 파싱·변환한다.
3. Elasticsearch에서 로그를 JSON 문서로 색인한다. 반복 생성되는 인덱스는 Index Template으로 매핑의 일관성을 유지한다.
4. Kibana에서 시간 범위와 서버·로그 레벨 등의 조건으로 로그를 조회하고 집계한다.

메트릭 수집 경로는 4~5절의 Prometheus·Exporter·Grafana 구성을 고려한다. 로그 수집과 메트릭 수집이 실제로 정상 동작하는지는 각각 확인해야 한다.

### 로그 문서와 필드 타입

수업 노트의 WAS 오류 로그를 바탕으로 필드를 확장한 설명용 JSON이다. 원본 예시의 timestamp는 2026-06-25T10:30:00이었다. 아래에서는 예시 시각을 한국시간으로 가정하여 +09:00을 명시했으며, path와 method는 일일 복습의 필드 설계를 설명하기 위해 추가했다.

~~~json
{
  "timestamp": "2026-06-25T10:30:00+09:00",
  "server": "was-01",
  "service": "was",
  "level": "ERROR",
  "message": "DB connection failed",
  "status_code": 500,
  "path": "/api/login",
  "method": "POST"
}
~~~

실제 장애 발생 시각, 서버 주소, 로그 원문이나 실제 HTTP 요청의 증거가 아니다.

| 필드 | 설계 타입 | 이유 |
| --- | --- | --- |
| timestamp | date | 시간 범위 검색·시간순 정렬 |
| server | keyword | 서버별 필터·집계 |
| service | keyword | Web/WAS/DB 계층 구분 |
| level | keyword | ERROR/WARN/INFO 정확 비교 |
| message | text | 오류 메시지 전문 검색 |
| status_code | short | HTTP 상태 코드의 숫자 조건·집계 |
| path | keyword | 경로별 요청 수 집계 |
| method | keyword | HTTP 메서드별 필터·집계 |

status_code는 데이터 계약에 따라 integer도 사용할 수 있다. path에서 검색과 집계가 모두 필요하다면 별도 분석 방식이나 Multi Field를 검토한다. 모든 DB 로그나 Bastion 로그에 HTTP 관련 필드가 있어야 하는 것은 아니다.

다음은 위 설계를 적용하는 **미실행 템플릿 예시**다. 실습용 이름이며 기존 운영 템플릿에 추가하거나 덮어쓰지 않는다.

~~~http
PUT _index_template/bluebell_log_example
{
  "index_patterns": ["bluebell-example-log-*"],
  "template": {
    "mappings": {
      "properties": {
        "timestamp": { "type": "date" },
        "server": { "type": "keyword" },
        "service": { "type": "keyword" },
        "level": { "type": "keyword" },
        "message": { "type": "text" },
        "status_code": { "type": "short" },
        "path": { "type": "keyword" },
        "method": { "type": "keyword" }
      }
    }
  }
}
~~~

이 템플릿은 중요한 필드의 매핑을 정의하는 데 집중했다. 실제 운영에 필요한 샤드 수, Replica, 보존 기간, 동적 필드 규칙은 데이터량과 노드 구성, 보안 및 운영 정책에 맞춰 별도로 정해야 한다. 새로운 수집 구성에서는 사용하는 제품 버전과 기존 Elastic 통합 기능의 템플릿도 확인한다.

### 장애 로그를 검색하는 예시

WAS에서 발생한 ERROR 로그 중 DB 연결 실패 메시지를 조사하는 상황을 가정한다. 앞의 매핑이 적용된 예제 인덱스에 데이터가 이미 들어 있는 경우 다음과 같이 검색할 수 있다.

~~~http
GET bluebell-example-log-*/_search
{
  "query": {
    "bool": {
      "must": [
        {
          "match_phrase": {
            "message": "DB connection failed"
          }
        }
      ],
      "filter": [
        { "term": { "level": "ERROR" } },
        { "term": { "service": "was" } },
        {
          "range": {
            "timestamp": {
              "gte": "2026-06-25T10:00:00+09:00",
              "lt": "2026-06-25T11:00:00+09:00"
            }
          }
        }
      ]
    }
  },
  "sort": [
    { "timestamp": "desc" }
  ]
}
~~~

message는 분석된 용어의 구문 일치를 확인하며, 나머지 조건은 정확한 값과 시간 범위로 대상을 제한한다. timestamp 내림차순 정렬을 명시했으므로 관련도 점수 순서로 결과가 나온다고 가정하지 않는다.

서버별 오류 개수를 집계할 때는 위 조건에 대해 server 필드의 terms 집계를 사용할 수 있다. server가 처음부터 keyword로 정의되어 있으므로 server.keyword를 임의로 사용하지 않는다. 다수 샤드의 terms 집계에서는 반환되는 상위 버킷과 문서 수의 오차 가능성도 확인해야 한다. 실제 검색 건수와 집계 결과는 이번 수업 기록에 없다.

### 운영 환경에서 검증할 사항

| 점검 단계 | 확인할 내용 |
| --- | --- |
| 발생 | 조사할 이벤트가 원본 로그에 남는가 |
| 수집 | 수집기 상태·전송 실패·누락·중복을 확인할 수 있는가 |
| 파싱 | 날짜와 숫자 타입 및 필드 구조가 일관적인가 |
| 색인 | 입력 오류·매핑 충돌·검색 반영을 확인했는가 |
| 검색 | 필터·검색어·시간 범위에 따라 예상 문서가 나오는가 |
| 운영 | 접근 제어·보존 정책·용량·복구 절차를 갖췄는가 |

> [!IMPORTANT]
> 실제 로그에는 계정정보, 인증 토큰, 사용자 식별정보, 요청 본문 등이 포함될 수 있다. 필요한 필드만 수집하고 민감정보를 제거하거나 접근을 제한한다. 예제 매핑과 검색 명령을 적용했다고 해서 실제 수집·보안·복구까지 검증된 것은 아니다.

로그에서 DB 연결 실패 메시지를 찾더라도 그 자체로 DB 서버 장애가 원인이라고 단정할 수 없다. 같은 시간의 연결 상태와 관련 서비스 로그 및 메트릭을 추가로 조사해야 한다.

## 26. 학습 결과와 남은 검증

이번 학습의 흐름은 모니터링 도구의 역할을 이해하는 것에서 시작하여, 실제 데이터를 검색하기 위한 매핑·분석기·질의 설계로 이어졌다.

### 당시 직접 수행하거나 관찰한 내용

| 주제 | 학습 노트에 남은 결과 |
| --- | --- |
| REST API | Dev Tools에서 인덱스 생성·조회·삭제 및 문서 입력·조회 수행 |
| 필드 타입 문제 | short 지정 시도 이후 age가 long으로 표시된 상황 관찰 |
| keyword 검색 | 전체 검색 1건, adidas hat 검색 0건 |
| Multi Field 검색 | content의 아디다스 검색 3건, content.keyword의 아디다스 모자 검색 2건 |
| Index Template | 패턴에 일치하는 두 인덱스를 생성한 수업 기록 |

이 결과는 당시 작성한 메인 노트와 일일·주간 복습에 근거한다. 모든 명령의 원시 응답과 독립적인 실행 증거가 보존되어 있는 것은 아니다. 특히 404 오류와 문서 응답 메타데이터의 예시를 실제 캡처나 로그로 바꾸어 기록하지 않는다.

### 설명·예상 결과와 추가 검증 과제

| 주제 | 남아 있는 검증 |
| --- | --- |
| age 타입 변경 | 원인 확정과 삭제·재생성 이후 실제 short 확인 |
| Index Template | 두 인덱스의 전체 매핑·설정 응답 및 Replica 배치 |
| Dynamic Template | name과 age의 실제 매핑 응답 |
| Analyzer | stop·uppercase·my_analyzer의 전체 토큰 응답과 한글 분석 결과 |
| Query / Filter | 샘플 데이터 실제 결과 수·score·캐시·실행 시간 |
| 집계 및 시각화 | term 추가 검색, terms 집계 및 Dashboard 구성 |
| 모니터링·프로젝트 | 실제 로그·메트릭 수집, 알림, 보안, 장애 대응 검증 |

미확인 사항을 실패로 간주할 필요는 없지만, 성공했다고 단정할 수도 없다. 당시 7.10.1 환경의 학습 결과와 현재 공식 문서에 따른 보충 설명은 구분해서 기록했다.

### 이번 학습에서 정리한 운영 원칙

- 데이터를 수집하기 전에 어떤 질문에 답할 것인지 정의한다.
- 중요한 필드의 타입과 시간 기준을 미리 정하고 실제 매핑을 확인한다.
- 전문 검색과 정확 비교·집계의 요구사항을 구분하여 필드를 선택한다.
- 반복되는 인덱스에는 공통 템플릿을 사용하되 기존 데이터에 소급 적용된다고 가정하지 않는다.
- 검색 결과가 예상과 다르면 문서·매핑·분석기·질의·Refresh 상태를 확인한다.

### 6월 26일 학습으로 연결

당일 복습에서는 다음에 Query DSL, 집계, 로그 수집 파이프라인 등을 더 공부할 것으로 예상했다. 이후 주간 복습 기록에서 실제 6월 26일의 학습 주제는 다음과 같이 정리된다.

| 후속 주제 | 이번 학습과의 연결 |
| --- | --- |
| Nori 한글 분석 | 기본 분석기의 한계와 형태소 분석 |
| Custom Analyzer와 필드 매핑 | 분석기 정의부터 실제 검색 필드에 적용 |
| Query DSL 심화 | match·term·range·bool 등의 조건 선택 |
| 검색 퀴즈 | 전자상거래 샘플 데이터로 검색 조건 구성 |

집계 심화는 주간 복습에서 그 이후의 학습 주제로 예고되었다. Nori 설치와 실제 한국어 검색 결과, Query DSL 퀴즈 풀이를 6월 25일의 실습 성과로 포함하지 않는다.

Elasticsearch는 JSON 문서를 보관하는 데서 끝나지 않는다. 저장할 데이터의 구조와 검색 방식, 집계 목적을 함께 설계해야 운영 중 필요한 정보를 찾을 수 있다는 점을 이해한 수업이었다.

[7주차 학습기록](../kt-cloud-bootcamp-week-07/) · [전체 학습기록](../kt-cloud-bootcamp/)

## 참고자료

당시 학습 환경은 Elasticsearch 및 Kibana 7.10.1이다. 아래는 해당 버전의 동작을 확인하기 위한 7.10 보관 문서와 현재 권장 방식·제약을 비교한 현행 공식 문서다. 2026년 12월 7일 조회 기준이며, 7.10 문서는 더 이상 갱신되지 않으므로 신규 운영 환경의 설치 기준으로 사용하지 않는다.

### 모니터링·수집 도구 (§1~5, §25)

- [Elastic Stack](https://www.elastic.co/docs/get-started/the-stack)
- [Elastic Observability](https://www.elastic.co/docs/solutions/observability)
- [OpenTelemetry Signals](https://opentelemetry.io/docs/concepts/signals/)
- [Prometheus Overview](https://prometheus.io/docs/introduction/overview/)
- [Jobs and instances](https://prometheus.io/docs/concepts/jobs_instances/)
- [Pushgateway 사용 조건](https://prometheus.io/docs/practices/pushing/)
- [InfluxDB 1 InfluxQL](https://docs.influxdata.com/influxdb/v1/query_language/)
- [InfluxDB 2 질의](https://docs.influxdata.com/influxdb/v2/get-started/query/)
- [InfluxDB 3 Core 질의](https://docs.influxdata.com/influxdb3/core/get-started/query/)
- [InfluxDB 3 Core 쓰기](https://docs.influxdata.com/influxdb3/core/write-data/)
- [Telegraf](https://docs.influxdata.com/telegraf/v1/)
- [Grafana 데이터 소스](https://grafana.com/docs/grafana/latest/datasources/)
- [Promtail 지원 종료](https://grafana.com/docs/loki/latest/send-data/promtail/)

### 문서 API·매핑 (§6~12, §25) — Elasticsearch 7.10

- [Index API](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/docs-index_.html)
- [Get API](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/docs-get.html)
- [숫자 타입](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/number.html)
- [Put mapping](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/indices-put-mapping.html)
- [Dynamic Mapping](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/dynamic-mapping.html)
- [Dynamic field mapping](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/dynamic-field-mapping.html)
- [Mapping Type 제거](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/removal-of-types.html)
- [Reindex](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/docs-reindex.html)

### 문서 API·매핑 — 현행

- [숫자 타입](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/number)
- [동적 필드 매핑](https://www.elastic.co/docs/manage-data/data-store/mapping/dynamic-field-mapping)
- [명시적 매핑](https://www.elastic.co/docs/manage-data/data-store/mapping/explicit-mapping)
- [Update mapping](https://www.elastic.co/docs/api/elasticsearch/operation/operation-indices-put-mapping)
- [Reindex](https://www.elastic.co/docs/api/elasticsearch/operation/operation-reindex)
- [Create index](https://www.elastic.co/docs/api/elasticsearch/operation/operation-indices-create)
- [Delete index](https://www.elastic.co/docs/api/elasticsearch/operation/operation-indices-delete)
- [Get index](https://www.elastic.co/docs/api/elasticsearch/operation/operation-indices-get)
- [Index document](https://www.elastic.co/docs/api/elasticsearch/operation/operation-index)
- [Get document](https://www.elastic.co/docs/api/elasticsearch/operation/operation-get)
- [Date 타입](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/date)

### 문자열 매핑·검색 (§13~17) — Elasticsearch 7.10

- [Text](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/text.html)
- [Keyword](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/keyword.html)
- [Multi Field](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/multi-fields.html)
- [Match](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/query-dsl-match-query.html)
- [Term](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/query-dsl-term-query.html)
- [Normalizer](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/normalizer.html)

### 문자열 매핑·검색 — 현행

- [Text](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/text)
- [Keyword](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/keyword)
- [Multi Field](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/multi-fields)
- [Match](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-match-query)
- [Term](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-term-query)
- [Normalizer](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/normalizer)
- [ignore_above](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/ignore-above)
- [Terms 집계](https://www.elastic.co/docs/reference/aggregations/search-aggregations-bucket-terms-aggregation)

### 템플릿 (§18~20) — 버전별 문서

- [7.10 Index Template](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/index-templates.html)
- [7.10 Dynamic Template](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/dynamic-templates.html)
- [7.10 템플릿 시뮬레이션](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/simulate-multi-component-templates.html)
- [현행 Index Template](https://www.elastic.co/docs/manage-data/data-store/templates)
- [현행 Dynamic Template](https://www.elastic.co/docs/manage-data/data-store/mapping/dynamic-templates)
- [현행 Simulate index API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-indices-simulate-index-template)

### 분석기와 한글 검색 (§13, §21~23) — Elasticsearch 7.10

- [Text analysis](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/analysis.html)
- [분석 설정](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/configure-text-analysis.html)
- [Standard Analyzer](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/analysis-standard-analyzer.html)
- [Simple Analyzer](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/analysis-simple-analyzer.html)
- [Stop Analyzer](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/analysis-stop-analyzer.html)

### 분석기와 한글 검색 — 현행

- [Text analysis](https://www.elastic.co/docs/manage-data/data-store/text-analysis)
- [Custom Analyzer](https://www.elastic.co/docs/manage-data/data-store/text-analysis/create-custom-analyzer)
- [분석기 지정](https://www.elastic.co/docs/manage-data/data-store/text-analysis/specify-an-analyzer)
- [analyzer 매핑](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/analyzer)
- [Analyze API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-indices-analyze)
- [Stop Analyzer](https://www.elastic.co/docs/reference/text-analysis/analysis-stop-analyzer)
- [Stemmer](https://www.elastic.co/docs/reference/text-analysis/analysis-stemmer-tokenfilter)
- [Standard Tokenizer](https://www.elastic.co/docs/reference/text-analysis/analysis-standard-tokenizer)
- [Whitespace Tokenizer](https://www.elastic.co/docs/reference/text-analysis/analysis-whitespace-tokenizer)
- [N-gram Tokenizer](https://www.elastic.co/docs/reference/text-analysis/analysis-ngram-tokenizer)
- [UAX URL Email Tokenizer](https://www.elastic.co/docs/reference/text-analysis/analysis-uaxurlemail-tokenizer)
- [Nori 플러그인](https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-nori)

### 검색 문맥 (§24~25) — 버전별 문서

- [7.10 Query and filter context](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/query-filter-context.html)
- [현행 Query and filter context](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-filter-context)
- [현행 Node query cache](https://www.elastic.co/docs/reference/elasticsearch/configuration-reference/node-query-cache-settings)
- [현행 Boolean query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-bool-query)
