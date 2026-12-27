---
title: "07.06 - Logstash 다중 파이프라인과 OpenAPI 지도 시각화"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.06"
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 9주차"]
record_type: "daily"
study_date: "2026-07-06"
slug: "kt-cloud-bootcamp-20260706"
tags: ["Elastic Stack", "Logstash", "Elasticsearch", "Kibana", "Python", "OpenAPI", "Nori"]
description: "Logstash를 systemd와 다중 파이프라인으로 운영하고 서울시 공공 WiFi API 데이터를 Elasticsearch에 저장해 Kibana에서 지도 시각화한 학습기록."
---

[전체 학습기록](../kt-cloud-bootcamp/) · [6월 29일 Elasticsearch 집계와 Logstash 입문](../kt-cloud-bootcamp-20260629/)

지난주에는 Logstash와 Beats로 서버 로그와 메트릭을 수집했다. 오늘은 Logstash에서 서로 다른 이벤트 흐름을 분리해 운영하는 방법을 배우고, 외부 공공데이터를 Python으로 수집해 Elasticsearch와 Kibana에서 분석했다.

실습 환경은 Elastic Stack 7.10.1이었다. 현재 지원 버전과 Kibana 메뉴, Python 클라이언트의 연결 방식은 달라질 수 있다.

## 1. Logstash를 서비스로 실행하기

지금까지는 압축 파일로 받은 Logstash를 터미널에서 직접 실행하면서 파이프라인의 입력과 출력을 확인했다. 장시간 수집 작업에는 운영체제에서 프로세스를 관리하는 방식이 편리하다.

수업에서는 APT 패키지로 Logstash를 설치하고 systemd 서비스로 운영하는 구성을 배웠다. 당시 저장소에 등록된 패키지 버전을 지정한 명령이다.

```bash
sudo apt install -y logstash=1:7.10.1-1
sudo ls /etc/logstash/
```

| 파일·디렉터리 | 역할 |
| --- | --- |
| logstash.yml | Logstash 공통 설정 |
| pipelines.yml | 실행할 파이프라인 목록 |
| conf.d/ | 실제 input, filter, output 설정 |
| jvm.options | JVM 메모리 등 실행 옵션 |
| log4j2.properties | Logstash 자체 로그 설정 |

서비스 시작, 재시작과 부팅 시 자동 시작은 각각 다른 설정이다. 서비스를 시작했다고 부팅 자동 시작이 보장되지는 않는다. 운영에서는 서비스 상태와 자동 시작 정책을 별도로 확인한다.

## 2. 여러 파이프라인을 분리하는 이유

Elasticsearch의 일반 로그와 GC(Garbage Collection) 로그는 기록 형식과 분석 목적이 다르다. 일반 로그는 중앙 인덱스에 저장하고 GC 로그는 파싱 또는 수집 결과 확인용으로 출력할 수 있다.

Logstash의 다중 파이프라인(Multiple Pipelines)은 같은 프로세스 안에서 서로 다른 입력·필터·출력 흐름을 독립적으로 설정하는 방식이다. 파이프라인별 작업자 수와 큐도 구성할 수 있지만 JVM과 호스트 자원은 공유하므로 완전한 장애 격리는 아니다.

수업에서 설정한 `/etc/logstash/pipelines.yml`에는 다음 두 항목이 있었다.

```yaml
- pipeline.id: mypipe1
  path.config: "/etc/logstash/conf.d/mypipe1.conf"

- pipeline.id: mypipe2
  path.config: "/etc/logstash/conf.d/mypipe2.conf"
```

`pipeline.id`는 파이프라인을 구분하는 이름이며 `path.config`는 각 파이프라인의 설정 경로다. 파일을 같은 디렉터리에 둔 것만으로 독립적인 파이프라인이 구성되는 것은 아니다. 실제 실행 시 읽는 설정을 확인해야 한다.

## 3. 일반 로그와 GC 로그의 출력 분리

첫 번째 파이프라인은 Elasticsearch 자체 로그를 읽어 인덱스로 보낸다. 아래는 실습의 주요 구성을 정리한 것이다. 새 환경에서는 실제 파일 권한과 전송 목적지의 인증·암호화 설정이 필요하다.

```logstash
input {
  file {
    path => "/var/log/elasticsearch/elasticsearch.log"
    start_position => "beginning"
    sincedb_path => "/dev/null"
  }
}
output {
  elasticsearch {
    index => "mypipe1"
  }
}
```

