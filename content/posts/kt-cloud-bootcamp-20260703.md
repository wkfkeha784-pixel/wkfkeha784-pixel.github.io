---
title: "07.03 - Beats 로그와 메트릭 수집, 장애 대응"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.03"
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 8주차"]
record_type: "daily"
study_date: "2026-07-03"
slug: "kt-cloud-bootcamp-20260703"
tags: ["Beats", "Filebeat", "Metricbeat", "Elasticsearch", "Kibana", "MariaDB", "Apache", "Docker"]
description: "Beats를 이용한 MariaDB·Apache 로그, DB 및 컨테이너 메트릭 수집과 Metricbeat 서비스 장애 대응 실습."
---

[전체 학습기록](../kt-cloud-bootcamp/) · [6월 29일 학습기록](../kt-cloud-bootcamp-20260629/)

Elasticsearch에서 데이터를 검색하고 Logstash로 로그를 가공하는 데 이어, 서버마다 수집기를 설치해 로그와 메트릭을 중앙으로 전달하는 방법을 배웠다. 이번 실습은 Elasticsearch와 Kibana가 준비된 환경에서 MariaDB, Apache, Docker의 데이터를 Beats로 수집하는 과정이다.

## 1. Beats를 사용하는 이유

서비스가 여러 서버에 분산되면 장애가 발생했을 때 각 서버에 접속해 로그를 읽고 자원 상태를 확인해야 한다. 중앙 수집 환경에서는 요청 시간, 호스트, 서비스 이름 등을 기준으로 여러 서버의 데이터를 함께 조회할 수 있다.

| 구성 요소 | 역할 | 데이터 예시 |
| --- | --- | --- |
| Filebeat | 로그 파일에서 이벤트 수집 | Apache access/error log, MariaDB slow log |
| Metricbeat | 시스템·서비스 상태를 주기적으로 조회 | CPU, 연결 수, 컨테이너 메모리 |
| Logstash | 필요에 따라 수신·파싱·변환 | Grok, 필드 정규화 |
| Elasticsearch | 문서 저장, 검색 및 집계 | 오류 코드별 요청 수 |
| Kibana | 검색 결과와 지표 확인 | Discover, Dashboard |

Beats에서 Elasticsearch로 직접 전송할 수도 있고, 별도 가공이 필요하면 Logstash를 중간에 둘 수 있다. 같은 이벤트를 중복 수집하거나 ingest pipeline을 빠뜨리지 않도록 경로를 먼저 결정해야 한다.

![Filebeat의 파일 수집과 Metricbeat의 상태 조회가 Elasticsearch로 전달되는 경로](../../images/kt-cloud-bootcamp-20260703/beats-collection-flow.svg)

## 2. 로그와 메트릭은 어떻게 다른가

로그는 특정 시점에 발생한 사건의 기록이고, 메트릭은 일정 간격으로 측정한 상태 값이다. 웹 응답 지연을 조사한다면 요청별 URL, 상태 코드, 오류 메시지는 로그에서 확인하고 CPU, 처리량, 연결 상태의 변화는 메트릭에서 확인한다.

| 대상 | Filebeat | Metricbeat |
| --- | --- | --- |
| MariaDB | error log, slow query log | DB status, 연결·질의 관련 지표 |
| Apache | access log, error log | mod_status 서버 상태 |
| Docker | 컨테이너 로그는 별도 입력 구성 | Docker API의 CPU·메모리·디스크·네트워크 |

로그가 없다고 해서 서비스가 정상이라는 뜻은 아니다. 메트릭도 수집 주기에 따라 순간적인 장애를 놓칠 수 있으므로 두 데이터를 같은 시간 범위에서 비교하는 것이 좋다.

## 3. Filebeat 설치와 전송 설정

수업에서는 Elastic Stack에 맞춰 Filebeat 7.10.1을 설치했다. 다음은 당시 사용한 패키지와 로컬 Elasticsearch 구성을 정리한 것이다. 7.10.1은 과거 실습 버전이며 새 환경에는 지원 중인 호환 버전을 선택한다.

