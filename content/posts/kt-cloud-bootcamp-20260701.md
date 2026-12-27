---
title: "07.01 - MariaDB 로그 수집과 Kibana 시계열 분석"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.01"
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 8주차"]
record_type: "daily"
study_date: "2026-07-01"
slug: "kt-cloud-bootcamp-20260701"
tags: ["KT Cloud Bootcamp", "Elastic Stack", "Logstash", "MariaDB", "Elasticsearch", "Kibana"]
description: "Logstash의 grok·mutate·date 플러그인으로 로그를 구조화하고 MariaDB error log를 Elasticsearch에 저장해 Kibana에서 시간대별로 분석하는 실습을 정리했다."
---

[전체 학습기록](../kt-cloud-bootcamp/) · [6월 29일 Elasticsearch 집계와 Logstash 입문](../kt-cloud-bootcamp-20260629/)

전날에는 파일 입력과 Logstash 필터를 이용해 로그 문자열을 필드로 분리했다. 오늘은 형식이 다른 로그 시간을 정규화한 뒤 MariaDB에서 발생하는 로그를 수집하고 Elasticsearch와 Kibana까지 연결했다. 실습은 Elastic Stack 7.10.1 환경에서 진행했다. 아래 설정은 당시 실습을 기준으로 하되, 운영 환경에 적용할 때 필요한 조건은 따로 정리했다.

## 1. Logstash 필터 복습

Logstash는 원본 데이터를 입력받고 필터로 가공한 뒤 원하는 목적지에 전달한다. 원본 문자열에 시간과 로그 레벨이 들어 있어도 개별 필드로 분리되지 않으면 시간대별 경고 수를 집계하기 어렵다.

| 단계 | 사용 방식 | 이번 실습 |
| --- | --- | --- |
| input | file, syslog, kafka, jdbc 등 | 로그 파일 읽기 |
| filter | grok, dissect, mutate, date 등 | 문자열에서 필드 추출 및 날짜 정규화 |
| output | stdout, elasticsearch 등 | 터미널 출력 및 인덱스 저장 |

파일 수집은 file input으로 시작한다. syslog는 네트워크로 전달하는 로그, Kafka는 토픽에 저장한 이벤트 스트림, JDBC는 SQL 조회 결과를 입력받는 방식이므로 같은 입력 플러그인이라도 수집 대상이 다르다.

필터를 고를 때는 로그 구조를 먼저 확인한다.

| 필터 | 역할 | 적합한 상황 |
| --- | --- | --- |
| dissect | 고정된 구분자로 문자열 분리 | 일정한 로그 구조 |
| grok | 정규표현식과 패턴을 이용해 필드 추출 | 공백이나 데이터 형식이 달라지는 로그 |
| mutate | 필드 값 변환, 제거 등 | 대소문자 통일, 공백 제거 |
| date | 문자열 시간을 날짜로 해석 | 시간 필터와 시계열 분석 |

필터의 공통 옵션에는 `add_field`, `add_tag`, `remove_field`, `remove_tag`, `id`, `enable_metric` 등이 있다. 필드와 태그는 단순히 화면을 정리하는 용도 외에도 파싱 성공과 실패를 분리하거나 플러그인 단위 상태를 확인하는 데 사용할 수 있다.

## 2. 시간 형식이 다른 예제 로그

예제 파일 `config/filter-example.log`에는 날짜 구분자와 초 단위 여부가 다른 로그가 있었다. 아래 IP 주소는 문서용 예시 주소로 대체했다.

```text
[2025-01-02 14:17] [ID1] 192.0.2.6 9500 [INFO] - connected.
[2025/01/02 14:19:25]  [ID2] 198.51.100.70 1070 [warn] - busy server.
```

첫 번째 시간은 하이픈을 이용하고 초 단위가 없으며, 두 번째는 슬래시와 초 단위가 있다. 시간과 ID 사이의 공백 개수도 다르다. 로그 메시지를 하나의 문자열로 두는 대신 시간, ID, IP, 포트, 로그 레벨, 메시지로 분리했다.

```text
input {
  file {
    path => "/home/user1/logstash-7.10.1/config/filter-example.log"
    start_position => "beginning"
    sincedb_path => "/dev/null"
  }
}
```

