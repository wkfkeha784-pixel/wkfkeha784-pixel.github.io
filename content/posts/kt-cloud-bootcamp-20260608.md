---
title: "06.08 - Dockerfile 이미지 빌드, Private Registry 및 컨테이너 네트워크"
date: 2026-12-04
draft: false
record_period: "학습일 2026.06.08"
description: "Docker 데이터 영속화와 웹·DB 실습, Dockerfile과 ONBUILD, Private Registry와 Docker Hub 이미지 배포, 사용자 정의 Bridge Network 학습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 5주차"]
record_type: "daily"
study_date: "2026-06-08"
tags: ["KT Cloud Bootcamp", "Docker", "Dockerfile", "Registry", "Container", "MySQL", "MariaDB", "Network"]
---

지난 시간에는 AWS EC2를 생성한 뒤 Docker Engine을 설치하고 컨테이너의 실행 구조와 이미지 계층을 공부했다. 이번에는 웹 파일과 데이터베이스 데이터를 컨테이너 외부에 보존하고 Dockerfile로 직접 이미지를 제작한 뒤 저장소에 배포하는 흐름을 실습했다. 마지막에는 네트워크를 직접 구성하며 여러 컨테이너를 함께 관리하기 위한 준비를 했다.

당시 실습 결과와 이후 복습용 예제를 구분한다. 실제 계정, 접속 주소, 자원 식별자와 인증정보는 제외했다. 아래 명령은 별도의 격리 실습 환경을 전제로 하며 실제 운영 환경에 그대로 적용하지 않는다. 기술 용어의 한국어 발음은 근사 표기다.