```bash
sudo apt install filebeat=7.10.1
```

설정 파일은 `/etc/filebeat/filebeat.yml`이다. 수집 모듈의 설정과 Elasticsearch 전송 목적지는 서로 다른 항목이다.

```yaml
setup.kibana:
  host: "localhost:5601"

output.elasticsearch:
  hosts: ["localhost:9200"]
```

다른 서버에서 실행한다면 localhost는 그 수집기 자신을 가리키므로 중앙 Elasticsearch/Kibana의 실제 접근 가능한 주소를 지정해야 한다. 현대 운영 환경에서는 TLS와 인증, 최소 권한도 설정한다.

```bash
sudo filebeat setup -e
sudo systemctl enable --now filebeat
sudo systemctl status filebeat
```

`setup`은 템플릿이나 대시보드 등 초기 자산을 설정하는 과정이다. 실시간 수집은 Filebeat 서비스가 수행한다. 대시보드를 등록할 때 필요한 권한과 계속 데이터를 쓰는 계정의 권한은 구분하는 것이 좋다.

## 4. MariaDB 로그를 Filebeat로 수집

Filebeat의 mysql 모듈을 사용해 MariaDB의 오류 로그와 느린 쿼리 로그를 읽었다. DB에 직접 SQL 접속하는 수집 방식은 아니다. 로그 파일에 읽을 수 있는 이벤트가 실제로 기록되어야 한다.

모듈 파일은 `/etc/filebeat/modules.d/mysql.yml`이며, 비활성 상태에서는 `.disabled` 확장자가 붙어 있다. 실습에서 사용한 주요 설정은 다음과 같다.

```yaml
- module: mysql
  error:
    enabled: true
    var.paths: ["/var/log/mysql/error.log"]
  slowlog:
    enabled: true
    var.paths: ["/var/log/mysql/slow.log"]
```

```bash
sudo filebeat modules enable mysql
sudo filebeat modules list
sudo filebeat test config -e
sudo systemctl restart filebeat
sudo systemctl status filebeat
```

실습에서는 Filebeat 서비스가 `active (running)` 상태가 된 것을 확인하고 Kibana의 `filebeat-*` 데이터 조회 흐름을 살펴보았다. 실제 로그 경로는 MariaDB 설정과 배포판마다 다르고, slow log를 쓰지 않는 환경이라면 모듈을 켜도 해당 이벤트는 생기지 않는다.

## 5. Rocky Linux에서 Apache 준비

별도 Rocky Linux Web 서버에 Apache를 설치하고 HTTP 응답을 확인했다.

```bash
sudo yum -y install httpd
sudo systemctl enable --now httpd
curl http://127.0.0.1/
```

실습에서는 문서 루트에 HELLO 문자열을 넣고 curl 응답에서도 해당 문자열을 확인했다. 이후 수집 대상으로 Apache의 access log와 error log를 사용했다. 수업 중 방화벽을 중지한 구성도 있었지만, 운영 서버에서는 방화벽 자체를 끄지 않고 필요한 통신만 허용해야 한다.

## 6. Apache 로그 수집

Rocky Linux의 Apache 로그 경로는 Debian 계열과 다르다. 이번 환경에서는 `/var/log/httpd/` 아래 파일을 사용했다.

```yaml
- module: apache
  access:
    enabled: true
    var.paths: ["/var/log/httpd/access_log"]
  error:
    enabled: true
    var.paths: ["/var/log/httpd/error_log"]
```

Filebeat와 Metricbeat도 Rocky Linux에 맞는 RPM 패키지로 설치했다. 수업 버전은 7.10.1이었다. 외부 패키지를 설치할 때는 공식 저장소나 공식 배포 파일을 사용하고 서명과 호환성을 확인하는 편이 안전하다.

```bash
sudo filebeat modules enable apache
sudo filebeat setup -e
sudo systemctl restart filebeat
```