`start_position`은 처음 보는 파일의 시작 위치를 지정하고, `sincedb`는 파일의 읽은 위치를 기록한다. 이번 실습에서는 반복 실행을 위해 기록을 유지하지 않았지만, 운영 환경에서 같은 설정을 쓰면 재시작 후 중복 수집될 수 있다. 파일 위치는 실습 환경에 맞추어 변경해야 한다.

## 3. grok으로 필드 추출

grok은 정규표현식의 패턴을 이용하여 문자열에서 원하는 부분을 추출한다.

```text
grok {
  match => {
    "message" => "\[%{DATA:mytime}\]\s*\[%{DATA:myid}\] %{IP:myip} %{NUMBER:myport:int} \[%{LOGLEVEL:myloglevel}\] - %{DATA:mymsg}\."
  }
}
```

| 패턴 | 역할 |
| --- | --- |
| `\[`, `\]`, `\.` | 실제 대괄호와 마침표 매칭 |
| `\s*` | 공백 0개 이상 허용 |
| `%{DATA:mytime}` | 대괄호 안 시간 문자열 추출 |
| `%{IP:myip}` | IP 주소 추출 |
| `%{NUMBER:myport:int}` | 포트 숫자 추출 및 정수 변환 |
| `%{LOGLEVEL:myloglevel}` | 로그 레벨 추출 |

실습 화면에서는 일부 로그에 `_grokparsefailure` 태그가 붙고 필드가 생성되지 않는 경우가 있었다. 패턴과 입력 문자열의 공백·구분자·특수문자·메시지 끝 조건이 맞는지 확인해야 한다. 시간 표기 차이도 패턴에 따라 영향을 주지만 위와 같이 시간 전체를 DATA로 추출했다면 날짜 해석 자체는 다음 date 단계의 문제다. 당시 어느 한 원인이 모든 실패를 발생시켰다고 단정할 수는 없다.

## 4. mutate로 필드 정리

로그 레벨이 `INFO`, `info`, `Info`처럼 다르면 정확한 값으로 그룹을 나눌 때 다른 값으로 집계될 수 있다. mutate를 이용해 공백과 대소문자를 처리했다.

```text
mutate {
  strip => ["mytime"]
  uppercase => ["myloglevel"]
}
```

`strip`은 문자열의 앞뒤 공백을 제거하고 `uppercase`는 대문자로 변환한다. 원본 실습에서는 message와 path, 변환 전 시간 필드도 제거했다. 위 코드는 공식 옵션 형식에 맞춰 배열로 표현한 복습 예시다. 실제 운영에서는 파싱에 실패한 이벤트의 원문을 보존해 원인 분석이 가능하도록 설계하는 것이 좋다.

## 5. date로 시간 정규화

grok을 통과한 `mytime`은 아직 문자열이다. Elasticsearch에서 날짜 범위 검색과 시계열 집계를 수행하려면 시간의 형식과 시간대를 맞춰야 한다.

```text
date {
  match => ["mytime", "yyyy-MM-dd HH:mm", "yyyy/MM/dd HH:mm:ss"]
  target => "new_mytime"
  timezone => "Asia/Seoul"
}
```

날짜 포맷은 원본 실습에 표기된 대문자 `YYYY` 대신 달력 연도를 나타내는 `yyyy`를 사용한 복습용 설정이다. 당시 Logstash 플러그인의 원본 설정과 동일 실행을 재현한 것은 아니다. `match`에는 여러 형식을 순서대로 넣을 수 있고, `target`을 지정하지 않으면 기본적으로 `@timestamp`를 갱신한다.

KST(한국 표준시)가 UTC(협정 세계시)보다 9시간 빠르므로 한국 시간으로 입력한 값은 다음처럼 변환된다.

| 원본 시간(KST) | UTC 날짜형 값 |
| --- | --- |
| 2025-01-02 14:17 | 2025-01-02T05:17:00.000Z |
| 2025/01/02 14:19:25 | 2025-01-02T05:19:25.000Z |

원본 기록에서 두 예제의 `new_mytime`과 `myloglevel`이 각각 정상 형태로 정리되는 예시를 확인했다. 초가 없는 첫 번째 로그의 초는 00, 두 번째는 25로 해석된다. Kibana에서 표시하는 시간대는 별도로 설정할 수 있다.

## 6. 원본 발생 시각과 수집 시각

