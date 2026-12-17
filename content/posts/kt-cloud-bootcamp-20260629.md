---
title: "06.29 - Elasticsearch 집계, Kibana 시각화와 Logstash 입문"
date: 2026-12-17
draft: false
record_period: "학습일 2026.06.29"
description: "Query DSL 퀴즈를 복습하고 Elasticsearch 집계, Kibana 시각화와 Logstash 데이터 파이프라인을 학습한 기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 8주차"]
record_type: "daily"
study_date: "2026-06-29"
slug: "kt-cloud-bootcamp-20260629"
tags: ["KT Cloud Bootcamp", "Elastic Stack", "Elasticsearch", "Kibana", "Logstash", "Query DSL"]
---

지난 금요일에는 Elasticsearch의 문자열 분석과 Query DSL을 공부했다. 29일에는 지난 수업에서 배운 검색 방식을 전자상거래 샘플 데이터에 적용하는 퀴즈부터 풀이했다. 이후 검색 결과를 집계하고 Kibana에서 시각화하는 방법을 배웠으며, 수업 후반에는 외부 데이터를 수집하고 가공하는 Logstash를 다뤘다.

[전체 학습기록](../kt-cloud-bootcamp/) · [6월 26일 한글 분석과 Query DSL](../kt-cloud-bootcamp-20260626/)

## 1. 수업 흐름과 실습 환경

6월 24일에 설치한 Elasticsearch·Kibana 7.10.1을 바탕으로 학습을 이어갔다. 검색 실습에는 Kibana의 전자상거래 샘플 인덱스인 `kibana_sample_data_ecommerce`를 사용했다.

| 학습 단계 | 확인할 내용 |
| --- | --- |
| Query DSL | 필드 타입에 따라 검색 조건 선택 |
| Aggregation(집계) | 조건에 맞는 문서를 그룹화하거나 통계 계산 |
| Kibana Dashboard | 집계 결과를 그래프 등으로 시각화 |
| Logstash | 입력 데이터를 이벤트로 처리하여 출력 |

검색 요청은 Kibana Dev Tools Console에서 실행하는 HTTP 요청이다. 샘플 인덱스가 설치되어 있어야 하며, 보안 기능이 활성화된 환경에서는 인덱스의 매핑과 문서를 조회할 권한이 필요하다. 여기서 다루는 검색은 데이터나 매핑을 변경하지 않는다.

7.10 계열은 공식 문서도 갱신이 종료된 과거 버전이다. 새 환경을 구축할 때는 지원 중인 버전을 선택하고 해당 버전의 문서를 확인한다.

## 2. Mapping을 먼저 확인하는 이유

Mapping(매핑)은 필드의 타입과 색인·검색 방식을 정의한다. 문자열을 검색하더라도 분석된 단어를 찾는 경우와 분류값 전체를 비교하는 경우의 쿼리가 달라진다.

퀴즈를 풀기 전 확인할 대상은 다음과 같다.

~~~http
GET kibana_sample_data_ecommerce/_mapping
~~~

매핑에서 필드 경로와 타입, `.keyword` 같은 하위 필드의 존재 여부를 확인한다. 객체 배열에 들어 있는 상품 정보라면 상위 필드가 `object`인지 `nested`인지도 확인해야 한다.

| 필드 타입 또는 조건 | 예시 | 쿼리 선택 |
| --- | --- | --- |
| `text` | 고객 이름, 상품명 | `match`, `match_phrase` |
| `keyword` | 성별, 국가 코드, 제조사 | `term`, `terms` |
| 숫자 | 주문 총액, 수량 | `range`, `term` |
| 날짜 | 주문일, 로그 발생 시각 | `range` |
| 여러 조건 | 성별과 주문 총액 | `bool` |

`match`는 분석기를 통해 검색어를 처리하고, `term`은 색인된 용어에 맞는 값을 찾는다. `term`을 `text` 필드에 사용하면 원문과 분석된 용어가 달라 원하는 결과를 얻기 어려울 수 있다. 같은 문자열을 전문 검색과 정확 검색에 모두 사용하려면 Multi Field로 서로 다른 타입을 정의할 수 있다.

필드 타입에 따라 쿼리를 선택한 뒤, 관련도 점수인 `_score`가 필요한지도 판단한다. `term`이나 `range` 자체가 항상 점수 계산을 생략하는 것은 아니다. 점수가 필요 없는 필수 조건은 `bool.filter`에 넣을 수 있다.

관련 공식 문서: [Get mapping API](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/indices-get-mapping.html), [Multi-fields](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/multi-fields.html).

## 3. 이름과 상품명 전문 검색

금요일에 받은 퀴즈 중 고객 이름과 상품명은 전문 검색(Full Text Search)을 이용해 풀었다.

### 문제 1. 고객 이름에 Eddie가 포함된 주문

전체 이름이 정확히 Eddie인 경우만 찾는 것이 아니라, 전체 이름 필드에서 Eddie라는 이름이 검색되는 주문을 찾는 문제다. `customer_full_name`이 `text` 타입이라면 다음과 같이 `match`를 사용한다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match": {
      "customer_full_name": "eddie"
    }
  }
}
~~~

실습에서 확인한 결과는 약 100건이었다.

예를 들어 전체 이름이 Eddie Smith라면 분석 결과에 `eddie`라는 용어가 있을 때 검색될 수 있다. 이 이름은 동작 원리를 설명하기 위한 예시다. `match`는 문자열의 임의 부분을 찾는 검색이 아니므로, 단어의 일부만 입력해도 항상 일치하는 것은 아니다. 대소문자 처리와 토큰 분리는 적용된 분석기에 따라 달라진다.

### 문제 3. Basic T-shirt 상품을 포함한 주문

이번에는 상품명에 Basic T-shirt라는 구문이 들어 있는 주문을 찾는다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match_phrase": {
      "products.product_name": "basic t-shirt"
    }
  }
}
~~~

확인한 결과는 263건이었다.

여러 단어를 `match`로 검색하면 기본 OR 조건에서 일부 용어만 일치하는 문서도 포함될 수 있다. `match_phrase`는 분석된 용어의 위치 관계를 고려하므로 구문을 찾는 데 적합하다. 기본 `slop`은 0이다. 다만 하이픈과 대소문자까지 원문 그대로 비교한다는 뜻은 아니다.

상품명 전체를 정확히 비교하는 조건이라면 매핑에 존재하는 `keyword` 필드를 사용한다. 이름 일부 검색, 구문 검색, 전체값 비교는 서로 다른 요구사항이다.

관련 공식 문서: [Match query (7.10)](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/query-dsl-match-query.html), [Match phrase query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-match-query-phrase).

## 4. 복합 조건과 범위 검색

성별과 국가 코드는 정해진 값을 비교하고, 금액과 날짜는 검색 범위를 지정한다. 이 조건들은 문장 검색과 달리 관련도보다 일치 여부가 중요하다.

### 문제 2. 성별이 MALE이고 주문 총액이 30 이상인 주문

두 조건을 모두 만족해야 한다. 성별에는 `term`, 주문 총액에는 `range`를 사용한다. 강사님은 `bool.must`로 두 조건을 묶어 설명했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "must": [
        { "term": { "customer_gender": "MALE" } },
        { "range": { "taxful_total_price": { "gte": 30 } } }
      ]
    }
  }
}
~~~

이 풀이에서 확인한 결과는 2,057건이었다. `taxful_total_price`는 이번 문제에서 비교하는 주문 총 금액 필드이며 개별 상품의 기본가격과 구분한다. `gte`를 사용했으므로 30도 조건에 포함된다.

관련도 순으로 정렬할 필요가 없는 검색이라면 다음과 같이 `filter`로 표현할 수 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "bool": {
      "filter": [
        { "term": { "customer_gender": "MALE" } },
        { "range": { "taxful_total_price": { "gte": 30 } } }
      ]
    }
  }
}
~~~

두 요청은 같은 데이터와 필수 조건에서 같은 문서 집합을 찾는 구조다. 다만 반환 순서와 점수는 달라질 수 있다. 위 `filter` 요청은 복습용 대안이다.

| 비교 | `must` | `filter` |
| --- | --- | --- |
| 조건 만족 | 필수 | 필수 |
| 관련도 점수 | 점수에 기여 | 점수에 기여하지 않음 |
| 활용 | 관련도 계산이 필요한 검색 | 상태·코드·범위 조건 |

`filter` 조건은 캐시의 대상이 될 수 있지만 항상 캐시되거나 더 빠른 것은 아니다. 검색 목적에 맞는 구조를 선택하는 것이 중요하다.

### 문제 4. 국가 코드가 US인 주문

국가 코드는 분석된 단어를 찾기보다 코드값을 비교하는 조건이다. 퀴즈에서는 `geoip.country_iso_code`를 후보 경로로 사용했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "term": {
      "geoip.country_iso_code": "US"
    }
  }
}
~~~

샘플 데이터의 실제 매핑에서 이 필드가 있는지 확인한 뒤 실행한다. IP 주소로 추정한 국가와 고객이 등록한 국가가 동일한 정보인지는 데이터 정의에 따라 다르다. 결과가 없더라도 경로와 실제 코드값을 확인하기 전에는 해당 국가의 주문이 없다고 판단하지 않는다.

### 문제 5. 주문일이 2026년 6월 15일 이후인 주문

수업에서는 6월 15일을 포함하는 조건으로 해석해 다음과 같이 작성했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "range": {
      "order_date": {
        "gte": "2026-06-15"
      }
    }
  }
}
~~~

범위 연산자는 기준값의 포함 여부를 결정한다.

| 연산자 | 의미 |
| --- | --- |
| `gt` | 초과 |
| `gte` | 이상 |
| `lt` | 미만 |
| `lte` | 이하 |