Apache로 HTTP 요청을 보내면 access log가 추가된다. Kibana에서 `[Filebeat Apache] Access and error logs ECS` 대시보드와 Discover를 통해 요청 및 오류 이벤트를 확인하는 흐름을 학습했다.

## 7. Apache 상태 지표 수집

Apache의 `mod_status`는 현재 서버 상태를 조회할 수 있는 기능이다. Metricbeat의 apache 모듈은 이 HTTP endpoint에 접속한다.

```apache
<Location "/server-status">
    SetHandler server-status
    Require local
</Location>
```

설정 적용 전 문법을 확인하고 적용 후 로컬에서 endpoint가 열리는지 확인한다.

```bash
sudo apachectl configtest
sudo systemctl reload httpd
curl 'http://127.0.0.1/server-status?auto'
```

상태 페이지에는 처리량과 작업자 상태 등의 정보가 포함될 수 있으므로 외부에 무단 노출하지 않는다. `Require local`은 수집기가 같은 서버에서 실행되는 실습 환경에 적합하다.

```yaml
- module: apache
  metricsets: ["status"]
  period: 3s
  hosts: ["http://127.0.0.1"]
```

```bash
sudo metricbeat modules enable apache
sudo metricbeat setup -e
sudo systemctl restart metricbeat
```

수업에서는 `[Metricbeat Apache] Overview ECS`와 Filebeat 대시보드를 함께 살펴보았다. 두 모듈의 수집 주소는 Apache 로컬 주소이지만 output은 중앙 Elasticsearch 주소라는 점이 중요하다.

## 8. MariaDB 메트릭 수집

Metricbeat의 mysql 모듈은 DB에 접속해 상태값을 조회한다. Filebeat의 로그 수집과 달리 DB 계정과 연결 권한이 필요하다.

| 항목 | 의미 |
| --- | --- |
| status | 서버 상태와 연결, 질의 등 관련 상태값 |
| galera_status | Galera 환경에서 제공하는 복제·클러스터 관련 상태값 |
| period | 조회 간격 |
| hosts | DB 접속 대상, Elasticsearch 주소가 아님 |

수업에서는 동일 서버의 3306 포트에 접속하고 5초 간격으로 status와 galera_status를 설정했다. 아래는 당시 연결 구조를 유지하되 계정과 비밀번호를 설정 변수로 분리한 예시다. Galera 상태 수집은 실제 Galera 환경에서 지원되는 경우에 선택한다.

```yaml
- module: mysql
  metricsets: ["status", "galera_status"]
  period: 5s
  hosts: ["tcp(127.0.0.1:3306)/"]
  username: "${MYSQL_MONITOR_USER}"
  password: "${MYSQL_MONITOR_PASSWORD}"
```

당시 교실에서 관리자 계정으로 연결했던 설정과 달리, 운영에서는 전용 모니터링 계정과 선택한 metricset에 필요한 권한만 사용한다. 비밀번호는 Beats keystore 등 적절한 비밀 관리 수단으로 주입하고 저장소에 평문으로 기록하지 않는다.

실습에서는 테스트 DB와 테이블에 데이터를 삽입하며 DB 부하가 수집되는 흐름을 확인했다. Kibana의 `[Metricbeat MySQL] Database Overview`에서 연결 등의 상태 지표를 살펴봤으며, 특정 성능 수치까지 기록하지는 않았다.

## 9. Metricbeat 서비스 시작 실패

mysql 모듈 설정 후 Metricbeat 서비스가 시작되지 않는 상황이 발생했다. systemd에서 다음과 같은 상태가 표시되었다.

```text
Active: failed
Result: exit-code
Start request repeated too quickly.
```

마지막 문구는 서비스의 반복적인 시작 실패로 systemd의 시작 제한에 걸린 상태를 나타낸다. 이 문구 자체만으로 설정 오류, 접속 오류, 특정 모듈 문제 중 어느 것이 근본 원인인지 판단할 수는 없다.