두 번째 파이프라인에서는 GC 로그를 읽어 표준 출력으로 보냈다.

```logstash
input {
  file {
    path => "/var/log/elasticsearch/gc.log"
    start_position => "beginning"
    sincedb_path => "/dev/null"
  }
}
output {
  stdout {}
}
```

`sincedb_path => "/dev/null"`은 같은 파일을 반복해서 읽는 실습에 사용한 설정이다. 운영 환경에서는 읽은 위치가 보존되도록 설정하고, 재시작 때 기존 로그가 중복 적재되지 않는지 확인한다. Elasticsearch 자체 로그를 다시 Elasticsearch에 넣는 구조에서는 출력 실패와 오류 로그가 반복되는 상황도 고려해야 한다.

## 4. 서비스 상태와 데이터 흐름을 따로 확인하기

```bash
sudo systemctl status logstash
sudo journalctl -u logstash -n 100 --no-pager
sudo ls -l /etc/logstash/conf.d/
```

실습에서는 서비스 실행 방식이 정상 동작하지 않는 경우에 압축 파일로 받은 Logstash 설정 디렉터리에 `pipelines.yml`을 복사하여 직접 실행하는 방법도 사용했다. 직접 실행 결과에서 GC 로그가 표준 출력으로 처리되는 것을 확인했다. 서비스 방식에서 두 파이프라인이 모두 정상으로 실행된 결과와는 구분한다.

Logstash를 별도 설정 없이 시작하면 설정 디렉터리의 `pipelines.yml`을 읽을 수 있다. 반면 `-f` 또는 `-e`로 특정 설정을 지정할 때는 다중 파이프라인 목록을 사용하지 않는다. 직접 실행과 서비스를 함께 실행하면 같은 파일이나 데이터 디렉터리에 대한 중복 접근이 발생할 수 있으므로 환경을 분리한다.

## 5. 서울시 공공 WiFi 데이터

서울 열린데이터 광장의 공공 와이파이 서비스 위치 정보를 실습 데이터로 사용했다. 외부 API에서 받은 위치 정보를 Elasticsearch에 저장한 뒤 구별 지도와 장소 이름 검색에 활용하는 구성이다.

| 원본 필드 | 데이터 의미 | 저장 필드 |
| --- | --- | --- |
| X_SWIFI_WRDOFC | 구 이름 | gu_nm |
| X_SWIFI_MAIN_NM | 설치 장소 | place_nm |
| LAT | 위도 | instl_xy.lat |
| LNT | 경도 | instl_xy.lon |

OpenAPI는 프로그램이 외부 데이터 제공 서비스에 요청하여 필요한 정보를 받을 수 있는 인터페이스다. 수업에서는 XML 응답을 사용했다. API 사용 조건·데이터 필드·요청 범위와 인증키 관리 지침은 제공기관의 현재 안내를 확인한다.

## 6. 검색과 지도에 맞는 매핑 설계

Elasticsearch가 입력 값을 자동으로 해석하도록 둘 수도 있지만 원하는 검색과 시각화를 위해 필드 타입을 먼저 정했다.

| 필드 | 타입 | 목적 |
| --- | --- | --- |
| gu_nm | keyword | 구 이름의 정확한 분류·집계 |
| place_nm | text | 한글 장소명 검색 |
| place_nm.keyword | keyword | 정확한 이름으로 표시·집계 |
| instl_xy | geo_point | 위경도 기반 공간 검색·지도 표시 |

Nori는 한국어 형태소를 분석하는 Elasticsearch 플러그인이다. 수업에서는 `analysis-nori` 설치 후 플러그인 목록에서 이름을 확인하고 Elasticsearch를 재시작했다. 운영 클러스터에서는 버전이 맞는 플러그인을 모든 필요한 노드에 설치하고 계획된 재시작을 수행한다.

```bash
sudo /usr/share/elasticsearch/bin/elasticsearch-plugin install analysis-nori
sudo /usr/share/elasticsearch/bin/elasticsearch-plugin list
```

다음은 Kibana Dev Tools에서 생성한 인덱스의 매핑이다. 이미 같은 이름의 인덱스가 있는 경우 기존 인덱스를 삭제하거나 덮어쓰지 말고 매핑과 데이터 이전 필요성을 먼저 판단한다.