날짜만 입력하면 매핑에 정의된 형식과 생략된 시간 구성요소의 처리에 영향을 받는다. 실제 업무에서 한국 시간 기준 6월 15일 전체를 포함하려면 필드가 허용하는 형식으로 `2026-06-15T00:00:00+09:00`처럼 시작 시각과 오프셋을 명확히 지정하는 편이 안전하다.

검색 결과가 0건이면 쿼리뿐 아니라 샘플 데이터의 실제 주문일 범위도 확인한다.

관련 공식 문서: [Boolean query](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/query-dsl-bool-query.html), [Range query](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/query-dsl-range-query.html).

## 5. 카테고리와 제조사 정확 검색

### 문제 6. Men's Clothing 카테고리의 주문

카테고리는 정해진 분류값이므로 전체값을 비교하는 것이 적합하다. `category.keyword`가 존재한다면 다음과 같이 검색할 수 있다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "term": {
      "category.keyword": "Men's Clothing"
    }
  }
}
~~~

강사님 화면에는 같은 필드에 `match`를 사용하는 풀이도 있었다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "match": {
      "category.keyword": "Men's Clothing"
    }
  }
}
~~~

`keyword` 필드에서 `match`를 사용하는 것이 곧 오답이라는 의미는 아니다. 필드 설정에 따라 일치할 수 있다. 다만 분류값을 비교하는 의도를 명확하게 나타내려면 `term`이 적합하다. `category` 자체가 `keyword`라면 별도의 하위 필드 없이 비교할 수 있다.

### 문제 7. Oceanavigations 제조사의 상품이 포함된 주문

제조사 이름도 정확 조건으로 다룬다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "query": {
    "term": {
      "products.manufacturer.keyword": "Oceanavigations"
    }
  }
}
~~~

확인값은 1,218건이었다. 제조사에 해당하는 상품을 포함한 주문 문서의 검색 결과이며, 판매된 상품 수량과는 다르다.

일반적인 `keyword` 필드는 대소문자를 구분하지만, 소문자로 통일하는 `normalizer`가 설정되어 있으면 색인과 검색 시 정규화가 적용될 수 있다. 실제 값을 비교할 때는 필드의 설정을 함께 확인한다.

상품 객체 배열에서는 서로 다른 상품에 있는 값이 한 주문 문서의 조건으로 함께 일치할 수 있다는 점도 주의해야 한다. `object` 배열에서 상품명과 제조사 조건을 결합하면 같은 상품의 속성이라는 관계가 보장되지 않는다. 같은 상품 단위로 조건을 평가해야 한다면 `nested` 매핑과 해당 경로의 `nested` 쿼리가 필요하다. 위 단일 필드 검색 예시도 실제 `products` 매핑에 맞는 구조로 사용한다.

### 퀴즈 결과와 판단 기준

지난 금요일에 제시된 10문제 중 이날 학습 내용으로 확인한 7문제를 정리하면 다음과 같다. 결과 수치는 실습에서 확인한 값이며 샘플 데이터의 구성과 시점에 따라 달라질 수 있다.

| 문제 | 검색 조건 | 쿼리 | 확인 건수 |
| --- | --- | --- | ---: |
| 1 | Eddie 이름 검색 | `match` | 약 100 |
| 2 | MALE, 주문 총액 30 이상 | `bool.must` (대안: `filter`) | 2,057 |
| 3 | Basic T-shirt 구문 | `match_phrase` | 263 |
| 4 | US 국가 코드 | `term` | — |
| 5 | 6월 15일 이후 | `range` | — |
| 6 | Men's Clothing 카테고리 | `term` | — |
| 7 | Oceanavigations 제조사 | `term` | 1,218 |

나머지 세 문제의 풀이 후보는 [6월 26일 학습기록](../kt-cloud-bootcamp-20260626/)에서 확인할 수 있다. 이날 확인한 풀이를 근거로 10문제 전부의 정답과 결과가 확정됐다고 볼 수는 없다.

실제 검색에서는 먼저 정확한 필드와 타입을 찾고, 검색 목적에 맞는 쿼리를 선택한다. 같은 기준은 집계 대상을 제한하거나 운영 로그에서 특정 서비스의 장애 기록을 찾을 때도 활용할 수 있다.

관련 공식 문서: [Term query](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/query-dsl-term-query.html), [Normalizer](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/normalizer.html), [Nested field type](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/nested.html).

## 6. 검색과 집계의 차이

앞선 퀴즈에서는 조건에 맞는 주문 문서를 찾았다. 이번에는 그 문서들을 대상으로 평균 상품 가격이나 요일별 주문 건수와 같은 통계를 구한다. 운영 로그에서도 개별 오류 메시지를 검색하는 것과 서버별 오류 건수를 비교하는 것은 다른 작업이다.

Aggregation(집계)은 문서를 그룹으로 나누거나 필드값을 계산해 데이터를 요약하는 기능이다. 별도의 API로 전환하지 않고 기존 검색 요청에 `aggs`(`aggregations`의 축약형)를 추가한다.

| 요청 및 응답 항목 | 역할 |
| --- | --- |
| `query` | 집계 대상 문서의 조건 지정 |
| `size` | 검색 결과의 개별 문서 반환 개수 |
| `aggs` | 집계 이름과 종류, 대상 필드 지정 |
| `hits.total` | 검색 조건에 해당하는 문서 수 정보 |
| `aggregations` | 계산된 집계 결과 |

일반적인 집계는 최상위 `query`에 일치하는 문서 전체를 대상으로 한다. 쿼리가 없으면 전체 검색 대상이 집계에 포함된다. 예를 들어 월요일 주문만 검색하는 조건을 지정하면 해당 주문들을 대상으로 통계를 구할 수 있다.

집계 결과만 보고 싶을 때는 최상위 `"size": 0`을 설정한다. 이 값은 개별 검색 결과인 `hits.hits` 배열을 비우는 옵션이지 집계 대상 문서를 0개로 제한하는 옵션이 아니다. 반환 건수가 적더라도 집계 작업 자체는 데이터 규모에 따라 CPU와 메모리를 사용할 수 있다.

![월요일 주문 조건에 일치한 문서 범위에서 검색 응답과 합계 집계가 이루어지며 size 0은 개별 검색 문서만 생략하는 구조](../../images/kt-cloud-bootcamp-20260629/query-aggregation-scope.svg)

전체 일치 건수는 `hits.total.value`와 `relation`을 함께 확인한다. Elasticsearch 7.10의 기본 `track_total_hits` 기준은 10,000건이며, 정확한 전체 문서 수가 필요하다면 `track_total_hits: true`를 사용할 수 있다.

관련 공식 문서: [Aggregations (7.10)](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/search-aggregations.html), [Search API (7.10)](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/search-search.html).

## 7. Bucket과 Metric Aggregation

수업에서는 문서를 그룹화하는 Bucket Aggregation과 값을 계산하는 Metric Aggregation을 중심으로 학습했다. Elasticsearch에는 다른 집계의 결과를 입력으로 사용하는 Pipeline Aggregation도 있다.

| 종류 | 역할 | 대표 기능 |
| --- | --- | --- |
| Bucket | 조건에 따라 문서를 여러 그룹으로 분류 | `terms`, `date_histogram`, `range` |
| Metric | 필드값을 이용해 통계 또는 지표 계산 | `avg`, `sum`, `min`, `max`, `percentiles` |
| Pipeline | 다른 집계 결과를 다시 계산 | 집계 결과 간 계산 |

요일별 주문 건수를 구하려면 `terms`로 요일마다 버킷을 만들고 각 버킷의 `doc_count`를 확인한다. 요일별 상품 가격 평균까지 필요하면 각 버킷 내부에서 `avg`를 계산하는 구조를 사용할 수 있다.

SQL로 비유하면 다음과 같다. 두 방식의 역할을 비교한 것이며, 문서의 객체 배열이나 다중값 필드는 관계형 데이터베이스의 행과 구조가 다를 수 있다.

| SQL의 기능 | Elasticsearch의 대응 기능 |
| --- | --- |
| `WHERE` | 최상위 `query` |
| `GROUP BY day_of_week` | `terms`로 요일별 그룹화 |
| 날짜를 일 단위로 그룹화 | `date_histogram` |
| `COUNT(*)` | 해당 버킷의 `doc_count` |
| `AVG(price)` | `avg` |
| `SUM(price)` | `sum` |
| `MIN(price)` / `MAX(price)` | `min` / `max` |
| 백분위수 계산 | `percentiles` (근사 가능) |

Bucket의 `doc_count`는 해당 조건에 맞는 문서 수다. 하나의 문서에 여러 값이 있으면 서로 다른 버킷에 포함될 수도 있으므로 버킷의 건수를 무조건 더해 전체 문서 수로 사용할 수는 없다.

집계 종류에 따라 필요한 필드 타입도 다르다. 평균이나 합계에는 숫자 필드가 필요하고, 요일과 카테고리처럼 정해진 문자열을 그룹화할 때는 일반적으로 `keyword` 필드를 사용한다. `text` 필드의 분석된 단어 집계를 위해 무분별하게 fielddata를 활성화하기보다 기존 매핑에 정확값 집계용 필드가 있는지 확인한다.

## 8. avg로 상품 기본가격 평균 구하기

첫 번째 집계 실습에서는 전자상거래 샘플 데이터의 `products.base_price` 평균을 구했다. 앞서 사용한 Kibana Dev Tools에서 같은 인덱스를 대상으로 요청한다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "aggs": {
    "avg_price": {
      "avg": {
        "field": "products.base_price"
      }
    }
  }
}
~~~

`avg_price`는 직접 정한 집계 이름이고, `avg`는 평균을 계산하는 집계 타입이다. 확인한 결과에서 필요한 값은 다음과 같다.

| 응답 항목 | 확인값 |
| --- | ---: |
| `hits.total.value` | 4,675 |
| `aggregations.avg_price.value` | 34.88652318578368 |