같은 이벤트에도 시간이 둘 이상 들어갈 수 있다.

| 필드 | 이번 설정에서의 의미 |
| --- | --- |
| `new_mytime` | 원본 로그 발생 시각 |
| `@timestamp` | 해당 file input 이벤트 생성 시각(원본 시간으로 덮어쓰지 않음) |

실습에서는 2025년의 예제 로그를 2026년 7월 1일에 읽었으므로 두 필드의 차이가 크게 나타났다. 장애 분석에서는 원본 발생 시각을 기준으로 사건을 재구성하고, 수집 시각과 비교하면 로그 전달 지연도 살펴볼 수 있다.

날짜형 결과를 확인한 이후 실습에서는 불필요한 필드를 삭제했다. 운영에서는 grok·date 실패 태그를 확인하고 실패한 이벤트를 별도로 보존한 뒤 필요한 필드만 제거하는 편이 안전하다.

## 7. MariaDB 설치와 로그 수집 환경 준비

예제 로그의 필터 처리를 복습한 뒤 실제 DB에서 생성되는 로그를 수집했다. MariaDB는 Linux 실습 환경에서 APT를 이용해 설치했다.

```bash
sudo apt update
sudo apt install -y mariadb-server
sudo systemctl status mariadb
```

이후 로그 설정을 위해 서비스를 중지하고 `/etc/mysql/mariadb.conf.d/50-server.cnf`의 서버 설정을 수정했다. 운영 DB에서 서비스 중지나 재시작은 연결 중단을 발생시킬 수 있으므로 변경 계획, 백업, 점검 시간을 먼저 확보해야 한다.

## 8. MariaDB 로그의 종류와 설정

| 로그 | 기록 대상 | 활용 |
| --- | --- | --- |
| error log | 시작·종료, 오류, 경고 등 | 장애 분석과 서버 상태 확인 |
| general query log | 접속 및 SQL 요청 | 세션·쿼리 흐름 확인 |
| slow query log | 설정된 시간 기준을 초과하고 로깅 조건을 충족한 쿼리 | 성능 문제 분석 |

실습에서 설정한 경로와 값은 다음과 같다.

```ini
[mysqld]
log_error = /var/log/mysql/error.log
general_log = 1
general_log_file = /var/log/mysql/general.log
slow_query_log = 1
slow_query_log_file = /var/log/mysql/slow.log
long_query_time = 1
```

`long_query_time = 1`은 초 단위 설정이다. general log와 slow log는 쿼리 내용을 포함할 수 있으므로 저장 공간 증가, 성능 영향, 민감정보 접근을 고려해야 한다. 모든 쿼리를 계속 수집하도록 설정하는 것이 항상 적절한 것은 아니다. 이번 Logstash 파이프라인의 수집 대상은 세 가지 중 error log였다.

## 9. 로그 디렉터리 권한과 재시작

MariaDB가 로그를 기록할 디렉터리를 설정했다. 다음 명령은 신규 실습 환경에서 해당 경로 상태와 사용자를 먼저 확인한 경우의 절차다.

```bash
sudo mkdir -p /var/log/mysql
sudo chown mysql:mysql /var/log/mysql
sudo chmod 750 /var/log/mysql
sudo systemctl restart mariadb
sudo systemctl status mariadb
sudo ls -l /var/log/mysql
```

| 대상 | 권한 |
| --- | --- |
| 소유자(mysql) | 읽기·쓰기·탐색 |
| 그룹(mysql) | 읽기·탐색 |
| 기타 사용자 | 접근 불가 |

디렉터리의 실행 권한은 안에 있는 파일 경로를 탐색할 수 있는 권한이다. 파일을 읽으려면 디렉터리뿐 아니라 각 로그 파일의 읽기 권한도 필요하다. Logstash 계정이 error.log를 읽을 수 있는지 별도로 확인해야 하며, 이를 위해 무조건 모든 사용자에게 권한을 열어서는 안 된다. 실습 노트에는 재시작 후 active 상태와 로그 생성 준비가 기록되어 있다.

## 10. 테스트 DB 구성과 접근 보안

`sudo mysql -u root`로 접속한 뒤 `userdb`와 `users` 테이블을 생성하고 테스트 데이터를 입력했다.

