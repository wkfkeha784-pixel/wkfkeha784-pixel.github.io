---
title: "06.19 - Ansible·Docker Stack 재배포 및 Private Registry"
date: 2026-12-06
draft: false
record_period: "학습일 2026.06.19"
description: "GitLab CI와 Ansible을 이용한 Docker Stack 재배포, 사설 이미지 저장소 실습 및 Harbor 운영 개념을 정리한다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 6주차"]
record_type: "daily"
study_date: "2026-06-19"
slug: "kt-cloud-bootcamp-20260619"
tags: ["KT Cloud Bootcamp", "GitLab", "CI/CD", "Ansible", "Docker Swarm", "Private Registry", "Portainer", "Harbor"]
---

6월 18일에는 GitLab Runner를 통해 Docker 이미지를 빌드하고 Docker Hub에 발행한 뒤 Swarm 서비스를 생성했다. 19일에는 원격 명령 실행과 반복 배포 문제를 다루고, 내부 이미지 저장소로 학습 범위를 넓혔다.

당시 학습 노트와 장애 대응 기록, 일일·주간 복습에 근거한다. 개인 실습 결과, 강사 설명, 정상 출력 예시와 현재 권장 방식은 구분했다. 원시 로그가 없는 부분은 당시 기록에 근거하며 별도 재현 결과가 아니다. 계정과 이미지 이름은 설명용으로 치환했으며, 기술 용어의 한글 발음은 근사 표기다.

