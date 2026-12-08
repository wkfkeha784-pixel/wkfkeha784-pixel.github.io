---
title: "06.26 - Elasticsearch Nori 한글 분석과 Query DSL"
date: 2026-12-08
draft: false
record_period: "학습일 2026.06.26"
description: "문자열 검색과 검색 점수를 복습하고 Nori 한글 분석, Custom Analyzer, Query DSL을 학습한 기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 7주차"]
record_type: "daily"
study_date: "2026-06-26"
slug: "kt-cloud-bootcamp-20260626"
tags: ["KT Cloud Bootcamp", "Elastic Stack", "Elasticsearch", "Kibana", "Nori", "Query DSL"]
---

전날에는 Elasticsearch의 Mapping과 문자열 필드, Template, Analyzer를 공부했다. 26일 수업은 이전 실습에서 생성한 인덱스를 정리하는 것으로 시작했다. 같은 문자열을 서로 다른 방식으로 색인해 검색 결과를 비교하고, 검색 점수가 필요한 조건과 단순히 일치 여부만 확인하면 되는 조건을 구분했다. 이후 한국어 분석과 Query DSL(Query Domain Specific Language, 쿼리 전용 언어)로 학습을 이어갔다.

[7주차 학습기록](../kt-cloud-bootcamp-week-07/) · [전체 학습기록](../kt-cloud-bootcamp/) · [6월 25일 Mapping과 문자열 검색](../kt-cloud-bootcamp-20260625/)

당시 메인 노트와 일일·주간 복습에 근거한 기록이다. 실습 명령과 노트에 남은 결과, 원리 설명을 위한 예시 및 현재 운영 기준을 구분한다. 용어의 한글 발음은 근사 표기다.

## 1. 전날 실습용 인덱스 정리

### 수업 시작 전 환경 확인

6월 24일에 설치한 Ubuntu VM(Virtual Machine, 가상 머신)의 Elasticsearch·Kibana 7.10.1 환경을 바탕으로 수업을 이어갔다. 이날 초반 노트에는 전날 생성한 실습용 Index(인덱스, 문서를 검색할 수 있도록 관리하는 논리적 단위)를 삭제하고 목록을 다시 확인한 과정이 남아 있다. 당일 별도의 버전 조회 응답은 보존되어 있지 않다.

실습 명령의 실행 위치는 Kibana Dev Tools Console이다. 이 화면에서 Elasticsearch REST API(Representational State Transfer Application Programming Interface, HTTP 기반 자원 조회·변경 인터페이스)를 호출한다. 먼저 현재 인덱스 목록을 조회했다.

~~~http
GET _cat/indices
~~~

### 당시 삭제 대상

메인 노트에 남은 삭제 명령 예시는 다음과 같다.

> [!WARNING]
> 아래 명령은 당시 폐기 가능한 수업용 인덱스를 대상으로 한 기록이다. 운영 환경에서 그대로 실행하면 문서와 샤드, 매핑, 설정을 잃을 수 있다. 정확한 클러스터와 인덱스 이름, 데이터 보존 필요성, 복구 가능한 백업 및 변경 승인을 먼저 확인해야 한다.

~~~http
DELETE multi_index
DELETE index1
DELETE ec2_index_2026_1
DELETE ec2_index_2026_2
DELETE keyword_index
DELETE customer_analyzer
~~~

삭제 후 같은 조회 명령으로 목록을 확인했다.

~~~http
GET _cat/indices
~~~

| 남은 인덱스 | 용도 |
| --- | --- |
| `.kibana_1`, `.kibana_task_manager_1` | Kibana 저장 객체 및 내부 작업 관리 |
| `.kibana-event-log-7.10.1-000001` | Kibana 내부 이벤트 기록 |
| `.apm-agent-configuration`, `.apm-custom-link`, `.async-search` | Elastic Stack 내부 기능 관련 데이터 |
| `kibana_sample_data_ecommerce` | 전자상거래 샘플 |
| `kibana_sample_data_flights` | 항공편 샘플 |
| `kibana_sample_data_logs` | 로그 샘플 |
| `index2`, `index3` | 전날 실습에서 만든 인덱스 |

**기록된 결과:** 실습용 인덱스 정리 후 위 인덱스들이 남아 있었다. 개별 삭제 요청의 원시 응답과 전체 CAT(Cat API, 사람이 읽기 좋은 표 형식의 관리 조회 API) 출력은 남아 있지 않아 요청별 성공 응답이나 정확한 클러스터 상태까지 확인할 수는 없다.

### 운영 환경에서 삭제할 때의 기준

인덱스를 삭제해도 관련 Kibana Data View나 Dashboard가 함께 정리되는 것은 아니다. 삭제 전에 참조하는 시각화와 수집 파이프라인도 확인해야 한다.

| 구분 | 당시 7.10.1 문서 | 현재 공식 문서 기준 |
| --- | --- | --- |
| 삭제 범위 | 명시한 인덱스, 와일드카드 표현식 지원 | 기본적으로 와일드카드와 `_all` 삭제 제한 |
| 보호 설정 | `action.destructive_requires_name: true`로 광범위한 삭제 제한 | 보호 설정을 유지하고 정확한 이름으로 삭제 |
| 삭제 권한 | 실습 계정의 실제 권한은 미확인 | 삭제 권한을 가진 승인된 계정만 사용 |

당시 설정값 자체는 확인하지 않았다. 운영에서는 위 보호 설정을 해제해 편리하게 삭제하기보다 정확한 이름을 지정하는 편이 안전하다. 신규 환경에는 지원이 종료된 7.10.1 대신 지원 중인 버전과 해당 버전의 보안·인증 설정을 적용한다.

## 2. Elastic Stack과 샤드, 시간 기준 조회

### 구성요소 복습

| 구성요소 | 역할 | 실습과의 관계 |
| --- | --- | --- |
| Elasticsearch(엘라스틱서치) | 문서 색인, 검색, 집계 | 인덱스 생성 및 쿼리 실행 대상 |
| Kibana(키바나) | 데이터 탐색·시각화, Dev Tools | API 요청과 응답을 확인하는 화면 |
| Logstash(로그스태시) | 데이터 입력, 가공, 전달 | 수집 데이터의 필드 구조를 만드는 파이프라인 |

Logstash에서는 입력(input)으로 이벤트를 받아 필터(filter)에서 파싱하거나 필드를 변환하고 출력(output)으로 전달한다. 출력은 설정한 플러그인에 따라 Elasticsearch 외에도 다른 저장소나 메시징 시스템이 될 수 있다. 여기서 Logstash의 filter는 검색 결과를 거르는 Elasticsearch의 Filter Context와 다른 단계의 기능이다.

이날 초반에는 세 구성요소의 역할을 복습했다. 새로운 Logstash 파이프라인 구축이나 데이터 수집을 수행한 결과는 아니다. 설치와 샘플 데이터의 세부 흐름은 [6월 24일 학습기록](../kt-cloud-bootcamp-20260624/)에 정리했다.

### Index와 Shard

Shard(샤드)는 인덱스를 분할해 관리하는 단위다. 각 샤드는 독립된 Lucene(루씬, 검색 엔진 라이브러리) 인덱스로 동작하며 전체 문서 중 일부를 담당한다. 여러 노드에 샤드를 분산하면 저장 공간과 검색 부하를 분담할 수 있다.

| 구분 | 역할 |
| --- | --- |
| Primary Shard(프라이머리 샤드) | 해당 문서의 기본 저장·색인 단위 |
| Replica Shard(레플리카 샤드) | Primary의 복제본, 장애 대응과 읽기 부하 분산 |
| Node(노드) | 클러스터에 참여하는 Elasticsearch 실행 인스턴스 |

RDBMS(Relational Database Management System, 관계형 데이터베이스 관리 시스템)와 비교하면 Index는 테이블, Document는 행, Field는 열, Mapping은 스키마에 비유할 수 있다. 다만 Elasticsearch는 검색을 위한 색인과 분산 처리 구조를 가지므로 관계형 테이블과 동일한 저장 모델은 아니다.

| 상태 | 의미 |
| --- | --- |
| green | Primary와 Replica가 모두 배치됨 |
| yellow | Primary는 배치됐으나 일부 Replica가 미배치됨 |
| red | 일부 Primary가 미배치됨 |

단일 노드에서 복제본 수가 1 이상이면 동일 샤드의 Primary와 Replica를 같은 노드에 둘 수 없어 yellow가 나타날 수 있다. 검색이 가능하더라도 복제에 의한 장애 대비가 부족한 상태다. 당일 실제 상태를 측정한 결과가 아니라 수업에서 다룬 상태 해석이다.

운영에서는 yellow를 무조건 정상으로 간주하거나 색상만 바꾸기 위해 복제본을 제거하지 않는다. 노드 수, 할당 조건, 디스크 공간 및 가용성 요구사항을 확인하고 원인에 맞게 대응한다.

### Index Pattern과 Timestamp

Index Pattern(인덱스 패턴)은 여러 인덱스를 이름 규칙으로 묶어 Kibana에서 조회할 때 사용하는 설정이다. 현재 Kibana 문서에서는 Data View(데이터 뷰)라고 부르며 인덱스 외에도 데이터 스트림이나 인덱스 별칭을 대상으로 할 수 있다.

원본 노트의 날짜별 Nginx 로그 인덱스 예시는 다음과 같다.

~~~text
nginx-2026-01-01
nginx-2026-01-02
nginx-2026-01-03
~~~

`nginx-2026-*` 패턴으로 묶어 조회하면 매번 개별 이름을 선택할 필요가 없다. 이는 설명을 위한 예시이며 실제 인덱스 생성 기록은 아니다. 현재 로그 저장 구조에서는 날짜별 인덱스를 직접 만드는 방식만 고집하지 않고 데이터의 수명주기와 수집 형태에 맞춰 데이터 스트림, 롤오버 등도 검토한다.

Timestamp(타임스탬프)는 사건이 발생한 시점을 나타내는 시간 값이다. 로그에서 흔히 쓰는 필드 이름은 `@timestamp`이며, Kibana에서 시간 범위로 데이터를 조회하려면 적절한 날짜 타입의 시간 필드를 선택해야 한다.

- 최근 15분의 오류 로그를 찾는다.
- 장애 발생 전후의 WAS(Web Application Server, 웹 애플리케이션 서버) 로그를 비교한다.
- 주문 데이터의 기간별 변화량을 조회한다.

시간 필드 이름만 맞춘다고 정확한 시간 분석이 보장되지는 않는다. 실제 매핑 타입과 수집 시각·발생 시각의 의미, 시간대도 확인해야 한다.

## 3. text와 keyword: wonderful은 찾고 wonder는 못 찾는 이유

### 문자열이 검색되는 방식

Document(도큐먼트)는 JSON(JavaScript Object Notation, 구조화된 데이터 표현 형식)으로 표현하는 데이터 한 건이다. 이번 예제의 필드 이름은 `content`, 값은 `My wonderful days`다.

Analyzer(애널라이저)는 문자열을 검색할 수 있는 단위로 분석한다. Token(토큰)은 분석 과정에서 생성되는 단위이며 Term(텀)은 색인에서 검색 대상으로 사용되는 용어다.

| 필드 타입 | 기본 분석 방식 | 주요 목적 |
| --- | --- | --- |
| `text` | 분석기를 거쳐 여러 검색 용어 생성 | 본문, 상품 설명, 로그 메시지의 전문 검색 |
| `keyword` | 전체 값을 하나의 검색 단위로 색인 | 상태값, 브랜드, 호스트명, 정확 비교·정렬·집계 |

`keyword`가 항상 원본과 완전히 동일한 값을 색인한다는 뜻은 아니다. Normalizer(노멀라이저)를 지정하면 단일 검색 단위를 유지하면서 소문자화 등의 정규화를 적용할 수 있다. 이번 실습에는 별도의 정규화 설정이 없다.

### text_index 생성 및 검색

같은 문자열을 두 타입에 넣어 차이를 비교했다. 다음은 당시 노트의 설정과 문서 입력 명령이다. 실행 위치는 Kibana Dev Tools이며 인덱스 생성·문서 쓰기·검색 권한이 필요하다. 동일 이름이 이미 존재하는 환경에서는 먼저 대상과 기존 데이터를 확인해야 한다.

~~~http
PUT text_index
{
  "mappings": {
    "properties": {
      "content": { "type": "text" }
    }
  }
}
~~~

~~~http
PUT text_index/_doc/1
{
  "content": "My wonderful days"
}
~~~

별도 분석기가 지정되지 않은 경우 기본 `standard` 분석기는 단어 경계에 따라 토큰화하고 소문자화한다. 위 문자열의 분석 예시는 다음과 같다.

~~~text
my
wonderful
days
~~~

~~~http
GET text_index/_search
{
  "query": {
    "match": {
      "content": "wonderful"
    }
  }
}
~~~

**노트에 기록된 결과:** `wonderful` 검색으로 결과가 나왔다. 정확한 hits 응답은 남아 있지 않다.

반면 `wonder`로 검색하면 `wonderful`과 같은 문자열 조각이 포함되어 있다는 이유만으로 결과가 나오지는 않는다. 기본 분석기가 `wonder`라는 용어를 생성하지 않기 때문이다. 원본 노트는 이 불일치의 이유를 설명하며, 별도의 원시 검색 결과나 분석 API 응답을 보존하지는 않았다.

### keyword_index 생성 및 검색

~~~http
PUT keyword_index
{
  "mappings": {
    "properties": {
      "content": { "type": "keyword" }
    }
  }
}
~~~

~~~http
PUT keyword_index/_doc/1
{
  "content": "My wonderful days"
}
~~~

~~~http
GET keyword_index/_search
{
  "query": {
    "match": {
      "content": "wonderful"
    }
  }
}
~~~

| 검색 조건 | 노트의 결과·해석 |
| --- | --- |
| text에서 `wonderful` | 검색 결과 있음 |
| text에서 `wonder` | 기본 분석에서는 불일치하는 이유를 설명 |
| keyword에서 `wonderful` | 전체 값과 달라 검색되지 않음 |
| keyword에서 `My wonderful days` | 정확 비교에 맞는 값, 별도 실행 응답 미확인 |

`match`는 검색어를 필드의 분석 방식에 맞춰 처리하는 검색 쿼리다. `keyword` 필드에서도 사용할 수 있지만 필드에 색인된 전체 값이 `wonderful`과 다르므로 이 예제에서는 일치하지 않는다.

현재 운영에서 정확한 전체 값을 찾는 목적이라면 다음과 같이 `term`을 사용하는 편이 의도가 명확하다. 아래는 복습용 대안으로 당일 실행 결과는 확인되지 않았다.

~~~http
GET keyword_index/_search
{
  "query": {
    "term": {
      "content": "My wonderful days"
    }
  }
}
~~~

> [!NOTE]
> `match`는 SQL의 부분 문자열 검색과 같은 방식이 아니다. 접두사·오타 허용·부분 문자열 검색이 필요한 경우 요구사항에 맞는 분석기와 검색 쿼리를 설계해야 한다. 또한 `text` 필드에 `term`을 쓰는 경우 원문 전체가 아닌 색인된 용어와 비교될 수 있어 일반적인 전문 검색에는 `match`가 적합하다.

## 4. Multi Field 실습: 같은 값으로 두 가지 검색

전날에는 상품명을 사용해 Multi Field를 비교했다. 이날은 `multi_index`를 다시 만들고 새로운 영문 예제 문서 세 개를 입력했다.

Multi Field(멀티 필드)는 원본 필드 하나를 여러 색인 방식으로 표현하는 매핑 구조다. 전문 검색과 정확 비교가 모두 필요한 경우에 사용할 수 있다.

### 인덱스 매핑

~~~http
PUT multi_index
{
  "mappings": {
    "properties": {
      "message": { "type": "text" },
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

| 필드 | 타입 | 사용 목적 |
| --- | --- | --- |
| `message` | text | 문서 설명 검색 |
| `content` | text | 단어 단위 전문 검색 |
| `content.keyword` | keyword | 정확 비교, 정렬, 집계 |

`fields.keyword`는 같은 원본 값을 별도 방식으로 색인하기 위한 설정이다. 문서를 입력할 때 `content.keyword`라는 별도 속성을 작성하지 않는다. 원본 `_source`는 그대로 유지된다.

### 실습 문서 세 개 입력

~~~http
PUT multi_index/_doc/1
{
  "message": "1 doc",
  "content": "beautiful days"
}
~~~

~~~http
PUT multi_index/_doc/2
{
  "message": "2 doc",
  "content": "beautiful days"
}
~~~

~~~http
PUT multi_index/_doc/3
{
  "message": "3 doc",
  "content": "wonderful days"
}
~~~

| ID | message | content |
| --- | --- | --- |
| 1 | 1 doc | beautiful days |
| 2 | 2 doc | beautiful days |
| 3 | 3 doc | wonderful days |

### text 필드의 단어 검색

~~~http
GET multi_index/_search
{
  "query": {
    "match": {
      "content": "beautiful"
    }
  }
}
~~~

### keyword 필드의 부분값 검색

~~~http
GET multi_index/_search
{
  "query": {
    "term": {
      "content.keyword": "beautiful"
    }
  }
}
~~~

### keyword 필드의 전체값 검색

~~~http
GET multi_index/_search
{
  "query": {
    "term": {
      "content.keyword": "beautiful days"
    }
  }
}
~~~

### 기록된 검색 결과 비교

| 필드·쿼리 | 검색값 | 결과 건수 | 문서 ID |
| --- | --- | ---: | --- |
| content / match | beautiful | 2 | 1, 2 |
| content.keyword / term | beautiful | 0 | 없음 |
| content.keyword / term | beautiful days | 2 | 1, 2 |

당일 메인 노트에 남은 문서 ID 목록으로 건수를 정리했다. 전체 원시 응답, 실행 시간 및 개별 점수는 확인할 수 없다. 첫 번째와 두 번째 검색은 필드뿐 아니라 쿼리 종류도 다르므로 하나의 변수만 바꾼 통제 실험으로 해석하지 않는다. 두 번째와 세 번째 검색은 같은 필드·쿼리에서 검색값을 변경한 비교다.

`content`에는 `beautiful`과 `days`가 분석된 용어로 존재하지만, `content.keyword`에서는 `beautiful days`가 하나의 값이다. 따라서 부분값으로 정확 비교하면 결과가 없고 전체 값으로 검색하면 두 문서가 일치한다. 0건은 서비스 장애가 아니라 이 조건에서 기대할 수 있는 결과다.

### 운영에서 Multi Field를 추가할 때

기존 필드에 하위 필드를 추가할 수 있다고 해서 이미 색인된 문서에도 자동으로 새 하위 필드 값이 생기는 것은 아니다. 현재 공식 문서는 기존 문서에 새 Multi Field를 채우려면 Update by Query(조건에 맞는 문서 갱신) 등의 작업이 필요하다고 설명한다.

새로운 색인 표현은 저장 공간과 색인 비용을 추가할 수 있다. 검색·정렬·집계 요구가 있는 필드에만 목적에 맞게 적용하고, 기존 데이터는 재처리 범위와 비용을 확인한 뒤 검증한다.

## 5. Query Context와 Filter Context, 검색 점수

### 필드 타입과 점수 계산은 별개다

Query Context(쿼리 콘텍스트)는 문서가 검색 조건에 일치하는지와 관련도 점수에 미치는 영향을 다룬다. Filter Context(필터 콘텍스트)는 조건을 만족하는지를 판단하되 해당 조건의 점수를 결과에 더하지 않는다.

| 구분 | 판단 기준 | 점수 기여 | 적합한 조건 |
| --- | --- | --- | --- |
| Query Context | 검색 조건과 얼마나 관련 있는가 | 쿼리 종류에 따라 점수 기여 | 메시지·상품명 전문 검색 |
| Filter Context | 조건에 맞는가 | 없음 | 상태, 브랜드, 시간 범위 |

앞 절의 `match content: beautiful` 검색은 Query Context에서 실행했다. 수업 노트에는 관련도 점수를 설명하기 위한 아래 값이 예시로 남아 있다.

~~~json
{
  "_score": 0.4700036
}
~~~

`_score`는 검색 결과의 관련도를 나타내는 수치다. 위 값은 원본 노트의 예시이지 실제 특정 문서에서 확인한 확정 측정값이나 고정 상수가 아니다.

대표적인 관련도 모델인 BM25(Best Matching 25, 비엠이십오)는 검색 용어의 빈도, 희소성, 문서 길이 등으로 점수를 계산한다. 쿼리 유형과 매핑, 데이터 분포 및 샤드 통계에 따라 결과는 달라질 수 있다. 점수를 확률이나 일치율로 해석하지 않는다.

### keyword 검색에서도 점수가 나오는 이유

앞 절의 정확값 검색도 최상위 `query` 아래에 `term`을 작성했다. `keyword` 필드라는 이유만으로 점수가 사라지지는 않는다. `term` 역시 Query Context에서 실행되면 쿼리의 방식에 따라 점수를 만들 수 있다.

관련도 순위가 필요 없는 정확 조건은 `bool.filter`로 표현할 수 있다.

~~~http
GET multi_index/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "content.keyword": "beautiful days"
          }
        }
      ]
    }
  }
}
~~~

