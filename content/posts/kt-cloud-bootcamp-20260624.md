---
title: "06.24 - GitHub Fork·PR 및 Elasticsearch·Kibana 설치"
date: 2026-12-07
draft: false
record_period: "학습일 2026.06.24"
description: "GitHub Fork와 Pull Request 협업, Elastic Stack의 구조 및 Elasticsearch·Kibana 실습 기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 7주차"]
record_type: "daily"
study_date: "2026-06-24"
slug: "kt-cloud-bootcamp-20260624"
tags: ["KT Cloud Bootcamp", "Git", "GitHub", "SourceTree", "Pull Request", "Elastic Stack", "Elasticsearch", "Kibana", "Logstash", "Beats", "Kubernetes"]
---

전날에는 Git Bash와 SourceTree로 로컬 저장소의 변경 이력을 기록하고 기능 브랜치를 병합했다. 24일 오전에는 원본 저장소를 직접 수정하지 않고 Fork와 Pull Request로 변경을 제안하는 방법을 실습했다. 이후 Elastic Stack의 구성요소를 배우고 Elasticsearch와 Kibana를 설치하는 수업으로 넘어갔다.

[7주차 학습기록](../kt-cloud-bootcamp-week-07/) · [전체 학습기록](../kt-cloud-bootcamp/)

당시 메인 노트와 일일·주간 복습을 기준으로 정리했다. 실습 결과는 당시 기록에 남은 관찰이며 원시 화면이나 터미널 출력 전체를 재현한 것은 아니다. 계정명·실명·개인 파일명·실습 주소는 예시로 치환하거나 생략했다. 용어의 한글 발음은 근사 표기다.

## 1. Git 협업 실습에서 로그 분석으로

[6월 23일 Git 학습기록](../kt-cloud-bootcamp-20260623/)에서는 같은 원격 저장소를 여러 작업 사본에서 사용했다. 이번에는 작업자가 원본과 별도의 원격 저장소를 갖는다는 점이 다르다.

| 수업 범위 | 다룬 내용 |
| --- | --- |
| GitHub 협업 | 개인 Fork, SourceTree의 Clone·Commit·Push, PR 생성 |
| 관리자 관점 | 변경 검토·코멘트·병합, 이력과 기여자 확인 시연 |
| 로그 분석 개요 | Elastic Stack 구성요소와 검색 구조 |
| 배포 구조 | Kubernetes Manifest 예시 해석 |
| 직접 설치 | VM에 Elasticsearch·Kibana 7.10.1 설치, 접속 및 샘플 데이터 확인 |

Git에서 관리하는 대상은 코드와 설정의 변경 이력이다. Elastic Stack에서 다루는 대상은 실행 중인 시스템에서 발생하는 로그와 이벤트 등이다. 인프라 운영에서는 변경 전후의 이력과 실제 서비스 상태를 각각 확인해야 한다.

## 2. Fork와 원본 저장소의 관계

**Fork(포크)**는 GitHub의 원본 저장소와 연결된 별도 원격 저장소를 생성하는 기능이다. 작업자는 자신의 Fork에서 변경을 준비하고 원본 저장소에 반영을 제안할 수 있다. 원본의 공개 범위와 조직 정책에 따라 Fork 생성 조건은 달라진다.

| 구분 | 작업 범위 | 역할 |
| --- | --- | --- |
| Fork | GitHub의 원격 저장소 | 원본과 별도의 저장소에서 작업 |
| Clone(클론) | 원격 → 로컬 | 파일과 Git 이력을 다루는 작업 사본 생성 |
| Branch(브랜치) | 저장소의 커밋 참조 | 변경 단위로 작업 줄기 분리 |
| Pull Request(PR, 풀 리퀘스트) | GitHub의 변경 제안 | 대상 브랜치에 반영할 변경 검토 |

### 당시 Fork 생성

원본 `test1` 저장소에서 Fork 버튼을 눌러 내 계정에 `test1`을 만들었다. 아래 이름은 설명용이다.

| 위치 | 예시 이름 |
| --- | --- |
| 원본 저장소 | `upstream-owner/test1` |
| 개인 Fork | `learner/test1` |
| 로컬 작업 사본 | `forkedtest1` |

생성 후 개인 저장소 화면에 `forked from`이라는 원본 연결 정보가 표시됐다. 이는 Fork의 출처를 보여주며 두 저장소의 브랜치가 항상 같은 커밋을 가리킨다는 뜻은 아니다.

Fork 생성 화면에는 `Copy the main branch only` 옵션도 있었다. 기본 브랜치만 복사하는 옵션이며 이름은 기본 브랜치에 따라 달라진다. 당시 원본에는 `main`과 `master`가 모두 있었고 이후 SourceTree에서도 두 원격 추적 브랜치가 보였다. 옵션의 실제 선택 여부는 기록으로 확인되지 않는다.

## 3. SourceTree에서 Fork 작업 사본 만들기

### Clone과 원격 대상 확인

Windows의 SourceTree에서 Clone 메뉴를 열고 개인 Fork URL을 입력했다. 로컬 폴더는 `forkedtest1`로 지정했다. Clone 후에는 `Dockerfile`과 `index.html`이 보였다.

| 확인 항목 | 당시 관찰 |
| --- | --- |
| 로컬 브랜치 | `main` |
| 원격 추적 브랜치 | `origin/main`, `origin/master` |
| 기본 원격 `origin` | 개인 Fork 저장소 |
| 기존 파일 | `Dockerfile`, `index.html` |

`origin`은 원본을 뜻하는 고정된 역할이 아니라 일반적으로 Clone한 원격에 붙는 이름이다. 개인 Fork를 Clone했으므로 `origin/main`에 Push해도 원본의 `main`은 바뀌지 않는다.

### 파일을 추가하고 Push

로컬 폴더에 협업 테스트용 텍스트 파일을 만들고 SourceTree에서 스테이징했다. 커밋 메시지는 `협업테스트`로 작성했으며 커밋 창에서 `origin/main`에 즉시 Push하는 옵션을 선택했다.

GitHub의 개인 Fork 화면으로 돌아가 새 파일과 커밋 메시지를 확인했다.

| 위치 | 당시 확인한 파일 |
| --- | --- |
| 원본 `main` | `Dockerfile`, `index.html` |
| 개인 Fork `main` | 기존 두 파일, 협업 테스트 파일 |

Fork 화면의 `1 commit ahead` 표시는 비교 대상 원본 브랜치에서 도달할 수 없는 커밋이 개인 Fork에 하나 있다는 의미다. 수정한 파일이나 줄 수를 나타내는 값은 아니다. 변경 제안이 준비됐지만 원본에 병합된 상태는 아니었다.

### GUI 작업에 대응하는 복습 명령

당시 개인 실습은 SourceTree와 GitHub 웹에서 진행했다. 아래는 같은 작업의 **미실행 CLI 복습 예시**다. URL은 설명용이며 실제로 만든 쓰기 권한이 있는 테스트 Fork 주소로 바꿔야 한다.

```bash
git clone https://github.com/learner/test1.git forkedtest1
cd forkedtest1
git remote -v
git branch -a
printf '%s\n' '이것은 협업 테스트 입니다.' > collaboration-test.txt
git add collaboration-test.txt
git commit -m "협업테스트"
git push origin main
```

`git remote -v`와 `git branch -a`는 대상 확인용이다. 위의 Push까지 성공해도 원본에는 별도의 반영 과정이 필요하다.

## 4. Pull Request의 base와 head

개인 Fork의 변경을 제안하기 위해 GitHub의 Pull requests → New pull request로 이동했다. 비교 화면에서 받는 쪽과 보내는 쪽을 확인했다.

| 필드 | 의미 | 이번 실습 방향(예시) |
| --- | --- | --- |
| base repository | 변경을 받을 저장소 | `upstream-owner/test1` |
| base branch | 변경을 받을 브랜치 | `main` |
| head repository | 변경을 보낼 저장소 | `learner/test1` |
| compare branch | 변경을 보낼 브랜치 | `main` |

방향은 개인 Fork의 `main`에서 원본의 `main`으로 향한다. 두 브랜치 이름이 같더라도 저장소가 다르기 때문에 브랜치 이름만 보고 선택하면 안 된다.

비교 화면에서 `Able to merge`와 함께 자동 병합이 가능하다는 안내를 확인했다. 당시 비교한 변경에서 Git 병합 충돌이 없다는 의미다.

| 상태 | 확인하는 내용 |
| --- | --- |
| Able to merge | 비교 시점의 병합 가능성 |
| Open PR | 변경 제안이 열려 있는 상태 |
| 승인·검사 통과 | 저장소가 요구하는 조건의 충족 여부 |
| Merged | 실제 대상 브랜치에 변경이 반영된 상태 |

**병합 가능과 병합 완료는 다르다.** 충돌이 없어도 리뷰 승인, CI 검사, 권한 또는 최신 브랜치 조건이 남아 있을 수 있다. 이후 원본이 바뀌면 충돌 여부도 달라질 수 있다.

![원본과 개인 Fork 및 로컬 작업 사본 사이의 Fork·Clone·Push·PR 방향과 개인 병합 미확인 범위](../../images/kt-cloud-bootcamp-20260624/git-fork-pr.svg)

## 5. PR 제목·설명과 리뷰 기록

개인 Fork에서 원본으로 PR을 만들면서 제목과 설명을 입력했다. 당시에는 자신을 소개하고 협업 테스트 파일의 병합을 요청했다. 실명이 포함된 제목과 설명 원문은 옮기지 않았다.

실무에서는 제목만으로 변경 목적을 알 수 있는 편이 좋다. 이번 작업을 설명하는 작성 형식의 예시는 다음과 같다.

```text
제목: 협업 테스트 파일 추가

변경 내용: collaboration-test.txt 추가
목적: Fork 기반 변경 제안 절차 확인
확인 요청: 새 파일 및 내용 검토
테스트: 파일과 커밋 확인, 자동화 테스트 미실행
```

이는 복습용 작성 예시이며 실제 제출한 PR 원문이 아니다. 원본 저장소의 PR 목록에서는 여러 수강생의 요청과 PR 번호, 제목, 작성자, Open 상태를 확인했다. 관리자는 변경 파일과 Diff(디프, 추가·삭제된 줄)를 검토할 수 있다.

### 코멘트와 승인

강사 시연에서는 관리자 관점에서 PR을 확인하고 긍정적인 코멘트를 남기는 모습을 봤다. 현재 공식 문서에 따른 리뷰와 Git 기록의 차이는 다음과 같다.

| 구분 | 역할 |
| --- | --- |
| 일반 PR 코멘트 | 질문, 설명, 변경 의견 |
| Review: Comment | 승인이나 수정 요청을 명시하지 않는 리뷰 |
| Review: Approve | 변경을 승인한다는 의사 표시 |
| Review: Request changes | 수정이 필요하다는 리뷰 |
| Status check | CI 등 자동 검사 결과 |
| Merge commit message | 병합 커밋 생성 시 Git 이력에 남는 메시지 |

긍정적인 코멘트를 남겼다고 정식 승인까지 수행한 것은 아니다. 리뷰와 자동 검사가 실제 필수 조건으로 설정됐는지도 별도로 확인해야 한다.

## 6. 병합 후 이력과 기여자 확인

