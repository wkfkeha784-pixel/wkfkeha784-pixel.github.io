---
title: "06.30 - Logstash 로그 수집과 파싱, Elasticsearch 저장"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.06.30"
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 8주차"]
record_type: "daily"
study_date: "2026-06-30"
slug: "kt-cloud-bootcamp-20260630"
tags: ["KT Cloud Bootcamp", "Elastic Stack", "Elasticsearch", "Kibana", "Logstash"]
description: "Cardinality 집계를 복습하고 Logstash의 플러그인과 로그 처리 파이프라인을 학습한다."
---

[전체 학습기록](../kt-cloud-bootcamp/) · [6월 29일 Elasticsearch 집계와 Logstash 입문](../kt-cloud-bootcamp-20260629/)

전날에는 Elasticsearch의 집계 결과를 Kibana에서 시각화하고 Logstash의 기본 입출력을 확인했다. 오늘은 고유값 집계를 복습한 뒤 로그 파일을 수집하고 필요한 필드를 추출하는 과정으로 넘어갔다. 실습 환경은 Elastic Stack 7.10.1이다.

## 1. 로그와 메트릭으로 운영 상태 파악하기

서버에서 CPU 사용률이 급격히 증가했다면 메트릭으로 증가 시점과 지속 시간을 확인할 수 있다. 같은 시간대의 애플리케이션 로그를 검색하면 오류 메시지나 요청 처리 상황을 조사할 수 있다.

| 구분 | 로그 | 메트릭 |
| --- | --- | --- |
| 데이터 | 발생한 사건의 기록 | 측정된 수치 |
| 예시 | 접속 기록, 오류 메시지 | CPU 사용률, 메모리 사용량 |
| 활용 | 장애 원인 조사 | 상태 추세와 임계값 감시 |

메트릭은 자동 확장 정책의 입력으로도 사용할 수 있다. 다만 CPU가 높다고 항상 서버를 추가해야 하는 것은 아니다. 일시적인 부하인지, 지속적인 용량 부족인지, 애플리케이션 오류인지 구분해야 한다. 컨테이너 재생성 역시 프로세스 복구와 서비스 정상화가 같은 의미는 아니다.

SDDC(Software-Defined Data Center)는 컴퓨팅, 네트워크, 스토리지 등 데이터센터 자원을 소프트웨어로 관리하는 접근이다. 자동화된 운영 판단에도 신뢰할 수 있는 관측 데이터가 필요하다.

## 2. Elastic Stack에서 수집기의 역할

Elasticsearch는 데이터를 저장하고 검색하며 Kibana는 검색과 집계 결과를 화면에 표현한다. Logstash는 그 앞에서 서로 다른 형식의 데이터를 받아 가공한다.

ELK는 Elasticsearch, Logstash, Kibana의 조합이다. EFK는 Logstash 대신 Fluentd를 사용하는 구성을 가리키는 경우가 많다. 두 수집기는 플러그인과 배포 방식, 처리 요구사항에 따라 선택할 수 있으며 어느 하나가 항상 우월한 것은 아니다.

로그를 중앙에 모으는 것만으로 분석이 끝나지는 않는다. 한 줄의 문자열에서 시간, IP 주소, 로그 레벨 등을 별도 필드로 분리해야 원하는 조건으로 검색하거나 집계하기 쉽다.

## 3. Cardinality 집계

전날 사용한 terms 집계는 값별로 문서를 묶는다. Cardinality는 필드에 서로 다른 값이 얼마나 있는지를 하나의 수치로 계산하는 Metric Aggregation이다.

예를 들어 구매 기록에 KR, KR, US, JP가 있다면 고유 국가 코드는 세 종류다. 구매 건수 네 건과는 다른 지표다.

Kibana Dev Tools에서 샘플 전자상거래 데이터의 국가 코드 종류를 확인했다. 다음은 같은 필드를 대상으로 작성한 복습 요청이다.

```http
GET kibana_sample_data_ecommerce/_search
{
  "size": 0,
  "aggs": {
    "country_count": {
      "cardinality": {
        "field": "geoip.country_iso_code"
      }
    }
  }
}
```