이 요청은 정확히 `beautiful days`인 문서를 선택하되 필터 조건 자체의 점수를 계산하지 않는 예시다. 동일한 데이터·매핑이라면 문서 1과 2가 대상이지만, 당시 필터 요청의 원시 응답과 성능 비교는 보존되어 있지 않다.

> [!IMPORTANT]
> Filter Context는 응답에 `_score` 필드가 반드시 없어지는 기능이 아니다. 다른 점수 기여 절이 없는 filter-only bool 쿼리는 보통 점수 0으로 반환되며, 별도 전문 검색 조건을 함께 사용하면 그 조건의 점수는 남을 수 있다. 핵심은 필터 절이 관련도 계산에 기여하지 않는다는 것이다.

### 조건에 맞는 선택

| 목적 | 예시 필드·값 | 권장 방향 |
| --- | --- | --- |
| 문장·단어 관련도 검색 | message, comment, product_name | text + match |
| 정확한 상태·분류 | status=active, level=ERROR, brand=Nike | keyword + term/filter |
| 서버 이름 비교 | server=was-01 | keyword + term/filter |
| 수치 범위 | status_code 500 이상, 가격 30 이상 50 미만 | 숫자 타입 + range/filter |
| 시간 범위 | 최근 1시간 | date + range/filter |

이 표는 수업 개념을 운영 검색 조건에 연결한 예시이며 실제 해당 로그나 상품 인덱스를 구축했다는 의미는 아니다.

Filter Context는 불필요한 점수 계산을 피할 수 있어 정확 조건 검색에 유리하다. 다만 캐시 적격 여부와 실행 비용은 쿼리와 데이터에 따라 다르다. 현행 공식 Node Query Cache 문서에서는 term 쿼리 자체는 해당 캐시의 적격 대상이 아니라고 명시한다. 모든 필터가 캐시되거나 반드시 더 빠르다고 단정하지 않으며, 실제 성능 차이는 측정해야 한다.

### 검색 결과가 0건일 때 확인할 것

문자열 검색이 실패하면 먼저 쿼리 오류와 정상적인 조건 불일치를 구분한다. 이번 실습에서는 `content.keyword`에 `beautiful`만 넣어 검색한 것이 후자의 예다.

다음 명령은 원인 범위를 좁히기 위한 추가 점검 예시이며 당시 실행 증거가 아니다. Kibana Dev Tools에서 대상 인덱스의 조회 및 필요한 권한을 확인한 뒤 실행한다.

~~~http
GET multi_index/_mapping
~~~

~~~http
GET multi_index/_doc/1
~~~

~~~http
POST multi_index/_analyze
{
  "field": "content",
  "text": "beautiful days"
}
~~~

| 점검 순서 | 확인 사항 |
| --- | --- |
| 1. 대상과 데이터 | 인덱스 이름, 문서 ID, 실제 원본 값이 맞는가 |
| 2. 매핑 | text·keyword 타입 및 하위 필드가 존재하는가 |
| 3. 분석 결과 | 검색 대상 필드의 분석기가 예상 용어를 생성하는가 |
| 4. 검색 방식 | match·term의 의미, 대소문자·공백·정규화 차이를 고려했는가 |
| 5. 검색 가시성 | 방금 입력한 문서라면 refresh가 이루어졌는가 |

Refresh(리프레시)는 최근 색인 변경을 검색에서 볼 수 있도록 반영하는 과정이다. 문서 ID 조회가 되더라도 검색 결과에는 아직 나타나지 않을 수 있다. 필요할 때 가시성 요구사항에 맞는 refresh 방식을 선택하되 운영에서 매번 강제로 실행하지 않는다.

이날 초반 실습에서 확인한 중요한 판단 기준은 검색 쿼리 하나만 바꾸는 것이 아니라, **필드의 매핑과 분석 결과, 검색 조건 및 점수 필요 여부를 함께 확인하는 것**이었다.

## 6. Analyzer의 구성과 색인·검색 시점

앞선 문자열 검색 실습에서는 같은 문자열이라도 필드 타입과 분석 방식에 따라 결과가 달라졌다. 이번에는 `text` 필드가 검색 가능한 용어를 만드는 과정을 살펴봤다.

### 분석기의 세 구성요소

| 구성요소 | 역할 | 구성 개수 |
| --- | --- | --- |
| Character Filter(캐릭터 필터) | 토큰화 전 문자 제거·치환 | 0개 이상 |
| Tokenizer(토크나이저) | 문자열을 토큰으로 분리하고 위치·오프셋 기록 | 정확히 1개 |
| Token Filter(토큰 필터) | 토큰 추가·제거·변환 | 0개 이상 |

문자 필터는 문자열 전체를 입력으로 받고, 토큰 필터는 이미 나뉜 토큰을 대상으로 동작한다. 두 필터는 처리 대상과 적용 시점이 다르다.

원본 노트의 예시는 각각의 역할을 설명한다.

- Character Filter: HTML 태그가 붙은 `<b>Hello</b> world`에서 태그를 제거하는 경우.
- Tokenizer: `My wonderful days`를 `My`, `wonderful`, `days`로 분리하는 경우.
- Token Filter: 소문자 변환, 불용어(Stop Word, 검색에서 제외하기로 정한 단어) 제거, Stemming(스테밍, 어간 추출), 동의어 처리, 품사 필터링 등.

모든 분석기가 HTML을 제거하거나 어간 추출을 하는 것은 아니다. 실제 처리 내용은 선택한 구성요소에 따라 달라진다.

### 하나의 분석 흐름으로 이해하기

영문 문장에 공백 기준 토크나이저와 소문자 변환 필터를 조합한다면 다음과 같은 순서가 된다.

~~~text
My wonderful days
        ↓ tokenizer
My / wonderful / days
        ↓ lowercase
my / wonderful / days
~~~

문서의 원본 문자열이 위 값으로 덮어써지는 것은 아니다. 원본 데이터와 검색을 위한 색인 표현은 구분된다.

Token은 분석 과정에서 위치와 원문 범위 등의 정보를 가진 단위이며 Term은 색인에서 검색 대상으로 사용하는 용어다. 같은 단어가 반복되면 여러 토큰이 같은 용어를 나타낼 수 있고, 구문 검색에서는 용어뿐 아니라 위치 정보도 중요하다.

### 색인 시점과 검색 시점

| 시점 | 입력 | 결과의 역할 |
| --- | --- | --- |
| Indexing(인덱싱) | 문서의 필드 값 | 검색용 색인 생성 |
| Search(서치) | 사용자가 입력한 검색어 | 검색 쿼리에 사용할 분석 결과 생성 |

문서에서 `wonderful`이라는 용어를 만들었는데 검색어 분석 결과가 `wonder`라면 일반적인 단어 일치 검색에서는 다른 용어로 취급한다. 3절의 실습에서 보았던 차이가 여기서 발생한다.

현재 공식 문서는 대부분의 전문 검색에서 필드에 적합한 분석기를 지정하고 색인과 검색에 일관되게 적용하는 방법을 기본으로 제시한다. 별도 `search_analyzer` 또는 쿼리 분석기가 필요한 경우에는 두 시점의 분석 결과가 실제로 호환되는지 검증해야 한다. 모든 쿼리가 검색어를 분석하는 것은 아니므로 `term`과 같은 용어 수준 검색은 별도로 구분한다.

## 7. standard·simple·whitespace·stop 분석기 비교

### 수업에서 비교한 기본 분석기

원본 노트에는 다음 문장을 네 가지 기본 분석기로 처리하는 예시가 있다.

~~~text
The 10 most loving dog breeds.
~~~

| 분석기 | 분리 기준·후처리 | 주의할 점 |
| --- | --- | --- |
| standard | 유니코드 단어 경계, 소문자화 | 기본 불용어 제거 없음 |
| simple | 문자가 아닌 위치에서 분리, 소문자화 | 숫자도 제거 |
| whitespace | 공백 기준 분리 | 대소문자·문장부호 보존 |
| stop | simple 방식에 불용어 제거 추가 | 기본 영어 불용어 적용 |

`standard`는 여러 언어의 일반적인 단어 경계에 대응하지만 한국어의 조사나 어미를 전문적으로 분석하는 도구와는 다르다.

### 분석 결과 확인 방법

Kibana Dev Tools에서 `_analyze` API를 호출하면 입력 문자열에 대해 만들어진 토큰을 확인할 수 있다. 문서를 저장하는 명령이 아니며, 필요한 호출 권한을 확인하고 짧은 문자열로 시험한다.

다음은 수업의 비교 문장을 동일하게 사용한 복습용 요청이다. 주간 복습에 `stop` 요청이 남아 있지만 네 요청 모두에 대한 원시 응답은 보존되어 있지 않다.

~~~http
POST _analyze
{
  "analyzer": "standard",
  "text": "The 10 most loving dog breeds."
}
~~~

~~~http
POST _analyze
{
  "analyzer": "simple",
  "text": "The 10 most loving dog breeds."
}
~~~

~~~http
POST _analyze
{
  "analyzer": "whitespace",
  "text": "The 10 most loving dog breeds."
}
~~~

~~~http
POST _analyze
{
  "analyzer": "stop",
  "text": "The 10 most loving dog breeds."
}
~~~

| 분석기 | 원본 노트의 토큰 예시 |
| --- | --- |
| standard | the, 10, most, loving, dog, breeds |
| simple | the, most, loving, dog, breeds |
| whitespace | The, 10, most, loving, dog, breeds. |
| stop | most, loving, dog, breeds |

당시 노트의 예시이며 이번에 Elasticsearch에서 다시 실행한 결과는 아니다. 공식 문서의 기본 구성과 대조하면 숫자·문장부호·대소문자·불용어의 처리 차이를 설명할 수 있다. 특히 `stop`의 영어 불용어 기본값은 7.10.1 문서에서도 확인된다.

### 검색 목적에 맞게 선택하기

영문 문장과 숫자가 포함된 장비명, 제품 모델명의 검색 요구사항은 다를 수 있다. 숫자가 의미 있는 데이터에 `simple`을 적용하면 필요한 검색 단위를 잃을 수 있고, `whitespace`만 사용하면 마침표나 대문자 차이가 그대로 남을 수 있다.

불용어 제거 역시 해당 단어를 검색에 사용하지 않아도 된다는 전제에서 적용한다. 로그의 코드나 명령, 상품 모델명에서는 이 전제가 맞지 않을 수 있다. 분석기를 정할 때는 실제 데이터와 대표 검색어를 준비하고 결과를 비교해야 한다.

## 8. 한국어 검색에서 형태소 분석이 필요한 이유

### standard tokenizer 실습

수업에서는 한국어 문장을 `standard` 토크나이저로 분석했다. 앞 절처럼 `analyzer`를 지정한 것이 아니라 `tokenizer`만 지정한 요청이다.

~~~http
POST _analyze
{
  "tokenizer": "standard",
  "text": "매 통화마다 진상을 부리는 고객"
}
~~~

노트에는 대략 다음과 같이 분리되었다고 기록되어 있다.

~~~text
매
통화마다
진상을
부리는
고객
~~~

원문이 단어 경계에 따라 분리되었지만 조사와 어미가 붙어 있다. 이 상태로 색인한다면 `진상`을 검색할 때 `진상을`과 다른 용어로 처리될 수 있다. 한글 문자가 처리되지 않는 문제가 아니라, 한국어 검색에 필요한 의미 단위와 일반 단어 경계가 다를 수 있다는 점이 핵심이다.

### 조사·어미·합성어에 따른 차이

형태소는 의미나 문법적 기능을 가진 언어의 작은 단위다. 한국어에서는 명사 뒤에 조사가 붙거나 용언의 어미가 바뀌고, 여러 명사가 결합해 새로운 표현이 만들어진다.

| 원문 표현 | 검색자가 입력할 수 있는 표현 | 고려할 점 |
| --- | --- | --- |
| 진상을 | 진상 | 조사 분리 |
| 통화마다 | 통화 | 조사·결합 표현 |
| 부리는 | 부리, 부리다 | 용언의 어미와 검색어 분석 |
| 고객임 | 고객 | 명사와 서술 표현 |
| 겨울용, 한겨울에 | 겨울 | 복합어, 접사, 조사 |

위 표는 원본 노트의 검색 요구 예시다. 특정 분석기가 모든 표현을 반드시 같은 토큰으로 만드는 것을 의미하지 않는다.

쇼핑몰에서 `겨울바지`를 입력해 `겨울용 청바지`를 찾고 싶다는 예시도 같은 문제를 보여준다. 원문에 정확히 같은 문자열이 없어도 분석 결과가 적절히 일치하면 검색할 수 있다. 다만 공통 용어가 하나 있다고 모든 결과가 원하는 상품이라는 뜻은 아니다.

### 한국어 분석기의 선택

Nori(노리)는 Elasticsearch에서 Lucene의 한국어 형태소 분석 모듈을 사용할 수 있도록 제공하는 플러그인이다. 공식 문서에 따르면 `mecab-ko-dic` 사전을 사용해 한국어 문자열을 분석한다.

이날은 `standard`의 한계를 비교하기 위해 Nori를 설치했다. 상품명과 고객 코멘트처럼 전문 검색이 필요한 필드에는 한국어 분석기를 고려하되, 로그 레벨이나 브랜드 코드처럼 정확 비교가 중요한 값은 `keyword` 방식으로 유지하는 것이 적절할 수 있다.

## 9. analysis-nori 플러그인 설치

### 실행 파일 확인

당시 Ubuntu VM에서 Elasticsearch 패키지의 실행 파일 위치를 먼저 확인했다. 이 절의 셸 명령은 Kibana Console이 아니라 Elasticsearch가 설치된 Linux 서버의 터미널에서 실행한다.

~~~bash
sudo ls /usr/share/elasticsearch/bin/
~~~

원본 노트에 남은 실행 파일 목록의 예시는 다음과 같다.

~~~text
elasticsearch
elasticsearch-plugin
elasticsearch-keystore
elasticsearch-certutil
elasticsearch-users
elasticsearch-sql-cli
~~~

`elasticsearch-plugin`은 플러그인을 설치·조회·제거하는 관리 명령이다. 실제 패키지 설치 방식에 따라 실행 파일 경로는 달라질 수 있다.

### 플러그인 설치 및 목록 확인

당시 설치 명령은 다음과 같다.

~~~bash
sudo /usr/share/elasticsearch/bin/elasticsearch-plugin install analysis-nori
~~~

| 명령 요소 | 의미 |
| --- | --- |
| sudo | 관리자 권한으로 실행 |
| elasticsearch-plugin | 설치된 Elasticsearch의 플러그인 관리자 |
| install | 플러그인 설치 |
| analysis-nori | 설치 대상 공식 플러그인 식별자 |

원본 노트에는 설치 진행 상태가 다음과 같이 요약되어 있다.

~~~text
Installing analysis-nori
Downloading analysis-nori from elastic
Installed analysis-nori
~~~

이는 당시 설치 과정의 메모이며 터미널 원시 로그 전체가 아니다.

설치 확인과 관련해 메인 노트에는 다음 명령이 기록되어 있다.

~~~text
sudo /usr/share/elasticsearch/bin/elasticsearch-plugin list analysis-nori
~~~

주간 복습에는 플러그인 이름 인자 없이 `list`를 실행하는 형태로 정리되어 있다. 현행 공식 명령어 문서도 인자 없는 `list`를 목록 조회 방식으로 안내한다. 7.10.1의 공식 ListPluginsCommand 구현 역시 플러그인 디렉터리의 전체 목록을 출력하는 방식이다.

따라서 복습과 운영 점검에서는 다음 명령을 사용한다.

~~~bash
sudo /usr/share/elasticsearch/bin/elasticsearch-plugin list
~~~

**당시 기록:** 목록에 `analysis-nori`가 나타났다. 다만 메인 노트의 이름 인자를 붙인 명령이 그대로 실행되었는지까지 확인할 수 있는 원시 응답은 없다.

### 당시 설치와 현재 운영의 차이

7.10.1 공식 Nori 설치 문서와 현행 문서는 클러스터의 모든 노드에 플러그인을 설치하고 각 노드를 재시작하도록 안내한다.

> [!WARNING]
> 지원이 종료된 7.10.1은 당시 실습 환경이다. 신규 운영 환경에는 지원 중인 버전을 선택하고 Elasticsearch와 일치하는 플러그인 빌드를 사용해야 한다. 운영 클러스터의 설치와 재시작은 서비스 영향, 노드 구성, 복구 방법 및 변경 승인을 확인한 뒤 진행한다.