```sql
CREATE DATABASE userdb;
USE userdb;
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name CHAR(20) NOT NULL,
  age INT,
  addr CHAR(50)
);
DESC users;
SELECT * FROM users;
```

실습에서는 세 개의 예제 레코드를 입력했다. 이러한 SQL 요청은 general log의 수집 대상이며 단순한 INSERT 세 건이 반드시 error log에 기록되는 것은 아니다. error log에서는 DB 시작과 경고 등 해당 로그의 기록 대상을 살펴봤다.

당시 원격 접속을 위해 `bind-address = 0.0.0.0`과 모든 호스트의 관리자 접속을 허용하는 설정도 사용했다. 그러나 이는 운영 서버의 권장 방식이 아니다. 이번처럼 로컬에서 데이터베이스의 로그 파일을 읽는 작업에는 DB를 외부에 개방할 필요가 없다. 원격 접속이 필요하면 접근할 인터페이스와 방화벽, 접속 호스트 및 필요한 최소 권한의 별도 계정을 구성한다.

## 11. MariaDB error.log 구조

MariaDB에서 작성되는 error.log의 한 줄은 다음과 같은 형태였다. 버전과 메시지를 포함한 로그 형식은 환경에 따라 달라질 수 있다.

```text
2026-07-01 10:51:23 0 [Note] Starting MariaDB 10.11.14-MariaDB ...
2026-07-01 10:51:23 0 [Warning] Access denied ...
```

| 원본 부분 | 추출할 필드 |
| --- | --- |
| 날짜 및 시간 | mytimestamp |
| 중간 숫자 | 패턴에서 매칭만 수행 |
| 대괄호 안 로그 레벨 | loglevel |
| 나머지 메시지 | msg |

이렇게 필요한 부분을 구분하면 Kibana에서 메시지 전체를 검색하는 것뿐 아니라 로그 레벨별 개수와 시간대별 발생 수를 확인할 수 있다.

## 12. Logstash로 실제 로그 수집

실습 파일은 `config/logstash-mariadb.conf`였고, file input에서 MariaDB error.log를 읽는다.

```text
input {
  file {
    path => "/var/log/mysql/error.log"
    start_position => "beginning"
    sincedb_path => "/dev/null"
  }
}

filter {
  grok {
    match => {
      "message" => "%{TIMESTAMP_ISO8601:mytimestamp} %{NUMBER} \[%{LOGLEVEL:loglevel}\] %{GREEDYDATA:msg}"
    }
  }
  date {
    match => ["mytimestamp", "yyyy-MM-dd HH:mm:ss"]
    target => "my_timestamp"
    timezone => "Asia/Seoul"
  }
  mutate {
    uppercase => ["loglevel"]
    remove_field => ["path", "message", "mytimestamp"]
  }
}

output {
  elasticsearch {
    hosts => ["localhost:9200"]
    index => "mariadb-error-%{+YYYY-MM-dd}"
  }
}
```

이 설정은 당시 구조를 설명하기 위해 정리한 예시다. date의 달력 연도 표기를 조정했으며 인덱스 이름은 당시 설정 그대로다. `GREEDYDATA`는 나머지 메시지를 추출한다. 로그 자체에 밀리초 또는 시간대가 포함되는 환경이라면 실제 입력에 맞는 날짜 포맷이 추가로 필요하다.

원본 실습은 필드 정리를 위해 원본 message를 삭제하고 `/dev/null`을 사용했다. 운영에서는 실패 이벤트에 대한 조건 분기, 원문 보존, 읽은 위치 영속화, 로그 회전 대응, Elasticsearch 인증 및 TLS를 추가로 고려해야 한다. 위 로컬 Elasticsearch 주소는 당시 격리 실습 기준이다.

## 13. 실행 및 Elasticsearch 저장 확인

Logstash 7.10.1 설치 디렉터리에서 실습 설정 파일을 지정해 실행했다.

```bash
./bin/logstash -f config/logstash-mariadb.conf --log.level error
```

`--log.level error`는 로그 출력을 줄이기 위한 옵션이다. 설정 오류를 조사할 때는 출력 수준을 올려 필요한 진단 정보를 확인할 수 있다. 필요하면 시작 전 `--config.test_and_exit`로 설정의 기본 구문을 확인하되 실제 파일 읽기나 패턴 성공을 보장한다고 보지 않는다.