실습에서 확인한 집계 결과의 value는 10이었다. 이는 해당 검색 범위에서 구매자 국가 코드의 고유값 개수를 추정한 결과다. `size: 0`은 검색 결과 문서 목록을 반환하지 않도록 하는 옵션이며 집계 대상 문서를 0개로 제한하는 설정이 아니다.

## 4. Cardinality와 terms의 차이

| 구분 | cardinality | terms |
| --- | --- | --- |
| 분류 | Metric | Bucket |
| 질문 | 몇 종류인가? | 각 값에 몇 건이 있는가? |
| 결과 | 단일 수치 | 값별 bucket과 doc_count |
| 활용 | 고유 사용자 수, 서버 종류 수 | 국가별 요청 수, 오류 유형 분포 |

Cardinality는 HyperLogLog++ 기반의 근사 집계다. `precision_threshold`를 높이면 메모리를 더 사용하는 대신 정확도를 개선할 수 있지만 정확한 결과를 보장하지는 않는다. `precision_threshold`의 기본값은 3000, 최대 유효값은 40000으로 알려져 있다. 설치 버전의 문서를 기준으로 확인한다.

정확한 전체 고유값 목록이 필요하다면 상위 bucket만 반환하는 terms 결과의 길이를 그대로 사용해서는 안 된다. 전체 값을 열거할 수 있는 방식과 데이터 규모에 맞는 비용을 검토해야 한다.

집계 결과가 예상과 다르면 먼저 검색 조건과 필드 매핑을 확인한다. 문자열 필드는 분석된 text 대신 집계에 적합한 keyword 필드를 사용하는 경우가 많다. 누락된 필드도 결과에 영향을 줄 수 있다.

## 5. Logstash 플러그인 선택

Logstash는 input, filter, output을 조합해 파이프라인을 구성한다. filter는 필요할 때 추가한다. 입력과 출력이 각각 여러 개일 수도 있다.

| 단계 | 플러그인 | 역할 |
| --- | --- | --- |
| input | file | 로그 파일 읽기 |
| input | syslog | 네트워크 syslog 수신 |
| input | kafka | Kafka 메시지 소비 |
| input | jdbc | 데이터베이스 조회 결과 수집 |
| filter | mutate | 필드 변경, 분리, 타입 변환 |
| filter | dissect | 일정한 구분자로 문자열 분리 |
| filter | grok | 정규표현식 기반 패턴 추출 |
| filter | date | 시간 문자열 해석 |
| output | stdout | 콘솔에서 이벤트 확인 |
| output | elasticsearch | Elasticsearch로 전송 |
| output | file | 파일로 출력 |
| output | kafka | Kafka로 이벤트 전달 |

실습에서는 먼저 stdout으로 이벤트 구조를 확인하고 이후 Elasticsearch로 전달하는 방식으로 진행했다. 저장소에 바로 전송하기 전에 필드가 의도한 대로 만들어졌는지 확인하면 문제 범위를 줄일 수 있다.

## 6. Logstash 실행과 로그 레벨

Linux의 Logstash 압축 설치 디렉터리에서 다음 명령으로 기본 입출력을 확인했다.

```bash
cd ~/logstash-7.10.1
./bin/logstash -e "input { stdin {} } output { stdout {} }" --log.level error
```

-e는 설정 문자열을 직접 전달한다. 설정 파일을 사용하려면 -f 옵션으로 파일을 지정한다. `--log.level error`는 Logstash 자체의 진단 로그 수준을 조정한다. 수집하는 애플리케이션 로그 중 ERROR 이벤트만 선택하는 옵션은 아니다.

| Logstash 로그 수준 | 의미 |
| --- | --- |
| fatal | 치명적인 오류 |
| error | 오류 |
| warn | 경고 |
| info | 일반 동작 정보 |
| debug | 디버깅 정보 |
| trace | 세부 실행 추적 |