인터넷이 제한된 환경에서는 해당 버전에 맞는 공식 설치 파일과 검증용 해시 또는 서명을 확인한 오프라인 설치 방식도 고려할 수 있다. 이날 오프라인 설치나 다중 노드 작업을 수행한 기록은 없다.

설치 파일 목록의 확인과 실제 실행 중인 Elasticsearch의 플러그인 로드는 별개의 단계다. 서비스 재시작과 이후 분석 요청이 필요한 이유다.

## 10. 서비스 재시작 과정의 오류와 경고

### 플러그인 적용을 위한 재시작

systemd(시스템디)는 Linux에서 서비스 등의 실행 상태와 의존 관계를 관리하는 시스템 관리자이며, `systemctl`은 그 상태를 조회하거나 제어하는 명령이다. 설치한 플러그인을 실행 중인 Elasticsearch가 사용하려면 서비스를 재시작해야 한다.

~~~bash
sudo systemctl restart elasticsearch
~~~

재시작은 서비스 중단을 수반할 수 있다. 단일 노드에서는 재시작 중 검색이 불가능해질 수 있고, 다중 노드에서도 할당 상태와 가용성 조건에 맞춰 순차 작업을 계획해야 한다.

### 붙여넣기 제어문자 오류

재시작 명령을 붙여넣는 과정에서 원본 노트에는 다음과 같은 입력이 남아 있다.

~~~text
^[[200~sudo systemctl restart elasticsearch
~~~

오류 문구는 다음과 같이 기록되었다.

~~~text
sudo: command not found
~~~

**원인 판단:** 위 제어문자는 Bracketed Paste(브래킷티드 페이스트, 붙여넣은 문자열의 경계를 구분하는 터미널 기능)의 시작 제어 시퀀스인 ESC [ 200 ~가 표시된 형태와 일치한다. 끝 경계에는 ESC [ 201 ~가 사용된다. 입력 처리 프로그램이 이를 정상적으로 소비하지 못하면 명령 앞에 제어문자가 남아 명령 해석에 실패할 수 있다.

당시 셸의 실제 입력 바이트, 터미널 설정 및 오류 전체 출력은 보존되지 않았다. 터미널과 셸 사이의 처리 문제라는 설명은 정황에 근거한 판단이며 특정 프로그램의 결함으로 확정할 수 없다. `sudo`가 설치되어 있지 않았다는 근거도 없다.

노트에 제시된 해결 방향은 이상한 문자를 제거하고 정상 명령을 직접 다시 입력하는 것이다. 현재 같은 증상을 만난다면 다음 순서로 구분할 수 있다.

1. 실행하지 않은 잘못된 입력 줄을 취소한다.
2. `command -v sudo`를 직접 입력해 명령이 정상적으로 검색되는지 확인한다.
3. 올바른 재시작 명령을 직접 입력한다.
4. 재발하면 터미널·셸·입력 라이브러리의 붙여넣기 처리 상태를 확인한다.

이 절차는 추가 복습용이며 당일 전체를 실행했다는 뜻이 아니다. 확인 없이 `sudo`를 재설치하거나 붙여넣기 보호 기능을 영구적으로 끌 필요는 없다.

### systemd unit 변경 경고

재시작 과정에서 노트에 남은 경고는 다음과 같다.

~~~text
Warning: The unit file, source configuration file or drop-ins of elasticsearch.service changed on disk.
Run 'systemctl daemon-reload' to reload units.
~~~

Unit(유닛)은 systemd가 관리하는 서비스 등의 단위다. Drop-in(드롭인)은 기존 unit 설정을 보완하는 별도의 설정 파일이다. 이 경고는 디스크의 unit 관련 설정과 systemd가 메모리에 읽어 둔 설정 사이에 차이가 있을 수 있음을 나타낸다.

| 명령 | 동작 |
| --- | --- |
| systemctl daemon-reload | 관리자 설정과 unit 파일을 다시 읽고 의존 관계 재구성 |
| systemctl restart elasticsearch | Elasticsearch 서비스 중지 후 시작 |
| systemctl reload elasticsearch | 서비스가 지원하는 경우 서비스 자체 설정 재읽기 요청 |

`daemon-reload`는 Elasticsearch 프로세스 재시작이나 플러그인 로드 자체와 동일하지 않다. 또한 unit 변경 경고만으로 재시작 실패가 확정되는 것도 아니다.

실제 변경된 unit과 설정을 확인하고 승인된 내용이라는 전제에서 원본 노트에 제시된 조치 순서는 다음과 같다.

~~~bash
sudo systemctl daemon-reload
~~~

~~~bash
sudo systemctl restart elasticsearch
~~~

경고의 구체적 원인(패키지 변경, unit 수정, drop-in 변경 등)과 실제 `daemon-reload` 실행 여부는 확인되지 않는다. 두 명령의 최종 종료 코드나 재시작 로그도 남아 있지 않다.

### 조치 후 기능 확인 기준

현재 같은 설치 작업을 수행할 때는 목록 출력만으로 종결하지 않고 서비스와 기능을 함께 확인하는 것이 적절하다. 다음은 추가 점검용 명령이다. 서버 터미널에서 조회할 수 있다.

~~~bash
sudo systemctl status elasticsearch --no-pager
sudo journalctl -u elasticsearch -n 50 --no-pager
~~~

Kibana Dev Tools에서 필요한 권한을 갖춘 경우 실제 노드의 플러그인 정보도 조회할 수 있다.

~~~http
GET _nodes/plugins
~~~

| 확인 항목 | 판단 기준 |
| --- | --- |
| 서비스 상태 | 프로세스가 정상 실행 중인가 |
| 서비스 로그 | 플러그인 로드 실패나 기동 오류가 없는가 |
| 노드 플러그인 | 실행 중인 대상 노드에서 Nori가 확인되는가 |
| Analyze API | 실제 한국어 토큰 분석 요청에 응답하는가 |

원본에는 이후 Nori를 사용한 분석 실습 기록이 있어 플러그인 기능을 사용한 근거가 된다. 다만 위 서비스 상태·로그·노드별 조회의 실제 출력은 남아 있지 않다. 클러스터 전체의 정상화나 재시작 성공 로그까지 확보했다고 판단하지 않는다.

![Nori 재시작 과정의 붙여넣기 제어문자 오류와 systemd unit 변경 경고의 구분 및 미실행 확인 절차](../../images/kt-cloud-bootcamp-20260626/nori-restart-diagnostics.svg)

## 11. Analyze API로 standard와 Nori 비교

### 같은 문장으로 토크나이저 비교

설치 이후 수업에서는 앞서 사용한 한국어 문장을 `nori_tokenizer`로 다시 분석했다. Kibana Dev Tools에서 실행한 원본 요청은 다음과 같다.

~~~http
POST _analyze
{
  "tokenizer": "nori_tokenizer",
  "text": "매 통화마다 진상을 부리는 고객"
}
~~~

노트에 정리된 결과 예시는 다음과 같다.

~~~text
매
통화
마다
진상
을
부리
는
고객
~~~

| 원문 표현 | standard tokenizer | nori_tokenizer |
| --- | --- | --- |
| 매 | 매 | 매 |
| 통화마다 | 통화마다 | 통화, 마다 |
| 진상을 | 진상을 | 진상, 을 |
| 부리는 | 부리는 | 부리, 는 |
| 고객 | 고객 | 고객 |

이는 당일 메인 노트 및 일일·주간 복습에 남은 비교 예시다. 예시를 각각 5개와 8개의 토큰으로 정리할 수 있지만 전체 JSON 응답과 실제 토큰 위치, 오프셋, 품사 정보는 보존되지 않았다. 정확한 토큰 개수와 형태소 분해 결과가 버전·사전에 관계없이 항상 동일하다고 단정하지 않는다.

### tokenizer와 analyzer의 차이

이번 비교는 `standard`와 `nori_tokenizer`를 직접 지정했으므로 분리 단계의 차이를 중심으로 이해해야 한다. 공식 `nori` 분석기를 지정한 결과와는 다를 수 있다.

7.10.1 및 현행 공식 문서에 정의된 기본 `nori` 분석기는 다음 구성요소를 사용한다.

| 구성요소 | 역할 |
| --- | --- |
| nori_tokenizer | 한국어 형태소 기반 분리 |
| nori_part_of_speech | 지정된 품사 태그의 토큰 제거 |
| nori_readingform | 한자 표현 등을 읽기 형태로 변환 |
| lowercase | 영문 등 대소문자 정규화 |

품사 필터는 설정한 태그에 따라 토큰을 제거하므로 토크나이저에서 보이던 모든 조사나 어미가 최종 분석 결과에 그대로 남는다고 볼 수 없다.

아래는 실제 분석기와 토크나이저의 차이를 확인하기 위한 복습용 요청이다. 이날 실행된 요청의 원시 결과는 아니다.

~~~http
POST _analyze
{
  "analyzer": "nori",
  "text": "매 통화마다 진상을 부리는 고객"
}
~~~

### 진상고객과 진상 고객의 비교

수업에서는 이후 문서 입력에서 띄어쓰기 없는 `진상고객`과 띄어쓴 `진상 고객`을 비교하도록 구성했다. 원본 노트에 남은 분석 테스트 예시는 다음과 같다.

~~~http
POST _analyze
{
  "tokenizer": "nori_tokenizer",
  "text": "진상고객"
}
~~~

~~~http
POST _analyze
{
  "tokenizer": "nori_tokenizer",
  "text": "진상 고객"
}
~~~

**확인할 사항:** 두 표현이 같은 용어로 분리되는지, 붙여 쓴 표현이 하나의 복합명사로 남는지, 위치 정보가 어떻게 달라지는지 비교한다. 이 두 요청의 실제 응답은 노트에 보존되지 않았다.

Nori를 사용해도 모든 복합명사를 원하는 단위로 분리한다는 보장은 없다. 공식 문서에서 확인할 수 있는 `decompound_mode`는 복합 토큰의 처리 방법을 지정한다.

| 설정값 | 동작 | 공식 문서의 가곡역 예시 |
| --- | --- | --- |
| none | 복합 토큰을 분해하지 않음 | 가곡역 |
| discard | 분해된 토큰을 남기고 복합 원형 제거(기본값) | 가곡, 역 |
| mixed | 복합 원형과 분해 토큰 모두 유지 | 가곡역, 가곡, 역 |

이 설정은 복합 토큰으로 인식된 표현에 대한 동작이다. 모든 붙여 쓴 문자열에 동일한 분해 결과를 보장하는 규칙은 아니다. 사용자 사전으로 업무 용어를 보완할 수도 있으나 실제 적용과 검색 품질 확인은 별도 작업이다.

현재 환경에서 `mixed` 모드를 비교하려면 아래와 같이 임시 분석 요청을 구성할 수 있다. 이는 공식 설정을 이용한 추가 검증 예시로, 당시 적용한 설정이 아니다.

~~~http
POST _analyze
{
  "tokenizer": {
    "type": "nori_tokenizer",
    "decompound_mode": "mixed"
  },
  "text": "진상고객",
  "explain": true
}
~~~

`explain`을 사용하면 분석 단계별 상세 정보를 확인할 수 있다. 응답을 비교할 때 토큰 문자열뿐 아니라 `position`, `start_offset`, `end_offset` 등도 함께 보면 구문 검색이나 복합명사 처리 결과를 이해하는 데 도움이 된다.

### 분석 테스트와 실제 검색 적용의 구분

`_analyze`는 분석 결과를 확인하는 API이지 문서를 저장하거나 기존 인덱스의 매핑을 바꾸는 명령이 아니다. 플러그인 설치 후 분석 요청에 응답한다고 해서 모든 기존 필드가 자동으로 Nori를 사용하게 되지는 않는다.

실제 검색 품질을 판단하려면 필드에 지정된 분석기와 색인·검색 시점의 결과, 실제 문서 검색 결과까지 연결해야 한다. 이날 한국어 분석 실습은 이러한 매핑 설계를 이해하기 위한 준비 과정이었다.

![같은 한글 문장의 standard와 Nori 토크나이저 비교 및 노트의 근사 토큰 예시](../../images/kt-cloud-bootcamp-20260626/korean-tokenizer-comparison.svg)

## 12. Custom Analyzer를 실제 인덱스에 적용하기

앞선 실습에서는 `_analyze`로 Nori가 문자열을 어떻게 나누는지 확인했다. 이번에는 분석기를 인덱스에 등록하고 필드의 매핑에 연결해 실제 문서 검색에 사용했다.

### 분석 테스트와 색인의 차이

| 구분 | 분석 테스트 | 실제 인덱스 검색 |
| --- | --- | --- |
| 실행 대상 | Analyze API | 인덱스와 문서 |
| 분석기 지정 | 요청의 analyzer 또는 tokenizer | 인덱스 설정과 필드 매핑 |
| 데이터 저장 | 하지 않음 | 색인 요청으로 문서 저장 |
| 확인 결과 | 토큰과 위치 등 분석 정보 | 검색 조건에 맞는 문서 및 점수 |

Custom Analyzer(커스텀 애널라이저)는 원하는 토크나이저와 필터를 조합해 구성한 사용자 정의 분석기다. 인덱스의 `settings.analysis.analyzer`에서 이름과 구성요소를 정의하고, `mappings.properties`의 해당 text 필드에 그 이름을 지정한다.

### 당시 구성한 분석기

원본 노트의 `nori_custom_analyzer`는 다음 순서로 동작하도록 설정했다.

~~~text
nori_custom_analyzer
  tokenizer: nori_tokenizer
      ↓
  lowercase
      ↓
  stop
      ↓
  stemmer
~~~

| 구성요소 | 당시 역할과 기본 동작 |
| --- | --- |
| nori_tokenizer | 한국어 형태소 기반 토큰 생성 |
| lowercase | 토큰의 대문자를 소문자로 변환 |
| stop | 별도 설정이 없으면 영어 불용어 제거 |
| stemmer | 별도 설정이 없으면 영어 Porter 어간 추출 |

수업의 핵심은 한국어를 분리하는 토크나이저를 직접 설정하고 필드에 적용하는 과정이었다. `stop`과 `stemmer`는 한국어 조사·어미를 제거하기 위한 전용 필터가 아니다. 7.10.1 및 현행 공식 문서에서도 두 필터의 기본 설정이 영어에 맞춰져 있음을 확인할 수 있다.

원본에는 `Running Dogs`의 변환을 `running`, `dog`로 설명한 예가 있지만, 실제 영어 어간 추출 결과를 보존한 응답은 아니다. 기본 Porter 알고리즘은 running과 같은 단어도 변형할 수 있으므로 예시 결과를 고정하지 않는다.

### 현재 한국어 검색 설계에서 고려할 점

11절에서 확인한 공식 `nori` 분석기와 이번 사용자 정의 분석기는 구성이 다르다.

| 구성 | 이번 실습 | 공식 nori 분석기 |
| --- | --- | --- |
| 토크나이저 | nori_tokenizer | nori_tokenizer |
| 품사 필터 | 별도 지정 없음 | nori_part_of_speech |
| 읽기 형태 변환 | 별도 지정 없음 | nori_readingform |
| 소문자 변환 | lowercase | lowercase |
| 영어 불용어·어간 처리 | stop, stemmer | 기본 구성에 없음 |

신규 한글 검색 서비스를 설계한다면 공식 `nori`를 비교 기준으로 삼고, 도메인에 필요한 품사·복합명사·사용자 사전 등의 설정을 선택한다. 영문 모델명이나 상품 코드가 함께 있는 데이터라면 불용어와 어간 추출이 검색 품질을 떨어뜨리지 않는지도 검토해야 한다.

다음은 분석기를 비교할 때 사용할 수 있는 추가 테스트 요청이다. Kibana Dev Tools에서 호출하며 당시 실행 결과는 아니다.

~~~http
POST _analyze
{
  "tokenizer": "nori_tokenizer",
  "filter": ["lowercase", "stop", "stemmer"],
  "text": "겨울용 청바지 Running Dogs",
  "explain": true
}
~~~

~~~http
POST _analyze
{
  "analyzer": "nori",
  "text": "겨울용 청바지 Running Dogs",
  "explain": true
}
~~~

같은 입력에 대해 실제로 남는 토큰과 위치를 비교해야 한다. 특정 설정이 무조건 우수하다고 결론짓거나 당일 실습 설정을 변경한 것으로 기록하지 않는다.

![수업에서 사용한 Custom Analyzer와 기본 Nori 분석기의 공통 토크나이저 및 필터 구성 차이](../../images/kt-cloud-bootcamp-20260626/nori-analyzer-config-comparison.svg)

## 13. my_custom_index 생성과 필드 매핑

### 인덱스 생성

당시에는 기존 `my_custom_index`를 삭제하고 새로운 설정으로 다시 생성했다. 실행 위치는 Kibana Dev Tools이며 대상 인덱스의 삭제·생성 권한이 필요하다.

> [!WARNING]
> 다음 삭제 요청은 폐기 가능한 당시 수업용 인덱스를 대상으로 한 기록이다. 기존 데이터와 설정을 삭제하므로 운영 환경에서는 1절의 삭제 전 확인 기준을 적용해야 한다. 운영 분석기를 변경하기 위해 기존 인덱스를 바로 삭제하는 방식은 사용하지 않는다.

~~~http
DELETE my_custom_index
~~~

다음 생성 요청은 원본 노트의 매핑과 필터 순서를 보존한 것이다.

~~~http
PUT my_custom_index
{
  "settings": {
    "analysis": {
      "analyzer": {
        "nori_custom_analyzer": {
          "type": "custom",
          "tokenizer": "nori_tokenizer",
          "filter": [
            "lowercase",
            "stop",
            "stemmer"
          ]
        }
      }
    }
  },
  "mappings": {
    "properties": {
      "name": {
        "type": "text",
        "analyzer": "nori_custom_analyzer"
      },
      "age": {
        "type": "short"
      },
      "prod": {
        "type": "text",
        "analyzer": "nori_custom_analyzer"
      },
      "gender": {
        "type": "keyword"
      },
      "brand": {
        "type": "keyword"
      },
      "comment": {
        "type": "text",
        "analyzer": "nori_custom_analyzer"
      }
    }
  }
}
~~~

### 필드별 설계 목적

| 필드 | 타입 | 분석 방식 | 목적 |
| --- | --- | --- | --- |
| name | text | nori_custom_analyzer | 이름 검색 |
| age | short | 숫자 색인 | 나이 조건·범위 |
| prod | text | nori_custom_analyzer | 한글 상품명 검색 |
| gender | keyword | 전체 값 | 정해진 값 비교 |
| brand | keyword | 전체 값 | 브랜드 필터·집계 |
| comment | text | nori_custom_analyzer | 고객 코멘트 검색 |

별도의 `search_analyzer`를 지정하지 않았으므로 이 text 필드의 일반적인 `match` 검색에서도 매핑에 지정한 분석기가 사용된다. `gender`와 `brand`에 한국어 문자가 포함될 수 있다는 사실만으로 형태소 분석이 필요한 것은 아니다. 검색 의도가 정확한 값 비교라면 전체 값을 하나의 검색 단위로 유지하는 것이 적절하다.

### 숫자 타입 선택

나이는 문자열이 아닌 숫자로 비교해야 하므로 당시에는 `short`를 선택했다.

| 타입 | 표현 범위·정밀도 |
| --- | --- |
| short | 부호 있는 16비트 정수, -32,768~32,767 |
| integer | 부호 있는 32비트 정수 |
| long | 부호 있는 64비트 정수 |
| float | 32비트 부동소수점 |
| double | 64비트 부동소수점 |

`short`는 25라는 값을 표현하기에 충분하지만 유효한 나이의 범위를 자동으로 보장하는 것은 아니다. 운영에서는 데이터의 의미와 예상 범위를 고려하고 별도의 입력 검증을 둔다. 숫자처럼 생긴 식별자도 범위 비교가 필요 없다면 keyword가 적합할 수 있다.

### 이름 검색에 대한 보완 설계

당시 `name`은 한글 분석 적용을 경험하기 위해 text로 만들었다. 실제 이름 검색에서는 전체 이름을 정확히 비교해야 하는 요구도 있다. 이름의 형태소 분석 결과가 항상 자연스러운 것도 아니다.

그런 경우 4절의 Multi Field를 활용할 수 있다. 아래는 **새 인덱스를 설계할 때** 사용할 수 있는 매핑 예시다. 당시 매핑에 실제 추가한 설정은 아니다.

~~~json
{
  "name": {
    "type": "text",
    "analyzer": "nori_custom_analyzer",
    "fields": {
      "keyword": {
        "type": "keyword"
      }
    }
  }
}
~~~

이렇게 하면 이름의 전문 검색과 전체값 비교를 구분할 수 있다. 다만 사람의 이름만으로 서로 다른 사용자를 고유하게 식별할 수는 없으므로 실제 식별은 별도의 고유 식별자로 처리해야 한다.

원본에는 인덱스 생성과 이어지는 문서 입력 및 검색 실습 기록이 남아 있다. 삭제·생성 요청 각각의 원시 응답이나 당시 매핑 조회 응답까지 보존된 것은 아니다.

## 14. 한글 예제 문서 네 개 입력

### 문서 입력

원본 노트에는 네 개의 문서를 고정 ID로 입력한 기록이 있다. 검색 비교에 필요한 상품명, 코멘트, 브랜드, 성별, 나이 및 문서 ID는 유지한다. 아래 이름 값만 공개용 교육 예제에서 `고객가`, `고객나`, `고객다`, `고객라`로 치환했다.

Kibana Dev Tools에서 인덱스에 문서를 쓸 수 있는 권한으로 실행하는 요청이다. 동일 ID가 이미 존재하면 문서가 덮어써질 수 있으므로 수업용 인덱스인지 확인한다.

~~~http
PUT my_custom_index/_doc/1
{
  "name": "고객가",
  "age": 25,
  "gender": "male",
  "prod": "남성 봄 티셔츠",
  "brand": "나이키",
  "comment": "매 구매마다 진상을 부리는 고객임"
}
~~~

~~~http
PUT my_custom_index/_doc/2
{
  "name": "고객나",
  "age": 25,
  "gender": "female",
  "prod": "아주 예쁜 디자이너 가방",
  "brand": "구찌",
  "comment": "매우 친절한 고객"
}
~~~

~~~http
PUT my_custom_index/_doc/3
{
  "name": "고객다",
  "age": 25,
  "gender": "male",
  "prod": "겨울용 청바지",
  "brand": "리바이스",
  "comment": "진상고객"
}
~~~

~~~http
PUT my_custom_index/_doc/4
{
  "name": "고객라",
  "age": 25,
  "gender": "male",
  "prod": "한겨울에 입을 수 있는 따뜻한 티셔츠",
  "brand": "리바이스",
  "comment": "진상 고객"
}
~~~

이날 입력했다고 기록된 데이터의 검색 조건은 다음과 같이 정리된다.

| ID | age | gender | brand |
| --- | ---: | --- | --- |
| 1 | 25 | male | 나이키 |
| 2 | 25 | female | 구찌 |
| 3 | 25 | male | 리바이스 |
| 4 | 25 | male | 리바이스 |

상품명과 코멘트는 다음 절의 검색 비교에서 사용한다. 문서별 쓰기 응답과 `_version`은 남아 있지 않아 각 요청의 세부 응답은 재구성하지 않는다.

### 띄어쓰기 차이를 포함한 이유

문서 3의 `진상고객`과 문서 4의 `진상 고객`은 띄어쓰기만 달리한 코멘트다. 붙여 쓴 복합 표현과 공백으로 나눈 표현을 분석기가 어떤 검색 용어로 바꾸는지 확인하기 위한 입력이었다.

두 문자열이 같은 토큰으로 분석될지는 11절의 토크나이저 테스트만으로 확정하기 어렵다. 실제 매핑에 지정한 분석기는 후처리 필터까지 포함하므로 해당 필드의 분석 결과를 확인하는 편이 정확하다.

다음은 생성된 인덱스의 매핑을 기준으로 확인하기 위한 추가 요청이다. 당시 실행 응답은 없다.

~~~http
POST my_custom_index/_analyze
{
  "field": "comment",
  "text": "진상고객"
}
~~~

~~~http
POST my_custom_index/_analyze
{
  "field": "comment",
  "text": "진상 고객"
}
~~~

두 결과에서 토큰 문자열과 위치를 비교한다. 실제 색인된 검색 용어 확인은 필요에 따라 문서의 Term Vectors API 등으로 별도로 수행할 수 있다. Analyze API의 응답은 분석 결과이며 해당 문서가 실제 저장되었다는 증거는 아니다.

## 15. 겨울바지 검색과 상품명 매칭

### 당시 검색 요청

수업에서는 상품명 필드인 `prod`에서 `겨울바지`를 검색했다.

~~~http
GET my_custom_index/_search
{
  "query": {
    "match": {
      "prod": "겨울바지"
    }
  }
}
~~~

검색 대상 필드는 `nori_custom_analyzer`가 지정된 text 타입이다. `match`는 이 필드에서 검색어를 분석해 만들어진 검색 조건으로 문서를 찾는다.

| ID | 상품명 | 노트의 검색 결과 |
| --- | --- | --- |
| 1 | 남성 봄 티셔츠 | 반환 목록에 기록되지 않음 |
| 2 | 아주 예쁜 디자이너 가방 | 반환 목록에 기록되지 않음 |
| 3 | 겨울용 청바지 | 검색됨 |
| 4 | 한겨울에 입을 수 있는 따뜻한 티셔츠 | 검색됨 |

**기록된 관찰:** 문서 3과 4가 결과로 나왔다. 원본에는 해당 ID가 명시되어 있으나 검색 응답 전문, 정확한 `hits.total`, 정렬 순서, 개별 `_score`는 보존되지 않았다.

### 원문에 검색어가 없어도 결과가 나오는 이유

`겨울바지`라는 문자열은 두 상품명에 그대로 존재하지 않는다. 수업 노트는 검색어와 상품명이 Nori로 분석되는 과정에서 일부 용어가 일치할 수 있다고 해석했다.

| 대상 | 가능한 분석 해석 |
| --- | --- |
| 겨울바지 | 겨울, 바지로 분리될 수 있음 |
| 겨울용 청바지 | 겨울과 청바지 또는 청·바지 계열 토큰이 생성될 수 있음 |
| 한겨울에 입을 수 있는 따뜻한 티셔츠 | 한겨울 또는 겨울 계열 토큰이 생성될 수 있음 |

이는 기록에 근거한 원리 설명이지 실제 토큰 배열의 복원이 아니다. 여기서 계열이라는 표현도 의미상 비슷한 단어가 자동으로 일치한다는 뜻은 아니다. 실제 매칭은 분석 결과로 구성된 검색 조건이 색인된 용어와 일치하는지에 따라 결정된다.

문서 3이 두 검색 개념에 더 가까워 높은 점수를 받을 가능성이 있다는 것이 수업의 해석이다. BM25 등의 점수 계산에 용어 빈도와 희소성, 문서 길이 및 쿼리 구조가 영향을 주므로 실제 점수 순위까지 확정할 수는 없다.

### 검색 품질 관점에서 해석하기

상품 검색에서 겨울옷을 넓게 찾는 목적이라면 문서 4의 노출이 유용할 수 있다. 반면 겨울용 바지만 찾는 목적이라면 티셔츠가 결과에 포함된 것은 검색 범위를 좁힐 필요가 있다는 신호다.

검색어 자체를 바꾸기 전에 아래와 같이 필드의 분석 결과를 비교할 수 있다. 다음은 추가 검증 예시이며 당시 수행 결과는 아니다.

~~~http
POST my_custom_index/_analyze
{
  "field": "prod",
  "text": "겨울바지"
}
~~~

~~~http
POST my_custom_index/_analyze
{
  "field": "prod",
  "text": "한겨울에 입을 수 있는 따뜻한 티셔츠"
}
~~~

필요하면 문서 3의 상품명도 동일하게 분석한다. 실제 토큰과 위치를 확인한 뒤 상품 카테고리 필터나 검색 조건의 엄격도를 조정할 수 있다. 이번 예제에는 상품 카테고리 필드가 없으므로 해당 필터가 이미 구현된 것은 아니다.

## 16. 진상고객 검색의 과다 매칭과 개선 방향

### 당시 검색 요청

다음으로 `comment` 필드에서 `진상고객`을 검색했다.

~~~http
GET my_custom_index/_search
{
  "query": {
    "match": {
      "comment": "진상고객"
    }
  }
}
~~~

검색 대상 데이터는 네 가지 코멘트다.

| ID | comment |
| --- | --- |
| 1 | 매 구매마다 진상을 부리는 고객임 |
| 2 | 매우 친절한 고객 |
| 3 | 진상고객 |
| 4 | 진상 고객 |

당일 복습에는 `매우 친절한 고객`이라는 코멘트도 검색되는 현상을 해석한 기록이 남아 있다. 메인 노트는 네 문서가 모두 나올 수 있다고 설명한다. 전체 4건이 실제로 반환되었다는 원시 응답은 없으므로, 네 건 모두 확인했다고 기록하지 않는다.

### 원인: 분석된 검색어와 OR 조건

`진상고객`이 `진상`과 `고객`이라는 두 용어로 분리되었다고 가정해 보자. 문서 2에는 진상이 없지만 고객이라는 표현이 있다.

~~~text
검색어: 진상고객
  → 진상 / 고객

문서 2: 매우 친절한 고객
  → 고객 토큰이 검색 조건과 일치할 수 있음
~~~

일반적인 text 필드의 `match`는 분석된 검색어를 기반으로 논리 쿼리를 구성한다. 기본 `operator`는 OR이며, 위 두 용어가 각각 검색 절로 만들어졌다면 둘 중 하나만 만족해도 결과에 포함될 수 있다.

따라서 고객이라는 공통 용어만으로 문서 2가 반환된다는 설명이 가능하다. 다만 당시 검색어와 문서의 실제 토큰, 쿼리 설명 및 점수 상세 응답이 없으므로 원인을 확정한 실행 검증으로 보지는 않는다.

메인 노트의 문서별 관련도 예상은 문서 3, 4, 1, 2 순으로 정리되어 있다. 이는 두 용어의 일치 여부와 문장 길이를 고려한 설명이다. 검색 엔진의 실제 정렬 결과가 이 순서였다는 의미는 아니다.

### 개선 후보 1: 핵심 단어만 검색

검색 목적이 부정적인 표현인 `진상` 자체를 찾는 것이라면 해당 단어만 검색할 수 있다.

~~~http
GET my_custom_index/_search
{
  "query": {
    "match": {
      "comment": "진상"
    }
  }
}
~~~

문서 1, 3, 4에 `진상`에 대응하는 검색 용어가 실제로 색인되었다면 이 문서들이 결과에 포함될 수 있다. 문서 2는 해당 용어가 없다면 제외될 것이다. 원본 노트의 예상 결과이며 실제 재검색 응답은 확인되지 않았다.

### 개선 후보 2: operator를 AND로 지정

두 개념을 모두 포함하는 문서만 찾으려는 목적이라면 다음 설정을 검토할 수 있다.

~~~http
GET my_custom_index/_search
{
  "query": {
    "match": {
      "comment": {
        "query": "진상고객",
        "operator": "and"
      }
    }
  }
}
~~~

검색어가 각각의 `진상`, `고객` 검색 절로 구성된 경우 두 절 모두 만족해야 한다. 기본 OR 방식보다 조건을 좁힐 수 있지만, 두 문자가 원문에 연속해서 등장해야 한다는 뜻은 아니다. 동의어 등 여러 토큰을 같은 위치에 만드는 분석 구성에서는 실제 생성된 쿼리의 구조도 고려해야 한다.

이 요청은 원본의 해결 방향으로 남아 있다. 문서 2가 제외되었는지와 실제 검색 건수는 확인되지 않았다.

### 개선 후보 3: 구문 검색

두 용어가 특정 순서와 위치 관계로 나타나는 것을 요구한다면 `match_phrase`를 비교할 수 있다.

~~~http
GET my_custom_index/_search
{
  "query": {
    "match_phrase": {
      "comment": "진상 고객"
    }
  }
}
~~~

기본 구문 검색은 분석된 용어의 위치 관계를 사용한다. `slop`(슬롭, 일치하는 토큰 위치 사이에 허용할 이동 정도)을 변경하면 허용 범위를 조정할 수 있다. 구문 검색 역시 원문 문자열의 정확 일치 검색과는 다르다.

| 방법 | 적합한 검색 목적 |
| --- | --- |
| match 기본 OR | 관련 문서를 넓게 찾기 |
| match + AND | 분석된 주요 검색 절 모두 요구 |
| match_phrase | 분석된 구문의 위치 관계까지 고려 |
| keyword + term | 전체 값의 정확 일치 |

이번 매핑에는 `comment.keyword`가 정의되어 있지 않다. 마지막 방식은 별도의 정확 비교용 필드를 설계한 경우의 선택지이며 현재 인덱스에 그대로 사용할 수 있다는 뜻은 아니다.

### 실제 확인 범위와 판단

수업 기록의 과다 매칭 현상은 쿼리의 의미와 분석기를 함께 고려해야 하는 사례다. 검색 결과가 많다는 이유만으로 Elasticsearch 장애로 판단할 필요는 없다.

검색 의도가 정확한지 평가하려면 분석 결과, 검색 조건, 반환 문서 및 관련도 점수를 함께 확인한다. 이번 자료에서는 AND 또는 phrase 적용 후 결과를 재검증한 기록이 없으며 개선이 완료되었다고 판단하지 않는다.

또한 이 예제의 키워드 검색은 문자열과 검색 조건의 동작을 설명하는 수업 실습이다. 특정 고객에 대한 사실 판단이나 자동 분류 결과를 증명하는 것은 아니다.

![진상고객 검색에서 친절한 고객이 포함된 현상의 OR 조건 해석과 미검증 AND 대안](../../images/kt-cloud-bootcamp-20260626/korean-match-or-and.svg)

## 17. 정확·범위 조건 검색과 분석기 변경 시 점검

### 성별 정확 조건

`gender`는 keyword 타입이다. 정확한 값인 `male`을 찾으려면 Query Context에서도 term 검색을 사용할 수 있다.

~~~http
GET my_custom_index/_search
{
  "query": {
    "term": {
      "gender": "male"
    }
  }
}
~~~

이 요청도 동작할 수 있지만 관련도 점수가 필요하지 않은 조건이라면 5절에서 배운 Filter Context로 표현하는 편이 목적에 맞는다.

~~~http
GET my_custom_index/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "gender": "male"
          }
        }
      ]
    }
  }
}
~~~