### 강사 시연에서 본 병합

강사는 원본 저장소 관리자 관점에서 Merge pull request와 Confirm merge로 변경을 반영하는 과정을 보여줬다. 메인 노트에 남은 시연의 예시는 다음과 같다.

| 시연 항목 | 기록된 관찰 |
| --- | --- |
| 병합 대상 | `instructor.txt`가 포함된 변경 |
| 병합 후 원본 파일 | `Dockerfile`, `index.html`, `instructor.txt` |
| 커밋 화면 | `3 Commits` 표시, 기존·협업·병합 메시지 |
| Insights 화면 | `Contributors 2` 표시 |

원본의 커밋 이력에서는 변경 커밋과 병합 커밋을 구분할 수 있었다. PR 대화는 검토 과정의 근거가 되고 Git 이력은 실제 변경 시점을 찾는 근거가 된다.

GitHub는 저장소 설정에 따라 일반 merge commit 방식 외에도 squash 또는 rebase 방식으로 병합할 수 있다. 모든 PR에서 별도의 병합 커밋이 생기는 것은 아니다. Git 이력 차이는 전날 학습기록의 병합 절을 참고하면 된다.

### Contributors와 프로필 Pin

원본 저장소의 Insights → Contributors에서는 기본 브랜치에 반영된 커밋의 기여자를 확인할 수 있다. 강사는 프로필에서 Customize your pins로 저장소를 고정하는 기능도 보여줬다.

공식 문서상 Contributors 그래프에는 기본 브랜치 포함 여부, 커밋 작성자 이메일과 계정 연결, 상위 기여자 범위 등의 집계 조건이 있다. 병합 커밋 자체와 빈 커밋은 집계하지 않는다. PR의 병합만으로 개인의 표시 여부를 보장할 수는 없다.

> [!NOTE]
> 개인 실습으로 확인한 범위는 Fork 생성, 파일 추가·커밋·Push, 원본 대상 PR 생성 및 비교 화면이다. 병합 후 `instructor.txt`와 기여자 두 명이 표시된 화면은 강사 시연의 예시다. 내 테스트 파일의 최종 병합, 내 계정의 Contributor 등재, 개인 프로필 Pin 설정 완료는 당시 남은 기록으로 확인되지 않는다.

## 7. 협업 방식과 저장소 보호

| 방식 | 적합한 상황 | 고려할 점 |
| --- | --- | --- |
| 같은 저장소의 feature branch + PR | 쓰기 권한이 있는 팀원 | 기준 브랜치 보호와 리뷰 정책 |
| Fork + PR | 외부 기여자, 원본 쓰기 권한 분리 | Fork 생성 권한 및 원본 변경 동기화 |

작은 팀에서는 하나의 저장소 안에서 브랜치를 나누는 방법도 충분히 사용할 수 있다. 원본에 쓰기 권한을 부여하기 어려우면 Fork 방식이 유용하다. 당시 팀 프로젝트에 적용할 두 방법도 비교했지만 실제 채택이나 운영 결과를 이번 실습의 성과로 기록하지는 않는다.

기준 브랜치의 직접 Push를 제한하고 필요한 승인 수와 CI 상태 검사 및 대화 해결 조건을 정할 수 있다. Fork와 PR 사용 자체가 이러한 정책을 자동으로 보장하지는 않는다.

### Fork와 원본 동기화

원본 저장소가 바뀌어도 개인 Fork의 브랜치는 자동으로 같은 커밋을 가리키지 않을 수 있다. 원본 변경을 확인하고 필요하면 GitHub의 Sync fork 기능이나 Git의 별도 원격 설정을 사용할 수 있다.

원본에 `upstream`이라는 별도 원격 이름을 붙이고 `origin`은 개인 Fork에 유지하는 방식이 흔하다. 이번 실습에서 `upstream` 등록, 동기화·충돌 해결을 실제 실행한 증거는 없다.

## 8. Elastic Stack과 중앙 로그 분석

Git 협업 실습 이후 Elastic Stack 수업을 시작했다. **Elastic Stack(일래스틱 스택)**은 로그, 이벤트, 메트릭 등 데이터를 수집·처리하고 검색·분석하는 도구 묶음이다. ELK는 Elasticsearch, Logstash, Kibana의 첫 글자를 딴 표현이며 수업에서는 Beats도 함께 배웠다.

서버가 여러 대라면 각 로그 파일만 열어 같은 시간대의 장애를 추적하기 어렵다. 웹 서버의 HTTP 500 응답과 애플리케이션 오류가 언제 함께 발생했는지 비교하려면 중앙 수집과 시간 기준 검색, 시각화가 도움이 된다.

| 도구 | 발음 | 주 역할 |
| --- | --- | --- |
| Elasticsearch | 일래스틱서치 | 문서 색인·저장·검색 및 분석 |
| Logstash | 로그스태시 | 이벤트 수집·파싱·변환·전달 |
| Kibana | 키바나 | 검색 UI, 관리, 시각화 및 대시보드 |
| Beats | 비츠 | 호스트별 목적에 맞는 경량 수집기 |

강의에서 설명한 대표 흐름을 요청 방향과 데이터 방향으로 나누면 다음과 같다.

```text
서버/애플리케이션
    → Beats → Logstash → Elasticsearch (저장·색인)

브라우저 → Kibana → Elasticsearch (질의)
브라우저 ← Kibana ← Elasticsearch (응답)
```

Elasticsearch가 Kibana로 모든 원본 로그를 계속 보내는 구조가 아니라 Kibana가 필요한 데이터를 요청해 화면에 표현한다. Logstash와 Beats를 항상 함께 구성해야 하는 것도 아니다.

![서버에서 Elasticsearch로 향하는 수집 경로와 브라우저에서 Kibana를 거치는 검색 요청 및 응답 방향](../../images/kt-cloud-bootcamp-20260624/elastic-stack-flow.svg)

## 9. Elasticsearch의 문서와 역인덱스

Elasticsearch는 Apache Lucene(아파치 루씬)을 기반으로 하는 분산 검색·분석 엔진이다. 문서를 JSON 형태로 다루고 검색에 필요한 자료 구조를 만든다.

**JSON(JavaScript Object Notation, 제이슨)**은 키와 값 등의 구조로 데이터를 표현하는 형식이다. 수업에서 본 문서 형태의 예시는 다음과 같다.

```json
{
  "name": "kim",
  "age": 20,
  "city": "seoul"
}
```

이 객체는 Document(도큐먼트, 문서) 한 건의 예다. `name`, `age`, `city`는 Field(필드)다. Index(인덱스)는 문서를 관리하는 논리적 단위다.

| 관계형 DB 용어 | Elasticsearch의 근사 대응 |
| --- | --- |
| Table | Index |
| Row | Document |
| Column | Field |
| Value | Value |

이는 처음 구조를 이해하기 위한 비유다. Elasticsearch의 Index가 관계형 데이터베이스의 테이블과 동일한 관계 모델이나 트랜잭션 동작을 제공한다는 의미는 아니다.

### Inverted Index(인버티드 인덱스, 역인덱스)

두 문서가 각각 다음 문자열을 갖는다고 가정한다.

| 문서 | 문자열 |
| --- | --- |
| D1 | hello world |
| D2 | hello elasticsearch |

분석된 용어를 기준으로 해당 용어가 들어 있는 문서를 찾을 수 있게 역방향의 자료 구조를 만든다.

| 용어 | 포함 문서 |
| --- | --- |
| hello | D1, D2 |
| world | D1 |
| elasticsearch | D2 |

이는 원리를 보여주는 단순한 예시다. 실제 역인덱스에는 검색에 필요한 추가 정보가 있을 수 있다.

문자열을 어떤 단위로 나눌지는 필드의 Mapping(매핑, 필드 타입과 처리 방법 정의)과 Analyzer(애널라이저, 텍스트 분석기)에 따라 달라진다. 모든 필드에 같은 텍스트 분석을 적용하지는 않는다. 숫자, 날짜, IP, 지리 정보 등도 각 타입에 적합한 색인과 검색 기능을 이용한다. 구체적인 매핑과 분석기 실습은 다음 수업에서 이어졌다.

## 10. 클러스터, 샤드와 REST API

Elasticsearch는 데이터를 여러 노드에 분산할 수 있다.

| 용어 | 의미 |
| --- | --- |
| Cluster(클러스터) | 하나 이상의 Elasticsearch 노드로 이루어진 시스템 |
| Node(노드) | 클러스터에 참여하는 Elasticsearch 실행 인스턴스 |
| Shard(샤드) | 인덱스를 물리적으로 나눈 검색·저장 단위 |
| Primary Shard(프라이머리 샤드) | 해당 문서 집합의 기본 쓰기 처리 단위 |
| Replica Shard(레플리카 샤드) | Primary Shard의 복제 사본 |

Primary Shard 두 개에 각각 Replica 하나를 구성하고 여러 노드에 배치한다고 가정하면 각 문서는 하나의 Primary Shard에 속하며 복제 사본을 다른 노드에 둘 수 있다. 이는 설명용 구성으로 당시 실습의 실제 샤드 개수는 아니다.

복제본은 장애 시 Primary로 승격될 수 있고 검색 요청도 분담할 수 있다. 다만 노드 수, 복제 수, 실제 할당 상태가 적절해야 하며 복제가 백업을 대체하지는 않는다. 이날은 단일 VM에서 실행했고 여러 노드의 장애나 복제 동작을 직접 검증하지 않았다.

![두 노드에 Primary 두 개와 각각의 Replica를 서로 다른 노드에 배치한 설명용 예시](../../images/kt-cloud-bootcamp-20260624/elastic-shard-placement.svg)

### HTTP API

**REST API(Representational State Transfer Application Programming Interface, 레스트 에이피아이)**는 HTTP 요청을 통해 데이터와 서비스 기능을 다루는 인터페이스다. Elasticsearch의 REST API로 터미널에서도 서비스 정보나 검색 결과를 확인할 수 있다.

| 메서드 | 대표 용도 |
| --- | --- |
| GET | 서비스 정보·문서·검색 조회 |
| POST | 문서 추가·검색 등 처리 요청 |
| PUT | 인덱스 생성 또는 지정 ID에 문서 저장 |
| DELETE | 문서·인덱스 삭제 |

정확한 동작은 개별 API에 따라 달라진다. 특히 DELETE는 실제 데이터를 제거할 수 있으므로 대상과 권한을 먼저 확인해야 한다.

당시 VM 내부에서 사용한 서비스 응답 확인 명령은 다음과 같다. 설치 및 응답 기록은 후반 실습에서 다룬다.

```bash
curl -sL http://localhost:9200/?pretty
```

`-s`는 진행 표시를 생략하고 `-L`은 리다이렉트를 따른다. `pretty`는 JSON 응답을 읽기 쉽게 표시한다. 이는 당시 실습 환경의 HTTP 구성에 해당하며 인증·TLS를 적용한 운영 환경의 접속 방식과는 다르다.

## 11. Kibana, Logstash, Beats와 Kafka

### Kibana의 검색·시각화

Kibana는 Elasticsearch의 데이터를 검색하고 관리하는 웹 UI다. Dev Tools Console에서는 API 요청을 작성할 수 있고 Dashboard(대시보드)에는 여러 시각화를 배치할 수 있다.