실습 중에는 출력량을 줄이기 위해 error 수준을 사용했다. 파이프라인 시작 여부나 연결 문제를 조사할 때는 info 또는 필요한 경우 debug 수준으로 확인하는 편이 유용하다.

Syslog severity는 별도의 숫자 체계를 사용한다.

| 값 | Severity |
| --- | --- |
| 0 | Emergency |
| 1 | Alert |
| 2 | Critical |
| 3 | Error |
| 4 | Warning |
| 5 | Notice |
| 6 | Informational |
| 7 | Debug |

숫자가 낮을수록 심각하다. Syslog의 숫자와 Logstash 자체 로그 수준을 동일한 설정으로 취급하지 않는다.

## 7. Queue와 Dead Letter Queue

입력 속도가 출력 속도보다 빠르면 이벤트를 잠시 보관할 공간이 필요하다. Logstash는 입력과 처리 작업 사이에 큐를 둔다.

| 구분 | 목적 | 주의점 |
| --- | --- | --- |
| Memory Queue | 메모리에서 이벤트 완충 | 비정상 종료 시 유실 가능 |
| Persistent Queue | 디스크에 처리 대기 이벤트 보관 | 디스크 장애, 체크포인트 이전 유실, 재처리 중복 가능 |
| Dead Letter Queue | 지원되는 처리 실패 이벤트 보관 | 모든 실패 유형을 수집하지 않음 |

Persistent Queue는 출력 지연이나 프로세스 재시작에 대비하는 기능이다. 복제된 메시지 브로커와 동일하지 않으며 정확히 한 번 전달을 보장하지 않는다.

DLQ는 예를 들어 Elasticsearch가 특정 문서의 매핑 오류를 반환했을 때 문제 이벤트를 별도로 조사할 수 있게 한다. grok 파싱 실패 태그가 붙었다는 이유만으로 자동 저장되는 것은 아니다. 실패 태그를 확인하고 필요한 경우 별도의 조건부 출력 경로를 설계해야 한다.

현재 Logstash의 설정 예시는 다음과 같다. 이날 큐를 활성화해 장애 복구를 검증한 것은 아니다.

```yaml
queue.type: persisted
dead_letter_queue.enable: true
```

운영에서는 디스크 용량과 큐 적체량, 실패 이벤트 보존 기간, 재처리 절차를 함께 관리해야 한다.

## 8. 실행 오류와 설정 확인

실습 중 터미널 프롬프트까지 명령에 포함하는 문제가 있었다. 화면에 보이는 경로와 달러 기호는 명령 자체가 아니다. 설치 디렉터리로 이동한 뒤 실행 파일부터 입력하면 된다.

file input의 path 값을 비워 둔 설정도 오류를 발생시켰다. 파일 경로가 존재하는지, Logstash 실행 계정에 읽기 권한이 있는지 확인해야 한다.

설정 파일의 문법을 점검하는 복습 명령은 다음과 같다.

```bash
./bin/logstash -t -f config/logstash-test.conf
```

문법 검사에 성공하더라도 파일 수집이나 Elasticsearch 저장까지 정상이라는 의미는 아니다. 실제 이벤트 출력과 저장 결과를 별도로 확인해야 한다. 실행 중인 실습 프로세스는 Ctrl+C로 정상 종료하고 종료가 완료될 때까지 기다린다.


## 9. 실습용 로그 파일 준비

키보드 입력 실습을 종료하고 설치 디렉터리의 config/filter-example.log에 두 줄의 로그를 작성했다. 다음은 IP 주소만 문서용 주소로 바꾼 재현 예제다.

```text
[2025-01-02 14:17] [ID1] 192.0.2.6 9500 [INFO] - connected.
[2025/01/02 14:19:25]  [ID2] 198.51.100.70 1070 [warn] - busy server.
```

두 줄 모두 시간, ID, IP, 포트, 로그 레벨, 메시지를 포함한다. 날짜 구분자와 초의 유무, ID 앞 공백 수는 서로 다르다. 이 차이는 뒤에서 파싱 방법을 선택할 때 중요하다.

## 10. file input 설정

