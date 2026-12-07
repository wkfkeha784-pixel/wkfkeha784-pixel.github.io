---
title: "06.23 - Git 로컬·원격 저장소, 브랜치 병합과 태그"
date: 2026-12-07
draft: false
record_period: "학습일 2026.06.23"
description: "Git Bash와 SourceTree로 로컬 커밋, GitHub 협업, 기능 브랜치 병합 및 버전 태그를 실습한 기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 7주차"]
record_type: "daily"
study_date: "2026-06-23"
slug: "kt-cloud-bootcamp-20260623"
tags: ["KT Cloud Bootcamp", "Git", "GitHub", "SourceTree", "Version Control", "Branch", "Merge", "Tag"]
---

6월 22일은 휴강이었다. 화요일인 23일에는 지난주 GitLab CI/CD에서 사용했던 Git을 로컬 저장소의 내부 구조부터 다시 살펴봤다. Git Bash로 커밋과 원격 동기화를 실습하고, SourceTree로 두 기능 브랜치를 병합한 뒤 태그를 원격 저장소에 올렸다.

[7주차 학습기록](../kt-cloud-bootcamp-week-07/) · [전체 학습기록](../kt-cloud-bootcamp/)

당시 메인 노트 네 개와 일일 복습을 바탕으로 정리했다. 실습 결과는 당시 학습 기록에 남은 관찰을 기준으로 하며, 출력 예시는 원시 터미널 로그와 구분한다. 계정·이메일·저장소 주소와 커밋 식별자는 예시로 치환하거나 생략했다. 용어의 한글 발음은 근사 표기다.

## 1. 클라우드 네이티브 도구의 역할

수업 초반에는 코드 관리에서 배포, 운영, 인프라 자동화로 이어지는 도구들의 역할을 살펴봤다. 이번 날짜에는 Git 실습이 중심이었고 다른 도구는 개요와 복습에 해당한다.

| 역할 | 도구 | 관리 대상 |
| --- | --- | --- |
| 버전 관리 | Git(깃) | 코드·설정의 변경 이력 |
| 원격 협업 | GitHub(깃허브) | 저장소, 리뷰, 작업 공유 |
| CI/CD | GitLab CI 등 | 빌드·검사·전달 또는 배포 자동화 |
| 컨테이너 실행·운영 | Docker, Kubernetes | 이미지, 컨테이너, 워크로드 |
| 로그 분석 | ELK, OpenSearch | 사건 기록의 수집·검색·시각화 |
| 메트릭 관측 | Prometheus, Grafana | 수치형 시계열 데이터 |
| IaC | Terraform, Ansible | 인프라 구성 및 서버 설정 자동화 |

CI/CD는 Continuous Integration과 Continuous Delivery 또는 Deployment(지속적 통합과 전달 또는 배포), IaC는 Infrastructure as Code(코드형 인프라)다. Git에 커밋했다고 자동으로 배포되는 것은 아니다. 저장소 변경을 감지하는 파이프라인과 배포 환경이 따로 구성되어 있어야 한다.

### 로그와 메트릭

ELK(이엘케이)는 Elasticsearch·Logstash·Kibana의 조합이다.

- **Elasticsearch(엘라스틱서치):** 문서 기반 데이터를 색인하고 검색·분석한다.
- **Logstash(로그스태시):** Input → Filter → Output 단계에서 이벤트를 수집·가공·전송한다. 예를 들어 서버별 날짜 문자열을 공통 형식으로 바꿀 수 있다.
- **Kibana(키바나):** 검색 결과를 탐색하고 대시보드 등으로 표현한다.

| 구분 | 로그 | 메트릭 |
| --- | --- | --- |
| 의미 | 발생한 사건의 기록 | 시간에 따른 수치 측정값 |
| 예 | HTTP 500, 로그인 실패 | CPU 사용률, 요청 수, 응답 시간 |
| 질문 | 어떤 일이 일어났나? | 상태가 얼마나 변했나? |
| 대표 도구 | ELK, OpenSearch | Prometheus, Grafana |

로그와 메트릭은 상호 보완적이다. 응답 시간 증가를 메트릭으로 발견하고, 해당 시간의 오류 로그로 원인을 좁힐 수 있다. Elasticsearch 7.10 계열 이후의 라이선스 변화와 OpenSearch의 파생 배경도 강의에서 언급되었다. 현재 Elastic은 소스 코드에 복수 라이선스 선택지를 제공하는 부분과 배포판 조건을 구분하므로, 과거 설명을 모든 버전·기능에 일반화하지 않는다.

### 컨테이너 운영과 인프라 구성

Kubernetes(쿠버네티스)는 컨테이너화된 워크로드의 배치·상태 유지·서비스 연결 등을 관리한다. Docker Swarm은 Docker Engine의 클러스터 관리 기능이며, Kubernetes의 Pod(파드)는 하나 이상의 컨테이너를 함께 실행할 수 있는 기본 워크로드 단위다. 규모만으로 둘의 선택을 결정하기보다는 운영 복잡도와 요구 기능을 고려한다.

