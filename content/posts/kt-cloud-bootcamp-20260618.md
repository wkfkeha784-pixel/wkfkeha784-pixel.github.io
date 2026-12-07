---
title: "06.18 - GitLab CI·Docker Swarm 배포 및 Ansible 연동 준비"
date: 2026-12-06
draft: false
record_period: "학습일 2026.06.18"
description: "GitLab Runner 기본 Pipeline부터 컨테이너 이미지 빌드·배포 및 Ansible 연동 준비까지의 학습기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 6주차"]
record_type: "daily"
study_date: "2026-06-18"
tags: ["KT Cloud Bootcamp", "GitLab", "CI/CD", "Docker", "Docker Swarm", "Ansible"]
---

6월 17일에는 GitLab CE와 Runner를 구성하고 Runner의 연결 상태를 확인했다. 18일에는 실제 프로젝트에 작업 정의를 추가하여 Runner가 명령을 실행하도록 구성했다. 이후 이미지 저장소와 Swarm 배포로 이어지는 실습의 출발점이다.

당시 학습 노트에 남은 설정과 관찰 결과를 중심으로 정리한다. 원시 Job 로그나 전체 터미널 캡처가 없는 부분은 기록상의 결과와 복습용 예제를 구분한다.

[부트캠프 6주차 학습기록](../kt-cloud-bootcamp-week-06/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 전날 준비와 오늘의 목표

GitLab CE(Community Edition, 커뮤니티 에디션)는 소스 코드와 개발 작업을 관리하는 GitLab의 배포 형태 중 하나다. 전날에는 GitLab 서버와 Runner의 등록 및 통신 기반을 준비했다. Runner가 Online으로 나타나는 것과 실제 작업이 성공하는 것은 서로 다른 검증 단계다.

이날 첫 실습에서는 Docker 이미지 빌드에 앞서 간단한 명령을 실행해 CI 작업의 기본 조건을 확인했다.

| 확인 대상 | 목적 |
| --- | --- |
| 프로젝트 파일 | 실행할 작업 정의와 소스가 원격 저장소에 존재하는가 |
| Pipeline | 변경에 따른 작업 흐름이 생성되는가 |
| Runner | 조건에 맞는 작업을 수신하는가 |
| Job 로그 | 실제 실행 위치와 실행 계정을 확인할 수 있는가 |
| 수동 실행 | 실행 시점을 사용자가 제어할 수 있는가 |

당일 Daily Review에는 기본 Pipeline 실행, Runner 태그 오타 수정, 수동 실행 확인이 완료 항목으로 기록되어 있다. 이 세 가지는 이후 이미지 빌드·배포와 별개의 기본 실행 검증이다.

## 2. 코드 변경에서 Pipeline·Job·배포까지

- **CI(Continuous Integration, 지속적 통합)**: 코드 변경을 자주 통합하면서 자동 빌드와 검사 등을 수행하는 방식이다.
- **Continuous Delivery(지속적 전달)**: 배포 가능한 상태를 유지하는 데 초점을 둔다.
- **Continuous Deployment(지속적 배포)**: 조건을 만족한 변경의 실제 배포 자동화에 초점을 둔다.

CD는 Continuous Delivery 또는 Continuous Deployment를 뜻한다.

| 구성 요소 | 역할 |
| --- | --- |
| GitLab | 저장소와 CI/CD 작업 상태 관리 |
| Pipeline(파이프라인) | 여러 작업의 실행 흐름 |
| Stage(스테이지) | 작업을 논리적 단계로 분류 |
| Job(잡) | 실행할 명령과 조건을 정의한 작업 단위 |
| Runner(러너) | 할당된 Job의 실행 및 결과 보고 |
| Executor(실행기) | Job을 어느 환경에서 실행할지 결정 |

**실행 흐름**

1. 개발자가 코드를 Push하면 GitLab이 해당 변경과 CI 설정을 평가한다.
2. 조건에 해당하는 Job이 생성되면 이를 실행할 수 있는 Runner가 작업을 받아 처리한다.
3. Runner가 로그와 상태를 보고한다.

Stage 순서와 Job 의존성에 따라 실행 흐름을 구성할 수 있다.

첫 번째 실습의 Job은 작업 환경을 출력하는 명령만 포함한다. Docker 이미지를 생성하거나 웹 서비스를 배포하는 명령은 아직 없으므로 이 Job의 성공만으로 배포 성공을 판단할 수 없다.

공식 문서: [CI/CD pipelines](https://docs.gitlab.com/ci/pipelines/).

## 3. 프로젝트 파일 구성과 실행 환경

당시 프로젝트 이름은 `test1`이었다. 작업자가 로그인한 계정의 홈 디렉터리 아래에서 파일을 준비한 뒤 GitLab에 반영했다. 다음은 원본에 기록된 세 파일의 구성이다.

```text
test1/
├── index.html
├── Dockerfile
└── .gitlab-ci.yml
```

| 파일 | 해석 주체 | 용도 |
| --- | --- | --- |
| index.html | 웹 브라우저 | 테스트 페이지 내용 |
| Dockerfile | Docker 빌더 | 이미지 구성 방법 |
| .gitlab-ci.yml | GitLab CI/CD | 작업과 실행 조건 정의 |

GitLab CI 설정 파일은 기본적으로 저장소 루트의 `.gitlab-ci.yml`을 사용한다. 별도 CI 설정 경로를 지정하는 구성도 가능하지만 이번 실습의 구성은 기본 경로다.

당시 로컬 작성 환경과 Runner의 체크아웃 환경은 별도 작업 공간이다. Git에 반영되지 않은 로컬 파일을 Runner가 자동으로 읽는다고 가정하면 안 된다. 파일명 앞의 점이 있는 CI 설정 파일을 빠뜨리지 않도록 확인한다.

## 4. index.html과 Dockerfile

원본 학습 노트의 테스트 페이지는 다음과 같다.

```html
<center><h1>TEST PAGE</h1></center>
```

복잡한 애플리케이션 대신 짧은 문자열을 사용하면 기본 nginx 페이지와 직접 준비한 페이지를 구별하기 쉽다. 위 HTML은 당시 기록이며, 현대 HTML 작성 시에는 정렬을 CSS로 처리할 수 있다.

당시 Dockerfile 내용:

```dockerfile
FROM nginx
ADD index.html /usr/share/nginx/html/index.html
```

- **`FROM`**: 기반 이미지를 선택하는 빌드 명령어다.
- **`ADD`**: 빌드 컨텍스트의 파일 등을 이미지 안으로 가져오는 명령어다.

이 설정은 nginx 이미지의 기본 웹 문서 경로에 테스트 파일을 넣기 위한 것이다.

**Build Context(빌드 컨텍스트)**는 이미지 빌드에 사용할 수 있도록 빌더에 제공하는 파일 범위다. 이 실습에서는 프로젝트 디렉터리를 컨텍스트로 사용할 수 있다. 파일이 저장소에 존재하더라도 선택한 컨텍스트에 포함되지 않으면 빌드에서 참조할 수 없다.

복습에서는 단순 파일 복사 목적에 `COPY`를 사용하는 구성을 고려할 수 있다. 또한 `FROM nginx`는 버전이 고정되지 않은 참조이므로 재현성 확보가 필요한 환경에서는 검증된 버전 또는 digest(이미지 콘텐츠 식별값)를 선택한다. 이러한 개선은 당시 실행한 설정과 구분한다.

공식 문서: [Dockerfile reference](https://docs.docker.com/reference/dockerfile/).

## 5. Dockerfile 명령을 터미널에 입력한 오류

**증상**

실습 중 파일 입력 흐름이 끊긴 상태에서 Dockerfile 문법을 터미널에 직접 입력했다. 장애 대응 노트에는 다음 오류가 기록되어 있다.

```text
FROM: command not found
ADD: command not found
```

**원인**

이 오류는 nginx 이미지 다운로드나 Docker daemon 장애를 의미하지 않는다. 셸이 `FROM`과 `ADD`를 실행 가능한 Linux 명령으로 해석했기 때문이다. Dockerfile 명령은 파일에 기록하고 이미지 빌더가 해석하도록 해야 한다.

| 구분 | 실행 내용 |
| --- | --- |
| 증상 | 셸에서 command not found 발생 |
| 원인 | Dockerfile 지시어를 셸 명령으로 입력 |
| 조치 | Dockerfile 내용을 다시 작성 |
| 확인 | 파일 내용이 의도한 두 줄인지 확인 |

**당시 복구 방법**

원본에 기록된 복구 방법은 다음과 같다. 프로젝트 디렉터리에서 실행하며 기존 파일을 덮어쓰므로 다른 작업이 들어 있는 Dockerfile이라면 먼저 내용을 확인해야 한다.

```bash
echo 'FROM nginx' > Dockerfile
echo 'ADD index.html /usr/share/nginx/html/index.html' >> Dockerfile
cat Dockerfile
```

- `>`: 파일을 새로 쓰거나 기존 내용을 비우고 기록한다.
- `>>`: 기존 파일의 뒤에 추가한다.
- `cat > Dockerfile` 방식이라면 입력 완료 후 빈 줄에서 Ctrl+D로 입력을 끝낼 수 있다.

파일 작성이 중단된 상태에서는 추가 Dockerfile 지시어를 셸에 입력하지 않는다.

당시 자료는 오류와 복구 방법을 기록하고 이후 이미지 빌드 성공까지 이어지지만, 이 시점의 원시 파일 검사 출력은 남아 있지 않다. 파일 작성 정상화와 이미지 빌드 성공은 별도로 판단한다.

## 6. 초기 GitLab CI YAML 구성

YAML(YAML Ain't Markup Language, 야믈)은 구조화된 설정을 표현하는 데이터 형식이다. 들여쓰기가 설정의 계층을 결정하므로 Job과 하위 키의 위치를 구분해야 한다.

당시 초기 설정:

```yaml
test1-job:
  only:
    - master
  tags:
    - build-server
  script:
    - echo $PWD
    - echo $USER
```

| 항목 | 의미 |
| --- | --- |
| test1-job | Job의 이름 |
| only | Job을 포함할 ref 등의 조건 |
| master | 당시 사용한 브랜치 이름 |
| tags | Runner 선택 조건 |
| script | Runner에서 실행하는 명령 |

**실행 조건과 적용 범위**

이 구성은 당시 master 브랜치에 Push하면서 사용했다. `only: master` 자체가 Push 이벤트만 허용한다는 뜻은 아니다. Pipeline의 생성 조건과 Job 포함 조건은 구분해야 한다. 현재 GitLab 공식 문서에서는 `only`와 `except` 대신 `rules` 사용을 권장한다.

다음은 master 브랜치의 Push만 명시적으로 허용하는 복습용 대안이며, 당시 적용하거나 실행한 설정은 아니다.

```yaml
test1-job:
  rules:
    - if: '$CI_PIPELINE_SOURCE == "push" && $CI_COMMIT_BRANCH == "master"'
  tags:
    - build-server
  script:
    - echo $PWD
    - echo $USER
```

`rules`로 이벤트와 브랜치 조건을 함께 표현하면 실행 범위를 더 명확하게 설정할 수 있다. 실제 사용 시 프로젝트 기본 브랜치 및 Pipeline 정책과 일치하는지 확인해야 한다.

공식 문서: [CI/CD YAML syntax reference](https://docs.gitlab.com/ci/yaml/), [Deprecated keywords](https://docs.gitlab.com/ci/yaml/deprecated_keywords/).

## 7. Git 반영과 Runner 실행 계정 확인

당시 학습 노트에는 프로젝트 파일을 작성한 뒤 master 브랜치에 반영한 흐름이 남아 있다. 다음 명령은 원본에 정리된 Git 작업 순서다.

```bash
git status
git add .
git commit -m "Add GitLab CI test files"
git push origin master
```

`git add .`는 현재 디렉터리 아래의 변경을 폭넓게 등록하므로 실제 운영에서는 변경 범위와 비밀정보 포함 여부를 먼저 검사한다. 커밋 메시지의 실제 실행 원문과 커밋 SHA는 별도로 확인되지 않았다.

**당시 실행 계정과 경로**

Job의 두 명령은 `PWD`(현재 작업 디렉터리를 나타내는 셸 변수)와 `USER`(사용자 이름을 나타내는 환경 변수)를 출력한다. Daily Review에서는 실행 사용자를 `gitlab-runner`, 작업 위치를 `/home/gitlab-runner/builds/...`로 정리했다. 전체 체크아웃 경로의 실제 원시 출력은 확인되지 않았다.

| 구분 | 당시 기록 또는 설명 |
| --- | --- |
| 로컬 작성 환경 | 로그인 사용자의 프로젝트 폴더 |
| Runner 실행 계정 | gitlab-runner로 기록 |
| Runner 작업 위치 | Runner 관리하의 builds 디렉터리 |
| 정확한 전체 경로 | 원시 출력 미확인 |

**Shell executor의 실행 환경**

Shell executor는 Runner 호스트에서 셸 명령을 실행한다. 공식 문서의 기본 체크아웃 경로에는 작업 디렉터리와 동시 실행 식별자, 프로젝트 경로 등이 포함되며 실제 설정에 따라 변경될 수 있다. 다른 executor나 설치 방식에서도 항상 동일 계정과 경로를 사용한다고 일반화하면 안 된다.

복습용 진단 명령:

```bash
pwd
id -un
printf '%s\n' "$CI_PROJECT_DIR"
```

`id -un`은 실제 유효 사용자 이름을 확인하는 데 사용한다. 위 세 명령은 추가 점검용으로, 당시 별도 실행 결과가 확인된 것은 아니다. 로그를 공개할 때는 내부 경로나 Runner 식별자가 드러나지 않도록 주의한다.

Shell executor는 Job 간 격리가 제한적이므로 신뢰할 수 있는 프로젝트 및 실행자만 사용하는 것이 중요하다. 일반 사용자에게 동작하는 명령이 Runner 계정에서 동작한다고 보장할 수 없다는 점이 이후 경로·권한 문제의 핵심이다.

공식 문서: [The Shell executor](https://docs.gitlab.com/runner/executors/shell/).

## 8. Runner Online 상태에서 Pipeline이 멈춘 원인

**증상**

Pipeline이 생성됐지만 Job을 실행하지 못하고 Pending 또는 stuck 상태에 머물렀다. 당시 Runner는 Online이었으며 실제 원인은 태그 철자 불일치였다.

| 확인 위치 | 당시 값 |
| --- | --- |
| Runner에 설정된 태그 | bulid-server |
| Job의 tags | build-server |
| 수정 후 일치할 값 | build-server |

**태그 매칭 원리**

Runner 태그는 Git 태그나 Docker 이미지 태그와 다르다. GitLab은 Job이 요구하는 모든 Runner 태그를 가진 Runner 중 실행 가능한 대상을 선택한다. Runner가 추가 태그를 보유하는 것은 가능하지만 필수 태그 하나라도 빠지면 매칭되지 않는다.

전날 기록의 등록 태그는 `build-server`였으나 이날 장애 기록의 실제 값은 `bulid-server`다. 어느 시점에 오타가 생겼는지는 확인되지 않았으므로 추정하지 않는다.

**당시 조치와 결과**

실습에서는 Runner 태그를 교정하고 Job 설정과 일치시킨 후 기본 Pipeline 실행을 확인한 것으로 기록되어 있다. 정확한 Job ID, 대기 시간, 수정 전후 원시 화면은 확인되지 않았다.

**같은 증상 발생 시 점검 순서**

1. GitLab 프로젝트의 Settings → CI/CD → Runners 영역에서 태그와 Runner 상태를 먼저 확인한다. 버전에 따라 UI 위치는 달라질 수 있다.
2. 태그가 맞는데도 대기하는 경우에는 Runner의 프로젝트 연결 범위, 일시 정지 여부, 보호 브랜치 조건 및 실행 슬롯을 추가로 점검한다.

이들은 일반적인 진단 후보이며 당시 추가 장애로 확인된 것은 아니다.

Runner 설정만 수정했다면 반드시 소스 커밋을 추가해야 하는 것은 아니다. Job 설정 파일이 잘못되었을 때에는 파일 수정과 Git 반영이 필요하다.

공식 문서: [Configuring runners](https://docs.gitlab.com/ci/runners/configure_runners/).

## 9. 자동 실행과 when: manual 수동 실행

기본 Job이 실행되는 것을 확인한 뒤 사용자가 직접 실행 시점을 선택하는 설정을 학습했다. 당시 기록의 설정은 다음과 같다.

```yaml
test1-job:
  when: manual
  only:
    - master
  tags:
    - build-server
  script:
    - echo $PWD
    - echo $USER
```

| 구분 | 자동 Job | 수동 Job |
| --- | --- | --- |
| 시작 조건 | 실행 조건 충족 후 Runner 할당 | 사용자의 실행 요청 후 Runner 할당 |
| GitLab 화면 | 대기·실행·완료 상태 | 실행 버튼을 통한 시작 가능 |
| 활용 | 반복 검사와 빌드 | 확인이 필요한 작업 시점 제어 |

**실습 결과와 확인 기준**

당시 Daily Review에 `when: manual`을 적용한 수동 실행 확인이 완료 항목으로 남아 있다. 자동 실행과 수동 실행 모두 실제 Job 로그를 확인해야 실행 성공 여부를 판단할 수 있다. 수동 버튼이 표시되는 것만으로 명령 실행 성공이 증명되지는 않는다.

**수동 Job의 성공 조건**

- 현재 GitLab 문서 기준으로 Job 최상위의 `when: manual`은 기본적으로 `allow_failure: true`인 선택적 수동 작업이다. 실행하지 않거나 실패해도 전체 Pipeline이 성공 상태로 표시될 수 있다.
- 반면 `rules` 내부의 수동 설정은 기본값이 다르다.
- 따라서 운영 단계에서 반드시 통과해야 하는 수동 작업이라면 `allow_failure: false` 등을 명시적으로 검토해야 한다.

수동 실행 버튼만으로 독립적인 승인 절차나 최소 권한이 구현되지는 않는다. 배포 대상 환경에 대한 권한과 승인 조건도 별도로 설계해야 한다. 이날은 단순 출력 Job으로 수동 실행 흐름을 확인했으며 운영 배포 승인 정책을 구현한 실습은 아니다.

공식 문서: [Control how jobs run](https://docs.gitlab.com/ci/jobs/job_control/).

![Runner 태그 오타에 따른 Job 대기와 자동·수동 실행 조건](../../images/kt-cloud-bootcamp-20260618/runner-tag-job-matching.svg)

## 10. Registry, Repository, Tag

기본 Job 실행을 확인한 뒤 Docker 이미지의 생성과 외부 저장소 업로드를 자동화했다.

- **Registry(레지스트리)**: 컨테이너 이미지의 저장·배포 서비스를 제공한다.
- **Repository(리포지터리)**: Registry 안에서 특정 이미지의 여러 버전을 관리하는 단위다.

| 구분 | 예시 | 역할 |
| --- | --- | --- |
| Registry | docker.io | 이미지 저장 서비스 |
| Namespace | exampleuser | 사용자 또는 조직의 이름 공간 |
| Repository | example-app | 이미지 저장 단위 |
| Tag | 1 | 이미지 버전 등을 구별하는 이름표 |

이후 명령의 `exampleuser/example-app:1`은 실제 계정과 저장소를 치환한 설명용 이미지 이름이다. 직접 실행하려면 쓰기 권한이 있는 자신의 저장소로 바꿔야 한다.

**이미지 참조 형식**

일반적인 이미지 참조 형식은 `[HOST[:PORT]/]NAMESPACE/REPOSITORY[:TAG]`다. Docker Hub를 사용할 때 호스트는 생략할 수 있으며 태그 생략 시 기본값은 latest다. 숫자 1은 이번 실습에서 정한 이름이지 Docker가 자동으로 증가시키는 버전 번호가 아니다.

GitLab 저장소에는 코드와 Dockerfile을, Docker Hub에는 빌드된 이미지를 저장한다. 따라서 소스 Push와 이미지 Push는 서로 다른 작업이다.

공식 문서: [docker image tag](https://docs.docker.com/reference/cli/docker/image/tag/).

## 11. Docker Hub 인증과 비대화형 로그인

이미지를 업로드하려면 대상 저장소에 쓰기 권한이 있어야 한다. 당시에는 Docker Hub 토큰을 파일에 보관하고 Runner가 이를 읽어 로그인하도록 구성했다. 정확한 토큰 종류와 권한 범위는 기록에서 확인되지 않는다.

당시 명령의 계정명만 치환한 형태:

```bash
cat /home/gitlab-runner/my_password.txt | docker login --username exampleuser --password-stdin
```

- **STDIN(Standard Input, 표준입력)**: 프로그램이 입력을 받는 기본 스트림이다.
- **파이프(`|`)**: 앞 명령의 표준출력을 뒤 명령의 표준입력으로 연결한다.

이 방식은 비밀번호나 토큰을 명령줄 인자로 직접 작성하지 않고 전달한다.

CI Job은 사람이 직접 비밀번호를 입력하지 않는 비대화형 환경에서 실행되므로 인증 과정도 자동화해야 한다. 그러나 표준입력 사용 자체가 비밀 파일의 저장·접근·로그 노출 위험까지 제거하지는 않는다. 토큰은 화면이나 로그에 출력하지 않고 저장소에도 커밋하지 않는다.

공식 문서: [docker login](https://docs.docker.com/reference/cli/docker/login/).

## 12. 토큰 파일 경로와 실행 계정

**증상**

로그인 사용자의 홈에 토큰 파일을 만들었지만 Runner는 별도 계정으로 Job을 실행했다. 원본 노트에는 다음 오류가 기록되어 있다.

```text
cat: /home/gitlab-runner/my_password.txt: No such file or directory
password is empty
```

**원인**

실제 실행 주체의 홈에서 파일을 찾았으나 해당 경로에 파일이 없었던 것이 원인이다. 경로가 존재하는지와 실행자가 파일을 읽을 수 있는지는 별개의 조건이다.

| 구분 | 파일 위치 |
| --- | --- |
| 최초 작성 위치(계정명 치환) | /home/exampleuser/my_password.txt |
| Runner가 참조한 위치 | /home/gitlab-runner/my_password.txt |

**당시 조치**

당시에는 파일을 Runner 홈으로 복사하고 소유권을 gitlab-runner 계정으로 변경한 뒤 권한을 600으로 설정했다. 600은 소유자에게 읽기·쓰기 권한을 부여하고 그룹과 기타 사용자에게는 권한을 주지 않는다. 실제 권한 검사 원시 출력은 확인되지 않았다.

**복습용 권한 확인**

복습용 읽기 전용 점검 명령(관리 권한이 있는 Runner 호스트에서 실행):

```bash
sudo stat -c '%U %G %a' /home/gitlab-runner/my_password.txt
sudo -u gitlab-runner test -r /home/gitlab-runner/my_password.txt
```

첫 명령은 소유자·그룹·권한을, 두 번째는 Runner 계정의 읽기 가능 여부를 종료 상태로 확인한다. 두 명령의 실제 실행 결과는 미확인이다. 토큰 내용을 출력하는 방식의 검증은 사용하지 않는다.

파일 복사는 당시 실습의 조치이며 현재 운영 환경에 그대로 권장하는 방식은 아니다. 장기 보관되는 평문 토큰 파일은 별도의 보호와 폐기 정책이 필요하다.

## 13. ]cat 오입력과 비대화형 로그인 실패

**증상**

토큰 파일의 위치 문제와 별도로 로그인 명령 앞에 불필요한 문자가 붙은 오류도 기록되어 있다.

```text
Command ']cat' not found
Error: Cannot perform an interactive login from a non TTY device
password is empty
```

TTY(TeleTYpewriter에서 유래한 터미널 인터페이스)는 프로그램이 터미널을 통해 입출력하는 환경과 관련된 개념이다. CI처럼 일반적인 대화형 터미널 입력이 없는 환경에서는 로그인 명령이 유효한 표준입력을 받도록 구성해야 한다.

**원인**

당시에는 `cat` 앞에 대괄호가 붙어 셸이 존재하지 않는 명령을 찾으려 했다. 앞 명령이 토큰을 전달하지 못했으므로 뒤의 로그인 역시 정상 인증에 필요한 입력을 받지 못했다. 해당 오류 문자열은 당시 기록이며 모든 Docker 버전에서 동일한 형태로 표시된다고 단정할 수 없다.

**당시 해결 및 재발 방지**

불필요한 문자를 제거하고 정상 명령으로 실행한 후 Login Succeeded를 확인한 것으로 기록되어 있다. 명령 수정과 파일 위치 확인을 별개로 처리해야 한다. Bash 복습 환경이라면 pipefail 옵션을 사용해 파이프 앞쪽 명령의 실패도 파이프 전체의 종료 상태에 반영할 수 있다. 이 옵션은 당시 적용 사실이 확인된 것은 아니다.

![실행 계정의 토큰 파일 경로 및 입력 오류 해결](../../images/kt-cloud-bootcamp-20260618/runner-token-input-path.svg)

## 14. before_script와 Build·Push 작업 구성

기존 출력 테스트 Job을 이미지 생성과 업로드 작업으로 변경했다. 원본에 기록된 YAML에서 실제 계정 및 저장소 이름만 예시로 치환했다.

```yaml
test1-job:
  only:
    - master
  tags:
    - build-server
  before_script:
    - cat /home/gitlab-runner/my_password.txt | docker login --username exampleuser --password-stdin
  script:
    - docker build -t exampleuser/example-app:1 .
    - docker push exampleuser/example-app:1
```

| 설정 | 역할 |
| --- | --- |
| before_script | 본 작업에 필요한 인증 준비 |
| script 첫 명령 | Dockerfile과 컨텍스트로 이미지 빌드 |
| script 두 번째 명령 | 생성한 이미지의 지정 태그를 Registry에 업로드 |

GitLab은 before_script와 script의 명령을 결합하여 동일 셸에서 실행한다. 위 구성에는 배포 명령이 없다. 따라서 Job이 정상 완료되어도 서비스가 자동 배포됐다는 의미는 아니다.

변경한 CI 설정을 커밋하고 master 브랜치로 Push하는 과정은 당시 기록에 남아 있다. 구체적인 커밋 ID와 원시 로그는 확인되지 않았다.

공식 문서: [GitLab CI/CD YAML](https://docs.gitlab.com/ci/yaml/#before_script).

## 15. Login Succeeded와 자격증명 저장

당시 노트에 기록된 인증 성공 메시지:

```text
Login Succeeded
```

**인증 성공의 범위**

이 메시지는 Registry 로그인 성공을 나타낸다. 대상 Repository의 쓰기 권한, 로컬 Docker daemon 접근, 이미지 빌드, Push 성공까지 보장하는 것은 아니다.

원본에는 Docker 설정 파일에 자격증명이 암호화되지 않은 상태로 저장될 수 있다는 경고도 설명되어 있다. 실제 당시 credential helper 설정이나 경고 원시 로그는 확인되지 않았다.

**자격증명 보관 방식**

Docker는 credential store 또는 helper를 이용해 자격증명을 외부 저장소에 관리할 수 있다. 적절한 저장 도구가 없으면 설정 파일에 인증 정보가 인코딩된 형태로 저장될 수 있으며 인코딩은 암호화가 아니다.

**운영 시 보호 조건**

운영 환경에서는 최소 권한 토큰과 GitLab의 보호된 CI/CD 변수 또는 별도 비밀 관리 시스템을 검토한다. 변수 마스킹은 로그에서 값이 보이지 않도록 돕지만 악의적인 Job 코드가 비밀에 접근하는 것까지 막는 보안 경계는 아니다. 신뢰된 브랜치와 실행자, Runner 격리가 함께 필요하다.

공식 문서: [Docker credential stores](https://docs.docker.com/reference/cli/docker/login/#credential-stores), [GitLab CI/CD variables](https://docs.gitlab.com/ci/variables/).

## 16. Docker socket 접근 권한 오류

**증상**

Registry 로그인 이후 빌드 단계에서 다음 오류가 발생했다는 기록이 있다.

```text
ERROR: permission denied while trying to connect to the Docker API at unix:///var/run/docker.sock
```

**접근 권한의 경계**

Docker CLI(Command Line Interface, 명령줄 인터페이스)는 요청을 Docker daemon(데몬, 백그라운드 서비스)에 전달한다. 당시 Linux 환경에서는 Unix domain socket을 통해 통신했으며 실행 계정이 해당 소켓에 접근하지 못했다.

| 구분 | Registry 인증 | Docker daemon 접근 |
| --- | --- | --- |
| 대상 | Docker Hub | 로컬 Docker Engine |
| 자격 조건 | 토큰 및 저장소 권한 | 소켓 접근 및 실행 계정 권한 |
| 당시 기록 | 로그인 성공 | 빌드 접근 거부 |

로그인이 성공한 상태에서 소켓 접근이 거부되었다면 토큰을 재발급하는 것보다 해당 소켓과 실행 계정을 확인하는 것이 적절하다. Docker context 또는 DOCKER_HOST가 다른 환경에서는 실제 daemon 연결 대상부터 확인해야 한다.

## 17. docker 그룹 추가와 Runner 재시작

**당시 조치**

당시 실습에서는 gitlab-runner 계정에 docker 그룹을 추가하고 서비스를 재시작했다.

```bash
sudo usermod -aG docker gitlab-runner
sudo systemctl restart gitlab-runner
```

**`-aG`**는 기존 보조 그룹을 유지하면서 지정 그룹을 추가하는 옵션이다. 이미 실행 중인 프로세스의 그룹 자격이 자동으로 바뀌는 것은 아니므로 당시에는 Runner 서비스를 다시 시작했다. 운영 환경에서는 실행 중인 Job 및 다른 사용자의 작업에 미치는 영향을 먼저 확인해야 한다.

**복습용 확인**

복습용 확인 명령:

```bash
id gitlab-runner
sudo -u gitlab-runner docker ps
```

첫 명령은 계정의 그룹 정보를, 두 번째는 해당 사용자로 Docker API 요청을 수행할 수 있는지 확인한다. 컨테이너 목록이 비어 있어도 요청이 정상 종료되면 접근 확인에는 도움이 된다. 다만 이 두 명령의 실제 원시 출력은 확인되지 않았으며 별도 Job 재실행 결과와 구별한다.

> [!WARNING]
> 일반적인 rootful Docker 환경에서 docker 그룹은 사실상 root 수준의 권한을 부여한다. 공유 Runner나 신뢰되지 않은 소스 코드를 실행하는 환경에 무조건 부여해서는 안 된다. 소켓 권한을 모두에게 열어주는 방법도 피한다. 전용 빌드 환경, Rootless Docker, 제한된 권한과 신뢰 범위를 검토한다.

공식 문서: [Linux post-installation steps for Docker Engine](https://docs.docker.com/engine/install/linux-postinstall/).

![Registry 인증과 Docker daemon 접근 권한의 분리](../../images/kt-cloud-bootcamp-20260618/registry-auth-daemon-access.svg)

## 18. 실패 Job 재시도와 이미지 빌드·Push

권한을 수정한 후 GitLab에서 실패한 작업을 Retry했다. 원본과 Daily Review에는 이미지 빌드 및 Docker Hub Push 성공이 기록되어 있다.

```bash
docker build -t exampleuser/example-app:1 .
docker push exampleuser/example-app:1
```

- 첫 번째 명령: `-t`는 결과 이미지 이름과 태그를 지정하며 마지막 점은 현재 디렉터리를 빌드 컨텍스트로 사용한다는 의미다.
- 두 번째 명령: 해당 이미지 참조를 Registry로 업로드한다. Registry에 이미 존재하는 레이어는 재사용될 수 있다.

재시도는 기존 Pipeline의 실패 작업을 다시 실행하는 방식이며 새 커밋을 만드는 것과는 다르다. 당시 재시도 이후의 정확한 Job ID, 빌드 시간, 이미지 ID와 레이어별 업로드 로그는 확인되지 않았다.

복습에서는 명령이 성공했는지만 아니라 실제 Registry에 대상 이미지 참조가 생성되었는지 확인하는 것이 중요하다. 빌드 컨텍스트에 비밀 파일이 포함되지 않도록 구성하는 것도 필요하다.

공식 문서: [docker buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/), [docker image push](https://docs.docker.com/reference/cli/docker/image/push/).

## 19. Docker Hub tag 1 확인과 CI 성공 범위

당시 Docker Hub 화면을 확인한 내용이 메인 노트에 남아 있다.

| 확인 항목 | 학습 노트의 기록 |
| --- | --- |
| Repository | exampleuser/example-app (치환) |
| Tag | 1 |
| Last pushed | 확인 당시 약 1분 전 |
| Build·Push | 성공으로 기록 |

이는 당시 관찰을 정리한 메모이며 현재 Docker Hub 화면을 다시 조회한 결과는 아니다. 정확한 업로드 시각, digest, 이미지 크기, 저장소 공개 여부 및 토큰 scope는 확인되지 않았다.

이 단계의 성과는 코드 변경을 기반으로 Runner가 이미지 빌드와 업로드를 수행하는 CI 흐름을 구성했다는 것이다. 업로드된 태그만으로 실제 Swarm 서비스가 실행되거나 사용자 요청에 정상 응답하는지까지 판단할 수 없다. 또한 동일 태그를 다시 사용하면 참조 대상이 바뀔 수 있으므로 특정 커밋과 이미지의 대응 관계를 보존하는 문제는 별도로 다룬다.

## 20. CI 결과물을 실제 서비스로 배포하기

앞 단계에서는 Runner가 소스 코드로 이미지를 만들고 Docker Hub에 업로드했다. 이번에는 그 이미지를 Swarm에서 실행하도록 배포 명령을 추가했다.

| 단계 | 실행 대상 | 확인할 결과 |
| --- | --- | --- |
| Build | Runner가 연결한 Docker Engine | 이미지 생성 |
| Push | Docker Hub | 이미지 태그 등록 |
| Deploy | Swarm manager | 서비스 정의 및 Task 배치 |
| 접속 확인 | 공개 포트와 웹 애플리케이션 | 의도한 페이지 응답 |

CI의 이미지 생성 성공과 CD의 서비스 배포 성공을 구분해야 한다. Registry에 이미지가 있어도 서비스 정의가 잘못되었거나 노드가 이미지를 가져올 수 없다면 배포는 실패할 수 있다.

이날 학습 노트는 build/push에 이어 service create까지 연결한 구성을 기록한다. 전체 흐름을 자동으로 실행한다는 것과 모든 배포 조건이 검증되었다는 것은 별개다.

## 21. Swarm Service와 Task, Desired State

**Docker Swarm**은 여러 Docker Engine을 하나의 클러스터로 관리하는 기능이다.

- **Service(서비스)**: 어떤 이미지를 어떤 조건으로 실행할지 선언하는 단위다.
- **Task(태스크)**: 스케줄러가 노드에 할당하는 실행 단위다.

| 요소 | 역할 |
| --- | --- |
| Manager | 서비스 정의 관리 및 스케줄링 |
| Worker | 할당된 Task 실행 |
| Service | 이미지, 복제본 수, 배치 및 네트워크 조건 정의 |
| Task | 개별 컨테이너 실행을 위한 스케줄링 단위 |
| Desired State | 관리자가 요청한 목표 상태 |
| Current State | 실제 Task의 현재 상태 |

**목표 상태와 Task 조정**

복제본 세 개를 지정하면 Swarm은 조건을 만족하는 노드에서 세 Task가 실행되도록 조정한다. Task가 실패하면 정책과 가용 자원에 따라 대체 Task를 생성할 수 있다. 그러나 자원 부족, 이미지 오류, 노드 제약 등이 있으면 목표 상태에 도달하지 못할 수도 있다.

Manager 역시 일반적으로 workload를 실행할 수 있다. 이날은 worker 역할만 허용하는 배치 조건을 별도로 지정했다. 서비스의 상태 조정 기능이 있다는 사실과 실제 장애 복구를 시험했다는 사실은 구별한다.

공식 문서: [How services work](https://docs.docker.com/engine/swarm/how-swarm-mode-works/services/).

## 22. service create 옵션과 worker 배치 조건

당시 Swarm manager를 대상으로 실행한 배포 명령은 다음과 같다. 실제 이미지 이름은 앞 절과 동일한 설명용 값으로 치환했다.

```bash
docker service create --name hello --replicas 3 --constraint 'node.role == worker' -p 8001:80 --with-registry-auth exampleuser/example-app:1
```

| 옵션 | 의미 |
| --- | --- |
| --name hello | 서비스 이름 지정 |
| --replicas 3 | 복제 모드의 목표 Task 수 |
| --constraint | 배치 가능한 노드 제한 |
| node.role == worker | worker 역할만 허용 |
| -p 8001:80 | 공개 포트 8001을 대상 포트 80으로 연결 |
| --with-registry-auth | Registry 인증 정보 전달 |
| exampleuser/example-app:1 | 실행할 이미지 참조 |

Constraint(컨스트레인트, 제약 조건)는 스케줄러가 선택할 수 있는 노드를 제한한다. 이 설정은 worker에만 Task를 배치하도록 요구하지만, 각 worker에 반드시 하나씩 배치한다는 뜻은 아니다. 세 노드에 균등하게 배치되는지는 실제 스케줄링 결과를 확인해야 한다.

원본에 남은 CI YAML 구성은 다음과 같다. 해당 환경에서 Runner가 사용하는 Docker CLI의 연결 대상은 Swarm manager여야 한다.

```yaml
test1-job:
  only:
    - master
  tags:
    - build-server
  before_script:
    - cat /home/gitlab-runner/my_password.txt | docker login --username exampleuser --password-stdin
  script:
    - docker build -t exampleuser/example-app:1 .
    - docker push exampleuser/example-app:1
    - docker service create --name hello --replicas 3 --constraint 'node.role == worker' -p 8001:80 --with-registry-auth exampleuser/example-app:1
```

위 YAML은 당시 기록의 구조를 보존한 것이며 재사용 가능한 운영 배포 절차로 검증된 설정은 아니다. 앞 절에서 다룬 토큰 파일 및 Runner 권한 위험도 그대로 적용된다.

공식 문서: [docker service create](https://docs.docker.com/reference/cli/docker/service/create/).

## 23. Registry 인증 전달과 이미지 Pull

Swarm에 서비스를 생성하는 명령을 전달하면 manager가 배치할 노드를 결정한다. 각 Task의 실행에 필요한 이미지가 해당 노드에 없으면 노드는 Registry에서 이미지를 받아야 한다. Manager의 로컬 이미지가 worker에 자동 복사되는 구조는 아니다.

**Registry 인증 정보 전달**

`--with-registry-auth`는 Docker CLI의 Registry 로그인 정보를 Swarm에 전달해 배치 대상 노드가 인증이 필요한 이미지를 가져올 수 있도록 돕는다. 다만 인증 전달 자체가 이미지 다운로드 성공을 보장하지는 않는다.

| 확인 항목 | 실패 가능 원인 |
| --- | --- |
| 이미지 참조 | 저장소 또는 태그 오기입 |
| Registry 인증 | 만료된 토큰, 읽기 권한 부족 |
| 노드 연결 | DNS, 네트워크, TLS 오류 |
| 실행 환경 | 디스크 부족, 이미지와 노드 플랫폼 불일치 |

이날은 해당 옵션을 적용하여 서비스 배포를 수행한 것으로 기록되어 있다. 이미지 저장소의 공개 여부, 노드별 실제 Pull 로그와 인증 정보의 세부 상태는 확인되지 않았다. 이미 적절한 이미지가 노드에 캐시되어 있을 수도 있으므로 모든 worker가 그 순간 새로 다운로드했다고 단정하지 않는다.

## 24. Published Port와 Ingress Routing Mesh

`-p 8001:80`은 외부 접속에 사용하는 published port와 컨테이너가 사용하는 target port를 지정한다.

| 포트 | 역할 |
| --- | --- |
| 8001 | Swarm 서비스의 외부 접속 포트 |
| 80 | nginx 컨테이너의 HTTP 접속 포트 |

**Ingress Routing Mesh**

Routing Mesh(라우팅 메시)는 기본 ingress 방식으로 공개된 서비스에 대해 Swarm 노드의 공개 포트로 들어온 요청을 실행 중인 Task 쪽으로 전달하는 구조다. 해당 노드에 서비스 Task가 직접 실행 중이지 않아도 접속 경로가 제공될 수 있다. 실제 접속에는 노드의 IP 접근성, 방화벽 및 Swarm 네트워크 상태도 영향을 준다.

예를 들어 manager의 8001 포트로 요청을 보내도 worker에 배치된 nginx로 전달될 수 있다. 이는 manager에서 웹 컨테이너가 반드시 실행되어야 한다는 의미가 아니다.

**Ingress와 host 모드**

복습용으로 publish 설정을 풀어 쓰면 `--publish published=8001,target=80,mode=ingress`와 같다. 이에 비해 host 모드는 Task가 실행되는 노드의 포트를 직접 공개하며 ingress routing mesh를 우회한다. 당시 host 모드의 배포나 비교 시험을 수행한 기록은 없다.

공식 문서: [Use Swarm mode routing mesh](https://docs.docker.com/engine/swarm/ingress/).

## 25. 8001 포트 충돌과 기존 서비스 처리

**증상**

새 서비스 hello를 생성하는 과정에서 기존 web 서비스가 이미 8001 ingress 포트를 사용하고 있어 배포가 실패했다.

당시 오류 기록에서 내부 식별자를 제외한 핵심 메시지:

```text
port '8001' is already in use by service 'web'
```

| 확인 대상 | 기록 |
| --- | --- |
| 기존 서비스 | web |
| 신규 서비스 | hello |
| 충돌 포트 | 8001 |
| 원인 | 동일 ingress published port 사용 |

**원인**

서로 다른 서비스 이름을 지정해도 동일 프로토콜의 동일 ingress 포트를 두 서비스에 중복 할당할 수 없다. 이미지 빌드 오류나 Registry 인증 오류와는 다른 클러스터 리소스 충돌이다.

**당시 조치**

당시 조치는 manager에서 서비스 목록을 확인한 뒤 기존 실습용 web 서비스를 삭제하고 실패한 배포를 다시 실행하는 것이었다. 아래는 기록된 조치 순서다.

```bash
docker service ls
docker service rm web
docker service ls
```

> [!WARNING]
> service rm은 실제 서비스와 그 Task를 제거하는 변경 명령이다. 위 명령은 기존 web을 제거해도 되는 당시 실습 환경의 기록이다. 운영 서비스에는 영향 범위, 승인, 복구 방법과 트래픽 전환 방안을 확인하기 전 실행하지 않는다.

기존 서비스를 유지해야 한다면 사용 가능한 다른 published port를 선택하는 대안이 있다. 원본에는 8002 포트로 바꾸는 예시도 있지만 실제 적용한 결과는 확인되지 않았다.

**당시 결과**

당일 기록에서는 충돌 해결 이후 hello 서비스 배포와 웹 접속을 확인했다. 삭제 전후 전체 서비스 목록의 원시 출력이나 정확한 시각은 남아 있지 않다.

공식 문서: [docker service rm](https://docs.docker.com/reference/cli/docker/service/rm/).

![8001 ingress 포트 충돌과 실제 실습 조치 및 미실행 대안](../../images/kt-cloud-bootcamp-20260618/ingress-port-conflict.svg)

## 26. 서비스 상태와 TEST PAGE 접속 검증

배포 후에는 서비스 정의가 존재하는지뿐 아니라 목표 Task 수와 실제 배치, 사용자 관점의 응답을 확인했다.

당시 기록에 등장하는 manager의 확인 명령:

```bash
docker service ls
docker service ps hello
```

원본 메인 노트에서 성공 결과 예시로 제시한 서비스 상태를 간략히 정리하면 다음과 같다. 실제 원시 출력으로 해석해서는 안 된다.

| NAME | MODE | REPLICAS | PORTS |
| --- | --- | --- | --- |
| hello | replicated | 3/3 | 8001→80/tcp |

**REPLICAS**의 앞 숫자는 실제 Task 수, 뒤 숫자는 목표 Task 수를 나타낸다. 3/3은 해당 시점에 목표 수를 충족한다는 의미이지 모든 HTTP 요청이 정상이라는 보증은 아니다.

**`service ps`**는 개별 Task의 배치 노드, 목표 상태, 현재 상태 및 오류를 확인하는 명령이다. 과거 실패 Task도 표시될 수 있으므로 현재 실행 중인 Task와 구별해야 한다. 원본의 worker1·worker2·worker3 배치 표는 예시 출력으로 유지한다. Daily Review에는 세 worker에 복제본을 배치한 것으로 기록되어 있지만 정확한 Task ID와 개별 배치 시각은 미확인이다.

### 웹 접속 관찰

당시 curl과 브라우저로 TEST PAGE 응답을 확인했다는 기록이 있다. 아래 명령의 주소는 실제 실습 IP 대신 RFC 5737 문서용 대역으로 치환한 값이다. 그대로 실행해도 실제 실습 환경에 연결되지 않는다.

```bash
curl http://192.0.2.50:8001
```

학습 노트에 남은 응답 본문:

```html
<center><h1>TEST PAGE</h1></center>
```

브라우저에서도 TEST PAGE가 표시된 것으로 정리되어 있다. 이 기록은 작성한 테스트 페이지가 실습망에서 공개된 서비스 포트를 통해 반환되었다는 당시 관찰에 해당한다. 별도 원시 HTTP 헤더와 상태 코드, 브라우저 캡처, 다중 요청 분산 및 장애 전환 시험은 확인되지 않았다.

| 검증 범위 | 당시 근거 |
| --- | --- |
| 서비스 생성 | 메인 노트 및 Daily Review |
| worker 배치 | 학습 기록, 원시 Task 목록 미확인 |
| 복제본 수 | 원본의 3/3 성공 예시 |
| 웹 응답 | curl 및 브라우저의 TEST PAGE 기록 |
| 균등 분산·장애 전환 | 별도 시험 증거 없음 |

공식 문서: [docker service ls](https://docs.docker.com/reference/cli/docker/service/ls/), [docker service ps](https://docs.docker.com/reference/cli/docker/service/ps/).

![이미지 발행부터 Swarm 서비스 생성 및 실습망 웹 응답까지의 기록과 검증 한계](../../images/kt-cloud-bootcamp-20260618/ci-swarm-delivery-evidence.svg)

## 27. 반복 배포의 한계와 service update

현재 YAML은 매번 hello 서비스를 새로 생성한다. 따라서 첫 생성 후 동일 이름의 서비스가 이미 존재하면 다음 create는 실패할 수 있다. 원본 장애 대응 노트에는 이름 충돌이 예상 사례로 정리되어 있으며 이날 실제 발생한 오류로 확인된 것은 아니다.

| 방식 | 적합한 상황 | 주의점 |
| --- | --- | --- |
| service create | 서비스 최초 생성 | 이름 및 포트 충돌 |
| service rm 후 create | 제거가 허용되는 실습 환경 | 서비스 중단 및 설정 재구성 |
| service update | 기존 서비스의 설정·이미지 갱신 | 배포 상태·업데이트 정책·검증 필요 |

운영에서는 기존 서비스의 이미지 변경과 순차적 Task 교체를 고려한다. 다음은 개념 이해를 위한 복습용 명령이며 당시 실행 결과가 확인된 설정이 아니다. 예시 태그는 실제 배포 대상에 맞춰 변경해야 한다.

```bash
docker service update --image exampleuser/example-app:release-2 --with-registry-auth hello
```

**Rolling Update(롤링 업데이트)**는 서비스의 Task를 일정한 순서와 개수로 교체하는 방법이다. 무중단이 자동으로 보장되는 것은 아니며 가용 복제본, 헬스 체크, 갱신 순서 및 자원 여유에 따라 중단 가능성이 달라진다.

**Rollback(롤백)**은 이전 서비스 설정으로 되돌리는 조치다. Swarm은 이전 서비스 설정으로 돌아가는 기능과 업데이트 실패 시 자동 롤백 정책을 제공한다. 그러나 외부 데이터나 애플리케이션의 모든 변경까지 되돌린다는 뜻은 아니다. 이전 이미지의 가용성과 실제 복구 결과도 확인해야 한다.

**실습 범위와 남은 검증**

이날 확인한 범위는 기본 서비스 생성과 웹 응답이다. 동일 Pipeline의 반복 실행 안정성, 이미지 갱신과 롤백, 무중단 배포 및 장애 복구는 별도 검증 대상이다.

공식 문서: [docker service update](https://docs.docker.com/reference/cli/docker/service/update/).

## 28. 고정 이미지 태그를 반복 사용하는 방식의 한계

앞선 실습에서는 Docker Hub에 `:1`이라는 고정 태그를 사용해 이미지를 올렸다. 기본 빌드와 업로드 흐름을 확인하기에는 간단하지만, 여러 커밋에 대해 같은 태그를 재사용하면 코드 변경과 이미지의 대응 관계를 관리하기 어려워진다.

다음 표는 고정 태그의 문제를 설명하기 위한 가상 상황이다. 당시 실제로 세 차례 덮어쓴 기록은 아니다.

| 빌드 시점 | 소스 코드 | Registry에 Push하는 참조 |
| --- | --- | --- |
| 첫 번째 | 커밋 A | exampleuser/example-app:1 |
| 두 번째 | 커밋 B | exampleuser/example-app:1 |
| 세 번째 | 커밋 C | exampleuser/example-app:1 |

**태그와 버전 추적**

태그 변경이 허용되는 저장소에서는 동일한 이름에 다른 이미지가 연결될 수 있다. 태그 자체에 이전 빌드의 내용이나 커밋이 기록되는 것은 아니다. 기존 이미지의 digest와 배포 이력을 별도로 보존했다면 과거 버전을 추적할 수도 있지만, 태그 이름만으로는 그 내용을 확정할 수 없다.

**서비스 버전 갱신**

이미 실행 중인 컨테이너나 Swarm Task가 Registry의 태그 변경만으로 즉시 교체되는 것도 아니다. 따라서 이미지 발행 이력과 실제 서비스가 사용하는 버전을 별도로 관리해야 한다.

이날은 이러한 문제를 줄이기 위해 GitLab이 제공하는 커밋 식별자를 이미지 태그에 연결하는 방식으로 개선했다.

## 29. GitLab 내장 변수 CI_COMMIT_SHORT_SHA

**SHA(Secure Hash Algorithm, 에스에이치에이)**는 데이터를 일정한 길이의 해시 값으로 표현하는 알고리즘 계열이다. Git은 커밋을 포함한 객체를 해시 기반 식별자로 관리한다. GitLab CI/CD에서는 Pipeline의 대상 커밋을 나타내는 변수를 사용할 수 있다.

| 변수 | 의미 |
| --- | --- |
| CI_COMMIT_SHA | 프로젝트가 빌드되는 대상 커밋의 전체 식별자 |
| CI_COMMIT_SHORT_SHA | CI_COMMIT_SHA의 처음 8자리 |
| CI_COMMIT_TAG | Git 태그 Pipeline에 제공되는 Git 태그 이름 |

GitLab의 내장 변수(Predefined Variables)는 사용자가 별도 값을 만들어 넣지 않아도 Pipeline 환경에 제공된다. 이 실습에서는 짧은 커밋 식별자를 Docker 태그로 사용했다.

다음은 동작을 설명하기 위한 가상 커밋 식별자다.

```text
a1b2c3d4
exampleuser/example-app:a1b2c3d4
```

원본에 등장하는 짧은 SHA 역시 예시이며, 당시 Pipeline #8의 실제 커밋 값으로 확인된 것은 아니다.

**커밋 기반 태그의 장점과 한계**

커밋 기반 태그는 소스와 이미지의 대응 관계를 사람이 쉽게 확인할 수 있게 한다. 그러나 앞 8자리만 사용하면 충돌 가능성이 존재하며, 같은 커밋을 다시 빌드할 때 의존성이나 기반 이미지가 달라질 수도 있다. 전체 커밋 SHA를 태그로 사용하더라도 동일 태그의 덮어쓰기를 허용한다면 이미지 내용까지 고정되는 것은 아니다.

운영에서는 커밋 식별자뿐 아니라 빌드 기록과 실제 Registry digest도 연결하여 보존하는 편이 안전하다.

공식 문서: [Predefined CI/CD variables reference](https://docs.gitlab.com/ci/variables/predefined_variables/).

## 30. latest 태그와 이미지 digest의 차이

**`latest`**는 Docker에서 태그를 생략했을 때 사용되는 기본 태그다. 이름의 의미와 달리 Registry가 커밋 시각이나 이미지 빌드 시각을 비교하여 최신 버전으로 자동 갱신하는 기능은 아니다.

이번 실습에서는 먼저 커밋 기반 태그로 이미지를 빌드하고 동일한 로컬 이미지에 latest라는 이름을 추가했다.

```bash
docker tag "$IMAGE_NAME:$CI_COMMIT_SHORT_SHA" "$IMAGE_NAME:latest"
```

**태그 추가와 Push의 차이**

- 위 명령은 원본의 변수 사용 구조에 셸 인용을 추가한 설명용 예시다. 이미지를 새로 빌드하는 명령이 아니다.
- 실행 직후에는 두 로컬 태그가 같은 이미지를 가리키지만 Registry에 업로드하려면 각각 Push해야 한다.
- 두 Push가 서로 독립적이므로 한쪽만 성공하거나 다른 Pipeline이 태그를 갱신할 가능성도 있다.

**Digest(다이제스트)**는 이미지의 Registry manifest 또는 image index 등 콘텐츠에 대응하는 해시 식별자다. 콘텐츠를 기준으로 대상을 특정하므로 가변 태그와 달리 같은 digest가 다른 콘텐츠를 가리키는 방식으로 갱신되지 않는다.

| 참조 방식 | 예시 | 특성 |
| --- | --- | --- |
| 고정 이름 태그 | :1 | 재사용 시 참조 대상 변경 가능 |
| 커밋 기반 태그 | :a1b2c3d4 | 코드 이력과 연결하기 쉬움, 변경 가능 |
| latest | :latest | 편리한 기본 참조, 버전 보장 없음 |
| digest | @sha256:… | Registry 콘텐츠 식별, 특정 버전 고정 |

**식별값 구분**

로컬 Docker image ID와 Registry manifest digest는 반드시 같은 값은 아니다. 멀티플랫폼 이미지에서는 index digest와 개별 플랫폼 manifest digest도 구분해야 한다.

복습용으로 digest 고정 Pull의 형식을 나타내면 다음과 같다. DIGEST는 실제 Registry에서 확인한 값을 넣어야 하며, 이번 실습의 확인된 값이 없으므로 임의의 해시를 제시하지 않는다.

```text
docker pull exampleuser/example-app@sha256:<실제-digest>
```

Digest를 사용하더라도 Registry에 대상 콘텐츠가 남아 있어야 하며 적절한 인증과 네트워크 연결이 필요하다. 고정한 이미지의 보안 업데이트 역시 별도로 관리해야 한다.

공식 문서: [docker image tag](https://docs.docker.com/reference/cli/docker/image/tag/), [docker image pull](https://docs.docker.com/reference/cli/docker/image/pull/), [Image digests](https://docs.docker.com/dhi/explore/security-concepts/digests/).

![커밋 기반 태그와 latest의 가변성 및 Registry digest 추적의 개념](../../images/kt-cloud-bootcamp-20260618/image-tag-digest-trace.svg)

## 31. IMAGE_NAME 변수와 개선된 CI 설정

이미지 저장소 이름을 명령마다 직접 작성하면 저장소 변경 시 여러 줄을 수정해야 한다. 이날은 Job 내부의 variables에 IMAGE_NAME을 정의하고 script에서 재사용했다.

원본에 기록된 개선 YAML이다. 계정 및 저장소 이름만 설명용 값으로 치환했으며 명령 순서와 변수 표현은 보존했다.

```yaml
test1-job:
  variables:
    IMAGE_NAME: exampleuser/example-app

  only:
    - master

  tags:
    - build-server

  before_script:
    - cat /home/gitlab-runner/my_password.txt | docker login --username exampleuser --password-stdin

  script:
    - docker build -t $IMAGE_NAME:$CI_COMMIT_SHORT_SHA .
    - docker tag $IMAGE_NAME:$CI_COMMIT_SHORT_SHA $IMAGE_NAME:latest
    - docker push $IMAGE_NAME:$CI_COMMIT_SHORT_SHA
    - docker push $IMAGE_NAME:latest
```

| 실행 순서 | 목적 |
| --- | --- |
| 변수 정의 | 이미지 저장소 이름을 Job에 제공 |
| before_script | 기존 파일 기반 Registry 로그인 |
| docker build | 대상 커밋의 짧은 SHA를 태그로 이미지 빌드 |
| docker tag | 동일 로컬 이미지에 latest 추가 |
| 첫 번째 Push | 커밋 기반 태그 발행 |
| 두 번째 Push | latest 태그 발행 |

**변수 범위와 우선순위**

Job의 variables에 정의한 IMAGE_NAME은 해당 Job에서 사용하는 변수다. GitLab 전체 내장 변수인 CI_COMMIT_SHORT_SHA와 역할이 다르다. variables에 정의된 일반 설정값도 우선순위가 더 높은 변수 설정에 의해 재정의될 수 있으므로 실제 실행 환경의 값과 범위를 관리해야 한다.

기존 토큰 파일 인증과 Shell Runner 권한은 앞 절과 동일한 보안 제약을 가진다. 원본의 YAML을 학습 기록으로 보존했지만 운영 환경의 권장 설정이나 별도 CI Lint 검증을 받은 설정으로 제시하지 않는다.

**개선된 Pipeline의 범위**

특히 이 YAML에는 앞서 사용했던 docker service create 또는 service update 명령이 없다. 이미지 발행 방식만 개선한 단계라는 점이 중요하다.

공식 문서: [GitLab CI/CD YAML syntax reference](https://docs.gitlab.com/ci/yaml/), [docker image push](https://docs.docker.com/reference/cli/docker/image/push/).

## 32. Pipeline #8 결과와 이미지 버전 검증 범위

원본 메인 노트에는 CI 설정을 GitLab에 반영한 뒤 Pipeline #8이 Passed 상태였으며 Docker Hub에 커밋 기반 태그와 latest 태그를 Push했다는 기록이 있다. Daily Review도 커밋 SHA와 latest를 함께 사용하도록 이미지 태그 전략을 개선했다고 정리한다.

다만 두 자료가 모든 세부 결과를 증명하는 것은 아니다. 당시 Pipeline 화면이나 전체 Job 로그, Docker Hub의 두 태그에 대한 실제 digest를 이번에 별도로 확보하지 못했다.

| 검증 대상 | 확인 범위 |
| --- | --- |
| 개선된 YAML | 원본에 기록된 구조 확인 |
| Pipeline #8 | Passed였다는 당시 학습 기록 |
| 실제 대상 커밋 | 정확한 SHA 미확인 |
| 두 태그 발행 | 당시 메인 노트에 성공 기록, Registry 원시 화면·응답 미확인 |
| 두 태그의 동일 digest | 미검증 |
| Swarm 이미지 갱신 | 개선 YAML에 배포 명령 없음 |
| 이전 버전 롤백 | 실행 결과 없음 |

### 복습용 검증 절차

추후 같은 구성을 재현한다면 다음 순서로 확인한다.

1. Pipeline 대상 커밋과 Job의 두 Push 결과를 확인한다.
2. Registry의 태그별 manifest 또는 index digest를 대조한다.
3. 두 태그가 동일한 콘텐츠를 의도했는지와 실제로 같은 대상을 가리키는지를 구분한다.
4. 여러 Pipeline이 동시에 latest를 변경할 수 있으므로 비교 시점도 기록한다.

운영 배포에서는 검증된 이미지 digest와 배포 이력을 함께 기록하고, 서비스에 적용된 이미지 참조 및 응답을 별도로 확인하는 방식을 고려할 수 있다. 재배포와 롤백은 실제 배포 명령·상태·접속 결과까지 확인해야 성공으로 판정할 수 있다.

이날의 성과는 이미지 태그에 Git 커밋을 연결하고 latest를 병행하는 CI 구조를 학습한 것이다. 이후의 서비스 버전 갱신이나 복구까지 수행한 것으로 확대 해석하지 않는다.

## 33. Ansible을 통한 원격 배포 자동화 준비

앞선 실습에서는 GitLab Runner가 연결한 Docker Engine에서 이미지를 빌드하고 Swarm manager에 서비스 생성 명령을 전달했다. 이후에는 여러 노드의 설정과 명령 실행까지 자동화하기 위해 Ansible 연동을 준비했다.

**Ansible(앤서블)**은 대상 시스템의 설정, 소프트웨어 설치 및 작업 실행을 자동화하는 도구다. 일반적인 Linux 서버 관리에서는 SSH(Secure Shell, 보안 셸)를 통해 대상 노드에 연결한다.

| 구성 요소 | 이번 실습에서의 역할 |
| --- | --- |
| Control node(제어 노드) | Ansible을 설치하고 원격 작업을 시작하는 시스템 |
| Managed node(관리 대상 노드) | Ansible 작업을 실행할 대상 시스템 |
| Inventory(인벤토리) | 대상 호스트와 그룹을 정의하는 목록 |
| Module(모듈) | 접속 시험, 파일 관리, 명령 실행 등에 사용하는 작업 기능 |

당시에는 GitLab 및 Runner가 있는 manager를 제어 노드로 활용하고, manager 자신과 worker 세 대를 관리 대상으로 등록하는 구조를 준비했다. 하나의 시스템이 제어 노드와 관리 대상 노드의 역할을 함께 가질 수 있다.

궁극적으로는 GitLab Pipeline에서 Runner가 Ansible을 실행하고, Ansible이 각 노드에 SSH로 접속하여 필요한 작업을 수행하도록 구성하는 것이 목표였다. 그러나 이날은 설치와 설정 및 인증 준비 단계까지 진행했으며, Pipeline에서 실제로 Ansible을 실행한 결과는 확인되지 않았다.

공식 문서: [Ansible concepts](https://docs.ansible.com/ansible/latest/getting_started/basic_concepts.html).

## 34. Ansible 설치와 설정 파일 탐색

당시 Ubuntu 계열 실습 환경에서 사용한 설치 명령이 원본에 남아 있다.

```bash
sudo apt update && sudo apt install -y ansible
ansible --version
```

**설치와 버전 확인**

- 첫 명령: 패키지 목록을 갱신한 뒤 Ansible을 설치한다.
- 두 번째 명령: 설치된 Ansible의 버전과 실행 환경 정보를 확인하는 데 사용한다.

설치는 Daily Review의 완료 항목이지만, 메인 노트에 있는 core 2.16.3 및 ansible 9.2.0은 결과 예시다. 실제 설치 버전의 원시 출력으로 보지 않는다.

Ansible의 핵심 실행 기능을 제공하는 ansible-core와 여러 컬렉션을 함께 포함하는 ansible 패키지는 구분한다. 패키지 공급원 및 운영체제 버전에 따라 설치되는 버전은 달라질 수 있다. 현재 공식 Ubuntu 설치 문서에는 PPA를 통한 설치도 안내되어 있으나 당시 이를 추가한 기록은 확인되지 않는다.

### 당시 작성한 설정

설정 파일은 `/etc/ansible/ansible.cfg`에 작성했다. 다음은 원본에서 원격 사용자 이름만 치환한 내용이다.

```ini
[defaults]
inventory = /etc/ansible/hosts
remote_user = exampleuser
private_key_file = /home/gitlab-runner/.ssh/cicd.pem
host_key_checking = False
```

| 설정 | 역할 |
| --- | --- |
| inventory | 기본 관리 대상 목록 경로 |
| remote_user | 원격 서버에 로그인할 기본 계정 |
| private_key_file | SSH 인증에 사용할 개인키 경로 |
| host_key_checking | 접속 대상 서버의 호스트 키 검사 여부 |

마지막 설정은 당시 실습의 원형을 보존한 것이다. 서버의 신원을 검증하지 않는 구성은 운영 환경에서 안전하지 않으며, 이에 대한 개선 방안은 37절에서 다룬다.

**설정 파일 탐색 우선순위**

Ansible은 아래 순서에서 먼저 발견한 유효한 후보 파일을 사용한다.

1. `ANSIBLE_CONFIG` 환경 변수로 지정한 파일
2. 현재 디렉터리의 `ansible.cfg`
3. 사용자의 `~/.ansible.cfg`
4. `/etc/ansible/ansible.cfg`

현재 작업 디렉터리가 모든 사용자에게 쓰기 가능한 경우(world-writable), 보안상 그 디렉터리의 ansible.cfg를 자동으로 불러오지 않는다. 신뢰된 디렉터리와 설정 파일의 소유권·권한을 확인해야 한다.

파일이 존재한다는 사실만으로 해당 파일이 실제 적용된다고 판단할 수 없다. 환경 변수나 명령줄 옵션 등 다른 설정 출처의 영향도 고려해야 한다.

복습용 점검 명령은 다음과 같다. Runner 호스트에서 해당 계정과 실제 Job 작업 디렉터리의 조건을 재현하여 확인한다.

```bash
sudo -H -u gitlab-runner ansible --version
sudo -H -u gitlab-runner ansible-config dump --only-changed
```

첫 명령으로 실행 가능 여부와 사용 중인 설정 파일을 확인하고, 두 번째 명령으로 기본값에서 변경된 설정을 점검할 수 있다. 실행 환경에 따라 결과가 다를 수 있으며, 당시 이 점검을 별도로 실행한 증거는 없다. 출력에 민감한 설정값이 포함될 수 있으므로 공개 전 확인해야 한다.

공식 문서: [Installing Ansible on specific operating systems](https://docs.ansible.com/ansible/latest/installation_guide/installation_distros.html), [Ansible Configuration Settings](https://docs.ansible.com/ansible/latest/reference_appendices/config.html).

## 35. Inventory 그룹과 원격 접속 계정

Inventory는 Ansible이 어떤 시스템을 대상으로 작업할지 결정하는 데 사용하는 목록이다. 당시에는 `/etc/ansible/hosts` 파일에 manager와 worker를 그룹으로 구분했다.

다음은 당시 구성에서 내부 IP를 RFC 5737 문서용 주소로 치환한 것이다. 실제 실습 환경에 그대로 연결되는 주소가 아니다.

```ini
[master]
192.0.2.50

[worker]
192.0.2.51
192.0.2.52
192.0.2.53
```

| 그룹 | 대상 |
| --- | --- |
| master | Swarm manager 한 대 |
| worker | Swarm worker 세 대 |
| all | Inventory 전체 호스트 |

그룹 이름은 작업 대상을 지정하는 논리적인 분류다. 그룹에 master 또는 worker라고 이름을 붙이는 것만으로 Ansible이 각 시스템의 실제 Swarm 역할을 검증하거나 변경하지는 않는다.

예를 들어 ansible worker 명령은 worker 그룹에 속한 호스트를 선택한다. 접속 성공 여부는 별도로 확인해야 한다. 당시 원본에 있는 그룹 단위 이미지 Pull 및 서비스 목록 확인은 이후 실행할 명령 예시이며, 실제 Ansible 원격 실행 결과로 확인된 것은 아니다.

### 실행 사용자와 원격 사용자 구분

Runner 호스트에서 실행하는 로컬 계정은 gitlab-runner이고, 원격 노드에 로그인할 계정은 remote_user로 지정한 별도 계정이다. 원격 사용자 이름은 위 설정에서 exampleuser로 치환했다.

- **로컬 계정**: 개인키와 설정 파일을 읽을 수 있어야 한다.
- **원격 계정**: 대상 노드에 존재해야 하고, SSH 로그인 및 해당 작업을 수행할 권한이 필요하다.

SSH 로그인 성공이 Docker daemon 접근 권한까지 보장하지는 않는다.

복습용 Inventory 점검:

```bash
sudo -H -u gitlab-runner ansible-inventory -i /etc/ansible/hosts --graph
```

이 명령은 그룹과 호스트의 해석 결과를 확인하는 용도이며 SSH 연결을 시험하지 않는다. 당일 실제 실행 결과는 확인되지 않았다.

공식 문서: [How to build your inventory](https://docs.ansible.com/ansible/latest/inventory_guide/intro_inventory.html), [ansible-inventory](https://docs.ansible.com/ansible/latest/cli/ansible-inventory.html).

## 36. SSH Key Pair 생성과 소유권·파일 권한

SSH 공개키 인증에서는 접속하는 쪽이 개인키를 보유하고, 접속 대상 서버가 해당 계정에 허용된 공개키를 관리한다. 클라이언트가 개인키를 서버로 보내는 방식이 아니라 개인키를 보유하고 있음을 암호학적으로 증명하는 방식이다.

| 파일 | 역할 |
| --- | --- |
| cicd.pem | Runner가 사용할 개인키 |
| cicd.pem.pub | 대상 노드의 허용 키 목록에 등록할 공개키 |
| authorized_keys | 해당 서버 계정에서 허용할 클라이언트 공개키 목록 |
| known_hosts | 클라이언트가 신뢰하는 서버 호스트 키 목록 |

당시 프로젝트 디렉터리에서 다음 명령으로 키 쌍을 생성한 기록이 있다.

```bash
cd ~/test1
ssh-keygen -q -N "" -f cicd.pem
```

- `-q`: 출력 최소화
- `-N`: 새 passphrase 지정
- `-f`: 저장할 키 파일 이름 지정

당시에는 빈 문자열로 passphrase 없이 생성했다. 실제 알고리즘과 키 fingerprint는 확인되지 않았다. 파일 이름이 .pem으로 끝난다고 실제 PEM 인코딩을 사용한 것으로 단정할 수 없다.

> [!WARNING]
> 위 명령은 당시 실습 기록이다. passphrase 없는 개인키를 프로젝트 작업 디렉터리에 생성하는 방식은 키 유출 위험이 있다. 운영에서는 저장소 외부의 보호된 경로에서 전용 키를 관리하고, 기존 파일 덮어쓰기와 Git 추적 여부를 확인해야 한다. 자동화에 사용하는 키의 권한·사용 범위·수명·폐기 절차도 제한한다.

**당시 키 이동과 권한 설정**

원본에는 개인키를 Runner 전용 .ssh 디렉터리로 이동하고 소유권 및 권한을 설정한 과정이 남아 있다. 다음은 그때 기록한 명령이다. 새 환경에서 그대로 실행하거나 기존 키를 덮어쓰라는 의미는 아니다.

```bash
sudo mkdir -p /home/gitlab-runner/.ssh
sudo chown gitlab-runner:gitlab-runner /home/gitlab-runner/.ssh
sudo chmod 700 /home/gitlab-runner/.ssh
sudo mv cicd.pem /home/gitlab-runner/.ssh/
sudo chown gitlab-runner:gitlab-runner /home/gitlab-runner/.ssh/cicd.pem
sudo chmod 600 /home/gitlab-runner/.ssh/cicd.pem
```

| 대상 | 설정 목표 | 의미 |
| --- | --- | --- |
| Runner .ssh | gitlab-runner 소유, 700 | 소유자만 목록 확인·수정·탐색 |
| Runner 개인키 | gitlab-runner 소유, 600 | 소유자만 읽기·쓰기 |
| 대상 계정 authorized_keys | 대상 계정 관리, 600 권장 | 허용된 공개키 목록 보호 |

sudo로 디렉터리를 만들면 root 소유가 될 수 있고, 파일을 이동하는 것만으로 목적지 계정에 소유권이 자동 이전되는 것은 아니다. SSH는 다른 사용자가 접근 가능한 개인키를 사용하지 않을 수 있다. 서버 쪽에서도 계정 홈과 인증 파일의 안전한 권한이 중요하다.

**당시 확인 범위**

당일 자료에서는 개인키 이동과 소유권 설정을 기록했지만 최종 600 권한이 실제 적용되었는지 보여 주는 원시 출력은 없다. 장애 대응 노트의 root 소유 상태와 권한 거부 사례도 가능성 설명이며 실제 SSH 인증 실패 로그가 아니다.

복습용 점검 명령:

```bash
sudo stat -c '%U %G %a %n' /home/gitlab-runner/.ssh
sudo stat -c '%U %G %a %n' /home/gitlab-runner/.ssh/cicd.pem
sudo -H -u gitlab-runner test -r /home/gitlab-runner/.ssh/cicd.pem
```

파일의 내용이나 키 본문을 출력하지 않고 소유권과 접근 가능 여부를 확인한다. 위 명령의 실행 결과도 당시 증거로 확보한 것은 아니다.

공식 문서: [OpenSSH ssh-keygen(1)](https://man.openbsd.org/ssh-keygen), [ssh(1)](https://man.openbsd.org/ssh), [sshd(8)](https://man.openbsd.org/sshd).

![Ansible Inventory와 SSH 사용자 인증 및 서버 호스트 키 검증의 신뢰 경계](../../images/kt-cloud-bootcamp-20260618/ansible-inventory-ssh-trust.svg)

## 37. Host Key 검증과 남은 SSH·Ansible 접속 시험

SSH의 사용자 공개키 인증과 서버 호스트 키 확인은 목적이 다르다.

| 구분 | 확인 주체와 대상 |
| --- | --- |
| 사용자 공개키 인증 | 서버가 접속하는 사용자를 확인 |
| 호스트 키 확인 | 클라이언트가 접속 대상 서버의 신원을 확인 |

**당시 설정의 보안 한계**

당시 설정의 host_key_checking = False는 자동화 중 호스트 키 확인을 피하기 위한 설정이었지만, 잘못된 서버나 중간자 공격을 탐지하는 보호 기능을 약화시킨다. 단순히 최초 접속 질문을 없애는 편의 설정으로만 봐서는 안 된다.

운영 환경에서는 신뢰 가능한 관리자 경로로 서버 호스트 키 또는 fingerprint를 확인하고, Runner가 사용하는 known_hosts에 검증된 키를 등록한 뒤 호스트 키 검사를 유지하는 편이 안전하다. 네트워크에서 받은 키를 검증 없이 신뢰해서는 안 되며 키 변경이 발생했을 때에도 원인을 먼저 확인해야 한다.

### 다음 접속 검증 순서

당시 수업 종료 시점에는 공개키 등록과 SSH 접속이 아직 확인되지 않았다. 다음은 실제 환경과 권한을 확인한 후 수행할 복습용 검증 계획이다.

1. 대상 노드의 원격 계정과 SSH 서비스 상태를 확인한다.
2. 승인된 전용 공개키를 해당 계정의 authorized_keys에 등록하고 기존 키를 보존한다.
3. 서버 호스트 키를 검증하고 Runner 계정의 신뢰 목록을 준비한다.
4. Runner 계정에서 직접 SSH 원격 명령을 시험한다.
5. Inventory에 포함된 전체 노드의 Ansible 모듈 실행 가능 여부를 확인한다.

다음 명령은 위 전제 조건을 충족한 뒤 사용하는 검증 예시다. 두 명령 모두 당시 성공 결과는 확인되지 않았다.

**명령 실행 전 필수 확인**

- 기존 실습 설정의 host_key_checking = False를 그대로 사용하지 않는다. 신뢰할 수 있는 설정 파일의 [defaults]에서 host_key_checking = True로 설정한다.
- [ssh_connection] 및 Inventory의 ansible_host_key_checking·ansible_ssh_host_key_checking, SSH 옵션 등에 이를 무효화하는 값이 없는지 확인한다.
- 검증된 서버 키가 Runner의 known_hosts에 등록되어 있어야 한다.
- exampleuser 및 문서용 IP는 실제 승인된 접속 대상에 맞게 변경해야 한다.

```bash
sudo -H -u gitlab-runner ssh -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -i /home/gitlab-runner/.ssh/cicd.pem exampleuser@192.0.2.51 hostname

sudo -H -u gitlab-runner env ANSIBLE_CONFIG=/etc/ansible/ansible.cfg ANSIBLE_HOST_KEY_CHECKING=True ANSIBLE_SSH_HOST_KEY_CHECKING=True ansible all -i /etc/ansible/hosts -m ansible.builtin.ping
```

- 첫 명령: 지정된 개인키를 이용하여 대화형 입력 없이 SSH 접속 및 hostname 실행을 점검한다.
- 두 번째 명령: 신뢰된 설정 파일 경로와 호스트 키 검사 환경 변수를 명시한다.

다만 더 높은 우선순위의 Inventory 변수 등도 확인해야 하며, 접속 사용자 및 키가 정확하게 적용된다는 전제하에 실행한다.

**`ansible.builtin.ping`**은 ICMP(Internet Control Message Protocol, 인터넷 제어 메시지 프로토콜) Echo Request를 보내는 일반 ping과 다르다. 원격 호스트에 로그인하고 사용할 수 있는 Python 환경에서 모듈을 실행한 뒤 성공 시 pong을 반환한다. 따라서 네트워크 연결 여부뿐 아니라 원격 인증과 모듈 실행 가능 여부를 함께 점검하는 데 유용하다.

| 수업 종료 시점 | 검증 상태 |
| --- | --- |
| Ansible 설치·설정·Inventory 작성 | 당시 완료 기록 |
| SSH 키 쌍 생성·개인키 이동 | 당시 완료 기록 |
| 최종 개인키 권한·호스트 키 신뢰 상태 | 원시 확인 결과 없음 |
| 대상 노드 공개키 등록 | 미완료 |
| Runner 계정 직접 SSH 접속 | 미완료 |
| Ansible ping 및 원격 Docker Pull | 미완료 |
| CI 내 Ansible 실행·서비스 자동 배포 | 미완료 |

이날 진행한 작업은 원격 자동화를 위한 기반 준비다. Ansible 접속 및 배포 성공은 실제 다음 단계의 결과를 확인한 뒤 판단해야 한다.

공식 문서: [OpenSSH ssh_config(5)](https://man.openbsd.org/ssh_config), [ansible.builtin.ping](https://docs.ansible.com/ansible/latest/collections/ansible/builtin/ping_module.html), [ansible.builtin.ssh](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/ssh_connection.html).

![Ansible 접속 준비 완료 기록과 이후 미완료 검증 단계](../../images/kt-cloud-bootcamp-20260618/ansible-connection-verification.svg)

## 38. CI/CD 장애를 실행 단계와 권한 경계로 구분하기

이날 발생한 오류는 모두 같은 유형의 장애가 아니었다. Dockerfile 작성 오류, Runner 선택 조건, 인증 파일 경로, 명령어 오입력, Docker daemon 접근 권한, Swarm 포트 충돌은 각각 다른 단계에서 발생했다.

당시 장애 대응 메모와 일일 학습기록을 바탕으로 원인과 조치를 구분하면 다음과 같다.

| 실제 기록된 오류 | 원인 | 당시 대응 |
| --- | --- | --- |
| FROM·ADD command not found | Dockerfile 지시어를 셸 명령으로 입력 | Dockerfile에 내용 작성 |
| Pipeline stuck | Runner 태그 철자 불일치 | bulid-server 오타 수정 |
| Token file not found | Runner 기준 파일 경로에 토큰 없음 | Runner 홈에 파일 배치 및 권한 설정 |
| ]cat 명령 오류 | 명령 앞에 불필요한 문자 입력 | 올바른 cat 명령 사용 |
| docker.sock permission denied | Runner의 Docker daemon 접근 권한 부족 | docker 그룹 추가 및 Runner 재시작 |
| port 8001 already in use | 기존 web 서비스의 ingress 포트 점유 | 기존 실습 서비스 제거 후 재배포 |

원본의 SSH 디렉터리 소유권 및 개인키 권한 관련 설명은 사전 점검과 예상 가능한 오류에 해당한다. 이날 실제 SSH 접속 실패 로그가 확인된 것은 아니므로 위의 여섯 가지 실제 오류와 구분한다.

### 장애 위치를 좁히는 순서

1. GitLab이 Job을 생성했는지와 Runner에 할당했는지 확인한다. Job이 실행되지 않았다면 Docker 명령을 수정하기 전에 Runner의 상태, 태그 및 실행 조건부터 확인하는 편이 효율적이다.

2. Job 실행이 시작되었다면 실패한 명령과 실행 사용자, 작업 디렉터리를 확인한다. 같은 명령을 사람이 직접 실행할 때 성공하더라도 Runner 계정에는 동일한 파일 경로와 권한이 보장되지 않는다.

| 검증 단계 | 우선 확인 대상 |
| --- | --- |
| Job 대기 | Runner 연결, 태그, Job 실행 조건 |
| 인증 파일 읽기 | 실제 경로, 소유권, 읽기 권한 |
| Registry 로그인 | 토큰 전달, 인증 주체 및 권한 |
| Docker 실행 | Docker context, daemon 및 소켓 접근 |
| 이미지 발행 | 저장소 이름, 태그, Push 결과 |
| 서비스 생성 | manager 연결, 기존 서비스·포트 점유 |
| Task 실행 | 이미지 Pull, 노드 제약, Task 오류 |
| 웹 접속 | Published Port, Routing Mesh, 애플리케이션 응답 |
| 원격 자동화 | SSH 서버 신원, 공개키 등록, 원격 계정 및 Python |

**검증 지점의 구분**

Docker Hub 로그인 성공과 Docker daemon 접근 성공은 별개의 조건이다. 이미지 Push 성공도 Swarm 배포 성공이나 사용자 요청에 대한 정상 응답을 보장하지 않는다.

**변경 조치의 주의사항**

장애 대응 과정에서는 성공한 단계까지의 근거를 보존하고 다음 실패 지점만 좁힌다. 권한 오류를 해결하기 위해 소켓 권한을 무조건 완화하거나 인증 검증을 끄는 방식은 피한다. 서비스 삭제 역시 실제 서비스 영향과 복구 가능성을 확인한 경우에만 수행한다.

재현 시험에서는 각 단계의 실제 출력과 확인 시점을 기록할 수 있다. 다만 토큰·개인키 내용과 전체 인증 설정을 로그에 출력하지 않고, 경로와 소유권 또는 접근 가능 여부 등 필요한 정보만 확인한다.

## 39. 6월 18일 학습 결과와 미완료 범위

이날의 핵심 성과는 전날 준비한 GitLab Runner를 이용하여 코드 변경에서 Docker 이미지 빌드·발행, Swarm 서비스 생성 및 접속 확인까지 이어지는 흐름을 경험한 것이다. 이후 커밋 기반 이미지 태그를 도입하고 Ansible 원격 자동화를 위한 기반을 준비했다.

### 당시 기록에 남은 수행 결과

| 학습 영역 | 당시 기록 |
| --- | --- |
| GitLab CI | 기본 Pipeline, 태그 수정, 수동 Job 실행 확인 |
| Registry 인증 | 토큰 기반 비대화형 로그인 구성 |
| 이미지 빌드·발행 | Docker Build 및 Push, tag 1 표시 확인 |
| Docker 권한 | Runner의 Docker 그룹 추가 및 재시작 후 문제 해결 |
| Swarm 배포 | hello 서비스 생성, worker 세 대에 복제본 배치 기록 |
| 웹 접속 | curl 및 브라우저로 TEST PAGE 응답 확인 |
| 버전 관리 | 커밋 기반 태그 및 latest Push 성공, Pipeline #8 Passed 기록 |
| Ansible | 설치, 설정 파일 및 Inventory 작성 |
| SSH 준비 | 키 쌍 생성, Runner용 개인키 이동 |

위 내용은 6월 18일의 메인 노트와 Daily Review, Weekly Review에 남은 학습 기록을 정리한 것이다. 현재 실습 환경을 다시 실행하여 확인한 결과는 아니다.

### 당시 확인되지 않은 사항

| 구분 | 미확인 또는 미완료 항목 |
| --- | --- |
| CI 실행 증거 | 전체 Job 로그, 실제 커밋 SHA 및 Runner 작업 경로의 원시 출력 |
| 이미지 버전 | Pipeline #8의 개별 Registry 태그 원시 화면·응답 및 동일 digest |
| Swarm 상태 | 실제 Task ID·원시 목록, 분산 균등성, 장애 전환 |
| 반복 배포 | 개선 YAML을 이용한 서비스 이미지 갱신과 롤백 |
| SSH 설정 | 개인키 최종 권한의 원시 확인, 서버 호스트 키 신뢰 상태 |
| 원격 인증 | 대상 노드 공개키 등록, Runner 계정의 실제 SSH 접속 |
| Ansible 실행 | ping, 원격 Docker Pull, CI 내 Ansible 실행 및 서비스 자동 배포 |

원본에는 정상 권한과 서비스 복제본 출력의 예시도 함께 작성되어 있다. 이러한 예시는 확인 기준을 이해하는 데 사용하되 원시 실행 결과로 대체하지 않는다.

### 다음 학습일과의 구분

6월 19일 주간 학습기록에는 기존 service create 방식 검토, 8888 포트 충돌, Stack 배포 전환, 배포 YAML 및 envsubst, 재배포 확인, Portainer와 Private Registry 구성, registry-web, insecure-registries 설정 및 Harbor 개념 학습이 이어진다.

이날 확인한 8001 포트 충돌은 다음 날의 8888 포트 충돌과 별개의 사건이다. 18일의 Ansible 준비 기록만으로는 19일의 공개키 등록이나 접속 완료 여부를 확인할 수 없다. 이후 실습은 [6월 19일 학습기록](../kt-cloud-bootcamp-20260619/)에서 다룬다.

## 40. 운영 환경에서 보완할 사항

이날 실습은 자동화 파이프라인의 연결 구조를 이해하기 위한 것이다. 실제 운영 환경에 적용하려면 자동 실행 여부뿐 아니라 실행 권한, 버전 추적, 반복 배포, 검증 및 장애 복구 조건까지 고려해야 한다.

| 개선 영역 | 검토할 방향 |
| --- | --- |
| Job 조건 | 기존 only 설정 대신 명확한 rules 및 승인 조건 검토 |
| Runner | 신뢰된 프로젝트 범위와 격리된 전용 실행 환경 |
| Registry 인증 | 최소 권한 토큰, 보호된 변수 또는 별도 비밀 관리 |
| 빌드 | 기반 이미지 버전 관리, 빌드 컨텍스트의 비밀 파일 제외 |
| 버전 추적 | 커밋 SHA·빌드 이력·Registry digest의 대응 관계 보존 |
| 서비스 배포 | 기존 서비스 상태를 고려한 갱신 및 반복 실행 설계 |
| 운영 검증 | Task 상태, HTTP 응답, 배포 실패 및 복구 시험 |
| SSH | 전용 키 보호, 검증된 known_hosts, 최소 권한 원격 계정 |
| Ansible | 유효 설정과 Inventory 확인, SSH 및 모듈 실행 검증 |

이 개선안은 당시 완료한 실습을 바탕으로 정리한 복습 및 운영 설계 방향이며 적용·시험을 완료한 결과는 아니다.

**반복 배포와 복구**

- 서비스가 이미 존재하는지 확인하고 생성과 갱신을 구분하는 절차가 필요하다.
- 이미 검증한 이미지를 배포할 때에는 가변 태그만 의존하지 않고 실제 digest를 기록하는 방법을 고려한다.
- 이전 설정과 이미지가 남아 있다는 사실만으로 롤백이 성공한다고 가정하지 않으며 데이터와 서비스 응답까지 확인하는 복구 시험이 필요하다.

**실행 환경과 권한 분리**

또한 Runner가 사용할 수 있는 Docker 권한과 SSH 키가 커질수록 Pipeline 수정 권한을 가진 사용자의 영향 범위도 커진다. 빌드와 배포의 실행 환경 및 인증 권한을 분리하고, 신뢰되지 않은 코드가 운영 비밀이나 호스트 권한에 접근하지 않도록 설계한다.

이날 학습의 의미는 명령어를 자동으로 실행하는 방법 자체보다 각 실행 단계의 주체와 결과를 구분하는 데 있다. Job 성공, 이미지 발행, 서비스 상태, 실제 사용자 응답, 원격 관리 가능 여부는 각각 별도의 확인 근거를 요구한다.

## 참고 자료

아래 공식 문서는 2026년 12월 6일에 조회했다. 실습 당시 설치된 제품 버전의 정확한 문서와 동일하다는 의미는 아니며, 당시 기록과 현재 공식 문서의 동작 설명 및 권장 설정을 구분하여 참고했다.

- [GitLab CI/CD pipelines](https://docs.gitlab.com/ci/pipelines/)
- [GitLab CI/CD YAML syntax reference](https://docs.gitlab.com/ci/yaml/)
- [GitLab Deprecated keywords](https://docs.gitlab.com/ci/yaml/deprecated_keywords/)
- [GitLab Shell executor](https://docs.gitlab.com/runner/executors/shell/)
- [GitLab Configuring runners](https://docs.gitlab.com/ci/runners/configure_runners/)
- [GitLab Control how jobs run](https://docs.gitlab.com/ci/jobs/job_control/)
- [GitLab CI/CD variables](https://docs.gitlab.com/ci/variables/)
- [GitLab Predefined CI/CD variables reference](https://docs.gitlab.com/ci/variables/predefined_variables/)
- [Dockerfile reference](https://docs.docker.com/reference/dockerfile/)
- [Docker image tag](https://docs.docker.com/reference/cli/docker/image/tag/)
- [Docker login](https://docs.docker.com/reference/cli/docker/login/)
- [Docker Engine Linux post-installation steps](https://docs.docker.com/engine/install/linux-postinstall/)
- [Docker buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/)
- [Docker image push](https://docs.docker.com/reference/cli/docker/image/push/)
- [Docker image pull](https://docs.docker.com/reference/cli/docker/image/pull/)
- [Docker Image digests](https://docs.docker.com/dhi/explore/security-concepts/digests/)
- [Docker Swarm How services work](https://docs.docker.com/engine/swarm/how-swarm-mode-works/services/)
- [Docker service create](https://docs.docker.com/reference/cli/docker/service/create/)
- [Docker Swarm routing mesh](https://docs.docker.com/engine/swarm/ingress/)
- [Docker service rm](https://docs.docker.com/reference/cli/docker/service/rm/)
- [Docker service ls](https://docs.docker.com/reference/cli/docker/service/ls/)
- [Docker service ps](https://docs.docker.com/reference/cli/docker/service/ps/)
- [Docker service update](https://docs.docker.com/reference/cli/docker/service/update/)
- [Ansible concepts](https://docs.ansible.com/projects/ansible/latest/getting_started/basic_concepts.html)
- [Installing Ansible on specific operating systems](https://docs.ansible.com/projects/ansible/latest/installation_guide/installation_distros.html)
- [Ansible Configuration Settings](https://docs.ansible.com/projects/ansible/latest/reference_appendices/config.html)
- [How to build your inventory](https://docs.ansible.com/projects/ansible/latest/inventory_guide/intro_inventory.html)
- [ansible-inventory](https://docs.ansible.com/projects/ansible/latest/cli/ansible-inventory.html)
- [ansible.builtin.ping](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/ping_module.html)
- [ansible.builtin.ssh](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/ssh_connection.html)
- [OpenSSH ssh-keygen(1)](https://man.openbsd.org/ssh-keygen)
- [OpenSSH ssh(1)](https://man.openbsd.org/ssh)
- [OpenSSH sshd(8)](https://man.openbsd.org/sshd)
- [OpenSSH ssh_config(5)](https://man.openbsd.org/ssh_config)