### 브랜드 정확 조건

~~~http
GET my_custom_index/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "brand": "리바이스"
          }
        }
      ]
    }
  }
}
~~~

상품 브랜드에는 한글이 들어 있지만 당시 매핑에서는 형태소 분석을 하지 않는다. 입력한 전체 값과 정확히 일치하는 브랜드를 선택하려는 조건이다.

### 나이 정확 조건과 범위 조건

`age`는 short 타입이므로 숫자 값 25를 정확히 찾거나 범위를 비교할 수 있다.

~~~http
GET my_custom_index/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "age": 25
          }
        }
      ]
    }
  }
}
~~~

~~~http
GET my_custom_index/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "range": {
            "age": {
              "gte": 20,
              "lt": 30
            }
          }
        }
      ]
    }
  }
}
~~~

`gte`는 경계값을 포함하는 이상 조건, `lt`는 경계값을 제외하는 미만 조건이다. 두 조건의 조합은 20 이상 30 미만을 의미한다.

| 검색 조건 | 입력 데이터 기준 예상 문서 | 예상 건수 |
| --- | --- | ---: |
| gender = male | 1, 3, 4 | 3 |
| brand = 리바이스 | 3, 4 | 2 |
| age = 25 | 1, 2, 3, 4 | 4 |
| age 20 이상 30 미만 | 1, 2, 3, 4 | 4 |

위 표는 14절의 입력 기록에서 논리적으로 예상한 결과다. 원본 노트에 있는 추천 쿼리와 일치하며 당시 실행된 응답이나 성능 측정 결과는 확인되지 않았다.

### 검색 결과의 원인 범위 좁히기

검색어의 일부만 일치하는 문제와 매핑·분석기 설정 오류는 구분해서 확인한다.

| 증상 | 먼저 확인할 근거 | 대응 방향 |
| --- | --- | --- |
| 결과가 너무 많음 | 분석된 검색어, match의 OR 조건 | AND·구문 검색·필터를 목적에 맞게 비교 |
| 결과가 너무 적거나 없음 | 실제 매핑, 토큰, 정확값 및 검색 가시성 | 분석기·쿼리·필드 선택 수정 |
| 분석기가 인식되지 않음 | 실행 중인 노드의 플러그인, 설정명 | 설치·기동 상태 및 analyzer 등록 확인 |
| 설정 변경 후 기존 데이터가 다르게 검색됨 | 색인 시점의 매핑과 실제 검색 용어 | 재색인 필요 여부 검토 |

다음은 기존 인덱스를 수정하지 않고 분석기와 필드의 연결 상태를 확인하는 추가 예시다. Kibana Dev Tools에서 필요한 조회 권한으로 실행한다.