샘플 주문 문서의 검색 건수 정보는 4,675였고, 상품 기본가격 필드의 평균은 약 34.89였다. 개별 문서가 필요하지 않아 `size: 0`을 사용했지만 집계값은 반환됐다.

### 주문 문서 수와 가격값 개수의 차이

주문 하나에는 여러 상품이 포함될 수 있다. 일반적인 다중값 숫자 필드의 `avg`는 집계 대상 문서에서 읽은 개별 숫자값들의 합계를 값의 개수로 나눈다. 값이 없는 문서는 기본적으로 평균 계산에서 제외된다.

설명용으로 주문 문서 두 개에 다음 가격값이 있다고 가정해 보자.

| 주문 문서 | 상품 기본가격 값 |
| --- | --- |
| A | 10, 20 |
| B | 60 |

이때 가격값 평균은 (10 + 20 + 60) / 3 = 30이다. 주문별 평균을 먼저 구한 뒤 두 주문의 평균을 계산하면 (15 + 60) / 2 = 37.5로 달라진다. 위 숫자는 집계 단위를 설명하기 위한 예시이며 실제 샘플 데이터 결과가 아니다.

따라서 4,675를 평균 계산의 분모로 사용하거나 결과를 평균 주문 총액으로 해석해서는 안 된다. `products.base_price`는 상품의 기본가격 필드이므로 판매 수량으로 가중한 평균 단가나 할인·세금 등을 반영한 실매출을 의미하지도 않는다. 실제 데이터의 객체 배열이 `nested` 타입이라면 해당 경로에 맞는 집계 구조가 필요하다.

관련 공식 문서: [Avg aggregation (7.10)](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/search-aggregations-metrics-avg-aggregation.html), [Arrays (현행)](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/array).

## 9. percentiles로 상품 가격 분포 확인하기

평균값 하나만으로는 상품 가격이 어느 구간에 분포하는지 파악하기 어렵다. 두 번째 실습에서는 같은 상품 기본가격 필드에서 25, 50, 75백분위수를 구했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "aggs": {
    "percent_price": {
      "percentiles": {
        "field": "products.base_price",
        "percents": [
          25,
          50,
          75
        ]
      }
    }
  }
}
~~~

`percents`에는 확인하고 싶은 백분위수를 지정한다. 결과는 `aggregations.percent_price.values`에서 확인한다.

| 백분위수 | 확인값 | 해석 |
| --- | ---: | --- |
| P25 | 16.984375 | 가격 분포의 하위 25% 지점 추정값 |
| P50 | 25.862101371447455 | 중앙값 추정값 |
| P75 | 43.906848086124405 | 가격 분포의 하위 75% 지점 추정값 |

상품 기본가격의 P50은 약 25.86으로 앞서 구한 평균 34.89보다 낮다. 평균이 중앙값보다 높다는 사실은 상대적으로 높은 가격이 평균에 영향을 주었을 가능성을 생각하게 한다. 다만 이 몇 개의 통계값만으로 분포 전체의 모양이나 이상치의 원인을 확정할 수는 없다.

백분위수는 가격 자체의 25%나 전체 판매 금액의 25%를 계산하는 기능이 아니다. 관측된 가격값의 순위상 위치를 나타내며, 동일한 값이 반복되면 경계에서 정확히 25%씩 나뉘지 않을 수 있다.

### 백분위수 집계가 근사값인 이유

Elasticsearch 7.10의 기본 백분위수 집계는 T-Digest 알고리즘을 사용한다. 대규모 데이터를 모두 정렬해 보관하는 대신 분포를 요약하므로 메모리 사용량을 줄일 수 있다. 데이터 규모와 분포에 따라 오차가 달라지며 같은 데이터에서도 결과가 조금씩 다를 수 있다.

실습에서 반환된 소수점 자릿수는 그대로 확인할 수 있지만, 그것이 해당 자리까지 정확한 백분위수를 보장하는 것은 아니다. 필요하다면 `tdigest.compression`을 조정해 정확도와 메모리·연산 비용의 균형을 검토한다.

운영 환경에서는 동일한 원리를 응답시간 분석에 적용할 수 있다. 평균 응답시간만 확인하기보다 P95나 P99를 함께 보면 느린 요청이 사용자 경험에 미치는 영향을 살펴보기 좋다.

관련 공식 문서: [Percentiles aggregation (7.10)](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/search-aggregations-metrics-percentile-aggregation.html).

## 10. terms로 주문 건수 상위 요일 구하기

세 번째 실습에서는 `day_of_week` 값별로 주문 문서를 그룹화하고 문서 수가 많은 요일 세 개를 확인했다. 검색에서 사용한 `terms` 쿼리와 이름은 같지만, `aggs` 안의 `terms`는 일치 조건을 지정하는 대신 필드값별 버킷을 만든다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "aggs": {
    "day_bucket": {
      "terms": {
        "field": "day_of_week",
        "size": 3
      }
    }
  }
}
~~~

요일 필드는 집계 가능한 타입이어야 한다. 여기서 두 `size`는 위치에 따라 역할이 다르다.

| 설정 위치 | 의미 |
| --- | --- |
| 최상위 `size: 0` | 개별 검색 문서를 반환하지 않음 |
| `terms.size: 3` | 상위 세 개 버킷을 반환 |

별도로 정렬 기준을 지정하지 않으면 `terms`는 문서 수가 많은 순서로 버킷을 반환한다. 실습에서 확인한 결과는 다음과 같다.

| 순위 | 요일 (`key`) | 주문 문서 수 (`doc_count`) |
| ---: | --- | ---: |
| 1 | Thursday (목요일) | 775 |
| 2 | Friday (금요일) | 770 |
| 3 | Saturday (토요일) | 736 |

이 수치는 당시 샘플 데이터의 반환값이다. 판매된 상품 수나 매출액 기준 순위가 아니며, 반환된 세 버킷 외의 요일에 주문이 없다는 뜻도 아니다.

### 분산 집계에서 확인할 항목

Elasticsearch는 샤드마다 상위 후보 버킷을 구한 뒤 결과를 합친다. 각 샤드에서 반환되지 않은 후보가 있다면 전체 문서 수가 일부 누락되거나 상위 버킷의 순위가 달라질 수 있다. 하위 집계 결과도 영향을 받을 수 있다.

| 응답 또는 설정 | 의미 |
| --- | --- |
| `doc_count_error_upper_bound` | 문서 수 오차의 상한 정보 |
| `sum_other_doc_count` | 반환되지 않은 버킷들의 문서 수 합계 |
| `shard_size` | 샤드별로 수집하는 후보 버킷 수 |

기본 문서 수 내림차순에서는 오차 상한을 계산할 수 있고, `show_term_doc_count_error: true`를 사용하면 반환된 각 버킷의 오차 상한도 확인할 수 있다. 다른 정렬 조건에서는 오차를 산정하지 못하는 경우가 있다.

요일처럼 가능한 값의 종류가 적으면 후보 누락의 위험이 줄어든다. 그러나 이번 실습의 전체 응답에 포함된 오차 정보와 샤드 구성을 확인한 것은 아니므로 위 세 건수를 별도로 검증된 정확 집계라고 단정하지 않는다.

운영 데이터에서 정확도가 중요하다면 오차 정보와 샤드 실패 여부를 확인하고, 필요에 따라 `shard_size`를 조정하거나 전체 버킷 조회가 가능한 집계 방식을 검토한다. 후보 수를 늘리면 네트워크·메모리 비용도 커질 수 있다.

관련 공식 문서: [Terms aggregation (7.10)](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/search-aggregations-bucket-terms-aggregation.html).

## 11. 월요일 주문을 대상으로 sum 집계하기

앞선 실습에서는 전체 주문을 대상으로 통계를 구했다. 이번에는 월요일 주문만 선택한 뒤 그 주문에 포함된 상품의 기본가격을 합산한다. 검색 조건과 집계를 하나의 요청에 작성한다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "query": {
    "term": {
      "day_of_week": "Monday"
    }
  },
  "aggs": {
    "월요일_총_판매가격": {
      "sum": {
        "field": "products.base_price"
      }
    }
  }
}
~~~

최상위 `query`는 월요일 주문 문서로 대상을 제한하고, `sum`은 해당 문서에서 읽은 숫자값을 합한다. `day_of_week`는 정확값 검색이 가능한 필드, `products.base_price`는 집계 가능한 숫자 필드여야 한다.

실습에서 확인한 값은 다음과 같다.

| 응답 항목 | 확인값 |
| --- | ---: |
| `hits.total.value` | 579 |
| `aggregations.월요일_총_판매가격.value` | 45457.28125 |

월요일 조건의 검색 건수 정보는 579였고, 상품 기본가격 필드의 합계는 약 45,457.28이었다. `sum`은 기본적으로 값이 없는 문서를 계산에서 제외한다.

집계 이름에 판매가격이라고 적혀 있지만, 실제 계산하는 필드는 `products.base_price`다. 판매 수량과 할인, 세금, 취소·환불 등을 반영한 매출액이라고 해석할 수는 없다. 매출 분석이 목적이라면 해당 업무의 금액 정의와 데이터 모델을 확인하고 그에 맞는 필드를 선택해야 한다.

관련 공식 문서: [Sum aggregation (현행)](https://www.elastic.co/docs/reference/aggregations/search-aggregations-metrics-sum-aggregation).

## 12. 요일별 Bucket 안에서 기본가격 합계 구하기

특정 요일 하나의 합계뿐 아니라 여러 요일의 결과를 비교하고 싶다면, 요일별로 버킷을 만든 뒤 각 버킷에서 합계를 계산할 수 있다. 이를 하위 집계(Sub-aggregation)라고 한다.

다음 실습에서는 주문 문서 수가 많은 요일 다섯 개를 선택하고, 각 요일의 `products.base_price` 합계를 구했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "aggs": {
    "day_bucket": {
      "terms": {
        "field": "day_of_week",
        "size": 5
      },
      "aggs": {
        "요일별_총_판매_금액": {
          "sum": {
            "field": "products.base_price"
          }
        }
      }
    }
  }
}
~~~

