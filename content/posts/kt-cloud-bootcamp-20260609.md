---
title: "06.09 - Docker Compose 다중 서비스 배포 및 Swarm Routing Mesh"
date: 2026-12-05
draft: false
record_period: "학습일 2026.06.09"
description: "Dockerfile 복습, Compose의 nginx 복제와 포트 충돌, WordPress·MySQL 초기화, Elasticsearch·Kibana 구성, Overlay 네트워크 및 Swarm 서비스 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 5주차"]
record_type: "daily"
study_date: "2026-06-09"
tags: ["KT Cloud Bootcamp", "Docker", "Dockerfile", "Docker Compose", "Docker Swarm", "Elasticsearch", "Kibana", "Network"]
---

전날에는 Dockerfile로 이미지를 만들고 Registry에 배포했으며, 사용자 정의 Bridge Network에서 컨테이너를 연결했다. 이날은 그 구성을 Compose 파일에 옮겨 여러 컨테이너를 함께 관리했다. nginx를 세 개로 늘리는 과정에서 이름과 포트 충돌을 해결하고, WordPress와 MySQL의 시작 순서 및 Elasticsearch와 Kibana의 서비스 연결을 확인했다. 오후에는 가상 네트워크의 동작 원리를 복습한 뒤 Swarm 클러스터를 구성했다.

당시 기록에 남은 설정·관찰 결과와 복습을 위한 보완 예제를 구분한다. 실습 주소, 호스트 식별자, 인증정보는 공개용 예시로 변경하거나 생략했다. 과거 이미지 버전은 학습 당시의 기록이며 운영 권장 버전이 아니다.

참고 자료에는 2026년 12월 복습 과정에서 확인한 공식 문서가 포함된다. 현재 문서의 설정이 2026년 6월 실습 당시의 설치 버전 또는 실행 성공 증거를 뜻하지는 않는다.