~~~http
GET my_custom_index/_mapping
~~~

~~~http
GET my_custom_index/_settings
~~~

~~~http
POST my_custom_index/_analyze
{
  "analyzer": "nori_custom_analyzer",
  "text": "매우 친절한 고객",
  "explain": true
}
~~~

첫 두 요청은 실제 설정을 확인하고, 마지막 요청은 인덱스에 등록된 분석기의 동작을 확인한다. 분석 결과를 비교할 때에는 색인 당시의 설정과 현재 검색 분석 설정이 같은지도 점검한다. 이 요청들의 실제 당일 출력은 보존되지 않았다.

### 기존 필드의 분석기를 변경해야 할 때

수업에서는 폐기할 수 있는 인덱스를 삭제하고 새로 만들어 설정을 적용했다. 현재 운영 인덱스에서는 이미 색인된 text 필드의 `analyzer`를 매핑 업데이트만으로 변경할 수 없다는 점을 고려해야 한다. 검색 시점 분석기 변경이 가능한 경우와 기존 문서의 색인을 다시 만드는 작업은 다르다.

Reindex(리인덱스, 재색인)는 원본 문서를 다른 인덱스로 다시 색인하는 작업이다. 일반적인 운영 변경에서는 다음 순서를 검토한다.

1. 새로운 분석기의 토큰 결과와 대표 검색어를 검증한다.
2. 새로운 이름의 인덱스를 원하는 매핑·설정으로 미리 생성한다.
3. 원본 데이터와 백업, 쓰기 중 발생하는 변경사항을 처리할 방식을 확인한다.
4. 승인된 재색인 작업으로 새 인덱스에 문서를 옮긴다.
5. 문서 수, 오류, 검색 품질 및 서비스 동작을 확인한 뒤 참조 대상을 전환한다.

예를 들어 원본과 대상 인덱스를 명시하는 요청 형태는 다음과 같다. 아래 요청은 개념 설명용이며 대상 인덱스가 준비되어 있고 변경 승인과 쓰기 권한이 있는 경우에만 실행할 수 있다.

~~~http
POST _reindex
{
  "source": {
    "index": "my_custom_index"
  },
  "dest": {
    "index": "my_custom_index_v2"
  }
}
~~~

재색인은 원본 매핑과 인덱스 설정까지 자동으로 복제하지 않는다. 원본의 `_source` 사용 가능 여부, 새 인덱스 설정, 충돌 및 실패 처리, 동시 쓰기 정합성을 확인해야 한다. 인덱스 별칭을 사용하는 환경이라면 검증된 새 인덱스로 별칭을 전환하는 방법도 고려할 수 있다. 이전 인덱스 제거는 복구 계획과 검증 이후의 별도 작업이다.

이날에는 새 인덱스에 문서를 입력해 검색 결과를 비교했다. 기존 운영 데이터의 재색인이나 별칭 전환을 수행한 기록은 없다.

### 필드 설계와 쿼리 선택 연결

| 검색 목적 | 필드 설계 | 쿼리 방향 |
| --- | --- | --- |
| 상품명·고객 코멘트 | text + 검증된 분석기 | match, match_phrase |
| 이름 검색과 정확 비교 | 필요에 따라 multi field | match와 term 분리 |
| 브랜드·상태·카테고리 | keyword | term과 filter |
| 가격·나이 | 적절한 숫자 타입 | term 또는 range |
| 등록 시각 | date | 시간 범위 filter |

위 설계 방향은 수업의 매핑 실습을 일반화한 것이다. 실제 서비스에서는 각 필드의 검색 의도와 데이터 분포를 바탕으로 결정한다. 이번 실습의 핵심은 한국어 분석기를 설치하는 데서 그치지 않고 매핑에 연결해 검색 결과를 해석한 데 있다.

## 18. Query String과 Query DSL

앞에서는 직접 만든 인덱스의 분석기를 바꿔 문자열 검색을 비교했다. 수업 후반에는 Kibana 전자상거래 샘플 데이터로 대상을 옮겨 검색 조건을 작성하는 방법을 정리했다.

### 검색 요청을 표현하는 두 방식

Query DSL은 검색 조건을 JSON 객체로 구조화하는 Elasticsearch의 쿼리 언어다. 간단한 조건은 Search API의 URL 쿼리 파라미터인 `q`로 전달할 수도 있다.

원본 노트의 예시는 고객 전체 이름에서 Mary를 검색하는 요청이다. 이 절 이후의 HTTP 요청은 Kibana Dev Tools에서 실행하는 형식이다. 대상 샘플 인덱스가 존재하고 필요한 조회 권한이 있어야 한다.

~~~http
GET kibana_sample_data_ecommerce/_search?q=customer_full_name:Mary
~~~

같은 검색 목적을 JSON 본문의 match 쿼리로 표현한 예시는 다음과 같다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match": {
      "customer_full_name": "Mary"
    }
  }
}
~~~

| 구성 | 의미 |
| --- | --- |
| kibana_sample_data_ecommerce | 검색 대상 인덱스 |
| _search | 문서 검색 API |
| query | JSON 본문의 검색 조건 |
| match | 검색 방법 |
| customer_full_name | 대상 필드 |
| Mary | 검색할 값 |

두 요청의 검색 목적은 같지만 쿼리 문자열 파서와 match의 세부 동작이 항상 동일하다는 뜻은 아니다. 원본에는 요청 예제와 설명이 남아 있으며 결과의 동일 여부를 확인한 응답은 없다.

### Query String을 사용할 때의 주의점

수업에서는 간단한 검색에는 Query String을, 여러 조건을 결합할 때에는 JSON Query DSL을 활용하는 흐름으로 배웠다. Query String도 논리 연산자와 필드 지정, 와일드카드 등을 지원하므로 단순한 검색만 가능한 방식은 아니다.

URL의 q와 JSON 본문의 query_string 쿼리도 구분해야 한다. 다음은 후자를 설명하기 위한 추가 예시이며 당일 실행 기록은 아니다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "query_string": {
      "query": "customer_full_name:Mary"
    }
  }
}
~~~

7.10.1과 현행 공식 문서에서는 query_string의 엄격한 문법 때문에 잘못된 입력이 오류로 이어질 수 있다고 설명한다. 일반적인 검색창에서 자유롭게 입력한 문자열을 검색한다면 match 등을 고려하고, 검색 문법을 제공해야 한다면 simple_query_string 같은 대안과 허용 범위를 검토한다.

현행 Search API는 URL의 q와 본문 검색 조건을 함께 지정하면 q를 우선 사용한다. 의도하지 않은 조건이 실행되지 않도록 한 방식으로 명확하게 작성한다. Dev Tools 외부에서 HTTP 요청을 만들 때는 URL의 예약 문자와 인코딩도 고려한다.

### 수업에서 정리한 쿼리 분류

| 분류 | 대표 쿼리 | 주요 목적 |
| --- | --- | --- |
| Full Text Query(풀 텍스트 쿼리) | match, match_phrase, multi_match | 본문·이름 전문 검색 |
| Term Level Query(텀 레벨 쿼리) | term, terms, range | 정확한 값 또는 범위 조건 |
| Compound Query(컴파운드 쿼리) | bool | 여러 검색 조건 결합 |

이는 이날 다룬 주요 검색 유형을 이해하기 위한 분류이며 Elasticsearch의 모든 쿼리를 세 종류로 한정하는 것은 아니다. match가 text 필드에서만 동작하거나 term이 keyword 필드에서만 동작하는 것도 아니다. 매핑과 검색 의도를 기준으로 선택한다.

Query Context와 Filter Context는 이 분류와 별개의 기준이다. 같은 term 쿼리라도 어떤 문맥에서 사용하느냐에 따라 점수 기여 여부가 달라질 수 있다.

## 19. 샘플 ecommerce 인덱스의 Mapping 확인

### 검색 전에 필드 타입 확인

이날 전문 검색에서는 `kibana_sample_data_ecommerce` 인덱스의 고객 이름 필드를 사용했다. 검색 요청을 작성하기 전에 매핑을 조회하는 명령이 원본 노트에 남아 있다.

~~~http
GET kibana_sample_data_ecommerce/_mapping
~~~

매핑을 보면 각 필드의 타입과 분석 방식, 하위 필드의 존재 여부 등을 확인할 수 있다. 현행 API에서 보안 기능을 사용하는 경우 매핑 조회에는 필요한 인덱스 메타데이터 권한이 요구된다.

### customer_full_name 매핑 예시

원본에 정리된 필드 매핑 일부는 다음과 같다. 전체 매핑 응답이 아닌 이름 필드의 발췌 예시이며, JSON 객체로 감싸 정리했다.

~~~json
{
  "customer_full_name": {
    "type": "text",
    "fields": {
      "keyword": {
        "type": "keyword",
        "ignore_above": 256
      }
    }
  }
}
~~~

| 필드 경로 | 타입 | 적합한 사용 방식 |
| --- | --- | --- |
| customer_full_name | text | 이름의 단어·구문 검색 |
| customer_full_name.keyword | keyword | 전체 이름 정확 비교·정렬·집계 |

4절에서 살펴본 Multi Field와 같은 구조다. 이름을 한 번 입력하더라도 전문 검색과 정확 비교에 사용할 색인 표현을 따로 만들 수 있다. 전체 인덱스의 원시 매핑 응답과 각 필드의 실제 분석 설정은 남아 있지 않으므로 다른 이름 필드까지 동일한 하위 필드 구조라고 가정하지 않는다.

### ignore_above: 256의 의미

`ignore_above`는 해당 문자열 필드에 값을 색인할 길이 한도를 정하는 설정이다. 이 예제는 일반적인 7.10.1 인덱스의 keyword 하위 필드에 적용된 값이다.

| 문자열 길이 | keyword 하위 필드 |
| --- | --- |
| 256자 이하 | 다른 제한에 걸리지 않는다면 색인 대상 |
| 256자 초과 | 해당 하위 필드에 값이 색인되지 않음 |

이 설정은 긴 값을 256자로 잘라 저장하는 기능이 아니다. 문서 자체를 무조건 거부하지도 않으며, 일반적인 저장 방식에서 원본 _source가 활성화되어 있다면 문자열은 남는다. 부모 text 필드의 색인과 keyword 하위 필드의 제한을 구분해야 한다.

7.10.1 공식 문서는 ignore_above를 문자 수 기준으로 설명하고 Lucene의 개별 용어 길이 제한은 바이트 기준임을 구분한다. 현행 버전에는 인덱스 저장 모드에 따른 예외가 있으므로 새로운 환경에서는 해당 버전과 모드의 문서를 확인한다.

### 필요한 필드만 확인하기

운영에서 같은 이름 검색을 작성한다면 필드명과 타입, 정확 비교용 하위 필드가 존재하는지부터 확인한다. 다음은 조회 범위를 좁히는 추가 점검 예시로, 당일 응답을 재현한 것이 아니다.

~~~http
GET kibana_sample_data_ecommerce/_mapping/field/customer_full_name*
~~~

원본 문서에 값이 보이더라도 특정 하위 필드에 색인된 값이 없으면 그 필드의 정확 비교에는 일치하지 않을 수 있다. 결과가 0건일 때에는 검색어뿐 아니라 매핑과 분석 방식, 길이 제한을 점검한다.

## 20. match query: 단어와 관련도 중심의 검색

### 당시 예제

수업에서는 고객 전체 이름에서 mary bailey를 찾는 match 쿼리를 작성했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match": {
      "customer_full_name": "mary bailey"
    }
  }
}
~~~

이 필드가 일반적인 standard 분석 설정을 사용한다면 Mary Bailey라는 문자열과 검색어는 각각 mary, bailey와 같은 검색 용어로 처리될 수 있다.

~~~text
문서: Mary Bailey → mary / bailey
검색어: mary bailey → mary / bailey
~~~

이는 원본 노트의 원리 설명이며 실제 Analyze API 토큰 응답은 아니다. 노트에는 Mary Bailey 문서가 검색된다는 설명이 있지만 반환 문서 목록과 전체 건수, 점수는 보존되어 있지 않다.

### 어떤 이름이 검색될 수 있는가

16절의 코멘트 실습과 같은 원리가 적용된다. 기본 match는 분석된 검색어를 기반으로 OR 조건을 구성할 수 있기 때문에 전체 문자열이 일치하지 않는 문서도 결과에 포함될 수 있다.

| 예시 문서 값 | 예상 일치 용어 | 기본 match의 검색 가능성 |
| --- | --- | --- |
| Mary Bailey | mary, bailey | 두 용어 일치 |
| Mary Rivera | mary | 일부 일치 |
| Phil Bailey | bailey | 일부 일치 |
| Bailey Mary | bailey, mary | 순서가 달라도 일치 가능 |

이름들은 원본 노트에서 검색 원리를 설명하기 위해 제시한 예시다. 각 문서가 샘플 인덱스에 실제로 존재하거나 모두 반환되었다는 자료는 아니다. 이름의 등장 순서만으로 점수가 확정되지도 않는다.

### 실제 분석 결과 확인

검색어가 어떻게 분리되는지 확인하려면 필드 기준 분석 요청을 사용할 수 있다.

~~~http
POST kibana_sample_data_ecommerce/_analyze
{
  "field": "customer_full_name",
  "text": "Mary Bailey"
}
~~~

위 요청은 추가 점검 예시다. 별도 검색 분석기를 지정한 필드라면 색인 분석 결과와 검색 시점의 설정을 함께 확인해야 한다.

두 용어를 모두 요구한다면 앞서 다룬 AND 조건을 적용할 수 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match": {
      "customer_full_name": {
        "query": "mary bailey",
        "operator": "and"
      }
    }
  }
}
~~~

mary와 bailey가 독립된 검색 절로 분석되는 경우 두 조건을 모두 만족해야 한다. 순서가 다른 Bailey Mary도 일치할 수 있다. 위 요청은 복습용 대안이며 당일 실행 결과는 확인되지 않았다.

이름 검색에서는 일부 단어를 허용할지, 전체 값을 정확히 비교할지에 따라 쿼리가 달라진다. match를 원문 전체의 동일성 검사나 인물의 고유 식별 수단으로 사용하지 않는다.

## 21. match_phrase query: 순서와 위치 관계를 고려한 검색

### 당시 예제

match_phrase는 검색어를 분석한 뒤 토큰의 위치 관계를 반영해 구문 검색을 구성한다. 이날은 같은 이름 검색에서 순서와 인접성까지 요구하는 방식으로 비교했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match_phrase": {
      "customer_full_name": "mary bailey"
    }
  }
}
~~~

일반적인 분석기로 mary와 bailey가 연속된 위치의 두 용어로 생성되었다면 기본 구문 검색은 해당 순서와 위치 관계를 만족하는 문서를 찾는다.

| 예시 문서 값 | 기본 match | 기본 match_phrase |
| --- | --- | --- |
| Mary Bailey | 일치 가능 | 일치 가능 |
| Bailey Mary | 일치 가능 | 보통 불일치 |
| Mary Ann Bailey | 일치 가능 | 보통 불일치 |
| Phil Bailey | 일치 가능 | 불일치 |

위 표는 일반적인 단어 분석과 위치 정보가 유지된다는 가정에서 원본 노트의 비교를 정리한 것이다. 실제 검색 응답으로 확인한 결과표는 아니다.

### slop으로 위치 조건 조정

`slop`은 구문을 구성하는 용어의 위치 차이에 허용할 정도를 지정하는 옵션이다. 7.10.1과 현행 공식 문서에서 기본값은 0이며, 인접한 두 용어의 순서를 뒤집은 경우에는 위치 이동 비용이 2라는 점을 설명한다.

| 예시 | 일반적인 토큰 위치에서 필요한 조건 |
| --- | --- |
| Mary Bailey | slop 0 |
| Mary Ann Bailey | slop 1로 일치 가능 |
| Bailey Mary | slop 2로 일치 가능 |

다음은 Mary와 Bailey 사이에 단어 하나가 놓일 수 있도록 조건을 완화한 추가 예시다. 당시 실행한 설정은 아니다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match_phrase": {
      "customer_full_name": {
        "query": "mary bailey",
        "slop": 1
      }
    }
  }
}
~~~

slop은 원문의 글자 간격을 계산하는 옵션이 아니다. 불용어 처리, 동의어, 토큰 위치 증가분 등에 따라 분석된 위치 관계가 달라질 수 있다.

### 검색 목적별 선택

| 목적 | 쿼리 방향 |
| --- | --- |
| 이름 일부만 기억하는 경우 | match |
| 이름의 주요 단어를 모두 요구 | match + AND |
| 이름이 특정 순서로 나타나는 경우 | match_phrase |
| 이름 전체 값이 동일해야 하는 경우 | keyword 필드의 term |

match_phrase도 일치하는 구문 앞뒤에 다른 단어가 있는 문서를 포함할 수 있다. 전체 이름의 정확 비교와 동일하지 않다는 점이 중요하다.

![match와 match_phrase의 토큰 위치 및 slop 0·1·2 비교](../../images/kt-cloud-bootcamp-20260626/match-phrase-positions.svg)

## 22. multi_match query와 필드 가중치

### 여러 이름 필드에서 한 번에 검색

Multi-match(멀티 매치)는 하나의 검색어에 대해 match 방식의 검색을 여러 필드로 확장하는 쿼리다. 원본 노트에는 고객 이름 관련 필드 세 개에서 mary를 검색하는 예제가 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "multi_match": {
      "query": "mary",
      "fields": [
        "customer_first_name",
        "customer_full_name",
        "customer_last_name"
      ]
    }
  }
}
~~~

| 옵션 | 의미 |
| --- | --- |
| query | 대상 필드에서 사용할 검색어 |
| fields | 검색할 필드 이름 목록 |

여러 필드를 검색한다는 것은 모든 필드가 동시에 일치해야 한다는 뜻이 아니다. 당시 예제에는 type을 지정하지 않았으며 기본 best_fields 방식에서는 어느 대상 필드든 일치할 수 있고 가장 높은 필드 점수가 중요하게 사용된다. 실제 결과 건수와 점수는 남아 있지 않다.

### 필드 이름 패턴

수업에서는 필드명을 직접 열거하는 대신 패턴으로 지정하는 방법도 다뤘다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "multi_match": {
      "query": "mary",
      "fields": [
        "customer_*_name"
      ]
    }
  }
}
~~~

customer_first_name, customer_full_name, customer_last_name 등이 이 패턴에 대응할 수 있다. 실제 확장 대상은 실행 시점의 매핑에 따라 결정되며 당시 확장 목록을 확인한 응답은 없다.

> [!WARNING]
> 필드 패턴을 지나치게 넓게 지정하면 검색 의도와 다른 필드까지 포함되거나 여러 필드·토큰에서 검색 절이 늘어날 수 있다. 숫자·날짜 등 다른 타입이 섞이면 값 해석 오류도 고려해야 한다. 운영 검색에서는 필요한 필드를 명시적으로 선택하는 방식부터 검토한다.