수업에서는 기본 system 모듈과 mysql 모듈이 함께 활성화된 범위를 줄였다. system을 비활성화하고 mysql도 비활성화한 상태에서 설정을 점검한 뒤 다시 mysql을 활성화하고 서비스를 시작했다. 그 결과 `active (running)` 상태로 전환됐다.

여러 설정을 함께 변경했기 때문에 system 모듈 자체의 결함으로 확정할 근거는 없다. 목표 모듈만 남겨 문제 범위를 줄였다는 점이 핵심이다.

## 10. 서비스 실패 시 점검 순서

```bash
sudo metricbeat test config -e
sudo metricbeat test output -e
sudo metricbeat modules list
sudo systemctl status metricbeat
sudo journalctl -u metricbeat --no-pager -n 100
```

| 검사 | 확인하는 범위 |
| --- | --- |
| test config | YAML 및 설정 해석 오류 |
| test output | 전송 목적지 연결 |
| modules list | 실제 활성 모듈 |
| systemctl status | 서비스 실행 상태 |
| journalctl | 실패 전후의 구체적인 메시지 |

구성 문법이 정상이어도 모듈이 대상 DB 또는 HTTP endpoint에 연결하지 못할 수 있다. 원본 대상 접근과 Elasticsearch output을 구분해서 검사해야 한다. 서비스가 running으로 바뀐 뒤에도 최신 문서가 들어오는지 확인해야 수집을 검증할 수 있다.

## 11. Docker 컨테이너 메트릭 수집

별도 Docker 워커 서버에서 Metricbeat Docker 모듈을 구성했다. 먼저 Docker 서비스는 실행 중이지만 `docker ps`에 실행 중인 컨테이너가 없었고, `docker ps -a`에는 종료 상태의 컨테이너 세 개가 확인됐다.

테스트용 Nginx 컨테이너를 실행하고 curl로 응답을 확인했다. 당시에는 8080 포트를 호스트에 매핑했다. 다음처럼 로컬 주소로 한정하면 외부 테스트가 필요하지 않은 단독 환경에서 노출 범위를 줄일 수 있다.

```bash
docker run -d --name test-nginx -p 127.0.0.1:8080:80 nginx
docker ps
curl http://127.0.0.1:8080/
```

컨테이너가 존재하는 것과 실행 중인 것은 다르다. 종료된 컨테이너만 있는 상태에서 실행 컨테이너의 CPU나 네트워크 사용량이 정상적으로 표시되기를 기대할 수 없다.

## 12. 패키지 저장소와 APT 잠금

Docker 서버에서 처음 `apt install metricbeat=7.10.1`을 시도했을 때 패키지를 찾을 수 없었다. Elastic 7.x APT 저장소를 추가한 뒤 설치하는 과정에서는 unattended-upgrades가 잠금을 보유하고 있었다. 이후 `Setting up metricbeat (7.10.1)` 설치 메시지와 설정 디렉터리를 확인했다.

패키지를 찾지 못하는 오류와 잠금 오류는 다른 문제다.

| 증상 | 우선 확인 |
| --- | --- |
| Unable to locate package | 저장소 등록 여부, 패키지 목록 업데이트 |
| Version not found | 저장소에 해당 버전이 있는지 |
| Could not get lock | 다른 APT/dpkg 프로세스가 진행 중인지 |
| 설치 후 서비스 없음 | 실제 패키지 설치 상태와 서비스 등록 |

잠금 파일을 임의로 삭제하거나 자동 업데이트 프로세스를 무작정 종료하지 않는다. 정상 작업이 끝났는지 확인한 뒤 필요한 경우에만 패키지 상태를 복구한다. 당시 저장소 등록에 사용한 apt-key 방식은 현재 신규 환경에서는 권장되지 않는다. 배포판과 Elastic 공식 설치 지침의 키링 및 signed-by 방식을 따른다.

## 13. Docker module 설정

Metricbeat는 Docker 호스트의 Unix socket을 통해 Docker API에 연결한다.