config/logstash-test.conf에 파일 입력과 콘솔 출력을 설정했다. 아래 경로는 재현 환경에 맞게 바꾼 예시다.

```text
input {
  file {
    path => "/home/user1/logstash-7.10.1/config/filter-example.log"
    start_position => "beginning"
    sincedb_path => "/dev/null"
  }
}
filter {}
output {
  stdout {}
}
```

설치 디렉터리에서 실행한다.

```bash
./bin/logstash -f config/logstash-test.conf --log.level error
```

기존 파일을 읽을 수 있도록 beginning을 사용했다. 필터를 비워 두었으므로 각 줄은 원본 문자열 상태로 이벤트에 들어간다.

## 11. 파일 읽기 위치와 sincedb

| 설정 | 동작 |
| --- | --- |
| path | 읽을 파일의 절대 경로 |
| `start_position` | 처음 인식하는 파일의 시작 위치 |
| `sincedb_path` | 읽기 위치를 기록하는 파일 경로 |

이미 sincedb에 위치가 기록된 파일은 `start_position`을 바꾸더라도 그 위치에서 이어 읽는다. 파일 식별 정보와 바이트 위치를 함께 관리하기 때문이다.

Linux의 `/dev/null`을 지정한 것은 같은 로그를 반복해서 읽기 위한 실습 설정이다. 프로세스 내부의 위치 추적까지 없애는 것은 아니다. 운영에서는 지속적인 체크포인트를 유지하고 로그 회전과 재시작 시 중복·누락 가능성을 점검해야 한다.

![파일 최초 인식과 저장된 읽기 위치, 실습용 dev null 설정 비교](../../images/kt-cloud-bootcamp-20260630/file-sincedb.svg)

## 12. 필터 적용 전 이벤트 확인

첫 실행에서는 두 줄이 각각 이벤트로 출력됐다. 첫 이벤트의 `@timestamp`는 2026-06-30T01:57:46.208Z였다.

| 필드 | 관찰한 의미 |
| --- | --- |
| message | 로그 한 줄 전체 |
| host | 수집 호스트 |
| path | 원본 파일 경로 |
| `@version` | 이벤트 버전 |
| `@timestamp` | 이 실습에서 이벤트 생성 시각 |

원본 로그의 2025년 시간과 이벤트의 2026년 시간은 다르다. 이 단계에서는 로그 발생 시간을 해석하는 필터를 적용하지 않았다. 최신 플러그인의 ECS 호환 모드에서는 host와 path의 필드 구조가 달라질 수 있으므로 당시 출력 구조를 그대로 가정하지 않는다.

## 13. mutate로 필요한 필드 추출

공백으로 message를 분리한 뒤 배열의 위치를 참조해 ID, IP, 포트를 추출했다. 다음은 당시 설정과 같은 동작을 의도한 정리 예제다. 중복 옵션 대신 하나의 해시와 배열로 표현했다.

```text
filter {
  mutate {
    split => { "message" => " " }
    add_field => {
      "id" => "%{[message][2]}"
      "ipaddr" => "%{[message][3]}"
      "port" => "%{[message][4]}"
    }
    remove_field => ["message", "path"]
  }
}
```

| 배열 위치 | 첫 번째 로그의 값 | 새 필드 |
| --- | --- | --- |
| 0 | [2025-01-02 | - |
| 1 | 14:17] | - |
| 2 | [ID1] | id |
| 3 | 192.0.2.6 | ipaddr |
| 4 | 9500 | port |

배열 위치는 0부터 시작한다. 문자열 보간으로 생성한 port는 숫자처럼 보여도 문자열이다. 실제 출력에서도 두 포트는 각각 "9500", "1070"이었다. ID의 대괄호도 남았다.

실습에서는 message와 path를 제거했다. 운영에서는 파싱 오류를 재분석할 수 있도록 원본을 별도로 보존하고 보존 기간과 민감정보 처리 정책을 정하는 편이 좋다.

![공백 배열에서 ID와 IP 및 문자열 포트를 추출하는 과정](../../images/kt-cloud-bootcamp-20260630/mutate-fields.svg)