구버전과 현행 버전의 검색 절 제한 및 계산 방식은 동일하다고 가정하지 않는다. 필드 수, 분석 결과와 사용 중인 버전의 설정을 확인한다.

### 필드 가중치: Field Boost

특정 필드에서 일치했을 때 더 중요하게 평가하도록 가중치를 줄 수 있다. 원본 예제에서는 전체 이름 필드에 가중치 2를 지정했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "multi_match": {
      "query": "mary",
      "fields": [
        "customer_full_name^2",
        "customer_first_name",
        "customer_last_name"
      ]
    }
  }
}
~~~

| 필드 | 상대 가중치 |
| --- | ---: |
| customer_full_name | 2 |
| customer_first_name | 1 |
| customer_last_name | 1 |

`^2`는 해당 필드의 점수 기여에 가중치를 적용한다. 모든 결과 문서의 최종 _score가 정확히 두 배가 된다는 의미는 아니다. 각 필드의 기존 점수와 multi_match의 결합 방식 등이 최종 점수에 영향을 준다.

7.10.1과 현행 공식 문서에서 필드 패턴과 캐럿(^) 가중치 표기를 확인할 수 있다. 주요 검색 방식을 비교하면 다음과 같다.

| type | 기본 동작과 선택 기준 |
| --- | --- |
| best_fields | 기본값, 가장 잘 일치하는 필드의 점수 중심 |
| most_fields | 여러 필드의 일치 점수 결합 |
| cross_fields | 같은 분석기를 사용하는 필드들을 묶어 용어 중심 검색 |
| phrase | 각 대상 필드에서 구문 검색 |

best_fields에서는 tie_breaker를 설정하면 다른 일치 필드의 점수 일부도 합산할 수 있다. best_fields나 most_fields에서 AND 조건을 적용할 때에는 일반적으로 필드별로 조건을 구성한다. 이름과 성이 서로 다른 필드에 있다면 두 단어가 각각의 필드에 일치한다고 해서 반드시 검색되는 것은 아니다.

원래 실습에는 type과 tie_breaker를 따로 지정한 기록이 없으므로 이 내용은 현재 검색 설계를 위한 보완이다.

### 쇼핑몰 검색으로 확장한 예시

원본 노트에서는 여러 필드에서 nike를 검색하는 상황으로 개념을 확장했다.

~~~http
GET products/_search
{
  "query": {
    "multi_match": {
      "query": "nike",
      "fields": [
        "product_name",
        "brand",
        "description",
        "category"
      ]
    }
  }
}
~~~

다음은 검색 대상 필드의 중요도를 다르게 설정한 수업 설명 예제다.

~~~http
GET products/_search
{
  "query": {
    "multi_match": {
      "query": "겨울 티셔츠",
      "fields": [
        "product_name^3",
        "brand^2",
        "description"
      ]
    }
  }
}
~~~

| 필드 | 상대 가중치 |
| --- | ---: |
| product_name | 3 |
| brand | 2 |
| description | 1 |

products는 설명용 인덱스 이름이며 실제로 생성하거나 위 요청을 실행한 결과는 확인되지 않았다. 브랜드와 카테고리가 정확 비교용 keyword라면 전문 검색과 동작이 다를 수 있다. 가중치를 높여도 색인된 값과 검색 조건이 일치하지 않는 문서가 검색되는 것은 아니다.

검색창에서 자유롭게 입력하는 검색 대상과 정확한 브랜드·카테고리 선택 조건을 분리하는 것도 적절한 설계 방향이다.

### 가중치가 실제 품질을 개선하는지 확인

가중치는 검색 결과의 우선순위를 조정하는 도구다. 높은 숫자를 지정하는 것만으로 검색 품질이 개선됐다고 판단할 수는 없다.

운영에서는 대표 검색어와 기대하는 결과를 먼저 정의한 뒤 동일한 데이터와 매핑에서 가중치만 바꿔 비교한다. 실제 상위 결과, 점수와 응답 시간을 확인하고 필요하면 Explain API 등으로 문서가 왜 일치했는지 조사한다. 당일 실습의 가중치 변경 전후 점수나 순위 비교 자료는 보존되지 않았다.

이번 전문 검색 구간에서는 단일 필드의 단어 검색부터 구문 검색, 여러 필드 검색과 관련도 조정까지 살펴봤다. 검색어의 의미를 분석하는 조건과 정확한 값 또는 범위를 비교하는 조건을 구분하는 것이 다음 쿼리를 이해하는 바탕이 된다.

## 23. term과 terms: 정확한 값 검색

앞 절에서는 분석된 문자열을 여러 방식으로 검색했다. 이번에는 이름 전체, 요일, 성별처럼 정해진 값을 조건으로 검색하는 용어 수준 쿼리(Term Level Query)를 비교했다.

### 전문 검색과 용어 수준 검색

| 구분 | 전문 검색 | 용어 수준 검색 |
| --- | --- | --- |
| 대표 쿼리 | match, match_phrase, multi_match | term, terms, range |
| 주 사용 필드 | text | keyword, 숫자, date, IP |
| 검색어 처리 | 필드 분석기를 통한 전문 검색 | 색인된 용어 또는 타입별 값 비교 |
| 주요 목적 | 관련도 검색 | 정확값 또는 범위 조건 |

용어 수준 검색에서 일반적인 text 분석처럼 검색어를 여러 단어로 나누지는 않는다. 다만 keyword 필드의 Normalizer(노멀라이저)는 term 검색에도 적용될 수 있고, 숫자나 날짜 값은 해당 필드 타입의 해석 규칙을 따른다. 원본에 기록된 'Analyzer를 거치지 않는다'는 설명은 전문 검색 방식과의 차이로 이해한다.

### term: 이름 전체의 정확 비교

수업에서는 샘플 ecommerce 인덱스의 전체 이름 하위 필드에서 Mary Bailey를 찾는 예제를 다뤘다. 실행 위치는 Kibana Dev Tools이며 해당 인덱스의 조회 권한이 필요하다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "term": {
      "customer_full_name.keyword": "Mary Bailey"
    }
  }
}
~~~

19절에서 확인한 매핑 예시에서는 `customer_full_name.keyword`가 전체 이름을 비교하기 위한 keyword 타입이다. 값이 정상적으로 색인되어 있고 별도 정규화가 없다면 입력한 전체 이름과 일치하는 문서가 검색된다.

다음은 잘못된 필드 선택을 설명하기 위한 원본 예제다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "term": {
      "customer_first_name.keyword": "Mary Bailey"
    }
  }
}
~~~

| 필드와 검색값 | 해석 |
| --- | --- |
| customer_full_name.keyword / Mary Bailey | 전체 이름과 정확 비교 |
| customer_first_name.keyword / Mary Bailey | 이름 부분에 전체 이름을 넣은 조건 |
| customer_first_name.keyword / Mary | 해당 하위 필드가 존재할 경우 이름 부분 정확 비교 |

이름 부분에 Mary만 들어 있다면 Mary Bailey를 검색해도 결과가 나오지 않는다. 또한 원본에는 first_name의 전체 매핑이나 해당 하위 필드의 존재를 증명하는 응답이 없으므로, 단순 값 불일치인지 필드 자체가 없는지도 확인해야 한다. 이 예제들의 실제 반환 건수는 남아 있지 않다.

### terms: 여러 후보 중 하나와 일치

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "terms": {
      "day_of_week": [
        "Thursday",
        "Friday"
      ]
    }
  }
}
~~~

이 요청은 day_of_week에 Thursday 또는 Friday라는 정확한 값이 포함된 문서를 찾는 예시다.

원본 노트의 SQL 비유는 다음과 같다.

~~~sql
WHERE day_of_week IN ('Thursday', 'Friday')
~~~

| 쿼리 | 의미 |
| --- | --- |
| term | 하나의 값과 일치 |
| terms | 같은 필드의 여러 후보 중 하나 이상 일치 |

terms는 여러 필드에 대해 전문 검색을 수행하는 multi_match와 다르다. 배열 필드라면 원소 하나라도 후보 값과 일치할 수 있다. 모든 후보를 반드시 포함하는 조건과도 다르다.

7.10.1과 현행 공식 문서는 terms에 기본적으로 최대 65,536개 용어 제한이 있으며 `index.max_terms_count`로 설정할 수 있다고 설명한다. 대규모 후보를 전달할 때에는 한도를 높이기 전에 쿼리 비용과 데이터 모델을 검토한다.

### 대소문자와 정규화

원본 노트에서는 성별 값이 MALE로 저장되어 있다면 male 검색과 다를 수 있다는 점을 강조했다. 일반적인 별도 정규화 없는 keyword 값이라면 Mary, mary, MARY는 서로 다른 검색값이다.

7.10.1의 term 문서에도 `case_insensitive` 옵션이 존재한다. 기본값은 false이며 true로 설정하면 ASCII 대소문자를 구분하지 않는 일치가 가능하다. 이 옵션은 모든 언어의 문자열 차이를 통합하거나 terms에도 동일하게 적용되는 기능은 아니다.

다음은 공식 옵션을 활용한 추가 복습 예시다. 당시 수행한 검색 결과는 아니다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "term": {
      "customer_gender": {
        "value": "male",
        "case_insensitive": true
      }
    }
  }
}
~~~

운영에서는 입력값의 표준화와 정확 비교 정책을 먼저 결정한다. 필드에 Normalizer가 설정되어 있다면 색인과 term 검색에도 그 정규화가 적용될 수 있다. 단순히 keyword라는 타입만 보고 대소문자가 반드시 구분된다고 단정하지 않는다.

## 24. range query: 숫자·날짜·IP 범위

### 범위의 양 끝을 표현하기

Range Query(레인지 쿼리)는 필드의 값이 특정 범위 안에 있는 문서를 찾는다. 범위 조건에서 경계값의 포함 여부를 명확히 해야 한다.

| 옵션 | 영문 의미 | 경계 |
| --- | --- | --- |
| gt | greater than | 초과 |
| gte | greater than or equal to | 이상 |
| lt | less than | 미만 |
| lte | less than or equal to | 이하 |

예를 들어 가격이 30 이상 50 미만이면 30은 포함되고 50은 제외된다. 날짜 범위에서도 시작은 포함하고 끝은 제외하는 반개구간을 사용하면 연속된 기간을 중복 없이 나누기 편하다.

### 날짜 검색 실습 예시

이날 노트에서는 항공편 샘플 인덱스의 timestamp를 기준으로 날짜 범위를 작성했다.

~~~http
GET kibana_sample_data_flights/_search
{
  "query": {
    "range": {
      "timestamp": {
        "gte": "now-1M"
      }
    }
  }
}
~~~

`now-1M`은 쿼리 실행 시점에서 달력 기준 한 달을 뺀 날짜다. 이 요청에는 상한이 없으므로 미래 날짜의 문서도 조건을 만족할 수 있다. 현재 시각까지의 최근 한 달만 조회하려면 상한도 설정해야 한다. 대문자 M은 월, 소문자 m은 분을 뜻하므로 구분한다.

고정된 날짜를 사용하는 원본 예제도 있다.

~~~http
GET kibana_sample_data_flights/_search
{
  "query": {
    "range": {
      "timestamp": {
        "gte": "2022-11-22",
        "lt": "2022-11-25"
      }
    }
  }
}
~~~

수업의 의도는 2022년 11월 22일 이상 25일 미만의 데이터를 조회하는 것이다. 실제 날짜 파싱에는 필드의 date format, 시간대, 생략한 날짜 구성요소의 처리 방식이 영향을 준다. 이 날짜에 샘플 데이터가 존재했는지와 실제 검색 건수는 기록되지 않았다.

현재 운영에서 업무 시간대가 한국이라면 날짜와 시간대 경계를 다음처럼 명확히 표현할 수 있다. 아래는 기존 예제의 실행 결과가 아니라 날짜 해석의 불확실성을 줄이기 위한 보완 예시다.

~~~http
GET kibana_sample_data_flights/_search
{
  "query": {
    "range": {
      "timestamp": {
        "gte": "2022-11-22T00:00:00+09:00",
        "lt": "2022-11-25T00:00:00+09:00"
      }
    }
  }
}
~~~

위 형식은 해당 필드의 날짜 매핑이 이 입력을 허용한다는 전제다. `time_zone` 옵션도 시간대가 없는 날짜를 UTC 기준으로 해석하는 데 사용할 수 있다. 다만 now 자체는 UTC 기준 현재 시각이며 time_zone이 그 시각을 변경하지 않는다. 날짜 단위로 반올림하는 date math에서는 시간대가 경계 계산에 영향을 줄 수 있다.

### 로그의 상대 시간 검색

원본 노트의 최근 7일 및 최근 1시간 예제다.

~~~http
GET logs/_search
{
  "query": {
    "range": {
      "@timestamp": {
        "gte": "now-7d"
      }
    }
  }
}
~~~

~~~http
GET logs/_search
{
  "query": {
    "range": {
      "@timestamp": {
        "gte": "now-1h"
      }
    }
  }
}
~~~

| 날짜 표현 | 의미 |
| --- | --- |
| now-7d | 실행 시점에서 7일 전 |
| now-1h | 실행 시점에서 1시간 전 |
| now-1M | 실행 시점에서 달력 기준 1개월 전 |

위 요청도 하한만 설정한 예제다. 지금까지의 이벤트만 필요하다면 `lte: "now"` 또는 의도에 맞는 상한을 추가한다. logs는 수업에서 개념을 설명하기 위한 인덱스 이름으로, 실제 로그 인덱스 생성 및 실행 결과는 확인되지 않았다.

상대 시간 조건은 실행 시점에 따라 결과가 달라진다. 과거 장애를 재현하거나 검색 건수를 비교할 때에는 실제 시작·종료 시각을 고정하고 데이터 범위와 시간대를 기록하는 편이 적절하다.

### 숫자 범위

상품 가격이 30 이상이고 50 미만인 문서를 찾는 수업 예제다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "range": {
      "products.price": {
        "gte": 30,
        "lt": 50
      }
    }
  }
}
~~~

이후 bool.filter에서도 같은 가격 조건을 사용했다. 상품 가격 필드가 숫자 타입이라는 전제에서 해석하며, 이 단독 range 요청의 결과 건수는 남아 있지 않다. 25절의 약 1,523건은 별도로 기록된 filter 요청의 결과다.

HTTP 상태 코드에 대한 원본 예제도 있다.

~~~http
GET logs/_search
{
  "query": {
    "range": {
      "status_code": {
        "gte": 500
      }
    }
  }
}
~~~

일반적인 HTTP 상태 코드 데이터에서 서버 오류 계열을 좁히는 예시다. 원본 쿼리는 상한 없이 500 이상을 조회한다. 실제로 5xx만을 제한하려면 600 미만 조건도 고려해야 한다.

### 필드 타입과 범위 비교

| 타입 | 사용 예 |
| --- | --- |
| 숫자 | 가격, 나이, 상태 코드, 응답 시간 |
| date | 주문일, 로그 발생 시각 |
| ip | 주소 범위 |

문자열의 range 검색 자체가 불가능한 것은 아니다. 다만 문자 정렬 순서는 수치 크기와 다를 수 있으며, 7.10.1 및 현행 공식 문서에는 `search.allow_expensive_queries`가 false인 경우 text·keyword의 range 검색이 제한된다고 설명한다. 범위 비교가 필요한 값은 의미에 맞는 타입으로 매핑하는 것이 적절하다.

## 25. bool query: 필수 조건과 제외 조건, 필터

### 여러 쿼리를 조합하는 구조

Bool Query(불 쿼리)는 여러 검색 쿼리를 논리적으로 결합하는 대표적인 Compound Query다. 각 절이 필수인지, 제외 조건인지, 점수에 기여하는지를 나눠서 지정한다.

| 절 | 검색 결과에 적용되는 조건 | 점수 기여 |
| --- | --- | --- |
| must | 모든 지정 조건을 만족 | 내부 쿼리에 따라 기여 |
| filter | 모든 지정 조건을 만족 | 해당 절은 기여하지 않음 |
| must_not | 지정 조건에 일치하는 문서를 제외 | 해당 절은 기여하지 않음 |
| should | 기본값 및 minimum_should_match에 따라 일치 요구 | 일치한 절은 기여 가능 |

must와 filter 모두 필수 조건을 표현할 수 있다는 점이 중요하다. 차이는 관련도 점수에 기여할 필요가 있는가에 있다. should의 필수 여부는 26절에서 구체적으로 비교한다.

### must 조건 두 개를 사용한 검색

당시 첫 이름 필드에서 mary를 검색하면서 일요일 주문만 찾는 요청을 작성했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "must": [
        {
          "match": {
            "customer_first_name": "mary"
          }
        },
        {
          "term": {
            "day_of_week": "Sunday"
          }
        }
      ]
    }
  }
}
~~~

| 조건 | 의미 |
| --- | --- |
| match / customer_first_name | mary와 관련된 이름 검색 |
| term / day_of_week | Sunday와 정확히 일치 |
| bool.must | 두 조건 모두 충족 |

**기록된 결과:** 약 15건으로 확인했다고 메인 노트에 남아 있다. 원시 hits 응답, 정확한 건수 관계 값, 문서별 점수와 실행 시간은 보존되지 않았다.

원본은 이를 SQL의 LIKE와 AND로 비유했다. AND의 논리 관계를 이해하기에는 유용하지만 match는 SQL LIKE의 부분 문자열 비교와 동일하지 않다. 분석된 용어를 기준으로 검색하기 때문에 예를 들어 mary가 단어 일부에 포함되었다는 이유만으로 검색되지는 않을 수 있다.

### must 조건 하나만 사용한 검색

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "must": {
        "match": {
          "customer_full_name": "mary"
        }
      }
    }
  }
}
~~~

**기록된 결과:** 전체 이름에서 mary를 검색한 결과는 약 154건이다. must 안에 하나의 쿼리 객체만 넣는 문법도 가능하며, 이 경우 별도의 조건 조합이 필요 없다면 단순 match로 표현할 수도 있다.

약 15건과 약 154건은 서로 다른 요청의 결과다. 첫 번째는 customer_first_name에 Sunday 조건이 추가된 요청이고, 두 번째는 customer_full_name에 대한 요청이다. 필드와 조건이 모두 다르므로 Sunday 필터만 적용해서 정확히 139건이 줄었다고 해석하지 않는다.

### must_not: 특정 조건 제외

원본 노트에는 전체 이름에서 mary를 찾되 월요일인 문서를 제외하는 예제가 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "must": {
        "match": {
          "customer_full_name": "mary"
        }
      },
      "must_not": {
        "term": {
          "day_of_week": "Monday"
        }
      }
    }
  }
}
~~~