| 주변 도구 | 역할 |
| --- | --- |
| MetalLB | 지원되는 베어메탈 환경에서 LoadBalancer 서비스의 주소 제공 |
| AWS ELB | 적절한 클라우드 통합을 통한 외부 트래픽 처리 |
| Prometheus / Grafana | 메트릭 수집·조회 / 시각화 |
| Kubecost / OpenCost | Kubernetes 비용 분석 |
| Argo CD | Git의 원하는 상태에 맞춰 배포 상태를 관리하는 GitOps 도구 |

Terraform(테라폼)은 인프라 리소스를 선언하고 상태를 관리하는 IaC 도구다. Ansible(앤서블)은 Playbook의 작업 순서에 따라 패키지 설치와 파일 배치 같은 구성 관리를 수행하는 데 자주 사용된다. Ansible의 여러 모듈도 원하는 상태를 선언할 수 있으며, 두 도구의 용도는 겹칠 수 있다.

| 비교 | Terraform | Ansible |
| --- | --- | --- |
| 대표 용도 | VPC, VM 등 리소스 프로비저닝 | 서버 내부 구성과 작업 자동화 |
| 실행 모델 | 원하는 구성과 실제 리소스의 차이 계획 | Playbook 작업 실행 |
| 상태 | State를 이용해 리소스와 구성 연결 | Terraform식 State 파일이 필수는 아님 |

이날 Kubernetes나 Terraform을 실제 구축했다는 기록은 없다. 후속 학습을 위한 도구의 역할 지도다.

## 2. Git과 GitHub의 차이

Git은 분산 버전 관리 시스템이다. 파일의 상태와 그 상태로 이어진 이력을 저장하여 변경 내용을 비교하고 여러 작업 흐름을 관리한다. GitHub는 Git 저장소를 호스팅하고 협업 기능을 제공하는 서비스다. 네트워크 없이도 로컬 커밋을 만들 수 있다는 점이 둘의 차이를 잘 보여준다.

| 용어 | 의미 |
| --- | --- |
| Repository(리포지토리) | 파일 상태와 버전 이력을 관리하는 저장소 |
| Commit(커밋) | 파일 트리의 스냅샷과 부모·작성자·메시지 등을 연결한 이력 단위 |
| Branch(브랜치) | 일반적으로 최신 커밋을 가리키며 작업과 함께 이동하는 참조 |
| Merge(머지) | 다른 이력을 현재 브랜치에 통합 |
| Remote(리모트) | 다른 저장소에 접근하기 위한 이름과 설정 |

SourceTree(소스트리)는 Git을 그래픽 사용자 인터페이스(GUI, Graphical User Interface)로 조작하고 이력 그래프를 확인하는 도구다. GitHub와는 역할이 다르다.

## 3. Windows에서 로컬 저장소 초기화

### 실습: test1

Windows의 Git Bash(깃 배시)를 이용했다. 바탕화면에 `test1` 폴더를 만들고 `README.txt`를 준비한 뒤 해당 폴더에서 Git Bash를 열었다.

```bash
git init
ls -a
ls .git
```

- `git init`은 기존 디렉터리에 Git 저장소를 초기화한다.
- `ls -a`는 숨김 파일까지 표시한다.
- `ls .git`으로 일반 실습 저장소의 내부 구조를 확인했다.

당시 기록에서는 `.git/`과 `README.txt`가 보였으며 기본 브랜치는 `master`였다. 초기 브랜치 이름은 Git 버전·설정과 `git init -b` 옵션에 따라 다를 수 있다. 초기화만으로 GitHub에 파일이 전송되지는 않는다.

## 4. .git 내부 구조

`.git`은 일반적인 로컬 저장소의 메타데이터 디렉터리다. 연결된 worktree 등에서는 실제 위치가 다를 수 있다.

| 항목 | 역할 |
| --- | --- |
| `HEAD` | 현재 브랜치 또는 직접 선택한 커밋 |
| `config` | 저장소별 설정, 원격 및 추적 관계 |
| `objects/` | blob·tree·commit 등 Git 객체 |
| `refs/` | 브랜치·태그 등의 참조(일부는 다른 저장 형식으로 관리) |
| `hooks/` | 특정 Git 작업 시 실행할 스크립트 |
| `logs/` | 설정에 따라 기록되는 참조 이동 이력 |
| `index` | 스테이징 영역의 정보를 저장하는 인덱스 |

### 객체와 참조

- **Blob(블롭):** 파일 내용.
- **Tree(트리):** 파일명·모드와 객체, 하위 트리를 연결한 디렉터리 스냅샷.
- **Commit:** 트리 객체와 부모 커밋, 작성 정보 등을 연결한다.
- **Tag object:** 주석 태그에서 대상과 태그 작성 정보를 보존한다.

Git은 내용 기반 식별자를 사용한다. 강의에서는 SHA-1(Secure Hash Algorithm 1)과 zlib 압축을 설명했다. Git은 SHA-256 저장소 형식도 지원하며, loose object와 packfile 등 저장 방식에 따라 실제 압축 형태가 다르다. 브랜치는 파일을 복제한 별도 폴더가 아니라 커밋을 가리키는 참조다.