`day_bucket`의 `terms`가 요일별 문서 그룹을 만든다. 그 아래의 `aggs`에 정의한 `sum`은 상위 버킷에 속한 문서 범위에서 계산된다. 반환된 각 버킷의 `key`, `doc_count`, 하위 집계의 `value`를 함께 읽으면 된다.

수업에서 다룬 결과 예시는 다음 두 버킷이다. 전체 다섯 개 버킷의 응답을 옮긴 것은 아니다.

| 요일 | 주문 문서 수 | 상품 기본가격 합계 |
| --- | ---: | ---: |
| Thursday (목요일) | 775 | 58020.32421875 |
| Friday (금요일) | 770 | 58341.9765625 |

목요일의 주문 문서 수가 더 많지만 금요일의 기본가격 합계가 더 큰 예시다. 문서 건수와 금액 필드의 합계는 서로 다른 지표이므로 순위도 같을 필요가 없다.

![요일별 terms 버킷의 문서 수와 각 버킷 내부의 상품 기본가격 sum 비교: 수업의 목요일과 금요일 두 결과 예시](../../images/kt-cloud-bootcamp-20260629/weekday-bucket-metric.svg)

이 요청의 상위 다섯 요일은 기본 `doc_count` 내림차순으로 선택된다. `sum`이 함께 반환된다고 해서 합계 기준으로 상위 다섯 요일을 선정하는 것은 아니다.

분산 환경에서는 상위 `terms` 후보 수집 과정에서 일부 문서가 빠질 수 있다. 그 경우 하위 `sum`에도 영향이 생길 수 있으므로 10절의 오차 정보와 샤드 상태를 함께 확인한다.

관련 공식 문서: [Aggregations — Run sub-aggregations (7.10)](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/search-aggregations.html), [Terms aggregation (7.10)](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/search-aggregations-bucket-terms-aggregation.html).

## 13. 요일별 상위 상품을 Bucket 중첩으로 찾기

요일별로 합계 하나를 계산하는 대신, 각 요일 안에서 상품명별 버킷을 다시 만들 수도 있다. 여섯 번째 집계 실습은 주문 문서 수가 많은 상위 세 요일에서 각각 상위 세 상품을 찾는 문제였다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "aggs": {
    "top3_days": {
      "terms": {
        "field": "day_of_week",
        "size": 3
      },
      "aggs": {
        "top3_products": {
          "terms": {
            "field": "products.product_name.keyword",
            "size": 3
          }
        }
      }
    }
  }
}
~~~

상위 `top3_days`는 요일을 기준으로 그룹을 만들고, 하위 `top3_products`는 각 요일 그룹을 상품명별로 다시 나눈다. 상품명 전체를 집계하려면 `products.product_name.keyword`와 같은 정확값 필드가 실제 매핑에 존재해야 한다.

응답을 읽는 순서는 다음과 같다.

| 응답 위치 | 의미 |
| --- | --- |
| `aggregations.top3_days.buckets` | 상위 요일 버킷 목록 |
| 각 요일의 `key` / `doc_count` | 요일명 / 해당 주문 문서 수 |
| 각 요일의 `top3_products.buckets` | 해당 요일의 상위 상품명 버킷 |
| 상품 버킷의 `key` / `doc_count` | 상품명 / 해당 상품명에 일치하는 문서 수 |

응답 구조를 설명할 때는 목요일 버킷의 문서 수 775를 예로 들었다. 실제 하위 상품명과 건수는 확인되지 않았으므로 상품별 순위를 확정하지 않는다.

![상위 요일 세 개 이내의 각 버킷 내부에서 상품명별 하위 버킷을 세 개까지 반환하는 개념도](../../images/kt-cloud-bootcamp-20260629/weekday-product-sub-buckets.svg)

### 상품이 포함된 주문 수와 판매 수량

일반 `object` 배열의 상품명 필드를 위와 같이 집계하면, 해당 상품명이 들어 있는 주문 문서 수를 센다. 한 주문에 같은 상품이 여러 번 포함되어도 같은 상품명 버킷에 대한 문서 수는 한 건이다. 서로 다른 상품명이 포함된 주문은 여러 상품명 버킷에 포함될 수 있다.

설명용으로 한 주문에 A 상품 두 개와 B 상품 한 개가 있고, 다른 주문에 A 상품 한 개가 있다고 가정하자. 주문 문서 기준으로 A는 두 건, B는 한 건이지만 판매 수량 기준으로는 A가 세 개다. 위 집계는 상품별 주문 문서 수를 비교하는 구조이지 판매 수량을 합하는 구조가 아니다.

만약 `products`가 `nested` 타입이라면 상품 객체 범위로 들어가는 `nested` aggregation이 필요하다. 이때 내부 `doc_count`의 단위도 상품 객체 문서로 바뀌므로, 수량 필드 합계와 주문 문서 수를 구하는 방식은 각각 구분해야 한다.

중첩 `terms`는 각 단계에서 상위 후보를 제한한다. 모든 요일·상품 조합을 구하는 요청이 아니며, 분산 후보 누락 가능성과 버킷 증가에 따른 자원 사용량도 고려해야 한다.

관련 공식 문서: [Nested aggregation (현행)](https://www.elastic.co/docs/reference/aggregations/search-aggregations-bucket-nested-aggregation).

## 14. date_histogram으로 일별·주별 주문 집계하기

요일 집계는 서로 다른 날짜의 같은 요일을 하나로 묶는다. 날짜별 주문 추이를 보고 싶을 때는 `order_date`를 기준으로 시간 버킷을 만드는 `date_histogram`을 사용한다.

### 6월 1일부터 20일까지 일별 집계

당시 수업에서는 다음 요청을 사용해 기간을 제한한 뒤 일 단위로 집계했다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "query": {
    "range": {
      "order_date": {
        "gte": "2026-06-01",
        "lte": "2026-06-20"
      }
    }
  },
  "aggs": {
    "일별_판매량": {
      "date_histogram": {
        "field": "order_date",
        "calendar_interval": "day"
      }
    }
  }
}
~~~

`range`는 집계에 들어갈 주문의 기간을 정하고, `calendar_interval`은 날짜를 나누는 기준을 정한다. 결과에서 각 버킷의 `key_as_string`은 날짜 형식으로 표현된 버킷의 시작 시각이고, `doc_count`는 해당 버킷에 속한 주문 문서 수다.

### 같은 기간을 주별로 집계

주 단위로 흐름을 보고 싶다면 기간 조건을 유지하고 집계 간격을 변경한다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "query": {
    "range": {
      "order_date": {
        "gte": "2026-06-01",
        "lte": "2026-06-20"
      }
    }
  },
  "aggs": {
    "주간별_판매량": {
      "date_histogram": {
        "field": "order_date",
        "calendar_interval": "week"
      }
    }
  }
}
~~~

일별·주별 요청은 수업에서 다룬 집계 방식이다. 실제 일별·주별 반환 건수는 확인되지 않았으므로 임의의 시계열 결과는 만들지 않는다.

| 설정 | 집계 기준 |
| --- | --- |
| `calendar_interval: "day"` | 달력상의 하루 |
| `calendar_interval: "week"` | 달력상의 한 주 |
| `calendar_interval: "month"` | 달력상의 한 달 |
| `fixed_interval: "24h"` | 고정 시간 단위로 지정한 24시간 간격 |

달력 간격은 월별 일수나 시간대의 일광절약시간 변화 등을 고려한다. 고정 간격은 시간 단위의 배수로 지정한다. 현지 시간대를 지정하면 일광절약시간 전환 지점에서 실제 UTC 기준 버킷 길이가 달라질 수도 있다. 따라서 달력상의 하루와 고정 24시간을 모든 환경에서 같은 것으로 보아서는 안 된다.

`calendar_interval`은 `day` 또는 `1d`처럼 단일 달력 단위를 받으며 `2d`와 같은 배수는 허용하지 않는다. 2일의 고정 간격이 필요하면 `fixed_interval`을 검토한다.

### 날짜 경계와 한국 시간 기준 집계

당시 요청은 날짜만 입력했고 `time_zone`을 별도로 지정하지 않았다. 날짜 문자열의 해석은 매핑의 형식과 생략된 시간 구성요소 처리에 영향을 받으며, 날짜 버킷은 기본적으로 UTC 기준이다.

한국 시간으로 6월 1일 00시부터 6월 20일 전체를 포함하려는 경우, 다음과 같이 시작 시각과 다음 날의 제외 경계를 명확히 지정할 수 있다. 이는 당시 결과를 재현한 요청이 아니라 시간대와 경계를 명확히 하는 보완 예제다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "query": {
    "range": {
      "order_date": {
        "gte": "2026-06-01T00:00:00+09:00",
        "lt": "2026-06-21T00:00:00+09:00"
      }
    }
  },
  "aggs": {
    "daily_orders": {
      "date_histogram": {
        "field": "order_date",
        "calendar_interval": "day",
        "time_zone": "Asia/Seoul"
      }
    }
  }
}
~~~

명시적인 UTC 오프셋은 검색 기간을 정의하고, 집계의 `time_zone`은 버킷을 나누는 시간대를 정의한다. 두 설정은 서로 다른 역할을 하므로 어느 하나만 지정했다고 다른 조건까지 바뀌는 것은 아니다. 매핑이 예제의 날짜 형식을 허용하는지도 확인해야 한다.

주별 집계로 변경하면 검색 기간이 그대로 유지되더라도 달력상의 주 경계에 맞춰 그룹화된다. 기간이 주의 중간에서 끝날 경우 마지막 버킷은 한 주 전체의 주문량을 나타내지 않는다.

![한국 시간 6월 1일 포함부터 6월 21일 제외까지의 검색 기간과 일별 및 주별 달력 경계: 마지막 주의 21일은 검색 범위 밖](../../images/kt-cloud-bootcamp-20260629/date-histogram-boundaries.svg)

