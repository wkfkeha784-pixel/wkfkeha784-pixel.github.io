---
title: 10.13 - Bash 변수·조건·while·VM 메뉴 기초
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.13
description: 변수, 명령 치환, 산술 확장과 조건·반복을 사용해 VM 입력 메뉴를 준비한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 21주차
record_type: daily
study_date: '2026-10-13'
slug: kt-cloud-bootcamp-20261013
tags:
- Linux
- Bash
- Shell
- Automation
---

Bash(Bourne Again Shell)는 Linux 명령을 실행하고 여러 작업을 스크립트로 연결할 수 있는 셸이다. 기존에는 명령을 하나씩 입력하며 서버를 설정했다면, 이번 특강에서는 변수·조건문·반복문을 이용해 가상머신 생성 메뉴를 만드는 방향으로 학습했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 스크립트와 변수

스크립트 첫 줄의 Shebang(`#!/bin/bash`)은 직접 실행할 때 사용할 인터프리터를 지정한다. 실행 권한을 추가한 뒤 `./script.sh`로 실행하거나, Bash에 스크립트 파일을 인자로 전달할 수 있다.

```bash
#!/bin/bash
name="Linux"
printf '%s\n' "$name"
```

변수 할당은 `=` 양쪽에 공백을 두지 않는다. 큰따옴표로 변수 참조를 감싸면 공백이 포함된 값도 하나의 인자로 전달할 수 있다. 셸 변수와 환경변수의 차이는 대문자 여부가 아니라 하위 프로세스에 전달되는가에 있다. `export`로 표시한 변수는 이후 실행한 자식 프로세스의 환경으로 전달된다.

## 2. 명령 출력과 산술 결과

| 문법 | 역할 | 예제 |
| --- | --- | --- |
| `$name` | 변수 참조 | `"$name"` |
| `$(command)` | 명령의 표준 출력 수집 | `today=$(date +%F)` |
| `$((expression))` | 정수 산술 확장 | `total=$((2+3))` |

수업 화면에서는 `db.txt`의 특정 행을 grep으로 찾고 gawk로 세 번째 필드를 추출해 `busan`을 출력했다. AWK의 `$3`는 현재 레코드의 세 번째 필드이고 Bash 변수와는 다른 문법이다. 명령 치환으로 이러한 출력을 변수에 저장할 수 있다.

Bash의 기본 산술 확장은 정수 계산용이다. 소수 계산이 필요할 때 수업에서는 별도 계산 도구인 bc를 사용하는 방법도 학습했다.

## 3. 조건문은 종료 상태를 판단한다

![Bash 명령의 종료 상태와 조건 분기](../../images/kt-cloud-bootcamp-20261013/exit-status-flow.svg)

Bash의 if는 명령이 성공했는지 판단한다. 종료 상태 0은 성공, 0 이외는 실패 또는 조건 불충족을 의미한다. 숫자 0 자체가 거짓이라는 일반적인 프로그래밍 언어의 규칙과 혼동하면 안 된다.

```bash
name=""
if [ -z "$name" ]; then
  printf '%s\n' '이름이 비어 있습니다.'
else
  printf 'hello, %s\n' "$name"
fi
```

`-z`는 문자열 길이가 0인지 검사한다. `[ 0 ]`은 비어 있지 않은 문자열을 검사하므로 성공한다. 숫자 비교에는 `-eq`, `-lt` 등을 사용하고 Bash의 확장 조건식 `[[ ... ]]`에서도 비교할 대상을 구분해야 한다.

## 4. 반복과 메뉴 구성

| 문법 | 적합한 작업 |
| --- | --- |
| for | 정해진 목록·파일 처리 |
| while | 조건이 성공하는 동안 반복 |
| select | 사용자에게 메뉴 표시 |
| case | 선택값에 따라 작업 분기 |

강의에서는 파일 목록을 순회하며 파일과 디렉터리를 구분했고, 데이터 파일에서 전화번호를 추출해 발송 완료 문장을 출력했다. 이 예제는 출력 문장을 만드는 실습이며 실제 SMS 서비스를 호출한 것이 아니다.

`select`에서 메뉴 이름을 명령처럼 실행하자 존재하지 않는 명령이라는 오류가 발생했다. 선택값에 대응하는 동작을 case로 정하는 방식으로 수정 방향을 학습했다. 공백이 포함된 파일 이름을 처리할 때는 인용부호와 목록의 인자 경계도 중요하다.

## 5. VM 생성 메뉴 준비

![VM 자동화의 초기 입력 및 분기 구조](../../images/kt-cloud-bootcamp-20261013/vm-menu-flow.svg)

수업 후반에는 OS 번호, VM 이름, Flavor(사양 선택 이름), vCPU, RAM 및 IP를 담을 변수를 준비했다. Ubuntu 및 Rocky Linux 이미지의 선택 메뉴를 만들고 입력이 비어 있으면 다시 요청하는 흐름까지 작성했다.

이날 완성한 것은 입력 메뉴의 초안이다. 실제 이미지 복제와 VM 생성·접속은 다음 수업에서 이어서 진행했다. 입력을 받았다는 사실과 리소스를 생성했다는 사실부터 구분하는 것이 자동화 코드의 출발점이다.

## 참고자료

- [GNU Bash Reference Manual](https://www.gnu.org/software/bash/manual/bash.pdf)
- [GNU Awk User's Guide](https://www.gnu.org/software/gawk/manual/gawk.html)