검색 대상으로 포함되려면 must 조건을 충족하면서 Monday라는 term 조건에는 일치하지 않아야 한다. must_not은 제외 조건이며 자체 점수를 더하지 않는다.

요일 필드가 없는 문서도 Monday와 일치하지 않을 수 있다는 점을 고려한다. 필드의 존재가 필수라면 별도 존재 조건이 필요하다. 원본에는 이 요청의 실제 건수가 남아 있지 않다.

### filter: 가격 조건만 확인

상품 가격 범위를 관련도 점수와 무관한 필수 조건으로 지정한 당시 요청이다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": {
        "range": {
          "products.price": {
            "gte": 30,
            "lt": 50
          }
        }
      }
    }
  }
}
~~~

**기록된 결과:** 약 1,523건으로 확인했다고 메인 노트에 남아 있다. 이 숫자는 전체 주문 문서의 가격 합계나 상품 원소의 개수라는 뜻이 아니라 당시 검색 결과의 기록이다. 실제 응답과 products의 전체 매핑이 없으므로 정확한 반환 구조나 집계 단위까지 확정하지 않는다.

위 요청처럼 filter만 있는 bool에서는 일반적으로 점수가 0이다. 다른 must·should 조건이 있으면 해당 조건에서 계산한 점수는 남을 수 있다. 5절에서 다룬 Query Context와 Filter Context의 차이를 여기서 실제 쿼리 구성에 적용했다.

| filter에 적합한 조건 | 이유 |
| --- | --- |
| 가격, 날짜, HTTP 상태 코드 범위 | 범위 충족 여부 필요 |
| 브랜드, 요일, 성별, 국가 코드 | 정확 조건 충족 여부 필요 |
| 서버명, 로그 레벨, 상태값 | 운영 데이터 분류 조건 |

Filter Context는 불필요한 점수 계산을 피하고 일부 조건의 캐시 활용 가능성을 제공한다. 모든 필터가 캐시되거나 반드시 성능이 향상된다는 의미는 아니다. 당시에는 must와 filter의 성능 차이를 계측한 기록이 없다.

### 당시 결과 기록 정리

| 원본 요청 | 기록된 결과 | 확인되지 않은 사항 |
| --- | ---: | --- |
| first_name mary + Sunday, must | 약 15건 | 전체 응답·정확 건수 |
| full_name mary, must | 약 154건 | 전체 응답·점수 |
| products.price 30 이상 50 미만, filter | 약 1,523건 | 전체 응답·상품 배열 매핑 |

세 수치는 당일 메인 노트의 관찰 기록을 보존한 것이다. 동일 데이터와 매핑을 재현해 다시 측정한 결과는 아니다.

## 26. should와 minimum_should_match

### 필수 조건이 이미 있는 경우

수업에서 특히 중요하게 다룬 것은 must에 should를 추가하더라도 should가 항상 필수 조건이 되지는 않는다는 점이었다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "must": {
        "match": {
          "customer_full_name": "mary"
        }
      },
      "should": {
        "term": {
          "day_of_week": "Monday"
        }
      }
    }
  }
}
~~~

이 예제의 의도는 전체 이름에서 mary를 검색하고, 그중 Monday에 해당하는 문서의 관련도 점수에 추가적인 가중 효과를 주는 것이다.

7.10.1과 현행 공식 bool 문서는 should가 하나 이상 있으면서 같은 bool에 must와 filter가 모두 없을 때 기본 minimum_should_match가 1이고, 그 외에는 0이라고 설명한다.

| 문서 조건 | must + 선택적 should의 결과 |
| --- | --- |
| mary 일치, Monday 일치 | 포함, should 점수 기여 가능 |
| mary 일치, Monday 불일치 | 포함 |
| mary 불일치, Monday 일치 | 제외 |

원본은 이전 mary 검색의 약 154건이 유지될 수 있다고 설명한다. 같은 데이터, 같은 필수 조건, 별도의 점수 하한 등이 없다는 전제에서 검색 대상의 범위는 유지될 수 있다. 그러나 should 추가 후 실제로 154건이 다시 측정되었다는 기록은 없다. Monday 문서의 정확한 순위도 확정하지 않는다.

### should 조건만 사용하는 경우

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "should": [
        {
          "term": {
            "day_of_week": "Monday"
          }
        },
        {
          "term": {
            "day_of_week": "Tuesday"
          }
        }
      ]
    }
  }
}
~~~

여기에는 must와 filter가 없다. 기본적으로 두 should 중 최소 한 조건이 충족되어야 한다. 따라서 Monday 또는 Tuesday인 문서가 검색 대상이 된다. 이 요청의 실제 반환 건수는 확인되지 않았다.

### minimum_should_match로 필수 개수 지정

수업에서는 다음과 같이 월요일 또는 FEMALE 조건 중 최소 하나를 만족하도록 지정하는 예제를 정리했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "should": [
        {
          "term": {
            "day_of_week": "Monday"
          }
        },
        {
          "term": {
            "customer_gender": "FEMALE"
          }
        }
      ],
      "minimum_should_match": 1
    }
  }
}
~~~

`minimum_should_match: 1`은 해당 bool에 있는 should 절 중 최소 하나를 충족해야 한다는 의미다. 여기서는 두 조건을 모두 만족해도 결과에 포함된다.

| 같은 bool의 구성 | minimum_should_match 기본값 | should의 의미 |
| --- | ---: | --- |
| should 있음, must·filter 없음 | 1 | 최소 하나 일치 필요 |
| should와 must 또는 filter 함께 있음 | 0 | 기본적으로 점수 가산 조건 |
| 명시적으로 1 지정 | 1 | 최소 한 should 절을 필수로 요구 |

이 표는 동일한 bool 수준에서의 조건이다. 중첩된 bool은 각각 자신의 조건을 해석한다. must_not이 있다고 해서 필수 양의 조건이 있는 경우와 동일하게 취급하지 않는다.

다음은 앞의 Mary와 Monday 요청에서 Monday까지 필수로 만들기 위한 추가 비교 예시다. 원본 수업에서 실행 후 결과를 확인한 요청은 아니다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "must": {
        "match": {
          "customer_full_name": "mary"
        }
      },
      "should": {
        "term": {
          "day_of_week": "Monday"
        }
      },
      "minimum_should_match": 1
    }
  }
}
~~~

이 경우 두 조건을 모두 만족해야 한다. Monday의 관련도 점수가 필요하지 않다면 should와 minimum_should_match를 조합하기보다 Monday를 filter에 두는 것이 검색 의도를 명확하게 표현할 수 있다.

공식 minimum_should_match 문서에는 고정 개수뿐 아니라 비율 및 조건부 표현도 설명되어 있다. 이날은 기본값과 정수 1의 의미를 중심으로 이해했으며 복잡한 비율 설정의 실제 검증은 하지 않았다.

![같은 bool의 must·filter 유무에 따른 should 기본값과 명시적 minimum_should_match 비교](../../images/kt-cloud-bootcamp-20260626/bool-should-minimum.svg)

## 27. 전문 검색과 정확 조건을 조합하는 방법

### 쇼핑몰 검색 예제

수업에서는 상품명에 대한 전문 검색과 브랜드·가격 필터를 결합하는 요청을 설명했다.

~~~http
GET products/_search
{
  "query": {
    "bool": {
      "must": {
        "match": {
          "product_name": "겨울 티셔츠"
        }
      },
      "filter": [
        {
          "term": {
            "brand": "나이키"
          }
        },
        {
          "range": {
            "price": {
              "gte": 30000,
              "lt": 50000
            }
          }
        }
      ]
    }
  }
}
~~~

| 요구 조건 | 구현 |
| --- | --- |
| 겨울 티셔츠와 관련된 상품 | must + match |
| 브랜드가 나이키 | filter + term |
| 가격이 30,000 이상 50,000 미만 | filter + range |

상품명에서 검색된 관련도를 기준으로 결과를 정렬하면서 브랜드와 가격을 필수로 제한하는 구성이다. 기본 match는 분석된 검색어의 일부만으로도 일치할 수 있으므로 두 검색 개념이 모두 필요하다면 검색 조건의 엄격도를 별도로 검토한다.

products는 원본 설명용 인덱스 이름이며 실제 매핑·인덱스 생성·검색 결과는 확인되지 않았다. 위 요청을 운영 검색에 적용하려면 필드의 존재, 타입, 분석 설정과 가격 단위를 먼저 확인한다.

### ecommerce 샘플의 복합 조건

원본 노트에는 고객 이름에서 mary를 검색하고 요일과 상품 가격을 제한하는 요청도 남아 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "must": {
        "match": {
          "customer_full_name": "mary"
        }
      },
      "filter": [
        {
          "term": {
            "day_of_week": "Monday"
          }
        },
        {
          "range": {
            "products.price": {
              "gte": 30,
              "lt": 50
            }
          }
        }
      ]
    }
  }
}
~~~

이 쿼리는 고객 이름의 전문 검색 결과 중 Monday와 상품 가격 조건에 맞는 문서를 찾으려는 예제다. Monday를 filter에 넣었으므로 앞 절의 선택적인 should와는 달리 필수 조건으로 동작한다. 정확한 반환 건수와 점수는 확인되지 않았다.

### 상품 객체 배열에 관한 주의점

원본에는 products.price의 range 검색이 있지만 products 전체의 매핑 응답은 없다. 따라서 배열 내부의 값들이 어떻게 색인되어 있는지 별도로 확인해야 한다.

현재 공식 문서와 7.10.1 문서에서는 일반 object 배열과 nested 배열의 검색 의미를 구분한다. 예를 들어 하나의 주문에 다음과 같은 상품들이 들어 있다고 가정해 보자.

| 상품 | 브랜드 | 가격 |
| --- | --- | ---: |
| 상품 A | 나이키 | 80 |
| 상품 B | 다른 브랜드 | 40 |

일반 object 배열에서는 하위 필드의 값들이 펼쳐져 색인될 수 있다. 이 경우 브랜드 나이키와 가격 30 이상 50 미만을 각각 요구하더라도 서로 다른 상품의 값이 조합되어 주문 문서가 일치할 수 있다.

같은 상품 원소 안에서 브랜드와 가격을 동시에 충족해야 한다면 실제 필드가 nested로 매핑되어 있는지 확인하고 같은 nested 경로 안에서 조건을 조합하는 설계를 검토한다. nested 쿼리가 원소에 일치하면 상위 문서가 반환되는 것이 일반적인 동작이다. 기존 object 필드에 nested 쿼리만 추가해서 객체별 관계가 복원되는 것은 아니다.

위 표와 설명은 배열 매핑의 중요성을 보여주는 운영 보완 예시다. 샘플 ecommerce의 products가 실제로 어느 방식으로 구성되어 있는지는 당일 기록으로 확정할 수 없다.

### 쿼리 선택 기준

| 검색 요구 | 필드와 쿼리 |
| --- | --- |
| 분석된 단어 검색 | text + match |
| 분석된 구문 검색 | text + match_phrase |
| 여러 검색 필드 비교 | multi_match |
| 값 하나 또는 후보 여러 개 | keyword 등 + term 또는 terms |
| 숫자·날짜·IP 범위 | 해당 타입 + range |
| 전문 검색과 필수 조건 결합 | bool.must + bool.filter |
| 관련도 가산·제외 조건 | should·must_not |

점수가 필요한지 여부는 쿼리 이름만으로 판단하지 않는다. filter 또는 must_not 내부의 쿼리는 점수에 기여하지 않지만 외부의 관련도 조건에서 계산된 점수는 존재할 수 있다.

### 예상보다 결과가 많거나 적을 때

검색 요청이 정상적으로 처리되더라도 검색 의도와 다른 결과가 나올 수 있다. 이번 수업의 코멘트 과다 매칭과 should 조건을 예로 들어 다음과 같이 점검할 수 있다.

| 증상 | 우선 확인할 사항 |
| --- | --- |
| 검색 결과가 너무 많음 | match OR, should 기본값, 필요한 필터 누락 |
| 검색 결과가 0건 | 인덱스·필드 존재, 타입, 정확값, 분석 결과, 날짜 범위 |
| bool 결과가 예상과 다름 | 같은 bool 수준의 필수 조건, minimum_should_match, 제외 조건 |
| 가격·브랜드 조합이 의도와 다름 | 배열 매핑과 동일 원소 조건 여부 |
| 검색 오류 발생 | JSON 배열·객체 구조, 쿼리 옵션, 필드 타입 및 오류 응답 |

실제 검색 결과를 비교할 때에는 반환된 배열의 길이와 전체 일치 문서 수를 구분해야 한다. Search API의 `hits.total.value`와 `hits.total.relation`을 함께 확인한다. relation이 eq이면 정확한 건수, gte이면 최소 건수를 나타낸다.

다음은 앞의 이름 검색을 기준으로 정확한 총 건수를 확인하기 위한 추가 점검 예시다. 해당 인덱스의 조회 권한과 실행 비용을 확인하고 사용한다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "track_total_hits": true,
  "query": {
    "bool": {
      "must": {
        "match": {
          "customer_full_name": "mary"
        }
      }
    }
  }
}
~~~

size가 0이므로 문서 본문 반환을 생략하고 총 일치 건수를 확인하는 요청이다. track_total_hits를 true로 설정하면 정확한 건수 계산을 요구하지만 데이터 규모에 따라 비용이 늘어날 수 있다. 응답의 timed_out, 샤드 실패 여부도 함께 확인한다. 이 추가 요청은 이날의 154건을 실제로 다시 측정한 증거가 아니다.

원본의 검색 결과를 검증하거나 재현하려면 당시 매핑, 데이터, 쿼리, 실행 시각 및 응답이 필요하다. 이번 학습에서는 전문 검색과 정확 조건을 조합하고 결과의 의미를 해석하는 방법을 중심으로 이해했다.

![object 배열의 서로 다른 상품 값 조합과 nested 배열의 동일 원소 조건 비교](../../images/kt-cloud-bootcamp-20260626/object-nested-array.svg)

## 28. Query DSL 퀴즈 10문제 풀이 후보

금요일 수업 마지막에는 샘플 ecommerce 인덱스를 대상으로 검색 쿼리를 작성하는 숙제가 주어졌다. 강사님과 함께 정답을 확인하는 일정은 다음 주 월요일인 6월 29일로 예정되어 있었다.

> [!NOTE]
> 아래 내용은 이날 받은 문제와 복습 노트에 작성된 풀이 후보다. 강사가 확정한 정답이나 실제 검색을 완료한 결과가 아니다. 필드 경로와 타입, 데이터 값, 객체 배열 매핑을 확인한 뒤 실행할 수 있다.

공통 실행 위치는 Kibana Dev Tools다. 샘플 인덱스가 존재하고 조회 권한이 있어야 한다. 먼저 매핑을 확인한다.

~~~http
GET kibana_sample_data_ecommerce/_mapping
~~~

### 문제 1~5: 이름·금액·상품명·국가·날짜

#### 문제 1. 고객 이름이 Eddie(full_name)인 주문

전체 이름에 Eddie라는 이름이 포함된 문서를 찾는 의도라면 다음 match 쿼리가 후보가 된다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match": {
      "customer_full_name": "Eddie"
    }
  }
}
~~~

이름이 여러 단어로 구성되어 있어도 분석된 Eddie 용어가 일치할 수 있다. 예를 들어 Eddie Smith라는 값은 검색 가능성을 설명하는 예시이지 실제 주문 데이터에 존재한다고 확인한 이름은 아니다.

전체 이름 값 자체가 정확히 Eddie여야 한다면 다음 대안을 고려한다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "term": {
      "customer_full_name.keyword": "Eddie"
    }
  }
}
~~~

두 요청의 검색 의미가 다르다. 문제에 full_name이 지정되어 있으므로 customer_first_name으로 임의 변경하지 않는다. 정확 비교용 하위 필드가 실제 존재하는지 확인한다.

#### 문제 2. 성별 MALE이고 주문 총 금액이 30 이상인 주문

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "customer_gender": "MALE"
          }
        },
        {
          "range": {
            "taxful_total_price": {
              "gte": 30
            }
          }
        }
      ]
    }
  }
}
~~~

성별은 term, 금액은 range로 표현했다. 두 조건은 필수이고 관련도 점수가 필요 없으므로 bool.filter로 묶었다. 30은 포함되는 경계다. 주문 총 금액과 개별 상품의 가격을 혼동하지 않는다.

#### 문제 3. Basic T-shirt 상품을 포함한 주문

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match_phrase": {
      "products.product_name": "Basic T-shirt"
    }
  }
}
~~~

상품명 내 분석된 구문을 찾으려는 의도에는 match_phrase가 적합한 후보가 된다. 하이픈을 포함한 원문 문자열 전체가 정확히 같아야 한다는 뜻은 아니다.

상품명 전체의 정확 비교를 요구하고 keyword 하위 필드가 존재한다면 다음 대안도 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "term": {
      "products.product_name.keyword": "Basic T-shirt"
    }
  }
}
~~~

products가 nested 타입인 환경에서는 해당 경로의 nested 쿼리로 감싸야 한다. 현재 기록으로는 실제 배열 매핑이나 상품의 존재를 확정할 수 없다.

#### 문제 4. 국가 코드가 US인 주문

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "geoip.country_iso_code": "US"
          }
        }
      ]
    }
  }
}
~~~

국가 코드는 정확 비교 대상이다. geoip.country_iso_code는 원본 노트의 후보 필드이며, customer_country 또는 country_iso_code 등 다른 경로가 존재할 가능성도 기록되어 있다.

실제 데이터의 국가 코드가 고객의 국가인지 접속 IP에서 추정한 국가인지도 검색 목적에 따라 구분한다. 확인되지 않은 필드에 쿼리를 실행해 0건이 나왔다고 해당 국가 주문이 없다고 판단하지 않는다.

#### 문제 5. 주문일(order_date)이 2026년 6월 15일 이후인 주문

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "range": {
            "order_date": {
              "gte": "2026-06-15"
            }
          }
        }
      ]
    }
  }
}
~~~

원본 풀이 후보는 gte로 6월 15일을 포함하는 해석을 선택했다. 문제에서 '이후'가 해당 날짜를 포함하는지, 그날이 끝난 다음부터를 뜻하는지는 실제 채점 기준을 확인해야 한다.

또한 날짜만 지정한 문자열은 매핑의 날짜 형식과 생략된 시간 구성요소에 영향을 받는다. 한국 업무일을 기준으로 정확한 날짜 경계를 표현한다면 해당 필드가 허용하는 형식으로 2026-06-15T00:00:00+09:00과 같은 명시적 시각을 사용한다. 15일 전체를 제외한다면 16일 00시부터의 경계를 검토한다. 원래 숙제 요청은 변경하지 않았다.