```http
PUT seoul_wifi
{
  "settings": {
    "analysis": {
      "analyzer": {
        "korean": {
          "tokenizer": "nori_tokenizer"
        }
      }
    }
  },
  "mappings": {
    "properties": {
      "gu_nm": {"type": "keyword"},
      "place_nm": {
        "type": "text",
        "analyzer": "korean",
        "fields": {"keyword": {"type": "keyword"}}
      },
      "instl_xy": {"type": "geo_point"}
    }
  }
}
```

`place_nm`의 문자열은 검색에 적합한 토큰으로 분석하고 `place_nm.keyword`에는 정확한 값으로 검색·집계할 수 있는 표현을 둔다. `geo_point`에 좌표 객체를 넣을 때는 `lat`와 `lon`이라는 이름을 명확히 사용한다. 배열 형식은 경도·위도 순서이므로 주의한다.

## 7. Python 가상환경과 Elasticsearch 접속

실습의 Python 버전은 3.12.3이며 Elasticsearch 클라이언트는 7.10.1을 설치했다.

```bash
python3 -m venv venv
source venv/bin/activate
pip install elasticsearch==7.10.1
```

가상환경은 프로젝트별 Python 패키지를 분리한다. 오래된 클라이언트와 Python 조합은 호환성과 보안 지원 범위를 따로 확인해야 한다.

본격적인 API 수집 전 단순 테스트 문서를 Elasticsearch에 넣었으며 검색 결과에서 해당 문서와 필드를 확인했다. 이 과정은 클라이언트의 접속과 기본 문서 쓰기·조회 경로를 확인하는 단계다. 원격 서버를 이용할 경우 실제 주소를 환경 설정으로 지정하고 인증 정보를 소스에 기록하지 않는다.

## 8. API 요청 범위를 나누기

수업의 API 호출은 1,000개 단위의 범위를 20회 반복하는 방식이었다. 첫 범위는 1~1,000, 마지막 범위는 19,001~20,000이었다.

```python
for page in range(1, 21):
    start = (page - 1) * 1000 + 1
    end = page * 1000
    print(start, end)
```

이 요청 범위의 합이 20,000이라는 것과 실제로 20,000개의 문서를 받았거나 저장했다는 것은 다르다. 전체 적재 성공 건수는 별도의 실측 기록이 없다.

서비스 운영 시에는 API가 제공하는 전체 건수, 페이지별 반환 건수, 응답 코드, 인증 오류 및 재시도 정책을 확인한다. 빈 응답이나 오류 메시지가 XML 형식으로 올 수도 있으므로 HTTP 상태만으로 정상 데이터라고 판단하지 않는다. 인증키가 URL 경로에 포함되는 API는 주소를 로그에 남길 때 키가 노출되지 않도록 주의하고 제공기관이 지원하는 안전한 전송 방법을 확인한다.

## 9. XML의 필드를 Elasticsearch 문서로 변환

당시 코드에서는 Python의 `ElementTree`로 XML을 파싱하고 각 row에 있는 구 이름·장소명·위도·경도를 읽었다. 다음은 같은 필드 관계를 유지하면서 결측값과 좌표 유효성을 점검하도록 정리한 복습용 함수다.

```python
from xml.etree.ElementTree import fromstring

def wifi_actions(xml_text):
    root = fromstring(xml_text)
    for row in root.iter("row"):
        district = (row.findtext("X_SWIFI_WRDOFC") or "").strip()
        place = (row.findtext("X_SWIFI_MAIN_NM") or "").strip()
        if not district or not place:
            raise ValueError("missing district or place")
        lat = float(row.findtext("LAT") or "")
        lon = float(row.findtext("LNT") or "")
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise ValueError("invalid coordinate")
        yield {
            "_index": "seoul_wifi",
            "_source": {
                "gu_nm": district,
                "place_nm": place,
                "instl_xy": {"lat": lat, "lon": lon}
            }
        }
```

실제 수집기에서는 응답 크기와 XML 신뢰 범위를 제한하고, 잘못된 행을 어떻게 처리할지(전체 실패 또는 별도 격리)를 정책으로 정한다. 좌표의 수치 범위만 확인해도 실제 서울 지역 내에 있는지는 확인하지 못하므로 지도에서 위치도 점검한다.

## 10. Bulk API로 저장하기

실습에서는 변환한 문서들을 리스트에 모아 `helpers.bulk()`로 Elasticsearch에 저장했다. Bulk API는 여러 문서 작업을 한 요청으로 묶어 네트워크 요청의 오버헤드를 줄이는 방식이다.

```python
from elasticsearch import helpers

# es는 인증과 접속을 설정한 Elasticsearch 클라이언트
# docs는 XML에서 변환한 문서 목록
result = helpers.bulk(es, docs)
print(result)
```