`HEAD → refs/heads/master → commit` 관계에서 새 커밋을 만들면 현재 브랜치 참조가 이동한다. `origin/master`는 마지막 fetch나 관련 push 등을 통해 로컬에서 갱신된 원격 추적 참조이며 원격 서버의 실시간 포인터 자체는 아니다.

### Hook과 Reflog

당시 `ls .git/hooks/`에서 `.sample` 예시 파일을 살펴봤다. 예시 파일이 존재한다는 사실만으로 실제 Hook이 실행되는 것은 아니다.

| Hook(훅) | 시점·활용 |
| --- | --- |
| `pre-commit` | 커밋 전 검사 |
| `commit-msg` | 커밋 메시지 검사 |
| `pre-push` | 전송 전 검사 |
| `post-update` | 수신 측 참조 갱신 후 후속 작업 |

`git reflog`는 로컬 참조 이동 기록을 확인할 때 사용한다. 일반 로그와 달리 HEAD 이동이나 브랜치 변경을 추적할 수 있지만 설정·보존 기간에 영향을 받고 원격 백업을 대체하지 않는다. 이력 복구 작업은 새 브랜치로 대상을 보존하고 확인한 뒤 진행하는 것이 안전하다.

## 5. 작성자 정보와 설정 범위

실습에서는 사용자 이름과 이메일을 전역으로 설정하고 확인했다. 다음 값은 설명용이며 실제 계정 정보가 아니다.

```bash
git config --global user.name "Example User"
git config --global user.email "user@example.invalid"
git config --global user.name
git config --global user.email
```

| 설정 | 범위 |
| --- | --- |
| `--system` | 시스템 전체 |
| `--global` | 현재 사용자 |
| `--local` | 현재 저장소 |

`git config --global --list`로 전역 설정을 확인할 수 있으나 출력에는 개인 설정이나 민감한 주소가 포함될 수 있다. 공개 글에는 출력 전문을 옮기지 않는다.

커밋 작성자 정보는 GitHub 접속 인증과 별개다. 사용자 이름·이메일을 설정해도 원격 저장소에 쓰기 권한을 얻지 못한다. 개인과 업무용 작성자 설정을 분리할 때는 저장소별 설정과 공개 커밋의 이메일 노출 여부를 확인한다.

## 6. 작업 파일에서 커밋까지

### 실습: README 수정과 저장

`test1`의 `README.txt`를 `vi`로 수정하고 스테이징한 뒤 첫 커밋을 만들었다.

```bash
vi README.txt
git add README.txt
git commit -m "추가내용 업데이트"
git log
```

| 상태 | 의미 | 확인 방법(복습) |
| --- | --- | --- |
| Working Directory(워킹 디렉터리) | 현재 작업 파일 | `git diff` |
| Staging Area(스테이징 영역) | 다음 커밋에 포함할 상태 | `git diff --cached` |
| Repository | 생성된 커밋과 객체 이력 | `git log` |

`git add` 이후에 같은 파일을 다시 수정하면 추가 수정분은 다시 스테이징하기 전까지 다음 커밋에 포함되지 않는다. 실무에서는 `git status`와 두 종류의 diff를 확인해 의도한 변경만 넣는 것이 좋다.

당시 노트에는 `root-commit` 메시지가 첫 커밋의 예시로 기록되어 있다. 실제 커밋을 생성한 결과와 출력 예시의 구분을 유지하기 위해 개인 커밋 해시·작성자·시간은 옮기지 않았다.

![작업 파일에서 스테이징과 커밋으로 이어지는 상태 전환 및 재스테이징 조건](../../images/kt-cloud-bootcamp-20260623/git-working-index-commit.svg)

### LF/CRLF 경고

`git add README.txt` 중 Windows의 줄바꿈 변환 경고가 나타났다.

```text
LF will be replaced by CRLF the next time Git touches it
```

위는 원본에 기록된 경고 예시의 핵심 문구다.

| 형식 | 의미 | 대표 환경 |
| --- | --- | --- |
| LF | Line Feed | Linux, macOS |
| CRLF | Carriage Return + Line Feed | Windows |

경고는 곧바로 커밋 실패를 의미하지 않는다. 작업 사본의 줄바꿈과 저장소에 정규화되는 줄바꿈이 설정에 따라 다를 수 있다는 의미다. 실제 실습에서 팀의 줄바꿈 정책까지 변경한 근거는 없다.

복습 예시: Linux용 셸 스크립트의 줄바꿈을 명시하는 프로젝트 규칙이다. 기존 저장소에서 일괄 정규화하기 전에는 영향 범위를 검토해야 한다.

```gitattributes
*.sh text eol=lf
```

## 7. git log와 HEAD 이동

`git log`는 커밋 식별자, 부모 이력, 작성자와 메시지를 확인하는 기본 명령이다. 변경 파일과 내용까지 살펴볼 때는 `git log --stat`, `git show` 등을 추가로 사용할 수 있다.

일반 브랜치 상태와 Detached HEAD(디태치드 헤드, 분리된 HEAD)를 구분해야 한다.