## 14. split 방식의 한계

공백으로 나누는 방법은 간단하지만 필드 위치가 일정하다는 전제가 필요하다. 공백 수의 차이 자체가 반드시 배열 위치를 바꾼다고 단정할 수는 없다. 실제 두 줄에서는 원하는 ID와 IP, 포트가 추출됐다.

시간에 별도 시간대 토큰이 추가되거나 ID가 누락되는 등 구조가 달라지면 위치 기반 추출이 깨질 수 있다. 메시지 본문에 공백이 들어가는 경우에도 전체 메시지를 별도로 보존할 방법이 필요하다.

숫자 변환이 필요하면 필드 생성 이후 별도의 mutate 블록에서 convert를 적용할 수 있다. 필드 생성과 변환의 실행 순서를 명시하는 것이 중요하다.

## 15. Elasticsearch에 이벤트 저장

콘솔 출력에 Elasticsearch output을 추가했다.

```text
output {
  stdout {}
  elasticsearch {
    hosts => ["localhost:9200"]
    index => "step3-%{+YYYY.MM.dd}"
  }
}
```

두 출력은 같은 이벤트를 각각 받는다. stdout 출력만으로 Elasticsearch 저장 성공을 판단할 수는 없다.

당시 날짜 표현은 이벤트의 `@timestamp`를 기준으로 인덱스 이름을 만들었다. 실습에서는 step3-2026.06.30 인덱스가 생성됐다. 날짜 계산은 UTC 기준이며 원본 로그의 2025년 날짜를 사용한 것이 아니다.

현재 환경에 적용할 때는 설치된 플러그인의 날짜 포맷 문법과 보안 설정을 확인한다. 이 로컬 실습 설정을 인증 없는 외부 Elasticsearch 접속에 그대로 사용하지 않는다. 운영에서는 TLS, 인증, 최소 권한, 인덱스 수명 관리 등을 함께 고려한다.

## 16. Dev Tools와 Kibana에서 저장 확인

Kibana Dev Tools에서 인덱스를 조회했다. 다음은 저장 확인에 사용할 수 있는 읽기 전용 요청이다.

```http
GET step3-2026.06.30/_search
```

응답의 _source에서 id, ipaddr, port, host, `@timestamp`를 확인했다. 이어서 Kibana 7.10.1에서 Index Pattern `step3-2026*`를 만들고 Discover로 이벤트를 조회했다.

Pie Chart에서는 `ipaddr.keyword`를 기준으로 Terms 집계를 사용했다. 두 IP의 로그 수가 같아 차트가 반반으로 표시됐다. keyword는 문자열 전체를 값으로 다루므로 IP별 그룹화에 적합했다. 운영에서는 IP 주소를 Elasticsearch의 ip 타입으로 명시적으로 매핑하는 방법도 검토할 수 있다.

최신 Kibana에서는 Index Pattern에 해당하는 기능을 Data View라고 부른다. 화면 구성과 메뉴 이름은 버전에 따라 다르다.

## 17. 수집과 저장 문제 구분하기

실습 중 로그 파일 이름을 filter-example.logog로 잘못 입력한 경우가 있었다. 설정에 지정한 경로와 실제 파일명이 같은지 먼저 확인한다.

```bash
ls -l config/filter-example.log
cat config/filter-example.log
```

파일이 정상이라면 다음 순서로 범위를 좁힌다.

1. 설정 문법과 실행 계정의 읽기 권한 확인
2. stdout에서 이벤트 생성 여부 확인
3. Elasticsearch 검색 요청으로 저장 여부 확인
4. Kibana의 Index Pattern과 시간 필터 확인

이미 저장된 이벤트가 보이지 않는다고 수집기를 무조건 재시작할 필요는 없다. 실습용 sincedb 설정으로 재시작하면 동일한 문서가 다시 저장될 수 있다.

## 18. dissect로 구분자 기반 파싱

공백 배열 대신 로그 형식 자체를 패턴으로 표현할 수 있다. 실습에서는 다음 mapping을 사용했다.