Kibana Dev Tools에서 인덱스 목록과 문서를 확인했다.

```http
GET _cat/indices?v
GET mariadb-error-2026-07-01/_search
```

수업 기록에 나타난 인덱스는 `mariadb-error-2026-07-01`이다. 인덱스 존재는 수집이 시작되었음을 보여주지만 개별 로그 파싱이 정상이라는 뜻은 아니므로 문서 필드와 실패 태그를 확인해야 한다.

| 필드 | 확인할 값 |
| --- | --- |
| loglevel | NOTE, WARNING |
| msg | MariaDB 로그 메시지 |
| my_timestamp | 원본 발생 시각을 날짜형으로 변환한 값 |
| @timestamp | 이 설정에서 Logstash의 이벤트 생성 시각 |
| host | 로그 수집 호스트 정보 |

원본 로그 시간 예시 `2026-07-01 10:51:23`은 한국 시간으로 해석하면 `2026-07-01T01:51:23.000Z`가 된다. 정확한 전체 문서 수·레벨별 개수는 기록에 남아 있지 않아 특정 수치로 단정하지 않는다.

## 14. 인덱스 날짜와 실제 로그 날짜의 관계

![원본 발생 시각을 Kibana 시간 필터에 사용하고 수집 시각으로 인덱스 날짜를 결정하는 관계](../../images/kt-cloud-bootcamp-20260701/mariadb-index-time.svg)

`mariadb-error-%{+YYYY-MM-dd}`의 날짜 부분은 별도로 만든 `my_timestamp`가 아니라 이벤트의 `@timestamp`를 기반으로 만들어지는 포맷이다. UTC 기준 날짜가 사용되므로 한국 시간 자정 근처의 수집이나 과거 로그 재수집에서는 원본 로그 날짜와 인덱스 이름의 날짜가 다를 수 있다.

원본 발생일 기준으로 인덱스를 나누려면 원본 시간으로 `@timestamp`를 설정할지, 별도 필드를 바탕으로 인덱스명을 구성할지 정해야 한다. 보존 기간이나 삭제 정책도 어떤 시간을 기준으로 적용할지 먼저 결정한다.

## 15. Kibana Index Pattern과 Discover

Elasticsearch의 인덱스는 실제 문서를 저장하는 논리 단위다. Kibana 7.10.1에서는 Index Pattern을 만들어 검색하고 시각화할 데이터 소스를 지정했다. 이후 버전의 Kibana에서는 Data View라는 명칭도 사용한다.

실습 패턴은 `mariadb-error-*`였다. 날짜별 인덱스를 각각 선택하지 않고 동일한 접두사로 검색할 수 있다.

1. Stack Management에서 Index Pattern을 생성한다.
2. `mariadb-error-*`로 대상 인덱스를 지정한다.
3. 원본 발생 시각 분석에 적합한 날짜형 필드를 Time field로 선택한다. 이번 설정에서 사용하는 이름은 `my_timestamp`다.
4. Discover에서 해당 패턴을 선택하고 시간 범위를 조정한다.
5. 로그 레벨·메시지·시간 필드가 보이는지 확인한다.

실습 기록은 `my_timestamp` 계열 필드를 선택한 흐름을 설명한다. 화면의 정확한 필드명은 설정에 따라 달라질 수 있으므로 실제 매핑과 date target을 대조한다. 데이터가 보이지 않는 경우에는 시간 범위를 충분히 넓히고, `_search`로 저장 여부부터 확인할 수 있다.

## 16. TSVB로 시간대별 로그 분석

![MariaDB 인덱스에서 시간 범위를 선택한 뒤 Count 및 로그 레벨별 TSVB 집계로 이어지는 구조](../../images/kt-cloud-bootcamp-20260701/mariadb-tsvb-scope.svg)

TSVB(Time Series Visual Builder)는 시간 흐름을 기준으로 문서 수나 집계값을 시각화하는 Kibana 도구다. 수업에서는 Dashboard에서 TSVB를 선택하여 MariaDB 로그 발생량과 로그 레벨별 집계를 구성했다.

| 설정 | 확인할 내용 |
| --- | --- |
| Index Pattern | mariadb-error-* |
| Time field | 원본 발생 시각 날짜형 필드 |
| Interval | 분석 목적에 맞는 시간 구간 |
| Metric | Count(문서 수) |
| Group by | 로그 레벨의 집계 가능한 keyword 필드 |