| 상태 | HEAD가 가리키는 대상 | 새 커밋 |
| --- | --- | --- |
| 브랜치 체크아웃 | 브랜치 참조 | 현재 브랜치가 이동 |
| Detached HEAD | 특정 커밋 직접 | 기존 브랜치 참조는 이동하지 않음 |

![같은 커밋을 가리키는 일반 브랜치 체크아웃과 Detached HEAD의 참조 관계](../../images/kt-cloud-bootcamp-20260623/git-head-detached.svg)

### 실습: 명령 오류와 복귀

| 증상 | 원인 | 조치 |
| --- | --- | --- |
| `git switch` 단독 실행 오류 | 이동 대상 누락 | 브랜치 또는 적절한 옵션·대상 지정 |
| `glt checkout -` 오류 | 명령어 오타 | `git checkout -` |
| `git checkout-` 입력 | 명령과 인자 사이 공백 누락 | `git checkout -` |
| 초기 `git switch -` 실패 | 직전 이동 기록이 없어 복귀할 대상 없음 | 알려진 브랜치명 지정 |

당시 첫 커밋의 해시로 직접 체크아웃하자 detached HEAD 상태가 표시되었다. 이후 `git switch -`로 `master`에 복귀했다. 다음은 해시를 임의로 만들지 않고 같은 동작을 설명하는 복습 명령이다.

```bash
git switch --detach HEAD
git switch -
```

깨끗한 실습 작업 사본에서 실행한다. 이미 다른 위치에서 작업 중이라면 이동 전 변경사항을 점검해야 한다. Detached HEAD에서 새 커밋을 만들었다면 다른 브랜치로 이동하기 전에 `git switch -c rescue-work` 등으로 참조를 남기는 것이 안전하다. 이날은 detached 상태에서 새로운 커밋을 생성하거나 실제 복구 작업을 수행한 증거는 없다.

## 8. GitHub 원격 저장소 생성과 인증

### 실습 환경

`test1`과 별도로 GitHub에 공개 실습 저장소를 생성했다. GitHub에서 README 자동 생성 옵션을 켰기 때문에 원격에 초기 커밋이 생겼다. 실제 저장소 주소는 예제 주소로 치환한다.

HTTPS 연결을 사용할 때는 PAT(Personal Access Token, 개인 액세스 토큰) 또는 지원되는 인증 도구로 접근 권한을 확인한다. 당시 노트에서는 토큰의 이름, 만료일, 권한 범위를 확인했다.

| 항목 | 관리 목적 |
| --- | --- |
| Note | 용도 식별 |
| Expiration | 만료 시점 제한 |
| Scope 또는 세부 권한 | 허용되는 저장소·작업 제한 |

강의에서는 classic PAT의 `public_repo` 및 `repo` 권한을 설명했다. 현재 GitHub는 가능한 경우 fine-grained PAT로 대상 저장소와 필요한 권한을 제한하도록 권장한다. 다만 토큰 종류별 기능 제한과 조직의 승인 정책을 확인해야 한다.

### 당시 사용한 credential helper와 현재 권장 방식

당시 실습에서 실행한 명령은 `git config --global credential.helper store`였다. 이 방식은 인증정보를 디스크에 암호화하지 않은 형태로 보관할 수 있어 반복 입력에는 편하지만 안전한 운영 설정은 아니다.

> [!WARNING]
> 토큰을 비밀번호처럼 취급한다. 명령줄 인자·원격 URL·Markdown·스크린샷·커밋에 실제 토큰을 남기지 않는다. 노출된 토큰은 폐기하고 재발급하며, 저장소 이력과 로그 노출 범위를 별도로 확인한다.

현재 Windows HTTPS 환경에서는 Git Credential Manager(GCM, 깃 크리덴셜 매니저)나 GitHub CLI의 인증 방식을 검토할 수 있다. SSH 키 인증도 별도 선택지다. 기존 설정을 변경하기 전에는 `git config --show-origin --get-all credential.helper` 등으로 적용 범위를 확인한다. 이날 GCM 설정으로 전환하거나 기존 저장 파일을 제거한 결과는 확인되지 않는다.

## 9. 원격 연결과 첫 push

### 실습: test1에서 origin 등록

아래 URL은 가상의 주소이며 실제 원격으로 실행하려면 본인의 승인된 저장소로 바꿔야 한다.

```bash
git remote add origin https://github.com/example-user/example-repo.git
git remote -v
git push -u origin master
```

- `origin`은 일반적으로 사용하는 원격 이름이지 GitHub 자체나 고정 예약어는 아니다.
- `remote add`는 접근 주소를 등록하는 단계다.
- `push`는 필요한 객체를 전송하고 원격 참조 갱신을 요청한다.
- `-u`(`--set-upstream`)는 로컬 브랜치에 추적 관계를 설정한다.

당시 기록에서는 원격에 `master` 브랜치가 생성되고 `origin/master` 추적 관계가 설정되었다. 이후 인자 없는 `git pull`은 보통 설정된 upstream을 사용하고 `git push` 동작은 `push.default` 및 원격 설정의 영향을 받는다.

## 10. main과 master가 함께 생긴 이유