```text
filter {
  dissect {
    mapping => {
      "message" => "[%{mytime}]%{?->}[%{id}] %{ip} %{port} [%{loglevel}] - %{msg}."
    }
  }
}
```

| 패턴 | 역할 |
| --- | --- |
| [%{mytime}] | 대괄호 사이 시간 문자열 |
| %{?->} | 저장하지 않는 구간(unnamed skip field) |
| [%{id}] | 대괄호를 제외한 ID |
| %{ip} %{port} | 공백으로 구분된 IP와 포트 |
| [%{loglevel}] | 로그 레벨 |
| %{msg}. | 마지막 점 앞의 메시지 |

dissect는 정규표현식이 아니라 구분자를 이용한다. 필요한 구분자가 없으면 파싱이 실패할 수 있다. 이 패턴에서 `%{?->}`는 시간과 ID 사이의 공백을 받아 저장하지 않는다. `->` 접미사는 일반적으로 오른쪽의 반복 구분자를 처리한다. 이 예제에서 다음 구분자는 `[`이므로 접미사 자체가 공백을 제거한다고 해석하지 않는다.

## 19. dissect 출력과 필드 구조

두 로그에서 mytime, id, ip, port, loglevel, msg를 추출했다. 다음 표는 주소를 문서용 값으로 치환한 관찰 결과 요약이다.

| 필드 | 첫 번째 이벤트 | 두 번째 이벤트 |
| --- | --- | --- |
| mytime | 2025-01-02 14:17 | 2025/01/02 14:19:25 |
| id | ID1 | ID2 |
| ip | 192.0.2.6 | 198.51.100.70 |
| port | 9500 | 1070 |
| loglevel | INFO | warn |
| msg | connected | busy server |

mutate 실습의 ipaddr와 dissect의 ip는 다른 필드명이다. dissect로 시간을 추출했지만 날짜 타입으로 변환한 것은 아니다. 원본 message도 남아 있었다.

## 20. grok으로 패턴 기반 파싱

grok은 정규표현식 패턴에 이름을 붙여 재사용할 수 있다. 당시 사용한 패턴은 다음과 같다.

```text
filter {
  grok {
    match => {
      "message" => "\[%{TIMESTAMP_ISO8601:mytime}\][ ]*\[%{DATA:myid}\] %{IP:myip} %{NUMBER:myport:int} \[%{LOGLEVEL:myloglevel}\] \- %{DATA:mymsg}\."
    }
  }
}
```

| 패턴 | 의도 |
| --- | --- |
| `TIMESTAMP_ISO8601` | 시간 문자열 추출 |
| DATA | ID 또는 메시지 추출 |
| IP | IP 주소 패턴 매칭 |
| NUMBER:myport:int | 포트 추출 및 정수 변환 |
| LOGLEVEL | 로그 레벨 패턴 매칭 |

DATA는 비탐욕적 패턴이고 `GREEDYDATA`는 탐욕적 패턴이다. 뒤에 오는 구분자와 패턴에 따라 실제 매칭 범위가 결정된다. 전체 로그를 검증해야 한다면 시작과 끝을 명시하는 방법도 고려한다.

![고정 구분자와 정규표현식 기반 필드 추출 비교](../../images/kt-cloud-bootcamp-20260630/dissect-grok.svg)

## 21. 정규표현식과 이스케이프

| 표현 | 의미 |
| --- | --- |
| ^ / $ | 줄 시작 / 끝 |
| . | 일반적으로 줄바꿈을 제외한 임의의 문자 |
| + / * / ? | 한 번 이상 / 0번 이상 / 0번 또는 한 번 |
| (x) / (?:x) | 캡처 그룹 / 비캡처 그룹 |
| x{n,m} | n번 이상 m번 이하 반복 |
| `\[` / `\]` / `\.` | 실제 대괄호와 점 |

로그의 대괄호와 마지막 점을 문자 그대로 매칭하기 위해 이스케이프를 사용했다. 하이픈은 문자 클래스 밖에서는 일반 문자로 사용할 수 있다. 설정 파일 문자열의 이스케이프 처리와 정규표현식 자체의 이스케이프는 구분해야 한다.