[부트캠프 5주차 학습기록](../kt-cloud-bootcamp-week-05/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 단일 컨테이너에서 다중 서비스로

Docker 이미지를 만드는 작업과 실행 환경을 구성하는 작업은 서로 연결되지만 목적이 다르다. 이미지에 애플리케이션 실행 파일과 기본 실행 명령을 넣었다면 다음에는 필요한 네트워크, 저장소, 환경변수와 의존 서비스를 정의해야 한다.

| 관리 단위 | 대표 도구 | 이날 학습에서의 역할 |
| --- | --- | --- |
| 이미지 | Dockerfile, Registry | 빌드 결과물과 실행 설정 관리 |
| 단일 컨테이너 | Docker CLI | 개별 프로세스 실행 및 포트·볼륨 설정 |
| 여러 서비스 | Docker Compose | 하나의 프로젝트로 웹·DB·네트워크 정의 |
| 여러 Docker 호스트 | Docker Swarm | 클러스터에 서비스의 원하는 상태를 유지 |
| 서비스 접근 | Port Publish, Routing Mesh | 외부 요청을 실행 중인 서비스로 전달 |

Compose가 여러 컨테이너를 함께 실행한다고 해서 여러 호스트를 자동으로 하나의 고가용성 클러스터로 만드는 것은 아니다. 이날 오전에는 단일 Docker Engine을 대상으로 Compose를 사용했고, 마지막에는 여러 Engine이 참여하는 Swarm으로 범위를 넓혔다.

## 2. Dockerfile 복습: 빌드 시점과 실행 시점

Dockerfile은 이미지를 만드는 절차를 정의한다. 특히 RUN, CMD, ENTRYPOINT의 차이는 이미지 빌드 로그와 컨테이너 실행 결과를 구분하는 기준이 된다.

| 지시어 | 적용 시점 | 역할 |
| --- | --- | --- |
| RUN | 빌드 중 | 패키지 설치, 파일 생성 등의 명령 실행 |
| ENTRYPOINT | 컨테이너 시작 | 기본 실행 프로그램 지정 |
| CMD | 컨테이너 시작 | 기본 명령 또는 ENTRYPOINT의 기본 인자 |
| COPY | 빌드 중 | 빌드 컨텍스트 또는 지정된 빌드 단계의 파일 복사 |
| ARG | 빌드 중 | 빌드 인자 정의 |
| ENV | 이후 빌드 단계 및 실행 환경 | 이미지 설정에 남는 환경변수 정의 |
| USER | 이후 명령 및 실행 환경 | 사용할 사용자·그룹 지정 |
| LABEL | 이미지 설정 | 버전·관리 정보 등 메타데이터 |
| HEALTHCHECK | 실행 중 | 설정된 검사로 컨테이너 건강 상태 판정 |
| SHELL | 이후 Shell 형식 지시어 | 기본 Shell 변경 |

RUN으로 생성된 파일은 해당 빌드 결과에 포함될 수 있지만 CMD 자체가 빌드 중 서비스를 실행하는 것은 아니다. CMD 또는 ENTRYPOINT가 가리키는 파일이 이미지에 존재하는지, 실행 권한과 사용자가 맞는지 확인해야 한다.

### Shell 형식과 Exec 형식

아래는 동작 차이를 설명하기 위한 예제다. 이날 별도로 빌드해 성공했다고 기록하는 것은 아니다.

```dockerfile
RUN echo "build step"
ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]
```

이 조합에서는 기본적으로 nginx 실행 파일에 CMD의 인자가 전달된다. 일반적인 Exec 형식 ENTRYPOINT를 가진 이미지에서 실행 명령 뒤에 인자를 지정하면 기본 CMD 인자가 대체된다. ENTRYPOINT 자체를 변경할 때는 실행 옵션인 `--entrypoint`의 의미를 따로 확인한다.

Shell 형식은 기본 Shell을 거치므로 변수 확장, 파이프, 리다이렉션 등의 Shell 기능을 사용할 수 있다. Exec 형식은 배열의 각 요소를 실행 파일과 인자로 전달하므로 Shell이 자동으로 환경변수를 확장하지 않는다. Shell 형식 ENTRYPOINT를 사용하면 기본 인자 처리와 종료 신호 전달 방식도 달라질 수 있다. 컨테이너의 PID 1이 무엇인지, 종료 시 SIGTERM을 처리하는지 확인해야 한다.

> [!WARNING]
> ARG와 ENV는 비밀값을 안전하게 전달하는 수단이 아니다. 이미지 메타데이터, 빌드 기록 또는 실행 환경에서 값이 노출될 수 있으므로 빌드용 비밀정보는 지원되는 secret mount 등으로 분리한다. 실제 비밀번호를 Dockerfile에 기록하지 않는다.

## 3. 이미지 이름, Registry와 Tag

Registry(레지스트리)는 이미지를 저장하고 제공하는 서비스이고 Repository(리포지터리)는 그 안에서 특정 이미지 계열을 관리하는 이름 공간이다. Tag(태그)는 이미지 버전을 가리키는 이름이다. Digest(다이제스트)는 이미지 매니페스트 등 콘텐츠에 대한 해시 기반 식별자다.

```text
registry.example.com:5000/team/web:1.0
|-----------------------| |------| |-|
        Registry           Repo   Tag
```

Registry 주소를 포함한 이름을 사용하면 이미지 가져오기·전송 대상 Registry를 지정할 수 있다. Registry에 인증되었다는 사실과 해당 Repository에 push할 권한이 있다는 사실은 다르다.

| 표기 | 특징 |
| --- | --- |
| nginx | Registry·namespace·tag가 생략된 공식 이미지 이름의 예 |
| nginx:latest | 관례적인 기본 태그이며 항상 최신 안정 버전이라는 보장 없음 |
| registry.example.com/team/web:1.0 | 지정한 Registry와 Repository의 태그 |
| 이미지 이름@sha256:… | 특정 매니페스트 Digest로 참조하는 형태 |

실습은 이미지 이름과 Registry를 구분하는 데 초점을 맞췄다. 운영에서는 이미지 출처, 아키텍처, 취약점, 호환성과 검증한 Digest를 함께 기록해야 한다.

## 4. Docker Compose 프로젝트의 기본 구성

Docker Compose(도커 컴포즈)는 서비스, 네트워크, 볼륨 등을 선언형 파일로 정의하고 하나의 프로젝트로 관리하는 도구다. 같은 설정으로 여러 서비스를 구성할 때 긴 docker run 명령을 각각 반복하지 않아도 된다.

![lab1 Compose 프로젝트에서 서비스 정의가 컨테이너, mgmt 네트워크와 webvol 볼륨으로 연결되는 관계](../../images/kt-cloud-bootcamp-20260609/compose-project.svg)

| 최상위 항목 | 역할 |
| --- | --- |
| services | 실행할 서비스 정의 |
| networks | 연결할 네트워크 정의 |
| volumes | 지속적으로 사용할 데이터 저장소 정의 |
| secrets | 서비스에 제공할 비밀정보 참조 |

원본에는 docker-compose.yml 파일을 만든 뒤 `docker compose up -d`를 실행한 기록이 있다. 현재 Compose CLI에서는 compose.yaml도 사용할 수 있으며, 프로젝트 이름은 파일이 있는 디렉터리의 이름을 기본으로 사용할 수 있다. 명시적인 `-p`, 환경변수 또는 최상위 name 설정을 이용하면 그 이름을 바꿀 수 있다. 최상위 version 항목은 과거 파일에 남아 있을 수 있으나 최신 Compose Specification에서는 구버전 스키마를 고르기 위한 필수 항목이 아니다.

### 프로젝트와 실제 리소스 이름

nginx 실습은 하나의 프로젝트에서 web 서비스, mgmt 네트워크, webvol 볼륨을 정의했다. 당시 프로젝트명은 lab1이었고 아래처럼 이름이 구분되었다.

| 정의 | 생성된 리소스 이름의 예 |
| --- | --- |
| 프로젝트 | lab1 |
| 서비스 | web |
| 컨테이너 | lab1-web-1 |
| 네트워크 | lab1_mgmt |
| 볼륨 | lab1_webvol |

명시적인 name, external 또는 container_name을 사용하면 기본 이름 생성 방식과 달라진다. 이름에 붙은 프로젝트 접두어는 다른 프로젝트와 리소스의 범위를 구분하는 데 도움이 된다. 하지만 같은 호스트의 공개 포트는 프로젝트 이름이 달라도 공유하는 자원이다.

## 5. nginx Compose 첫 구성

원본 실습의 첫 구조는 nginx 서비스 하나에 포트, 사용자 정의 네트워크, Named Volume을 연결하는 형태였다. 설정의 주요 항목만 정리하면 다음과 같다. 실제 사용한 이름과 옵션 일부를 공개용으로 단순화했다.

```yaml
services:
  web:
    image: nginx:latest
    ports:
      - "8001:80"
    networks:
      - mgmt
    volumes:
      - type: volume
        source: webvol
        target: /usr/share/nginx/html

networks:
  mgmt:

volumes:
  webvol:
```

`image`는 실행할 이미지를 지정하고, `ports`는 호스트의 포트 8001을 컨테이너 내부의 포트 80에 매핑한다. `networks`는 서비스가 참여할 네트워크, `volumes`는 컨테이너 내부 웹 문서 경로에 연결할 저장소를 지정한다.

Compose가 관리하는 Named Volume을 같은 호스트의 컨테이너 여러 개에 연결할 수 있다. 그러나 여러 컨테이너가 동일한 데이터에 동시에 쓰는 경우 애플리케이션의 동시성 및 파일 권한을 고려해야 한다. 또한 여러 Docker 호스트에 같은 이름의 로컬 볼륨이 존재하더라도 자동으로 같은 저장소가 되는 것은 아니다.

### 실행과 확인

원본에서 사용한 실행 명령은 다음과 같다. 격리된 새 실습 프로젝트를 전제로 하며 기존 운영 프로젝트에서 실행할 명령은 아니다.

```bash
docker compose up -d
```

이 명령은 필요한 리소스를 생성하고 컨테이너를 백그라운드에서 실행한다. 설정 또는 이미지 변경에 따라 기존 컨테이너를 재생성할 수도 있다. 실행 전에는 대상 Docker Context, 프로젝트 경로, 포트 점유 상태를 확인한다.

아래 조회 명령은 해당 프로젝트 디렉터리에서 실행하는 복습용 명령이다.

```bash {class="copy-code"}
docker compose ps
docker compose ls
docker network ls
docker volume ls
```

컨테이너가 Up인지 확인하고 서비스 이름, 공개 포트, 실제 리소스 이름을 대조한다. Up은 실행 상태이며 웹 애플리케이션이 정상 응답하는 것과 동일하지 않다.

## 6. Replica 확장 중 발생한 두 가지 충돌

Replica(레플리카)는 서비스의 복제 실행 단위다. nginx를 세 개로 늘리기 위해 실습에서는 deploy.replicas를 3으로 설정했다. 이때 기존 단일 컨테이너 설정을 그대로 유지하면 두 가지 충돌이 발생했다.

### 컨테이너 이름 충돌

원본에서는 컨테이너 이름을 webctn으로 고정한 상태에서 복제를 시도했다. 오류에는 컨테이너 이름이 유일해야 한다는 내용이 포함되었다.

```yaml
container_name: webctn
deploy:
  replicas: 3
```

Compose에서는 container_name을 명시한 서비스를 여러 컨테이너로 확장할 수 없다. 서비스는 하나의 논리적 이름을 공유할 수 있지만 각 컨테이너의 실제 이름은 고유해야 한다. 이 문제는 container_name을 제거하여 Compose가 컨테이너 이름을 자동 생성하게 하는 방식으로 해결했다.

### 호스트 포트 충돌

이름 고정을 제거하자 여러 컨테이너가 생성되기 시작했지만 다음 오류가 나타났다.

```text
Bind for 0.0.0.0:8001 failed: port is already allocated
```

기존 설정은 세 컨테이너가 모두 같은 호스트의 동일한 IP·프로토콜·포트 조합을 바인딩하도록 요청했다. nginx 내부 포트 80이 같다는 사실은 문제가 아니다. 서로 다른 컨테이너의 네트워크 공간에서 각자 사용할 수 있기 때문이다. 충돌한 대상은 호스트 포트 8001이었다.

| 문제 설정 | 실제 문제 | 조치 |
| --- | --- | --- |
| container_name: webctn | 복제본의 고정 이름 중복 | 고정 이름 제거 |
| 8001:80 | 동일 호스트 포트 점유 | 포트 범위로 구분 |
| deploy.replicas: 3 | 세 개 컨테이너 실행 요청 | 이름·포트·자원 조건 함께 검토 |

![nginx 복제 시 고정 컨테이너 이름 충돌과 동일 호스트 포트 충돌, 이름 자동 생성 및 포트 범위 수정 결과](../../images/kt-cloud-bootcamp-20260609/replica-conflicts.svg)

> [!TROUBLESHOOT]
> 복제 과정에서 일부 컨테이너만 실행되었다면 전체 프로젝트가 정상화되었다고 판단하지 않는다. 먼저 compose ps로 각 인스턴스를 확인하고, 충돌한 포트와 이미 실행 중인 프로세스를 식별한다. 다른 서비스의 컨테이너를 임의로 삭제하지 않는다.

## 7. 세 개의 nginx 컨테이너 배포와 검증

포트 매핑을 8001-8003:80으로 바꿔 세 개의 컨테이너에 서로 다른 호스트 포트를 할당했다. 원본의 최종 구조를 간결하게 재구성하면 다음과 같다.

```yaml
services:
  web:
    image: nginx:latest
    ports:
      - "8001-8003:80"
    networks:
      - mgmt
    volumes:
      - webvol:/usr/share/nginx/html
    deploy:
      replicas: 3
      restart_policy:
        condition: on-failure
        max_attempts: 2
networks:
  mgmt:
volumes:
  webvol:
```

deploy는 Compose Specification의 선택적 배포 기능이다. 구현과 실행 환경에 따라 지원 범위가 달라진다. 이날 사용한 Compose에서는 replicas 설정이 반영되었다. 일반 Compose CLI의 `--scale web=3` 옵션도 복제 수를 지정하는 방법이며, 버전 및 배포 대상이 지원하는 기능을 확인해야 한다. Swarm에서의 placement·restart_policy 등 모든 배포 기능이 단일 호스트 Compose와 동일하게 동작한다고 가정하지 않는다.

### 당시 확인한 결과

| 컨테이너 | 상태 | 공개 포트 → 내부 포트 |
| --- | --- | --- |
| lab1-web-1 | Up | 8001 → 80 |
| lab1-web-2 | Up | 8002 → 80 |
| lab1-web-3 | Up | 8003 → 80 |

원본의 compose ls 결과에는 running(3)이 기록되어 있으며, 브라우저에서 세 포트 모두 nginx 기본 페이지가 표시되었다. 아래 주소는 실제 실습 주소를 문서용 주소로 변경한 것이다.

```text
http://192.0.2.203:8001/
http://192.0.2.203:8002/
http://192.0.2.203:8003/
```

복습 시 Docker 호스트 자체에서 각 포트의 응답을 확인하려면 아래처럼 접근할 수 있다. 실제 호스트의 바인딩 및 방화벽 정책에 맞춰 실행한다.

```bash
for port in 8001 8002 8003; do
  printf 'port=%s\n' "$port"
  curl -fsS --max-time 5 "http://127.0.0.1:$port/" -o /dev/null \
    && printf 'HTTP response OK\n'
done
```

이 명령은 사후 점검 예제이며 그 출력까지 당시 기록에 남아 있는 것은 아니다.

> [!NOTE]
> 세 개의 독립 포트 응답이 확인되었다고 해서 하나의 외부 접속 주소에서 자동으로 부하 분산이 이루어진 것은 아니다. 같은 호스트가 중단되면 세 컨테이너 모두 영향을 받을 수 있다. 단일 진입점이 필요하면 Reverse Proxy 또는 Load Balancer와 Health Check를 별도로 구성한다.

## 8. WordPress와 MySQL의 서비스 연결

WordPress는 웹 콘텐츠를 관리하는 애플리케이션이고 MySQL은 관계형 데이터베이스다. WordPress의 파일과 DB 데이터를 각각 저장해야 컨테이너 교체 이후에도 필요한 상태를 보존할 수 있다.

![WordPress 호스트 8008 포트와 내부 db 서비스 3306 연결, WordPress 및 MySQL의 별도 영속 볼륨](../../images/kt-cloud-bootcamp-20260609/wordpress-compose.svg)

당시 구성은 WordPress의 포트 80을 호스트 8008에 연결하고, MySQL은 같은 프로젝트의 내부 네트워크로 접근하는 구조였다.

| 서비스 | 접근 경로 | 데이터 저장 위치 |
| --- | --- | --- |
| wordpress | 호스트 8008 → 컨테이너 80 | /var/www/html |
| db | 프로젝트 내부 서비스명 db:3306 | /var/lib/mysql |

Compose 파일에 네트워크를 따로 정의하지 않으면 일반적으로 프로젝트의 default network가 생성된다. 연결된 서비스는 서비스명으로 상대 서비스를 찾을 수 있다. 컨테이너를 재생성하면 IP는 바뀔 수 있으므로 고정 컨테이너 IP를 구성 파일에 직접 기록하기보다 서비스 이름을 사용한다.

원본에는 wordpress 이미지와 mysql:5.7, DB 이름 wpdb, root 사용자, 두 개의 Named Volume, depends_on 설정을 사용한 기록이 있다. 아래는 당시 설정의 형태를 보존하되 비밀값을 외부 입력 참조로 바꾼 설명용 예제다. 그대로 운영용으로 배포하는 구성은 아니다.

```yaml
services:
  wordpress:
    image: wordpress
    restart: always
    ports:
      - "8008:80"
    volumes:
      - wordpress:/var/www/html
    depends_on:
      - db
    environment:
      WORDPRESS_DB_HOST: db
      WORDPRESS_DB_NAME: wpdb
      WORDPRESS_DB_USER: root
      WORDPRESS_DB_PASSWORD: ${LAB_DB_PASSWORD:?set lab password}
  db:
    image: mysql:5.7
    restart: always
    volumes:
      - db:/var/lib/mysql
    environment:
      MYSQL_DATABASE: wpdb
      MYSQL_ROOT_PASSWORD: ${LAB_DB_PASSWORD:?set lab password}
volumes:
  wordpress:
  db:
```

환경변수는 이미지의 애플리케이션 또는 진입점이 읽어 사용하는 설정이다. WordPress 쪽 DB 이름과 MySQL 초기화 시 생성하는 DB 이름이 맞아야 하고, 연결 계정 및 인증정보도 일치해야 한다. 기존 데이터가 있는 볼륨을 재사용하면 MySQL 초기화 환경변수를 바꾸는 것만으로 기존 계정이나 비밀번호가 자동 수정된다고 기대하면 안 된다.

> [!WARNING]
> mysql:5.7과 root 계정 사용은 당시 실습의 기록이다. 현재 운영에 그대로 적용하지 않는다. 지원 중인 호환 이미지 버전 및 데이터 업그레이드 경로를 확인하고 애플리케이션 전용 DB 사용자와 최소 권한을 사용한다. 실제 비밀값은 소스 저장소에 남기지 않는다.

## 9. Compose 의존성 이름 오류

WordPress 서비스 작성 중 다음 오류가 기록되었다.

```text
service "wordpress" depends on undefined service "DB": invalid compose project
```

depends_on에는 DB를 적었지만 services 아래 실제 서비스 이름은 db였다. 이름의 대소문자를 일치시키고 depends_on의 참조를 db로 수정했다.

```yaml
depends_on:
  - db
```

YAML 문법이 유효하더라도 Compose의 서비스 참조가 유효하지 않을 수 있다. 파일에 정의된 모든 서비스 이름과 실제 참조를 검토해야 한다.

아래 명령은 별도 프로젝트에서 설정을 점검할 때 사용한다. `config --quiet`는 구문과 모델을 검증하되 해석된 환경변수 값을 화면에 그대로 출력하지 않는 용도다. 이 명령이 DB 접속을 시험하는 것은 아니다.

```bash {class="copy-code"}
docker compose config --quiet
docker compose ps
```

## 10. 컨테이너 시작과 데이터베이스 준비 상태

WordPress와 MySQL을 실행한 뒤 처음 접속했을 때 Error establishing a database connection 화면이 표시되었다. 잠시 후 재접속하자 WordPress 설치 화면이 정상 표시되었다는 기록이 있다.

![단순 depends_on의 시작 순서와 service_healthy를 이용한 준비 상태 확인의 차이, 당시 WordPress 오류의 가능한 원인](../../images/kt-cloud-bootcamp-20260609/db-readiness.svg)

단순한 depends_on은 의존 서비스의 시작 순서를 관리한다. 그러나 데이터베이스 프로세스가 요청을 받아 정상적으로 인증·쿼리를 처리할 수 있는 상태까지 기다려 주는 것은 아니다.

| 상태 | 의미 |
| --- | --- |
| Created | 컨테이너가 만들어짐 |
| Running | 메인 프로세스가 실행 중 |
| Healthy | 설정된 healthcheck가 정상 조건을 충족 |
| 애플리케이션 응답 | 실제 서비스 요청에 정상 응답 |

당시 현상은 MySQL 초기화가 끝나기 전에 WordPress가 접속을 시도했을 가능성과 부합한다. 다만 당시 DB 로그 전체와 정확한 초기화 시점이 남아 있지 않으므로 그 원인을 독립적으로 확정할 수는 없다. DNS 오류, 인증 오류, DB 이름 오류도 유사한 화면을 만들 수 있다.

### 장애 분석 순서

| 점검 대상 | 확인할 내용 |
| --- | --- |
| 컨테이너 상태 | DB와 웹 컨테이너가 실행 중인가 |
| DB 로그 | 초기화 중인가, 오류 종료·재시작을 반복하는가 |
| 웹 로그 | 이름 해석 오류인지, 연결 거부인지, 인증 오류인지 |
| 네트워크 | 같은 네트워크에 연결되었고 db 이름이 해석되는가 |
| DB 연결 | 애플리케이션 권한으로 대상 DB에 쿼리할 수 있는가 |
| 사용자 화면 | 설치 또는 서비스 페이지가 정상 표시되는가 |

```bash {class="copy-code"}
docker compose ps
docker compose logs --tail=50 db
docker compose logs --tail=50 wordpress
```

로그에는 민감정보가 포함될 수 있다. 결과를 공유하기 전에 실제 접속 정보나 비밀값이 출력되지 않았는지 확인한다.

### Healthcheck와 시작 조건

복습용 개선 방향은 DB에 의미 있는 healthcheck를 설정하고 다음과 같이 의존 조건을 지정하는 것이다.

```yaml
depends_on:
  db:
    condition: service_healthy
```

이 설정이 동작하려면 db 서비스 자체에 healthcheck가 있어야 한다. 예를 들어 DB 컨테이너 안에서 전용 자격증명 파일을 읽어 SELECT 1 쿼리를 수행하는 검사를 정의할 수 있다. 실제 이미지에 사용 가능한 클라이언트 도구가 있는지, 파일 권한과 계정 권한이 올바른지 먼저 확인한다. 단순한 프로세스 또는 포트 응답 검사만으로 애플리케이션의 인증과 데이터베이스 준비 상태 전체를 증명할 수 없다.

> [!NOTE]
> service_healthy는 시작 단계의 의존성 확인이다. 실행 이후 DB가 중단될 수 있으므로 애플리케이션의 연결 재시도, 타임아웃, 모니터링과 복구 절차도 별도로 필요하다. 이번 수업에서 healthcheck를 추가해 재현 시험까지 수행했다는 기록은 없다.

## 11. 환경변수, Secret과 볼륨의 운영 경계

환경변수의 배열 형식과 매핑 형식은 같은 값을 표현할 수 있다. 그러나 YAML의 타입 해석, 변수 치환과 우선순위가 다를 수 있으므로 실제 적용값을 확인한다. 환경변수에 비밀값을 직접 기입하면 파일이나 컨테이너 검사 결과를 통해 노출될 위험이 있다.

| 전달 방식 | 고려할 점 |
| --- | --- |
| Compose 파일의 평문 값 | Git 이력, 백업, 공유 파일에 비밀정보가 남음 |
| 환경변수·env 파일 | 저장소 분리와 권한 제한 필요, 실행 환경 노출 가능 |
| Compose secrets | 허용된 서비스에 파일로 비밀값 제공 |
| 외부 Secret 관리 | 접근 정책, 회전, 감사 및 장애 시 복구 고려 |

WordPress와 MySQL의 공식 이미지는 일부 변수에 _FILE 접미사를 붙여 파일에서 값을 읽는 방식을 지원한다. 예를 들어 MySQL의 MYSQL_PASSWORD_FILE 또는 WordPress의 WORDPRESS_DB_PASSWORD_FILE이 이에 해당한다. 이미지 버전별 지원 범위를 확인한다. Compose의 로컬 파일 기반 secret을 Swarm secret의 클러스터 저장·전달 보호와 동일하게 간주하지 않는다. 로컬의 원본 secret 파일도 권한 및 백업 관리가 필요하다.

WordPress와 DB의 볼륨은 서로 다른 데이터를 보관한다. DB 파일을 파일 단위로 임의 복사하는 것보다 데이터베이스 일관성을 고려한 백업과 복원 방법을 준비한다.

> [!WARNING]
> docker compose down은 프로젝트의 컨테이너와 일반 네트워크를 제거할 수 있으며, -v 옵션을 추가하면 해당 프로젝트의 선언된 Named Volume과 연결된 익명 볼륨도 삭제할 수 있다. 외부 관리 볼륨 등은 별도 규칙이 적용된다. 데이터 초기화가 목적이 아니라면 삭제 옵션을 습관적으로 사용하지 않는다.

## 12. Elasticsearch와 Kibana

이전 학습에서 Elasticsearch와 Kibana를 단일 컨테이너 실행 명령으로 다뤘다면 이번에는 두 서비스를 Compose로 연결했다.

Elasticsearch(일래스틱서치)는 데이터를 색인하고 검색·집계하는 검색 및 분석 엔진이다. Kibana(키바나)는 Elasticsearch와 연결해 데이터를 조회·시각화하고 관리하는 웹 인터페이스다.

| 구성 요소 | 역할 |
| --- | --- |
| Elasticsearch | 문서 색인, 검색, 집계 |
| Logstash | 데이터 수집·변환·전달 파이프라인 |
| Kibana | 탐색, Dashboard, 관리 UI |
| Elastic Stack | 위 구성요소 및 수집·보안·관측 관련 제품을 포괄하는 생태계 |

ELK는 Elasticsearch, Logstash, Kibana의 첫 글자를 묶은 표현이다. 이날 실제 Compose에 배포한 것은 Elasticsearch와 Kibana 두 서비스다. Logstash 파이프라인까지 실행한 것으로 해석하면 안 된다.

| 기본 포트 | 용도 |
| --- | --- |
| 9200/TCP | Elasticsearch HTTP API |
| 9300/TCP | Elasticsearch 노드 간 transport 통신에 흔히 사용하는 포트 |
| 5601/TCP | Kibana 웹 UI |

실제 포트 및 TLS·인증 여부는 버전과 구성에 따라 달라질 수 있다. 특히 9300은 Kibana에서 사용하는 REST API 포트가 아니다.

## 13. docker run에서 Compose로 변환

수업에서는 기존 실행 명령의 옵션을 Compose 파일로 옮겼다.

| docker run 옵션 | Compose 구성 |
| --- | --- |
| 이미지 이름 | image |
| --restart always | restart |
| -p | ports |
| -e | environment |
| -v | volumes |
| --link | 같은 네트워크의 서비스 이름으로 대체 가능 |

원본에는 Elastic 공식 Registry의 Elasticsearch 및 Kibana 7.10.1 이미지를 이용한 기록이 있다. 아래는 당시 Compose 구조의 보안상 주의할 부분을 포함해 학습 이력으로 정리한 것이다. 최신 배포 절차나 실행 권장 예제가 아니다.

```yaml
services:
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:7.10.1
    restart: always
    ports:
      - "9200:9200"
      - "9300:9300"
    environment:
      - discovery.type=single-node
    volumes:
      - es-data:/usr/share/elasticsearch/data
  kibana:
    image: docker.elastic.co/kibana/kibana:7.10.1
    restart: always
    ports:
      - "5601:5601"
    environment:
      - ELASTICSEARCH_HOSTS=http://elasticsearch:9200
      - SERVER_HOST=0.0.0.0
    depends_on:
      - elasticsearch
volumes:
  es-data:
```

discovery.type=single-node는 단일 노드 구성을 위한 설정이다. 노드 한 개로 동작한다고 데이터 복제와 클러스터 장애 허용이 확보되는 것은 아니다. Kibana의 ELASTICSEARCH_HOSTS에는 Elasticsearch 서비스 이름과 내부 HTTP 포트를 지정했다. 기본 프로젝트 네트워크에서 이름을 해석할 수 있기 때문에 예전 --link를 유지할 필요가 없었다.

![Kibana가 Compose 내부 서비스명으로 Elasticsearch HTTP API 9200에 연결되고 es-data 볼륨에 저장되는 구조](../../images/kt-cloud-bootcamp-20260609/elastic-compose.svg)

> [!WARNING]
> 위 설정은 과거 실습 기록이다. 현재 Elastic Stack에서는 지원 중인 호환 버전, 인증, TLS, 메모리 및 커널 설정, 데이터 백업을 공식 배포 절차에 따라 확인해야 한다. 인증이 없는 HTTP API와 관리 화면을 공개망에 그대로 노출하지 않는다. 단일 노드에서 transport 포트까지 외부에 공개해야 하는 것도 아니다.

## 14. Compose 스키마 오류와 Elastic 실행 결과

초기 Compose 파일에는 최상위 키를 service로 작성한 오타가 있었다.

```text
additional properties 'service' not allowed
```

정상 키인 services로 수정했다. YAML의 들여쓰기가 맞더라도 서비스 정의 스키마에 맞지 않으면 Compose가 파일을 거부한다. 설정 파일을 고치고 먼저 모델을 검증한 다음 생성·실행 결과를 확인하는 습관이 필요하다.

원본에는 두 이미지가 다운로드되고 프로젝트의 기본 네트워크와 es-data 볼륨이 생성되었으며 두 컨테이너가 Started 상태가 되었다는 기록이 있다. Kibana의 License Management 화면에서 Basic 라이선스가 활성화되어 있다는 문구도 확인했다.

| 확인한 내용 | 검증 범위 |
| --- | --- |
| 이미지 Pulled | 지정 이미지 다운로드 |
| Network Created | 프로젝트 네트워크 생성 |
| Volume Created | 저장소 리소스 생성 |
| Container Started | 컨테이너 시작 |
| Kibana 라이선스 화면 | 웹 UI 접근 및 연결 상태의 일부 확인 |

Elasticsearch HTTP API에서 클러스터 정보 JSON을 확인하는 방법도 학습했다. 다만 원본에 실제 API 응답 전체, 색인된 문서 수, 클러스터 health 결과가 남아 있지 않으므로 그 검사까지 성공했다고 주장하지 않는다.

```bash {class="copy-code"}
docker compose ps
docker compose logs --tail=50 elasticsearch
docker compose logs --tail=50 kibana
```

복습에서는 인증 및 TLS 설정에 맞는 Elasticsearch API 요청으로 클러스터 상태와 테스트 문서 색인·검색까지 확인할 수 있다. 데이터가 존재하는 실환경에서 볼륨 삭제로 초기화하지 않는다.

## 15. Elastic Machine Learning과 운영 관측

수업 중 Kibana 라이선스 화면에서 고급 기능 체험 항목을 살펴보고 Machine Learning을 활용한 이상 탐지 개념을 학습했다.

예를 들어 정상적인 트래픽 패턴에서 HTTP 오류 비율이 갑자기 증가하거나, 시간대별 CPU 사용 패턴이 달라지는 현상을 찾아 조사 대상 후보를 선정할 수 있다. 로그인 실패 빈도나 응답 시간도 대상 데이터가 될 수 있다.

이상 탐지는 운영자가 확인할 신호를 제공한다. 이벤트 증가가 곧바로 공격이나 서버 장애의 원인임을 증명하지는 않는다. 배포 기록, 시스템 메트릭, 로그, 사용자 영향과 함께 검토해야 한다.

당시 화면의 라이선스 안내는 7.10.1 환경에서 관찰한 것이다. 최신 Elastic 기능별 라이선스나 체험 기간이 동일하다고 가정하지 않는다. 이날 실제 데이터 수집 파이프라인이나 ML 작업을 설정하고 탐지 결과를 검증했다는 기록은 없다.

## 16. Underlay와 Overlay 네트워크

여러 Docker 호스트가 클러스터를 이루려면 노드 사이에 실제 패킷 전달 경로가 있어야 한다. Underlay(언더레이)는 이러한 물리·가상 IP 기반 연결을 제공하는 하부 네트워크다. Overlay(오버레이)는 하부 연결 위에 터널 등을 이용해 구성한 논리적 네트워크다.

| 비교 | Underlay | Overlay |
| --- | --- | --- |
| 역할 | 노드 간 실제 패킷 전달 | 워크로드 간 논리적 연결 |
| 주소의 예 | 호스트·라우터의 IP | 가상 네트워크의 주소 |
| 구성 요소 | NIC, Switch, Router, IP 경로 | Tunnel Endpoint, 가상 스위치, 네트워크 식별자 |
| 장애의 예 | 링크 Down, 경로 단절 | 터널 설정 오류, 가상 네트워크 불일치 |

VXLAN(Virtual eXtensible Local Area Network, 브이엑스랜)은 L2 프레임을 UDP/IP 기반으로 캡슐화해 L3 네트워크 위에서 전달할 수 있게 하는 기술이다. 송신 호스트 쪽 Tunnel Endpoint가 외부 헤더를 붙이고 수신 쪽에서 제거한다. 외부 IP 경로는 Underlay가 처리하고, 내부 프레임의 논리적 연결은 Overlay가 담당한다.

캡슐화에는 헤더 오버헤드가 생긴다. Underlay MTU에 맞춰 실제 전달 가능한 크기를 고려하지 않으면 큰 패킷만 실패하는 문제나 단편화가 발생할 수 있다.

![두 호스트의 가상 워크로드 사이 Overlay 논리 연결과 Tunnel Endpoint가 Underlay IP 경로를 이용하는 캡슐화 구조](../../images/kt-cloud-bootcamp-20260609/underlay-overlay.svg)

> [!NOTE]
> Overlay는 Underlay를 없애는 기술이 아니다. 물리 네트워크의 경로, 지연, 손실 및 보안 정책의 영향을 그대로 받는다. 논리적 격리와 데이터 암호화도 다른 속성이다. Docker Overlay의 애플리케이션 데이터 암호화는 별도 설정 및 성능 검토가 필요하다.

## 17. SDN과 소프트웨어 정의 인프라

SDN(Software Defined Networking, 에스디엔)은 네트워크 정책과 제어를 소프트웨어로 프로그래밍할 수 있게 하는 접근 방식이다. 제어 영역과 패킷 전달 영역을 구분해 이해하면 가상 네트워크 관리 방식이 명확해진다.

| 영역 | 주요 역할 |
| --- | --- |
| Control Plane | 어떤 경로와 정책을 사용할지 결정 |
| Data Plane | 결정된 규칙으로 패킷 전달 |
| Management Plane | 구성, 상태 조회, 운영 관리 |

SDN에서 정책을 중앙의 논리적 제어 지점으로 관리할 수 있지만 물리적으로 반드시 하나의 서버에서 모든 결정을 수행한다는 뜻은 아니다. 제어 영역의 가용성과 데이터 영역의 지속 동작을 함께 고려한다.

수업에서는 인프라 전체를 소프트웨어로 관리하는 용어도 공부했다.

| 용어 | 의미 |
| --- | --- |
| SDC | Software Defined Compute: 컴퓨트 자원의 소프트웨어 기반 관리 |
| SDN | Software Defined Networking: 네트워크 연결·정책 제어 |
| SDS | Software Defined Storage: 저장 자원 및 정책의 소프트웨어 기반 관리 |
| SDDC | Software Defined Data Center: 컴퓨트·네트워크·스토리지 등을 통합 관리하는 데이터센터 접근 방식 |
| VNF | Virtual Network Function: 가상 환경에서 구현하는 네트워크 기능 |

이러한 분류는 개념적 구분이다. 실제 제품이 모든 영역을 통합하거나 모든 네트워크 기능이 특정 방식으로 구현된다고 단정하지 않는다. 이날은 Docker Swarm을 이해하기 위한 개념 학습이었으며, 별도의 SDN Controller 또는 VXLAN 기반 다중 테넌트 네트워크를 구축한 기록은 아니다.

## 18. Docker Swarm 클러스터 구성

Docker Swarm(도커 스웜)은 여러 Docker Engine을 하나의 클러스터로 관리하는 기능이다. Manager가 서비스의 원하는 상태를 관리하고 Scheduler가 작업을 배치하며 Worker가 할당된 작업을 실행한다. Manager도 Availability 등의 조건에 따라 workload를 실행할 수 있다.

당시에는 Manager 한 대와 Worker 세 대를 구성했다. 아래 IP와 이름은 공개용 예시이며, 역할과 실제 관찰된 배치 관계는 보존했다.

| 노드 | 예시 주소 | 역할 |
| --- | --- | --- |
| manager | 192.0.2.50 | Manager, Leader |
| worker1 | 192.0.2.51 | Worker |
| worker2 | 192.0.2.52 | Worker |
| worker3 | 192.0.2.53 | Worker |

Manager에서 초기화 명령을 실행하고, 출력된 가입 방법을 이용해 Worker들을 클러스터에 등록했다. 실제 가입 토큰이나 내부 주소는 공개하지 않는다.

```bash
docker swarm init --advertise-addr 192.0.2.50
```

위 명령은 해당 문서 주소를 실제 격리 실습망의 고정 주소로 바꿔 사용할 수 있는 구조 예시다. 기존 클러스터에 참여 중인 노드인지, Engine 버전과 네트워크 연결 상태가 맞는지 사전 확인한다. advertise-addr는 다른 노드가 Manager에 도달할 수 있는 주소로 지정해야 한다.

| 포트 | 통신 범위 및 역할 |
| --- | --- |
| TCP 2377 | Swarm 관리 통신 |
| TCP/UDP 7946 | 노드 간 발견 및 통신 |
| UDP 4789 | 기본 Overlay 데이터 경로 |
| TCP 8001 | 이날 nginx 서비스의 공개 포트 |

![Manager 한 대와 Worker 세 대의 Swarm 클러스터에서 Manager가 서비스 상태를 관리하고 Worker가 할당된 작업을 실행하는 구조](../../images/kt-cloud-bootcamp-20260609/swarm-cluster.svg)

> [!WARNING]
> 가입 토큰은 노드 등록에 필요한 비밀정보다. 명령 이력, 출력 로그 또는 스크린샷을 그대로 공개하지 않는다. Swarm 관리 및 Overlay용 포트는 신뢰할 수 있는 노드 사이에서만 허용하고 인터넷에 불필요하게 노출하지 않는다. 암호화된 Overlay를 사용할 때는 추가 프로토콜과 성능 조건도 고려한다.

## 19. Manager 가용성과 Quorum

Swarm의 Manager는 Raft 합의 방식을 이용해 클러스터의 상태를 관리한다. Quorum(쿼럼)은 상태 변경에 합의하기 위해 필요한 Manager 과반수다.

| Manager 수 | 필요한 과반수 | 허용 가능한 Manager 장애 수 |
| ---: | ---: | ---: |
| 1 | 1 | 0 |
| 2 | 2 | 0 |
| 3 | 2 | 1 |
| 4 | 3 | 1 |
| 5 | 3 | 2 |
| 7 | 4 | 3 |

필요 과반수는 floor(N/2)+1이며 Worker 수는 이 계산에 포함되지 않는다. 홀수 개의 Manager를 사용하는 이유는 동일한 장애 허용 수를 위해 필요한 노드 수를 효율적으로 관리하기 위해서다. Manager 수를 늘리면 합의 통신 오버헤드도 증가한다.

이번 구성은 총 네 노드지만 Manager는 한 대뿐이었다. 기존 Worker의 task가 실행 중인 상태에서 Manager가 중단되더라도 그 프로세스가 즉시 모두 종료되는 것은 아니다. 다만 새로운 배치, 상태 변경 및 장애에 따른 원하는 상태 복구에 제한이 생긴다. 여러 Worker를 갖춘 것만으로 관리 영역의 고가용성이 확보되지는 않는다.

## 20. 노드 상태와 Manager 전용 명령

Manager에서 docker node ls를 실행한 기록에는 Manager가 Leader이고 모든 노드가 Ready 및 Active로 나타났다.

| 노드 | STATUS | AVAILABILITY | MANAGER STATUS |
| --- | --- | --- | --- |
| manager | Ready | Active | Leader |
| worker1 | Ready | Active | |
| worker2 | Ready | Active | |
| worker3 | Ready | Active | |

Ready는 클러스터에서 확인되는 노드 상태이며 Active는 task 배치 대상으로 사용할 수 있음을 뜻한다. Ready/Active가 해당 노드의 모든 애플리케이션 정상 상태를 보장하지는 않는다.

Worker에서 docker node ls를 실행했을 때 다음 메시지가 표시되었다.

```text
This node is not a swarm manager.
```

노드의 클러스터 관리 권한이 없다는 정상적인 제약이다. 이 오류만으로 Worker가 클러스터에서 분리되었거나 Engine이 중단됐다고 판단하면 안 된다.

Manager에서 다음 조회 명령으로 상태를 확인할 수 있다. 노드 이름은 자신의 격리 실습 환경에 맞춘다.

```bash {class="copy-code"}
docker node ls
docker service ls
```

Manager 승격이나 강등은 단순 조회와 달리 합의 구성과 장애 허용 범위를 변경한다. 운영에서는 변경 전후 Manager 수와 과반수 조건, 장애 영역과 복구 절차를 검토해야 한다.

## 21. Swarm Service, Task와 배치 제약

Service(서비스)는 클러스터에 실행하고 싶은 workload의 원하는 상태를 정의한다. Task(태스크)는 Service를 만족시키기 위해 특정 노드에 배정되는 실행 단위이며, 이 실습에서는 각 Task가 nginx 컨테이너를 실행했다.

원본에 기록된 nginx 서비스 생성 명령은 다음과 같다. 서비스 생성은 클러스터 상태를 변경하므로 기존 서비스와 포트의 점유 여부를 확인한 새 실습 클러스터에서만 적용한다.

```bash
docker service create --replicas 2 \
  -p 8001:80 \
  --name web \
  --constraint 'node.role == worker' \
  nginx
```

| 옵션 | 의미 |
| --- | --- |
| --replicas 2 | 원하는 Task 수를 두 개로 설정 |
| -p 8001:80 | 서비스의 포트 80을 클러스터 포트 8001로 publish |
| --name web | Service 이름 지정 |
| --constraint | Task 배치 가능 노드를 Worker로 제한 |

이날 원본의 docker service ls에는 replicated 모드, REPLICAS 2/2 및 *:8001->80/tcp가 기록되어 있다. CLI의 REPLICAS 표시는 일반적으로 실행 중인 replica 수 / 원하는 replica 수를 보여준다. 두 값이 같다는 것은 해당 시점의 원하는 개수 충족을 뜻하며, 요청 성공률이나 데이터 복구를 증명하지 않는다.

처음 docker service ps에 서비스명을 주지 않아 인자가 필요하다는 오류가 발생했다. 이후 web을 지정해 Task를 조회했다.

```bash {class="copy-code"}
docker service ls
docker service ps web
```

원본의 실제 배치는 다음과 같았다.

| Task | 배치 노드 | 관찰 상태 |
| --- | --- | --- |
| web.1 | worker1 | Running |
| web.2 | worker2 | Running |

constraint는 Manager가 아닌 Worker에 배치하도록 제한했지만 항상 특정 Worker 한 대마다 하나씩 분산한다는 뜻은 아니다. Scheduler의 판단, 자원 및 배치 조건에 따라 실제 위치는 달라질 수 있다. 노드별 분산이 필수라면 지원되는 placement 조건과 장애 시험을 추가로 검토한다.

## 22. 모든 노드에서 8001 포트에 접속된 이유

이번 실습에서 가장 인상적이었던 부분은 nginx Task가 없는 노드에서도 웹페이지가 표시된 것이었다. Manager, worker1, worker2, worker3의 IP에 각각 8001 포트로 접속했으며 네 주소 모두 nginx 페이지가 열렸다는 기록이 있다.

| 접속한 노드 | nginx Task 존재 | 브라우저 결과 |
| --- | --- | --- |
| Manager | 없음 | nginx 페이지 표시 |
| worker1 | 있음 | nginx 페이지 표시 |
| worker2 | 있음 | nginx 페이지 표시 |
| worker3 | 없음 | nginx 페이지 표시 |

Routing Mesh(라우팅 메시)는 Swarm의 기본 ingress publish 방식에서 노드의 공개 포트로 들어온 요청을 해당 Service의 사용 가능한 Task로 전달하는 기능이다.

```text
Client
  |
  +--> manager:8001  (Task 없음)
  |
  +--> worker3:8001  (Task 없음)
           |
       Ingress Routing Mesh
           |
       +---+---+
       |       |
    worker1  worker2
     web.1    web.2
       :80     :80
```

실제 패킷 전달에는 노드 간 ingress 네트워크와 Swarm의 내부 서비스 전달 방식이 관여한다. 어느 노드에 접속했는지가 반드시 그 노드에 있는 Task로 요청이 전달된다는 뜻은 아니다.

### 단일 호스트 포트 매핑과 비교

| 구분 | 일반 Compose의 포트 매핑 | Swarm ingress publish |
| --- | --- | --- |
| 적용 범위 | 해당 Docker 호스트 | 클러스터의 접근 가능한 노드 |
| nginx 복제본 포트 | 같은 호스트에서는 충돌을 피해야 함 | Service 단위 포트를 여러 노드에서 수신 |
| Task가 없는 노드 | 별도 전달 구성 필요 | Routing Mesh로 Task에 전달 가능 |
| 외부 진입점 | Reverse Proxy/LB 별도 구성 가능 | 외부 LB와 Routing Mesh 조합 가능 |

Swarm에서도 publish mode를 host로 지정하면 기본 ingress mesh를 우회하고 Task가 실행 중인 노드에서 포트를 사용할 수 있는 구조가 된다. 두 모드의 접근 및 충돌 조건을 구분해야 한다.

![Task가 없는 Manager와 worker3를 포함해 네 노드 8001로 접근하면 ingress Routing Mesh가 worker1과 worker2의 nginx Task로 전달하는 구조](../../images/kt-cloud-bootcamp-20260609/swarm-routing-mesh.svg)

> [!RESULT]
> 이날 관찰한 것은 Task 두 개가 worker1과 worker2에 배치되었고, 네 노드의 공개 포트에서 nginx 페이지가 표시되었다는 결과다. Routing Mesh의 접근 경로를 확인했지만 부하분산 비율, 장애 발생 후 재배치 시간, 세션 유지 및 Manager 장애 복구까지 검증한 것은 아니다.

## 23. 서비스 접속 장애를 점검하는 순서

이날 실습 내용을 운영 장애 분석으로 연결하면 Compose와 Swarm에서 확인할 범위가 달라진다.

| 증상 | 먼저 확인할 사항 |
| --- | --- |
| Compose 파일이 거부됨 | YAML 구문, services 키, 서비스 참조 |
| Replica 확장 실패 | container_name, 공개 포트, 자원 여유 |
| Running인데 HTTP 실패 | 애플리케이션 로그, listen 포트, Health Check |
| WordPress DB 연결 오류 | 서비스명, DB 준비 상태, 인증, DB 이름 |
| Kibana 접근 오류 | Elasticsearch 연결, 버전, 인증·TLS, 로그 |
| Swarm 서비스 1/2 | Task의 배치 상태, 오류, constraint, 노드 자원 |
| 특정 노드의 공개 포트 접근 실패 | 실제 노드 경로, 방화벽, ingress publish 설정 |
| Worker의 관리 명령 거부 | Manager 전용 명령인지 확인 |

가상 네트워크 문제가 의심되더라도 먼저 하부 노드의 IP 경로를 확인한다. 관리 영역이 정상인지, Service가 원하는 replica 수를 유지하는지, 개별 Task가 실제 요청을 처리하는지 순서대로 확인한다. 클러스터 전체의 재시작이나 리소스 일괄 삭제는 기본 장애 대응 방법이 아니다.

## 24. 학습 결과와 다음 단계

| 학습 항목 | 당시 확인한 내용 | 추가 검증이 필요한 범위 |
| --- | --- | --- |
| Dockerfile 및 Registry | 지시어와 이미지 참조 구조 복습 | 별도 새 빌드 검증으로 간주하지 않음 |
| nginx Compose | 이름·포트 충돌 해결, 세 컨테이너 및 세 포트 응답 | 단일 진입점 LB, 호스트 장애 시험 |
| WordPress·MySQL | 서비스명 오류 수정, 초기 연결 오류 후 설치 화면 | DB 로그 기반 원인 확정, readiness·복구 시험 |
| Elasticsearch·Kibana | services 오타 수정, 두 컨테이너 시작, Kibana 화면 | API 상태·문서 색인·검색·보안·ML 검증 |
| Underlay·Overlay·SDN | 가상 네트워크와 소프트웨어 정의 인프라 이론 | 별도 사용자 정의 Overlay 구성 및 실측 |
| Swarm | 네 노드 가입, Task 2개, 네 노드 공개 포트 응답 | 장애 재배치·Manager HA·공유 저장소·롤백 시험 |

이번 실습은 컨테이너 여러 개를 실행하는 것에서 원하는 서비스 상태를 정의하고 노드 간에 전달하는 방식으로 학습 범위를 확장한 과정이었다. Compose에서 같은 호스트 포트가 충돌한 이유와 Swarm에서 Task가 없는 노드도 같은 서비스 포트를 받을 수 있었던 이유를 비교하면서 서비스와 실행 위치가 분리되는 의미를 이해했다.

다음 학습에서는 Swarm 서비스의 배치 제약을 더 구체적으로 관리하고, 여러 노드에서 공유 데이터가 필요한 경우와 업데이트·롤백을 다루게 된다.

## 참고 자료

- [Dockerfile reference](https://docs.docker.com/reference/dockerfile/)
- [Docker Compose services](https://docs.docker.com/reference/compose-file/services/)
- [Compose Deploy Specification](https://docs.docker.com/reference/compose-file/deploy/)
- [Compose project name](https://docs.docker.com/compose/how-tos/project-name/)
- [Compose networking](https://docs.docker.com/compose/how-tos/networking/)
- [Compose startup and shutdown order](https://docs.docker.com/compose/how-tos/startup-order/)
- [Docker Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)
- [Docker Compose down](https://docs.docker.com/reference/cli/docker/compose/down/)
- [Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/)
- [MySQL Official Image](https://hub.docker.com/_/mysql)
- [WordPress Official Image](https://hub.docker.com/_/wordpress)
- [Elastic Stack의 Docker Compose 설치](https://www.elastic.co/docs/deploy-manage/deploy/self-managed/install-elasticsearch-docker-compose)
- [Elastic Machine Learning 이상 탐지](https://www.elastic.co/docs/explore-analyze/machine-learning/anomaly-detection)
- [Elastic 제품 지원 종료 정책](https://www.elastic.co/support/eol)
- [RFC 7348 - VXLAN](https://www.rfc-editor.org/rfc/rfc7348)
- [Docker Overlay network driver](https://docs.docker.com/engine/network/drivers/overlay/)
- [Swarm 관리 및 Manager 가용성](https://docs.docker.com/engine/swarm/admin_guide/)
- [Swarm Service 동작 원리](https://docs.docker.com/engine/swarm/how-swarm-mode-works/services/)
- [Swarm Routing Mesh](https://docs.docker.com/engine/swarm/ingress/)