수업에서는 Home, Add data, Sample data, Dev Tools, Dashboards와 항공편 Dashboard 화면을 각 기능의 목적과 연결했다. 실제 설치 이후의 화면과 데이터 확인은 후반 실습에서 다룬다.

원본 로그나 이벤트 문서는 Elasticsearch에 저장된다. Kibana의 대시보드와 시각화 정의 등도 Saved Objects(세이브드 오브젝트, 저장된 화면·설정 객체) 형태로 Elasticsearch 내부 인덱스에 저장될 수 있다. Kibana가 아무런 상태도 저장하지 않는다는 설명은 정확하지 않다.

### Logstash 파이프라인

Logstash는 이벤트를 받아 변환한 뒤 목적지로 보낸다. 각 단계는 설정에 따라 구성하며 필터가 반드시 필요한 것은 아니다.

| 단계 | 역할 |
| --- | --- |
| Input | TCP, 파일 등 입력 소스에서 이벤트 수신 |
| Filter | 파싱, 필드 변환 및 정보 추가 |
| Output | Elasticsearch나 디버깅용 출력 등으로 전달 |

강의에서는 TCP 5044 포트에서 JSON 이벤트를 받아 Elasticsearch 9200으로 전달하고 표준 출력에도 디버깅 정보를 남기는 설정 예시를 봤다. 후반 Kubernetes Manifest의 ConfigMap에서 해당 설정을 다시 해석한다. 실제 Logstash가 이벤트를 받아 색인했다는 실행 결과는 없다.

### Beats 종류

Beats는 목적별로 데이터를 수집하고 전송하는 경량 에이전트 계열이다.

| 도구 | 수집 대상 |
| --- | --- |
| Filebeat | 파일 기반 로그 |
| Metricbeat | 시스템·서비스 메트릭 |
| Packetbeat | 네트워크 통신 정보 |
| Auditbeat | 감사 이벤트 |
| Heartbeat | 서비스 가용성 확인 정보 |
| Winlogbeat | Windows 이벤트 로그 |

Beats에서도 일부 전처리가 가능하다. 복잡한 변환과 여러 출력 대상이 필요할 때는 Logstash를 별도로 두는 방법을 검토한다.

### Kafka를 포함한 수집 경로

Kafka(카프카)는 분산 이벤트 스트리밍 플랫폼이다. 강의에서는 수집량이 많을 때 Kafka에 이벤트를 적재하고 Logstash가 소비하는 구조를 설명했다.

| 데이터 경로 | 적용 맥락 |
| --- | --- |
| 애플리케이션 → Elasticsearch | 직접 API를 이용하는 경우 |
| Beats → Elasticsearch | 수집기가 직접 전달하는 경우 |
| Beats → Logstash → Elasticsearch | 별도 이벤트 가공이 필요한 경우 |
| Beats → Kafka → Logstash → Elasticsearch | 생산·소비 속도 분리 및 이벤트 보관이 필요한 경우 |

Kafka를 두면 뒤쪽 처리 속도가 일시적으로 낮아질 때 이벤트를 보관하며 소비 속도를 조정할 수 있다. 다만 보존 기간, 복제, 생산자 확인 응답, 소비자의 처리 및 오프셋 관리, 큐 설정에 따라 데이터 유실이나 중복 처리 가능성이 달라진다. Kafka를 추가했다고 데이터 유실이 자동 방지되는 것은 아니다.

이날 Logstash·Beats·Kafka의 실제 연동 및 대량 로그 처리, 장애 복구 성능은 검증하지 않았다. 구성요소와 데이터 흐름을 이해한 뒤 설치 실습으로 이어졌다.

## 12. Kubernetes에서 ELK를 배포하는 구조

강사는 Elastic Stack을 서버에 직접 설치하는 방법, Docker Compose로 실행하는 방법, Kubernetes(쿠버네티스)에서 배포하는 방법을 설명했다. 이 중 Kubernetes 방식은 Manifest(매니페스트, 원하는 리소스 상태를 선언한 설정 문서)를 읽으며 구성요소가 연결되는 구조를 살펴봤다.

| 방식 | 실행·관리 단위 |
| --- | --- |
| 서버 직접 설치 | OS 패키지와 서비스 |
| Docker Compose | 이미지와 여러 컨테이너의 실행 설정 |
| Kubernetes Manifest | 클러스터의 워크로드·네트워크·설정 리소스 |