`loglevel.keyword`는 정확한 문자열 기준으로 집계하는 예시다. 실제 필드 매핑에 keyword 하위 필드가 없다면 집계 가능한 필드 또는 매핑을 확인해야 한다.

NOTE는 서버 시작과 같은 정보성 메시지에서도 발생할 수 있다. WARNING은 주의가 필요한 상태를 나타내지만 경고 한 건이 반드시 장애를 뜻하지는 않는다. 시간대별 변화량을 보고 해당 구간의 상세 메시지를 다시 확인해야 한다.

원본에는 Discover와 TSVB에서 시간대별·로그 레벨별 확인 과정이 기록되어 있지만 정확한 그래프 값과 저장한 Dashboard 이름은 확인되지 않는다. 특정 발생 건수나 이름을 실제 결과로 재현하지 않았다.

## 17. 로그 수집 장애 점검

| 증상 | 우선 확인 |
| --- | --- |
| MariaDB 재시작 실패 | 설정 문법, 서비스 로그, 디렉터리 소유권 |
| 로그 파일 없음 | 로그 유형 활성화, 경로, 서버의 기록 권한 |
| Logstash 입력 없음 | 실행 계정의 파일 읽기 권한, path, sincedb |
| _grokparsefailure | 원본 한 줄과 실제 패턴·구분자 |
| _dateparsefailure 또는 시간 이상 | date match·target·timezone, 예상 UTC 값 |
| 인덱스 생성 안 됨 | Logstash 출력 및 Elasticsearch 상태·접속 설정 |
| Discover·TSVB 비어 있음 | 시간 범위, Time field, Index Pattern, 실제 문서 |
| 레벨별 집계 안 됨 | uppercase 적용, keyword 매핑, 필드 삭제 여부 |

데이터를 재수집하는 조치는 중복 인덱싱을 일으킬 수 있으므로 기존 이벤트와 읽기 위치를 먼저 확인한다. 운영 서비스에서는 파싱 실패 데이터를 버리지 않고 별도 보존하여 추후 패턴 수정과 재처리에 사용할 수 있게 한다.

## 18. 수집에서 시각화까지

이번 수업의 전체 과정은 MariaDB 로그 발생, Logstash 파일 수집, grok·date·mutate로 필드 구성, Elasticsearch 저장, Kibana 검색 및 시각화 순서였다. 로그 수집이 정상인지 확인하는 기준은 단순히 프로세스가 실행되거나 인덱스가 존재하는 것이 아니라, 필요한 필드가 일관된 형태로 저장되고 원본 이벤트 시각으로 조회할 수 있는지까지 확인하는 것이다.

다음 단계의 운영 모니터링에서는 로그 회전과 보존, 파싱 실패, 접근 권한, 수집 지연 및 서비스별 로그 형식 차이를 함께 고려한다.

## 참고자료

- Elastic: [Grok filter](https://www.elastic.co/docs/reference/logstash/plugins/plugins-filters-grok), [Mutate filter](https://www.elastic.co/docs/reference/logstash/plugins/plugins-filters-mutate), [Date filter](https://www.elastic.co/docs/reference/logstash/plugins/plugins-filters-date), [File input](https://www.elastic.co/docs/reference/logstash/plugins/plugins-inputs-file)
- Elastic: [이벤트 필드 및 시간 포맷](https://www.elastic.co/docs/reference/logstash/event-dependent-configuration), [Date 필드](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/date), [Keyword 필드](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/keyword), [TSVB](https://www.elastic.co/docs/explore-analyze/visualize/legacy-editors/tsvb)
- MariaDB: [로그 개요](https://mariadb.com/docs/server/server-management/server-monitoring-logs/overview-of-mariadb-logs), [Error log](https://mariadb.com/docs/server/server-management/server-monitoring-logs/error-log), [General query log](https://mariadb.com/docs/server/server-management/server-monitoring-logs/general-query-log), [Slow query log](https://mariadb.com/docs/server/server-management/server-monitoring-logs/slow-query-log/slow-query-log-overview)

공식 문서는 2026-12-25 확인. 당시 7.10.1 실습 화면과 현재 문서의 UI 및 버전별 동작은 구분한다.