[부트캠프 5주차 학습기록](../kt-cloud-bootcamp-week-05/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. Docker 실행 구조와 이미지의 역할

![Docker 이미지 제작부터 컨테이너 실행까지](../../images/kt-cloud-bootcamp-20260608/image-delivery-flow.svg)

Docker Client(도커 클라이언트)는 사용자의 요청을 Docker Engine에 전달하는 인터페이스다. Daemon(데몬)은 백그라운드에서 요청을 처리하는 프로세스이며, dockerd는 이미지·네트워크·컨테이너 등의 상태를 관리한다. Docker Host는 실행 대상 엔진이 있는 호스트다. 원격 Docker Context를 사용하면 명령을 입력하는 컴퓨터와 실제 실행 호스트가 다를 수 있다.

| 구성 요소 | 역할 | 확인 방법 |
| --- | --- | --- |
| Client | CLI(Command Line Interface, 명령줄 인터페이스) 요청 전달 | docker version |
| Daemon | 이미지·컨테이너·네트워크 관리 | docker info |
| Image | 실행에 필요한 파일과 설정의 묶음 | docker image ls |
| Container | 이미지를 기반으로 생성한 실행 환경 | docker ps -a |
| Registry | 이미지 배포를 위한 저장소 서비스 | 이미지 참조와 API 확인 |

이미지는 읽기 전용 계층을 공유하고 컨테이너는 일반적으로 개별 쓰기 계층을 사용한다. 같은 이미지로 여러 컨테이너를 실행해도 데이터와 설정이 자동으로 동기화되지는 않는다. 이미지 태그는 변경 가능한 참조이므로 재현성이 중요한 배포에서는 검증된 Digest(다이제스트, 내용 기반 식별값)를 관리한다.

Linux 컨테이너는 실행 호스트의 커널을 공유한다. Rocky Linux 사용자 공간이 Ubuntu 호스트에서 실행될 수 있는 이유도 이 구조와 관련된다. 다만 CPU 아키텍처, 커널 기능, 보안 정책, 장치 접근 및 시스템 호출 호환성은 여전히 중요하다. 호스트 종류가 다르더라도 언제나 동일하게 동작하는 것은 아니다.

수업에서 복습한 Bare Metal(베어 메탈, 물리 서버 직접 사용), VM(Virtual Machine, 가상 머신), Container(컨테이너)의 차이를 실행 환경 기준으로 정리하면 다음과 같다.

| 구분 | 실행 구조 | 격리 기준 |
| --- | --- | --- |
| Bare Metal | 물리 서버에 OS와 애플리케이션을 직접 설치 | OS의 프로세스 및 접근 제어 |
| VM | 하이퍼바이저가 가상 하드웨어를 제공하고 게스트 OS가 실행 | VM별 가상 하드웨어와 게스트 커널 |
| Container | 애플리케이션 프로세스가 실행 호스트의 커널을 공유 | 커널의 격리·자원 제어 기능 |

Namespace(네임스페이스)는 프로세스가 볼 수 있는 시스템 자원의 범위를 분리하는 Linux 커널 기능이다. 예를 들어 PID Namespace는 프로세스 ID 공간을, Network Namespace는 네트워크 인터페이스와 경로 등을 분리한다. cgroup(Control Group, 컨트롤 그룹)은 프로세스 그룹의 CPU·메모리 등 자원 사용량을 측정하고 설정에 따라 제한하거나 배분하는 커널 기능이다. 두 기능은 역할이 다르며, 별도로 제한을 설정하지 않으면 모든 자원에 사용량 상한이 자동 적용되는 것은 아니다. 커널 공유로 VM보다 실행 오버헤드가 작아질 수 있지만, 보안 격리 수준과 성능은 실제 구성 및 워크로드에 따라 달라진다.

## 2. OS 컨테이너와 애플리케이션 컨테이너

수업에서는 Rocky Linux 이미지에 접속해 명령을 실행하는 방식과 nginx처럼 특정 서비스를 실행하는 방식을 비교했다. 여기서 OS 컨테이너는 배포판 사용자 공간과 셸 중심으로 사용하는 학습상 구분이며 자체 커널을 부팅하는 VM을 뜻하지 않는다.

![OS 사용자 공간 중심 컨테이너와 애플리케이션 중심 컨테이너](../../images/kt-cloud-bootcamp-20260608/container-purpose.svg)

| 구분 | OS 사용자 공간 중심 | 애플리케이션 중심 |
| --- | --- | --- |
| 대표 이미지 | Rocky Linux | nginx, httpd |
| 주 실행 대상 | 셸·관리 도구 | 웹서버 등 서비스 |
| 사용 목적 | 환경 탐색·명령 실습 | 일관된 서비스 배포 |
| 변경 관리 | 수동 변경이 누적되기 쉬움 | 이미지 재빌드 중심 |
| 종료 조건 | 주 프로세스 종료 | 주 프로세스 종료 |

TTY(티티와이, Teletype)는 터미널 입출력 인터페이스를 가리킨다. Docker의 -t는 가상 터미널을 할당하고 -i는 표준 입력을 열린 상태로 유지한다.

```bash
docker run -it --name study-rocky rockylinux:8 /bin/bash
```

격리 환경에서 실행한 셸이 PID 1(Process ID 1, 컨테이너의 첫 프로세스)이라면 exit로 해당 셸을 종료할 때 컨테이너도 중지된다. 이미 실행 중인 서비스 컨테이너에서 exec로 추가 셸을 실행하면 그 셸만 종료될 수 있다.

| 명령 | 동작 |
| --- | --- |
| docker run | 새 컨테이너 생성 및 실행 |
| docker start | 기존 중지 컨테이너 실행 |
| docker exec | 실행 중인 컨테이너에서 추가 프로세스 실행 |
| docker attach | 주 프로세스 입출력 스트림 연결 |

애플리케이션 컨테이너는 서비스의 역할을 분리하여 독립적으로 배포하기 좋다. 컨테이너당 프로세스를 반드시 하나만 두어야 한다는 뜻은 아니다. 보조 프로세스가 필요하면 종료 신호 전달, 자식 프로세스 회수 및 장애 처리를 설계한다.

## 3. 서비스 실행 옵션과 스케일링

![수직 확장과 수평 확장 비교](../../images/kt-cloud-bootcamp-20260608/scaling-directions.svg)

Scale Up(스케일 업)은 개별 실행 환경의 자원 용량을 늘리는 방식이며 Scale Out(스케일 아웃)은 서비스 실행 단위를 늘리는 방식이다. Scale Down과 Scale In은 각각 용량과 실행 단위 수를 줄이는 방식이다.

| 방식 | 변경 대상 | 고려 사항 |
| --- | --- | --- |
| Scale Up | 개별 CPU·메모리 용량 | 호스트 한계, 재시작 여부 |
| Scale Down | 개별 자원 용량 축소 | 최소 요구량, 부하 |
| Scale Out | 인스턴스·컨테이너 수 증가 | 부하 분산, 상태 공유 |
| Scale In | 실행 단위 수 감소 | 요청 종료, 데이터 보존 |

여러 컨테이너를 생성하는 것만으로 오토스케일링이 구현되지는 않는다. 부하 지표, 배치 정책, 요청 분산 및 축소 조건이 필요하다.

당시 nginx 실습에서는 호스트 8081번 포트를 컨테이너 80번 포트에 연결하고 always 재시작 정책을 지정했다. 아래는 검증한 NGINX_IMAGE 참조를 미리 지정한 복습용 예제다.

```bash
docker run -d --name study-nginx \
  -p 127.0.0.1:8081:80 \
  --restart unless-stopped "$NGINX_IMAGE"

docker ps
docker port study-nginx
curl -fsS http://127.0.0.1:8081/
```

-d는 백그라운드 실행, --name은 이름 지정, -p는 호스트 포트 공개를 뜻한다. 호스트 주소를 생략하면 예상보다 넓게 노출될 수 있으므로 예제에서는 루프백 주소를 사용한다. Docker Engine 28.0.0 미만에는 같은 L2 네트워크에서 localhost에 공개한 포트에 접근할 수 있었던 예외가 있으므로 버전과 실제 노출 범위를 확인한다.

| Restart policy | 의미 |
| --- | --- |
| no | 자동 재시작하지 않음 |
| on-failure | 비정상 종료 코드에 따라 재시작, daemon 재시작 자체로는 컨테이너를 다시 시작하지 않음 |
| always | 종료 시 재시작, 수동 중지 후 daemon 재시작 시 다시 실행 가능 |
| unless-stopped | 수동 중지 상태를 daemon 재시작 후에도 유지 |

always 정책도 사용자가 docker stop을 실행한 직후에는 자동 재시작을 강제하지 않는다. 재시작 정책은 애플리케이션의 준비 상태를 확인하는 Health Check(헬스 체크, 상태 검사)와도 다르다. 반복 재시작은 정상 상태가 아니라 원인 분석이 필요한 증상이다.

## 4. Volume과 Bind Mount를 선택하는 기준

![컨테이너 쓰기 계층과 영속 저장소의 차이](../../images/kt-cloud-bootcamp-20260608/persistence-choice.svg)

Volume(볼륨)은 Docker가 관리하는 저장소이며 Bind Mount(바인드 마운트)는 호스트의 파일 또는 디렉터리를 컨테이너 경로에 연결한다. 컨테이너 쓰기 계층에만 저장된 데이터는 해당 컨테이너를 삭제하면 유지되지 않는다.

| 구분 | 쓰기 계층 | Named Volume | Bind Mount |
| --- | --- | --- | --- |
| 관리 주체 | 컨테이너 | Docker | 호스트 파일시스템 |
| 컨테이너 삭제 후 | 제거 | 별도 삭제 전 유지 | 호스트 파일 유지 |
| 대표 용도 | 임시 실행 데이터 | DB 데이터 | 웹 문서·설정 파일 |
| 이동·복구 | 이미지·설정으로 재생성 | 백업·복원 또는 저장소 이전 | 호스트 경로·파일 관리 |
| 주의점 | 영속 데이터 저장 부적합 | 삭제·권한·백업 검토 | 호스트 경로·쓰기 권한 |

![볼륨 마운트와 바인드 마운트 경로 연결](../../images/kt-cloud-bootcamp-20260608/mount-source-target.svg)

-v의 왼쪽 값이 볼륨 이름인지 호스트 경로인지 구분한다. --mount는 유형과 출발지, 대상 경로를 명시하므로 구성의 의도를 전달하기 좋다.

```text
-v study-db-data:/var/lib/mysql
--mount type=volume,source=study-db-data,target=/var/lib/mysql

-v /srv/study-web:/usr/local/apache2/htdocs:ro
--mount type=bind,source=/srv/study-web,target=/usr/local/apache2/htdocs,readonly
```

Bind Mount를 기존 파일이 있는 경로에 연결하면 이미지 내부 파일이 삭제되는 것이 아니라 마운트에 가려진다. 비어 있는 Named Volume을 이미지 내부 파일이 있는 경로에 연결하면 기본 동작으로 기존 파일이 볼륨에 복사될 수 있다. volume-nocopy 설정과 구분한다.

-v로 존재하지 않는 호스트 디렉터리를 지정하면 디렉터리가 자동 생성될 수 있다. 일반적인 --mount type=bind는 원본 경로가 없으면 오류가 발생해 경로 오타를 발견하기 좋다. 다만 해당 옵션을 지원하는 Docker 버전에서는 bind-create-src를 명시하여 없는 출발지 디렉터리를 생성할 수 있다. 마운트 출발지는 Client가 아니라 Daemon이 실행되는 호스트 기준으로 해석한다.

```bash {class="copy-code"}
docker volume ls
docker volume inspect study-db-data
docker inspect --format '{{json .Mounts}}' study-db
```

> [!WARNING]
> 위 명령은 대상 볼륨과 컨테이너가 존재할 때 사용한다. Mountpoint는 Docker 저장소 구성에 따라 다르므로 /var/lib/docker/volumes를 모든 환경의 고정 경로로 가정하지 않는다. DB 내부 파일을 직접 수정하지 말고 해당 DB의 백업·복원 절차를 사용한다. 영속화는 컨테이너 교체에 대비하는 것이며 디스크 손상이나 실수로 인한 삭제까지 방지하는 백업과는 다르다.

## 5. WordPress와 MySQL: 데이터와 웹 파일을 분리하기

![6월 8일 WordPress와 MySQL의 저장소 및 포트 연결](../../images/kt-cloud-bootcamp-20260608/wordpress-storage.svg)

6월 5일에는 WordPress 설치 화면이 표시되는 것을 확인했다. 6월 8일에는 MySQL 데이터를 Named Volume에 저장하고 WordPress 웹 파일을 호스트 디렉터리에 Bind Mount하여 관리자 대시보드 접속까지 확인했다는 기록이 있다.

| 항목 | 당시 실습 기록 |
| --- | --- |
| DB 이미지 | mysql:5.7 |
| DB 데이터 경로 | /var/lib/mysql |
| DB 저장소 | Named Volume |
| DB 포트 공개 | 하지 않음 |
| 웹 이미지 | wordpress:latest에 해당하는 태그 생략 방식 |
| 웹 파일 경로 | /var/www/html |
| 웹 저장소 | Bind Mount |
| 웹 포트 | 호스트 8888 → 컨테이너 80 |
| 내부 연결 | 기본 Bridge의 legacy --link |
| 확인 결과 | 설치 화면 및 관리자 대시보드 |

> [!WARNING]
> 당시 버전과 설정은 학습 이력을 보여주는 것이며 현재 운영에 권장하는 기준이 아니다. MySQL 5.7 대신 지원 상태가 확인된 이미지 버전을 사용하고 기존 데이터의 업그레이드 경로와 백업·복원을 별도 검토한다. 최신 이미지가 기존 볼륨과 자동으로 호환된다고 가정하지 않는다.

DB 컨테이너에 포트를 공개하지 않아도 동일 네트워크에서 웹 애플리케이션이 내부 DB 포트로 접근할 수 있다. 포트를 공개하지 않는 것만으로 모든 호스트 접근과 외부 접근이 차단된다고 단정하지 않는다. 네트워크 범위, DB 인증, 호스트 접근 제어를 함께 적용한다.

당시 --link를 이용했고 웹 컨테이너의 /etc/hosts에서 DB 컨테이너 정보가 등록된 것을 확인했다. 이는 해당 환경에서 관찰한 결과다. 기본 Bridge의 legacy link는 권장되지 않는 기능이며 새 구성에서는 사용자 정의 Bridge의 이름 해석을 이용한다. legacy link 환경변수 지원의 폐기 일정과 링크 기능 자체의 제거 일정은 구분한다.

아래는 새 전용 실습 환경의 예시다. 검증된 MYSQL_IMAGE 및 WORDPRESS_IMAGE 참조, root용과 애플리케이션용 비밀 파일 절대경로 WP_ROOT_SECRET·WP_APP_SECRET, 웹 파일을 담을 전용 호스트 절대경로 WP_FILES_DIR을 준비한다. 파일은 필요한 실행 사용자에게만 읽기를 허용하고 저장소에 포함하지 않는다. 기존 자원과 이름·경로 충돌이 없고 새 볼륨을 사용하는지 확인한다.

```bash
docker network create study-wp-net
docker volume create study-db-data

docker run -d --name study-db \
  --network study-wp-net \
  --mount type=volume,src=study-db-data,dst=/var/lib/mysql \
  --mount "type=bind,src=$WP_ROOT_SECRET,dst=/run/secrets/db-root,readonly" \
  --mount "type=bind,src=$WP_APP_SECRET,dst=/run/secrets/db-app,readonly" \
  -e MYSQL_ROOT_PASSWORD_FILE=/run/secrets/db-root \
  -e MYSQL_DATABASE=wordpress \
  -e MYSQL_USER=wp_app \
  -e MYSQL_PASSWORD_FILE=/run/secrets/db-app \
  "$MYSQL_IMAGE"
```

초기화 환경변수는 공식 이미지의 규칙을 따른다. 이미 초기화된 DB에서 변수를 변경한다고 기존 계정과 데이터베이스가 자동 변경되는 것은 아니다. DB가 준비된 뒤 웹을 실행한다.

```bash
docker logs --tail 50 study-db
docker exec -it study-db mysql -u wp_app -p -D wordpress -e 'SELECT 1;'
```

```bash
docker run -d --name study-wp \
  --network study-wp-net \
  -p 127.0.0.1:8888:80 \
  --mount "type=bind,src=$WP_FILES_DIR,dst=/var/www/html" \
  --mount "type=bind,src=$WP_APP_SECRET,dst=/run/secrets/db-app,readonly" \
  -e WORDPRESS_DB_HOST=study-db:3306 \
  -e WORDPRESS_DB_USER=wp_app \
  -e WORDPRESS_DB_PASSWORD_FILE=/run/secrets/db-app \
  -e WORDPRESS_DB_NAME=wordpress \
  "$WORDPRESS_IMAGE"
```

WordPress Apache 계열 공식 이미지의 초기화에는 웹 경로 쓰기가 필요할 수 있으므로 이 Bind Mount를 무조건 읽기 전용으로 바꾸지 않는다. 이미지별 실행 사용자와 파일 초기화 방식을 확인한다. 비밀번호를 환경변수에 직접 넣으면 셸 기록이나 inspect 출력에 나타날 수 있다. _FILE 방식도 호스트 파일 권한과 컨테이너 접근 권한을 관리해야 한다.

## 6. httpd와 MariaDB: 요구사항을 실행 옵션으로 변환

![httpd 웹 파일과 MariaDB 데이터의 저장 구조 비교](../../images/kt-cloud-bootcamp-20260608/web-db-quiz.svg)

오전 퀴즈에서는 httpd로 HELLO DOCKER 페이지를 제공하고 MariaDB에서 mytestdb를 생성했다. 웹은 호스트 디렉터리를 마운트했고 DB는 Named Volume을 연결했다. 두 서비스는 각각 호스트 8001번과 33061번 포트로 접근했다는 기록이 있다.

| 요구사항 | 실행 구성 |
| --- | --- |
| httpd 웹 문서 | /usr/local/apache2/htdocs |
| 웹 포트 | 8001 → 80 |
| 웹 파일 저장 | Bind Mount |
| MariaDB 이미지 | 당시 mariadb:10.3 |
| DB 포트 | 33061 → 3306 |
| DB 저장 경로 | /var/lib/mysql |
| DB 저장 방식 | Named Volume |
| 초기 DB 이름 | mytestdb |

웹 루트는 애플리케이션과 이미지에 따라 다르다. Ubuntu 패키지 기반 Apache와 공식 httpd 이미지의 DocumentRoot가 같다고 가정하지 않는다. 공식 이미지 설명 및 실제 설정을 확인한다.

```bash
# HTTPD_IMAGE: 검증한 공식 httpd 이미지 참조
docker run --rm "$HTTPD_IMAGE" \
  cat /usr/local/apache2/conf/httpd.conf | grep DocumentRoot
```

```bash
# WEB_DIR: 신규 전용 호스트 절대경로
mkdir -p "$WEB_DIR"
printf '%s\n' 'HELLO DOCKER' > "$WEB_DIR/index.html"

docker run -d --name study-httpd \
  -p 127.0.0.1:8001:80 \
  --mount "type=bind,src=$WEB_DIR,dst=/usr/local/apache2/htdocs,readonly" \
  "$HTTPD_IMAGE"

curl -fsS http://127.0.0.1:8001/
```

기존 index.html이 없는 새 디렉터리에서만 위 예제를 실행한다. 실습용 웹 문서처럼 파일 읽기만 필요한 경우 읽기 전용 마운트를 우선 검토한다.

MariaDB 10.3은 당시 실습 이미지다. 복습 예제에서는 지원 상태 및 초기화 방식이 검증된 MARIADB_IMAGE와 신규 전용 볼륨을 사용한다. DB_ROOT_SECRET 및 DB_APP_SECRET은 사전에 준비한 호스트 절대 파일 경로다.

```bash
docker volume create study-maria-data
docker run -d --name study-maria \
  -p 127.0.0.1:33061:3306 \
  --mount type=volume,src=study-maria-data,dst=/var/lib/mysql \
  --mount "type=bind,src=$DB_ROOT_SECRET,dst=/run/secrets/db-root,readonly" \
  --mount "type=bind,src=$DB_APP_SECRET,dst=/run/secrets/db-app,readonly" \
  -e MARIADB_ROOT_PASSWORD_FILE=/run/secrets/db-root \
  -e MARIADB_DATABASE=mytestdb \
  -e MARIADB_USER=study_app \
  -e MARIADB_PASSWORD_FILE=/run/secrets/db-app \
  "$MARIADB_IMAGE"
```

DB 초기화 옵션은 요구사항에 맞게 선택한다. root 관리 계정과 애플리케이션 계정을 분리한다. 이미 데이터가 있는 볼륨에서는 초기화 변수 변경만으로 기존 계정과 데이터베이스를 변경할 수 없다. 자동 업그레이드 등 별도 기능은 이미지별 문서를 확인한다.

원본에서는 HeidiSQL로 호스트의 공개 포트에 연결하여 mytestdb가 표시되는 것을 확인했다. 복습용 루프백 바인딩은 Docker 호스트 로컬에서의 접근을 전제로 한다. 다른 컴퓨터에서 접속해야 한다면 승인된 SSH 터널이나 제한된 네트워크 접근 정책을 검토한다.

## 7. 상태 확인과 오류 분석

![컨테이너에서 서비스까지의 장애 확인 흐름](../../images/kt-cloud-bootcamp-20260608/container-check-flow.svg)

컨테이너가 Up 상태라고 해서 서비스까지 정상이라는 의미는 아니다. 컨테이너 상태, 프로세스, 포트, 네트워크, 애플리케이션 응답을 단계적으로 확인한다.

```bash
docker ps -a
docker inspect --format '{{.State.Status}} {{.State.ExitCode}} {{.State.Restarting}}' study-db
docker logs --tail 50 study-db
docker inspect --format '{{json .Mounts}}' study-db
docker network inspect study-wp-net
docker port study-wp
curl -sS -o /dev/null -w '%{http_code}\n' \
  http://127.0.0.1:8888/wp-admin/install.php
```

| 증상 | 확인 범위 | 조치 판단 |
| --- | --- | --- |
| Restarting (1) | 종료 코드, 초기화 로그, 데이터 권한 | 원인 확인 후 변경 |
| 컨테이너 이름 중복 | docker ps -a, 기존 컨테이너 목적 | 사용 중인 자원인지 판단 |
| 웹 페이지 불일치 | 웹 루트, 마운트 대상, 파일 내용 | 설정과 경로 수정 |
| DB 연결 실패 | 준비 상태, 이름 해석, DB 포트 및 권한 | 내부 연결부터 검증 |
| 데이터 사라짐 | 볼륨 이름, Mounts, 기존 데이터 경로 | 삭제 전 백업·복구 검토 |

Restarting (1)은 오류 종료 후 재시작 중이라는 상태를 설명하는 예다. 원본에서 이 상태의 의미를 학습했으나 구체적인 실패 원인을 로그 없이 확정하지 않는다. 전체 컨테이너를 한 번에 강제 삭제하는 명령은 공개 복습 절차의 기본값으로 사용하지 않는다.

> [!NOTE]
> 관리자 대시보드, 웹 페이지 및 DB 목록 확인은 당시 기록상 관찰한 결과다. 컨테이너 삭제 후 데이터 복원, DB 트랜잭션 검증, 장애 복구 및 운영 보안 검증까지 완료했다는 의미는 아니다. 위 보완 예제는 실제 재실행하지 않았다.

## 8. Dockerfile과 Build Context

![Dockerfile에서 이미지와 컨테이너가 만들어지는 과정](../../images/kt-cloud-bootcamp-20260608/dockerfile-build-flow.svg)

Dockerfile(도커파일)은 이미지를 구성하는 명령과 실행 설정을 기록한 텍스트 파일이다. 수동으로 컨테이너에 접속해 파일을 수정하는 대신 빌드 절차를 기록하면 동일한 소스와 빌드 조건에서 이미지를 다시 제작하고 검토하기 쉬워진다. Dockerfile을 작성했다는 사실만으로 결과가 항상 동일해지는 것은 아니다. 베이스 이미지, 패키지 저장소, 의존성 버전 및 빌드 플랫폼도 결과에 영향을 준다.

Build Context(빌드 컨텍스트)는 빌더가 파일을 참조할 수 있는 입력 범위다. 다음 명령에서 마지막 점은 현재 디렉터리를 로컬 컨텍스트로 선택한다는 의미다. -t는 결과 이미지에 이름과 태그를 지정한다. -f로 Dockerfile 위치를 변경하더라도 컨텍스트가 자동으로 그 파일의 디렉터리로 바뀌지는 않는다.

```bash
docker build -t study-nginx:0.1 .
```

빌드 전에 불필요한 파일과 비밀정보가 컨텍스트에 포함되지 않는지 확인한다. 다음은 전용 실습 디렉터리의 구성 예시다.

```text
study-nginx/
├── Dockerfile
├── .dockerignore
└── index.html
```

```text
# .dockerignore
.git
.env
*.pem
*.key
secrets/
```

.dockerignore는 빌더에 전달할 컨텍스트에서 파일을 제외한다. 위 패턴만으로 모든 비밀정보가 자동 검출되는 것은 아니다. 필요한 파일이 제외되면 COPY나 ADD가 실패할 수도 있다. 비밀정보는 애초에 실습 디렉터리 밖에서 관리하고 빌드 중 인증이 필요한 경우에는 BuildKit의 secret mount를 검토한다.

| 구분 | 의미 |
| --- | --- |
| Dockerfile | 이미지 빌드 지시사항 |
| Build Context | 빌드에 사용 가능한 입력 파일 범위 |
| Base Image | FROM으로 지정하는 시작 이미지 |
| Build Cache | 변경되지 않은 빌드 결과를 재사용하는 기능 |
| Image Tag | 이미지에 붙이는 이름과 버전 표지 |

캐시를 이용하면 반복 빌드에서 불필요한 작업을 줄일 수 있다. 하지만 캐시 적중은 결과 이미지의 보안 상태나 최신성을 보장하지 않는다. --no-cache는 빌드 캐시를 사용하지 않는 옵션이고 --pull은 참조 이미지의 최신 정보를 확인하도록 요청하는 옵션이다. 고정한 Digest를 변경하지 않으면 새 버전으로 자동 전환되지 않는다.

## 9. 첫 커스텀 nginx 이미지 만들기

![웹 파일의 Bind Mount 방식과 이미지에 포함하는 방식](../../images/kt-cloud-bootcamp-20260608/bind-vs-image.svg)

원본에는 nginx 이미지를 기반으로 index.html을 추가하고 mynginx:0.1이라는 이미지를 제작한 기록이 있다. 해당 컨테이너에 접속하여 브라우저에 HELLO DOCKER가 표시되는 것을 확인했다. 당시 Dockerfile은 FROM nginx와 ADD index.html /usr/share/nginx/html/index.html로 구성했다. 태그를 생략한 베이스 이미지와 ADD 사용은 당시 실습 조건이다.

다음은 전용 디렉터리에서 검증된 nginx 이미지 참조를 사용해 재현하도록 보완한 예시다. 기존 파일을 덮어쓰지 않는 새 디렉터리에서 실행하고 NGINX_IMAGE에 지원 상태와 플랫폼을 확인한 이미지 참조를 지정한다. 가능한 경우 Digest로 고정한다.

```dockerfile
ARG NGINX_IMAGE
FROM ${NGINX_IMAGE}
COPY index.html /usr/share/nginx/html/index.html
```

```bash
printf '%s\n' 'HELLO DOCKER' > index.html
docker build --build-arg NGINX_IMAGE="$NGINX_IMAGE" \
  -t study-nginx:0.1 .
docker image inspect study-nginx:0.1 --format '{{.Id}}'

docker run -d --name study-nginx-build \
  -p 127.0.0.1:8001:80 study-nginx:0.1
curl -fsS http://127.0.0.1:8001/
```

8001번 포트와 컨테이너 이름이 이미 사용 중인지 먼저 확인한다. 6절의 httpd 실습을 같은 호스트에서 실행하고 있다면 포트가 충돌할 수 있다. 기존 서비스를 임의로 중지하지 않고 다른 승인된 포트를 사용하거나 실습 범위를 분리한다.

| 구분 | Bind Mount | Dockerfile로 이미지 제작 |
| --- | --- | --- |
| 파일 제공 시점 | 컨테이너 생성·실행 | 이미지 빌드 |
| 호스트 파일 수정 | 컨테이너에서 반영 가능 | 이미지 재빌드 필요 |
| 배포 단위 | 이미지와 호스트 파일·설정 | 웹 파일을 포함한 이미지 |
| 활용 | 개발, 설정 파일 연결 | 버전별 배포 및 재현 |

웹 파일을 이미지에 넣더라도 데이터베이스처럼 실행 중 변경되는 데이터까지 이미지에 포함할 필요는 없다. 이미지와 영속 데이터는 다른 수명주기로 관리한다.

COPY는 일반적인 파일 복사에 적합하다. ADD는 로컬 tar 아카이브의 자동 압축 해제, URL 등 추가 기능을 지원한다. 단순 복사에는 COPY를 우선 사용하고, 아카이브를 자동으로 풀어야 할 때는 ADD의 정확한 처리 조건을 확인한다. 원격 파일은 출처와 무결성을 확인하지 않은 채 이미지에 포함하지 않는다.

## 10. Dockerfile 명령과 적용 시점

![이미지 빌드 단계와 컨테이너 실행 단계의 구분](../../images/kt-cloud-bootcamp-20260608/instruction-timing.svg)

Dockerfile의 명령은 파일시스템을 구성하는 작업과 실행 설정을 기록하는 작업으로 나뉜다. 모든 명령이 개별적인 파일시스템 계층을 추가하는 것은 아니다.

| 명령 | 역할 |
| --- | --- |
| FROM | 빌드 단계의 베이스 이미지 선택 |
| RUN | 이미지 빌드 중 명령 실행 |
| COPY | 컨텍스트 등의 파일 복사 |
| ADD | 복사 및 지원되는 추가 가져오기·압축 해제 |
| WORKDIR | 이후 명령의 작업 디렉터리 지정 |
| USER | 이후 RUN 및 컨테이너 실행 사용자 설정 |
| ARG | 빌드 시점 변수 정의 |
| ENV | 이미지에 환경변수 설정 |
| EXPOSE | 컨테이너 서비스 포트에 관한 메타데이터 |
| VOLUME | 마운트 지점 선언 |
| CMD | 컨테이너 기본 실행 명령 또는 인자 |
| ENTRYPOINT | 컨테이너의 기본 실행 프로그램 지정 |
| ONBUILD | 해당 이미지를 베이스로 사용한 후속 빌드에서 트리거 실행 |

RUN은 빌드 중에 패키지 설치나 파일 생성 등의 작업을 수행한다. RUN으로 서버 프로세스를 실행한다고 해서 컨테이너가 시작할 때 해당 프로세스가 자동으로 실행되는 것은 아니다. CMD와 ENTRYPOINT는 이미지의 실행 설정에 기록되고 컨테이너 시작 시 사용된다.

EXPOSE 80은 호스트의 80번 포트를 개방하는 명령이 아니다. 실행 시 필요한 경우 -p로 공개 포트를 지정한다. VOLUME도 특정 호스트 디렉터리나 Named Volume 이름을 지정하는 수단은 아니다. 저장소 연결은 실행 환경에서 명시하는 것이 관리에 유리하다.

ARG와 ENV는 비밀정보 보관 기능이 아니다. 값이 이미지 설정이나 빌드 이력, 로그 등에 남을 수 있으므로 암호와 토큰을 넣지 않는다. WORKDIR는 절대 경로를 사용해 베이스 이미지의 작업 디렉터리 변화에 따른 혼동을 줄인다. USER를 설정할 때는 서비스의 파일 쓰기 권한과 포트 사용 조건을 함께 확인한다.

## 11. CMD, ENTRYPOINT와 주 프로세스

![CMD와 ENTRYPOINT에 실행 인자가 결합되는 방식](../../images/kt-cloud-bootcamp-20260608/cmd-entrypoint.svg)

CMD는 기본 실행 명령이나 기본 인자를 지정한다. Exec Form(이그젝 폼, JSON 배열로 명령과 인자를 구분하는 형식)의 ENTRYPOINT와 함께 사용하면 CMD에 기본 인자를 둘 수 있다. docker run에서 이미지 이름 뒤에 인자를 지정하면 CMD의 기본값을 대체한다. ENTRYPOINT 자체도 --entrypoint 옵션으로 변경할 수 있다.

다음은 원본에서 학습한 top 명령의 예를 일반화한 Dockerfile 일부다. top이 설치된 베이스 이미지에서만 사용한다.

```dockerfile
ENTRYPOINT ["top"]
CMD ["-d", "10"]
```

| 실행 방식 | 실행 명령 |
| --- | --- |
| docker run -it study-top | top -d 10 |
| docker run -it study-top -d 2 | top -d 2 |
| docker run --entrypoint /bin/sh -it study-top | /bin/sh |

한 빌드 단계에서 CMD 또는 ENTRYPOINT를 여러 번 작성하면 각각 마지막 설정이 적용된다. 베이스 이미지에서 상속된 CMD는 새 ENTRYPOINT를 지정하면 초기화될 수 있으므로 필요한 기본 인자를 다시 명시한다. Shell Form의 ENTRYPOINT는 위 Exec Form 조합과 인자 처리 방식이 다르다.

![Shell Form과 Exec Form의 프로세스 및 종료 신호 차이](../../images/kt-cloud-bootcamp-20260608/process-signal.svg)

```dockerfile
# 당시 학습한 Shell Form
CMD httpd -D FOREGROUND
```

```dockerfile
# 복습용 Exec Form
CMD ["httpd", "-D", "FOREGROUND"]
```

Linux의 일반적인 Shell Form은 셸을 통해 명령을 실행한다. Exec Form은 별도 셸을 자동 실행하지 않으므로 셸의 변수 확장, 파이프 및 리다이렉션도 자동 적용되지 않는다. Exec Form은 서비스 프로세스에 종료 신호를 전달하는 구조를 명확하게 만드는 데 유리하다. 단, 이미지가 사용하는 ENTRYPOINT 스크립트와 애플리케이션의 신호 처리 방식에 따라 실제 동작을 확인해야 한다.

초기화 작업이 필요한 경우 여러 CMD를 나열하지 않고 전용 시작 스크립트를 사용한다. 다음은 초기화 검증을 마친 뒤 주 프로세스로 전환하는 개념 예시다. 실행 파일과 설정 경로는 사용 이미지에 맞추어야 한다.

```bash
#!/bin/sh
set -eu
httpd -t
exec httpd -D FOREGROUND
```

exec는 셸 프로세스를 실제 서비스 프로세스로 교체한다. FOREGROUND(포어그라운드)는 프로세스가 백그라운드 데몬으로 분리되지 않고 실행을 유지하도록 하는 설정이다. nginx에서는 daemon off 설정이 이에 해당한다. 주 프로세스 종료 시 컨테이너가 중지되므로 서비스가 스스로 백그라운드로 분리되지 않는지 확인한다.

수업에서는 nginx 이미지 설정을 inspect하여 ExposedPorts, Entrypoint 및 Cmd를 확인했다. 당시 기록에는 /docker-entrypoint.sh와 nginx -g "daemon off;"가 포함되어 있다. 실제 이미지 버전별로 다음과 같이 조회하며, 모든 이미지에 같은 값이 설정되었다고 가정하지 않는다.

```bash
docker image inspect "$NGINX_IMAGE" \
  --format '{{json .Config.Entrypoint}} {{json .Config.Cmd}}'
docker image inspect "$NGINX_IMAGE" \
  --format '{{json .Config.ExposedPorts}}'
```

docker stop의 종료 신호와 대기 시간은 이미지·컨테이너 설정에 따라 달라진다. 서비스가 정상 종료하는지, 데이터 기록이 완료되는지, 필요한 경우 자식 프로세스가 회수되는지 별도로 검증한다. 위 예제는 원리 설명을 위한 보완 코드이며 실제 재빌드·실행 검증은 하지 않았다.

## 12. ONBUILD: 다음 이미지 빌드에 적용할 작업 예약

![부모 이미지의 ONBUILD 등록과 자식 이미지의 트리거 실행](../../images/kt-cloud-bootcamp-20260608/onbuild-trigger.svg)

ONBUILD(온빌드)는 현재 이미지를 빌드할 때 즉시 실행할 작업이 아니라 해당 이미지를 베이스로 사용하는 후속 빌드에 적용할 작업을 등록한다. 공통 빌드 환경을 관리하는 사람과 애플리케이션 파일을 공급하는 사람이 다른 경우에 활용할 수 있다.

수업에서는 manager와 member 디렉터리를 구분했다. manager는 Rocky Linux 8 기반의 httpd 환경을 준비하고, member는 index.html·shop.html·blog.html 파일을 tar 아카이브로 묶어 자식 이미지를 제작했다. 두 디렉터리는 각각 독립적인 빌드 컨텍스트였다.

당시 부모 Dockerfile은 다음과 같았다. 이미지 버전과 Shell Form CMD는 당시 학습 기록이며 아래 13절의 보완 예제와 구분한다.

```dockerfile
FROM rockylinux:8
RUN dnf -y install httpd
EXPOSE 80
ONBUILD ADD web.tar /var/www/html
CMD httpd -D FOREGROUND
```

| 구분 | 부모 이미지 빌드 | 자식 이미지 빌드 | 컨테이너 시작 |
| --- | --- | --- | --- |
| RUN dnf | 패키지 설치 | 부모의 결과 상속 | 다시 설치하지 않음 |
| ONBUILD ADD | 트리거 등록 | 자식 컨텍스트의 파일 추가 | 실행하지 않음 |
| CMD | 기본 실행 설정 기록 | 설정 상속 가능 | 기본 서비스 실행 |

부모 이미지를 만드는 단계에서는 web.tar가 필요하지 않다. 후속 Dockerfile이 해당 이미지를 FROM으로 지정하면 등록된 작업이 그 FROM을 처리하는 과정에서 순서대로 실행된다. 자식 빌드의 컨텍스트에 web.tar가 없으면 빌드가 실패한다. 일반적인 빌드에서는 성공적으로 소비된 트리거가 자식 이미지에서 제거되므로 손자 이미지에서도 자동으로 같은 작업이 반복되지는 않는다.

Docker 공식 문서(2026년 12월 4일 확인)는 이 트리거의 실행 시점과 소멸 규칙을 설명한다. 로컬 tar 아카이브를 ADD하면 지원되는 형식의 아카이브 내용이 대상 경로에 풀린다. 파일 이름의 확장자만으로 압축 해제 여부를 결정하지 않는다. COPY web.tar는 일반적으로 아카이브 파일 자체를 복사하며 같은 의미가 아니다.

당시 부모 이미지 빌드에는 JSONArgsRecommended 경고가 표시되었다. 이 경고는 Shell Form CMD보다 JSON 배열 형식을 검토하라는 빌드 검사 결과다. 경고 자체를 패키지 설치 실패나 ONBUILD 트리거 실패와 혼동하지 않는다.

## 13. ONBUILD 부모·자식 이미지 제작과 웹페이지 확인

![공통 httpd 이미지와 애플리케이션 아카이브를 분리하는 빌드 구조](../../images/kt-cloud-bootcamp-20260608/onbuild-web-pipeline.svg)

다음은 당시 실습을 재현하기 위한 보완 예시다. 기존 파일이 없는 별도의 작업 디렉터리에서 실행한다. BASE_IMAGE에는 지원 상태, CPU 아키텍처 및 패키지 저장소 접근성을 확인한 Rocky Linux 이미지 참조를 사전에 지정한다. 베이스 이미지를 고정하더라도 dnf 저장소의 패키지가 바뀔 수 있으므로 패키지 버전까지 고정하지 않은 예제를 완전한 재현 빌드로 부르지 않는다.

```text
onbuild-lab/
├── manager/
│   └── Dockerfile
└── member/
    ├── Dockerfile
    ├── index.html
    ├── shop.html
    ├── blog.html
    └── web.tar
```

manager/Dockerfile:

```dockerfile
ARG BASE_IMAGE
FROM ${BASE_IMAGE}
RUN dnf -y install httpd && dnf clean all
EXPOSE 80
ONBUILD ADD web.tar /var/www/html/
CMD ["httpd", "-D", "FOREGROUND"]
```

부모 이미지 빌드 명령은 onbuild-lab 디렉터리를 기준으로 실행한다. 로컬에 결과를 적재하는 Docker 빌더를 전제로 한다.

```bash
docker build --build-arg BASE_IMAGE="$BASE_IMAGE" \
  -t study-web:base ./manager
docker image inspect study-web:base --format '{{json .Config.OnBuild}}'
```

부모 이미지의 설정에서 예약된 작업을 확인할 수 있다. 이 시점에는 member 디렉터리의 웹 문서를 부모 이미지에 직접 넣지 않았다. 다음은 새 member 디렉터리에 세 페이지를 만들고 필요한 파일만 아카이브에 담는 예시다.

```bash
printf '%s\n' '<h1>INDEX</h1>' > member/index.html
printf '%s\n' '<h1>SHOP</h1>' > member/shop.html
printf '%s\n' '<h1>BLOG</h1>' > member/blog.html
tar -C member -cf member/web.tar index.html shop.html blog.html
tar -tf member/web.tar
```

아카이브의 출처와 파일 목록을 검토하고 불필요한 인증정보나 절대경로, 위험한 링크가 들어가지 않게 한다. 신뢰하지 않는 외부 아카이브를 자동으로 풀도록 구성하지 않는다.

member/Dockerfile:

```dockerfile
FROM study-web:base
```

```bash
docker build -t study-web:dev1 ./member
docker image inspect study-web:dev1 --format '{{json .Config.OnBuild}}'
```

이 예시의 부모 이미지에는 ONBUILD ADD가 등록되어 있으므로 member Dockerfile에 같은 ADD를 다시 작성할 필요가 없다. 로컬 이미지가 보이지 않는 별도 BuildKit 빌더를 사용한다면 부모 이미지를 빌더가 접근할 수 있는 승인된 저장소에 배치하거나 빌더 구성을 검토해야 한다.

기존 컨테이너와 호스트 포트 사용 여부를 확인한 후, Docker 호스트 로컬에서 다음과 같이 웹 요청을 검증할 수 있다.

```bash
docker run -d --name study-onbuild-web \
  -p 127.0.0.1:8002:80 study-web:dev1

docker exec study-onbuild-web ls -l /var/www/html
for page in index.html shop.html blog.html; do
  curl -fsS "http://127.0.0.1:8002/$page" || exit 1
done
```

| 점검 대상 | 기대 결과 |
| --- | --- |
| 부모 이미지 | ONBUILD 트리거 등록 |
| 자식 컨텍스트 | web.tar와 Dockerfile 존재 |
| 자식 이미지 | 아카이브 내 웹 파일 포함, 소비된 트리거 제거 |
| 실행 컨테이너 | httpd 주 프로세스 실행 유지 |
| HTTP 요청 | index.html·shop.html·blog.html 응답 |

원본에서는 web:base와 web:dev1 이미지를 빌드한 후 web:dev1 기반 컨테이너를 호스트 8002번 포트에 연결하고 브라우저에서 세 페이지를 확인했다. 이는 당시 기록에서 확인한 결과다. 위 보완 예제를 지금 다시 실행하거나 응답 본문을 직접 검사한 것은 아니다.

| 실패 증상 | 확인 사항 |
| --- | --- |
| 부모 이미지 빌드 실패 | 베이스 이미지, 패키지 저장소, 네트워크 |
| 자식 이미지 빌드 중 web.tar 누락 | member 컨텍스트 경로와 .dockerignore |
| 부모 이미지 pull 오류 | 빌더의 로컬 이미지 접근 여부와 이미지 참조 |
| 컨테이너 즉시 종료 | docker ps -a, logs, httpd 실행 설정 |
| 웹페이지 404 | 아카이브 내부 경로, 실제 DocumentRoot |
| 포트 충돌 | 기존 서비스 및 승인된 포트 |

ONBUILD는 공통 빌드 규칙을 강제하기에는 편리하지만 후속 Dockerfile에 직접 보이지 않는 의존성을 만든다. 일반적인 서비스에서는 명시적인 COPY와 공통 빌드 템플릿이 더 이해하기 쉬울 수도 있다. 부모 이미지를 사용할 때는 등록된 트리거와 요구되는 입력 파일을 문서화하고, 이미지 출처와 실행할 명령을 확인한다.

## 14. Private Registry의 구조와 저장소 구성

![Docker Host와 Private Registry, 조회용 Web UI의 역할 분리](../../images/kt-cloud-bootcamp-20260608/private-registry-topology.svg)

Registry(레지스트리)는 컨테이너 이미지를 저장하고 배포하는 서비스다. Repository(리포지터리)는 관련 이미지 버전을 이름으로 묶는 단위이며 Tag(태그)는 해당 저장소의 이미지 버전을 참조하는 표지다. 로컬 Docker 이미지 저장소는 실행 호스트에서 사용하는 이미지 캐시 및 저장 공간이며, 다른 호스트에 Push/Pull API를 제공하는 Registry 서비스와는 다르다.

| 구분 | 역할 |
| --- | --- |
| Local image store | Docker 호스트가 보유한 이미지 및 계층 |
| Private Registry | 조직이 관리하거나 접근을 제한한 이미지 배포 서비스 |
| Public Registry | 공개 이미지 배포 서비스 |
| Web UI | 저장소와 태그 등을 조회하는 별도의 사용자 인터페이스 |

Private Registry라고 부르는 것만으로 접근 제어가 적용되는 것은 아니다. Docker Hub에도 비공개 Repository가 존재하므로 공개 서비스와 공개 이미지의 개념 역시 구분한다.

수업에서는 registry:2 이미지를 사용해 Registry를 실행하고 hyper/docker-registry-web이라는 별도 이미지로 조회 화면을 구성했다. 실제 이미지 전송은 호스트 5000번 포트, 웹 조회는 8080번 포트를 사용했다. UI 컨테이너는 기존 --link 방식으로 Registry에 연결했다.

| 항목 | 당시 실습 기록 |
| --- | --- |
| Registry 이미지 | registry:2 |
| Registry API 포트 | 호스트 5000 → 컨테이너 5000 |
| 조회 UI 이미지 | hyper/docker-registry-web |
| UI 포트 | 호스트 8080 → 컨테이너 8080 |
| 내부 연결 | 기본 Bridge의 legacy link |
| 전송 대상 | web:base, web:dev1 |

이는 당시 학습 구성이다. 해당 UI 이미지의 현재 유지보수·보안 상태는 별도로 검증하지 않았으며 새 환경에 그대로 설치하도록 권장하지 않는다. 2026년 12월 4일 확인한 CNCF Distribution 공식 배포 문서에는 registry:3을 사용한 예시가 제공된다. 기존 v2 실습 기록을 v3에서 수행했다고 바꾸지 않고, 새로 구성할 때는 지원 버전과 이전 절차를 확인한다.

아래는 독립적인 Docker 호스트에서 HTTP Registry의 동작을 학습하기 위한 최소 예제다. REGISTRY_IMAGE에는 검증한 Distribution 이미지 버전 또는 Digest 참조를 미리 지정한다. 호스트 5000번 포트, 컨테이너 및 볼륨 이름이 다른 작업과 충돌하지 않는지 확인하고 실제 서비스 이미지나 인증정보를 전송하지 않는다.

```bash
docker volume create study-registry-data

docker run -d --name study-registry \
  --restart unless-stopped \
  -p 127.0.0.1:5000:5000 \
  --mount type=volume,src=study-registry-data,dst=/var/lib/registry \
  "$REGISTRY_IMAGE"

docker ps --filter name=study-registry
curl -fsS http://127.0.0.1:5000/v2/
```

예제에서는 파일시스템 저장 드라이버를 전제로 Named Volume을 연결한다. 다른 스토리지 드라이버나 변경된 데이터 경로를 사용하는 이미지라면 해당 설정에 맞게 조정한다. 컨테이너 재시작이나 교체와 데이터 삭제는 별개다. Registry 데이터와 메타데이터를 백업하고 복원할 수 있는지 별도로 검증해야 한다. 운영에서는 가용성, 저장 공간, 접근 정책, 이미지 보존 및 삭제 정책까지 설계한다.

## 15. 이미지 이름 변경과 Push

![로컬 이미지 태그에서 Registry Repository와 Tag로 이어지는 과정](../../images/kt-cloud-bootcamp-20260608/registry-tag-push.svg)

이미지를 다른 저장소에 전송하려면 대상 Registry와 Repository가 포함된 이미지 참조가 필요하다. docker tag는 기존 이미지에 추가 참조를 붙이는 명령으로, 이 작업 자체가 이미지를 원격으로 전송하거나 모든 계층을 복제하는 것은 아니다.

```text
registry.example.com:5000/study-web:dev1
└─ Registry 주소        └─ Repository와 Tag
```

위 도메인은 설명용이며 실제 접속 주소가 아니다. 호스트 이름과 포트가 포함된 Registry 참조를 사용하면 전송 대상이 해당 Registry로 결정된다. Registry 주소를 생략하는 이미지 이름은 Docker의 기본 Registry 및 이름 정규화 규칙을 따른다.

13절의 로컬 이미지가 존재하고 14절의 로컬 학습 Registry에 대한 접속이 허용된 환경이라면 다음과 같이 두 버전을 전송할 수 있다. 실제 원본에서는 별도 학습 서버의 주소를 사용했으나 공개 예제에는 이를 포함하지 않는다.

```bash
docker tag study-web:base 127.0.0.1:5000/study-web:base
docker tag study-web:dev1 127.0.0.1:5000/study-web:dev1
docker image ls study-web
docker image ls 127.0.0.1:5000/study-web

docker push 127.0.0.1:5000/study-web:base
docker push 127.0.0.1:5000/study-web:dev1
```

Push는 이미지 구성 정보와 Manifest(매니페스트, 이미지가 참조하는 구성 및 계층에 관한 기술 정보), 필요한 Blob(블롭, 내용 기반으로 식별되는 데이터)을 Registry에 저장하는 과정이다. 공통 계층이 Registry에 이미 존재하면 해당 데이터를 재사용할 수 있다.

| 출력 | 해석 |
| --- | --- |
| Pushed | 해당 데이터 전송 완료 |
| Layer already exists | 해당 계층이 대상 Registry에 이미 존재 |
| digest: sha256:... | 전송 결과가 참조하는 매니페스트 또는 이미지 인덱스 식별값 |
| size | 출력에서 가리키는 매니페스트 등의 크기, 전체 이미지 다운로드 용량과 구분 |

원본에서는 두 Push 명령이 성공하고 두 번째 전송에서 Layer already exists가 나타난 것을 확인했다. 계층 하나가 이미 존재한다는 출력만으로 전체 이미지 등록이 완료되었다고 판단하지 않으며 최종 명령 성공과 Digest를 확인한다. 로컬 Image ID와 Registry Manifest Digest도 같은 값이라고 가정하지 않는다. 여러 플랫폼을 지원하는 이미지의 경우 인덱스 Digest와 개별 플랫폼 Manifest Digest를 구분한다.

## 16. HTTP/HTTPS 불일치 오류와 보안 설정

![Registry 연결 실패 시 전송 프로토콜과 인증서의 점검 흐름](../../images/kt-cloud-bootcamp-20260608/registry-tls-troubleshooting.svg)

최초 Push에서 다음 오류가 발생했다.

```text
server gave HTTP response to HTTPS client
```

Docker Engine은 일반적으로 신뢰할 수 있는 HTTPS Registry를 전제로 통신한다. 당시 학습 Registry는 TLS(Transport Layer Security, 전송 계층 보안) 없이 HTTP로 응답했기 때문에 클라이언트가 기대하는 프로토콜과 서버의 실제 응답이 달랐다. 이 증상은 잘못된 포트나 프록시 연결에서도 발생할 수 있으므로 오류 문구만으로 모든 환경의 원인을 단정하지 않는다.

| 증상 | 우선 확인 |
| --- | --- |
| HTTP response to HTTPS client | Registry 및 프록시가 실제 제공하는 프로토콜 |
| x509 인증서 오류 | CA 신뢰, 인증서 이름과 유효기간, 인증서 체인 |
| connection refused | 서비스 실행 여부, 공개 포트 및 리스너 |
| timeout | DNS, 라우팅, 네트워크 접근 제어 |
| unauthorized / denied | 인증 여부와 Repository 접근 권한 |

당시에는 /etc/docker/daemon.json의 insecure-registries에 학습 서버의 Registry 주소를 추가하고 Docker 서비스를 재시작했다. 해당 방식은 암호화되지 않은 통신 또는 신뢰되지 않는 TLS 연결을 허용할 수 있는 보안 예외다. 이를 일반적인 운영 해결책으로 사용하지 않는다.

아래 JSON은 전용 테스트 호스트에서 14절의 로컬 HTTP Registry만 예외로 지정하는 설정 조각이다.

```json
{
  "insecure-registries": ["127.0.0.1:5000"]
}
```

기존 daemon.json 전체를 위 내용으로 덮어쓰지 않는다. 파일이 이미 존재하면 백업하고 기존 설정과 병합한다. 같은 키가 있으면 기존 목록 및 영향 범위를 검토한다. 루프백 Registry의 자동 예외 처리도 모든 버전에서 동일하다고 가정하지 않는다. Docker Engine 29 공식 릴리스 노트에는 insecure registry 설정을 명시한 경우 루프백 범위가 더 이상 자동 예외 처리되지 않는 변경이 안내되어 있다. 설치된 Engine 버전 및 유효 설정을 확인한다.

다음은 Linux의 rootful Docker 서비스가 systemd와 기본 설정 경로를 사용하는 환경의 점검 예시다. Docker Desktop과 rootless 환경은 설정 위치 및 서비스 관리 방식이 다를 수 있다.

```bash
docker version
docker context show
docker info
sudo dockerd --validate --config-file=/etc/docker/daemon.json
```

--validate는 해당 Engine이 지원하는 경우 설정을 검사하고 종료하며 실제 서비스를 시작하지 않는다. 서비스에 전달되는 플래그와 파일 설정의 충돌이나 실제 실행 장애까지 모두 검출한다는 의미는 아니다. 실행 중인 Docker daemon의 호스트가 현재 CLI를 실행하는 컴퓨터와 다르면 설정 검증도 해당 호스트에서 수행한다.

daemon 재시작 전에는 활성 컨테이너와 재시작 정책, 서비스 의존성, 복구 방법 및 작업 허용 시간을 확인한다. live-restore 여부 등에 따라 실제 영향이 달라질 수 있으므로 모든 컨테이너가 항상 유지되거나 항상 자동 복구된다고 가정하지 않는다. 변경을 승인한 격리 실습 호스트에서만 다음 절차를 수행한다.

```bash
sudo systemctl restart docker
sudo systemctl is-active docker
docker info
docker ps -a
curl -fsS http://127.0.0.1:5000/v2/
```

원본에서는 재시작 후 Registry와 Web UI 컨테이너가 다시 실행되고 Push가 성공했다. 이는 당시 관찰이며 운영 서비스 무중단이 보장되었다는 의미는 아니다. 문제가 발생하면 daemon 로그와 변경 전 백업을 확인해 승인된 복구 절차를 수행한다. 테스트 종료 후 추가한 예외 설정만 제거하고 영향 범위를 검증한다.

운영용 Registry는 신뢰 가능한 TLS 인증서와 접근 제어를 기본으로 한다. 내부 CA(Certificate Authority, 인증기관)를 사용하는 Linux Docker 호스트에서는 정확한 Registry 호스트명 및 포트에 대응하는 /etc/docker/certs.d/ 아래 CA 인증서 설정을 검토한다. 인증서의 이름은 실제 접속 이름과 일치해야 한다. TLS는 통신 보호 수단이고 인증과 Repository별 인가는 접근을 제어하는 별도의 수단이다. 인증정보는 인증이 보호되는 연결에서만 전달하며 비보안 Registry 예외로 인증서 문제를 우회하지 않는다.

## 17. Registry 등록 결과와 재사용 가능성 검증

![Push 로그, Registry API, Digest와 독립적인 Pull 검증 단계](../../images/kt-cloud-bootcamp-20260608/registry-verification.svg)

원본에서는 Web UI에 web Repository와 두 개의 태그가 표시되었으나 Repository를 클릭해 상세 화면으로 이동하는 데 문제가 있었다. Push 명령의 성공과 목록 표시는 저장 성공을 뒷받침하는 기록이다. UI 문제의 구체적 원인은 당시 자료만으로 확정하지 않는다.

Registry API(Application Programming Interface, 프로그램 간 요청 규약)는 조회 UI와 별도로 실제 서비스의 응답을 확인할 수 있는 방법이다. 다음은 인증을 사용하지 않는 전용 루프백 HTTP 실습 환경에서의 확인 예시다.

```bash
curl -fsS http://127.0.0.1:5000/v2/
curl -fsS http://127.0.0.1:5000/v2/_catalog
curl -fsS http://127.0.0.1:5000/v2/study-web/tags/list
```

```json
{
  "name": "study-web",
  "tags": ["base", "dev1"]
}
```

위 JSON은 두 태그가 존재할 때 기대하는 응답의 예이며 실제로 새 환경에서 얻은 출력이 아니다. 태그 배열의 순서나 전체 목록이 항상 동일하다고 가정하지 않는다. Registry의 구현·접근 권한·페이지 분할에 따라 catalog 및 tags 응답 범위가 달라질 수 있다. 인증이 필요한 TLS Registry라면 미인증 /v2/ 요청에서 정상적인 인증 요구(HTTP 401)가 반환될 수 있으므로 단순히 200 여부로 장애를 판단하지 않는다.

| 검증 단계 | 확인 대상 | 범위 |
| --- | --- | --- |
| Push 종료 결과 | 명령 성공 및 Digest | 당시 전송 성공 |
| API 조회 | Repository와 Tag | 등록된 이름 확인 |
| Manifest 조회 | Digest와 콘텐츠 유형 | 참조 대상 확인 |
| 독립된 Docker 호스트에서 Pull | 실제 다운로드 및 대상 플랫폼 | 이미지 재사용 검증 |
| 실행 및 HTTP 응답 확인 | 애플리케이션 동작 | 서비스 기능 검증 |

원본에는 Registry API와 Pull을 이용한 추가 확인 방법이 기록되어 있으나, 독립적인 호스트에서 다시 이미지를 받아 실행한 증거는 확인되지 않았다. 아래 명령은 같은 로컬 테스트 호스트에서의 추가 점검 예시다. 이미 존재하는 계층을 재사용할 수 있으므로 이것만으로 모든 Blob의 재다운로드를 검증했다고 판단하지 않는다.

```bash
docker pull 127.0.0.1:5000/study-web:dev1
docker image inspect 127.0.0.1:5000/study-web:dev1 \
  --format '{{json .RepoDigests}}'
```

운영 배포 검증에서는 Push 결과와 Registry가 제공한 Digest 및 플랫폼을 비교하고, 필요한 경우 별도의 승인된 호스트에서 인증된 HTTPS 연결을 통해 Digest로 고정한 이미지를 받아 실행한다. 루프백 주소는 그 호스트 자신을 가리키므로 다른 호스트가 위 예제의 루프백 Registry에 그대로 접속할 수는 없다. 실제 접속 가능한 안전한 Registry 주소와 인증 체계를 갖춘 뒤 독립 검증을 수행한다.

이미지나 컨테이너 전체를 강제 삭제해서 다운로드를 시험할 필요는 없다. 격리된 검증 환경을 사용하는 편이 기존 서비스와 캐시에 대한 영향이 적다. Push 성공, Registry 데이터 보존, 별도 호스트에서의 Pull, 서비스 실행 검증은 각각 증거를 구분해 기록한다. 위 보완 예제는 이번 문서 작성 과정에서 실제로 실행하지 않았다.

## 18. Docker Hub Blue·Green 이미지 과제

![두 버전의 웹 이미지를 제작하고 Docker Hub에 등록하는 흐름](../../images/kt-cloud-bootcamp-20260608/dockerhub-blue-green.svg)

앞선 실습에서는 직접 실행한 Private Registry에 이미지를 등록했다. 이번 과제는 Docker Hub에 Blue와 Green이라는 두 버전의 웹 이미지를 등록하는 것이었다. 같은 Repository 안에서 blue, green이라는 Tag로 버전을 구분하고 각각의 페이지가 표시되도록 구성했다.

직접 작성한 방식은 nginx 기반의 정적 HTML 이미지였다. 강사님은 Python과 FastAPI로 웹 애플리케이션을 작성하는 방식을 보여주었다. 두 방식 모두 컨테이너 이미지를 제작하고 배포한다는 목적은 같지만 이미지 내부에서 실행하는 프로그램이 다르다.

| 항목 | 직접 풀이 | 강사 풀이 |
| --- | --- | --- |
| 기반 이미지 | nginx | python:3.11-slim |
| 웹 응답 | HTML 파일 제공 | Python 애플리케이션의 응답 |
| 추가 입력 | index.html | app.py, requirements.txt |
| 내부 포트 | 80 | 8000 |
| 이미지 제작 | COPY로 웹 파일 포함 | 의존성 설치 및 코드 복사 |
| 실행 프로그램 | nginx 기본 실행 설정 | Uvicorn 실행 명령 |

원본의 직접 풀이에서는 Blue·Green 이미지의 로컬 실행과 Docker Hub 등록을 확인했다. 호스트 포트 8003과 8004를 각각 컨테이너 80번 포트에 연결했다. 실제 계정명과 Repository 이름은 공개하지 않는다.

다음은 새 전용 디렉터리에서 수행하는 보완 예제다. NGINX_IMAGE에는 검증한 nginx 이미지 참조를, HUB_NAMESPACE와 HUB_REPOSITORY에는 사용자가 생성하고 전송 권한을 확인한 전용 Docker Hub Namespace(네임스페이스, 계정이나 조직에 할당된 이름 범위)와 Repository 이름을 설정한다. 기존 배포용 Repository 및 태그를 덮어쓰지 않는다.

```text
blue-green-lab/
├── blue/
│   ├── Dockerfile
│   └── index.html
└── green/
    ├── Dockerfile
    └── index.html
```

두 Dockerfile의 내용은 같다. 각 빌드 컨텍스트의 index.html만 다르다.

```dockerfile
ARG NGINX_IMAGE
FROM ${NGINX_IMAGE}
COPY index.html /usr/share/nginx/html/index.html
```

아래 명령은 위 구조가 준비된 blue-green-lab 디렉터리를 기준으로 실행한다. 이미 존재하는 파일이나 컨테이너에 영향이 없는 환경을 전제로 한다.

```bash
printf '%s\n' '<h1>BLUE</h1>' > blue/index.html
printf '%s\n' '<h1>GREEN</h1>' > green/index.html

docker build --build-arg NGINX_IMAGE="$NGINX_IMAGE" \
  -t study-color-web:blue ./blue
docker build --build-arg NGINX_IMAGE="$NGINX_IMAGE" \
  -t study-color-web:green ./green

docker run -d --name study-blue-test \
  -p 127.0.0.1:8003:80 study-color-web:blue
docker run -d --name study-green-test \
  -p 127.0.0.1:8004:80 study-color-web:green

curl -fsS http://127.0.0.1:8003/
curl -fsS http://127.0.0.1:8004/
```

두 요청에서 각각 BLUE와 GREEN 문자열이 확인되는지 검사한다. 단순히 컨테이너가 실행 중이거나 HTTP 응답 코드가 성공이라고 해서 올바른 버전의 콘텐츠가 제공된다고 단정하지 않는다.

Blue-Green Deployment(블루 그린 배포)는 두 서비스 환경을 준비하고 검증된 환경으로 트래픽을 전환하는 배포 전략이다. 이번 과제는 그 전략에 필요한 서로 다른 버전의 이미지 제작 및 배포 연습에 해당한다. 트래픽 전환, 사용자 요청 처리 지속성, 이전 버전으로의 복귀, 데이터베이스 호환성까지 검증한 것은 아니다.

## 19. Docker Hub 인증과 이미지 전송

Docker Hub에 이미지를 Push하려면 대상 Repository에 대한 전송 권한이 있어야 한다. PAT(Personal Access Token, 개인 접근 토큰)은 계정 비밀번호를 직접 공유하지 않고 CLI 등에서 인증에 사용하는 수단이다. 2026년 12월 4일 확인한 Docker 공식 문서의 기준으로 필요한 권한과 만료 조건을 설정하고, 조직 소유 자동화에서는 조직의 접근 토큰이나 승인된 자격증명 관리 방식을 검토한다.

```bash
docker login -u "$HUB_NAMESPACE"
```

위 명령은 개인 계정의 로그인 이름과 Namespace가 동일한 학습용 Repository를 전제로 한다. 표시되는 비밀번호 입력 프롬프트에 발급받은 토큰을 입력한다. 토큰을 명령 인자로 직접 작성하거나 Dockerfile, 환경변수 설정 파일, 스크린샷 및 Git 기록에 포함하지 않는다. 자동화에서는 안전하게 제공된 비밀값을 --password-stdin으로 전달할 수 있지만, 비밀값을 출력하거나 셸 추적 로그에 노출하지 않도록 관리한다.

인증 성공은 특정 Repository의 Push 권한까지 확인한 것이 아니다. Repository 소유권, 공개·비공개 설정, 토큰 권한 및 기존 태그를 확인하고, 전송 승인을 받은 새 학습용 Repository에서만 다음 예제를 실행한다.

```bash
HUB_IMAGE="docker.io/$HUB_NAMESPACE/$HUB_REPOSITORY"

docker tag study-color-web:blue "$HUB_IMAGE:blue"
docker tag study-color-web:green "$HUB_IMAGE:green"

docker push "$HUB_IMAGE:blue"
docker push "$HUB_IMAGE:green"
```

기존 blue 또는 green 태그가 존재하고 갱신 가능한 Repository라면 Push로 그 참조 대상이 바뀔 수 있다. 의도하지 않은 이미지 교체를 방지하기 위해 기존 태그와 공개 범위를 먼저 확인한다. 실제 운영에서는 빌드 번호나 커밋 식별값을 포함한 고유 버전 태그와 Digest를 기록하는 편이 추적하기 쉽다. Docker Hub의 Immutable Tag(이뮤터블 태그, 변경 불가능한 태그) 설정도 필요한 경우 검토한다.

| 검증 항목 | 확인 방법 |
| --- | --- |
| 대상 이미지 이름 | Registry, Namespace, Repository, Tag 확인 |
| 인증과 인가 | 로그인 상태 및 대상 Repository 쓰기 권한 |
| Push 결과 | 종료 상태 및 반환된 Digest 확인 |
| 등록 상태 | Docker Hub의 Tags 목록 확인 |
| 독립 실행 | 검증 호스트에서 Pull 및 웹 요청 |
| 재현성 | 실제 배포 이미지의 Digest와 플랫폼 기록 |

원본에는 개인 풀이의 두 태그 등록과 강사 풀이의 이미지 재다운로드 실습이 각각 기록되어 있다. 개인이 강사와 동일한 방법으로 캐시 제거 및 재다운로드까지 검증했다고 합쳐서 기록하지 않는다. 기존 로컬 이미지의 강제 삭제 대신 별도의 검증 호스트에서 필요한 플랫폼의 이미지를 Pull한다. 인증정보가 보관되는 위치는 Docker Credential Store(크리덴셜 스토어, 인증정보 저장소) 설정에 따라 달라진다. 공유 호스트에서는 작업 후 로그아웃 및 세션 정리 정책을 적용한다.

## 20. 강사 풀이: FastAPI와 Uvicorn 기반 이미지

![nginx 정적 웹 이미지와 FastAPI 애플리케이션 이미지의 실행 구조 비교](../../images/kt-cloud-bootcamp-20260608/nginx-fastapi-runtime.svg)

FastAPI(패스트에이피아이)는 Python으로 웹 API와 서비스를 구현하는 프레임워크다. Uvicorn(유비콘)은 ASGI(Asynchronous Server Gateway Interface, 비동기 서버 게이트웨이 인터페이스) 애플리케이션을 실행하는 서버다. 여기서는 복잡한 웹 기능 대신 컨테이너별로 구분할 수 있는 간단한 HTTP 응답을 만드는 데 사용했다.

강사 풀이의 핵심을 재구성한 아래 코드는 개인이 작성한 nginx 풀이와 별개의 학습 예제다. 실제 소스 전체를 복제한 것이 아니며 각 색상별로 별도의 디렉터리와 파일을 사용한다.

```python
from fastapi import FastAPI
from fastapi.responses import HTMLResponse

app = FastAPI()

@app.get("/", response_class=HTMLResponse)
def home():
    return "<h1>BLUE</h1>"
```

Green 디렉터리에서는 응답 문자열을 GREEN으로 바꾼다. app.py라는 파일 안에서 생성한 app 객체를 실행할 때 Uvicorn의 app:app은 왼쪽이 Python 모듈 이름, 오른쪽이 애플리케이션 객체 이름을 의미한다.

당시 requirements.txt에는 fastapi와 uvicorn이 지정되어 있었다. 복습 예제를 새로 실행할 때에는 지원 상태와 호환성을 확인한 의존성 버전을 고정하고 잠금 파일 등의 관리 방식도 검토한다.

```dockerfile
ARG PYTHON_IMAGE
FROM ${PYTHON_IMAGE}
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
EXPOSE 8000
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
```

PYTHON_IMAGE는 검증된 Python 베이스 이미지 참조다. 당시 사용한 python:3.11-slim이라는 태그를 모든 환경에서 고정된 이미지 내용으로 취급하지 않는다. 의존성 목록을 소스 파일보다 먼저 복사하면 소스만 수정한 빌드에서 의존성 설치 계층을 재사용할 수 있다. pip의 --no-cache-dir은 pip 캐시를 제어하는 옵션이며 Docker 빌드 캐시를 끄는 옵션은 아니다.

```bash
docker build --build-arg PYTHON_IMAGE="$PYTHON_IMAGE" \
  -t study-fastapi:blue ./blue
docker build --build-arg PYTHON_IMAGE="$PYTHON_IMAGE" \
  -t study-fastapi:green ./green

docker run -d --name study-fastapi-blue \
  -p 127.0.0.1:8005:8000 study-fastapi:blue
docker run -d --name study-fastapi-green \
  -p 127.0.0.1:8006:8000 study-fastapi:green

curl -fsS http://127.0.0.1:8005/
curl -fsS http://127.0.0.1:8006/
```

위 명령은 앞 절의 nginx 디렉터리와 분리된 FastAPI용 작업 디렉터리에서 실행하는 예시다. Uvicorn에서 --host 0.0.0.0을 지정하면 컨테이너 내부의 모든 IPv4 인터페이스에서 요청을 받을 수 있다. 컨테이너 내부 서비스의 127.0.0.1에만 바인딩하면 일반적인 Bridge 네트워크의 포트 전달을 통해 접근하지 못할 수 있다. 컨테이너 내부 바인딩과 호스트 포트 공개 범위는 별개이므로 외부 노출을 제한하려면 호스트의 바인딩 주소 및 네트워크 정책도 확인해야 한다.

| 증상 | 확인할 항목 |
| --- | --- |
| 빌드 실패 | Build Context, Python 이미지, requirements.txt |
| ModuleNotFoundError | 패키지 설치 및 모듈 이름 |
| 컨테이너 종료 | docker ps -a, 로그, CMD와 import 오류 |
| 접속 불가 | 실제 리스닝 주소와 포트, 호스트 포트 전달 |
| 색상 불일치 | 빌드 컨텍스트, 이미지 태그·Digest 및 응답 본문 |

강사 풀이의 호스트 포트는 8001과 8002였으며 컨테이너 내부 포트는 8000이었다. 이 절에서는 앞선 실습 예제와의 포트 충돌을 줄이기 위해 별도의 포트 8005와 8006을 사용했다. 실제 운영에서 사용할 이미지라면 불필요한 권한을 줄이고 의존성 취약점, 실행 사용자, 요청 처리 및 종료 동작도 별도로 검증한다. 이 문서의 보완 예제를 실제 빌드하거나 Docker Hub에 등록하지 않았다.

## 21. Docker 네트워크 드라이버와 패킷 전달

![Docker Bridge·Host·None·Overlay 네트워크의 연결 범위](../../images/kt-cloud-bootcamp-20260608/network-driver-types.svg)

컨테이너의 네트워크는 단순히 IP 주소를 부여하는 기능이 아니다. 통신 인터페이스, 경로, 이름 해석, 외부 노출 및 격리 범위를 함께 구성한다. Network Driver(네트워크 드라이버)는 이러한 네트워크를 구현하는 방식을 결정한다.

당시 Linux Docker 호스트에서는 docker network ls를 실행하여 기본 bridge, host, none 네트워크를 확인했다. 이 목록의 SCOPE가 local이라는 것은 해당 Docker Engine에서 관리하는 네트워크라는 의미이며, 외부 통신이 모두 차단되었다는 의미는 아니다.

| 드라이버 | 연결 구조 | 고려 사항 |
| --- | --- | --- |
| bridge | 단일 호스트의 가상 브리지 기반 연결 | 네트워크 분리, 이름 해석, 포트 공개 |
| host | Linux 호스트의 네트워크 스택 공유 | 포트 충돌 및 네트워크 격리 감소 |
| none | 외부 네트워크 연결 없이 실행 | 네트워크가 필요 없는 격리 작업 |
| overlay | 여러 Docker 호스트를 연결하는 분산 네트워크 | Swarm 구성과 노드 간 통신 필요 |

Linux에서 Docker의 기본 bridge는 일반적으로 docker0 인터페이스와 연결된다. 각 컨테이너의 네트워크 네임스페이스에 존재하는 가상 인터페이스와 호스트 쪽 가상 인터페이스가 쌍을 이루고, 호스트 쪽 인터페이스를 브리지에 연결하는 방식이다. 사용자 정의 bridge는 기본 docker0와 별도의 브리지 장치를 사용할 수 있다. 이는 Linux rootful Docker의 일반적인 구성이고, Docker Desktop이나 rootless 환경의 구현과는 구분한다.

![기본 Bridge의 외부 송신과 호스트 포트 전달 경로](../../images/kt-cloud-bootcamp-20260608/bridge-nat-path.svg)

NAT(Network Address Translation, 네트워크 주소 변환)는 패킷의 주소를 다른 주소로 변환하는 기능이다. 일반적인 Docker Bridge의 NAT 모드에서 컨테이너의 외부 송신에는 IP Masquerading(아이피 매스커레이딩, 송신 주소를 호스트 주소로 변환하는 방식)이 사용된다. 외부에서 호스트의 공개 포트로 들어오는 요청은 Docker가 관리하는 전달 및 필터링 설정을 통해 컨테이너 서비스로 연결될 수 있다.

Docker Bridge가 VMware의 Bridged Networking과 다르다는 수업 설명은 이 동작을 이해하기 위한 비교였다. VMware의 Bridged Networking은 가상 머신을 외부 LAN의 구성원처럼 연결하는 방식이고, 일반적인 Docker 기본 Bridge는 호스트 내부 네트워크와 NAT를 조합한다. VMware NAT 방식과 유사한 면이 있지만 서로 동일한 구현이라는 뜻은 아니다.

```bash
docker network ls
docker network inspect bridge
ip addr show docker0
ip link show docker0
```

ip 명령은 실제 Linux Docker 호스트에서 실행한다. Docker Context로 원격 Engine을 관리하는 경우에는 CLI를 실행한 컴퓨터의 인터페이스가 아니라 해당 Engine 호스트의 인터페이스를 점검해야 한다.

원본의 bridge inspect 기록에는 다음과 같은 설정 항목이 있었다.

| Bridge 옵션 | 의미 |
| --- | --- |
| com.docker.network.bridge.name | 호스트 브리지 장치 이름 |
| com.docker.network.bridge.enable_ip_masquerade | 송신 주소 변환 사용 여부 |
| com.docker.network.bridge.enable_icc | 브리지 내부 컨테이너 간 통신 허용 설정 |
| com.docker.network.bridge.host_binding_ipv4 | 포트 공개 시 기본 바인딩 주소 |
| com.docker.network.driver.mtu | 인터페이스의 MTU 설정 |

MTU(Maximum Transmission Unit, 최대 전송 단위)는 인터페이스에서 전송할 수 있는 패킷 크기 기준이다. 원본에서는 1500을 확인했지만 네트워크 경로와 캡슐화 환경에 따라 적절한 값이 달라질 수 있다.

host_binding_ipv4가 0.0.0.0이면 호스트 주소를 생략한 포트 공개가 넓은 범위에 적용될 수 있다. IPv6 동작은 별도로 확인한다. 같은 bridge 안의 통신에는 일반적으로 호스트 포트 공개가 필요하지 않으며, 서로 다른 네트워크 및 외부 접근은 라우팅과 필터링 정책의 영향을 받는다. Docker가 지원하는 직접 라우팅 및 gateway mode 설정도 있으므로 모든 Bridge 통신에 반드시 NAT가 발생하거나 모든 외부 통신에 반드시 -p가 필요하다고 일반화하지 않는다.

Host 드라이버를 사용하는 Linux 컨테이너는 호스트 네트워크를 직접 사용하므로 일반적인 bridge 포트 매핑을 적용하지 않는다. 이미 호스트에서 사용 중인 서비스 포트와 충돌할 수 있다. None 드라이버는 외부 네트워크 인터페이스를 구성하지 않으며 루프백 통신은 가능하다. Overlay 드라이버는 여러 호스트 간 컨테이너 통신에 사용한다. 이 날은 Overlay의 개념을 학습했으며 실제 Swarm 클러스터 구성과 서비스 검증은 후속 학습 범위다.

## 22. 사용자 정의 Bridge와 IP 주소 할당

![사용자 정의 Bridge에서 Subnet·IP Range·Gateway를 구분하는 방식](../../images/kt-cloud-bootcamp-20260608/bridge-ipam.svg)

사용자 정의 Bridge를 사용하면 서비스 단위로 네트워크를 나누고 같은 네트워크의 컨테이너 사이에서 이름이나 네트워크 별칭을 이용한 DNS(Domain Name System, 도메인 이름 시스템) 해석을 활용할 수 있다. 기본 bridge는 이 이름 해석 방식이 기본 제공되지 않으므로 기존 실습에서는 legacy link를 사용했다. 새로운 구성에서는 이름 해석을 위해 컨테이너 IP를 직접 관리하기보다 사용자 정의 네트워크를 활용하는 것이 일반적이다.

IPAM(IP Address Management, IP 주소 관리)은 네트워크에서 사용할 주소 범위와 할당 방식을 관리하는 기능이다. 수업에서는 mgmt라는 사용자 정의 Bridge를 생성하고 기본 할당 결과를 확인한 뒤 Subnet, IP Range, Gateway를 직접 지정하는 실습을 진행했다.

| 옵션 | 역할 |
| --- | --- |
| --driver bridge | 단일 Docker 호스트의 브리지 네트워크 선택 |
| --subnet | 네트워크 전체 주소 대역 |
| --ip-range | 자동 IP 할당에 사용할 하위 주소 범위 |
| --gateway | 네트워크 게이트웨이 주소 지정 |

Subnet(서브넷)은 네트워크 주소를 구분하는 범위이고 Gateway(게이트웨이)는 다른 네트워크로 패킷을 전달하는 경로의 연결 지점이다. IP Range는 Subnet 전체와 같은 개념이 아니라 자동 할당에 사용할 범위를 지정한다. 수동 IP를 지정할 때도 서브넷 및 기존 할당 주소와 충돌하지 않아야 한다.

아래 예제의 주소는 원본의 실제 학습망을 그대로 공개하는 대신 설명을 위해 선택한 사설 IPv4 대역이다. 실습 전 현재 호스트의 경로, VPN 및 기존 Docker 네트워크를 점검하고 중복되는 대역을 사용하지 않는다. Docker가 일부 주소 중복을 감지하더라도 호스트 밖의 모든 경로 충돌을 자동 방지한다고 가정하지 않는다.

```bash
ip route
docker network ls
docker network inspect $(docker network ls -q) \
  --format '{{.Name}} {{json .IPAM.Config}}'
```

다음 명령은 점검 결과 해당 주소 범위와 이름을 사용할 수 있는 격리 실습 환경에서만 실행한다.

```bash
docker network create --driver bridge \
  --subnet 10.250.8.0/24 \
  --ip-range 10.250.8.128/25 \
  --gateway 10.250.8.1 study-mgmt

docker network inspect study-mgmt \
  --format '{{json .IPAM.Config}}'
```

예제에서 전체 네트워크는 10.250.8.0/24이고 자동 할당 범위는 그 안의 10.250.8.128/25다. 게이트웨이는 10.250.8.1로 지정했다. 실제 사용 가능한 주소는 예약 주소와 기존 할당 상태를 함께 고려해야 한다.

![같은 사용자 정의 Bridge에서 이름 해석과 HTTP 통신을 확인하는 흐름](../../images/kt-cloud-bootcamp-20260608/bridge-dns-check.svg)

원본에서는 새로 생성한 사용자 정의 Bridge에 nginx 컨테이너를 연결하고 네트워크 상세 정보를 확인했다. 아래는 이름 해석과 HTTP 접근까지 검사하기 위한 추가 복습 예제다. NGINX_IMAGE에는 검증된 nginx 이미지, PROBE_IMAGE에는 curl 실행 파일이 준비된 신뢰 가능한 진단용 이미지 참조를 지정한다. PROBE_IMAGE의 기본 ENTRYPOINT에 의존하지 않도록 curl을 명시적으로 실행한다.

```bash
docker run -d --name study-net-web \
  --network study-mgmt "$NGINX_IMAGE"

docker network inspect study-mgmt \
  --format '{{json .Containers}}'

docker run --rm --network study-mgmt \
  --entrypoint curl "$PROBE_IMAGE" \
  --fail --show-error --max-time 5 http://study-net-web/
```

웹 컨테이너의 포트를 호스트에 공개하지 않아도 같은 사용자 정의 Bridge 안에서 컨테이너 이름과 내부 서비스 포트를 이용하여 HTTP 요청을 전송할 수 있다. 위 검사는 이름 해석과 해당 HTTP 서비스의 접근 가능성을 함께 확인하는 예제다. HTTP 요청이 실패하면 DNS와 서비스 준비 상태를 구분해서 점검하고 전체 네트워크가 장애라고 단정하지 않는다. 추가로 호스트에서 접근해야 한다면 해당 서비스와 포트 공개 범위를 검토한 후 컨테이너 생성 시 명시적으로 설정한다.

실행 중인 컨테이너를 별도 네트워크에 연결할 때는 docker network connect를 사용할 수 있다. 반대로 disconnect는 통신 경로를 제거하므로 이미 운영 중인 컨테이너에 테스트 목적으로 적용하지 않는다. 여러 네트워크를 연결하면 기본 경로와 보안 경계가 달라질 수 있다.

| 증상 | 확인 사항 |
| --- | --- |
| 네트워크 생성 실패 | 중복 이름, 서브넷 충돌, IPAM 설정 |
| 이름 해석 실패 | 연결된 네트워크, 컨테이너 이름·별칭 |
| HTTP 연결 실패 | 리스닝 포트, 서비스 로그, 네트워크·필터링 정책 |
| 네트워크 삭제 실패 | 남아 있는 컨테이너와 네트워크 Endpoint |
| 외부 통신 실패 | 게이트웨이, 호스트 경로, NAT 및 방화벽 설정 |

정리할 때에는 생성한 테스트 자원만 확인하고 제거한다. 기존 서비스와 공유 네트워크는 삭제하지 않는다.

```bash
docker stop study-net-web
docker rm study-net-web
docker network inspect study-mgmt \
  --format '{{json .Containers}}'
# 연결된 자원이 없고 삭제가 승인된 경우에만 실행
docker network rm study-mgmt
```

docker network prune처럼 사용하지 않는 여러 네트워크를 일괄 삭제하는 명령은 이 실습에 필요하지 않다. 당시 네트워크 생성·삭제·연결 기록과 위 보완 예제의 기대 결과는 구분한다. 이번 문서 작성 과정에서 실제 Docker 네트워크를 생성하거나 통신을 재검증한 것은 아니다.

## 23. Elasticsearch·Kibana 구성과 Docker Compose 예고

![Kibana에서 Elasticsearch로 요청을 전달하고 데이터를 볼륨에 보존하는 구조](../../images/kt-cloud-bootcamp-20260608/elastic-kibana-topology.svg)

마지막 교시에는 Docker 네트워크를 이용해 서로 다른 서비스가 연결되는 구조를 공부했다. 다음 날 Docker Compose 실습을 준비하기 위해 Elasticsearch와 Kibana를 각각 docker run으로 실행하는 명령 및 Compose 파일의 예상 구성을 살펴보았다. 이 날의 학습 범위는 네트워크와 Compose 예고이며, 실제 Compose 배포 성공이나 로그 수집 파이프라인 구축까지 확인한 기록으로 해석하지 않는다.

Elasticsearch(엘라스틱서치)는 문서를 저장하고 색인하여 검색 및 집계 요청을 처리하는 분산 검색 엔진이다. Kibana(키바나)는 Elasticsearch의 데이터를 탐색하고 시각화하거나 관련 기능을 관리하는 웹 인터페이스다. Elasticsearch와 Kibana 두 서비스만 구성했다고 해서 Logstash나 별도의 수집기를 포함한 전체 로그 수집·처리 파이프라인이 완성된 것은 아니다.

| 항목 | 당시 제공된 예제 |
| --- | --- |
| Elasticsearch 이미지 | docker.elastic.co/elasticsearch/elasticsearch:7.10.1 |
| Kibana 이미지 | docker.elastic.co/kibana/kibana:7.10.1 |
| Elasticsearch HTTP API | 9200 |
| Elasticsearch 노드 간 Transport 통신 | 9300 |
| Kibana 웹 서비스 | 5601 |
| 데이터 경로 | /usr/share/elasticsearch/data |
| 영속 저장소 | es-data Named Volume |
| 노드 구성 | discovery.type=single-node |
| 서비스 간 이름 해석 | legacy --link es01:elasticsearch |

단일 노드 모드는 Elasticsearch의 클러스터 발견 동작을 단일 노드에 맞게 설정한다. Elasticsearch가 클러스터 기능 자체를 사용하지 않는다는 의미는 아니다. 당시 자료는 호스트에 9200과 9300을 모두 공개했지만 Kibana가 Elasticsearch의 HTTP API를 이용하는 구성에서 노드 간 Transport 포트를 호스트 외부에 공개할 필요는 없다.

Kibana의 ELASTICSEARCH_HOSTS는 Elasticsearch API의 접속 주소를 지정하고 SERVER_HOST는 Kibana 서버의 리스닝 주소를 설정한다. 컨테이너 내부 0.0.0.0 바인딩과 호스트 외부 포트 공개는 별도의 설정이다. Kibana 안에서 localhost를 사용하면 보통 Kibana 컨테이너 자신을 가리키므로 다른 컨테이너의 Elasticsearch를 찾을 때에는 서비스 이름을 사용한다.

### 23-1. 실습 당시 구성과 현재 권장 구성의 차이

당시 이미지 버전 7.10.1은 학습 이력을 남기기 위해 기록한 것이다. 새 운영 환경의 설치 기준으로 제시하지 않는다. 2026년 12월 4일 확인한 Elastic 공식 문서에서는 동일한 Elastic Stack 버전의 Elasticsearch와 Kibana를 설치하고, 최초 보안 구성 및 Kibana 등록 과정을 수행하도록 안내한다. 현재 버전의 설정을 과거 7.10.1 예제에 그대로 적용하거나 과거 HTTP 연결을 최신 버전에 그대로 적용해서는 안 된다.

새 실습을 준비할 때에는 다음 항목을 확인한다.

- Elasticsearch와 Kibana의 지원 상태, 동일 버전 및 플랫폼 호환성
- 메모리, 디스크 공간, 데이터 디렉터리의 접근 권한
- Linux 호스트의 vm.max_map_count 요구값(사용 버전의 공식 문서 기준)
- Elasticsearch HTTP 계층의 TLS, 인증 및 Kibana 등록 절차
- 사용자 정의 네트워크의 DNS 해석, 포트 공개 범위 및 데이터 볼륨
- 애플리케이션 로그와 준비 상태, 필요한 경우 스냅샷 및 복원 절차

```bash
# 실제 Linux Docker 호스트에서 읽기 전용으로 점검
docker version
docker compose version
sysctl vm.max_map_count
free -h
df -h
```

vm.max_map_count는 프로세스가 사용할 수 있는 가상 메모리 매핑 영역 수에 대한 Linux 커널 제한이다. 정확한 요구값은 Elasticsearch 버전에 따라 확인한다. 커널 설정 변경은 동일 호스트의 다른 서비스에도 영향을 줄 수 있으므로 문서 예제에서 임의 변경하지 않는다. Docker Desktop 및 WSL2 환경에서는 실제 Docker Engine이 실행되는 Linux 환경의 설정을 확인한다.

### 23-2. docker run과 Compose의 구성 방식

![개별 docker run 옵션을 Compose의 서비스 정의로 옮기는 방식](../../images/kt-cloud-bootcamp-20260608/compose-preview.svg)

Compose(컴포즈)는 여러 컨테이너 서비스와 관련 네트워크 및 볼륨을 선언적으로 정의하는 도구다. 선언적 구성은 원하는 상태를 파일로 표현하고 도구가 그 설정에 맞추어 자원을 관리하도록 하는 방식이다.

| docker run 옵션 | Compose 구성 항목 |
| --- | --- |
| 이미지 이름 | image |
| -p | ports |
| -e | environment |
| -v / --mount | volumes |
| --network | networks |
| --restart | restart |
| 별도 컨테이너 실행 순서 | depends_on 및 상태 확인 |

아래는 서비스 관계만 보여주는 Compose 구성 개념 예시다. ES_IMAGE와 KIBANA_IMAGE에는 동일 버전으로 검증된 이미지 참조가 필요하다. TLS 인증서, Kibana 등록 및 인증 설정, 자원 제한과 실제 환경 변수 등 버전별 필수 구성이 빠져 있으므로 이 파일 자체는 실행 가능한 전체 Elastic Stack 배포 절차가 아니다.

```yaml
services:
  elasticsearch:
    image: ${ES_IMAGE:?Set verified Elasticsearch image}
    environment:
      discovery.type: single-node
    volumes:
      - es-data:/usr/share/elasticsearch/data
  kibana:
    image: ${KIBANA_IMAGE:?Set verified Kibana image}
    ports:
      - "127.0.0.1:5601:5601"
    depends_on:
      - elasticsearch

volumes:
  es-data:
```

Compose의 기본 네트워크에서는 서비스 이름 elasticsearch를 이용해 Kibana에서 Elasticsearch에 접근할 수 있다. 별도의 container_name이나 legacy link를 추가하지 않아도 서비스 이름을 활용할 수 있다. 실제 Kibana의 접속 주소, 신뢰할 CA 및 인증 설정은 대상 Elastic 버전의 공식 절차에 맞춰 완성한다. 예제는 보안 기능을 끄거나 인증정보를 평문으로 선언하지 않는다.

depends_on의 기본 형태는 서비스 시작 순서를 제어하지만 Elasticsearch의 요청 처리 준비 완료를 보장하지 않는다. 필요한 경우 이미지 및 보안 구성에 맞춘 Health Check와 service_healthy 조건을 설계한다. 컨테이너의 초기 기동, 인증된 API 응답, Kibana의 정상 연결은 서로 다른 확인 항목이다.

다음은 해당 버전의 공식 설치 절차에 따라 전체 설정을 완성하고 실행을 승인한 별도 실습 환경에서 사용하는 Compose 명령의 예고다.

```bash
docker compose config --quiet
docker compose up -d
docker compose ps
docker compose logs --tail 50 elasticsearch
docker compose logs --tail 50 kibana
```

docker compose config --quiet은 Compose 구성의 해석 및 유효성 검사를 수행하고 정상 구성의 출력은 생략하지만, 이미지 호환성, 인증서 유효성, 애플리케이션 동작까지 검증하지 않는다. 로그에는 초기 비밀번호나 등록 정보가 포함될 수 있으므로 그대로 공개하지 않는다. 실제 API와 브라우저 접속 검증은 해당 환경에 맞는 TLS 및 인증 절차로 수행한다.

Compose 프로젝트를 종료할 때 기본 down과 볼륨까지 제거하는 down -v는 영향이 다르다. Elasticsearch 데이터를 유지해야 한다면 볼륨 삭제를 별도로 승인하고 백업 상태를 먼저 확인한다. 이 날은 구성의 필요성과 네트워크 관계를 이해하는 데 초점을 두었으며, Compose를 이용한 실제 서비스 배포와 장애 대응은 6월 9일 학습기록에서 다룬다.

## 24. 학습 결과와 운영 관점 복습

6월 8일 학습의 핵심은 실행 중인 컨테이너를 직접 수정하는 방식에서 벗어나 이미지 제작, 영속 저장소 연결, Registry 배포 및 네트워크 구성을 분리해 관리하는 것이다. 원본 메인 노트 8개와 Daily Review에서 확인한 실습 범위를 다음과 같이 정리한다.

| 학습 영역 | 당시 기록에서 확인한 내용 | 추가 검증 범위 |
| --- | --- | --- |
| Docker 실행 | OS 사용자 공간 중심 컨테이너와 웹 서비스 실행 | 주 프로세스 정상 종료, 재시작 및 자원 사용량 |
| WordPress·MySQL | 설치 화면 및 관리자 대시보드 접속, 데이터 마운트 | 컨테이너 재생성 후 데이터 확인, 백업·복원 |
| httpd·MariaDB | HTML 응답과 HeidiSQL의 mytestdb 접속 확인 | 파일 권한, DB 쿼리 및 접근 제어 |
| Dockerfile | 커스텀 nginx 이미지 빌드와 웹 응답 확인 | 베이스 이미지·의존성 고정, 재빌드 결과 비교 |
| ONBUILD | 부모·자식 이미지 빌드 및 세 웹페이지 확인 | 다른 빌더에서 재현, 트리거 입력 및 오류 조건 |
| Private Registry | HTTPS 불일치 오류 조치 후 두 태그 Push, UI 목록 확인 | TLS·인증, 독립 호스트 Pull, 저장소 복원 |
| Docker Hub | 직접 작성한 nginx 기반 Blue·Green 이미지 등록 | 독립 호스트의 Digest 기반 실행 및 배포 검증 |
| FastAPI | 강사 풀이의 이미지 구성 및 재다운로드 절차 학습 | 직접 재현 및 애플리케이션 종료·보안 검증 |
| Docker Network | 사용자 정의 Bridge 생성, 주소 범위 설정, 컨테이너 연결 | 이름 해석 및 HTTP 통신, 네트워크 정책 검증 |
| Elasticsearch·Kibana | docker run 구성과 다음 날 Compose 실습 예고 | 지원 버전·TLS·인증을 포함한 실제 구성 및 상태 확인 |

학습 당시 관찰한 결과와 문서의 추가 복습 예제는 구분한다. 이 기록을 작성하면서 실습 환경을 다시 구축하거나 명령어를 실행하지 않았다. Registry UI의 상세 화면 오류 원인, 별도 호스트에서의 재다운로드 및 데이터 복구, 실제 트래픽 전환 등은 확인하지 않은 결과로 남긴다.

### 복습 시 확인할 핵심 질문

| 질문 | 판단 기준 |
| --- | --- |
| 컨테이너를 삭제해도 데이터가 남는가? | 쓰기 계층과 외부 마운트를 구분하고 볼륨 삭제 여부 확인 |
| Dockerfile의 RUN과 CMD는 언제 실행되는가? | 이미지 빌드와 컨테이너 시작 단계 구분 |
| ONBUILD가 부모 이미지 빌드 중에 실행되는가? | 후속 빌드의 FROM 처리 단계에서 트리거 실행 |
| Push 오류가 인증 실패인지 TLS 문제인지 어떻게 판단하는가? | 응답 프로토콜, 인증서, 네트워크와 권한을 분리 점검 |
| 동일한 태그로 항상 같은 이미지를 실행할 수 있는가? | 태그의 변경 가능성과 Digest 고정의 차이 확인 |
| 사용자 정의 Bridge에서 서비스 이름으로 접근할 수 있는가? | 연결된 네트워크, DNS 해석 및 서비스 리스닝 포트 확인 |
| 컨테이너 두 개를 실행하면 Blue-Green 배포가 완료되는가? | 이미지 버전 구분과 트래픽 전환·복귀 검증을 구분 |
| Compose의 depends_on만으로 DB 준비가 보장되는가? | 시작 순서와 애플리케이션 준비 상태를 구분 |

한 컨테이너의 실행 명령을 이해하는 것이 여러 서비스의 구성과 운영을 관리하기 위한 출발점이다. 다음 학습에서는 Compose 파일에 서비스·네트워크·볼륨을 선언하고, 실제 서비스 간 의존성 및 기동 순서를 다루는 실습으로 이어진다.

## 25. 참고자료

당시 학습 내용은 6월 8일의 원본 메인 노트 8개와 Daily Review를 기준으로 정리했다. 다음은 복습용 보완 설명과 구성 검토를 위한 공식 자료다. 문서의 버전별 동작과 지원 상태는 실제 실습 전에 다시 확인한다.

### 컨테이너 실행·저장소·공식 이미지

- [Docker Engine 보안과 Namespace·cgroup](https://docs.docker.com/engine/security/)
- [Docker 컨테이너 재시작 정책](https://docs.docker.com/engine/containers/start-containers-automatically/)
- [Bind Mount](https://docs.docker.com/engine/storage/bind-mounts/)
- [Volume](https://docs.docker.com/engine/storage/volumes/)
- [MySQL 공식 이미지](https://hub.docker.com/_/mysql)
- [WordPress 공식 이미지](https://hub.docker.com/_/wordpress)
- [MariaDB 공식 이미지](https://hub.docker.com/_/mariadb)

### Dockerfile·빌드·재현성

- [Dockerfile 명령 레퍼런스 (ONBUILD 포함)](https://docs.docker.com/reference/dockerfile/)
- [Build Context](https://docs.docker.com/build/concepts/context/)
- [JSONArgsRecommended](https://docs.docker.com/reference/build-checks/json-args-recommended/)
- [빌드 캐시 최적화](https://docs.docker.com/build/cache/optimize/)
- [Build secrets](https://docs.docker.com/build/building/secrets/)
- [Dockerfile 작성 모범 사례](https://docs.docker.com/build/building/best-practices/)
- [재현 가능한 빌드](https://docs.docker.com/build/building/reproducible-builds/)

### Registry·인증·이미지 배포

- [Distribution Registry 배포](https://distribution.github.io/distribution/about/deploying/)
- [Distribution 설정](https://distribution.github.io/distribution/about/configuration/)
- [비보안 Registry 테스트](https://distribution.github.io/distribution/about/insecure/)
- [Registry HTTP API V2](https://distribution.github.io/distribution/spec/api/)
- [dockerd 명령 레퍼런스](https://docs.docker.com/reference/cli/dockerd/)
- [Docker Engine 29 릴리스 노트](https://docs.docker.com/engine/release-notes/29/)
- [docker image push](https://docs.docker.com/reference/cli/docker/image/push/)
- [docker login](https://docs.docker.com/reference/cli/docker/login/)
- [개인 접근 토큰](https://docs.docker.com/security/access-tokens/personal-access-tokens/)
- [Docker Hub 이미지 Push](https://docs.docker.com/docker-hub/repos/manage/hub-images/push/)
- [Docker Hub Immutable Tags](https://docs.docker.com/docker-hub/repos/manage/hub-images/immutable-tags/)
- [Uvicorn 실행 설정](https://uvicorn.dev/settings/)

### Docker 네트워크

- [Legacy container links](https://docs.docker.com/engine/network/links/)
- [Docker Engine 폐기 예정 및 제거 기능](https://docs.docker.com/engine/deprecated/)
- [포트 공개](https://docs.docker.com/engine/network/port-publishing/)
- [Bridge 드라이버](https://docs.docker.com/engine/network/drivers/bridge/)
- [Host 드라이버](https://docs.docker.com/engine/network/drivers/host/)
- [None 드라이버](https://docs.docker.com/engine/network/drivers/none/)
- [Overlay 드라이버](https://docs.docker.com/engine/network/drivers/overlay/)
- [docker network create](https://docs.docker.com/reference/cli/docker/network/create/)
- [docker network connect](https://docs.docker.com/reference/cli/docker/network/connect/)
- [패킷 필터링 및 방화벽](https://docs.docker.com/engine/network/packet-filtering-firewalls/)

### Elasticsearch·Kibana 및 Compose

- [Elasticsearch Docker 개발 환경 설치](https://www.elastic.co/docs/deploy-manage/deploy/self-managed/install-elasticsearch-docker-basic)
- [Kibana Docker 설치](https://www.elastic.co/docs/deploy-manage/deploy/self-managed/install-kibana-with-docker)
- [Elasticsearch Docker 운영 환경 고려 사항](https://www.elastic.co/docs/deploy-manage/deploy/self-managed/install-elasticsearch-docker-prod)
- [Linux vm.max_map_count](https://www.elastic.co/docs/deploy-manage/deploy/self-managed/vm-max-map-count)
- [Compose 네트워크](https://docs.docker.com/compose/how-tos/networking/)
- [Compose 시작 순서](https://docs.docker.com/compose/how-tos/startup-order/)
- [docker compose config](https://docs.docker.com/reference/cli/docker/compose/config/)