실제 수업 코드에서는 작업 마지막에 END 문자열을 출력했다. 종료 문자열은 저장한 총 문서 수나 각 문서의 성공 여부가 아니다. 정상 처리 건수와 실패 문서, 실제 인덱스 문서 수를 함께 확인해야 한다. 대량 수집에서는 문서를 배치 또는 제너레이터로 나누면 모든 데이터를 메모리에 쌓아두지 않아도 된다. 안정적인 원본 식별자가 있다면 중복 처리를 피할 수 있도록 문서 ID와 재적재 정책을 설계한다.

![공공 WiFi API의 XML 데이터가 Python과 Elasticsearch를 거쳐 Kibana에서 검색·지도 시각화되는 흐름](../../images/kt-cloud-bootcamp-20260706/wifi-data-flow.svg)

## 11. 검색 결과와 지도 확인

```http
GET seoul_wifi/_search
{
  "query": {
    "match": {
      "place_nm": "병원"
    }
  }
}
```

실습 당시 검색 응답에서 `hits.total.value: 266`을 확인했다. 실제 반환된 문서 중에는 병원 이름이 포함된 장소가 있었고, `gu_nm`, `place_nm`, `instl_xy` 필드를 확인했다. 266은 당시 해당 검색 조건의 결과이며 전체 API 데이터 수가 아니다.

Kibana 7.10.1에서는 Coordinate Map 시각화를 이용했다. 지도에서 위치를 표현하는 필드와 색상 및 분류에 사용하는 필드는 서로 다르다.

| 설정 대상 | 필드 |
| --- | --- |
| 좌표 | instl_xy |
| 구별 분류 | gu_nm |
| 장소명 표시 | place_nm.keyword |
| 장소명 검색 | place_nm |

수업 퀴즈에서는 `gu_nm`을 Top term 집계에 선택해 구 기준으로 색을 구분하고, `place_nm.keyword`를 팝업의 보조 정보로 사용했다. 실제 지도에 서로 다른 색의 위치 표시와 구 이름·장소명 팝업이 나타났다. 여러 지역의 문서가 같은 공간 버킷에 들어갈 경우 Top term은 그 버킷의 대표값이라는 점을 고려해야 한다. 모든 개별 위치가 항상 완전하게 분리되는지는 레이어와 집계 방식에 따라 달라진다.

## 12. 데이터 수집에서 오류 원인 찾기

| 증상 | 확인할 항목 |
| --- | --- |
| Logstash 시작 실패 | YAML, 설정 파일 경로, 로그 읽기 권한, 서비스 로그 |
| API 응답 오류 | 요청 범위, 인증, API 상태, HTTP·응답 본문 |
| XML 파싱 실패 | 응답 형태, 필수 태그, 결측값, 숫자 변환 |
| Elasticsearch 적재 실패 | 연결, 매핑, 문서별 bulk 오류 |
| 한글 검색 결과 없음 | 분석기 설치, 필드 타입, 실제 검색 필드 |
| 지도에 위치 없음 | geo_point, 위경도, 데이터 뷰와 필터 |

```http
GET seoul_wifi/_mapping

GET seoul_wifi/_count

GET seoul_wifi/_search
{
  "size": 1
}
```

위치 데이터는 명시적인 발생 시간이 없는 경우도 있다. Kibana에서 데이터 뷰를 생성할 때 존재하지 않는 시간 필드를 선택하거나 불필요한 시간 필터를 적용하면 데이터가 안 보일 수 있다.

이번 수업에서는 로그 수집과 검색뿐 아니라 외부 데이터의 구조를 정의하고 수집·저장·검색·시각화로 연결하는 흐름을 다뤘다. 데이터가 저장되더라도 목적에 맞는 매핑과 검증 기준이 있어야 결과를 제대로 해석할 수 있다.

## 참고자료

- [서울 열린데이터 광장 - 서울시 공공와이파이 서비스 위치 정보](https://data.seoul.go.kr/dataList/OA-20883/A/1/datasetView.do) (서울특별시 제공, 공공누리 1유형)
- [Elastic - Multiple Pipelines](https://www.elastic.co/docs/reference/logstash/multiple-pipelines)
- [Elastic - Korean Nori analysis plugin](https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-nori)
- [Elastic - geo_point](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/geo-point)
- [Elastic - Python client helpers](https://www.elastic.co/docs/reference/elasticsearch/clients/python/client-helpers)