```yaml
- module: docker
  metricsets: ["cpu", "diskio", "memory", "network"]
  hosts: ["unix:///var/run/docker.sock"]
  period: 10s
```

```bash
sudo metricbeat modules enable docker
sudo metricbeat test config -e
sudo metricbeat test output -e
sudo systemctl restart metricbeat
sudo systemctl status metricbeat
```

실습 기록에는 `Config OK`와 Docker 대시보드 확인 과정이 남아 있다. Docker socket에 접근할 수 있는 권한은 컨테이너 제어를 포함한 강한 호스트 권한으로 이어질 수 있다. 읽기 전용 마운트 표기만으로 API 호출 권한이 제한된다고 가정해서는 안 된다.

## 14. Kibana에서 데이터가 보이지 않는 경우

대시보드가 비어 있어도 Elasticsearch 자체 장애라고 단정할 수 없다. 원본부터 화면까지 한 단계씩 확인한다.

| 단계 | 확인 항목 |
| --- | --- |
| 원본 | 로그가 증가하는지, DB·Apache·Docker가 실행 중인지 |
| 수집 | 모듈 활성화, 권한, 수집 주소, 로그 경로 |
| 전송 | Elasticsearch 연결, 인증·TLS, output 설정 |
| 저장 | 해당 인덱스 또는 데이터 스트림에 최근 문서가 있는지 |
| 조회 | Kibana 데이터 뷰, 시간 필드, 시간 범위, 필터 |

특히 기존 로그는 현재 대시보드의 시간 범위에서 벗어날 수 있다. `@timestamp`와 원본 발생 시간을 구분하고, 최근에 생성한 테스트 이벤트를 기준으로 파이프라인을 점검한다.

## 15. 운영 관점에서 본 수집 구성

Filebeat와 Metricbeat를 함께 이용하면 요청 실패가 늘어나는 시점의 시스템 및 서비스 상태를 비교할 수 있다. 하지만 모든 로그와 모든 지표를 무조건 수집하는 것이 효율적이지는 않다. 장애 조사에 필요한 필드, 수집 주기, 보존 기간, 장비 부하와 민감정보 포함 여부를 먼저 판단해야 한다.

예를 들어 DB slow log는 느린 요청을 조사하는 데 유용하지만 수집된 SQL에 민감정보가 포함될 수 있다. Apache 상태 지표는 서비스 상태 변화에 유용하고, Docker 메트릭은 어떤 컨테이너의 자원 사용량이 증가했는지 판단하는 데 도움이 된다. 같은 시간 범위와 호스트·서비스 식별자를 사용하면 원인 범위를 좁히기 쉽다.

이번 실습의 핵심은 수집기를 설치하는 데서 그치지 않고 원본 데이터, 수집 모듈, 중앙 전송, Kibana 조회까지 각 단계의 역할을 구분하는 것이다. Metricbeat 시작 실패 사례에서도 여러 조건을 한꺼번에 바꾸기보다 하나씩 확인해야 원인과 해결책을 정확하게 설명할 수 있다.

## 참고자료

당시 수업 환경은 Elastic Stack 7.10.1이었다. 아래 공식 문서는 수집 역할과 보안 원칙을 복습하기 위한 현재 문서이며, 설치 옵션은 실제 사용 버전의 문서와 함께 확인한다.

- [Elastic - Metricbeat](https://www.elastic.co/docs/reference/beats/metricbeat)
- [Elastic - Filebeat MySQL module](https://www.elastic.co/docs/reference/beats/filebeat/filebeat-module-mysql)
- [Elastic - Metricbeat MySQL module](https://www.elastic.co/docs/reference/beats/metricbeat/metricbeat-module-mysql)
- [Elastic - Metricbeat Docker module](https://www.elastic.co/docs/reference/beats/metricbeat/metricbeat-module-docker)
- [Apache HTTP Server - mod_status](https://httpd.apache.org/docs/2.4/mod/mod_status.html)
- [Docker Engine security](https://docs.docker.com/engine/security/)