관련 공식 문서: [Date histogram aggregation (7.10)](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/search-aggregations-bucket-datehistogram-aggregation.html), [Range query (7.10)](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/query-dsl-range-query.html).

## 15. 집계 범위와 결과를 해석하는 기준

같은 `aggs`라도 검색 조건과 상위 버킷의 위치에 따라 계산 범위가 달라진다.

| 요청 구조 | 얻는 결과 |
| --- | --- |
| `query.term` + `sum` | 특정 요일의 기본가격 합계 |
| `terms` + 하위 `sum` | 선택된 요일별 기본가격 합계 |
| `terms` + 하위 `terms` | 선택된 요일별 상위 상품명 버킷 |
| `query.range` + `date_histogram` | 선택 기간의 날짜별 주문 건수 |

월요일 하나를 선택해 계산하는 것과 여러 요일을 그룹화해 비교하는 것은 다른 요청이다. 어떤 통계를 구할 것인지 정한 다음 검색 조건과 버킷, 하위 집계의 위치를 결정한다.

### 날짜 버킷이 비어 있거나 일부만 표시될 때

먼저 `_mapping`에서 날짜 필드의 타입과 형식을 확인하고 실제 데이터의 시간 범위를 살펴본다. 기간 내 문서가 없거나 검색 조건이 예상과 다르면 결과가 비어 있을 수 있다.

날짜 히스토그램은 기본적으로 최초 데이터 버킷부터 마지막 데이터 버킷까지 반환하므로 검색 기간의 양끝에 데이터가 없는 날은 표시되지 않을 수 있다. 데이터가 없는 날짜도 포함하려면 `min_doc_count: 0`과 `extended_bounds`를 검토한다. `extended_bounds`는 버킷 표시 범위를 확장하는 설정이지 검색 대상 문서를 제한하는 조건이 아니다.

### 운영 데이터에 적용하기

상품 데이터에 사용한 구조를 서버 로그에도 적용할 수 있다. 다음은 로그가 적절한 필드 타입으로 저장되어 있다고 가정한 활용 예시다.

| 운영 목적 | 집계 구성 |
| --- | --- |
| 시간대별 오류 건수 | 오류 조건으로 검색 범위 제한 + `date_histogram` |
| 서버별 ERROR 로그 수 | 오류 조건 + 서버명 `terms` |
| API별 평균 응답시간 | API 경로 `terms` + 응답시간 `avg` |
| HTTP 상태 코드별 요청 수 | 상태 코드 `terms` |

운영 지표를 해석할 때는 집계 단위와 시간대, 검색 기간, 누락된 값 및 샤드 실패 여부를 확인한다. 상위 버킷이 잘렸는지와 근사값의 허용 범위도 목적에 따라 고려해야 한다.

이렇게 만든 그룹별 건수와 통계는 Kibana에서 시각화할 수 있다. 다음 학습에서는 요일별 버킷과 기본가격 합계를 막대그래프로 표현한다.

## 16. Elasticsearch Index와 Kibana Dashboard

앞에서는 Dev Tools에서 JSON으로 집계 요청을 작성했다. 이번에는 같은 집계 구조를 Kibana의 시각화 편집기에서 설정하고, 요일별 주문 건수와 상품 기본가격 합계를 막대그래프로 확인했다.

### Index, Index Pattern, Visualization의 관계

Elasticsearch와 Kibana는 각각 데이터를 저장·검색하는 역할과 결과를 탐색·표현하는 역할을 맡는다.

| 구성요소 | 역할 |
| --- | --- |
| Elasticsearch Index | 문서를 저장하고 검색·집계하는 논리적 단위 |
| Index Pattern | Kibana가 조회할 인덱스 등의 범위와 필드 설정 |
| Visualization | 조회 결과를 그래프, 표, 지도 등으로 표현 |
| Dashboard | 여러 시각화와 제어 요소를 한 화면에 배치 |

실습에서는 앞서 검색과 집계에 사용한 `kibana_sample_data_ecommerce`를 선택했다. 다른 데이터 소스를 선택하면 같은 이름의 필드를 사용하더라도 결과가 달라질 수 있다.

Kibana 7.10에서는 Stack Management의 Index Patterns에서 연결 설정을 관리한다. 샘플 데이터 설치 과정에서 Index Pattern이 함께 생성될 수 있으며, 직접 데이터를 적재했다면 필요한 패턴과 시간 필드를 설정한다. 예를 들어 `web-log-*` 패턴으로 여러 날짜의 웹 로그 인덱스를 조회하도록 구성할 수 있다. 이 이름은 운영 활용을 설명하기 위한 예시다.

Index Pattern은 새 Elasticsearch 인덱스를 만드는 기능이 아니다. 설정을 선택한다고 데이터가 복사되거나 다른 저장소로 이동하지 않는다. 인덱스뿐 아니라 별칭이나 데이터 스트림을 대상으로 지정할 수도 있다.

Dashboard는 차트 하나와 동일한 개념이 아니다. 서버별 오류 건수, 응답시간 추이, 상태 코드 분포처럼 서로 다른 관점의 패널을 한곳에 배치하면 운영 상황을 비교하기 쉬워진다.

### 7.10 당시 용어와 현행 Kibana

실습 버전인 7.10.1에서는 Index Pattern이라는 용어를 사용했다. 현행 Kibana에서는 이를 Data View라고 부르며, 데이터 소스 선택과 필드·시간 필드 설정이라는 기본 역할을 이어받는다.

현행 문서에서 안내하는 기본 시각화 편집기는 Lens다. 필드를 선택하거나 끌어 놓고 차트의 축과 집계 함수를 설정하는 방식이다. 기존 Aggregation-based 편집기도 지원되는 환경에서는 사용할 수 있지만, 배포 형태와 버전 및 기존 패널 사용 여부에 따라 메뉴 노출이 다를 수 있다. 따라서 7.10.1의 메뉴 이름을 현재 환경에서 그대로 찾으려 할 필요는 없다.

관련 공식 문서: [Create an index pattern (7.10)](https://www.elastic.co/guide/en/kibana/7.10/index-patterns.html), [Dashboard (7.10)](https://www.elastic.co/guide/en/kibana/7.10/dashboard.html), [Data views (현행)](https://www.elastic.co/docs/explore-analyze/find-and-organize/data-views), [Panels and visualizations (현행)](https://www.elastic.co/docs/explore-analyze/visualize), [Lens (현행)](https://www.elastic.co/docs/explore-analyze/visualize/lens).

## 17. Vertical Bar와 요일별 Terms Bucket

요일처럼 범주가 나뉘어 있고 각 범주의 값을 비교하려면 세로 막대그래프(Vertical Bar)가 적합하다. 이번 실습에서는 요일을 X축에 배치하고 주문 문서 수를 Y축에 표시했다.

### 당시 실습 메뉴와 설정

Kibana 7.10.1에서 Dashboard를 열고 Create Dashboard를 선택한 뒤 Create new를 통해 Vertical Bar를 구성했다. 데이터 소스로 `kibana_sample_data_ecommerce`를 선택하고 시간 범위를 Last 30 days로 설정했다.

X-axis에 추가한 Bucket의 설정값은 다음과 같다.

| 항목 | 설정 |
| --- | --- |
| Add Bucket | X-axis |
| Aggregation | Terms |
| Field | `day_of_week` |
| Order by | Metric Count |
| Order | Descending |
| Size | 5 |

`Terms`는 요일값별로 주문 문서를 그룹화한다. Metric Count 내림차순은 문서 수가 많은 요일을 먼저 선택한다는 의미다. Size 5이므로 전체 일곱 요일을 항상 표시하는 것이 아니라 반환된 상위 다섯 버킷을 표시한다.

요일 순서대로 월요일부터 일요일까지 나타내는 그래프와도 다르다. 현재 설정은 주문 건수에 따른 순위 비교가 목적이다.

### Count Metric

Y-axis에는 기본 Count를 사용했다. 이 실습에서 Count는 특정 숫자 필드의 값 개수를 세는 `value_count` 집계가 아니라 각 요일 버킷에 속한 문서 수를 나타낸다.

| 시각화 요소 | Elasticsearch 집계 관점 |
| --- | --- |
| X축의 요일 | `terms`로 생성된 Bucket |
| 각 요일의 이름 | Bucket의 `key` |
| Count 막대 높이 | Bucket의 `doc_count` |

10절에서 상위 세 요일의 문서 수를 확인했다면 이번 UI 설정에서는 상위 다섯 요일로 표시 범위를 늘렸다. Dev Tools에서 같은 구조를 확인하는 예시는 다음과 같다.

~~~http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "aggs": {
    "day_bucket": {
      "terms": {
        "field": "day_of_week",
        "size": 5
      }
    }
  }
}
~~~

이 요청은 Bucket과 Count의 관계를 설명하기 위한 Dev Tools 예제다. 앞선 집계에서 확인한 목요일 775건, 금요일 770건, 토요일 736건은 그때의 검색 결과이며, 이번 그래프에 표시된 수치를 별도로 읽어 확인한 값은 아니다.