GitHub의 브랜치 목록에는 `main`과 `master`가 모두 나타났다. 실습에서 만들어진 최초 이력이 서로 달랐기 때문이다.

| 구분 | 시작점 | 파일 |
| --- | --- | --- |
| 원격 `main` | GitHub README 자동 생성 커밋 | `README.md` |
| 로컬에서 push한 `master` | Git Bash에서 만든 첫 커밋 | `README.txt` |

두 이름에 Git의 기능적 차이는 없다. 이 사례에서는 별도로 초기화된 두 이력이 한 원격 저장소에 공존했다. 단순히 브랜치 이름을 같게 바꾼다고 서로 다른 이력이 자동 통합되는 것은 아니다.

당시 강사의 실습 기준에 맞추어 `master`를 사용했다. `main`을 삭제하거나 두 이력을 병합했다는 기록은 없다. 새 프로젝트에서 이런 혼동을 피하려면 빈 원격에 기존 로컬 이력을 push하거나 이미 초기화된 원격을 먼저 clone하는 방식 중 하나를 일관되게 선택한다.

## 11. clone과 원격 추적 브랜치

### 실습: test2에서 clone

두 번째 개발자 역할을 흉내 내기 위해 빈 `test2` 폴더에서 원격 저장소를 clone했다.

```bash
git clone https://github.com/example-user/example-repo.git .
git log
ls -a
```

마지막 `.`은 저장소 이름의 하위 폴더를 새로 만드는 대신 현재 디렉터리를 대상으로 한다. 기존 디렉터리에 clone할 때는 비어 있어야 한다. 일반 clone은 원격 이력과 추적 설정을 가져오며 shallow clone이나 single-branch 옵션을 사용하면 가져오는 범위가 달라진다.

처음에는 원격 기본 브랜치인 `main`이 체크아웃되어 `README.md`가 보였다. 원격의 기본 브랜치를 나타내는 `origin/HEAD`와 현재 브랜치의 HEAD는 서로 다른 개념이다.

```bash
git switch master
ls -a
```

당시 `origin/master`를 기준으로 로컬 `master`가 만들어지고 추적 관계가 설정되었으며 `README.txt`가 보였다. 이는 두 브랜치가 가리키는 파일 상태가 다르다는 관찰 결과다. 브랜치 선택은 병합이 아니다.

## 12. clone·fetch·pull·push 비교

| 명령 | 주된 동작 | 작업 트리 변경 |
| --- | --- | --- |
| `git clone` | 새로운 로컬 저장소 생성 | 일반 clone은 체크아웃 수행 |
| `git fetch` | 원격 객체와 참조 정보 가져오기 | 일반 fetch는 현재 작업 파일을 바꾸지 않음 |
| `git pull` | fetch 후 현재 브랜치에 통합 | 통합 방식에 따라 변경 |
| `git push` | 원격 참조 갱신 요청 | 보통 로컬 작업 파일은 그대로 |
| `git merge` | 지정한 이력을 현재 브랜치에 통합 | 필요에 따라 변경 |

`pull = fetch + merge`는 당시 merge 기반 설명을 기억하기 위한 표현이다. 모든 pull이 merge인 것은 아니다.

| pull 옵션 | 통합 방식 |
| --- | --- |
| `--ff-only` | Fast-forward 가능한 경우에만 통합 |
| `--no-rebase` | merge 방식 선택 |
| `--rebase` | 가져온 이력 위에 로컬 커밋을 재적용 |

옵션을 생략하면 설치 버전과 설정, 브랜치 관계에 따라 동작 또는 오류가 달라질 수 있다. 공유된 커밋을 rebase하면 이력이 재작성될 수 있으므로 팀 정책을 우선한다.

복습 예시: 직접 병합 전에 차이를 확인하는 방법이다. 당시 이 명령 조합을 실제 실행했다는 의미는 아니다.

```bash
git status
git fetch origin
git log --oneline --graph --all
git log HEAD..origin/master
git diff HEAD origin/master
```

## 13. 두 로컬 저장소를 이용한 협업 실습

강사 자료는 개발자 1이 수정하고 개발자 2가 가져오는 순서였지만, 나는 반대로 `test2`에서 변경한 뒤 `test1`에서 받았다. 실습의 목적은 동일한 원격 브랜치를 기준으로 두 작업 사본이 변경을 공유하는지 확인하는 것이었다. 실제 두 사람이 작업한 것이 아니라 로컬 폴더 두 개로 협업 상황을 재현했다.

### test2: 수정 후 push

`test2`의 `master`에서 기존 `README.txt`에 한 줄을 추가했다.

```bash
cat README.txt
echo "add test test test~~ hello world" >> README.txt
git add README.txt
git commit -m "추가내용 업데이트트"
git push origin master
```

`>>`는 파일 끝에 내용을 추가하는 셸 리다이렉션이다. 노트에는 원격 master의 커밋이 이전 상태에서 새 커밋으로 이동했다고 기록되어 있다.

### test1: pull 및 확인

```bash
git pull
git log
```

복습 시 `cat README.txt`로 로컬 파일 내용을 확인할 수 있다. 당시 test1에서 이 명령을 추가 실행했다는 기록은 없다.