원본 노트에는 실제 날짜를 살펴보기 위한 다음 조회 예제도 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "_source": [
    "order_date"
  ],
  "size": 5
}
~~~

이는 날짜 일부를 확인하는 표본 조회다. 다섯 문서만으로 데이터의 전체 날짜 범위를 확정할 수는 없다. 29절에서 최솟값·최댓값을 확인하는 방법과 구분한다.

### 문제 6~10: 카테고리·제조사·상품·제품 수·요일

#### 문제 6. 카테고리가 Men's Clothing인 주문

원본은 문서 루트의 category와 상품 객체 내부의 products.category를 각각 후보로 제시했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "category.keyword": "Men's Clothing"
          }
        }
      ]
    }
  }
}
~~~

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "products.category.keyword": "Men's Clothing"
          }
        }
      ]
    }
  }
}
~~~

category 자체가 keyword라면 하위 필드 없이 직접 비교하는 대안도 가능하다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "category": "Men's Clothing"
          }
        }
      ]
    }
  }
}
~~~

세 요청은 동시에 실행해 결과를 합치라는 의미가 아니다. 실제 매핑과 문제의 검색 단위를 확인해 적합한 경로 하나를 선택한다. 필드 자체가 keyword인지, text에 keyword 하위 필드가 있는지에 따라 경로가 달라진다.

#### 문제 7. Oceanavigations 제조사의 제품이 포함된 주문

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "products.manufacturer.keyword": "Oceanavigations"
          }
        }
      ]
    }
  }
}
~~~

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "manufacturer.keyword": "Oceanavigations"
          }
        }
      ]
    }
  }
}
~~~

제품 내부 제조사 필드와 루트 필드의 두 후보를 원본대로 보존했다. 제조사 이름은 정확 비교 대상이므로 term과 filter를 선택했다. 어느 경로가 실제 존재하는지, keyword 하위 필드가 필요한지 확인한다. 제품 배열이 nested라면 이에 맞는 쿼리 구조가 필요하다.

#### 문제 8. Sweatshirt - grey multicolor 제품이 포함된 주문

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match_phrase": {
      "products.product_name": "Sweatshirt - grey multicolor"
    }
  }
}
~~~

상품명 구문 검색의 후보이며 단어 위치와 순서를 고려한다. 하이픈이나 대소문자까지 문자 단위로 정확히 같아야 하는 검색에는 다음 대안이 적합할 수 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "term": {
      "products.product_name.keyword": "Sweatshirt - grey multicolor"
    }
  }
}
~~~

이 경우에도 정확 비교 필드의 존재와 배열 매핑을 확인해야 한다. 두 쿼리의 실제 반환 건수는 남아 있지 않다.

#### 문제 9. 주문에 포함된 제품 수(total_unique_products)가 2인 주문

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "total_unique_products": 2
          }
        }
      ]
    }
  }
}
~~~

문제에서 지정한 수치 필드가 정확히 2인 값을 찾는 조건이다. 숫자 타입이라는 전제에서 문자열이 아닌 JSON 숫자 2를 사용했다. total_unique_products는 필드 이름상 서로 다른 제품의 수를 나타내므로 실제 업무에서는 상품 수량 합계나 배열 길이와 동일한 값인지 데이터 정의를 확인해야 한다.

원본에는 '2 이상'으로 문제 조건을 바꿨을 때의 비교 예제도 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "range": {
      "total_unique_products": {
        "gte": 2
      }
    }
  }
}
~~~

이는 2와 3 이상인 값을 모두 포함할 수 있는 별도 범위 조건이다. 정확히 2라는 원문 문제의 답안으로 대체하지 않는다.

#### 문제 10. 거래 요일이 Monday인 주문

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": [
        {
          "term": {
            "day_of_week": "Monday"
          }
        }
      ]
    }
  }
}
~~~

요일은 정해진 값에 대한 정확 조건이다. 필드 타입과 대소문자를 확인하고 관련도 점수가 필요 없는 조건으로 처리한다. 실제 요일이 다른 시간대를 기준으로 생성되었는지도 운영에서는 고려할 수 있다.

### 10문제의 판단 기준 요약

| 문제 | 요구 조건 | 풀이 후보의 중심 쿼리 |
| --- | --- | --- |
| 1 | 전체 이름 필드 Eddie 검색 | match |
| 2 | MALE 및 주문 총액 30 이상 | filter + term + range |
| 3 | Basic T-shirt 구문 | match_phrase |
| 4 | 국가 코드 US | filter + term |
| 5 | 주문일 2026-06-15 이후 | filter + range |
| 6 | Men's Clothing 카테고리 | filter + term |
| 7 | Oceanavigations 제조사 | filter + term |
| 8 | Sweatshirt - grey multicolor 구문 | match_phrase |
| 9 | total_unique_products = 2 | filter + term |
| 10 | Monday | filter + term |

위 쿼리들은 필드 타입과 검색 목적에 따라 선택한 후보이며, 10문제 모두 실제 검색 결과 및 강사 정답은 미확인 상태다.

## 29. 풀이 후보를 검증하는 방법

### 먼저 확인해야 할 필드

문제별 후보가 적절하더라도 실제 매핑과 데이터가 다르면 요청을 조정해야 한다. 당시 남은 기록은 전체 샘플 매핑의 원시 응답이 아니므로 다음 사항을 검증 조건으로 둔다.

| 대상 | 확인할 사항 |
| --- | --- |
| customer_full_name | text 분석기 및 keyword 하위 필드 |
| customer_gender, day_of_week | 정확 비교 타입과 실제 대소문자 |
| taxful_total_price | 숫자 타입 및 주문 총액의 정의 |
| products.product_name | text·keyword 여부와 제품 배열의 매핑 |
| 국가 코드 | geoip.country_iso_code 등 실제 경로와 의미 |
| order_date | date 타입, format, 시간대 및 데이터 기간 |
| category, manufacturer | 루트 또는 products 내부 경로 및 keyword 여부 |
| total_unique_products | 숫자 타입과 고유 제품 수의 정의 |

특히 .keyword는 임의로 붙이는 검색 문법이 아니라 매핑에 실제 등록된 하위 필드의 이름이다. 해당 필드가 없거나 ignore_above로 색인되지 않은 값이면 원본 문서에 문자열이 있어도 정확 검색에서 일치하지 않을 수 있다.

### 읽기 전용 검증 예시

아래 요청들은 당시 실습 결과를 복원한 것이 아니라 향후 답안 검증을 위한 추가 예시다. 매핑과 필드 존재를 먼저 확인한 뒤 샘플 인덱스에 필요한 조회 권한으로 실행한다.

날짜 범위는 order_date가 날짜 타입이고 해당 집계를 지원한다는 전제에서 다음처럼 최솟값과 최댓값을 확인할 수 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "aggs": {
    "earliest_order": {
      "min": {
        "field": "order_date"
      }
    },
    "latest_order": {
      "max": {
        "field": "order_date"
      }
    }
  }
}
~~~

이는 다음 수업의 집계 기능을 이용한 검증 방법을 미리 보여주는 예시일 뿐이다. 이날 실제 집계 실습으로 기록하지 않는다. 날짜가 없는 문서 및 집계 값이 null인 경우도 고려하고 결과의 날짜 표현을 확인한다.

문제 3의 상품명 필드가 실제 nested 경로 안의 text 필드로 확인되었다면 다음과 같이 구조를 변경할 수 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "nested": {
      "path": "products",
      "query": {
        "match_phrase": {
          "products.product_name": "Basic T-shirt"
        }
      }
    }
  }
}
~~~

일반 object 배열이라면 위 nested 쿼리를 그대로 적용할 수 없다. 여러 제품 조건을 결합할 때에는 같은 제품 원소를 요구하는지 여부까지 확인한다. nested 쿼리의 반환 대상은 일반적으로 일치한 상품 원소 그 자체가 아니라 상위 주문 문서다.

### 결과 확인과 오답 진단

1. 대상 인덱스·매핑·필드 경로를 확인한다.
2. 실제 원본 값과 분석 결과를 소량 조회해 검색 조건이 적합한지 판단한다.
3. 해당 문제의 요청을 실행해 HTTP 응답, timed_out 및 샤드 실패 여부를 확인한다.
4. hits.total의 값과 relation을 확인하고 반환된 표본 문서가 조건을 충족하는지 대조한다.
5. 필요한 경우 동일한 데이터 상태에서 대안 쿼리와 비교하고 차이의 이유를 기록한다.

| 발견한 문제 | 확인 및 대응 |
| --- | --- |
| 검색 결과 0건 | 필드가 없거나 값·날짜 범위가 일치하지 않는지 확인 |
| 결과 과다 | match OR, 구문 조건, 정확값 조건 여부 비교 |
| 일부 필드 조건만 만족 | bool의 필수 조건과 should 기본값 확인 |
| 상품 조건이 다른 원소에서 일치 | object·nested 매핑 및 동일 원소 조건 확인 |
| 결과 건수와 반환 문서 수가 다름 | size와 hits.total의 의미 구분 |

정답을 확정하려면 실제 요청·응답, 필드 매핑과 강사의 문제 해석을 함께 확인해야 한다. 공식 문서로 쿼리의 원리를 설명할 수는 있지만 당시 샘플 데이터에서 나온 실제 결과를 대신할 수는 없다.

## 30. 학습 결과와 다음 수업

### 이날 확인한 학습 흐름

전날의 인덱스와 문자열 필드 학습을 바탕으로 검색 용어가 만들어지는 과정부터 필수 조건을 조합하는 방법까지 이어서 공부했다.

| 학습 구간 | 기록에 남은 결과 또는 이해한 내용 |
| --- | --- |
| 실습용 인덱스 정리 | 삭제 요청과 이후 인덱스 목록 기록 |
| text·keyword 및 Multi Field | beautiful 검색의 2건·0건·2건 비교 |
| Nori 설치 및 분석 | 설치 목록과 한글 분석 기록, 토큰 결과는 근사 예시 |
| Custom Analyzer | 매핑과 문서 4개 입력, 겨울바지 검색에서 문서 3·4 반환 기록 |
| 한글 검색 문제 | 진상고객 검색에서 매우 친절한 고객도 포함된 현상 기록 |
| Query DSL | 필수 조건 및 가격 필터에서 약 15건·154건·1,523건 기록 |
| 숙제 | Query DSL 퀴즈 10문제와 풀이 후보 정리 |

원시 검색 응답과 정확한 점수, 전체 토큰 배열, 서비스 재시작 완료 로그는 남아 있지 않다. 개선 후보 쿼리의 실행 결과와 퀴즈 정답도 확인하지 못했다. 수업 중 배운 개념과 실제로 검증한 범위를 구분하는 것이 중요하다.

### 다시 기억할 판단 기준

| 질문 | 핵심 |
| --- | --- |
| text와 keyword의 차이는? | 분석된 전문 검색과 정확값 표현의 차이 |
| keyword 검색에도 점수가 나올 수 있는가? | 필드 타입뿐 아니라 쿼리 문맥이 결정 |
| Nori를 설치하면 모든 필드가 바뀌는가? | 아니다. 분석기와 매핑 연결이 필요 |
| match와 match_phrase의 차이는? | 용어 일치와 토큰 위치 관계의 차이 |
| should는 항상 필수인가? | 같은 bool의 필수 절과 minimum_should_match에 따라 달라짐 |
| 정확 조건을 filter에 넣는 이유는? | 조건 충족만 필요할 때 점수 기여를 제외 |

실제 검색 문제에서는 인덱스 → 필드 → 매핑 → 검색 목적 → 점수 필요 여부 → 조건 조합 순서로 판단한다. 검색 결과가 적절한지 확인하려면 원본 문자열과 분석된 용어, 요청 조건을 함께 봐야 한다.

### 다음 수업 예고: Aggregation

강사님은 다음 주 월요일에 퀴즈를 함께 풀이하고 Aggregation(애그리게이션, 집계)을 공부할 예정이라고 안내했다. 다음 내용은 당시 예고와 복습 노트에 정리된 예상 학습 범위이며 실제 다음 수업을 완료한 기록은 아니다.

| 집계 유형 | 예상 활용 |
| --- | --- |
| terms aggregation | 성별·요일·카테고리별 주문 수 |
| avg, sum, min, max | 평균·합계·최소·최대 금액 |
| date_histogram | 날짜별 주문 수와 로그 수 |

검색 쿼리로 조건에 맞는 문서를 선택하고 그 범위에서 통계를 계산한 결과를 Kibana 시각화와 연결할 수 있다. terms 검색 쿼리와 terms 집계는 이름이 비슷하지만 각각 문서 선택과 그룹화라는 다른 목적을 갖는다.

집계에서도 매핑 선택이 중요하다. 보통 keyword는 분류별 그룹화, 숫자는 수치 통계, date는 시간 구간별 집계에 활용한다. text는 기본적으로 일반적인 정렬·집계에 적합하지 않으며 특수한 분석 용도와 fielddata 활성화에 따른 비용을 별도로 고려해야 한다.

**이날의 핵심은 검색 결과가 단순 문자열 포함 여부가 아니라 매핑, 분석기, 쿼리의 의미와 조건 조합에 따라 달라진다는 점이었다.**

## 참고자료

6월 26일 수업 노트와 일일·주간 복습을 바탕으로 정리했으며, 당시 사용한 Elasticsearch 7.10.1과 현재 공식 문서의 설명을 구분했다. 아래 자료는 기술 설명을 확인하는 데 사용한 출처다. 과거 실습의 실제 응답을 대체하지 않는다.

### Elasticsearch 7.10.1 공식 소스 문서

- [delete index](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/indices/delete-index.asciidoc)
- [multi fields](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/mapping/params/multi-fields.asciidoc)
- [analysis nori](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/plugins/analysis-nori.asciidoc)
- [install_remove](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/plugins/install_remove.asciidoc)
- [ListPluginsCommand](https://github.com/elastic/elasticsearch/blob/v7.10.1/distribution/tools/plugin-cli/src/main/java/org/elasticsearch/plugins/ListPluginsCommand.java)
- [stop analyzer](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/analysis/analyzers/stop-analyzer.asciidoc)
- [stop tokenfilter](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/analysis/tokenfilters/stop-tokenfilter.asciidoc)
- [stemmer tokenfilter](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/analysis/tokenfilters/stemmer-tokenfilter.asciidoc)
- [match query](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/query-dsl/match-query.asciidoc)
- [query string query](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/query-dsl/query-string-query.asciidoc)
- [match phrase query](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/query-dsl/match-phrase-query.asciidoc)
- [multi match query](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/query-dsl/multi-match-query.asciidoc)
- [ignore above](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/mapping/params/ignore-above.asciidoc)
- [term query](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/query-dsl/term-query.asciidoc)
- [terms query](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/query-dsl/terms-query.asciidoc)
- [range query](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/query-dsl/range-query.asciidoc)
- [bool query](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/query-dsl/bool-query.asciidoc)
- [minimum should match](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/query-dsl/minimum-should-match.asciidoc)
- [nested](https://github.com/elastic/elasticsearch/blob/v7.10.1/docs/reference/mapping/types/nested.asciidoc)

### 인덱스·매핑·Elastic Stack 공식 문서

- [API: indices delete](https://www.elastic.co/docs/api/elasticsearch/operation/operation-indices-delete)
- [clusters nodes shards](https://www.elastic.co/docs/deploy-manage/distributed-architecture/clusters-nodes-shards)
- [red yellow cluster status](https://www.elastic.co/docs/troubleshoot/elasticsearch/red-yellow-cluster-status)
- [data views](https://www.elastic.co/docs/explore-analyze/find-and-organize/data-views)
- [how logstash works](https://www.elastic.co/docs/reference/logstash/how-logstash-works)
- [eol](https://www.elastic.co/support/eol)
- [text](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/text)
- [keyword](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/keyword)
- [normalizer](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/normalizer)
- [multi fields](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/multi-fields)
- [API: indices refresh](https://www.elastic.co/docs/api/elasticsearch/operation/operation-indices-refresh)
- [API: indices analyze](https://www.elastic.co/docs/api/elasticsearch/operation/operation-indices-analyze)
- [number](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/number)
- [API: reindex](https://www.elastic.co/docs/api/elasticsearch/operation/operation-reindex)
- [ignore above](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/ignore-above)
- [API: indices get mapping](https://www.elastic.co/docs/api/elasticsearch/operation/operation-indices-get-mapping)
- [nested](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/nested)

### 텍스트 분석·Nori 공식 문서

- [analysis standard analyzer](https://www.elastic.co/docs/reference/text-analysis/analysis-standard-analyzer)
- [anatomy of an analyzer](https://www.elastic.co/docs/manage-data/data-store/text-analysis/anatomy-of-an-analyzer)
- [specify an analyzer](https://www.elastic.co/docs/manage-data/data-store/text-analysis/specify-an-analyzer)
- [analysis simple analyzer](https://www.elastic.co/docs/reference/text-analysis/analysis-simple-analyzer)
- [analysis whitespace analyzer](https://www.elastic.co/docs/reference/text-analysis/analysis-whitespace-analyzer)
- [analysis stop analyzer](https://www.elastic.co/docs/reference/text-analysis/analysis-stop-analyzer)
- [analysis nori](https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-nori)
- [analysis nori tokenizer](https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-nori-tokenizer)
- [analysis nori analyzer](https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-nori-analyzer)
- [analysis nori speech](https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-nori-speech)
- [elasticsearch plugin](https://www.elastic.co/docs/reference/elasticsearch/command-line-tools/elasticsearch-plugin)
- [create custom analyzer](https://www.elastic.co/docs/manage-data/data-store/text-analysis/create-custom-analyzer)
- [analysis stop tokenfilter](https://www.elastic.co/docs/reference/text-analysis/analysis-stop-tokenfilter)
- [analysis stemmer tokenfilter](https://www.elastic.co/docs/reference/text-analysis/analysis-stemmer-tokenfilter)
- [analyzer](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/analyzer)

### 검색·Query DSL 공식 문서

- [match query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-match-query)
- [term query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-term-query)
- [query filter context](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-filter-context)
- [bool query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-bool-query)
- [similarity](https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity)
- [node query cache settings](https://www.elastic.co/docs/reference/elasticsearch/configuration-reference/node-query-cache-settings)
- [match query phrase](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-match-query-phrase)
- [range query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-range-query)
- [query string query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-query-string-query)
- [multi match query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-multi-match-query)
- [API: search](https://www.elastic.co/docs/api/elasticsearch/operation/operation-search)
- [terms query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-terms-query)
- [minimum should match](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-minimum-should-match)
- [nested query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-nested-query)
- [aggregations](https://www.elastic.co/docs/explore-analyze/query-filter/aggregations)

### Linux 서비스 관리와 터미널 제어문자

- [systemctl](https://www.freedesktop.org/software/systemd/man/latest/systemctl.html)
- [ctlseqs](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html)