관련 공식 문서: [Aggregation-based visualization (현행)](https://www.elastic.co/docs/explore-analyze/visualize/legacy-editors/aggregation-based).

## 18. Sum Metric 추가와 두 지표의 차이

요일별 주문 건수만으로는 주문에 포함된 상품 기본가격의 규모를 비교하기 어렵다. Y-axis에 Sum Metric을 추가해 두 지표를 함께 표시했다.

| 항목 | 설정 |
| --- | --- |
| Metrics | Add Metric: Y-axis |
| Aggregation | Sum |
| Field | `products.base_price` |

Update를 적용하면 기존 Count와 추가한 Sum이 같은 요일 그룹을 기준으로 표시된다. 12절에서 작성한 `day_bucket` 내부의 `sum` 집계와 연결되는 구조다. 같은 JSON 요청을 다시 작성할 필요 없이 해당 절의 쿼리를 참고할 수 있다.

최종 그래프에는 `day_of_week`를 기준으로 Count와 Sum of products.base_price가 표시됐다. 각각의 의미는 다음과 같다.

| 지표 | 계산 대상 | 해석 |
| --- | --- | --- |
| Count | 주문 문서 | 해당 요일의 주문 문서 수 |
| Sum | `products.base_price` 숫자값 | 해당 요일의 상품 기본가격 합계 |

Count가 높다고 Sum도 반드시 높은 것은 아니다. 예를 들어 12절에서 다룬 결과 예시는 목요일의 문서 수가 금요일보다 많지만 금요일의 기본가격 합계가 더 컸다. 이는 Dev Tools 집계 결과 예시를 이용한 설명이지 그래프에서 별도로 측정한 값은 아니다.

Sum이 큰 원인은 주문당 상품 수나 가격 분포 등 여러 요인일 수 있다. 두 지표만으로 고가 상품이 많이 판매됐다거나 실제 매출이 증가했다고 결론 내리기 어렵다. 8절과 11절에서 구분했듯 상품의 기본가격 합계는 판매 수량과 할인·세금·환불 등을 반영한 실제 매출액이 아니다.

또한 Count는 건수이고 Sum은 가격값의 합계이므로 두 막대 높이를 같은 단위처럼 비교하면 안 된다. 실제 운영 화면에서는 지표별 단위를 명확히 표시하고, 규모 차이가 크면 별도 패널이나 적절히 표시된 축으로 나누는 편이 읽기 쉽다.

## 19. 시간 범위와 Dev Tools 결과 비교

당시 Kibana 화면의 시간 범위는 Last 30 days였다. 이는 실행 시점에 따라 변하는 상대 시간 조건이다. Index Pattern에 기본 시간 필드가 지정되어 있고 해당 시각화에서 시간 필터를 적용하는 경우, 그 시간 범위에 속하는 문서만 집계한다.

| 시간 범위 | 의미 |
| --- | --- |
| Last 30 days | 현재 시점으로부터 최근 30일 |
| Last 7 days | 현재 시점으로부터 최근 7일 |
| Today | 설정된 시간 기준의 오늘 |
| Absolute | 시작 시각과 종료 시각을 직접 지정 |

기본 시간 필드가 설정되지 않은 Index Pattern은 일반적인 Dashboard 전역 시간 필터를 적용할 수 없다. 따라서 `order_date`를 기준으로 분석하려면 선택한 Index Pattern의 시간 필드와 실제 날짜 형식을 확인해야 한다. 이번 기록으로는 Last 30 days 설정을 확인할 수 있지만, 당시 적용된 시간 필드의 세부 설정과 정확한 시작·종료 시각까지 확정할 수는 없다.

### 동일한 집계 구조와 동일한 결과의 차이

Dev Tools와 Kibana 편집기는 집계에 접근하는 방식이 다르다.

| 구분 | Dev Tools | Kibana Visualization |
| --- | --- | --- |
| 입력 | HTTP 요청과 JSON Query DSL | 데이터 소스·Bucket·Metric 설정 |
| 결과 | JSON 응답 | 그래프, 표 등 |
| 활용 | 조건과 응답 구조 확인 | 반복적인 비교 및 모니터링 |

Dev Tools에서 12절의 집계 요청을 실행하면 요일별 문서 수와 기본가격 합계를 JSON으로 확인할 수 있다. Kibana에서는 같은 종류의 집계를 UI에서 구성한다. 하지만 12절의 요청에는 Last 30 days에 해당하는 시간 필터가 없으므로 두 결과가 자동으로 일치하는 것은 아니다.

정확히 비교하려면 같은 인덱스 범위, 시간 필드와 기간, 시간대, 검색창 및 필터 조건, Bucket 정렬·Size, Metric 필드, 분산 집계 옵션을 맞춘다. 상대 시간 조건은 비교 시점에 움직일 수 있으므로 필요한 경우 동일한 절대 시간 구간을 사용한다.

![Dev Tools의 요일별 terms와 doc_count, 기본가격 sum 집계가 Kibana Vertical Bar의 X축과 Y축 Count·Sum에 대응하며 비교 시 시간과 검색 조건을 맞춰야 하는 구조](../../images/kt-cloud-bootcamp-20260629/dev-tools-kibana-aggregation-mapping.svg)

지원되는 편집기나 패널에서는 Inspector로 실제 검색 요청과 응답을 살펴보는 방법도 있다. 화면의 설정값만 비교하는 것보다 실제 요청에 포함된 필터와 집계 조건을 확인하는 편이 정확하다.

관련 공식 문서: [Set the time filter (7.10)](https://www.elastic.co/guide/en/kibana/7.10/set-time-filter.html), [Filtering in Kibana (현행)](https://www.elastic.co/docs/explore-analyze/query-filter/filtering).

## 20. 그래프가 비어 있을 때의 점검과 시각화 결과 해석

차트가 표시되지 않는다고 곧바로 Elasticsearch의 장애라고 판단할 수는 없다. 데이터가 존재하더라도 시간 범위나 검색 필터가 실제 문서를 제외할 수 있다.

| 확인 순서 | 확인할 내용 |
| --- | --- |
| 1. 데이터 소스 | 샘플 인덱스 존재 여부, 선택한 Index Pattern과 조회 권한 |
| 2. 시간 범위 | 기본 시간 필드, 실제 날짜 범위, Last 30 days 등의 조건 |
| 3. 검색 조건 | 검색창과 전역·패널별 필터가 문서를 제외하는지 확인 |
| 4. Bucket | `day_of_week` 필드 존재 여부 및 집계 가능한 타입 |
| 5. Metric | `products.base_price` 숫자 타입 및 실제 값 존재 여부 |
| 6. 적용 및 응답 | Update 적용 여부, 요청 오류나 샤드 실패 여부 |

읽기 전용으로 확인하려면 Dev Tools의 매핑 조회와 Discover의 문서 탐색부터 진행한다. 시간 필터나 집계 필드를 점검하기 위해 인덱스를 삭제하거나 매핑을 임의로 변경할 필요는 없다.

이번 수업에서는 Vertical Bar에 요일별 Count와 Sum을 구성하고 결과가 그래프로 나타나는 흐름을 학습했다. 그래프가 표시됐다는 사실과 저장 후 다시 열어 동일하게 유지되는 것은 별개의 확인 단계다. Save는 Dashboard나 시각화 설정을 보존하는 데 사용하지만 이번 실습의 저장 완료 및 재접속 결과는 확인되지 않았다.

### 인프라 운영에서 활용할 수 있는 지표

Web·WAS·DB 로그와 서버 메트릭이 수집되고 적절한 필드가 정의되어 있다면 같은 집계 원리를 다음과 같이 활용할 수 있다.

| 관찰 대상 | 지표 예시 |
| --- | --- |
| Web | 상태 코드별 요청 수, 시간대별 500 오류 건수 |
| WAS | API별 평균 응답시간, 예외 발생 추이 |
| DB | 접속 실패 건수, Slow Query 발생 건수 |
| 인프라 | 서버별 CPU·메모리·디스크 사용률 |

이는 운영 Dashboard의 구성 예시이며, 이번 전자상거래 샘플 실습에서 실제 서버 로그를 수집하거나 해당 모니터링을 구축한 것은 아니다.

Dashboard가 유용하려면 먼저 분석할 데이터가 Elasticsearch에 들어와 있어야 한다. 다음 학습에서는 외부 데이터를 받아 필요한 형태로 가공하고 전달하는 Logstash의 기본 구조를 다룬다.

## 21. 로그 수집의 필요성과 Logstash

앞서 사용한 전자상거래 샘플 데이터는 이미 Elasticsearch에 저장되어 있었다. 운영 환경에서는 웹 서버, 애플리케이션, 데이터베이스와 컨테이너에서 발생하는 로그를 먼저 수집해야 한다.

서버마다 접속해 로그 파일을 확인하는 방식은 규모가 커질수록 장애가 발생한 시점의 기록을 서로 비교하기 어렵다. 로그 형식도 서비스마다 다르기 때문에 메시지, 발생 시각, 호스트, 로그 레벨을 일정한 필드로 분리할 필요가 있다.

Logstash는 여러 데이터 소스에서 이벤트를 받아 필요한 형태로 가공하고 Elasticsearch나 다른 목적지로 보내는 데이터 처리 도구다.

| 구성요소 | 역할 |
| --- | --- |
| Beats 등 수집 에이전트 | 서버나 서비스에서 데이터 수집 및 전달 |
| Logstash | 데이터 수신, 파싱·변환 및 전송 |
| Elasticsearch | 데이터 색인, 저장, 검색 및 집계 |
| Kibana | 데이터 탐색 및 시각화 |

수집 에이전트가 반드시 Logstash를 거쳐야 하는 것은 아니다. 필요한 가공 작업과 목적지에 따라 Elasticsearch에 직접 전달하거나 중앙 처리 파이프라인을 둘 수 있다.

예를 들어 다음과 같은 로그를 수집한다고 가정하자.

~~~text
[2026-01-01] hostname web1 : WARNING DB connection failed
~~~

문자열을 파싱해 발생 날짜, 호스트명, 로그 레벨, 메시지로 나누면 특정 서버의 WARNING 로그를 검색하거나 시간대별 오류 수를 집계할 수 있다. 이는 구조화의 필요성을 설명하는 예시다. 실제 날짜 필드로 변환할 때는 원본 로그의 시간 형식과 시간대도 고려한다.

## 22. input, filter, output 파이프라인

Logstash의 처리 단위는 Event(이벤트)다. 입력 플러그인이 데이터를 이벤트로 만들고, 필터에서 필요한 가공을 수행한 뒤 출력 플러그인이 목적지로 전달한다. 필터는 선택 사항이므로 가공이 필요 없는 테스트에서는 입력과 출력만으로도 파이프라인을 구성할 수 있다.

| 단계 | 역할 | 플러그인 예시 |
| --- | --- | --- |
| `input` | 데이터를 어디서 받을지 지정 | `stdin`, `file`, `beats`, `tcp`, `http` |
| `filter` | 이벤트의 내용을 파싱하거나 변경 | `grok`, `mutate`, `date`, `json` |
| `output` | 이벤트를 어디로 보낼지 지정 | `stdout`, `elasticsearch`, `file`, `kafka` |

플러그인은 단계별로 필요한 처리 기능을 제공한다. 입력 플러그인의 codec은 입력 데이터를 해석하고, 출력 codec은 이벤트를 목적지에 맞는 형식으로 표현하는 데 사용한다. 필터에서 별도로 처리하지 않더라도 입력 단계에서 이벤트의 기본 필드가 생성될 수 있다.

### 필터가 하는 일

| 필터 | 역할 |
| --- | --- |
| `grok` | 패턴을 이용해 로그 문자열을 필드로 분리 |
| `mutate` | 필드명 변경, 값 변환, 필드 제거 |
| `date` | 날짜 문자열을 해석해 시간 필드에 반영 |
| `json` | JSON 문자열을 구조화된 필드로 파싱 |

예를 들어 로그에 기록된 날짜를 이벤트의 `@timestamp`에 반영하면 수집 시각 대신 실제 로그 발생 시각을 기준으로 검색할 수 있다. 이번 첫 실행에서는 필터를 사용하지 않았으며, 실제 로그의 파싱 실습은 다음 수업에서 이어진다.

### Logstash와 Fluentd

수업에서는 중앙 처리와 분산 로그 수집이라는 관점에서 Logstash와 Fluentd를 비교했다.

| 구분 | Logstash | Fluentd |
| --- | --- | --- |
| 처리 구조 | input, filter, output | source, filter, match 등 |
| 주요 활용 예 | 중앙에서 여러 로그의 파싱·변환 | 여러 노드·서비스에서 로그 수집·라우팅 |
| 배치 고려사항 | JVM, 플러그인, 처리량 및 메모리 | 플러그인, 버퍼링, 처리량 및 메모리 |

모놀리식 구조에서는 하나의 애플리케이션에 여러 기능이 모여 있고, 마이크로서비스 구조에서는 기능별 서비스가 분리돼 독립적으로 배포된다. 후자의 경우 여러 서비스와 컨테이너에 로그가 분산되므로 수집 및 전달 구조가 중요해진다.

Fluentd와 Fluent Bit, Filebeat 같은 수집 도구를 노드나 서버에 배치하고 중앙 Logstash에서 필요한 가공을 수행하는 구성도 가능하다. 다만 Logstash를 모놀리식에만, Fluentd를 Kubernetes에만 사용하는 것은 아니다. Fluentd도 필터와 중앙 집계 구조를 지원하며 자원 사용량은 플러그인과 처리량, 설정에 따라 달라진다.

## 23. Logstash 7.10.1 설치와 JDK

이날 실습에서는 기존 Elastic Stack 버전에 맞춰 Ubuntu VM에 Logstash 7.10.1 Linux x86_64 압축 배포판을 내려받았다. 다음은 당시 설치 명령이다.

~~~bash
wget https://artifacts.elastic.co/downloads/logstash/logstash-7.10.1-linux-x86_64.tar.gz
tar xfz logstash-7.10.1-linux-x86_64.tar.gz
cd logstash-7.10.1/
~~~

`wget`은 배포 파일을 다운로드하고, `tar xfz`는 gzip 압축을 해제하면서 tar 아카이브의 파일을 꺼낸다. 압축 해제 후 생성된 디렉터리에서 실습을 진행했다.

Java Runtime을 준비하는 과정에서 다음 설치 명령도 사용했다.

~~~bash
sudo apt install openjdk-8-jre-headless -y
~~~

`openjdk-8-jre-headless`는 GUI 구성요소 없이 Java 프로그램을 실행할 수 있는 런타임 패키지다. `sudo`는 관리자 권한을 사용하며, `-y`는 설치 확인에 자동으로 동의한다.

다만 Logstash 실행 시 표시된 메시지는 별도로 설치한 Java 8이 아니라 압축 배포판에 포함된 JDK를 사용한다는 내용이었다. 설치 명령과 실제 런타임 선택을 구분해야 한다.

Elastic은 Logstash 7.10.0부터 AdoptOpenJDK 11을 포함한 아키텍처별 배포판을 제공했다. 따라서 이번과 같은 bundled JDK 배포판에서는 별도의 Java 8 설치가 실행의 필수 전제는 아니었다. 당시 실행 로그만으로 bundled JDK의 정확한 패치 버전까지 확인할 수는 없다.

현행 Logstash 문서는 Java 21 기반 배포판과 `LS_JAVA_HOME`을 통한 외부 JDK 선택을 안내한다. 7.10.0 릴리스 당시 외부 JDK 설정은 `JAVA_HOME`을 기준으로 설명되므로 현재 환경에 과거 설정을 그대로 적용하지 않는다.

> [!NOTE]
> 위 설치 명령은 2026년 6월 29일의 과거 실습을 기록한 것이다. 7.10판은 더 이상 문서와 버그 수정이 갱신되지 않는다. 새로운 설치에서는 지원 중인 버전과 호환성을 확인하고 공식 배포 파일의 무결성을 검증한다. 시스템 Java를 변경하기 전에 다른 서비스에 미치는 영향도 확인한다.

### 디렉터리와 설정 파일

압축을 푼 디렉터리에서 다음 명령으로 파일을 확인했다.

~~~bash
ls
ls config/
ls bin/
~~~

| 주요 디렉터리 | 역할 |
| --- | --- |
| `bin/` | Logstash 실행 스크립트 및 도구 |
| `config/` | 시작 및 파이프라인 관련 설정 |
| `data/` | 실행 데이터와 플러그인의 영속 데이터 |
| `jdk/` | 배포판에 포함된 Java 실행 환경 |
| `lib/`, `vendor/` | 라이브러리 및 의존성 |

당시 확인한 목록에는 위 디렉터리가 포함되어 있었다. 압축 배포판의 기본 실행 로그 경로는 `logs/`지만, 실제 초기 목록에서 그 디렉터리의 존재까지 확인한 것은 아니다. DEB·RPM 설치는 디렉터리 배치가 다를 수 있다.

`config/`에서 확인한 주요 파일은 다음과 같다.

| 설정 파일 | 역할 |
| --- | --- |
| `logstash.yml` | Logstash 실행과 공통 설정 |
| `pipelines.yml` | 실행할 파이프라인 목록 및 개별 설정 |
| `logstash-sample.conf` | 샘플 이벤트 처리 파이프라인 |
| `jvm.options` | JVM 옵션 및 힙 메모리 설정 |
| `log4j2.properties` | Logstash 자체 실행 로그 설정 |
| `startup.options` | 서비스 시작 관련 설정 |

## 24. pipelines.yml과 샘플 파이프라인

### 파이프라인 목록 확인

Logstash 한 프로세스에서 여러 파이프라인을 운영할 때는 `pipelines.yml`에 각 파이프라인을 정의할 수 있다. 실습에서는 파일을 읽어 설정 구조를 확인했다.

~~~bash
cat config/pipelines.yml
~~~

파일의 주석에 제시된 예시 구조는 다음과 같다. 실제 실행 중인 두 파이프라인을 의미하지는 않는다.

~~~yaml
- pipeline.id: test
  pipeline.workers: 1
  pipeline.batch.size: 1
  config.string: "input { generator {} } filter { sleep { time => 1 } } output { stdout { codec => dots } }"

- pipeline.id: another_test
  queue.type: persisted
  path.config: "/tmp/logstash/*.config"
~~~

| 항목 | 의미 |
| --- | --- |
| `pipeline.id` | 파이프라인마다 구분되는 고유 식별자 |
| `pipeline.workers` | 이벤트 처리 작업자 수 |
| `pipeline.batch.size` | 작업자가 처리하는 이벤트 배치 크기 |
| `config.string` | 문자열로 직접 지정한 파이프라인 설정 |
| `path.config` | 파이프라인 설정 파일 경로 |
| `queue.type: persisted` | 디스크 기반 영속 큐 사용 |

실제 웹 로그와 DB 로그처럼 입력·파싱 방식·출력 목적지가 서로 다를 경우 별도 파이프라인으로 나누면 관리하기 편하다. 여러 파이프라인은 같은 프로세스의 자원을 공유하므로 CPU, 메모리, 큐 용량도 함께 고려해야 한다.

`pipelines.yml`은 여러 파이프라인의 실행 목록을 지정하는 파일이고, 개별 `.conf` 파일은 이벤트 처리 단계를 정의하는 파일이다. 명령행에서 `-e` 또는 `-f`로 파이프라인을 직접 지정하면 일반적인 다중 파이프라인 시작과 달리 `pipelines.yml`을 사용하지 않는다.

### Beats에서 Elasticsearch로 전달하는 샘플

다음으로 제공된 설정 파일을 읽었다.

~~~bash
cat config/logstash-sample.conf
~~~

샘플의 동작에 해당하는 설정 부분은 다음과 같다.

~~~text
input {
  beats {
    port => 5044
  }
}

output {
  elasticsearch {
    hosts => ["http://localhost:9200"]
    index => "%{[@metadata][beat]}-%{[@metadata][version]}-%{+YYYY.MM.dd}"
  }
}
~~~

`beats` 입력은 5044번 포트를 통해 Beats 이벤트를 받도록 구성한다. `elasticsearch` 출력은 동일 호스트의 9200번 포트로 이벤트를 전송하도록 지정한다. 이 파일에는 별도의 filter 블록이 없다.

인덱스 이름에 사용하는 문자열은 이벤트의 메타데이터와 시간 필드를 참조하는 sprintf 형식이다.

| 표현 | 의미 |
| --- | --- |
| `%{[@metadata][beat]}` | 이벤트를 보낸 Beat 이름 |
| `%{[@metadata][version]}` | Beat의 버전 |
| `%{+YYYY.MM.dd}` | `@timestamp`를 기준으로 만든 날짜 문자열 |

예를 들어 Filebeat 7.10.1의 메타데이터와 2026년 6월 29일의 이벤트 시각을 가정하면 `filebeat-7.10.1-2026.06.29`라는 이름이 만들어질 수 있다. 실제로 생성된 인덱스의 이름을 확인한 것은 아니다. 날짜 형식은 당시의 Joda Time 기반 표현이며 현행 Java Time 표현과 혼동하지 않는다.

샘플을 운영에 적용하려면 실제 Beats 송신 설정과 포트 접근, Elasticsearch 인증·TLS, 쓰기 권한 및 인덱스 수명주기 정책을 확인한다. ILM이나 데이터 스트림을 사용하는 경우 인덱스 관리 방식이 달라질 수 있다. 과거의 평문 HTTP 샘플을 그대로 외부에 노출하지 않는다.

이번에는 샘플 파일의 구조를 확인했으며, 5044번 포트에서 실제 이벤트를 받거나 Elasticsearch에 저장하는 동작을 검증하지 않았다.

## 25. stdin과 stdout으로 첫 Event 확인하기

복잡한 파싱이나 외부 시스템 연결에 앞서 Logstash 자체가 입력을 받아 이벤트를 만들고 출력할 수 있는지 확인했다. Linux 터미널에서 압축 해제된 Logstash 디렉터리로 이동한 상태로 다음 명령을 실행했다.

~~~bash
./bin/logstash -e "input {stdin {}} output {stdout {}}" --log.level error
~~~

| 구성 | 의미 |
| --- | --- |
| `./bin/logstash` | 현재 설치 디렉터리의 실행 스크립트 |
| `-e` | 명령행에서 파이프라인 설정 직접 전달 |
| `input {stdin {}}` | 표준 입력을 이벤트로 수신 |
| `output {stdout {}}` | 이벤트를 표준 출력으로 표시 |
| `--log.level error` | Logstash 자체 로그의 출력 수준 설정 |

`--log.level error`는 Logstash 자체의 로그 수준을 지정하는 옵션이다. 입력 이벤트 중 ERROR만 남기는 필터가 아니며 stdout 이벤트 출력 자체를 끄지도 않는다.

실행 중 bundled JDK 사용 메시지와 `UseConcMarkSweepGC` 옵션 관련 Java 경고가 나타났다. 이어서 다음 메시지가 표시됐다.

~~~text
The stdin plugin is now waiting for input:
~~~

해당 경고가 발생했지만 파이프라인은 입력을 기다리는 상태까지 진행됐다. 따라서 이번에는 경고만 보고 실행이 실패했다고 판단할 필요가 없었다. 다만 다른 환경의 JVM 경고까지 모두 무시해도 된다는 의미는 아니다.

### hello 입력과 실제 출력

입력 대기 상태에서 `hello`를 입력하고 Enter를 눌렀다. 다음 이벤트가 터미널에 표시됐다.

~~~text
{
    "@timestamp" => 2026-06-29T03:54:35.809Z,
      "@version" => "1",
       "message" => "hello",
          "host" => "master"
}
~~~

| 필드 | 의미 |
| --- | --- |
| `@timestamp` | 이 테스트에서 입력 이벤트가 생성된 시각 |
| `@version` | 이벤트의 버전 필드 |
| `message` | 표준 입력으로 받은 원문 |
| `host` | 이번 환경에서 입력 플러그인이 기록한 호스트명 |

`@timestamp` 끝의 Z는 UTC를 나타낸다. 이 예에서는 별도의 date 필터를 사용하지 않았으므로 로그에 기록된 과거 발생 시각을 파싱한 값이 아니다. `@version`의 문자열 "1"은 Logstash 프로그램의 버전 7.10.1을 의미하지 않는다.

`stdout`의 기본 codec인 rubydebug는 이벤트 구조를 읽기 쉬운 Ruby 스타일로 표시한다. 위 출력은 JSON처럼 중괄호를 사용하지만 `=>`가 포함된 디버그 출력이며 유효한 JSON 원문은 아니다.

실제 JSON으로 출력하고 싶다면 출력 블록에 `codec => json`을 지정할 수 있다. 이 설정은 이번 실행에서 사용한 옵션은 아니다.

현행 stdin 플러그인은 ECS(Elastic Common Schema) 호환 설정에 따라 호스트명을 `[host][hostname]`에 넣을 수 있다. 따라서 현재 환경에서 위 출력과 필드의 모양이 다르더라도 입력과 출력이 실패했다고 단정하지 않는다.

## 26. 빈 줄 처리와 종료, 학습 결과

### 빈 문자열도 이벤트가 될 수 있다

`hello` 이후 입력하지 않은 상태에서 Enter를 눌렀을 때도 이벤트가 나타났다.

~~~text
{
    "@timestamp" => 2026-06-29T03:54:59.713Z,
      "@version" => "1",
       "message" => "",
          "host" => "master"
}
~~~

`stdin`은 기본적으로 줄 단위 입력을 처리한다. 이번 실행에서는 빈 줄도 `message`가 빈 문자열인 이벤트로 생성됐다. 실제 로그 수집에서는 의미 없는 빈 메시지를 제거할지, 여러 줄로 구성된 예외 로그의 일부로 보존할지 데이터 형식에 따라 결정해야 한다.

필터를 추가한다면 빈 이벤트만 제외하는 조건 등을 검토할 수 있지만, 이날은 별도 필터를 적용하지 않았다.

### 종료와 성공 범위

터미널에서 Ctrl+C를 입력해 Logstash를 종료했고, 셸 프롬프트가 다시 나타났다. 실제 운영 파이프라인을 종료할 때는 처리 중인 이벤트와 출력 연결 상태를 고려해야 한다. 강제 종료는 데이터 유실 위험이 있으므로 정상 종료 여부를 확인한다.

이번 실습에서 확인한 범위는 다음과 같다.

| 항목 | 확인 범위 |
| --- | --- |
| 설치 및 기동 | Logstash 7.10.1 실행, bundled JDK 사용 |
| 입력 | stdin 대기 및 hello·빈 줄 수신 |
| 이벤트 생성 | 기본 시간·메시지·호스트 필드 확인 |
| 출력 | stdout의 이벤트 표시 |
| 종료 | Ctrl+C 후 셸 복귀 |

Elasticsearch 연결, 실제 로그 파일 수집, Beats 수신, 필터 파싱 및 Elasticsearch 색인 성공은 이 테스트의 확인 범위가 아니다. 샘플 설정 파일을 읽는 것과 해당 파이프라인을 실행해 결과를 확인하는 것은 다르다.

![Logstash 일반 input·선택적 filter·output 구조와 필터 없이 stdin의 hello 및 빈 줄을 stdout rubydebug 이벤트로 확인한 실습 범위](../../images/kt-cloud-bootcamp-20260629/logstash-pipeline-first-events.svg)

6월 29일에는 Query DSL 복습부터 Aggregation, Kibana 시각화, Logstash의 기본 입력·출력까지 학습했다. 이미 저장된 데이터를 검색하는 과정에서 외부 데이터를 수집해 분석할 수 있는 형태로 만드는 과정으로 학습 범위가 넓어졌다.

다음 수업에서는 파일을 입력으로 사용하고 mutate, dissect, grok 등의 필터를 적용해 로그 문자열을 구조화하는 방법을 학습한다.

## 참고자료

검색·집계 및 Kibana 관련 공식 문서는 앞선 해당 절에 연결했다. Logstash의 버전별 실행 환경과 파이프라인 동작에 대해서는 다음 자료를 참고했다.

### 당시 버전과 실행 설정

- [Logstash 7.10.0 릴리스 안내 — bundled JDK](https://www.elastic.co/blog/whats-new-logstash-7-10-0)
- [Installing Logstash (7.10)](https://www.elastic.co/guide/en/logstash/7.10/installing-logstash.html)
- [Structure of a Config File (7.10)](https://www.elastic.co/guide/en/logstash/7.10/configuration-file-structure.html)
- [Running Logstash from the Command Line (7.10)](https://www.elastic.co/guide/en/logstash/7.10/running-logstash-command-line.html)
- [Accessing Event Data and Fields (7.10)](https://www.elastic.co/guide/en/logstash/7.10/event-dependent-configuration.html)

### 파이프라인과 플러그인

- [Getting started with Logstash (현행)](https://www.elastic.co/docs/reference/logstash/getting-started-with-logstash)
- [Stashing Your First Event (현행)](https://www.elastic.co/docs/reference/logstash/first-event)
- [Directory Layout (현행)](https://www.elastic.co/docs/reference/logstash/dir-layout)
- [Configuration Files (현행)](https://www.elastic.co/docs/reference/logstash/config-setting-files)
- [Multiple Pipelines (현행)](https://www.elastic.co/docs/reference/logstash/multiple-pipelines)
- [Stdin input (현행)](https://www.elastic.co/docs/reference/logstash/plugins/plugins-inputs-stdin)
- [Stdout output (현행)](https://www.elastic.co/docs/reference/logstash/plugins/plugins-outputs-stdout)
- [Beats input (현행)](https://www.elastic.co/docs/reference/logstash/plugins/plugins-inputs-beats)
- [Elasticsearch output (현행)](https://www.elastic.co/docs/reference/logstash/plugins/plugins-outputs-elasticsearch)
- [Shutting Down Logstash (현행)](https://www.elastic.co/docs/reference/logstash/shutdown)
- [Fluentd — Life of a Fluentd event](https://docs.fluentd.org/quickstart/life-of-a-fluentd-event)