## 22. grok 시간 형식 문제

마지막 grok 실습에서는 원하는 파싱 결과를 얻지 못했다. 수업에서는 시간 패턴과 원본 로그 형식의 차이를 주요 문제로 다뤘다.

두 로그는 날짜 구분자가 다르고 초의 유무도 다르다. `TIMESTAMP_ISO8601`이 모든 시간 문자열을 받아들이는 것은 아니다. 반대로 T나 시간대가 없다는 이유만으로 반드시 실패한다고 단정할 수도 없다. 설치된 패턴 정의와 실제 입력으로 확인해야 한다.

파싱 실패를 조사할 때는 시간 부분만 분리해서 테스트하고 나머지 패턴을 순서대로 확인한다. `_grokparsefailure` 태그는 기본 실패 표시로 활용할 수 있지만 이날 각 이벤트에 어떤 태그가 붙었는지는 확정하지 않는다.

## 23. 원본 시간과 `@timestamp`

dissect로 추출한 첫 번째 mytime은 2025-01-02 14:17이었다. 같은 이벤트의 `@timestamp`는 2026-06-30T03:30:41.163Z였다. 장애 발생 시점을 분석하려면 수집 시각과 원본 발생 시각을 구분해야 한다.

다음은 mytime이 이미 추출됐고 원본 시간대가 한국시간이라는 전제의 복습 예제다. 이날 완료한 설정은 아니다.

```text
filter {
  if [mytime] {
    date {
      match => ["mytime", "yyyy-MM-dd HH:mm", "yyyy/MM/dd HH:mm:ss"]
      timezone => "Asia/Seoul"
      target => "@timestamp"
    }
  }
}
```

date는 문자열을 해석해 날짜 값으로 변환한다. 앞 단계에서 mytime을 추출하지 못했다면 date만 추가해도 grok 실패는 해결되지 않는다. 원본 시간대가 다른 경우 timezone 설정도 달라져야 한다.

![원본 시간과 관찰된 이벤트 시간 및 미실행 date 변환 예시](../../images/kt-cloud-bootcamp-20260630/event-time.svg)

## 24. 로그 형식에 따른 필터 선택

| 필터 | 적합한 작업 |
| --- | --- |
| mutate | 기존 필드 변경, 단순 분리, 타입 변환 |
| dissect | 일정한 구분자로 구성된 로그 |
| grok | 패턴이 다양하거나 정규표현식 검증이 필요한 로그 |
| date | 시간 문자열의 날짜 변환 |

실제 파일에서 읽은 로그를 구조화하고 Elasticsearch에 저장한 뒤 Kibana에서 IP별 분포를 확인했다. dissect로 시간과 메시지까지 추출했지만 grok의 시간 패턴 문제는 남았다. 다음 수업에서는 시간 정규화를 이어서 다룬다.

## 참고자료

- [Elastic — Cardinality aggregation](https://www.elastic.co/docs/reference/aggregations/search-aggregations-metrics-cardinality-aggregation)
- [Elastic — Running Logstash from the Command Line](https://www.elastic.co/docs/reference/logstash/running-logstash-command-line)
- [Elastic — Persistent queues](https://www.elastic.co/docs/reference/logstash/persistent-queues)
- [Elastic — Dead letter queues](https://www.elastic.co/docs/reference/logstash/dead-letter-queues)
- [Elastic — inputs-file](https://www.elastic.co/docs/reference/logstash/plugins/plugins-inputs-file)
- [Elastic — filters-mutate](https://www.elastic.co/docs/reference/logstash/plugins/plugins-filters-mutate)
- [Elastic — filters-dissect](https://www.elastic.co/docs/reference/logstash/plugins/plugins-filters-dissect)
- [Elastic — filters-grok](https://www.elastic.co/docs/reference/logstash/plugins/plugins-filters-grok)
- [Elastic — filters-date](https://www.elastic.co/docs/reference/logstash/plugins/plugins-filters-date)