이날 실제 설치는 뒤에서 다룰 Ubuntu VM의 패키지 설치 방식이었다. 아래 YAML(YAML Ain't Markup Language, 야믈)은 강의 노트에 남은 7.10.1 기반 구성 예시다. 실제 Kubernetes 클러스터에 적용하거나 Docker Compose로 배포한 결과는 확인되지 않는다.

### 구성요소와 리소스

| 구성요소 | 선언한 리소스 |
| --- | --- |
| Elasticsearch | Service, Deployment |
| Logstash | ConfigMap, Service, Deployment |
| Kibana | Service, Deployment |

- **Pod(파드):** 하나 이상의 컨테이너가 네트워크와 필요한 저장소를 공유하는 최소 배포 단위.
- **Deployment(디플로이먼트):** ReplicaSet(레플리카셋)을 통해 Pod 수와 교체 상태를 관리하는 리소스.
- **Service(서비스):** 바뀔 수 있는 Pod 주소 앞에 일정한 접속 이름과 포트를 제공하는 네트워크 리소스.
- **ConfigMap(컨피그맵):** 비밀값이 아닌 설정을 이미지와 분리해서 관리하는 리소스.

Deployment가 원하는 Pod 수와 템플릿을 선언하면 컨트롤러가 ReplicaSet을 관리하고, ReplicaSet은 해당하는 Pod 수를 유지한다. Service는 Deployment 자체가 아니라 지정한 라벨과 일치하는 Pod를 접속 대상으로 찾는다.

### Manifest 공통 필드

| 필드 | 역할 |
| --- | --- |
| `apiVersion`, `kind` | API 버전과 리소스 종류 |
| `metadata` | 이름, 라벨 등 식별 정보 |
| `spec` | 원하는 상태와 설정 |
| `selector`, `labels` | 리소스가 선택할 Pod와 Pod의 식별 라벨 |
| `template` | Deployment가 관리할 Pod의 설계 |
| `containers`, `image` | 실행할 컨테이너와 이미지 |
| `ports`, `env` | 포트 정의와 환경변수 |
| `volumes`, `volumeMounts` | Pod의 볼륨과 컨테이너에 연결할 경로 |

ConfigMap의 설정 내용은 `spec` 대신 `data` 등에 선언한다. 같은 필드 이름도 리소스 종류에 따라 의미나 위치가 달라질 수 있으므로 들여쓰기와 상위 필드를 함께 확인해야 한다.

## 13. Elasticsearch Service와 Deployment

### REST API 접속 경로

강의 노트의 Elasticsearch Service 예시는 다음과 같다.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: elasticsearch
spec:
  selector:
    app: elasticsearch
  ports:
  - protocol: TCP
    port: 9200
    targetPort: 9200
  type: LoadBalancer
```

| 설정 | 의미 |
| --- | --- |
| `metadata.name` | Service 이름 `elasticsearch` |
| `selector.app` | `app: elasticsearch` 라벨의 Pod 선택 |
| `port: 9200` | Service에서 받는 포트 |
| `targetPort: 9200` | 선택한 Pod로 전달하는 포트 |
| `type: LoadBalancer` | 외부 로드 밸런서 연결을 요청하는 유형 |

Logstash와 Kibana는 이 Service를 통해 Elasticsearch의 HTTP API에 접근하도록 구성되어 있다. `LoadBalancer`를 선언해도 클라우드 제공자나 별도 로드 밸런서 구현의 지원이 없으면 외부 접속 주소가 할당되지 않을 수 있다. 실제 접근 가능 여부는 네트워크와 방화벽 정책에도 좌우된다.

### Elasticsearch 컨테이너 실행 설정

아래 Deployment는 강의 노트에서 나누어 제시한 Deployment, resources, volume 설정을 하나의 YAML로 합친 것이다. 이미지와 설정값은 당시 예시를 유지했다. 전체 원본 Manifest 파일 자체나 실행 결과를 복원한 것은 아니다.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: elasticsearch
spec:
  replicas: 1
  selector:
    matchLabels:
      app: elasticsearch
  template:
    metadata:
      labels:
        app: elasticsearch
    spec:
      containers:
        - name: elasticsearch
          image: docker.elastic.co/elasticsearch/elasticsearch:7.10.1
          ports:
            - containerPort: 9200
            - containerPort: 9300
          env:
            - name: discovery.type
              value: single-node
          resources:
            requests:
              memory: "1Gi"
              cpu: "500m"
            limits:
              memory: "2Gi"
              cpu: "1"
          volumeMounts:
            - name: elasticsearch-storage
              mountPath: /usr/share/elasticsearch/data
      volumes:
        - name: elasticsearch-storage
          emptyDir: {}
```

Deployment의 `selector.matchLabels`와 `template.metadata.labels`가 일치한다. 앞에서 살펴본 Service의 selector도 이 Pod 라벨과 일치하므로 같은 Pod 집합을 가리킨다.

`replicas: 1`은 원하는 Pod 개수이며 Elasticsearch 인덱스의 Replica Shard 수와는 별개다. `discovery.type: single-node`는 단일 노드 클러스터로 구성하는 설정이다. 따라서 이 예시를 단순히 Pod 수만 늘려 다중 노드 클러스터로 운영할 수는 없다.

`containerPort: 9200`은 HTTP API, `9300`은 노드 간 Transport(트랜스포트) 통신에 대응한다. `containerPort`는 컨테이너 포트의 선언이지 외부 공개 설정 자체는 아니다. 위 Service는 9200만 전달하도록 선언되어 있다.

### CPU와 메모리 requests·limits

| 설정 | 값 | 해석 |
| --- | --- | --- |
| CPU request | `500m` | 스케줄링 기준 0.5 CPU |
| CPU limit | `1` | CPU 사용량 제한 1 CPU |
| Memory request | `1Gi` | 스케줄링 기준 1GiB |
| Memory limit | `2Gi` | 메모리 사용량 제한 2GiB |

`requests`는 스케줄러가 노드의 배치 가능 자원을 판단하는 기준이다. 항상 전용 CPU 코어나 물리 메모리가 그만큼 독점 할당되는 것은 아니다.

CPU limit에 도달하면 CPU Throttling(스로틀링, 실행 시간 제한)으로 처리량이 낮아질 수 있다. 메모리 사용량이 한도를 넘으면 OOM(Out of Memory, 메모리 부족)으로 컨테이너가 종료될 수 있다. Elasticsearch는 JVM(Java Virtual Machine, 자바 가상 머신)의 힙뿐 아니라 그 외 메모리와 파일 캐시도 고려해야 한다. 이 수치는 당시 강의 예시이지 실제 부하 시험을 통해 결정한 운영 적정값은 아니다.

### 데이터 볼륨의 수명

`volumes`의 이름과 `volumeMounts`의 이름을 `elasticsearch-storage`로 연결했다. 컨테이너에서는 Elasticsearch 데이터 경로인 `/usr/share/elasticsearch/data`에 해당 볼륨을 마운트한다.

`emptyDir: {}`는 Pod가 노드에 배정될 때 준비되는 임시 볼륨이다. 같은 Pod에서 컨테이너가 재시작해도 데이터는 남을 수 있지만 Pod가 제거되면 해당 볼륨의 데이터도 삭제된다.

> [!WARNING]
> Elasticsearch의 데이터를 `emptyDir`에만 두면 Pod 교체나 노드 장애 시 데이터가 유실될 수 있다. Deployment가 새 Pod를 만든다는 사실은 데이터 복구를 보장하지 않는다.

## 14. Logstash ConfigMap과 로그 수집 경로

### 파이프라인 설정을 ConfigMap으로 분리

강의 예시에서 Logstash는 컨테이너 이미지 내부의 기본 파이프라인 대신 ConfigMap에 선언한 설정을 사용하도록 구성했다.

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: logstash-config
data:
  logstash.conf: |
    input {
      tcp {
        port => 5044
        codec => json
      }
    }

    output {
      elasticsearch {
        hosts => ["http://elasticsearch:9200"]
        index => "logstash-%{+YYYY.MM.dd}"
      }
      stdout { codec => rubydebug }
    }
```

`logstash.conf: |`는 여러 줄의 Logstash 설정을 하나의 문자열로 저장하는 YAML 표기다. 설정은 Input과 Output으로 구성되어 있으며 별도의 Filter 블록은 없다.

| 설정 | 역할 |
| --- | --- |
| `tcp`, `port => 5044` | TCP 연결로 이벤트 수신 |
| `codec => json` | JSON 형태의 입력 해석 |
| `hosts` | Elasticsearch Service의 HTTP 주소 |
| `index` | 이벤트 타임스탬프 기반 날짜별 인덱스 이름 |
| `stdout`, `rubydebug` | 디버깅을 위한 이벤트 출력 |

`%{+YYYY.MM.dd}`는 당시 노트의 날짜 형식 그대로다. 이는 Logstash의 기존 Joda Time 기반 포맷 표기이며, 현재 문서의 Java Time 표기와 혼동하지 않아야 한다. 날짜 기준은 이벤트의 `@timestamp`다.

5044는 이 예시에서 일반 TCP/JSON 입력에 사용했다. 포트 번호가 같아도 Beats 입력 프로토콜과 자동으로 호환되는 것은 아니다. 실제 Filebeat 연동에는 송신 측 출력과 Logstash 입력 플러그인이 맞아야 한다.

### Logstash Service

```yaml
apiVersion: v1
kind: Service
metadata:
  name: logstash
spec:
  selector:
    app: logstash
  ports:
    - port: 5044
      targetPort: 5044
```

`type`이 생략된 Service는 기본적으로 ClusterIP 유형이다. 이 구성은 클러스터 내부에서 `logstash:5044`에 접근하는 경로를 정의한다. 외부 로그 발신자가 바로 접근할 수 있는 공개 주소를 제공하는 것은 아니다.

### Logstash Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: logstash
spec:
  replicas: 1
  selector:
    matchLabels:
      app: logstash
  template:
    metadata:
      labels:
        app: logstash
    spec:
      containers:
        - name: logstash
          image: docker.elastic.co/logstash/logstash:7.10.1
          ports:
            - containerPort: 5044
          volumeMounts:
            - name: config-volume
              mountPath: /usr/share/logstash/pipeline/
      volumes:
        - name: config-volume
          configMap:
            name: logstash-config
```

설정이 연결되는 과정은 다음과 같다.

1. ConfigMap의 `logstash.conf` 키에 파이프라인 내용을 저장한다.
2. Pod의 `volumes`가 `logstash-config`를 참조한다.
3. 같은 볼륨 이름인 `config-volume`을 컨테이너의 파이프라인 경로에 마운트한다.
4. Logstash가 그 경로의 설정 파일을 읽도록 구성한다.

ConfigMap을 디렉터리에 마운트하면 기존 이미지의 해당 경로에 있던 파일은 마운트된 내용에 가려진다. ConfigMap 변경 사항이 마운트된 파일에 나중에 반영되는 것과 Logstash가 파이프라인을 다시 읽어 적용하는 것은 별개다. 실제 재적용 방법은 애플리케이션의 reload 설정과 배포 절차를 확인해야 한다.

위 구조는 설정을 읽는 방식의 예시다. TCP 연결 성공, Logstash의 파이프라인 시작, Elasticsearch에 대한 실제 이벤트 전송은 당시 기록에서 검증되지 않았다.

## 15. Kibana Service와 Elasticsearch 연결

### 브라우저의 접속 지점

```yaml
apiVersion: v1
kind: Service
metadata:
  name: kibana
spec:
  selector:
    app: kibana
  ports:
  - protocol: TCP
    port: 5601
    targetPort: 5601
  type: LoadBalancer
```

Kibana Service의 5601 포트는 사용자 브라우저에서 Kibana Pod로 접속하는 경로다. Elasticsearch와 마찬가지로 LoadBalancer의 실제 제공 여부와 접근 정책은 별도로 확인해야 한다.

### Kibana Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: kibana
spec:
  replicas: 1
  selector:
    matchLabels:
      app: kibana
  template:
    metadata:
      labels:
        app: kibana
    spec:
      containers:
        - name: kibana
          image: docker.elastic.co/kibana/kibana:7.10.1
          ports:
            - containerPort: 5601
          env:
            - name: ELASTICSEARCH_HOSTS
              value: "http://elasticsearch:9200"
```

`ELASTICSEARCH_HOSTS`는 Kibana가 연결할 Elasticsearch 주소를 전달하는 환경변수다. 현재 Elastic의 Docker 문서에서도 이 환경변수는 `elasticsearch.hosts` 설정에 대응한다. 배열 형식 등 정확한 입력 규격은 사용하는 버전의 문서를 확인해야 하며, 위 값은 당시 강의 예시를 보존한 것이다.

### Service DNS와 포트 연결

DNS(Domain Name System, 디엔에스)는 이름을 네트워크 주소로 해석하는 체계다. 정상적인 클러스터 DNS와 동일 Namespace(네임스페이스, 리소스를 논리적으로 구분하는 범위)를 전제로 `elasticsearch`라는 짧은 Service 이름을 사용할 수 있다. 다른 Namespace라면 `elasticsearch.<namespace>.svc.<cluster-domain>`처럼 대상 범위를 포함한 이름을 사용하는 방법이 있다.

Logstash의 `hosts`와 Kibana의 `ELASTICSEARCH_HOSTS`는 Pod의 일시적인 IP가 아닌 동일한 Service 이름을 바라본다. Pod가 교체되어도 라벨과 접속 가능한 엔드포인트가 올바르게 유지되어야 통신을 계속할 수 있다.

| 포트 | 접속 대상 | 역할 |
| --- | --- | --- |
| TCP 5044 | Logstash Service | TCP/JSON 이벤트 입력 |
| TCP 9200 | Elasticsearch Service | Logstash 색인 요청, Kibana 검색 요청 |
| TCP 9300 | Elasticsearch 노드 | Transport 통신, 이 예시에서는 Service에 미노출 |
| TCP 5601 | Kibana Service | 웹 UI 접속 |

```text
로그 발신자(접근 가능한 내부 경로)
  → logstash:5044 → Logstash Pod
  → elasticsearch:9200 → Elasticsearch Pod

브라우저
  → Kibana 접속 주소:5601 → Kibana Pod
  → elasticsearch:9200 → Elasticsearch Pod
```

두 경로에서 Elasticsearch에 보내는 요청의 목적이 다르다. Logstash는 이벤트 색인을 요청하고 Kibana는 사용자 검색과 시각화 등에 필요한 API 요청을 보낸다. Elasticsearch가 Kibana Service로 로그를 직접 밀어 넣는 구조가 아니다.

![강의용 Kubernetes ELK의 Logstash·Kibana·Elasticsearch Service와 Pod, ConfigMap 및 emptyDir 연결과 포트 관계](../../images/kt-cloud-bootcamp-20260624/elk-kubernetes-paths.svg)

## 16. 강의 Manifest의 운영상 한계

강의 예시는 리소스 역할과 연결 관계를 읽기 위한 구성이다. 같은 버전의 이미지를 사용한다는 이유만으로 배포 성공이나 운영 적합성을 보장할 수 없다.

| 강의 예시의 조건 | 운영 환경에서 확인할 사항 |
| --- | --- |
| Elasticsearch 단일 Pod, single-node | 노드 역할, 클러스터 형성, 샤드 할당, 장애 허용 범위 |
| `emptyDir` | 지속 볼륨과 용량, 스냅샷·복구 |
| 9200·5601 LoadBalancer | 사설 접속 경로와 접근 제어, 외부 노출 필요성 |
| HTTP 기반 연결 | 인증·권한·TLS 및 인증서 관리 |
| Logstash TCP/JSON 입력 | 입력 프로토콜, 재시도·큐·유실 및 중복 처리 |
| 예시 CPU·메모리 값 | JVM·디스크·색인 및 검색 부하에 맞춘 자원 계획 |
| 7.10.1 이미지 | 지원 상태, 보안 업데이트 및 버전 호환성 |

**PV(PersistentVolume, 퍼시스턴트 볼륨)**는 Pod 수명과 분리된 저장소 리소스이고, **PVC(PersistentVolumeClaim, 퍼시스턴트 볼륨 클레임)**는 워크로드가 필요한 저장소를 요청하는 리소스다. Elasticsearch와 같이 상태를 유지해야 하는 서비스에서는 안정적인 Pod 식별자와 볼륨 연결을 제공하는 StatefulSet(스테이트풀셋)을 검토할 수 있다.

현재 Elastic은 ECK(Elastic Cloud on Kubernetes)라는 Kubernetes Operator 기반 관리 방식도 제공한다. Operator는 애플리케이션의 운영 지식을 컨트롤러에 담아 리소스 관리를 자동화하는 방식이다. 당시 수업에서 ECK를 설치하거나 StatefulSet·PV/PVC로 전환한 것은 아니다.

> [!WARNING]
> 위 YAML에는 인증 정보, TLS, 네트워크 접근 정책, 지속 저장소, 상태 검사 등 운영 필수 조건이 충분히 정의되어 있지 않다. 특히 Elasticsearch HTTP API를 제한 없이 외부에 노출하면 데이터 조회·변경·삭제 위험이 생길 수 있다. 당시 7.10.1 구조 학습용 예시이며 현재 설치 권장 구성으로 사용하지 않는다.

실제로 배포하는 경우에는 리소스 생성 여부, Pod 상태, Service 엔드포인트와 DNS, API 응답, 이벤트 색인, 재시작 후 데이터 보존을 각각 확인해야 한다. 스냅샷과 복구 검증도 복제와 별도로 필요하다.

이날 학습자료에는 Kubernetes Manifest를 해석한 기록은 남아 있지만 `kubectl apply`, Pod Ready, LoadBalancer 주소 할당, 실제 로그 수집이나 장애 복구 결과는 남아 있지 않다. 이후 개인 실습은 Ubuntu VM에서 Elasticsearch와 Kibana를 직접 설치하는 방식으로 진행됐다.


## 17. Ubuntu VM 환경과 기존 Swarm 정리

Kubernetes Manifest를 해석한 뒤에는 서버에 직접 설치하는 방식으로 실습했다. 기존 Docker Swarm에서 사용하던 VMware의 `master` VM을 재사용했다.

| 항목 | 강의 자료 기준 | 당시 확인한 VM |
| --- | --- | --- |
| OS | Ubuntu 20.04 Desktop | Ubuntu, 정확한 버전 출력 미보존 |
| 메모리 | 8GB 이상 | 12GB |
| CPU | 4 Core | 4 Core |
| 디스크 | 80GB 기준 | 40GB |
| 네트워크 | NAT | NAT |

NAT(Network Address Translation, 네트워크 주소 변환)는 이 실습에서 VM과 호스트의 네트워크 연결에 사용한 방식이다. VM의 가상 인터페이스와 주소를 확인했다.

```bash
ip a
```

당시 노트에는 `ens32`에 사설 IPv4 주소와 /24 프리픽스가 표시되어 있었다. 이후 브라우저 접속 예시에서는 실제 주소 대신 `192.0.2.50`을 사용한다. 이는 문서용 주소이며 실제 접속하려면 자신의 VM 주소로 바꿔야 한다.

| 함께 확인한 인터페이스 | 역할 |
| --- | --- |
| `docker0` | Docker 기본 브리지 네트워크 |
| `docker_gwbridge` | Swarm 오버레이 네트워크와 호스트 네트워크를 연결하는 브리지 |
| `veth...` | 네트워크 네임스페이스를 연결하는 가상 이더넷 인터페이스 |

### 기존 Swarm 노드 상태

Swarm Manager에서 다음 명령으로 노드를 확인했다.

```bash
docker node ls
```

당시 노트에 남은 상태를 표로 정리하면 다음과 같다. 전체 원시 출력은 아니다.

| 노드 | STATUS | AVAILABILITY | MANAGER STATUS |
| --- | --- | --- | --- |
| master | Ready | Active | Leader |
| worker1 | Down | Active | — |
| worker2 | Down | Active | — |
| worker3 | Down | Active | — |

`Down`은 노드의 연결 상태이고 `Active`는 스케줄링 가능 여부를 나타내는 가용성 설정이다. Active가 곧 현재 정상 연결을 뜻하지는 않는다.

> [!WARNING]
> 아래 명령은 당시 종료할 예정이던 교육용 Swarm의 정리 기록이다. 운영 중인 클러스터나 다른 사람이 사용하는 클러스터에서 그대로 실행하면 안 된다. 서비스 의존성, 노드 역할, 관리자 Quorum(쿼럼, 의사 결정에 필요한 과반수), 데이터 보존 및 복구 계획을 먼저 확인해야 한다.

당시 Down 상태의 워커들을 Manager에서 제거한 다음 마지막 Manager였던 master도 Swarm에서 탈퇴했다.

```bash
docker node rm worker1
docker node rm worker2
docker node rm worker3
docker swarm leave --force
```

노트에 기록된 탈퇴 응답은 다음과 같다.

```text
Node left the swarm.
```

이후 `docker node ls`를 다시 실행했을 때 다음 오류가 표시됐다.

```text
Error response from daemon: This node is not a swarm manager.
```

이번에는 이미 Manager 역할을 종료했으므로 예상 가능한 결과였다. Docker 자체를 삭제한 것이 아니라 해당 노드의 Swarm 관리 권한을 잃은 상태다. 노드 목록 오류만으로 모든 컨테이너, 이미지, 볼륨 및 네트워크까지 삭제되었다고 판단할 수는 없다.

현재 Docker 공식 문서에서도 Manager의 정상적인 제거는 역할 강등과 Quorum 유지가 우선이다. `--force`는 마지막 Manager의 탈퇴나 클러스터 해체 등 영향이 이해된 상황에서만 고려한다.

## 18. Elasticsearch와 Kibana 7.10.1 설치 및 버전 고정

이번 수업은 Elasticsearch와 Kibana를 같은 7.10.1 버전으로 설치하는 과정이었다. 버전을 맞추는 이유는 수업 자료와 제품 간 호환성을 유지하기 위해서였다.

### 당시 강사 최종 설치 명령

아래는 개인 노트에 남은 강사의 최종 수정본이다. Ubuntu VM의 터미널에서 관리자 권한으로 실행하는 과거 설치 절차이며, 실제 입력 순서의 전체 로그를 복원한 것은 아니다.

> [!WARNING]
> Elastic 7.10.1은 지원이 끝난 구버전이다. 아래 `apt-key` 기반 명령은 당시 실습을 설명하기 위한 것이며 신규 시스템 설치 지침이 아니다.

```bash
wget -qO - https://artifacts.elastic.co/GPG-KEY-elasticsearch | sudo apt-key add -

sudo apt install -y apt-transport-https

echo "deb https://artifacts.elastic.co/packages/7.x/apt stable main" | sudo tee /etc/apt/sources.list.d/elastic-7.x.list

sudo apt update

sudo apt install -y elasticsearch=7.10.1
sudo systemctl enable elasticsearch
sudo systemctl start elasticsearch

sudo apt install -y kibana=7.10.1
sudo systemctl enable kibana
sudo systemctl start kibana

sudo apt-mark hold elasticsearch
sudo apt-mark hold kibana

sudo apt-mark showhold
```

### APT 저장소와 패키지 서명

APT(Advanced Package Tool, 에이피티)는 Debian 계열 시스템의 패키지 목록, 의존성 및 설치·업그레이드를 관리하는 도구다.

| 명령·설정 | 역할 |
| --- | --- |
| `wget -qO -` | 키 데이터를 다운로드해 표준 출력으로 전달 |
| `apt-key add -` | 당시 방식으로 APT 신뢰 키 등록 |
| `apt-transport-https` | 기존 APT의 HTTPS 전송 지원 패키지 |
| `deb ... stable main` | 패키지 저장소와 배포 구성요소 지정 |
| `sudo tee` | 관리자 권한으로 저장소 설정 파일에 기록 |
| `apt update` | 저장소의 패키지 목록 갱신 |
| `패키지=7.10.1` | 설치할 정확한 패키지 버전 지정 |

GPG(GNU Privacy Guard, 지피지) 공개 키는 APT가 저장소 메타데이터의 서명을 검증할 수 있도록 사용한다. 신뢰할 수 있는 키인지 먼저 확인해야 하며 HTTPS 연결만으로 패키지 서명 검증이 대체되는 것은 아니다.

저장소 주소를 설정 파일에 적는 것과 패키지 목록을 가져오는 것은 별개다. 저장소 등록 후 `apt update`에서 해당 주소의 인덱스를 정상적으로 받아와야 패키지를 검색하고 설치할 수 있다.

### update와 upgrade의 차이

| 명령 | 역할 |
| --- | --- |
| `apt update` | 설치 가능한 패키지 목록 갱신 |
| `apt upgrade` | 설치된 패키지의 실제 업그레이드 |
| `dnf -y update` | RHEL 계열에서 확인 질문에 자동으로 동의하며 업데이트 |
| `apt-mark hold` | 지정 패키지의 자동 설치·업그레이드·제거 방지 |

강의에서는 `apt update` 자체가 설치된 프로그램의 버전을 변경하는 명령이 아니라는 점을 강조했다. `-y`는 확인 질문에 자동 응답하는 옵션이므로 운영 시스템에서는 변경 대상과 영향을 먼저 확인해야 한다.

### 버전 고정 확인

설치 이후 두 패키지를 Hold(홀드, 자동 변경 보류)했다. 당시 노트에는 다음 응답이 남아 있다.

```text
elasticsearch set on hold.
kibana set on hold.
```

`sudo apt-mark showhold`의 결과에도 다음 두 패키지가 표시됐다.

```text
elasticsearch
kibana
```

이 설정은 실습 중 일반적인 자동 업그레이드로 버전이 바뀌는 것을 방지하기 위한 것이다. 설치 버전 자체는 패키지 정보나 서비스 응답으로 별도 확인해야 한다. Hold는 보안 업데이트까지 지연시킬 수 있으므로 운영 서버의 영구적인 버전 관리 정책을 대신하지 않는다.

### 현재 설치 기준과 차이

2026년 12월 7일 확인한 Elastic 7.10 보관 설치 문서에는 당시 GPG 키 등록과 7.x APT 저장소 방식이 나온다. 그러나 현재 공식 Debian 패키지 설치 문서는 저장소별 키링 파일과 `signed-by`를 사용한다.

| 당시 방식 | 현재 검토 기준 |
| --- | --- |
| 전역 신뢰 키에 `apt-key add` | 별도 키링과 저장소별 `signed-by` |
| `apt-transport-https` 설치 | APT 1.5부터 HTTPS 전송 기본 제공, 실제 환경 확인 |
| 7.x 저장소와 7.10.1 지정 | 지원 중인 버전 및 OS 호환성 확인 |
| 장기 Hold | 보안 업데이트와 검증된 업그레이드 계획 |

예를 들어 현재 Elasticsearch Debian 설치 문서의 저장소 선언에는 `[signed-by=/usr/share/keyrings/elasticsearch-keyring.gpg]`가 포함된다. 키링 생성, 서명 키 검증, 저장소 등록, 패키지 설치는 선택한 버전의 공식 절차를 따라야 한다.

Elastic의 지원 종료 정책에서 7.17.x조차 유지보수 종료일은 2025년 4월 15일, 지원 종료일은 2026년 1월 15일로 표시되어 있다. 그보다 이전인 7.10.1은 현재 지원되지 않는다. 당시 실습의 버전을 유지한 이유와 현재 운영 환경에 사용할 버전의 선택 기준은 분리해야 한다.

## 19. 설치 과정에서 발생한 오류와 대응

### APT에서 패키지를 찾지 못함

초기에 Elasticsearch와 Kibana를 설치하려 했을 때 다음 오류가 나타났다.

```text
E: Unable to locate package kibana
E: Unable to locate package elasticsearch
Failed to enable unit: Unit file kibana.service does not exist.
```

**증상과 판단:** APT가 해당 패키지를 찾지 못했고, 이후 Kibana 서비스 유닛을 활성화하려는 명령도 실패했다. 패키지 설치가 완료되지 않은 상황이므로 서비스 실행부터 점검하기보다는 패키지를 설치할 수 있는 조건을 확인해야 했다.

당시 의심했던 원인은 Elastic 저장소를 등록하는 `echo ... | sudo tee ...` 명령의 줄바꿈 또는 입력 오류였다. 노트에 남은 확인 명령은 다음과 같다.

```bash
cat /etc/apt/sources.list.d/elastic-7.x.list
```

당시 설정의 정상적인 내용은 다음 한 줄이다. 실제 확인 당시 출력 전체가 아니라 노트에 기록된 정상 예시다.

```text
deb https://artifacts.elastic.co/packages/7.x/apt stable main
```

**조치 방향:** 저장소 선언이 올바른지 확인하고 필요하면 해당 한 줄을 다시 기록한 뒤 `sudo apt update`를 실행한다. 패키지 목록에서 설치할 버전을 확인하는 다음 명령도 복습용 점검 절차로 남겼다.

```bash
apt-cache policy elasticsearch kibana
```

이 명령의 당시 출력은 보존되지 않았다. 저장소 오타, 네트워크나 서명 검증 문제, 목록 갱신 실패 등도 패키지를 찾지 못하게 하는 원인이 될 수 있다.

이후 Kibana 다운로드가 진행됐고 두 제품을 설치하는 데 성공했다. 다만 최초의 저장소 파일 내용과 `apt update`의 전체 로그가 없으므로, 줄바꿈 문제가 실제 근본 원인이었다고 확정하거나 특정 한 가지 수정으로만 해결했다고 주장하지 않는다.

### APT Lock 대기

설치 도중에는 다음 메시지도 나타났다.

```text
Waiting for cache lock: Could not get lock /var/lib/dpkg/lock-frontend.
It is held by process 5403 (unattended-upgr)
```

Lock(락)은 여러 패키지 관리 프로세스가 동시에 같은 상태를 수정하지 못하도록 보호하는 잠금이다. 메시지에는 Ubuntu의 자동 업데이트 프로세스가 잠금을 보유하고 있다고 표시됐다.

당시 확인용 명령으로는 다음을 정리했다. PID는 그 시점의 값이며 현재 시스템에서는 실제 잠금 보유 프로세스의 PID를 확인해야 한다.

```bash
ps -p 5403 -o pid,cmd
```

**실제 대응 결과:** 바로 잠금을 강제로 해제하지 않고 기다렸다. 잠시 뒤 잠금이 풀렸고 Kibana 다운로드가 정상적으로 진행됐다. 대기 시간의 정확한 측정 기록은 없다.

> [!WARNING]
> 잠금 파일을 삭제한다고 잠금을 안전하게 해제하는 것은 아니다. Debian dpkg 공식 FAQ도 잠금 파일 제거를 올바른 해결책으로 보지 않는다. 자동 업데이트나 설치 중인 프로세스를 확인하고 완료를 기다리는 것이 우선이며, 비정상 종료가 의심되면 관리자와 패키지 상태 복구 절차를 검토한다.

### sudo cd 실행 오류

설정 파일을 수정하려고 다음 명령을 실행했다.

```bash
sudo cd /etc/elasticsearch/
```

그 결과 다음 오류가 발생했다.

```text
sudo: cd: command not found
```

`cd`는 현재 Shell(셸)의 작업 디렉터리를 변경하는 내장 명령이다. 별도 실행 파일을 찾아 실행하는 방식의 `sudo cd`로는 현재 셸의 작업 디렉터리를 바꿀 수 없다. 시스템 설정 디렉터리에 대한 접근 권한 제한 문제도 이 오류와 구분해야 한다.

디렉터리에 먼저 들어가지 않고 필요한 설정 파일을 절대 경로로 열었다.

```bash
sudo vi /etc/elasticsearch/elasticsearch.yml
sudo vi /etc/kibana/kibana.yml
```

관리자 권한이 필요한 작업은 필요한 파일에만 한정한다. 운영 환경에서는 변경 전 설정 백업과 변경 범위 확인을 먼저 하고, 가능하면 `sudoedit`와 같은 관리 방식도 검토할 수 있다. 당시 `sudoedit` 사용이나 백업 생성 기록은 없다.

## 20. 설치 결과와 로컬 REST API 확인

### 패키지 다운로드 및 서비스 실행

Kibana 설치가 정상 진행되었을 때 노트에는 다음과 같은 다운로드 정보가 남았다. 이는 당시 출력 예시를 정리한 것이며 전체 터미널 로그는 아니다.

| 항목 | 기록된 값 |
| --- | --- |
| 패키지 | kibana |
| 선택 버전 | 7.10.1 |
| 아키텍처 | amd64 |
| 다운로드 | 250 MB |
| 추가 디스크 사용량 | 693 MB |

두 제품을 설치하고 `systemctl enable`과 `systemctl start`를 실행했다. systemd(시스템디)는 Linux의 서비스와 시스템 상태를 관리하는 시스템·서비스 관리자다.

| systemctl 명령 | 역할 |
| --- | --- |
| `enable` | 해당 서비스의 부팅 시 시작을 위한 활성화 설정 |
| `start` | 서비스를 현재 실행 |
| `enable --now` | 활성화 설정과 현재 실행을 함께 요청 |
| `status` | 실행 상태와 관련 정보 확인 |
| `restart` | 서비스를 다시 시작해 변경된 설정 적용 |

`enable`만으로 서비스가 현재 실행된다는 뜻은 아니다. 당시에는 두 명령을 분리해서 사용했다.

```bash
sudo systemctl status elasticsearch | grep Active
sudo systemctl status kibana | grep Active
```

두 서비스에서 다음 상태를 확인했다.

```text
Active: active (running)
```

이 결과는 서비스 프로세스가 실행 중이라는 근거다. 하지만 시스템 서비스의 active 상태만으로 애플리케이션 초기화나 외부 요청 처리, Elasticsearch 클러스터의 모든 샤드가 정상이라는 사실까지 입증하지는 못한다.

### Elasticsearch HTTP 응답 확인

VM 내부에서 이전 절에 소개한 명령을 직접 실행했다.

```bash
curl -sL http://localhost:9200/?pretty
```

당시 메모에 기록된 JSON 응답 중 주요 필드만 정리했다.

| JSON 필드 | 당시 확인값 |
| --- | --- |
| `name` | master |
| `cluster_name` | elasticsearch |
| `version.number` | 7.10.1 |
| `version.build_type` | deb (기록된 출력 예시) |
| `tagline` | You Know, for Search |

이 응답을 통해 Elasticsearch가 VM 내부 HTTP 요청에 응답하고 7.10.1 버전으로 동작하는 것을 확인했다. 서비스 이름, 노드 이름, 클러스터 이름은 서로 다른 정보다.

원래 명령의 `-sL`은 HTTP 상태 코드 검사 옵션이 아니다. 이 실습에서는 응답 내용을 직접 확인했으며 상태 코드, TLS 인증, 권한 제한, 클러스터 Health의 별도 측정 결과는 이 단계에서 보존되어 있지 않다.

## 21. Windows에서 VM 서비스에 접속하도록 구성

### localhost와 VM의 외부 접속 주소

VM 내부의 localhost 요청은 성공했지만 처음에는 Windows 브라우저에서 VM의 IP 주소와 9200 포트로 접속할 수 없었다. 당시 Elasticsearch는 루프백 주소 중심으로 바인딩되어 있다고 판단했고, 설정 파일에서 접속 주소를 변경했다.

Bind(바인드)는 서비스가 어떤 로컬 주소와 포트에서 연결을 받을지 지정하는 동작이다. `localhost`는 명령을 실행하는 시스템 자체를 가리킨다. Windows 브라우저의 localhost는 Ubuntu VM의 localhost와 같은 주소 공간을 뜻하지 않는다.

당시 사용한 사설 VM 주소 대신 다음 표에는 문서용 주소를 넣었다.

| 접속 위치 | 주소 예시 | 역할 |
| --- | --- | --- |
| Ubuntu VM 내부 | `http://localhost:9200/?pretty` | VM 내부 REST 요청 |
| Windows 호스트 | `http://192.0.2.50:9200/?pretty` | VM 인터페이스를 통한 REST 요청 |
| Windows 호스트 | `http://192.0.2.50:5601` | VM의 Kibana 웹 UI |

초기 포트 리스닝 상태를 보여주는 `ss` 출력이나 방화벽 로그는 남아 있지 않다. 루프백 제한은 당시 증상 및 설정 변경 후 성공과 일치하는 설명이지만 모든 네트워크 요인이 독립적으로 검증된 것은 아니다.

### Elasticsearch 설정 변경

Ubuntu VM의 `/etc/elasticsearch/elasticsearch.yml`에 다음 내용을 추가한 것으로 기록되어 있다. 당시 값을 보존한 역사적 설정이며 현재 실행용 설정이 아니다.

```yaml
transport.host: localhost
transport.tcp.port: 9300
http.port: 9200
network.host: 0.0.0.0
```

| 설정 | 의미 |
| --- | --- |
| `network.host: 0.0.0.0` | 네트워크 기본 바인딩을 모든 IPv4 인터페이스로 설정 |
| `http.port: 9200` | HTTP API 포트 |
| `transport.host: localhost` | 노드 간 통신 주소를 루프백으로 별도 지정 |
| `transport.tcp.port: 9300` | 당시 노트의 Transport 포트 설정 |

Elasticsearch의 HTTP 인터페이스와 Transport 인터페이스는 용도가 다르다. HTTP는 REST 요청에 사용하고 Transport는 Elasticsearch 노드 간 통신에 사용한다. `transport.host`를 따로 지정하면 Transport에 적용되는 주소를 `network.host`와 분리할 수 있다.

현재 공식 8.0 마이그레이션 문서에 따르면 `transport.tcp.port`는 7.x에서 Deprecated(디프리케이티드, 사용 중단 예정) 처리되었고 8.0에서 제거되었다. 대체 설정은 `transport.port`다. 위 원래 설정을 현재 버전에 복사하면 시작 오류가 발생할 수 있으므로 버전별 문서의 설정명을 사용해야 한다. 실제 7.10.1의 설정 적용 로그를 이번에 재현하거나 검증한 것은 아니다.

### Kibana 설정 변경

`/etc/kibana/kibana.yml`에는 다음 값을 추가했다.

```yaml
server.port: 5601
server.host: "0.0.0.0"
```

`server.host`는 Kibana 서버가 브라우저 요청을 받는 주소다. 이는 Kibana가 Elasticsearch에 연결할 대상 주소를 지정하는 `elasticsearch.hosts` 설정과 다르다. 이번 노트에서는 Kibana의 Elasticsearch 연결 주소를 별도로 수정했다는 기록은 없다.

> [!WARNING]
> `0.0.0.0`은 모든 IPv4 인터페이스에서 수신할 수 있도록 바인딩하는 주소이지 접속할 대상 주소나 방화벽 허용 규칙이 아니다. 인증되지 않은 Elasticsearch API나 Kibana를 공인 네트워크에 공개해서는 안 된다. 아래는 당시 교육용 VM의 변경 기록으로, 현재 운영 권장 설정이 아니다.

### 설정 적용과 실제 브라우저 결과

변경 후 두 서비스를 재시작했다.

```bash
sudo systemctl restart elasticsearch
sudo systemctl restart kibana

sudo systemctl status elasticsearch | grep Active
sudo systemctl status kibana | grep Active
```

다시 `Active: active (running)`을 확인한 다음 Windows 브라우저에서 VM의 실제 사설 주소에 접속했다.

| 확인 대상 | 당시 결과 |
| --- | --- |
| Elasticsearch 9200 | JSON 응답 및 노드·클러스터·버전 확인 |
| Kibana 5601 | Home 화면 및 Elastic Stack UI 확인 |

서비스 프로세스가 실행되는지 확인한 뒤 실제 요청을 보내는 방식으로 네트워크 접속까지 확인했다. NAT 환경의 Windows 호스트에서 VM 주소로 접근한 성공이며, 인터넷 외부에서 접속할 수 있는지 확인한 것은 아니다.

![Windows 호스트와 Ubuntu VM의 localhost 및 VM 주소 접속 경계, 9200·5601 성공 관찰과 초기 루프백 제한 추정 및 미검증 범위](../../images/kt-cloud-bootcamp-20260624/elastic-vm-access.svg)

### 복습용 장애 점검 순서

같은 증상이 발생했을 때 사용할 수 있는 확인 순서는 다음과 같다. 당시 실행 기록에 없는 명령은 복습용이다.

| 확인 단계 | 점검 대상 |
| --- | --- |
| 패키지 | APT 저장소·목록·설치 버전 |
| 프로세스 | `systemctl status`와 서비스 로그 |
| 로컬 응답 | VM 내부 HTTP API |
| 리스닝 | `ss -lntp`로 주소·포트 확인 |
| 네트워크 | VM 주소, NAT 경로, 방화벽 |
| 서비스 접속 | 호스트 브라우저 요청·인증·TLS |

운영 환경에서는 필요한 사설 인터페이스에 한정해 수신하고 접근 가능한 네트워크를 최소화하는 편이 적절하다. Elasticsearch와 Kibana의 인증·권한·TLS(Transport Layer Security, 전송 계층 보안)를 구성하고, HTTP 및 Transport 포트를 구분해서 보호해야 한다. 최신 Elastic의 보안 자동 설정과 등록 토큰 방식 등은 해당 버전의 설치 문서를 기준으로 별도 적용한다.

이번 실습의 확인 범위는 두 제품의 설치·버전 고정·실행 및 Windows 호스트 접속이다. 다중 노드 구성, 인증 정책, TLS 구성, 장애 복구 및 운영 부하 시험은 수행 결과가 확인되지 않는다.


## 22. Kibana Sample Data 추가와 인덱스 생성

Windows 브라우저에서 Kibana Home 화면에 접속한 뒤 Add data → Sample data로 이동했다. 앞 절에서 확인한 5601 포트 접속을 전제로, 실제 로그 수집기를 구성하기 전에 학습용 데이터를 넣어 검색과 시각화 기능을 확인했다.

### 추가한 샘플 데이터 3종

| Kibana 화면 | 데이터 성격 | 확인한 Elasticsearch 인덱스 |
| --- | --- | --- |
| Sample eCommerce orders | 쇼핑몰 주문 | `kibana_sample_data_ecommerce` |
| Sample flight data | 항공편 | `kibana_sample_data_flights` |
| Sample web logs | 웹 서버 로그 | `kibana_sample_data_logs` |

당시 세 데이터 세트를 각각 추가했다. 이어서 Dev Tools에서 해당 인덱스 이름을 확인하고 Dashboard를 열었다. 인덱스의 정확한 문서 수와 저장 용량은 당시 메모에 남아 있지 않다.

### 데이터 저장과 시각화의 관계

샘플 데이터 설치로 다음과 같은 논리적 구성이 마련된다. 각 내부 처리의 정확한 실행 순서를 추적한 것은 아니다.

1. Kibana의 Sample data 화면에서 설치를 요청한다.
2. Elasticsearch에 샘플 문서를 담은 인덱스가 생성된다.
3. Kibana에서 인덱스를 참조할 설정과 미리 구성된 시각화·Dashboard를 사용할 수 있게 된다.
4. 사용자가 화면을 열면 Kibana가 필요한 데이터를 Elasticsearch에 질의하고 결과를 시각화한다.

**Index Pattern(인덱스 패턴)**은 당시 Kibana 7.10 계열에서 데이터 조회 대상을 지정하는 개념이다. 현재 문서에서는 Data View(데이터 뷰)라는 이름을 사용한다. Data View는 인덱스, 데이터 스트림 또는 별칭을 조회 대상으로 연결하며, 그 자체가 원본 문서를 복사해 보관하는 저장소는 아니다.

샘플 문서와 Dashboard 설정은 구분해야 한다. 문서는 샘플 인덱스에 저장되고, Dashboard·Visualization(비주얼라이제이션, 시각화) 등의 정의는 앞서 설명한 Kibana Saved Objects로 관리된다. Saved Objects도 Elasticsearch에 저장되지만 사용자 데이터 인덱스와 목적이 다르다. 이날 내부 관리 인덱스를 직접 조사하거나 Saved Objects를 내보내지는 않았다.

> [!NOTE]
> Sample Data는 실습에 필요한 데이터를 빠르게 마련하기 위한 것이다. 웹 로그 샘플이 보인다고 실제 웹 서버에서 Logstash 또는 Beats로 로그를 수집했다는 뜻은 아니다. 현재 버전에서는 메뉴 위치와 설치에 필요한 권한도 달라질 수 있다.

![Kibana 샘플 데이터 설치 후 Elasticsearch 샘플 인덱스와 Saved Objects가 저장되는 관계 및 Index Pattern 참조와 Dashboard의 질의·응답 흐름](../../images/kt-cloud-bootcamp-20260624/kibana-sample-data-flow.svg)

## 23. Dev Tools와 인덱스 상태 확인

### 실제 실행한 CAT API

Kibana의 Dev Tools로 이동해 Console 입력창에 요청을 작성하고 실행했다. Console(콘솔)은 브라우저에서 Elasticsearch API 요청을 작성하고 응답을 확인하는 도구다. 이번에는 별도의 터미널 명령 대신 Kibana에서 다음 요청을 직접 실행했다.

```http
GET _cat/indices
```

**CAT(Compact and Aligned Text, 컴팩트 앤 얼라인드 텍스트)** API는 사람이 읽기 편하게 Elasticsearch 상태 정보를 제공한다. `_cat/indices`는 인덱스 목록과 샤드·문서·저장 용량 등의 정보를 확인하는 관리 API다. 문서 내용 자체를 검색하는 API와는 목적이 다르다.

당시 노트에 남은 출력 예시에서 상태와 이름 부분을 옮겼다. 전체 원시 응답을 그대로 재현한 것은 아니다.

```text
green open kibana_sample_data_ecommerce
green open kibana_sample_data_logs
green open kibana_sample_data_flights
```

세 샘플 인덱스가 나타났고 상태가 `green`, `open`으로 표시되었다. Sample Data 설치 이후 실제로 조회할 인덱스가 마련됐음을 확인한 결과다.

### 출력 컬럼 읽기

| 컬럼 | 의미 |
| --- | --- |
| `health` | 샤드 할당에 따른 인덱스 상태 |
| `status` | 인덱스의 열림·닫힘 상태 |
| `index` | 인덱스 이름 |
| `uuid` | 인덱스 고유 식별자 |
| `pri` | Primary Shard 수 |
| `rep` | Primary 하나당 설정된 Replica 수 |
| `docs.count` | Lucene 기준 삭제되지 않은 문서 수 |
| `docs.deleted` | 삭제 처리되었으나 병합으로 아직 제거되지 않은 Lucene 문서 수 |
| `store.size` | Primary와 Replica의 저장 공간 사용량 합계 |
| `pri.store.size` | Primary 기준 저장 공간 사용량 |

`docs.count`에는 nested 필드의 내부 Lucene 문서가 포함될 수 있다. 따라서 Elasticsearch에서 검색되는 논리적 문서 수를 확인할 때는 Count API 등 목적에 맞는 API를 사용한다. 저장 용량 역시 압축된 색인 데이터 기준이며 원본 수집 파일 크기와 같지 않다.

### green, yellow, red의 차이

| Health | 샤드 할당 상태 | 판단 |
| --- | --- | --- |
| green | 설정된 Primary와 Replica가 모두 할당됨 | 설정 기준 샤드 할당 정상 |
| yellow | Primary는 모두 할당되었으나 Replica 일부 미할당 | 복제 부족, 장애 시 위험 증가 |
| red | Primary 일부 이상 미할당 | 해당 데이터 일부 이용 불가 가능 |

`open`은 인덱스가 열려 검색 등의 요청을 처리할 수 있는 상태라는 의미다. Health의 색상과 별개의 정보이며 권한, 읽기·쓰기 차단, 실제 요청 성공까지 보장하지 않는다.

단일 노드에서는 같은 Primary의 Replica를 동일 노드에 함께 배치할 수 없다. 복제 수가 0이라면 단일 노드에서도 `green`이 가능하고, 복제본을 요구하지만 배치할 노드가 없다면 `yellow`가 될 수 있다. 당시 출력에서 복제 수나 자동 확장 설정을 확인하지 않았으므로 실제 설정값을 단정하지 않는다.

> [!IMPORTANT]
> 세 샘플 인덱스의 green 관찰은 클러스터 전체의 Health, 고가용성, 백업 및 복구 가능성을 검증한 결과가 아니다. 클러스터 상태는 별도 Health API로 확인해야 한다.

### REST API 복습 예시

강의에서는 컬럼 이름을 함께 출력하는 `?v` 옵션과 터미널에서 동일 API를 호출하는 예시도 소개했다. 아래 요청들은 복습용이며 별도 실행 결과는 남아 있지 않다.

Kibana Console:

```http
GET _cat/indices?v
```

Ubuntu VM 터미널(당시 HTTP 실습 환경):

```bash
curl -sL http://localhost:9200/_cat/indices?v
```

현재 운영 환경에서는 인증·TLS 및 권한을 적용한 주소와 방식으로 요청해야 한다. CAT 출력은 사람의 점검을 위한 것이므로 자동화 프로그램에서 컬럼 순서나 공백을 파싱하기보다는 필요한 JSON API를 선택한다. 예를 들어 인덱스 통계에는 `_stats`, 클러스터 Health에는 다음 API를 사용할 수 있다.

```http
GET _cluster/health
```

이 Health 요청은 추가 복습 예시로, 당시 실행하지 않았다.

### Console 화면에 있던 기본 검색 예시

```http
GET _search
{
  "query": {
    "match_all": {}
  }
}
```

| 항목 | 의미 |
| --- | --- |
| `GET _search` | 특정 인덱스를 지정하지 않은 검색 요청 |
| `query` | 검색 조건 정의 영역 |
| `match_all` | 검색 대상 범위의 모든 문서와 일치하는 조건 |

`match_all`은 조건에 일치하는 문서를 제한하지 않는다는 뜻이지 응답 한 번에 모든 문서를 반환한다는 뜻은 아니다. 기본 검색 결과는 최대 10개의 hit가 반환되며, 필요한 범위와 결과 크기 및 페이지 조회 방식을 별도로 지정한다.

위 요청은 당시 Console에 표시된 기본 예시다. 이 검색의 직접 실행이나 반환 문서 수는 확인되지 않는다. `GET _cat/indices` 실행 결과와 구분한다. 인덱스 생성·수정·삭제 및 구체적인 검색 조건 실습은 다음 수업의 학습 범위다.

## 24. 샘플 Dashboard 관찰

샘플 데이터 설치와 인덱스 확인 후 Kibana에서 미리 제공된 Dashboard를 열었다. Dashboard는 여러 차트, 수치, 표, 지도 등의 시각화 패널을 하나의 화면에 모아 데이터를 비교하고 탐색하는 기능이다.

### 당시 확인한 화면

| Dashboard | 당시 기록 |
| --- | --- |
| `[Flights] Global Flight Dashboard` | 항공편 통계, 지도, 시간대별 데이터, 항공사·목적지 관련 그래프와 여러 패널 관찰 |
| Web Logs 관련 Dashboard | 웹 로그 샘플의 시각화 화면 확인 |
| eCommerce Orders 관련 Dashboard | 주문 샘플의 시각화 화면 확인 |

Flight 화면에서는 개별 문서를 하나씩 열지 않아도 여러 관점에서 항공편 데이터를 함께 볼 수 있었다. Web Logs와 eCommerce 화면의 구체적인 수치나 패널 설정은 기록으로 확인되지 않으므로 별도의 분석 결과를 기재하지 않는다.

### 운영 환경에서 활용할 수 있는 방식

| 관찰 목적 | 확인할 데이터의 예 |
| --- | --- |
| 장애 분석 | 오류 로그와 발생 시각, 오류 빈도 |
| 트래픽 분석 | 요청 수, 상태 코드, 응답 시간 |
| 보안 분석 | 실패한 로그인, 비정상 접근 징후 |
| 인프라 모니터링 | CPU, 메모리, 디스크, 네트워크 지표 |
| 비즈니스 분석 | 주문 수, 매출, 주문 추이 |

위 표는 활용 예시이며 이날 운영 시스템에서 측정한 값은 아니다. 실제로 사용하려면 해당 데이터가 수집되어야 하고, 필드 타입과 시간 범위, 필터, 권한, 데이터 최신성 및 집계 조건이 목적에 맞아야 한다.

Dashboard에서 그래프가 표시되지 않을 경우에는 인덱스 존재 여부 → 조회 대상 설정 → 시간 범위·필터 → 데이터 필드와 권한 순서로 확인할 수 있다. 이는 추가 장애 점검 방법이며 이날 Dashboard 장애가 발생했거나 이 절차를 실행한 것은 아니다.

이번 실습에서는 제공된 Dashboard를 열어 저장된 데이터를 시각화하는 흐름을 관찰했다. 새로운 Dashboard 제작, 패널별 쿼리 검증, 실시간 운영 로그 분석이나 경보 구성은 확인한 범위에 포함되지 않는다.

## 25. 학습 결과와 다음 수업

오전에는 원본과 개인 Fork, 로컬 작업 사본을 구분하고 변경을 PR로 제안했다. 오후에는 수집·저장·시각화의 역할과 Kubernetes Manifest를 해석한 뒤, Ubuntu VM에 Elasticsearch와 Kibana를 직접 설치했다.

| 영역 | 확인한 범위 |
| --- | --- |
| GitHub 협업 | 개인 Fork·Clone·Commit·Push·PR 생성, 병합과 기여자 확인은 강사 시연 중심 |
| ELK 구조 | 구성요소 역할, Kubernetes Manifest와 연결 경로 해석 |
| 직접 설치 | 7.10.1 설치 및 버전 고정, APT·잠금·권한 오류 대응, 서비스 실행 |
| 연결 확인 | VM 내부 REST 응답, Windows 호스트의 9200·5601 접속 |
| 샘플 데이터 | 세 인덱스의 green/open 및 샘플 Dashboard 관찰 |

이번 기록에서 중요하게 본 것은 확인 대상마다 근거가 다르다는 점이다. 서비스가 실행 중이라는 표시만으로 외부 접속 성공을 판단할 수 없고, 인덱스가 보인다고 실제 로그 수집이 끝난 것도 아니다. PR의 병합 가능 표시도 같은 관점에서 실제 변경 반영 여부와 구분해야 한다.

다음 수업에서는 Index와 Document의 구조를 더 자세히 다루고 Mapping, Analyzer, CRUD(Create·Read·Update·Delete, 생성·조회·수정·삭제), Query DSL(Domain-Specific Language, 도메인 특화 언어) 등으로 학습을 이어간다. 주간 복습에는 이후 날짜의 한글 분석기 및 집계 관련 내용도 포함되어 있지만, 해당 실습 결과는 각각의 학습일 기록에 남긴다.

수업을 이어가기 전에는 서비스 실행 상태, VM 내부 HTTP 응답, 호스트 브라우저 접속 및 샘플 인덱스 존재 여부를 다시 확인하는 것이 좋다. 이는 일일 복습을 기반으로 한 다음 실습의 사전 확인 항목이며, 별도의 재실행 결과는 아니다.


## 참고자료

- [GitHub Docs - Fork a repository](https://docs.github.com/en/pull-requests/how-tos/work-with-forks/fork-a-repo)
- [GitHub Docs - Creating a pull request from a fork](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/creating-a-pull-request-from-a-fork)
- [GitHub Docs - Pull request reviews](https://docs.github.com/en/pull-requests/reference/pull-request-reviews)
- [GitHub Docs - Merging a pull request](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/merging-a-pull-request)
- [GitHub Docs - About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
- [GitHub Docs - Viewing a project's contributors](https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/viewing-a-projects-contributors)
- [GitHub Docs - Syncing a fork](https://docs.github.com/en/pull-requests/how-tos/work-with-forks/syncing-a-fork)
- [GitHub Docs - Profile reference](https://docs.github.com/en/account-and-profile/reference/profile-reference)
- [Elastic Docs - Elasticsearch index fundamentals](https://www.elastic.co/docs/manage-data/data-store/index-basics)
- [Elastic Docs - How full-text search works](https://www.elastic.co/docs/solutions/search/full-text/how-full-text-works)
- [Elastic Docs - Clusters, nodes, and shards](https://www.elastic.co/docs/deploy-manage/distributed-architecture/clusters-nodes-shards)
- [Elastic Docs - Shard allocation, relocation, and recovery](https://www.elastic.co/docs/deploy-manage/distributed-architecture/shard-allocation-relocation-recovery)
- [Elastic Docs - Elasticsearch REST APIs](https://www.elastic.co/docs/reference/elasticsearch/rest-apis)
- [Elastic Docs - Kibana saved objects](https://www.elastic.co/docs/extend/kibana/key-concepts/saved-objects)
- [Elastic Docs - How Logstash works](https://www.elastic.co/docs/reference/logstash/how-logstash-works)
- [Elastic Docs - Beats](https://www.elastic.co/docs/reference/beats)
- [Elastic Docs - Deploying and scaling Logstash](https://www.elastic.co/docs/reference/logstash/deploying-scaling-logstash)
- [Elastic Docs - Persistent queues](https://www.elastic.co/docs/reference/logstash/persistent-queues)
- [Kubernetes Docs - Pods](https://kubernetes.io/docs/concepts/workloads/pods/)
- [Kubernetes Docs - Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)
- [Kubernetes Docs - Service](https://kubernetes.io/docs/concepts/services-networking/service/)
- [Kubernetes Docs - DNS for Services and Pods](https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/)
- [Kubernetes Docs - ConfigMaps](https://kubernetes.io/docs/concepts/configuration/configmap/)
- [Kubernetes Docs - Volumes](https://kubernetes.io/docs/concepts/storage/volumes/)
- [Kubernetes Docs - Resource Management for Pods and Containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/)
- [Kubernetes Docs - StatefulSets](https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/)
- [Kubernetes Docs - Persistent Volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)
- [Elastic Docs - Elastic Cloud on Kubernetes](https://www.elastic.co/docs/deploy-manage/deploy/cloud-on-k8s)
- [Elastic Docs - Configuring Logstash for Docker](https://www.elastic.co/docs/reference/logstash/docker-config)
- [Elastic Docs - TCP input plugin](https://www.elastic.co/docs/reference/logstash/plugins/plugins-inputs-tcp)
- [Elastic Docs - Accessing event data and fields](https://www.elastic.co/docs/reference/logstash/event-dependent-configuration)
- [Elastic Docs - Install Kibana with Docker](https://www.elastic.co/docs/deploy-manage/deploy/self-managed/install-kibana-with-docker)
- [Elastic Docs - Discovery and cluster formation settings](https://www.elastic.co/docs/reference/elasticsearch/configuration-reference/discovery-cluster-formation-settings)
- [Elastic Docs - Security](https://www.elastic.co/docs/deploy-manage/security)
- [Elastic Docs - Snapshot and restore](https://www.elastic.co/docs/deploy-manage/tools/snapshot-and-restore)
- [Docker Docs - docker node ls](https://docs.docker.com/reference/cli/docker/node/ls/)
- [Docker Docs - docker node rm](https://docs.docker.com/reference/cli/docker/node/rm/)
- [Docker Docs - docker swarm leave](https://docs.docker.com/reference/cli/docker/swarm/leave/)
- [Elastic Docs - Install Elasticsearch with Debian package (7.10 archive)](https://www.elastic.co/guide/en/elasticsearch/reference/7.10/deb.html)
- [Elastic Docs - Install Elasticsearch with a Debian package](https://www.elastic.co/docs/deploy-manage/deploy/self-managed/install-elasticsearch-with-debian-package)
- [Elastic Docs - Install Kibana with Debian package](https://www.elastic.co/docs/deploy-manage/deploy/self-managed/install-kibana-with-debian-package)
- [Elastic - Product End of Life Dates](https://www.elastic.co/support/eol)
- [Ubuntu Manpages - apt-key](https://manpages.ubuntu.com/manpages/noble/man8/apt-key.8.html)
- [Ubuntu Manpages - apt-mark](https://manpages.ubuntu.com/manpages/noble/man8/apt-mark.8.html)
- [Ubuntu Manpages - apt](https://manpages.ubuntu.com/manpages/jammy/man8/apt.8.html)
- [Debian Manpages - apt-transport-https](https://manpages.debian.org/trixie/apt/apt-transport-https.1.en.html)
- [Ubuntu Server Docs - Automatic updates](https://ubuntu.com/server/docs/how-to/software/automatic-updates/)
- [Debian dpkg FAQ - Lock files](https://wiki.debian.org/Teams/Dpkg/FAQ)
- [GNU Bash Manual - What is a shell?](https://www.gnu.org/software/bash/manual/html_node/What-is-a-shell_003f.html)
- [systemd - systemctl](https://www.freedesktop.org/software/systemd/man/latest/systemctl)
- [Elastic Docs - Networking settings](https://www.elastic.co/docs/reference/elasticsearch/configuration-reference/networking-settings)
- [Elastic Docs - Migrating to 8.0](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/migrating-8.0.html)
- [Elastic Docs - General settings in Kibana](https://www.elastic.co/docs/reference/kibana/configuration-reference/general-settings)
- [Kibana Guide 7.10 - Quick start (archive)](https://www.elastic.co/guide/en/kibana/7.10/get-started.html)
- [Elastic Docs - Sample data](https://www.elastic.co/docs/manage-data/ingest/sample-data)
- [Elastic Docs - Kibana data views](https://www.elastic.co/docs/explore-analyze/find-and-organize/data-views)
- [Elastic Docs - Run API requests with Console](https://www.elastic.co/docs/explore-analyze/query-filter/tools/console)
- [Elastic API Docs - Get a compact list of indices](https://www.elastic.co/docs/api/elasticsearch/operation/operation-cat-indices)
- [Elastic API Docs - Get the cluster health status](https://www.elastic.co/docs/api/elasticsearch/operation/operation-cluster-health)
- [Elastic API Docs - Get index statistics](https://www.elastic.co/docs/api/elasticsearch/operation/operation-indices-stats)
- [Elastic Docs - Match all query](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-match-all-query)
- [Elastic Docs - Paginate search results](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/paginate-search-results)
- [Elastic Docs - Kibana dashboards](https://www.elastic.co/docs/explore-analyze/dashboards)