[부트캠프 6주차 학습기록](../kt-cloud-bootcamp-week-06/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 전날의 배포 실습과 오늘의 목표

전날에는 CI/CD(Continuous Integration / Continuous Delivery, 지속적 통합·전달) Pipeline(파이프라인)을 통해 이미지의 빌드, 저장소 발행, 서비스 생성을 연결했다. 이날은 새로 서비스를 만드는 것과 이미 운영 중인 서비스를 변경하는 것이 서로 다른 문제임을 확인했다.

| 구분 | 6월 18일 | 6월 19일 |
| --- | --- | --- |
| 배포 | 단일 Swarm 서비스 생성 | Stack 기반 반복 배포 |
| 이미지 | Docker Hub 및 커밋 기반 태그 | 기존 이미지 흐름 유지, 내부 Registry 학습으로 확장 |
| 원격 관리 | Ansible 설치·Inventory·SSH 키 준비 | 원격 명령 실행 및 재배포 기록 |
| 확인 기준 | TEST PAGE 응답 | 변경된 페이지 응답 및 배포 상태 |

Docker Stack(도커 스택)은 여러 서비스와 관련 네트워크 등의 배포 구성을 파일로 정의하여 Swarm에 적용하는 관리 단위다. 이번 실습에서는 동일한 배포 대상을 다시 갱신할 수 있는 구조를 익히는 것이 핵심이었다.

전날의 8001 포트 충돌과 이날의 8888 포트 충돌은 다른 날짜의 기록이다. 두 사건의 서비스 이름이나 조치 순서를 합쳐 하나의 사건으로 해석하지 않는다.

## 2. GitLab CI에서 Ansible과 Swarm으로 이어지는 실행 구조

Ansible(앤서블)은 관리 대상 서버에 원격 작업을 전달하는 자동화 도구다. Docker Swarm(도커 스웜)은 여러 Docker 노드의 서비스 상태를 관리하는 클러스터 기능이다.

이날 학습한 흐름은 다음과 같다.

| 단계 | 실행 주체 | 작업 |
| --- | --- | --- |
| 코드 반영 | 개발자 | GitLab 저장소에 push |
| 작업 실행 | Runner | Job의 빌드 및 이미지 발행 |
| 이미지 준비 | 원격 worker의 Docker Engine | 필요한 이미지 pull |
| 배포 명령 | 원격 manager의 Docker CLI | Stack 생성 또는 업데이트 요청 |
| 서비스 유지 | Swarm manager 및 worker | Task 배치 및 실행 |
| 결과 확인 | 실습 사용자 | 서비스 상태와 웹 응답 확인 |

Runner는 GitLab 서버의 웹 화면 자체가 아니라 Job을 실제 실행하는 구성 요소다. 당시 사용한 Shell executor(셸 실행기)는 Runner가 설치된 호스트에서 작업을 실행한다. Ansible을 호출하더라도 원격 Docker 명령은 접속 대상의 계정과 Docker 환경에서 실행된다.

위 표는 학습한 전체 구성 흐름이다. 주간 기록에는 master와 worker에 대한 Ansible 명령 실행 및 Stack 재배포 성공이 남아 있지만, 개별 worker의 모든 pull 결과나 최종 Pipeline 로그가 보존된 것은 아니다. 강사 구성 사례와 개인 실습의 상세 차이는 뒤에서 다룬다.

공식 문서: [GitLab Shell executor](https://docs.gitlab.com/runner/executors/shell/), [Ansible SSH connection](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/ssh_connection.html), [Deploy a stack to a swarm](https://docs.docker.com/engine/swarm/stack-deploy/).

## 3. GitLab·Runner·Registry·원격 계정의 구분

장애 대응 기록에는 여러 계정이 등장한다. 같은 사람의 작업이라도 인증 대상과 실행 주체가 달라지면 별개의 권한을 사용한다.

| 구분 | 설명용 계정 | 사용되는 위치 |
| --- | --- | --- |
| Linux 사용자 | exampleuser | 개인 터미널 및 원격 로그인 |
| GitLab 관리자 | root | 당시 GitLab 웹 관리 계정 |
| Git 인증 | GitLab 사용자와 Access Token | HTTPS 원격 저장소 |
| Runner 실행자 | gitlab-runner | CI Job 실행 환경 |
| Docker Hub 사용자 | exampleuser | 이미지 저장소 인증 |

표에서 같은 설명용 이름을 사용하더라도 서로 다른 서비스의 계정이며 비밀번호나 토큰을 공유한다는 의미는 아니다. GitLab의 root 계정도 Linux root 계정과 동일하다고 볼 수 없다.

Shell executor의 실제 실행 계정은 설치·서비스 실행 설정에 따라 확인해야 한다. 원격 작업에서 필요한 권한과 Runner 호스트에 있는 Docker 권한도 독립적이다. 원격 서버에 로그인할 수 있어도 그 계정이 Docker daemon(도커 데몬)에 접근할 권한까지 가진 것은 아니다.

운영에서는 관리자가 모든 일을 수행하기보다 저장소 쓰기, 이미지 발행, 원격 배포의 권한 범위를 나누고 필요한 작업에만 권한을 부여해야 한다. 신뢰하지 않는 Job이 같은 Shell executor의 파일이나 인증 정보에 접근하지 못하도록 실행 환경을 분리하는 것도 중요하다.

공식 문서: [GitLab Shell executor](https://docs.gitlab.com/runner/executors/shell/).

## 4. Git push 인증 실패와 Personal Access Token

**증상**

당시 일일 복습에는 Git push 과정에서 다음 인증 오류가 기록되어 있다.

```text
HTTP Basic: Access denied
```

**당시 해결 방법**

당시 해결 방법으로 GitLab의 Personal Access Token(PAT, 개인 접근 토큰)을 생성하고 Git 인증 시 비밀번호 대신 입력하는 방법을 정리했다. 웹 로그인과 Git의 HTTPS 인증에 동일한 비밀번호를 사용할 수 있다고 가정해서는 안 된다.

| 권한 범위 | 역할 |
| --- | --- |
| read_repository | Git 저장소 읽기 |
| write_repository | Git 저장소 읽기 및 쓰기 |
| api | 더 넓은 API 접근 권한 |

**권한과 인증 조건**

일반적인 Git push에 필요한 토큰 권한은 write_repository이며, 사용자의 저장소 권한과 브랜치 보호 정책도 충족해야 한다. 단순 Git push를 위해 넓은 api 권한을 추가할 필요는 없다. 당시 관리자 계정으로 접근하는 방법을 학습했지만, 관리자가 아니면 토큰 인증을 할 수 없다는 의미도 아니다.

동일한 오류는 잘못된 토큰, 만료 또는 권한 부족 등 여러 조건에서 발생할 수 있다. 실제 GitLab 인스턴스의 인증 정책과 발급한 토큰의 세부 설정은 원시 증거로 확인되지 않았다.

**복습용 확인**

복습용으로 원격 저장소 주소를 점검할 수 있다.

```bash
git remote -v
```

출력에 인증 정보를 포함한 URL이 저장되어 있다면 외부에 그대로 공유하지 않는다. 토큰은 URL이나 저장소 본문에 넣지 않고 적절한 자격증명 저장 방식을 사용한다.

공식 문서: [GitLab Personal access tokens](https://docs.gitlab.com/user/profile/personal_access_tokens/), [GitLab authentication troubleshooting](https://docs.gitlab.com/user/profile/account/two_factor_authentication_troubleshooting/).

## 5. Docker Hub 토큰 파일의 읽기 권한 오류

전날에는 토큰 파일이 있는 위치와 Runner가 사용하는 경로를 구분했다. 이날은 파일이 존재하더라도 실행 계정의 권한에 따라 읽기 단계에서 실패할 수 있다는 문제가 다시 등장했다.

**증상**

당시 장애 대응 노트와 일일 복습에 다음 오류가 기록되어 있다.

```text
cat: /home/gitlab-runner/my_password.txt: Permission denied
password is empty
```

**오류 해석**

첫 오류는 파일을 읽는 과정의 실패다. 두 번째 오류는 정상적인 인증 입력을 얻지 못했을 때 나타날 수 있는 후속 증상이다. 두 줄이 반드시 하나의 원시 로그에 연속하여 출력되었다는 뜻은 아니다.

| 점검 대상 | 확인 이유 |
| --- | --- |
| 파일 존재 및 경로 | 실제 Job이 올바른 파일을 선택하는지 |
| 소유자와 권한 | Runner 계정이 읽을 수 있는지 |
| 상위 디렉터리 | 파일에 도달할 수 있는 탐색 권한이 있는지 |
| Docker Hub 인증 주체 | 토큰이 올바른 사용자와 권한에 대응하는지 |

**당시 해결 방법**

원본에 남은 해결 명령은 다음과 같다. 기존 파일이 해당 Runner 전용이라는 전제에서의 실습 기록이며, 공유 파일이나 다른 사용자의 자격증명에 무조건 적용하는 명령이 아니다.

```bash
sudo chown gitlab-runner:gitlab-runner /home/gitlab-runner/my_password.txt
sudo chmod 600 /home/gitlab-runner/my_password.txt
```

600 권한은 소유자의 읽기·쓰기만 허용한다. 상위 경로와 계정의 실제 접근 가능성도 확인해야 한다. 당시 자료에 설정 명령은 있지만 최종 소유권과 권한을 증명하는 원시 출력은 없다.

**복습용 권한 확인**

복습용 점검 예시는 다음과 같다. 내용은 출력하지 않고 파일 메타데이터와 읽기 가능 여부만 확인한다.

```bash
sudo stat -c '%U %G %a %n' /home/gitlab-runner/my_password.txt
sudo -H -u gitlab-runner test -r /home/gitlab-runner/my_password.txt
sudo -H -u gitlab-runner test -s /home/gitlab-runner/my_password.txt
```

**복습용 인증 확인**

실제 인증 재시험은 승인된 토큰과 계정을 준비한 상태에서 진행한다. 다음 명령은 원본의 파이프 입력 방식을 파일 리다이렉션으로 바꾼 복습용 예시이며 당일 재실행 결과는 없다.

```bash
sudo -H -u gitlab-runner bash -c 'docker login --username exampleuser --password-stdin < /home/gitlab-runner/my_password.txt'
```

파일 입력 실패 시 셸은 해당 명령을 실행하지 않는다. `--password-stdin`은 비대화형 인증에 사용할 수 있지만 파일 자체의 보호나 Docker 자격증명 저장 방식까지 안전하게 만들어 주지는 않는다.

> [!WARNING]
> 토큰 파일을 터미널에 출력하거나 권한 문제를 해결하기 위해 모든 사용자의 읽기를 허용하지 않는다. Runner의 권한, 토큰 수명과 범위, 인증 정보 저장 위치를 함께 관리한다.

공식 문서: [Docker login](https://docs.docker.com/reference/cli/docker/login/).

## 6. Ansible을 통한 master·worker 원격 실행

전날에는 Inventory(인벤토리, 관리 대상 호스트 목록) 작성과 SSH(Secure Shell, 보안 셸) 키 준비를 기록했다. 이날 주간 복습에서는 Ansible로 master와 worker에 명령을 실행했다는 완료 항목이 확인된다. 또한 메인 노트에는 원격 manager에서 Stack을 배포하는 흐름이 기록되어 있다.

| 대상 그룹 | 학습한 역할 |
| --- | --- |
| master | Swarm 관리 명령 실행 |
| worker | 이미지 준비 등 노드별 작업 |
| all | 전체 관리 대상 선택 |

master는 당시 Inventory에 사용한 그룹명이다. Docker Swarm의 실제 관리 역할은 manager이며, 그룹명 자체가 서버의 역할을 보장하지 않는다.

Ansible의 SSH 연결 플러그인은 제어 노드에서 SSH 클라이언트를 사용해 원격 서버에 연결한다. Shell 모듈을 사용하면 대상 서버의 셸을 통해 명령을 실행할 수 있다. 같은 명령이 여러 서버에서 실행되더라도 호스트마다 실행 결과는 따로 판단해야 한다.

| 증거 범위 | 판단 |
| --- | --- |
| master·worker 명령 실행 | 주간 기록에서 완료 확인 |
| Stack 재배포 | 메인 노트 및 주간 기록에서 성공 확인 |
| 공개키 등록 과정 | 구체적인 당시 실행 로그 미확인 |
| 전체 Inventory ping 결과 | 호스트별 원시 출력 미확인 |
| 개별 worker 이미지 pull | 전체 성공 로그 미확인 |

6월 18일에 준비만 완료된 항목을 소급하여 완료 처리하지 않는다. 19일의 원격 명령 실행 기록은 이날의 성과로 다루되 인증 설정 전체의 안전성이나 모든 노드의 접속 시험 완료를 증명하는 자료로 사용하지 않는다.

공식 문서: [Ansible SSH connection](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/ssh_connection.html).

## 7. 원격 셸의 작업 경로와 실행 권한

Ansible의 shell 모듈은 원격 Linux에서 기본적으로 /bin/sh를 통해 명령을 실행한다. 명령 실행 위치가 Runner 호스트에서 대상 서버로 바뀌면 작업 디렉터리, 환경변수, 파일, 사용자 및 Docker context도 달라질 수 있다.

예를 들어 Runner가 내려받은 프로젝트 디렉터리에 배포 파일이 있다고 해도 원격 manager의 파일 시스템에 자동으로 존재하는 것은 아니다. 상대경로는 실제로 명령을 실행하는 위치를 기준으로 해석된다.

다음은 접속 조건이 준비된 관리 환경에서 실행할 수 있는 복습용 진단 예시다. 당일 출력이 보존된 명령으로 보지 않는다.

```bash
ansible master -m ansible.builtin.shell -a 'id -un; pwd'
ansible master -m ansible.builtin.shell -a 'docker context show && docker service ls'
```

**확인 명령의 역할**

- 첫 명령은 원격 계정과 작업 디렉터리를 확인한다.
- 두 번째 명령은 해당 계정의 Docker context와 Swarm 서비스 조회가 가능한지 확인한다.
- Docker context가 예상한 manager의 Engine을 가리키는지도 별도로 확인해야 한다.

| 확인할 조건 | 실패 시 검토 방향 |
| --- | --- |
| SSH 접속 | 계정, 키, 호스트 키, 네트워크 |
| 작업 경로 | 원격 파일 존재 및 절대경로 |
| 환경변수 | 로컬 셸과 원격 셸의 변수 전달 |
| Docker 명령 | 원격 계정의 Docker 접근 권한 |
| Swarm 관리 | manager 연결 및 클러스터 상태 |

**모듈 선택과 입력 안전성**

shell은 파이프, 변수 확장 등 셸 문법이 필요한 경우 유용하지만 신뢰되지 않은 값을 명령 문자열에 직접 넣으면 명령 삽입 위험이 있다. 단순 명령에는 shell보다 command 모듈 사용을 검토하며, 필요한 작업 경로와 인수는 명확하게 지정한다.

배포 파일을 생성하고 전달하는 방식 및 변수 확장 경계는 이후 절에서 구체적으로 다룬다.

공식 문서: [ansible.builtin.shell](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/shell_module.html).

## 8. service create 재실행과 8888 포트 충돌

당시 기존 배포에 사용한 명령 형태는 다음과 같다. 이미지 이름과 태그는 실행 환경에서 정의되어 있어야 한다.

```bash
docker service create --name hello --replicas 3 --constraint 'node.role == worker' -p 8888:80 --with-registry-auth "${IMAGE_NAME}:${IMAGE_TAG}"
```

원본의 옵션 구성을 유지하되 이미지 참조를 따옴표로 감쌌다.

| 옵션 | 역할 |
| --- | --- |
| `--replicas 3` | 복제본 3개 요청 |
| `--constraint 'node.role == worker'` | worker 역할 노드로 배치 제한 |
| `-p 8888:80` | 8888 공개 포트를 컨테이너의 80 포트에 연결 |
| `--with-registry-auth` | 서비스 배포에 필요한 레지스트리 인증 정보를 Swarm 에이전트에 전달 |

이 명령은 새로운 서비스를 생성한다. 복제본 수와 worker 수가 같아도 반드시 노드마다 하나씩 배치된다는 보장은 없다.

**증상**

실습 중에는 다음 포트 점유 오류가 발생했다고 기록되어 있다.

```text
port '8888' is already in use by service 'hello'
```

**원인**

기존 서비스가 이미 사용하는 ingress 공개 포트를 다른 서비스가 중복 요청한 것이 당시 기록상의 원인이다. 같은 이름의 서비스가 존재하는 경우 이름 중복 문제도 생길 수 있다.

**상태 확인**

실제 상태 확인을 위한 명령은 manager에서 실행한다.

```bash
docker service ls
docker service inspect hello
```

서비스 설정 출력에는 환경변수 등 내부 정보가 포함될 수 있으므로 외부 공유 전 확인한다.

> [!WARNING]
> 기존 서비스를 제거하면 연결된 Task가 종료될 수 있다. 원본에 서비스 삭제가 해결 방법으로 제시되지만, 이날 최초 Stack 전환에서 실제로 어떤 삭제 명령을 실행했는지와 정확한 조치 순서는 확인되지 않았다. 운영에서는 서비스 소유권, 영향 범위, 대체 경로와 복구 계획을 확인한 뒤 변경한다.

공식 문서: [Docker service create](https://docs.docker.com/reference/cli/docker/service/create/).

## 9. 최초 Stack 전환과 반복 배포의 차이

기존 서비스 생성 명령을 반복하는 대신 이날에는 YAML(YAML Ain't Markup Language, 야믈) 파일로 서비스 구성을 선언하고 Stack을 배포하는 방식을 학습했다.

```bash
docker stack deploy -c hello.yml hello
```

-c는 배포에 사용할 Compose 파일을 지정하고 마지막 hello는 Stack 이름이다. 이 명령은 Swarm manager에서 실행하며 해당 이름의 Stack을 생성하거나 업데이트할 수 있다.

| 구분 | service create | stack deploy |
| --- | --- | --- |
| 관리 대상 | 새 단일 서비스 | 이름을 가진 Stack |
| 입력 | CLI 옵션 | 지원되는 Compose 파일 구성 |
| 기존 서비스 변경 | service update 등 별도 명령 | 기존 Stack 서비스 갱신 |
| 네트워크 | 별도 정의 및 연결 | 파일에 함께 정의 가능 |

Stack의 서비스 이름은 일반적으로 Stack 이름과 파일의 서비스 키를 조합하여 만들어진다. 따라서 독립적으로 생성했던 hello 서비스와 Stack에 속하는 서비스는 서로 다른 대상일 수 있다.

**최초 전환과 반복 갱신**

최초 전환 시 기존 독립 서비스가 8888 포트를 계속 점유하고 있다면 Stack을 배포하더라도 충돌이 자동으로 해소되지 않는다. 별도의 전환 절차가 필요하다. 반면 이미 같은 Stack으로 관리되는 서비스에 새로운 구성을 적용하는 반복 배포는 기존 서비스를 업데이트할 수 있다.

**실제 결과와 검증 범위**

선언형 배포라는 말이 언제나 무중단이거나 변경 사항이 전혀 없는 것을 뜻하지 않는다. 이미지 변경, 업데이트 정책, Task 상태와 실제 서비스 응답을 확인해야 한다. 원본에는 Stack 재배포 성공이 기록되어 있지만 최초 전환의 정확한 명령 순서, 무중단 여부와 롤백 성공은 확인되지 않았다.

공식 문서: [Docker stack deploy](https://docs.docker.com/reference/cli/docker/stack/deploy/), [Deploy a stack to a swarm](https://docs.docker.com/engine/swarm/stack-deploy/).

![최초 Stack 전환과 기존 Stack 반복 갱신의 차이 및 확인 범위](../../images/kt-cloud-bootcamp-20260619/stack-transition-redeploy.svg)

## 10. Stack YAML의 구조와 배포 대상

강사 자료의 hello.yml은 서비스 정의와 네트워크 정의를 한 파일에 담는다. 다음은 원본의 서비스 구성에 설명용 이미지 참조를 유지하고, 레거시 Compose v3 호환성을 명시하기 위해 version을 추가한 복습용 예시다. 당일 최종 배포 파일을 그대로 복원한 것은 아니다.

```yaml
version: "3.8"
services:
  hello:
    image: "${IMAGE_NAME}:${IMAGE_TAG}"
    ports:
      - "8888:80"
    deploy:
      replicas: 3
      placement:
        constraints: [node.role == worker]
      restart_policy:
        condition: on-failure
        max_attempts: 2
    environment:
      SERVICE_PORTS: "80"
    networks:
      - web
networks:
  web:
    driver: overlay
    attachable: true
```

| 구성 | 역할 |
| --- | --- |
| services | 실행할 서비스 목록 |
| image | 이미 빌드하여 발행한 이미지 참조 |
| ports | 외부 요청을 받을 공개 포트와 대상 포트 |
| deploy | Swarm에서 적용할 배치 및 유지 정책 |
| environment | 컨테이너에 전달할 환경변수 |
| networks | 서비스 연결 및 네트워크 정의 |

Docker Stack은 최신 Compose Specification 전체를 지원하는 것이 아니라 기존 Compose v3 형식을 사용한다. 따라서 docker compose에서 유효한 모든 항목이 docker stack deploy에서도 지원된다고 가정하면 안 된다. 원본에는 version 선언이 없으며 당시 Docker CLI 버전과 정확한 최종 YAML은 확인되지 않았다. 위 3.8은 호환 가능한 예시를 구성하기 위한 선택이다.

공식 문서: [Deploy a stack to a swarm](https://docs.docker.com/engine/swarm/stack-deploy/), [Docker stack deploy](https://docs.docker.com/reference/cli/docker/stack/deploy/).

## 11. 서비스 복제본과 배치 및 재시작 정책

replicas는 유지하려는 Task 수이며 placement는 배치 가능한 노드의 조건을 정의한다. 두 설정을 함께 사용하면 worker에서 세 개의 복제본을 유지하도록 요청할 수 있다.

| 설정 | 의미 | 보장하지 않는 것 |
| --- | --- | --- |
| replicas: 3 | 목표 복제본 3개 | 즉시 3개 정상 실행 |
| node.role == worker | worker 역할 노드에 배치 | 노드당 정확히 하나 |
| condition: on-failure | 실패 시 재시작 | 애플리케이션 정상 응답 |
| max_attempts: 2 | 실패한 재시작 시도의 제한 | 서비스 전체의 영구적인 정상화 |
| SERVICE_PORTS: "80" | 컨테이너 환경변수 | 포트 공개 또는 웹서버 설정 자동 변경 |

재시작 시도 횟수는 restart window에서 성공 여부를 평가하는 방식과 관련된다. 단순히 컨테이너가 평생 두 번만 시작된다는 뜻은 아니다. 또한 환경변수 SERVICE_PORTS는 해당 이미지가 이 값을 읽도록 구현되어 있을 때만 애플리케이션 동작에 영향을 준다. 공개 포트 설정은 ports 항목이 담당한다.

Stack 이름과 서비스 키가 모두 hello라면 일반적인 서비스 이름은 hello_hello다. 원본의 다른 결과 예시에는 hello_web도 등장한다. 실제 최종 서비스 키와 정확한 이름을 확정할 수 없으므로 복습에서는 위 YAML의 이름을 사용하고 당시 출력으로 단정하지 않는다.

공식 문서: [Compose Deploy Specification](https://docs.docker.com/reference/compose-file/deploy/), [Docker stack deploy](https://docs.docker.com/reference/cli/docker/stack/deploy/).

## 12. 여러 노드의 컨테이너를 연결하는 overlay network

Overlay Network(오버레이 네트워크)는 서로 다른 Docker 호스트에서 실행되는 서비스와 컨테이너 사이에 가상 네트워크를 구성한다. 여러 worker에 Task가 분산되어도 같은 논리 네트워크를 통해 통신할 수 있다.

| 항목 | 의미 |
| --- | --- |
| web | YAML에서 참조하는 논리 네트워크 이름 |
| driver: overlay | 여러 Swarm 노드에 걸친 네트워크 |
| attachable: true | 독립 컨테이너의 연결도 허용 |
| hello_web | 위 Stack 이름과 네트워크 키를 결합한 예상 이름 |

여기서 hello_web은 네트워크 이름 예시다. 앞 절의 서비스 이름 불일치와 혼동하지 않는다. 별도 이름이나 외부 네트워크를 지정하지 않은 경우 Stack에서 생성한 리소스에는 Stack 이름이 붙는다.

같은 네트워크에 연결되었다고 해서 모든 컨테이너의 애플리케이션 통신이 정상이라는 의미는 아니다. Swarm 가입 상태, 노드 간 네트워크 연결, 방화벽 및 대상 서비스의 수신 포트를 확인해야 한다. 일반적인 overlay 데이터 통신과 외부 8888 포트로 들어오는 ingress routing mesh도 구분한다. attachable은 암호화 설정이 아니며 애플리케이션 데이터의 overlay 암호화는 별도 설정이다.

복습용 확인 명령은 manager에서 실행한다.

```bash
docker stack services hello
docker network ls
docker network inspect hello_web
```

당일의 네트워크 inspect 출력이나 노드 간 통신 시험은 남아 있지 않다. 위 명령은 예상 구성 확인용이다.

공식 문서: [Overlay network driver](https://docs.docker.com/engine/network/drivers/overlay/), [Docker stack deploy](https://docs.docker.com/reference/cli/docker/stack/deploy/).

## 13. Runner와 원격 셸의 변수 범위

GitLab Job에서 IMAGE_NAME과 IMAGE_TAG를 설정해도 Ansible이 접속한 원격 셸의 환경변수로 자동 복제되는 것은 아니다. 배포 파일을 해석하는 Docker CLI가 어느 환경에서 실행되는지가 중요하다.

| 위치 | 변수의 역할 |
| --- | --- |
| Runner Job 셸 | 커밋 기반 태그 계산, 빌드 및 push |
| Ansible 명령 인수 | 로컬에서 확장된 값을 원격 명령에 전달할 수 있음 |
| 원격 manager 셸 | export된 값을 자식 Docker CLI에 전달 |
| Stack YAML | 배포 시 이미지 참조를 구성 |
| 컨테이너 | environment 등으로 명시적으로 전달된 값 사용 |

**변수의 전달 범위**

셸 변수와 export된 환경변수는 구분된다. export를 통해 자식 프로세스가 값을 사용할 수 있게 해도 다른 호스트나 새 SSH 세션까지 자동으로 전달되지는 않는다.

**Stack에서 주의할 점**

- Compose의 변수 치환 문법에는 기본값과 필수값 등의 표현이 있지만 Stack은 레거시 구현이므로 최신 Compose 동작을 그대로 전제하지 않는다.
- 특히 Docker Compose CLI의 .env 자동 로딩에 의존하지 말고 실제 배포 CLI의 환경을 확인해야 한다.
- 이미지 값이 누락되면 정상적인 이미지 참조가 만들어지지 않을 수 있다.

원본 장애 기록은 변수 치환 문제의 원인과 해결 방법을 설명한다. 정확한 오류 문자열과 실패한 Job의 전체 로그는 보존되어 있지 않다.

공식 문서: [Compose interpolation](https://docs.docker.com/reference/compose-file/interpolation/), [ansible.builtin.shell](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/shell_module.html).

## 14. 개인 실습에서 성공한 export 방식

메인 노트에는 원격 manager에서 배포 직전에 export를 실행하는 방식으로 성공했다고 기록되어 있다. 다음 명령은 당시 기록의 구조를 유지하고 사용자 경로를 가명으로 변경한 예시다. Runner의 이미지 이름과 태그는 신뢰할 수 있는 값으로 미리 정의되어 있어야 한다.

```bash
ansible master -m shell -a "cd /home/exampleuser/test1 && export IMAGE_NAME=${IMAGE_NAME} && export IMAGE_TAG=${IMAGE_TAG} && docker stack deploy -c stack.yml hello --with-registry-auth"
```

**명령의 실행 흐름**

바깥쪽 큰따옴표 안의 변수는 Runner 측 셸에서 먼저 확장된다. 그 값이 포함된 명령이 원격으로 전달되고, 원격 셸에서 export와 배포가 같은 명령 실행 문맥 안에서 이루어진다. &&는 앞 명령이 성공했을 때 다음 명령을 실행하도록 연결한다.

**실행 전제**

이 방식에서 stack.yml은 미리 원격 서버에 존재해야 한다. 원격 실행 계정에 파일 읽기 및 Docker 관리 권한도 필요하다. 원본에서 개인 파일 이름은 stack.yml이고 강사 파일은 hello.yml이다.

> [!RESULT]
> 개인 학습 노트는 export 방식의 Stack 배포 성공을 명시한다. 다만 위 명령은 노트에 제시된 예시이며 실제 실행 문자열, 전체 Job 로그, 원격 파일의 최종 내용과 인증 전달 결과는 확인되지 않았다.

문자열을 원격 셸 명령에 삽입하는 방식에는 입력 검증과 인용 처리가 필요하다. 임의 사용자 입력을 그대로 삽입하지 않는다. 운영 자동화에서는 구조화된 변수와 Playbook 또는 검증된 배포 파일을 이용하는 방법을 고려한다.

공식 문서: [ansible.builtin.shell](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/shell_module.html), [Docker stack deploy](https://docs.docker.com/reference/cli/docker/stack/deploy/).

## 15. 강사의 envsubst 기반 배포 파일 생성

강사 구성은 Runner에서 이미지 참조를 확정한 뒤 그 값이 들어간 YAML을 생성하는 방식이다.

**`envsubst`**는 GNU gettext에 포함된 텍스트 치환 도구이며 표준 입력의 환경변수 참조를 실제 값으로 바꾸어 표준 출력으로 내보낸다.

원본의 핵심 명령은 다음과 같다. 계정과 이미지 이름만 가명으로 변경했다.

```bash
export IMAGE_TAG="$CI_COMMIT_SHORT_SHA"
export IMAGE_NAME="exampleuser/example-app"
envsubst < hello.yml > hello-deploy.yml
```

hello.yml의 image 값이 변수 표현이라면 출력 파일은 예를 들어 다음과 같은 이미지 참조를 갖는다.

```yaml
image: "exampleuser/example-app:1234abcd"
```

1234abcd는 설명용 태그이며 실제 당일 커밋 값이 아니다. 원본 템플릿과 생성 파일을 분리하면 이미지 태그를 배포 전에 확인할 수 있다.

다음은 당시 실습 명령이 아니라 치환 대상을 제한하는 복습용 개선 예시다.

```bash
: "${IMAGE_NAME:?IMAGE_NAME is required}"
: "${IMAGE_TAG:?IMAGE_TAG is required}"
envsubst '${IMAGE_NAME} ${IMAGE_TAG}' < hello.yml > hello-deploy.yml
```

**치환 명령의 역할과 전제**

- 앞의 두 줄은 셸에서 필수값을 확인한다.
- 앞선 export가 동일한 Runner 셸에 적용되어 두 변수가 환경변수로 전달된 상태를 전제로 한다.
- 별도 실행 시 값을 확인한 뒤 export IMAGE_NAME IMAGE_TAG를 실행하고, 필수값 검사나 치환에 실패하면 이후 복사·배포 단계로 진행하지 않는다.
- 작은따옴표로 감싼 인수는 envsubst가 치환할 변수 목록을 지정한다.
- envsubst 자체는 셸의 기본값·필수값 표현이나 명령 치환을 실행하는 도구가 아니다.
- 또한 YAML 구문, 이미지 이름의 유효성 및 배포 권한을 검증하지 않는다. 생성 파일을 실제 배포하기 전에 별도 확인이 필요하다.

공식 문서: [GNU gettext utilities — Invoking the envsubst program](https://www.gnu.org/software/gettext/manual/gettext.html).

## 16. Ansible copy와 원격 배포 파일의 위치

Runner에서 hello-deploy.yml을 만들었다고 해서 manager에 같은 파일이 생기는 것은 아니다. 강사 구성에서는 Ansible copy 모듈을 사용하여 파일을 전달했다.

```bash
ansible master -m copy -a "src=hello-deploy.yml dest=hello-deploy.yml"
ansible master -m shell -a "docker stack deploy -c hello-deploy.yml hello"
```

**파일 전송 위치**

copy의 기본 동작은 제어 노드에서 관리 대상으로 파일을 전송하는 것이다. 상대경로 dest의 기준은 원격 환경에 의해 결정되므로 복사 위치와 원격 명령의 작업 디렉터리가 항상 일치한다고 가정할 수 없다.

다음은 기존 디렉터리가 준비되어 있다는 전제에서 절대경로를 사용하는 복습용 예시다.

```bash
ansible master -m ansible.builtin.copy -a "src=hello-deploy.yml dest=/home/exampleuser/hello-deploy.yml mode=0600"
ansible master -m ansible.builtin.shell -a "test -s /home/exampleuser/hello-deploy.yml"
```

**경로·권한 전제**

실제 배포 명령에도 같은 절대경로를 지정할 수 있다. 부모 디렉터리가 없는 경우 파일 복사는 실패할 수 있으므로 경로와 권한을 먼저 확인한다. 파일에 비밀값이 포함된 경우 출력하거나 공개 아티팩트로 남기지 않는다.

| 점검 위치 | 확인 내용 |
| --- | --- |
| Runner | 파일 생성 성공, 이미지 값 및 파일 크기 |
| Ansible | 대상 그룹 및 복사 결과 |
| manager | 파일 존재, 읽기 권한, 배포 명령 경로 |

장애 대응 노트의 no such file or directory는 가능한 오류 예시다. 실제 개인 실습에서 해당 오류가 발생했다는 원시 증거는 확인되지 않았다.

공식 문서: [ansible.builtin.copy](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/copy_module.html), [ansible.builtin.shell](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/shell_module.html).

## 17. 강사 구성의 전체 CI 배포 흐름

다음은 강사 자료의 단일 수동 Job 흐름을 보존하면서 이미지 계정을 가명 처리한 구성 예시다. 인증 파일의 입력은 앞 절에서 설명한 리다이렉션 방식으로 바꿨다. 원본과 동일한 개인 Pipeline 실행 기록은 아니다.

```yaml
test1-job:
  when: manual
  only:
    - master
  tags:
    - build-server
  before_script:
    - docker login --username exampleuser --password-stdin < /home/gitlab-runner/my_password.txt
  script:
    - export IMAGE_TAG="$CI_COMMIT_SHORT_SHA"
    - export IMAGE_NAME="exampleuser/example-app"
    - docker build -t "${IMAGE_NAME}:${IMAGE_TAG}" .
    - docker push "${IMAGE_NAME}:${IMAGE_TAG}"
    - envsubst < hello.yml > hello-deploy.yml
    - ansible worker -m shell -a "docker pull ${IMAGE_NAME}:${IMAGE_TAG}"
    - ansible master -m copy -a "src=hello-deploy.yml dest=hello-deploy.yml"
    - ansible master -m shell -a "docker stack deploy -c hello-deploy.yml hello"
```

| 단계 | 실행 위치 | 확인할 결과 |
| --- | --- | --- |
| login | Runner | 이미지 저장소 인증 |
| build 및 push | Runner | 지정 태그 이미지 발행 |
| envsubst | Runner | 배포 파일 생성 |
| pull | worker | 각 대상의 이미지 다운로드 |
| copy | Runner → manager | 파일 전송 |
| stack deploy | manager | Stack 생성 또는 갱신 요청 |

- `when: manual`: 수동 실행을 의미한다.
- `only`의 `master`: Git 브랜치 조건으로, Ansible Inventory의 `master` 그룹과 다르다.
- `tags`의 `build-server`: 실행 가능한 Runner를 선택하는 조건이다.

**Registry 인증 범위**

Runner에서 Docker Hub에 로그인해도 원격 worker와 manager의 Docker 인증 정보가 자동으로 동일해지지는 않는다. 비공개 이미지의 직접 pull에는 해당 worker 실행 계정의 인증이 필요하며, Stack 배포 시 `--with-registry-auth`를 사용하려면 배포 명령을 실행하는 Docker CLI가 적절한 인증 정보를 가지고 있어야 한다. 강사 원본의 마지막 명령에는 이 옵션이 없고 이미지 공개 범위 및 원격 인증 준비 상태는 확인되지 않았다.

**배포와 수렴의 차이**

worker의 사전 pull은 이미지 준비 단계이지 Swarm 배치의 필수 전제는 아니다. Swarm은 필요한 이미지가 없으면 실행 노드에서 가져오므로 노드별 레지스트리 연결과 인증이 중요하다. 또한 stack deploy의 기본 detach 동작 때문에 명령 종료 성공만으로 모든 Task의 정상 수렴을 입증할 수 없다.

공식 문서: [Docker stack deploy](https://docs.docker.com/reference/cli/docker/stack/deploy/), [Deploy a stack to a swarm](https://docs.docker.com/engine/swarm/stack-deploy/).

## 18. export와 envsubst 방식의 추적성 비교

두 방법은 이미지 참조를 확정하는 시점과 장소가 다르다. 개인 실습은 원격 배포 시 변수 전달 문제를 해결했고 강사 구성은 배포 전 파일 생성으로 그 문제를 분리했다.

| 비교 항목 | export | envsubst |
| --- | --- | --- |
| 치환 시점 | 원격 Docker CLI 실행 시 | Runner의 파일 생성 시 |
| 원격 입력 파일 | 변수 표현이 남을 수 있음 | 치환된 이미지 참조 포함 |
| 배포 전 검토 | 실행 환경과 변수까지 확인 | 생성 파일을 검토 가능 |
| 추적성 | Job 로그와 실제 서비스 상태 필요 | 생성 파일과 서비스 상태 대조 가능 |
| 주요 위험 | 셸 인용 및 변수 누락 | 치환 누락, 파일 덮어쓰기 및 비밀값 노출 |

envsubst 방식도 생성 파일을 보관하지 않거나 다음 Job에서 덮어쓰면 과거 배포 구성을 복원하기 어렵다. 커밋 태그도 재발행할 수 있으므로 이미지의 불변성을 보장하지 않는다. 운영에서는 검증된 manifest, 커밋 식별자 및 이미지 digest를 연계하여 기록하고 승인된 설정과 실제 서비스 상태를 대조하는 편이 좋다.

복습 시에는 manager에서 docker stack config로 지원되는 구성을 확인하고 실제 배포 후 docker stack services와 docker service inspect를 이용하여 서비스 이름과 이미지 참조를 확인할 수 있다. 구성 확인은 배포 성공이나 애플리케이션 응답을 대신하지 않는다.

| 근거 | 확인 범위 |
| --- | --- |
| 개인 export | 메인 노트의 성공 서술 |
| 강사 envsubst | 템플릿·파일 복사·전체 CI 구성 설명 |
| 변수 및 파일 오류 | 원인 설명 및 가능한 오류 예시 |
| 원격 인증 및 개별 worker pull | 전체 원시 결과 미확인 |
| 생성 파일의 보관·digest 검증 | 당일 수행 근거 없음 |

이날의 핵심은 배포 명령이 실행되는 위치에 맞추어 변수와 파일을 준비하는 것이다. 생성 파일이 있다는 사실과 서비스가 실제로 갱신되어 정상 응답한다는 사실은 별도의 검증 대상이다.

![Runner에서 원격 manager로 전달하는 export 방식과 envsubst 및 Ansible copy 방식 비교](../../images/kt-cloud-bootcamp-20260619/remote-variable-delivery.svg)

## 19. 페이지 수정과 Stack 재배포 결과 확인

앞 절까지의 변수 전달과 파일 생성은 배포를 준비하는 과정이다. 실제로 변경한 코드가 서비스에 반영되었는지는 별도로 확인해야 한다.

당시 메인 노트에는 페이지 내용을 수정하고 Stack을 다시 배포한 뒤 웹 응답을 확인한 기록이 남아 있다. 기존 이미지 태그와 신규 커밋 기반 태그도 각각 기록했다. 다음 표는 실제 계정 및 커밋 식별자를 설명용 값으로 바꾼 것이다.

| 구분 | 이미지 참조 예시 |
| --- | --- |
| 변경 전 | exampleuser/example-app:1111aaaa |
| 변경 후 | exampleuser/example-app:2222bbbb |

커밋 기반 태그를 사용하면 어떤 소스 변경을 배포 대상으로 선택했는지 추적하기 쉽다. 다만 태그 자체는 변경될 수 있으므로 실제 이미지 내용의 식별에는 digest가 더 적합하다.

Manager에서 Stack 서비스 목록을 조회하는 명령은 다음과 같다.

```bash
docker stack services hello
```

원본에 제시된 정상 결과의 형태는 다음과 같다. 서비스명은 원본의 결과 예시를 유지했고 이미지 참조만 치환했다.

```text
NAME        MODE        REPLICAS   IMAGE                             PORTS
hello_web   replicated  3/3        exampleuser/example-app:2222bbbb   *:8888->80/tcp
```

이 출력은 정상 기준 예시이며 보존된 원시 터미널 로그가 아니다. 앞서 설명한 services.hello 정의와 hello_web이라는 서비스명 사이에도 차이가 있다. 실제 배포 환경에서는 서비스 목록에서 이름을 먼저 확인한다.

브라우저에서 확인한 변경 페이지의 내용은 다음과 같이 기록되어 있다.

```text
TEST PAGE V2
```

> [!RESULT]
> 당시 메인 노트의 페이지 재배포 확인 및 주간 복습의 Stack 재배포 성공 기록을 근거로 변경된 웹 페이지를 확인한 성과를 정리한다. 최종 Pipeline ID, 모든 Task의 정상 수렴, 무중단 전환 및 롤백 성공을 입증하는 원시 로그는 확인되지 않았다.

Pipeline 성공, 서비스의 이미지 참조 변경, 복제본 수, 실제 HTTP 응답은 서로 다른 검증 지점이다. 브라우저 캐시나 중간 프록시 때문에 이전 응답이 나타날 수도 있으므로 필요한 경우 응답 내용과 서비스 상태를 함께 확인한다.

공식 문서: [Docker service update](https://docs.docker.com/reference/cli/docker/service/update/).

## 20. REPLICAS 2/3 상태와 Task 단위 장애 진단

서비스 목록의 2/3은 현재 실행 중인 복제본 수가 목표보다 적은 상태를 나타낼 수 있다. Rolling Update(롤링 업데이트) 과정에서 일시적으로 나타날 수도 있지만, 지속되면 원인을 확인해야 한다.

| 상태 또는 원인 후보 | 확인 방향 |
| --- | --- |
| 정상적인 교체 진행 | 신규 Task의 생성 및 Running 전환 |
| 이미지 pull 실패 | 대상 노드의 저장소 연결과 인증 |
| 앱 실행 실패 | 종료 상태 및 애플리케이션 로그 |
| 배치 조건 불충족 | 노드 역할, 가용성, 자원 및 제약 |
| 노드 장애 | Ready 상태 및 Active/Drain 설정 |
| 포트 관련 오류 | 실제 publish mode와 Task 오류 |

**포트 충돌의 조건**

원본의 포트 충돌 후보는 상황에 따라 해석해야 한다. Ingress 모드의 동일 서비스 복제본은 공개 포트를 공유할 수 있다. 단순히 같은 노드에 복제본이 존재한다는 이유로 포트 충돌이 발생한다고 단정하지 않는다. Host publish 모드 또는 다른 서비스의 포트 점유 등 실제 설정을 확인해야 한다.

다음은 Manager에서 실행하는 복습용 진단 명령이다. hello_web은 원본의 서비스 이름 예시이므로 실제 조회 결과에 맞게 바꾼다.

```bash
docker stack services hello
docker service ps --no-trunc hello_web
docker node ls
```

**진단 출력 해석**

service ps는 Task의 배치 위치, 목표 상태, 현재 상태 및 오류를 보여준다. --no-trunc는 생략된 오류나 이미지 식별자를 확인할 때 유용하다. 종료된 과거 Task가 목록에 남을 수 있으므로 현재 활성 Task와 교체 이력을 구분한다. 출력에는 내부 주소나 이미지 이름이 포함될 수 있어 공유 전 검토한다.

원인에 따라 해당 worker에서 Docker 로그나 이미지 접근 조건을 확인할 수 있다. 원인을 확인하기 전에 강제 업데이트나 서비스 삭제를 반복하면 장애 이력이 복잡해지고 정상 Task까지 영향을 받을 수 있다.

> [!NOTE]
> 2/3은 원본에서 설명한 가능한 중간 상태 및 장애 진단 사례다. 당일 실제 서비스가 지속적으로 2/3에 머물렀거나 특정 worker의 pull 실패로 장애가 발생했다고 확정할 근거는 없다.

공식 문서: [Docker service ps](https://docs.docker.com/reference/cli/docker/service/ps/), [Docker service update](https://docs.docker.com/reference/cli/docker/service/update/).

![2/3 복제본 가능 상태의 Task 진단 분기와 복제본 및 HTTP 응답의 독립 확인](../../images/kt-cloud-bootcamp-20260619/stack-task-state-diagnosis.svg)

## 21. Portainer를 이용한 Docker 환경 관리

Portainer(포테이너)는 Docker 환경을 웹 화면으로 조회하고 관리하는 도구다. CLI로 확인했던 컨테이너, 이미지, 네트워크, 볼륨 및 Swarm 서비스 등의 상태를 GUI에서 살펴볼 수 있다.

당시 강사 화면에 기록된 실행 명령은 다음과 같다. 구버전의 실습 구성으로 보존하며 현재 운영 환경에 그대로 설치하는 절차로 권장하지 않는다.

```bash
docker run -d -p 9000:9000 --network hello_web --name portainer --restart always -v /var/run/docker.sock:/var/run/docker.sock -v portainer_data:/data portainer/portainer-ce:2.9.1
```

| 옵션 | 당시 구성에서의 역할 |
| --- | --- |
| -p 9000:9000 | 호스트와 컨테이너의 웹 UI 포트 연결 |
| --network hello_web | 기존 네트워크 연결 |
| --restart always | Docker의 자동 재시작 정책 |
| Docker Socket 마운트 | Docker Engine 제어 인터페이스 |
| portainer_data:/data | Portainer 자체 데이터 저장 |
| portainer/portainer-ce:2.9.1 | 당시 강사 화면에 기록된 이미지 |

당시 접속 주소는 HTTP 9000 포트를 사용했다. 현재 Portainer CE의 Linux Docker 설치 문서에서는 기본 HTTPS UI 포트로 9443을 설명하며 Edge 기능에 사용하는 8000 포트는 필요에 따라 선택한다. 당시 버전과 현재 설치 안내를 혼동하지 않는다.

단일 호스트에 Docker Socket으로 연결하는 구성과 여러 Swarm 노드를 관리하는 배치는 별개다. 현재 신규 Swarm 환경을 구축할 때는 해당 환경에 맞는 Server/Agent 설치 문서와 지원 버전을 확인해야 한다.

주간 복습에는 Portainer 웹 관리 도구 확인이 완료 항목으로 기록되어 있다. 다만 위 명령을 개인이 그대로 실행했는지, 관리자 계정 생성 및 로그인 시험을 완료했는지는 확인되지 않았다.

공식 문서: [Install Portainer CE with Docker on Linux](https://docs.portainer.io/start/install-ce/server/docker/linux).

## 22. Docker Socket과 관리 권한의 경계

**Socket의 역할**

Unix Socket(유닉스 소켓)은 같은 시스템의 프로세스 간 통신에 사용되는 인터페이스다. 일반적인 Linux Docker Engine 환경에서는 Docker CLI가 /var/run/docker.sock을 통해 daemon API에 접근한다.

Portainer 컨테이너에 해당 소켓을 bind mount하면 컨테이너 내부 애플리케이션이 호스트 Docker Engine과 통신할 수 있다. 웹 화면을 단순히 조회하는 용도로 사용하더라도 연결 자체가 조회 전용 권한을 보장하는 것은 아니다.

| 구분 | 권한 및 역할 |
| --- | --- |
| Docker CLI | Docker API에 명령 전달 |
| Portainer | 웹 UI 요청을 관리 작업으로 변환 |
| Docker Socket | 로컬 Docker API 접근 경로 |
| Docker daemon | 컨테이너와 관련 자원의 실제 관리 |

**관리 권한의 범위**

일반적인 rootful Docker에서 daemon 제어 권한은 호스트의 강력한 권한으로 이어질 수 있다. 컨테이너 생성과 호스트 경로 마운트 같은 기능도 제어할 수 있기 때문이다. Socket 마운트에 읽기 전용 옵션을 붙이는 것만으로 Docker API의 변경 작업이 차단된다고 가정해서는 안 된다.

> [!WARNING]
> Docker Socket을 연결한 관리 UI는 높은 권한의 관리 인터페이스로 취급한다. 승인된 관리자만 접근하도록 제한하고 TLS, 인증, 네트워크 접근 통제 및 지원되는 소프트웨어 버전을 함께 관리해야 한다.

당시 Portainer 구성에 Socket이 연결되었다는 설명은 강사 화면 기록이다. 개인의 권한 분리 시험이나 보안 통제 적용 여부를 입증하는 자료는 없다.

공식 문서: [Docker Engine security](https://docs.docker.com/engine/security/).

## 23. Portainer 데이터 볼륨과 overlay 연결 조건

강사 명령의 portainer_data:/data는 이름이 지정된 Docker Volume(볼륨)을 Portainer의 내부 데이터 경로에 연결한다. Portainer 설정 및 관리 환경 정보는 애플리케이션 컨테이너의 수명과 별도로 관리할 필요가 있다.

| 저장 또는 연결 대상 | 목적 |
| --- | --- |
| portainer_data | Portainer 자체 설정과 데이터 유지 |
| /var/run/docker.sock | Engine 관리 요청 전달 |
| hello_web | 당시 지정한 애플리케이션 네트워크 |
| Registry 저장 데이터 | 별도의 이미지 저장소 데이터 |

**데이터 유지와 복구**

같은 볼륨을 정상적으로 재연결하면 컨테이너를 다시 만들 때 데이터를 유지할 수 있다. 그러나 볼륨이 남는다는 사실만으로 백업이나 장애 복구가 보장되지는 않는다. 호스트 장애, 볼륨 삭제, 버전 변경 및 데이터 마이그레이션을 별도로 고려해야 한다.

**overlay 연결 조건**

또한 standalone Portainer 컨테이너를 Stack에서 생성한 overlay network에 연결하려면 해당 네트워크가 실제로 존재하고 독립 컨테이너의 연결을 허용해야 한다. 앞 절의 attachable 설정이 이 조건과 관련된다. Portainer가 Socket을 통해 로컬 Engine을 관리하는 것 자체에는 애플리케이션 overlay 연결이 필수인 것은 아니다.

복습용 조회 명령은 해당 Docker 호스트에서 실행한다.

```bash
docker volume inspect portainer_data
docker network inspect hello_web
docker container inspect portainer
```

inspect 출력에는 환경변수나 내부 경로가 포함될 수 있으므로 필요한 항목만 확인하고 외부에 원문을 공유하지 않는다.

당시 개인이 Portainer 컨테이너를 재생성하거나 설정 데이터를 복구한 결과는 확인되지 않았다. 위 내용은 볼륨 및 네트워크의 동작 원리를 설명한 것이다.

공식 문서: [Docker volumes](https://docs.docker.com/engine/storage/volumes/), [Install Portainer CE with Docker on Linux](https://docs.portainer.io/start/install-ce/server/docker/linux).

![Portainer의 Docker Socket 권한, 상태 저장 볼륨, overlay 네트워크 연결 조건 및 미검증 범위](../../images/kt-cloud-bootcamp-20260619/portainer-management-boundaries.svg)

## 24. Private Registry를 구성하는 이유

지금까지 CI 과정에서는 Docker Hub에 이미지를 발행했다. Private Registry(프라이빗 레지스트리)는 조직이 관리하는 접근 범위 안에서 컨테이너 이미지를 저장하고 배포하기 위한 구성이다.

| 고려 항목 | 내부 저장소 도입 시 고려할 점 |
| --- | --- |
| 접근 통제 | 팀과 서비스별 읽기·쓰기 권한 |
| 네트워크 | 외부 인터넷 의존성 감소 가능 |
| 성능 | 내부 연결 경로와 저장소 용량 |
| 비용 | 외부 서비스 비용과 자체 운영 비용 비교 |
| 감사 | 인증 및 로그 수집 체계 필요 |
| 가용성 | 저장소 장애가 신규 배포에 미치는 영향 |

개발자 또는 CI Runner가 이미지를 push하면 실행 노드는 해당 저장소에서 필요한 이미지를 pull한다. Registry는 소스 코드 저장소나 컨테이너 실행 환경과는 다른 구성 요소다. 이미지 빌드나 서비스 실행을 자동으로 담당하지 않는다.

내부에 설치했다는 이유만으로 인증, 암호화, 감사 및 고가용성이 자동 제공되는 것은 아니다. 접근 통제가 없는 HTTP Registry는 내부에서도 승인되지 않은 이미지 접근이나 변경 위험이 있다. 자체 운영은 저장 공간, 인증서, 백업, 모니터링 등의 관리 책임도 수반한다.

당시에는 단순 Registry와 별도 웹 UI로 저장소 동작을 학습했다. 이후 운영형 이미지 관리 요구사항과 비교할 때 이 구성을 기준으로 삼을 수 있다.

공식 문서: [CNCF Distribution — Deploy a registry server](https://distribution.github.io/distribution/about/deploying/).

## 25. registry:2 컨테이너와 이미지 저장 API

당시 실습 자료에는 다음 Registry 실행 명령이 기록되어 있다.

```bash
docker run -d --name registry -p 5000:5000 --restart always registry:2
```

registry:2는 당시 사용한 이미지 태그다. 현재 CNCF Distribution 배포 안내에는 registry:3 예제가 제시되어 있다. 신규 구축 시에는 지원되는 버전과 마이그레이션 조건을 검토해야 하며 기존 실습 기록을 현재 설치 권장 버전으로 해석하지 않는다.

Registry는 HTTP API를 통해 이미지 Manifest(매니페스트)와 Blob(블롭) 등을 관리한다. Docker 클라이언트는 이 API를 이용해 필요한 이미지 구성 데이터를 전달하거나 가져온다.

| 구성 | 역할 |
| --- | --- |
| 호스트 5000 포트 | 외부 Docker 클라이언트의 접근 경로 |
| 컨테이너 5000 포트 | Registry API 수신 |
| /v2/ | API 버전 지원 여부 확인 경로 |
| /var/lib/registry | 기본 파일 시스템 저장 구성의 데이터 경로 |

**당시 저장소 구성**

원본 실행 명령에는 명시적인 이름 지정 볼륨이나 bind mount가 없다. 이미지가 자동으로 생성하는 익명 볼륨의 존재 여부 등 실제 저장 위치는 inspect로 확인해야 한다. 명시적인 저장소 연결이 없다는 이유만으로 모든 이미지가 컨테이너 쓰기 계층에 저장되었다고 단정하지 않는다.

**운영 시 데이터 보존**

운영에서는 저장 경로를 명시적으로 관리하고 재생성 전 데이터 위치와 백업을 확인한다. 기본 구성의 예시로 registry_data:/var/lib/registry 형태를 사용할 수 있지만 실제 저장 드라이버 설정과 일치해야 한다. 기존 컨테이너에 새 볼륨을 임의로 연결하면 기존 저장 데이터가 보이지 않을 수 있다.

주간 기록에는 registry:2 구성 성공이 명시되어 있다. 그러나 재시작 후 데이터 유지, 디스크 복구, 저장소 인증 시험 및 이미지 digest 대조 결과는 확인되지 않았다.

공식 문서: [CNCF Distribution — Deploy a registry server](https://distribution.github.io/distribution/about/deploying/), [Distribution HTTP API V2](https://distribution.github.io/distribution/spec/api/).

## 26. Registry Web과 Registry API의 연결

Registry 본체는 이미지 배포 API를 제공한다. 수업에서는 별도 Registry Web 컨테이너를 추가하여 저장된 Repository(리포지터리)를 웹 화면에서 조회했다.

다음은 원본의 실행 명령을 보존하되 실제 주소를 문서용 주소로 변경한 예시다.

```bash
docker run -d -p 8081:8080 --restart always --name registry-web --link registry -e REGISTRY_URL=http://registry:5000/v2 -e REGISTRY_NAME=192.0.2.50:5000 hyper/docker-registry-web
```

| 구성 | 접속 대상 및 역할 |
| --- | --- |
| 192.0.2.50:8081 | 브라우저에서 사용하는 UI 주소 예시 |
| registry:5000/v2 | UI 컨테이너의 Registry API 연결 대상 |
| 192.0.2.50:5000 | Docker 클라이언트의 Registry 주소 예시 |
| REGISTRY_NAME | 원본 UI의 저장소 이름 표시 설정 |

192.0.2.50은 문서용 예시 주소이며 실제 접속 가능한 실습 서버 주소가 아니다. UI 접속 성공과 Registry API 접근 성공은 별개의 상태다. UI의 이름 표시 설정도 실제 API 연결 및 인증 성공을 보장하지 않는다.

원본의 --link는 Docker의 레거시 컨테이너 연결 방식이다. 신규 구성에서는 동일 Docker 호스트의 사용자 정의 bridge network와 컨테이너 이름 기반 DNS 통신을 검토하는 것이 적절하다. 기존 컨테이너가 연결된 네트워크를 확인하지 않고 변경하면 현재 서비스 연결이 끊길 수 있다.

hyper/docker-registry-web은 당시 자료의 이미지 이름이며 현재 유지보수 상태나 보안 적합성을 확인한 것은 아니다. 운영용 UI 선정 시 별도 검토가 필요하다.

공식 문서: [Docker legacy container links](https://docs.docker.com/engine/network/links/), [Distribution HTTP API V2](https://distribution.github.io/distribution/spec/api/).

![Docker 클라이언트의 Registry API 접근과 브라우저 Registry Web 접근 경로 및 저장소 구분](../../images/kt-cloud-bootcamp-20260619/registry-api-ui-path.svg)

## 27. registry 컨테이너 이름 충돌

**증상**

당시 Registry 구성 중 같은 이름으로 컨테이너를 다시 생성하면서 다음 오류가 발생한 기록이 있다.

```text
Error response from daemon: Conflict. The container name "/registry" is already in use
```

**원인**

컨테이너 이름은 동일 Docker Engine 안에서 중복될 수 없다. 중지된 컨테이너도 이름을 점유한다. 이는 이전 Stack의 8888 공개 포트 충돌과 다른 종류의 문제다.

**상태 확인**

먼저 해당 Docker 호스트에서 상태를 확인한다.

```bash
docker container ls -a --filter name=registry
docker container inspect registry
```

필터는 유사 이름도 표시할 수 있으므로 실제 컨테이너 이름, 이미지 및 상태를 확인한다. 저장소 컨테이너라면 Mounts와 공개 포트, 네트워크 구성도 확인해야 한다.

| 기존 상태 | 판단 기준 |
| --- | --- |
| 실행 중 | 기존 구성이 의도한 Registry인지 먼저 확인 |
| 중지 상태 | 원인과 기존 설정 확인 후 재시작 검토 |
| 다른 용도로 사용 중 | 이름 충돌을 피하도록 별도 구성 검토 |
| 교체 필요 | 데이터 백업·연결 영향·복구 계획 확인 |
| UI만 없는 상태 | Registry가 정상인지 확인 후 UI 구성 |

**대응 후보와 확인 범위**

원본에는 docker start registry 또는 docker rm 후 재생성이라는 대응 후보가 제시되어 있다. 실제로 기존 Registry를 재사용했는지 삭제하고 다시 만들었는지는 확인되지 않았다.

> [!WARNING]
> 이름 충돌을 해결하기 위해 컨테이너를 무조건 강제 삭제하지 않는다. 특히 Registry 컨테이너는 기존 이미지 데이터와 연결되어 있을 수 있으므로 데이터 위치 및 사용 중인 서비스를 먼저 확인한다.

## 28. Repository 목록이 비어 있는 초기 화면

당시 Registry Web의 초기 접속 및 이미지 저장 후 관찰 기록은 다음과 같다.

| 구분 | 당시 기록 |
| --- | --- |
| 초기 UI | Repository 목록 비어 있음 |
| 이후 UI | 이미지 Repository 및 Tags: 1 표시 |

초기 저장소에 아직 이미지가 없다면 빈 목록은 정상적인 상태다. UI가 저장소에 이미지를 자동 생성하는 것은 아니다. 다만 다른 환경에서 빈 화면이 나타났을 때는 실제 빈 저장소인지, API 연결 오류인지, 조회 권한 문제인지 구분해야 한다.

다음은 승인된 격리형 실습 환경에서 실행할 수 있는 읽기 전용 API 확인 예시다. 문서용 주소를 실제 승인된 Registry 주소로 대체해야 하며 당일 원시 실행 결과는 아니다.

```bash
curl -i http://192.0.2.50:5000/v2/
curl -i http://192.0.2.50:5000/v2/_catalog
```

**API 응답 해석**

- HTTP 200 응답과 빈 repositories 배열은 조회 가능한 목록이 비어 있음을 판단하는 근거가 될 수 있다.
- 인증이 필요한 저장소의 401 응답은 인증 요구 상태일 수 있고, 연결 실패나 잘못된 응답은 네트워크와 API 경로를 별도로 점검해야 한다.
- Catalog 조회 결과는 권한 및 페이지네이션의 영향을 받을 수 있으므로 전체 저장 데이터의 부재를 언제나 증명하지는 않는다.

> [!RESULT]
> 당시 초기 빈 화면은 실제 관찰 기록에 해당한다. 이후 UI에서 Repository와 Tags: 1이 표시되었다는 기록도 확인된다. 실제 API 원시 응답이나 digest, 저장소 재생성 후 데이터 유지 여부는 확인되지 않았다.

이미지 주소를 지정하는 방법과 push 결과의 상세 검증, HTTP Registry 신뢰 설정은 별도로 다룬다.

공식 문서: [Distribution HTTP API V2](https://distribution.github.io/distribution/spec/api/).

## 29. HTTP Registry와 Docker daemon의 신뢰 정책

앞서 구성한 registry:2는 TLS를 별도로 적용하지 않은 실습용 HTTP 저장소다. 브라우저에서 Registry Web에 접속할 수 있어도 Docker Engine이 해당 저장소를 이미지 전송 대상으로 허용한다는 의미는 아니다.

Docker는 일반적으로 신뢰할 수 있는 TLS 연결을 사용하여 Registry와 통신한다. 당시 자료에는 다음과 같은 오류가 발생할 수 있다고 정리되어 있다.

```text
http: server gave HTTP response to HTTPS client
```

**오류의 의미**

이는 HTTPS 통신을 시도했는데 상대 서버가 일반 HTTP 응답을 반환하는 상황을 나타낸다. Registry 주소 또는 포트가 잘못되었거나 프록시의 TLS 종료 설정이 맞지 않는 경우에도 비슷한 문제가 발생할 수 있다. 해당 문자열은 당시 장애 대응 및 일일 복습에 가능한 오류로 기재되어 있으며, 실제 실패 로그가 보존된 것은 아니다.

| Registry 구성 | Docker daemon의 신뢰 조건 |
| --- | --- |
| 공인 CA가 서명한 정상 TLS | 해당 CA를 신뢰하고 서버 이름 및 인증서 검증 통과 |
| 조직 내부 CA로 서명한 TLS | 내부 CA 인증서를 필요한 Docker 호스트에 신뢰하도록 구성 |
| 신뢰되지 않는 TLS 또는 일반 HTTP | 격리된 실습에서 제한적인 insecure-registries 설정 검토 |

**신뢰 예외의 범위**

Insecure Registry(인시큐어 레지스트리) 설정은 HTTP 연결 또는 신뢰할 수 없는 인증서의 TLS 연결을 허용할 수 있다. 정상적인 인증서 검증을 거친 HTTPS 연결과 같은 보안 수준을 제공하지 않으며, Registry 사용자에게 필요한 인증 권한을 부여하는 설정도 아니다.

당시 실습에서는 특정 Registry 주소를 Docker daemon 설정에 추가하는 방법을 학습했다. 문서용 주소로 바꾼 설정 예시는 다음과 같다.

```json
{
  "insecure-registries": ["192.0.2.50:5000"]
}
```

192.0.2.50은 문서용 주소다. 실제 실습 서버의 주소를 노출하지 않으며 접속 가능한 서버로 가정하지 않는다. 주소는 이미지 참조에 사용하는 Registry 호스트와 포트에 맞춘다.

> [!WARNING]
> insecure-registries는 승인된 격리형 실습에서 필요한 대상에 한정한다. 넓은 네트워크 대역을 불필요하게 허용하거나 운영 Registry의 인증서 오류를 우회하는 상시 설정으로 사용하지 않는다. 일반 HTTP는 통신 내용의 기밀성과 무결성을 TLS로 보호하지 못한다.

공식 문서: [dockerd — Insecure registries](https://docs.docker.com/reference/cli/dockerd/), [CNCF Distribution — Deploy a registry server](https://distribution.github.io/distribution/about/deploying/).

## 30. daemon.json 변경과 노드별 설정 적용

당시 자료는 Linux Docker 호스트의 /etc/docker/daemon.json을 수정한 뒤 systemctl restart docker를 실행하는 방법을 설명한다. 이 경로는 일반적인 rootful Linux Docker Engine의 기본 설정 파일 경로다. Rootless Docker, Docker Desktop 또는 사용자 지정 daemon 설정 경로에는 그대로 적용되지 않을 수 있다.

**설정 보존**

기존 설정 파일이 있는 경우 insecure-registries만 포함한 새 JSON으로 전체 파일을 덮어쓰면 안 된다. 예를 들어 기존 로그 정책, 네트워크 주소 풀, 데이터 경로 등의 설정을 잃을 수 있다.

다음은 기존 로그 설정과 신규 허용 항목을 함께 유지하는 개념 예시다. 실제 기존 파일의 내용은 아니다.

```json
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  },
  "insecure-registries": ["192.0.2.50:5000"]
}
```

기존 insecure-registries 배열이 있다면 기존 승인 항목의 유지 필요성을 확인하여 병합한다. 같은 JSON 키를 중복 작성하지 않으며 서비스 시작 옵션에서 같은 설정을 전달하고 있는지도 확인한다.

| 적용 단계 | 확인할 사항 |
| --- | --- |
| 변경 전 | 실제 daemon 설정 경로, 기존 내용, 서비스 시작 인수 및 백업 |
| 편집 | 필요한 배열 항목만 추가하고 나머지 설정 보존 |
| 사전 검증 | JSON 문법, 지원 옵션, 시작 인수와의 충돌 가능성 |
| 적용 | Docker 버전 및 환경에 맞는 reload 또는 restart 선택 |
| 정상화 | daemon 상태, 유효 설정, 서비스와 노드 상태 확인 |
| 실패 시 | 로그 확인 및 기존 설정 복구, 재적용 후 정상화 검증 |

**변경 전 검증**

다음은 해당 호스트에서 사용할 수 있는 복습용 사전 검증 명령이다. 현재 공식 dockerd 문서의 검증 기능을 기준으로 하며 당일 실행 명령은 아니다.

```bash
sudo dockerd --validate --config-file=/etc/docker/daemon.json
sudo systemctl cat docker
```

첫 명령은 지원되는 Docker 버전에서 daemon을 시작하지 않고 지정한 설정 파일을 검사한다. 단독 파일 검증이 실제 서비스 실행 환경의 모든 오류를 검출하는 것은 아니다. 두 번째 명령으로 서비스 실행 옵션도 확인할 수 있다. 출력에 내부 환경 정보가 포함되어 있다면 공유하지 않는다.

**설정 반영**

현재 Docker 문서에는 insecure-registries가 재로드 가능한 옵션으로 포함되어 있다. 지원되는 Linux systemd 환경에서 reload 적용 가능 여부를 먼저 확인할 수 있다. 당시 기록에 제시된 재시작 명령은 다음과 같다.

```bash
sudo systemctl restart docker
```

이 명령은 실제 서비스를 변경한다. 운영 환경에서 실행하려면 영향 범위와 변경 승인을 확보해야 한다. Docker daemon의 중단이 컨테이너 실행에 영향을 줄 수 있으며 live-restore가 설정되었다고 해서 Swarm 서비스의 무중단 운영이 보장되는 것은 아니다.

**적용 후 확인**

적용 후에는 읽기 전용 조회 명령으로 상태를 확인한다.

```bash
systemctl is-active docker
docker info
docker container ls
```

Manager에서는 docker node ls와 docker service ls를 추가로 확인할 수 있다. daemon 시작 실패 시에는 journalctl -u docker 등으로 원인을 확인하고 사전에 보존한 설정을 이용해 복구한다.

**노드별 적용 범위**

강사가 모든 노드에서 설정해야 한다고 설명한 이유는 이미지 push/pull을 실제로 수행하는 daemon이 노드별로 독립적이기 때문이다. Runner가 별도 Docker Engine을 사용한다면 그 Engine도 확인 대상이 된다. CLI를 실행한 단말과 실제 daemon이 실행되는 호스트가 다를 수 있으므로 Docker context도 확인해야 한다.

> [!IMPORTANT]
> 노드마다 반드시 동일한 daemon.json 전체를 복사한다는 뜻이 아니다. 해당 Registry를 이용하는 각 daemon에 필요한 신뢰 조건을 구성하되 기존 노드별 설정은 보존한다. Swarm manager의 동시 중단으로 quorum이 손실되지 않도록 적용 순서와 가용성을 검토한다.

당일 자료에 설정과 재시작 절차가 남아 있지만 모든 노드의 파일 내용, 재시작 결과, 실제 유효 설정 및 worker별 pull 성공을 입증하는 자료는 확인되지 않았다.

공식 문서: [Docker daemon configuration overview](https://docs.docker.com/engine/daemon/), [dockerd](https://docs.docker.com/reference/cli/dockerd/), [Docker live restore](https://docs.docker.com/engine/daemon/live-restore/).

![이미지 전송에 참여하는 daemon별 신뢰 정책과 실습용 HTTP 예외 및 정상 HTTPS 검증 비교](../../images/kt-cloud-bootcamp-20260619/registry-daemon-trust.svg)

## 31. Registry 주소 기반 이미지 tag와 push

Docker 이미지의 참조 이름은 저장소 위치와 이미지 식별에 사용된다. 이번 실습에서는 Docker Hub용 이미지에 내부 Registry 주소를 포함한 새 이름을 부여하고 그 이름을 사용해 push하는 방법을 학습했다.

다음 명령은 당시 기록의 순서를 유지하되 계정, 이미지 이름, 커밋 태그 및 IP를 설명용 값으로 치환한 것이다. 실행하려면 실제 승인된 Registry 주소와 해당 로컬 이미지가 준비되어 있어야 한다.

```bash
docker image ls
docker image tag exampleuser/example-app:2222bbbb 192.0.2.50:5000/example-app:1
docker image push 192.0.2.50:5000/example-app:1
```

| 참조 구성 | 예시 | 역할 |
| --- | --- | --- |
| 원본 이미지 | exampleuser/example-app:2222bbbb | 로컬에서 찾을 소스 참조 |
| Registry 호스트 | 192.0.2.50 | 대상 저장소 위치 |
| Registry 포트 | 5000 | 대상 API 포트 |
| Repository | example-app | 저장소 내 이미지 이름 |
| Tag | 1 | 이미지 버전 등의 구분에 사용하는 참조 |

- **`docker image tag`**: 로컬 이미지에 새 참조를 추가한다. 원격 Registry로 이미지 데이터는 전송되지 않는다.
- **`docker image push`**: 대상 주소로 필요한 데이터를 전송한다. 이미 존재하는 레이어는 다시 업로드되지 않을 수 있으므로 모든 레이어가 반드시 Pushed라고 표시되어야 성공하는 것은 아니다.

**가능한 오류**

원본 장애 대응에는 다음과 같은 태그 대상 부재 오류도 가능한 사례로 정리되어 있다.

```text
Error response from daemon: No such image: exampleuser/example-app:2222bbbb
```

이미지 참조를 잘못 입력했거나 해당 daemon에 소스 이미지가 없는 경우 tag가 실패할 수 있다. 오래된 커밋 태그를 사용하고 있지는 않은지 먼저 확인한다.

```bash
docker context show
docker image inspect exampleuser/example-app:2222bbbb
```

**복습용 점검**

위 명령은 현재 선택한 context와 정확한 이미지 참조의 존재 여부를 확인하는 복습용 예시다. inspect 출력 전체를 공개하지 않는다. 이미지가 없다면 승인된 저장소에서 필요한 정확한 버전을 다시 pull하거나 소스에 맞게 빌드하는 방법을 검토한다. 임의로 latest 태그로 대체하면 의도한 코드와 다른 이미지가 배포될 수 있다.

당시 자료에는 이 오류가 실제로 발생했다는 원시 로그가 아니라 가능한 오류와 해결 절차가 남아 있다. 따라서 개인 실습에서 실제로 겪은 장애로 분류하지 않는다.

공식 문서: [Docker image tag](https://docs.docker.com/reference/cli/docker/image/tag/), [Docker image push](https://docs.docker.com/reference/cli/docker/image/push/).

## 32. Registry Web에서 확인한 저장 결과와 검증 범위

메인 노트와 일일 복습에는 Private Registry push 및 Registry Web 확인 성공이 기록되어 있다. 28절의 초기 화면과 이후 저장 결과를 함께 정리하면 다음과 같다.

이미지 이름은 설명용으로 치환했다.

| 단계 | 확인 기록 |
| --- | --- |
| Registry Web 초기 접속 | Repository 목록 비어 있음 |
| 내부 Registry로 이미지 전송 | push 성공으로 기록 |
| 이후 UI 확인 | Repository: example-app |
| UI 태그 표시 | Tags: 1 표시 기록 |
| push 대상 태그 | :1 (명령 기록, 별도 상세 화면 미확인) |

**UI 표시의 해석**

Tags: 1이라는 UI 표시는 태그 개수를 의미하는 화면일 수도 있다. 숫자 표시만으로 태그 문자열을 단정하지 않는다. 원본의 push 대상은 :1이며 tag 1 표시도 성공 기준으로 제시되어 있다. 다만 UI에서 실제 태그 문자열을 별도로 확인한 기록이나 원시 API 응답·digest는 확인되지 않았다.

> [!RESULT]
> Docker Hub용 이미지에 내부 Registry 주소를 부여하여 push하고 Registry Web에서 저장 결과를 확인한 것이 이날의 실습 성과다. 별도 worker에서 내부 Registry의 이미지를 다시 pull하거나 해당 이미지로 Swarm 서비스를 배포한 성공 기록은 확인되지 않았다.

**후속 검증 기준**

실제 운영 검증에서는 push 명령의 종료 상태와 반환된 digest, Registry에서 조회한 manifest, 별도 실행 노드의 pull 결과를 연결할 필요가 있다.

다음은 신뢰 설정 및 네트워크 연결이 준비된 격리형 실습에서 사용할 수 있는 조회 예시다. 문서용 주소는 실제 승인된 주소로 바꾸어야 한다.

```bash
curl -fsS http://192.0.2.50:5000/v2/example-app/tags/list
```

이 요청은 지정한 Repository의 태그 목록 확인용이다. 실제 운영 환경에서는 검증된 HTTPS 주소와 필요한 인증을 사용한다. UI 또는 API에서 태그를 조회했다는 사실은 모든 이미지 레이어를 다른 노드에서 내려받을 수 있다는 보장이 아니다.

**별도 노드에서 검증**

원격 pull 검증을 수행하는 경우 기존 운영 이미지를 삭제하지 않고 별도 검증 노드에서 정확한 이미지 참조를 pull한다. 가능한 경우 manifest digest를 기준으로 이미지 일치 여부도 확인한다. 태그는 다른 manifest를 가리키도록 변경할 수 있으므로 이름과 태그가 같다는 사실만으로 이미지의 불변성을 입증할 수 없다. 다중 플랫폼 이미지에서는 인덱스 digest와 개별 플랫폼 manifest digest도 구분해야 한다.

당시 자료에서 확인되지 않은 범위는 실제 push 원시 로그, digest 일치 여부, worker별 pull, Registry 재시작 후 저장 데이터 유지, 내부 Registry를 사용한 Swarm 재배포다. 위 절차는 후속 검증 방법으로 정리한 것이며 당일 수행 결과가 아니다.

공식 문서: [Docker image push](https://docs.docker.com/reference/cli/docker/image/push/), [Distribution HTTP API V2](https://distribution.github.io/distribution/spec/api/).

## 33. Docker Hub와 단순 Private Registry의 운영 요구사항 비교

이번 실습의 목적은 외부 이미지 저장소 대신 조직 내부에서 Registry API와 이미지 저장 흐름을 구성할 수 있다는 점을 이해하는 것이다. 내부 저장소를 설치하는 것과 안전하고 지속 가능한 운영 환경을 구축하는 것은 다른 문제다.

| 비교 항목 | Docker Hub | 당시 단순 Private Registry |
| --- | --- | --- |
| 운영 주체 | 외부 서비스 사업자 | 자체 운영자 |
| 이미지 공개 범위 | 공개 또는 비공개 정책에 따라 결정 | 자체 인증 및 접근 정책에 따라 결정 |
| 연결 경로 | 외부 서비스 접근 필요 | 내부망 접근 경로 구성 가능 |
| 인증·TLS | 서비스에서 제공하는 체계 활용 | 운영자가 적절하게 구성 |
| 저장소 운영 | 서비스 정책과 한도에 따름 | 용량·성능·백업 직접 관리 |
| 비용 및 가용성 | 요금제와 서비스 조건에 영향 | 서버·저장소·인력 및 장애 대응 비용 발생 |

**공개 범위와 접근 통제**

Docker Hub에도 비공개 Repository 기능이 있다. 외부 저장소를 사용한다는 사실 자체가 이미지 공개 또는 정보 유출을 의미하지는 않는다. 반대로 내부 Registry도 인증과 네트워크 통제가 없으면 승인되지 않은 접근이 가능할 수 있다.

**인증 및 TLS**

당시 registry:2 기본 실습 구성에는 별도의 인증 및 TLS 설정이 명시되지 않았다. 이는 Distribution 자체가 인증과 TLS를 지원하지 않는다는 의미가 아니다. 공식 설정 문서는 TLS, htpasswd 기반 인증, 외부 토큰 인증 및 다양한 저장 드라이버 구성을 설명한다. 평문으로 자격증명을 전달할 수 있는 인증 방식을 사용할 때는 먼저 안전한 TLS 통신을 구성해야 한다.

| 운영 요구사항 | 검토 방향 |
| --- | --- |
| 전송 보안 | 서버 인증서 검증 및 필요한 CA 신뢰 구성 |
| 인증·인가 | 사용자 또는 서비스별 접근 범위와 push/pull 권한 |
| 데이터 영속성 | 파일 시스템 또는 지원되는 객체 저장소 구성 |
| 복구 | 설정·저장 데이터 백업 및 복원 검증 |
| 이미지 보안 | 취약점 검사 및 배포 정책 연계 |
| 감사·관측 | 인증 주체, 요청 이력, 용량 및 오류 모니터링 |
| 가용성 | 저장소 장애 영향과 복구 목표에 맞는 설계 |

**저장소와 복구**

Distribution의 저장 드라이버는 로컬 파일 시스템과 여러 객체 저장소를 지원한다. 저장 방식을 선택했다고 해서 복구 가능성이나 고가용성이 자동으로 확보되는 것은 아니다. 또한 불필요한 이미지 데이터 정리 작업은 실제 사용 중인 manifest 및 레이어와의 관계를 고려하여 수행해야 한다.

단순 Registry는 이미지 전송 API와 저장 흐름을 학습하기에 적합했다. 프로젝트 단위 접근 관리와 이미지 보안 정책 등이 필요한 경우 Harbor 같은 관리형 기능을 갖춘 Registry 플랫폼을 검토할 수 있다. 다만 이번 실습에서 그러한 운영 기능을 실제 구성하고 검증한 것으로 보지는 않는다.

공식 문서: [Distribution — Configuring a registry](https://distribution.github.io/distribution/about/configuration/), [Deploy a registry server](https://distribution.github.io/distribution/about/deploying/), [Registry storage driver](https://distribution.github.io/distribution/storage-drivers/), [Token Authentication Specification](https://distribution.github.io/distribution/spec/auth/token/).

## 34. Harbor의 프로젝트와 이미지 보안 관리

Harbor(하버)는 컨테이너 이미지와 OCI 아티팩트를 관리하는 Registry 플랫폼이다. 앞서 구성한 단순 Registry에서 이미지 전송과 저장을 학습했다면, Harbor에서는 조직의 접근 정책과 이미지 관리 기능을 함께 고려한다.

| 기능 | 운영상 역할 |
| --- | --- |
| Project | 애플리케이션 또는 조직별 Repository 관리 단위 |
| RBAC | 역할에 따라 수행 가능한 작업 제한 |
| Robot Account | CI/CD 등 자동화 작업의 인증 주체 |
| Web Portal | 이미지 및 프로젝트 관리 화면 |
| Vulnerability Scanning | 스캐너를 이용한 알려진 취약점 확인 |
| Audit 및 Logs | 지원 범위 내 작업 이력 확인 |
| HTTPS | 서버 신원 확인과 전송 보호를 위한 TLS 구성 |

**RBAC(Role-Based Access Control, 역할 기반 접근 제어)**는 프로젝트의 구성원에게 필요한 작업 범위를 부여하는 방식이다. 공개 프로젝트와 비공개 프로젝트의 pull 정책도 다르므로 내부 서비스용이라는 이유만으로 접근 범위가 자동 제한된다고 가정하면 안 된다.

**CI와 배포 계정의 권한 분리**

예를 들어 CI에는 필요한 프로젝트의 이미지 발행 권한을, 운영 배포 환경에는 필요한 이미지 조회 및 pull 권한을 부여하는 방식을 검토할 수 있다. 시스템 관리자 계정을 모든 Job에서 공유하는 것보다 자동화 전용 계정과 제한된 권한을 사용하는 편이 적절하다. 세부 역할 및 Robot Account 지원 범위는 사용 버전의 문서에 따라 결정한다.

**이미지 스캔의 범위**

이미지 스캔은 알려진 취약점 정보를 바탕으로 판단하는 기능이다. 스캐너 설치 및 연결 상태, 취약점 데이터 갱신, 대상 이미지와 정책에 따라 결과가 달라지며 스캔 통과만으로 모든 보안 위험이 제거되는 것은 아니다. 배포 차단 정책 역시 별도 설정이 필요하다.

> [!NOTE]
> 이날 Harbor 관련 자료는 운영형 Registry의 기능과 설치 흐름을 설명한 학습 기록이다. 실제 Harbor 설치, 프로젝트 생성, Robot Account 발급, 이미지 push/pull, 스캔 및 접근 통제 시험을 완료했다고 볼 수 있는 실행 증거는 확인되지 않았다.

공식 문서: [Harbor Create Projects](https://goharbor.io/docs/main/working-with-projects/create-projects/), [Harbor Vulnerability Scanning](https://goharbor.io/docs/main/administration/vulnerability-scanning/).

## 35. TLS와 PKI: 서버 신원 확인과 CA 신뢰

- **TLS(Transport Layer Security, 전송 계층 보안)**: 통신 데이터를 보호하고 상대방의 신원을 검증하는 프로토콜이다.
- **HTTPS**: HTTP를 TLS로 보호한 통신 방식이다.
- **PKI(Public Key Infrastructure, 공개키 기반 구조)**: 인증서 발급과 신뢰 관계, 키 관리 및 폐기 등을 다루는 체계다.
- **CA(Certificate Authority, 인증기관)**: 인증서의 신원 정보와 공개키를 결합하여 서명한다.

앞 절의 insecure-registries 설정과 달리 정상적인 TLS 운영에서는 인증서 검증을 유지한다.

| 구성 | 역할 |
| --- | --- |
| CA 개인키 | 인증서 서명에 사용되는 비밀키 |
| CA 인증서 | CA의 공개키 및 신원 정보를 담은 신뢰 근거 |
| 서버 개인키 | 서버가 자신의 공개키에 대응하는 비밀키를 보유했음을 증명 |
| 서버 인증서 | 서버의 공개키, 접속 이름 및 발급자 등 전달 |
| 클라이언트 신뢰 저장소 | 신뢰할 CA 등을 관리 |

**내부 CA 서명과 자체 서명의 차이**

조직 내부 CA가 서버 인증서에 서명하는 방식과 서버 자체가 자신의 인증서에 서명하는 self-signed leaf 방식은 구분한다. 내부 Root CA 인증서는 자체 서명될 수 있지만 그 CA가 발급한 서버 인증서까지 자체 서명된 것은 아니다.

**일반적인 서버 TLS의 인증 흐름**

1. 서버가 인증서 체인을 제시한다.
2. 클라이언트가 신뢰 체인, 인증서 유효기간, 접속 대상 이름 등의 조건을 검증한다.
3. 서버는 대응하는 개인키의 보유를 증명한다.
4. 정상적인 핸드셰이크를 통해 세션 키가 설정되고 이후 통신을 보호한다.

서버 개인키 자체를 클라이언트에 전달할 필요는 없다.

**mTLS(Mutual TLS, 상호 TLS)**는 이 과정에 클라이언트 인증서 기반 신원 확인도 추가한다. 클라이언트는 자신에게 발급된 별도 인증서와 개인키를 사용한다. 일반적인 Harbor 사용자 로그인 및 이미지 접근 토큰과 mTLS는 서로 다른 인증 계층이다.

**별도의 운영 보안 조건**

TLS를 적용해도 프로젝트별 권한, 관리자 계정 보호, 이미지 보안 및 데이터 복구 정책은 별도로 구성해야 한다. 또한 CA 개인키가 유출되면 해당 CA의 신뢰 관계 전체에 영향을 줄 수 있으므로 서버 개인키와 구분하여 보호한다.

공식 문서: [Harbor Configure HTTPS Access](https://goharbor.io/docs/edge/install-config/configure-https/), [Docker certificate-based authentication](https://docs.docker.com/engine/security/certificates/).

## 36. CSR·SAN과 인증서 파일 및 개인키 보호

원본에서는 내부 CA를 만든 후 Harbor 서버의 개인키와 CSR을 생성하고 CA로 서명하는 흐름을 소개했다.

**CSR(Certificate Signing Request, 인증서 서명 요청)**은 공개키와 신청 정보 등을 포함하며 서버 개인키에 대응하는 서명으로 요청의 무결성과 키 보유를 확인할 수 있게 한다. CSR 자체는 신뢰할 수 있는 발급 완료 인증서가 아니다.

**SAN(Subject Alternative Name, 주체 대체 이름)**은 인증서가 적용될 DNS 이름 또는 IP 주소 등을 나타내는 확장 필드다. 실제 Registry 접속 이름과 SAN이 맞아야 하며 CN(Common Name)만 지정한 인증서를 현대 클라이언트에서 사용할 수 있다고 가정하지 않는다.

**복습용 인증서 발급**

다음은 내부 CA 서명 방식의 복습용 구성이다. 원본 명령을 그대로 재현한 것이 아니라 필요한 확장 필드와 개인키 보호 조건을 명시한 예시다. 승인된 별도 실습 디렉터리에서만 실행하며 실제 운영 CA를 생성하거나 변경하는 절차가 아니다.

```bash
umask 077
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -aes-256-cbc -out ca.key
openssl req -new -x509 -key ca.key -sha256 -days 3650 -subj "/CN=Example Lab CA" -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" -out ca.crt
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out server.key
openssl req -new -key server.key -subj "/CN=harbor.example.com" -out server.csr
```

**키 생성 전제**

- CA 개인키는 암호화하여 저장하는 예시이며 암호 입력이 필요하다.
- 서버 개인키는 자동화된 TLS 종료 구성에서 사용할 수 있도록 별도 암호 없이 생성하는 예시이므로 파일 접근 권한과 저장 위치를 엄격히 관리해야 한다.
- 신규 파일을 만드는 작업이므로 기존 CA 또는 서버 키 파일이 없는 전용 디렉터리를 사용한다.

**서버 인증서 확장 필드**

다음은 서버 인증서에 적용할 server-ext.cnf 예시다.

```ini
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature,keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = DNS:harbor.example.com
```

IP 주소로도 접속할 필요가 있다면 검증된 실제 IP를 IP 유형의 SAN으로 추가한다. DNS 이름과 IP는 서로 대체 가능한 값이 아니다. CA 정책에 맞는 신청 내용과 확장 필드를 검토한 후 서명한다.

```bash
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 365 -sha256 -extfile server-ext.cnf -out server.crt
openssl x509 -in server.crt -noout -subject -issuer -dates -ext subjectAltName
openssl verify -CAfile ca.crt -purpose sslserver -verify_hostname harbor.example.com server.crt
```

마지막 두 명령은 발급 결과와 신뢰 체인 및 이름을 확인하는 예시다. 실제 TLS 서버에서 올바른 인증서를 제시하는지 여부는 배포 이후 별도로 확인한다. 원본의 SHA-512 및 RSA 4096비트 예시 대신 복습용 SHA-256 및 RSA 3072비트 구성을 선택했으며 실제 운영 정책의 키 길이와 유효기간 요구를 대신하지 않는다.

| 파일 | 내용 및 취급 |
| --- | --- |
| ca.key | CA 개인키. CA의 승인된 서명 환경에만 보관 |
| ca.crt | 신뢰할 CA 인증서. 검증된 경로로 필요한 클라이언트에 배포 |
| server.csr | 인증서 서명 요청. CA에 전달 가능 |
| server.crt | 서버 인증서. TLS 종료 지점에서 사용 |
| server.key | 서버 개인키. 승인된 TLS 종료 지점에만 보관 |
| client.cert / client.key | mTLS 필요 시 클라이언트에 별도로 발급한 인증서 및 개인키 |

**파일 확장자와 실제 인코딩**

.crt와 .cert는 일반적으로 파일 확장자일 뿐이며 파일 자체의 PEM 또는 DER 인코딩을 확정하지 않는다. 파일 이름만 바꾸어도 인코딩이 변환되는 것은 아니다. OpenSSL의 출력 형식과 이를 읽는 프로그램의 요구사항을 확인해야 한다.

Docker의 certs.d 디렉터리에서는 .crt를 CA 인증서로, .cert를 클라이언트 인증서로 처리한다. 원본은 .cert를 Registry 서버 인증서라고 설명하고 서버 개인키를 Docker 인증서 디렉터리에 복사하도록 안내하지만, 일반적인 HTTPS 서버 인증에는 이 구성을 사용하지 않는다.

> [!WARNING]
> CA 개인키와 서버 개인키를 이미지 사용자가 있는 Docker 호스트에 신뢰 등록 목적으로 배포하지 않는다. 서버 개인키는 Harbor 또는 실제 TLS를 종료하는 승인된 프록시·Ingress 등에만 제공하며, Git 저장소·컨테이너 이미지·CI 로그에 포함하지 않는다. mTLS가 필요하면 클라이언트별 별도 키와 인증서를 관리한다.

공식 문서: [OpenSSL X.509 extensions](https://docs.openssl.org/3.5/man5/x509v3_config/), [OpenSSL verify](https://docs.openssl.org/3.5/man1/openssl-verify/), [Docker certificates](https://docs.docker.com/engine/security/certificates/).

## 37. Docker와 운영체제의 CA 신뢰 설정

내부 CA를 사용하는 Harbor에서는 각 이미지 전송 주체가 해당 Registry의 인증서를 정상적으로 검증할 수 있어야 한다. 단순히 CA 파일을 아무 위치에 복사하는 것만으로 모든 애플리케이션의 신뢰 설정이 끝나는 것은 아니다.

**Docker 전용 신뢰 저장소**

일반적인 rootful Linux Docker Engine은 Registry 주소에 대응하는 certs.d 디렉터리를 지원한다.

| 접속 주소 | Docker 인증서 디렉터리 예시 |
| --- | --- |
| harbor.example.com (기본 HTTPS 포트) | /etc/docker/certs.d/harbor.example.com/ |
| harbor.example.com:8443 | /etc/docker/certs.d/harbor.example.com:8443/ |

Docker 이미지 참조와 로그인에 사용하는 호스트 및 비표준 포트에 맞추어 디렉터리를 구성한다. 기본 443 포트를 생략하여 접근하는 경우에는 디렉터리 이름에도 포트를 생략한다. Rootless Linux나 Docker Desktop 등의 환경에는 플랫폼별 경로와 신뢰 설정 차이가 있으므로 해당 공식 안내를 확인한다.

승인된 CA 인증서를 별도 경로로 확보하고 지문을 확인한 뒤 필요한 Registry에만 신뢰하도록 설정하는 복습용 예시는 다음과 같다.

```bash
openssl x509 -in ca.crt -noout -fingerprint -sha256
sudo install -d -m 0755 /etc/docker/certs.d/harbor.example.com
sudo install -m 0644 ca.crt /etc/docker/certs.d/harbor.example.com/ca.crt
```

지문 출력 자체는 신뢰 여부를 입증하지 않는다. 신뢰 가능한 경로에서 받은 예상 지문과 대조해야 한다. 서버 개인키나 CA 개인키를 위 디렉터리로 복사하지 않는다. 인증서 파일에 기존 항목이 있다면 승인된 갱신인지 확인하고 백업한 뒤 변경한다.

**OS 시스템 신뢰 저장소**

Debian 및 Ubuntu 계열에서는 시스템 신뢰 저장소에 승인된 내부 CA를 등록하는 방법도 있다.

```bash
sudo install -m 0644 ca.crt /usr/local/share/ca-certificates/harbor-lab-ca.crt
sudo update-ca-certificates
```

이 방식은 Registry 전용 설정보다 넓은 시스템 신뢰 범위에 영향을 줄 수 있다. 다른 배포판은 관리 방법이 다를 수 있고 브라우저, Java 애플리케이션 또는 컨테이너 내부의 신뢰 저장소는 호스트 설정과 별개일 수 있다. 일반적인 내부 CA 발급 방식에서는 서버 leaf 인증서를 시스템 CA 목록에 추가할 필요가 없다.

**연결 검증**

복습용 연결 확인 예시는 다음과 같다.

```bash
openssl s_client -connect harbor.example.com:443 -servername harbor.example.com -CAfile ca.crt -verify_hostname harbor.example.com -verify_return_error </dev/null
curl --cacert ca.crt -i https://harbor.example.com/v2/
```

첫 명령은 TLS 서버의 인증서 체인과 이름 검증을 확인하는 데 사용한다. 두 번째 명령은 인증서 검증을 유지한 상태에서 Registry API에 접근한다. 인증 요구에 따른 HTTP 401 응답과 TLS 검증 실패를 구분한다. 401이 곧 로그인 성공이라는 뜻은 아니다.

**실행 노드·런타임별 적용**

Swarm에서는 이미지를 가져오는 각 Docker daemon의 신뢰 조건을 확인한다. Kubernetes에서는 실제 노드의 컨테이너 런타임 및 설정에 따라 별도의 CA 등록이 필요할 수 있다. Docker용 certs.d 설정만으로 containerd 등 모든 런타임이 같은 CA를 사용하는 것은 아니다.

원본의 OS 신뢰 등록 및 Docker 인증서 등록은 강사 자료의 설치 흐름에 해당한다. 이날 실제 Harbor TLS 접속, CA 등록 후 Docker 로그인 성공 또는 모든 노드의 신뢰 설정 검증을 완료했다는 자료는 없다.

공식 문서: [Docker certificate-based authentication](https://docs.docker.com/engine/security/certificates/), [Harbor Configure HTTPS Access](https://goharbor.io/docs/edge/install-config/configure-https/).

![Harbor TLS의 CA 서명, 서버 개인키 보관 위치, 클라이언트 CA 신뢰 및 SAN 검증 경계](../../images/kt-cloud-bootcamp-20260619/harbor-tls-trust-boundaries.svg)

## 38. Docker Compose 기반 Harbor 설치 흐름

강사 자료에는 Harbor v2.2.2 offline installer를 이용한 설치 명령과 harbor.yml 설정이 소개되어 있다. 해당 버전은 당시 학습 자료의 버전이며 현재 신규 설치 권장 버전을 의미하지 않는다. 공식 2.2 계열 설치 문서와 현재 문서를 구분하여 확인했다.

| 단계 | 설치 시 확인할 사항 |
| --- | --- |
| 사전 준비 | 호스트 자원, Docker·Compose 호환 버전, 포트와 DNS |
| 설치 패키지 확보 | 공식 배포 경로, 선정 버전과 제공되는 무결성 증빙 |
| TLS 준비 | 접속 이름과 일치하는 인증서, 개인키 보호 |
| harbor.yml 작성 | HTTPS, 데이터 위치, 인증 정보 등 버전별 설정 |
| 설치 | 해당 버전의 install.sh 및 필요한 스캐너 설치 옵션 |
| 검증 | 서비스 상태, TLS, 웹 접속, 프로젝트 권한과 이미지 전송 |

**설치 설정**

harbor.yml은 설치 패키지의 harbor.yml.tmpl을 복사하여 작성한다. 다음은 핵심 설정의 구조를 보여주는 일부 예시이며 설치 가능한 전체 설정 파일이 아니다.

```yaml
hostname: harbor.example.com
https:
  port: 443
  certificate: /etc/harbor/tls/server.crt
  private_key: /etc/harbor/tls/server.key
data_volume: /data/harbor
```

실제 파일에는 초기 관리자 및 DB 인증 정보 등의 필수값을 승인된 비밀관리 방법으로 제공한다. 원본의 예시 비밀번호는 재사용하지 않는다. 파일 경로와 저장소 구성은 설치 호스트에 맞게 검토하며, 동일 경로를 모든 환경에 그대로 적용하지 않는다.

**설치와 재구성**

원본의 prepare 및 install.sh 명령은 설치 도구의 흐름을 설명한다. 현재 공식 설치 문서에서는 설정 파일을 준비한 뒤 install.sh를 실행하는 절차를 안내하며 기존 배포의 HTTPS 재설정 등에 prepare를 사용할 수 있다. 설치 버전의 절차에 따라 필요한 스크립트를 실행하고 불필요한 중복 실행이나 기존 인스턴스 제거를 피한다. 신규 설치와 기존 환경 재구성은 영향 범위가 다르다.

**설치 후 검증**

설치가 정상적으로 완료되었다는 가정하에 다음과 같은 검증을 계획할 수 있다.

```bash
docker compose ps
docker login harbor.example.com
docker image tag exampleuser/example-app:2222bbbb harbor.example.com/lab/example-app:1
docker image push harbor.example.com/lab/example-app:1
```

이 예시는 lab 프로젝트와 권한 있는 인증 주체, 로컬 이미지, 정상 TLS가 준비되어 있어야 한다. docker login에 서버 URL의 https:// 또는 API 경로를 붙일 필요는 없다. 자동화에서는 관리자 계정 대신 적절한 범위의 Robot Account 등과 보호된 인증 입력을 검토한다.

실제 운영에서는 별도 노드에서 pull을 확인하고 권한이 없는 사용자의 작업이 차단되는지 시험한다. 스캐너가 설치되었다면 DB 갱신 및 실제 스캔 상태도 확인한다. DB와 Registry 저장소 백업 및 복구 시험은 단순 설치 성공과 별도의 검증 항목이다.

> [!NOTE]
> 위 구성과 명령은 강사 자료를 바탕으로 보완한 학습용 설치 흐름이다. v2.2.2 패키지 다운로드, 인증서 생성, Harbor 설치, 로그인 및 이미지 전송을 이날 개인이 직접 수행하여 성공했다는 근거는 없다.

공식 문서: [Harbor 2.2 Installation and Configuration](https://goharbor.io/docs/2.2.0/install-config/), [Configure harbor.yml](https://goharbor.io/docs/edge/install-config/configure-yml-file/), [Run the Installer Script](https://goharbor.io/docs/main/install-config/run-installer-script/).

## 39. Kubernetes Helm 기반 Harbor 설치와 TLS Secret

강사 자료에서는 Docker Compose와 별도로 Kubernetes 환경에 Harbor를 설치하는 방법도 설명했다.

**Helm(헬름)**은 Chart로 정의된 Kubernetes 리소스를 설치하고 Release 단위로 관리하는 도구다.

Harbor Chart는 노출 방식, 외부 접속 URL, 데이터 저장소 및 내부 구성 요소 등의 값을 설정할 수 있다. 실제 Chart 버전에 따라 values 구조와 지원되는 옵션이 달라질 수 있다.

원본에는 원격 설치 스크립트와 Ingress Controller 매니페스트를 바로 실행하는 명령이 있지만, 신규 환경에서는 지원되는 컨트롤러와 버전 및 배포 매니페스트를 확인한 뒤 승인된 절차로 설치한다. 인터넷에서 내려받은 스크립트를 검토하지 않고 셸에 전달하는 방식을 권장하지 않는다.

**1. Chart 저장소와 버전 선택**

다음은 공식 Harbor Chart 저장소를 등록하고 설치 후보 버전을 확인하는 명령이다.

```bash
helm repo add harbor https://helm.goharbor.io
helm repo update
helm search repo harbor/harbor --versions
```

설치할 Chart 버전을 선택한 후 CHART_VERSION에 해당 값을 설정하고 그 버전의 기본값과 호환성을 확인한다.

```bash
helm show values harbor/harbor --version "$CHART_VERSION"
```

**2. 외부 HTTPS 노출 설정**

아래는 현재 조회한 공식 Chart README의 설정 키를 기준으로 외부 HTTPS 노출 부분만 정리한 harbor-values.yaml 예시다. 해당 Chart 버전에 실제로 적용되는지 확인한 후 사용해야 하며 운영용 완성 설정은 아니다.

```yaml
expose:
  type: ingress
  tls:
    enabled: true
    certSource: secret
    secret:
      secretName: harbor-tls
  ingress:
    className: example-ingress
    hosts:
      core: harbor.example.com
externalURL: https://harbor.example.com
persistence:
  enabled: true
```

example-ingress는 설명용 IngressClass 이름이다. 실제 클러스터에서 제공하는 클래스에 맞추어야 한다. 원본의 expose.ingress.tls 및 최상위 tls.existingSecret을 그대로 사용할 수 있다고 가정하지 않는다. 외부 접속 TLS와 Harbor 내부 컴포넌트 사이의 TLS는 별도의 설정이다.

**3. TLS Secret과 Namespace 준비**

**TLS Secret**은 해당 서버 인증서와 이에 대응하는 개인키를 Kubernetes에서 관리하는 방법이다.

- 서버 인증서의 SAN과 Ingress의 접속 이름이 맞아야 한다.
- Secret을 먼저 만들려면 해당 Namespace가 이미 존재해야 한다.

```bash
kubectl config current-context
kubectl get namespace harbor
```

아래 명령은 승인된 실습 클러스터에 harbor Namespace가 없다는 것을 확인한 경우의 생성 예시다. 기존 Namespace나 Secret을 임의로 교체하지 않는다.

```bash
kubectl create namespace harbor
kubectl create secret tls harbor-tls --cert=server.crt --key=server.key -n harbor
```

**인증서와 개인키의 보호 조건**

- 인증서는 PEM 형식이며 필요한 인증서 체인을 포함하도록 구성하고 개인키가 해당 인증서와 일치해야 한다.
- Kubernetes는 TLS Secret의 지정 키 이름을 사용하지만 Secret 자체가 모든 보안 조건을 검증하거나 개인키를 자동으로 안전하게 보호한다는 뜻은 아니다.
- Base64는 암호화가 아니며 Secret 읽기 권한, etcd 저장 암호화, 백업 및 접근 기록을 별도로 관리한다.
- CA 개인키는 이 TLS Secret에 포함하지 않는다.

**4. 설치와 상태 확인**

명령을 실행하기 전에 CHART_VERSION이 실제 선정 버전으로 설정되어 있는지 확인한다. 위 설정 조각만으로 안전한 설치가 완성되는 것은 아니다.

**설치 전 추가 검토 항목**

- Chart가 생성하는 초기 인증 정보
- 내부 DB 및 Redis 구성
- StorageClass, PVC 접근 모드, 이미지 저장소 용량
- Ingress 접근 경로

values 파일이나 Helm 렌더링 결과에는 민감정보가 포함될 수 있으므로 공개하지 않는다. 위 항목은 해당 환경에 맞게 검토한다.

Chart 버전, 비밀값, 저장소 및 리소스 요구사항을 준비한 후 설치하는 예시는 다음과 같다.

```bash
helm install harbor harbor/harbor --version "$CHART_VERSION" --namespace harbor -f harbor-values.yaml
helm status harbor -n harbor
kubectl get pods,svc,ingress,pvc -n harbor
```

| 구분 | Docker Compose | Kubernetes Helm |
| --- | --- | --- |
| 실행 단위 | Docker 호스트의 컨테이너 묶음 | Kubernetes 리소스 및 Helm Release |
| 주요 설정 | harbor.yml | Chart 버전에 맞는 values |
| 외부 TLS 종료 | Harbor 프록시 또는 승인된 외부 프록시 | Ingress 또는 선택한 노출 방식 |
| 서버 키 관리 | 호스트의 보호된 파일 경로 | 승인된 TLS Secret 및 관련 권한 |
| 영속 데이터 | 호스트 경로 또는 외부 저장소 | PVC 또는 지원되는 외부 저장소 |
| 가용성 | 호스트 및 구성 요소 운영 방식에 의존 | 다중 복제와 저장소·DB 등의 실제 설계에 의존 |

**설치와 운영 검증의 차이**

Kubernetes에 설치하거나 PVC를 활성화했다는 이유만으로 고가용성 및 장애 복구가 보장되지는 않는다. Release 상태, Pod readiness, 서비스 연결, 인증서 검증, 이미지 전송, 스캔 및 복구 시험을 구분해야 한다.

Harbor를 CI/CD와 연동할 경우 기존 이미지 이름에 Registry 호스트와 프로젝트 이름을 포함하고 이미지 발행 계정과 배포용 접근 권한을 관리한다. 원본의 Docker Swarm 및 Kubernetes 연동 구조는 개념 예시이며 당시 Helm 설치와 실제 클러스터 이미지 배포가 완료되었다고 기록하지 않는다.

공식 문서: [Harbor Helm Chart](https://github.com/goharbor/harbor-helm/blob/main/README.md), [Helm install](https://docs.helm.sh/docs/v3/helm/helm_install/), [kubectl create secret tls](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_create/kubectl_create_secret_tls/), [Kubernetes Secrets](https://kubernetes.io/docs/concepts/configuration/secret/).

![Harbor의 Compose 기반 설치와 Helm 기반 배포 구조, TLS Secret 및 저장소 전제 비교](../../images/kt-cloud-bootcamp-20260619/harbor-compose-helm-deployment.svg)

## 40. 종합 장애 진단: 실행 주체와 실패 지점 분리

이날의 장애 대응 기록에는 실제로 발생한 오류와 발생 가능한 오류 및 정상 상태가 함께 정리되어 있다. 모두 같은 수준의 장애 발생 증거로 해석하면 안 된다.

| 증상 또는 점검 항목 | 기록의 성격 | 우선 확인할 대상 |
| --- | --- | --- |
| Git push HTTP Basic 인증 거부 | 발생 기록 | GitLab 계정, PAT 유효기간·범위, 저장소 권한 |
| Docker Hub 토큰 파일 Permission denied | 발생 기록 | Runner 실행 계정, 파일 및 상위 경로 권한 |
| 8888 공개 포트 충돌 | 발생 기록 | 기존 서비스의 공개 포트와 Stack 전환 범위 |
| Stack 이미지 변수 치환 문제 | 문제 및 개인 export 해결 기록 | Runner와 원격 셸의 환경변수 |
| 원격 배포 파일 없음 | 가능한 오류 | 복사 결과와 원격 절대경로 |
| REPLICAS 2/3 지속 | 가능한 상태 및 진단 사례 | 현재 Task, 배치 조건, 노드와 이미지 접근 |
| registry 이름 충돌 | 발생 기록 | 기존 컨테이너 상태, 설정 및 저장 데이터 |
| HTTPS client에 HTTP 응답 | 가능한 오류 | 실제 Registry 프로토콜과 신뢰 설정 |
| Registry Web 초기 빈 목록 | 정상 초기 관찰 | 저장된 이미지 유무와 API 연결 |
| tag 대상 이미지 없음 | 가능한 오류 | 선택한 daemon과 정확한 로컬 이미지 참조 |

실제 오류로 기록되었다고 해서 정확한 원시 로그, 최종 조치 순서 및 모든 해결 결과가 보존된 것은 아니다. 반대로 정상 초기 화면을 장애 건수에 포함하지 않는다.

**장애 진단 순서**

1. 작업 실행 위치와 인증 주체를 확인한다. GitLab HTTPS 인증, Runner의 로컬 파일 접근, Registry 인증 및 원격 Docker 권한은 서로 다른 경계다.
2. 이미지 참조와 변수값, 파일 경로를 확인하고 실제 배포 요청이 전달되었는지 살펴본다.
3. Task 상태와 HTTP 응답을 비교한다.

| 진단 계층 | 읽기 중심 확인 예시 |
| --- | --- |
| 소스 및 CI | GitLab Job 상태, 실패 단계, 커밋 식별자 |
| Runner | 실행 사용자, 파일 존재·읽기 가능 여부 |
| 원격 manager | Docker context, Stack 파일 경로, 서비스 목록 |
| Swarm | docker service ps --no-trunc, docker node ls |
| Registry | 컨테이너 상태, TLS 검증, API 및 이미지 참조 |
| 애플리케이션 | 실제 접속 경로, HTTP 상태와 응답 내용 |

**진단 시 주의사항**

- 토큰 내용이나 개인키를 출력하지 않고 파일 메타데이터와 접근 가능 여부를 확인한다.
- 인증 실패를 해결하려고 모든 권한을 부여하거나 TLS 검증을 우회하지 않는다.
- 서비스 삭제 및 daemon 재시작은 읽기 전용 진단과 구분하며, 영향 범위와 복구 방법을 확인한 후 수행한다.

> [!IMPORTANT]
> 정상화 판정은 최초 증상의 해소뿐 아니라 관련 서비스의 정상 상태까지 확인한 뒤 내린다. Pipeline Passed, 복제본 목표 수 도달, 이미지 태그 변경, Registry UI 표시, 웹 응답은 각각 독립적인 검증 지점이다.

## 41. 이날의 학습 결과와 확인하지 못한 범위

6월 19일에는 원격 명령 실행과 Stack 재배포 방식으로 배포 자동화의 범위를 넓혔다. 이어 내부 Registry를 구성하여 이미지 저장 결과를 확인하고 Harbor를 통해 운영형 저장소의 요구사항을 학습했다.

| 학습 항목 | 당시 자료에 남은 근거 | 판단 |
| --- | --- | --- |
| Ansible 원격 명령 | 주간 복습의 master·worker 실행 완료 항목 | 실행 기록 확인 |
| export 방식 | 메인 노트의 개인 성공 서술 | 개인 실습 결과 |
| Stack 재배포 | 메인 노트와 주간 복습 | 성공 기록 확인 |
| 변경 웹 페이지 | TEST PAGE V2 확인 기록 | 당시 관찰 결과 |
| 서비스 복제본 3/3 | 정상 결과 예시 | 실제 최종 출력 미확인 |
| envsubst 전체 CI | 강사 구성 및 이해 기록 | 학습 사례 |
| Portainer | 강사 실행 명령 및 주간 도구 확인 | 개인 설치·로그인 미확인 |
| registry:2 | 메인 노트 및 주간 구성 완료 | 구성 기록 확인 |
| 내부 이미지 push | 메인 노트와 일일 복습 | 성공 기록 확인 |
| Registry Web | 초기 빈 목록 및 push 후 Repository·Tags: 1 표시 | 당시 관찰 기록, 태그 상세 미확인 |
| Harbor와 TLS | 개념 노트 및 주간 이해 항목 | 개념 학습 |
| Compose·Helm 기반 Harbor | 강사 설치 흐름 | 실제 설치 미확인 |

원시 터미널 로그, Job ID, 캡처 원본 및 전체 노드 설정을 다시 확보해 실습을 재현하지는 않았다. 6월 18일의 결과는 이날의 신규 구축 성과와 별개다.

**확인하지 못한 범위**

- 정확한 최종 Stack YAML 및 서비스 이름
- SSH 공개키 등록과 전체 접속 시험
- 모든 worker의 pull 결과
- 무중단 재배포 및 롤백
- 내부 Registry 이미지 digest와 별도 노드 pull
- 저장 데이터 복구 시험
- Harbor 구축과 권한·스캔·TLS 시험

### 별도 팀 프로젝트 학습 범위

같은 날짜의 팀 프로젝트 자료에는 AWS NAT Gateway와 Route Table, Tailscale을 이용한 WAS와 DB 연결, WAS의 Flask 및 systemd 구성에 대한 학습 기록도 있다. 이 자료들은 강의의 Docker Stack 및 Registry 실습과 별도 프로젝트 범위에 속한다.

프로젝트의 최종 구성, 담당 역할, 구현 성과 및 검증 결과는 별도 프로젝트 기록의 범위다. 팀 프로젝트 성과는 개인 강의 실습 결과에 포함하지 않았다.

## 42. 운영 개선 방향과 후속 학습

이번 학습에서 가장 중요하게 확인한 점은 배포 명령의 반복 실행뿐 아니라 실행 환경, 이미지 식별, 인증, 배포 상태와 실제 응답까지 연결해야 한다는 것이다. 내부 Registry도 단순히 이미지를 저장하는 기능에서 운영 정책과 복구 가능성을 고려하는 방향으로 발전해야 한다.

| 후속 학습 | 검증 목표 |
| --- | --- |
| 원격 배포 자동화 | 승인된 Inventory, SSH 호스트 키, 최소 권한 및 호스트별 결과 확인 |
| 배포 파일 관리 | 필수 변수 검증, 렌더링된 manifest 보관, 비밀값 제외 |
| 반복 배포 | 이미지 digest와 서비스 상태 대조, 업데이트 실패 및 롤백 시험 |
| Registry 운영 | 승인된 TLS 및 인증 적용, 별도 노드 pull, 데이터 백업·복원 |
| Harbor | 선정 버전 설치, 프로젝트별 권한 및 자동화 계정 시험 |
| 이미지 보안 | 스캐너 상태·취약점 결과·차단 정책 검증 |
| 관측 및 복구 | Job 및 서비스 오류 기록, 정상화 기준, 복구 시간과 영향 확인 |

**후속 실습 계획**

1. 기존 Swarm 실습을 격리된 환경에서 재현하고 배포 요청부터 실제 서비스 응답까지 증거를 남긴다.
2. 내부 Registry의 TLS와 인증을 구성하고 실제 worker에서 동일한 이미지의 pull을 확인한다.
3. Harbor를 별도 환경에 설치하여 프로젝트별 권한과 이미지 보안 및 백업을 검증한다.

이 순서는 후속 실습 계획이며 이날 완료한 작업 목록이 아니다.

학습 자료에 등장한 Portainer 2.9.1, registry:2, Harbor 2.2.2 및 레거시 Docker 링크 옵션은 당시 기록을 설명하기 위해 유지했다. 현재 공식 문서는 당시 버전의 정확한 동작을 보장하지 않으므로 재현 시 제품 버전과 문서 버전을 일치시켜야 한다. Docker Stack의 레거시 Compose v3 지원과 최신 Compose Specification을 구분하고 Harbor main/edge 및 Chart main의 설정을 특정 릴리스의 고정 계약으로 해석하지 않는다. OpenSSL 3.5와 Helm v3 문서는 해당 버전 기준으로 참고하며 현재 설치한 도구와 호환성을 확인한다.

## 참고자료

본문에서 참조한 공식 문서다(확인일: 2026년 12월 6일). GNU gettext 통합 매뉴얼은 본문을 직접 열지 못해 공식 검색 결과의 envsubst 절을 참고했다. 나머지 공식 문서는 조회 가능한 본문을 참고했다. 실습 환경의 호환성과 명령 실행은 별도로 검증하지 않았다.

- [GitLab Shell executor](https://docs.gitlab.com/runner/executors/shell/)
- [Ansible SSH connection](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/ssh_connection.html)
- [Deploy a stack to a swarm](https://docs.docker.com/engine/swarm/stack-deploy/)
- [GitLab Personal access tokens](https://docs.gitlab.com/user/profile/personal_access_tokens/)
- [GitLab authentication troubleshooting](https://docs.gitlab.com/user/profile/account/two_factor_authentication_troubleshooting/)
- [Docker login](https://docs.docker.com/reference/cli/docker/login/)
- [ansible.builtin.shell](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/shell_module.html)
- [Docker service create](https://docs.docker.com/reference/cli/docker/service/create/)
- [Docker stack deploy](https://docs.docker.com/reference/cli/docker/stack/deploy/)
- [Compose Deploy Specification](https://docs.docker.com/reference/compose-file/deploy/)
- [Overlay network driver](https://docs.docker.com/engine/network/drivers/overlay/)
- [Compose interpolation](https://docs.docker.com/reference/compose-file/interpolation/)
- [GNU gettext utilities — Invoking the envsubst program](https://www.gnu.org/software/gettext/manual/gettext.html)
- [ansible.builtin.copy](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/copy_module.html)
- [Docker service update](https://docs.docker.com/reference/cli/docker/service/update/)
- [Docker service ps](https://docs.docker.com/reference/cli/docker/service/ps/)
- [Install Portainer CE with Docker on Linux](https://docs.portainer.io/start/install-ce/server/docker/linux)
- [Docker Engine security](https://docs.docker.com/engine/security/)
- [Docker volumes](https://docs.docker.com/engine/storage/volumes/)
- [CNCF Distribution — Deploy a registry server](https://distribution.github.io/distribution/about/deploying/)
- [Distribution HTTP API V2](https://distribution.github.io/distribution/spec/api/)
- [Docker legacy container links](https://docs.docker.com/engine/network/links/)
- [dockerd — Insecure registries](https://docs.docker.com/reference/cli/dockerd/)
- [Docker daemon configuration overview](https://docs.docker.com/engine/daemon/)
- [Docker live restore](https://docs.docker.com/engine/daemon/live-restore/)
- [Docker image tag](https://docs.docker.com/reference/cli/docker/image/tag/)
- [Docker image push](https://docs.docker.com/reference/cli/docker/image/push/)
- [Distribution — Configuring a registry](https://distribution.github.io/distribution/about/configuration/)
- [Registry storage driver](https://distribution.github.io/distribution/storage-drivers/)
- [Token Authentication Specification](https://distribution.github.io/distribution/spec/auth/token/)
- [Harbor Create Projects](https://goharbor.io/docs/main/working-with-projects/create-projects/)
- [Harbor Vulnerability Scanning](https://goharbor.io/docs/main/administration/vulnerability-scanning/)
- [Harbor Configure HTTPS Access](https://goharbor.io/docs/edge/install-config/configure-https/)
- [Docker certificate-based authentication](https://docs.docker.com/engine/security/certificates/)
- [OpenSSL X.509 extensions](https://docs.openssl.org/3.5/man5/x509v3_config/)
- [OpenSSL verify](https://docs.openssl.org/3.5/man1/openssl-verify/)
- [Harbor 2.2 Installation and Configuration](https://goharbor.io/docs/2.2.0/install-config/)
- [Configure harbor.yml](https://goharbor.io/docs/edge/install-config/configure-yml-file/)
- [Run the Installer Script](https://goharbor.io/docs/main/install-config/run-installer-script/)
- [Harbor Helm Chart](https://github.com/goharbor/harbor-helm/blob/main/README.md)
- [Helm install](https://docs.helm.sh/docs/v3/helm/helm_install/)
- [kubectl create secret tls](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_create/kubectl_create_secret_tls/)
- [Kubernetes Secrets](https://kubernetes.io/docs/concepts/configuration/secret/)