당시 노트에 남은 pull 출력 예시의 핵심은 다음과 같다. 개인 커밋 해시와 원격 주소는 제외했다.

```text
Fast-forward
README.txt | 1 +
1 file changed, 1 insertion(+)
```

기록상 로컬 `master`와 `origin/master`가 같은 최신 커밋을 가리켰으며, GitHub의 master에서도 다음 내용이 보였다.

```text
hello
WORLD
add test test test~~ hello world
```

이 사례의 Fast-forward(패스트 포워드)는 로컬 브랜치가 원격 변경보다 뒤처져 있었고 로컬에 별도 분기 커밋이 없었기 때문에 가능했다. 브랜치 참조가 새 커밋으로 이동했으며 별도의 병합 커밋은 필요하지 않았다.

![test2의 push 이후 test1의 fetch와 Fast-forward로 원격 변경을 받는 실습 흐름](../../images/kt-cloud-bootcamp-20260623/git-two-clones-sync.svg)

## 14. SourceTree에서 브랜치 그래프 확인

Git Bash에서 실행한 작업을 SourceTree GUI에서 살펴봤다. 처음 실행했을 때 강사 화면과 달리 원격 저장소 목록이 표시되었다. 문제는 Git 저장소의 이상이 아니라 원격 목록과 로컬 저장소 History 화면의 차이였다.

실제 진행은 SourceTree의 추가 기능에서 `test1`과 `test2`의 로컬 저장소 경로를 선택한 뒤 History를 여는 방식이었다.

| SourceTree 기능 | 대응하는 Git 작업 |
| --- | --- |
| 커밋 | `git commit` |
| Pull / Push | `git pull` / `git push` |
| 브랜치 생성·체크아웃 | `git branch` / `git switch` |
| 병합 | `git merge` |
| History | `git log`와 그래프 확인 |
| 태그 | `git tag` |

GUI에서 원격 브랜치를 선택해 그 파일을 보는 것과 로컬에서 체크아웃하거나 병합하는 것은 서로 다르다. 그래프의 브랜치 라벨과 현재 체크아웃 상태를 함께 확인해야 한다.

## 15. 기능별 브랜치 만들기

실습에서는 티셔츠 목록 파일이 포함된 `master`를 기준으로 두 기능을 독립적으로 개발한다고 가정했다. 목록 파일의 최초 생성 명령은 남은 기록으로 확정하지 않고, 기능 브랜치 시작 상태와 최종 파일 상태를 중심으로 정리한다.

### feature/detail-page

SourceTree에서 `master`의 현재 커밋을 기준으로 `feature/detail-page`를 만들고 새 브랜치 체크아웃 옵션을 선택했다. `detail-page.txt`를 만든 뒤 커밋 메시지 '디테일 페이지 추가'로 저장했다. 이 기능 브랜치도 원격에 같은 이름으로 push하고 추적 관계를 설정했다.

### feature/cart

다시 `master`를 기준으로 `feature/cart`를 만들고 체크아웃했다. `cart.txt`를 만들고 '장바구니 기능 추가' 커밋을 생성한 뒤 원격에 push했다.

| 브랜치 | 공통 파일 | 기능별 파일 |
| --- | --- | --- |
| `master` (병합 전) | `README.txt`, `tshirt-list.txt` | 없음 |
| `feature/detail-page` | 공통 파일 | `detail-page.txt` |
| `feature/cart` | 공통 파일 | `cart.txt` |

`feature/` 접두사는 협업에서 기능 작업을 구분하는 이름 규칙이다. 폴더처럼 보이지만 실제로는 브랜치 이름이다.

CLI로 표현하면 `git switch -c feature/detail-page`, `git push -u origin feature/detail-page`와 같은 흐름이다. 당일의 브랜치 생성·병합은 SourceTree에서 수행했으므로 이 CLI 대응 명령을 별도로 실행했다고 표현하지 않는다.

## 16. 병합 방향과 병합 방식

병합에서 가장 중요한 것은 변경을 받는 브랜치다. `master`에 기능을 합치려면 먼저 `master`를 선택하고 기능 브랜치를 병합한다.

| 상황 | 결과 |
| --- | --- |
| 현재 커밋이 상대 이력의 조상 | Fast-forward 가능 |
| 양쪽에 독립 변경이 있고 정상 병합 | 두 부모를 갖는 merge commit 생성 가능 |
| `--no-ff`를 지정하고 병합할 변경이 있음 | Fast-forward 가능해도 merge commit 생성 |
| 자동 통합 불가능 | Conflict 해결 필요 |

Conflict(컨플릭트, 충돌)는 자동으로 통합할 수 없는 변경의 상태다. 동일한 줄 수정뿐 아니라 삭제와 수정, 파일명 변경 등에서도 발생할 수 있다. 충돌 자체는 Fast-forward나 merge commit처럼 완결된 병합 결과가 아니다.

![Fast-forward와 no-ff 병합 커밋의 개념 그래프 및 실제 실습 결과 구분](../../images/kt-cloud-bootcamp-20260623/git-merge-graphs.svg)

### 실습: SourceTree에서 병합 커밋 생성

당시 SourceTree에서 'fast-forward가 가능해도 새 커밋으로 생성' 옵션이 체크되어 있었다. 그래서 앞서 pull에서 관찰한 Fast-forward와 달리 기능 브랜치 병합은 병합 커밋을 남겼다.

1. `master`를 선택하고 `feature/detail-page`를 병합했다.
2. `Merge branch 'feature/detail-page'` 커밋을 확인하고 `master`를 push했다.
3. `feature/cart`를 `master`에 병합했다.
4. `Merge branch 'feature/cart'` 커밋을 확인하고 `master`를 다시 push했다.

CLI 대응 예시(동일한 실습용 브랜치가 로컬에 있고 작업 사본이 깨끗하다는 전제):

```bash
git switch master
git merge --no-ff feature/detail-page
git push origin master
git merge --no-ff feature/cart
git push origin master
```

공유 저장소에서는 직접 push가 금지될 수 있으므로 위 명령은 당시 개인 실습과 같은 권한을 가진 테스트 저장소에서만 적용한다.

## 17. 충돌 대응과 협업 안전장치

이날 충돌을 실제 해결했다는 기록은 없다. 다음은 수업 설명과 공식 문서를 바탕으로 정리한 일반적인 대응 절차다.

| 순서 | 확인·조치 |
| --- | --- |
| 1 | `git status`로 진행 중인 merge와 충돌 파일 확인 |
| 2 | 파일에서 충돌 부분 확인, 필요한 변경을 검토하여 통합 |
| 3 | 수정 파일에 `git add` 적용 |
| 4 | `git merge --continue` 또는 `git commit`으로 병합 마무리 |
| 5 | 결과 diff와 테스트를 확인한 후 팀 정책에 따라 공유 |

병합을 중단할 필요가 있다면 `git merge --abort`를 검토한다. 병합 전부터 커밋하지 않은 변경이 있으면 원래 상태 복구가 어려울 수 있으므로 시작 전에 상태를 확인한다. 강제 push로 다른 사람의 이력을 덮어쓰는 것은 충돌 해결 방법이 아니다.

원격이 내가 가진 이력보다 앞서 있고 내 push가 non-fast-forward로 거부되는 경우에는 먼저 fetch하고 양쪽 이력을 비교한다. 충돌은 반드시 발생하는 것이 아니며, 정상적으로 합쳐질 수도 있다.

## 18. 병합 후 원격 결과 확인

최종 GitHub `master`에는 다음 네 파일이 확인되었다고 기록되어 있다.

| 파일 | 실습에서의 의미 |
| --- | --- |
| `README.txt` | 기본 설명 |
| `tshirt-list.txt` | 티셔츠 목록 |
| `detail-page.txt` | 상세 소개 |
| `cart.txt` | 장바구니 |

이는 텍스트 파일을 이용한 버전 관리 실습의 결과다. 실제 쇼핑몰 애플리케이션 구현이나 배포 검증은 아니다.

GitHub 화면에서 `Compare & pull request` 안내가 표시되었지만 SourceTree에서 직접 병합 후 push하는 실습이었기 때문에 PR을 만들지 않았다. 병합이 끝나도 기능 브랜치가 자동으로 사라지지는 않았다. 삭제는 다른 사람의 사용 여부와 대상 브랜치에 변경이 반영되었는지 확인한 뒤 결정한다.

## 19. 태그와 Release

Tag(태그)는 특정 Git 객체를 식별하는 참조로, 보통 배포 기준 커밋을 표시한다. 브랜치처럼 새 커밋을 만들 때 자동으로 이동하지 않는다.

### 실습: v1.0.0 태그

SourceTree에서 기능이 모두 병합된 `master` 최신 커밋을 기준으로 `v1.0.0` 태그를 생성하고 `origin`에 push했다. GitHub Tags 화면에서 해당 태그를 확인했다. 태그 기준 소스의 zip·tar.gz 다운로드 기능도 살펴봤다.

| 개념 | 역할 |
| --- | --- |
| Branch | 진행되는 작업의 참조 |
| Lightweight tag | 대상을 직접 가리키는 태그 참조 |
| Annotated tag | 작성자·날짜·메시지 등을 담는 태그 객체 |
| GitHub Release(릴리스) | 태그를 바탕으로 변경 설명·다운로드 자산 등을 제공하는 플랫폼 기능 |

당시 태그의 lightweight/annotated 유형은 원본으로 확정할 수 없다. 다음 명령은 일반적인 annotated tag 생성과 전송 예시이며, 실제 태그 유형을 재현한 명령이 아니다.

```bash
git tag -a v1.0.0 -m "First release"
git push origin v1.0.0
```

태그를 이미 생성한 저장소에서는 중복 생성하지 않는다. 특정 태그만 올리는 방식과 `--tags`로 모든 태그를 올리는 방식도 구분해야 한다. 태그는 관리자가 삭제·변경할 수도 있으므로 운영 릴리스 태그에는 보호 정책을 적용하고 배포된 이미지의 digest나 아티팩트와 연결해 추적성을 확보한다.

`v1.0.0`은 실습에서 개발 완료를 가정한 버전 이름이다. 실제 GitHub Release 게시, 빌드 아티팩트 생성, 안정성 시험, 서비스 배포까지 완료한 것은 확인되지 않는다.

![태그로 표시한 커밋과 이후 브랜치 이동 예시 및 별도 Release 게시 단계](../../images/kt-cloud-bootcamp-20260623/git-branch-tag-release.svg)

## 20. Fork와 Pull Request 협업 모델

수업 마무리에서는 원본 저장소 보호와 리뷰를 위한 협업 방법을 설명했다.

- **Fork(포크):** 원본 저장소와 연결된 별도 원격 저장소를 플랫폼에서 생성한다.
- **Clone(클론):** 원격 저장소의 로컬 작업 사본을 생성한다.
- **Pull Request(PR, 풀 리퀘스트):** 변경을 대상 브랜치에 반영할 것을 제안하고 검토하는 GitHub 협업 기능이다.

| 협업 방식 | 적합한 상황 | 주의점 |
| --- | --- | --- |
| 직접 push | 개인 실습, 제한된 작업 | 공유 기준 브랜치 보호 필요 |
| 같은 저장소의 기능 브랜치와 PR | 팀 내부 협업 | 쓰기 권한 및 리뷰 정책 |
| Fork와 PR | 외부 기여 등 원본 쓰기 권한 분리 | 원본과 fork의 동기화·접근 정책 |

Fork 협업에서는 fork를 clone하고 기능 브랜치에서 작업한 뒤 자신의 원격에 push한다. 이후 원본 저장소의 적절한 base 브랜치를 대상으로 PR을 제안한다. 승인·검사·병합 정책은 저장소의 설정에 따른다. 브랜치 보호는 리뷰 승인과 상태 검사 등 필요한 조건을 강제할 수 있다.

이날은 개념을 배웠으며 실제 Fork·PR 리뷰와 병합 실습은 다음 수업의 범위다.

## 21. 학습 결과와 운영 관점

| 구분 | 이날 기록 |
| --- | --- |
| 로컬 Git | 저장소 초기화, README 커밋, HEAD 이동·복귀 |
| 원격 협업 | 원격 연결, push, test2 clone, test1 pull |
| GUI 실습 | 두 기능 브랜치 생성·push·master 병합 |
| 태그 | `v1.0.0` 생성·push 및 Tags 화면 확인 |
| 강의·개념 | 클라우드 네이티브 도구, 충돌 해결, Fork·PR, Release |

같은 저장소를 두 작업 사본에서 조작해보니 파일을 복사하는 것과 Git의 참조를 갱신하는 것이 다르다는 점을 확인할 수 있었다. 특히 `main`과 `master`가 동시에 나타난 사례, pull에서는 Fast-forward가 발생하고 SourceTree 병합에서는 새 커밋이 만들어진 사례가 그 차이를 이해하는 데 도움이 되었다.

인프라 설정과 배포 코드도 변경 이력, 검토 과정, 버전 식별자가 중요하다. Git의 이력은 변경 원인을 좁히는 근거가 되지만 실제 배포 상태는 CI 실행 결과, 배포 대상의 버전, 서비스 상태와 함께 검증해야 한다. 다음 수업에서는 Fork·PR 협업을 직접 실습하고 Elastic Stack 학습으로 넘어간다.

## 참고자료

당시 개인 학습기록과 일일·주간 복습을 기반으로 작성했으며, 기술적 조건과 현재 보안 권장사항은 아래 공식 문서로 보완했다.

- Git: [Repository layout](https://git-scm.com/docs/gitrepository-layout), [Git Objects](https://git-scm.com/book/en/v2/Git-Internals-Git-Objects), [gitattributes](https://git-scm.com/docs/gitattributes)
- Git: [switch](https://git-scm.com/docs/git-switch), [clone](https://git-scm.com/docs/git-clone), [push](https://git-scm.com/docs/git-push), [pull](https://git-scm.com/docs/git-pull), [merge](https://git-scm.com/docs/git-merge), [tag](https://git-scm.com/docs/git-tag)
- 인증: [git-credential-store](https://git-scm.com/docs/git-credential-store), [GitHub PAT 관리](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens), [GitHub 인증정보 관리](https://docs.github.com/en/get-started/git-basics/caching-your-github-credentials-in-git)
- GitHub: [Forks](https://docs.github.com/en/pull-requests/reference/forks), [Pull requests](https://docs.github.com/en/pull-requests/reference/pull-requests), [Protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), [Releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
- 도구 개요: [Logstash 처리 구조](https://www.elastic.co/docs/reference/logstash/how-logstash-works), [Elastic 라이선스 FAQ](https://www.elastic.co/pricing/faq/licensing), [OpenSearch FAQ](https://opensearch.org/faq/), [Prometheus Overview](https://prometheus.io/docs/introduction/overview/), [Kubernetes Overview](https://kubernetes.io/docs/concepts/overview/), [Terraform 소개](https://developer.hashicorp.com/terraform/intro)
