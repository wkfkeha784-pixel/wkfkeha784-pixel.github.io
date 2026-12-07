---
title: "06.11 - Swarm Config·Secret·Stack 및 OpenStack 1-node 구축"
date: 2026-12-05
draft: false
record_period: "학습일 2026.06.11"
description: "Docker Swarm의 설정 파일·비밀정보 관리와 Elastic Stack 배포, OpenStack의 구성요소 및 Kolla-Ansible 1-node 구축 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 5주차"]
record_type: "daily"
study_date: "2026-06-11"
tags: ["KT Cloud Bootcamp", "Docker Swarm", "Docker Config", "Docker Secret", "Docker Stack", "OpenStack", "Kolla-Ansible"]
---

전날에는 Swarm 서비스의 배치 위치와 NFS 공유 저장소를 구성하고, 실행 중인 서비스를 갱신한 뒤 이전 설정으로 되돌렸다. 이날 오전에는 이미지와 설정 파일을 분리하는 Config, 비밀정보를 필요한 서비스에만 제공하는 Secret, 여러 서비스를 선언형 파일로 배포하는 Stack을 공부했다. 오후에는 컨테이너 운영에서 IaaS 플랫폼 구축으로 학습 범위를 넓혔다.

당시 학습 기록의 관찰 결과와 복습용 예제를 구분한다. 실제 실습 주소, 인증정보와 리소스 ID는 공개 기록에서 제외하거나 예시로 바꿨다. 과거 이미지 버전은 수업 당시의 학습 이력이며 현재 운영 권장 버전이 아니다. OpenStack 실습은 당일 배포 시도 후 오류로 보류되었다.

[부트캠프 5주차 학습기록](../kt-cloud-bootcamp-week-05/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 이미지, 설정, 비밀정보와 데이터의 분리

컨테이너 이미지는 애플리케이션을 실행하는 데 필요한 파일과 실행 설정을 제공한다. 같은 애플리케이션을 개발·검증·운영 환경에서 사용하더라도 설정이나 인증정보는 서로 다를 수 있다. 설정이 달라질 때마다 이미지를 다시 만들어 배포하는 방식은 관리할 이미지와 변경 범위를 늘린다.

| 관리 대상 | Swarm에서 사용하는 방식 | 변경할 때 고려할 내용 |
| --- | --- | --- |
| 애플리케이션 실행 파일 | Image | 빌드·배포·버전 및 Digest |
| 일반 설정 파일 | Config | 설정 버전과 적용 경로 |
| 비밀번호·인증 키 | Secret | 접근 권한, 전달 및 회전 |
| 실행 중 생성되는 데이터 | Volume | 영속성, 백업 및 복구 |
| 배치·네트워크·포트 | Service 또는 Stack | 원하는 상태와 배포 정책 |

Config와 Secret은 모두 서비스에 파일을 제공할 수 있지만 목적과 보호 범위가 다르다. Volume은 실행 중 변경하는 데이터를 보관할 수 있다는 점에서 별도의 관리 대상이다.

이번 오전 실습은 이미지를 바꾸지 않고 파일을 제공하는 방법과 여러 서비스의 설정을 한곳에서 관리하는 방법에 초점을 맞췄다.

## 2. Docker Config의 생성과 조회

Docker Config는 Swarm Service가 사용할 일반 설정 데이터를 클러스터에서 관리하는 객체다. 설정 파일을 모든 Worker의 특정 경로에 미리 복사하는 대신 필요한 Service에 Config를 연결한다. Swarm Manager에서 객체를 등록하고 Service 설정에서 사용할 대상을 지정한다.

원본에서 수행한 첫 실습은 민감하지 않은 문자열을 표준 입력으로 전달하는 방식이었다.

```bash
echo "test1=hello" | docker config create test1config -
```

| 요소 | 의미 |
| --- | --- |
| echo | 문자열 및 줄바꿈 출력 |
| Pipe | 앞 명령의 출력을 뒤 명령의 표준 입력에 연결 |
| docker config create | Swarm Config 객체 생성 |
| test1config | 객체 이름 |
| - | 파일 경로 대신 표준 입력 사용 |

Config 생성 후 ID가 출력되었으며 목록에서 test1config를 확인했다. 실제 리소스 ID는 생략한다.

Manager에서 다음 명령으로 객체 이름을 확인할 수 있다.

```bash {class="copy-code"}
docker config ls
```

상세 조회는 `docker config inspect test1config`로 수행했다. 일반 Config는 내용도 조회될 수 있으므로 실제 설정에 민감정보가 포함되어 있지 않은지 확인한 후 결과를 공유한다.

```json
{
  "Spec": {
    "Name": "test1config",
    "Labels": {},
    "Data": "dGVzdDE9aGVsbG8K"
  }
}
```

위 출력은 원본의 주요 필드만 남긴 축약 예시다. 이 값은 실제 Config 데이터인 test1=hello와 마지막 줄바꿈을 Base64로 표현한 것이다. 객체가 생성되었다는 사실과 해당 Config가 이미 컨테이너에 주입되었다는 사실은 다르다. 이 단계에서는 Config 등록과 조회까지만 확인했다.

## 3. Base64는 암호화가 아니다

Base64는 바이너리 데이터를 텍스트로 표현할 수 있게 하는 인코딩 방식이다. JSON처럼 문자열을 사용하는 데이터 교환 형식에서 파일 내용을 표현할 때 사용할 수 있다.

| 구분 | 목적 | 원문 복원 조건 |
| --- | --- | --- |
| 인코딩 | 데이터의 표현 형식 변환 | 형식에 맞게 디코딩 |
| 암호화 | 권한 없는 접근으로부터 기밀성 보호 | 적절한 키와 알고리즘 필요 |
| 해시 | 데이터에 대한 요약값 계산 | 일반적으로 원문 복원 목적이 아님 |

다음은 당시 Config에 사용한 공개 가능한 학습용 문자열을 복호화 키 없이 디코딩하는 예제다. 실제 비밀번호는 사용하지 않는다.

```bash {class="copy-code"}
printf '%s' 'dGVzdDE9aGVsbG8K' | base64 -d
```

```text
test1=hello
```

마지막 줄바꿈도 원래 데이터의 일부다. echo와 printf의 옵션에 따라 출력되는 줄바꿈이 달라지면 Base64 결과도 달라질 수 있다.

> [!WARNING]
> Base64로 보이는 값은 비밀정보가 보호되었다는 증거가 아니다. Config의 Data 필드는 다시 읽을 수 있다. 비밀번호와 API 키를 Base64로 바꿔 Config나 Git에 넣지 않는다.

## 4. 파일 기반 Config와 Label

두 번째 실습은 파일을 입력으로 사용했다. 먼저 HELLO라는 문자열을 Base64로 바꿔 파일에 저장했다.

```bash
echo "HELLO" | base64 > config2.json
docker config create --label TEST2=hi --label TEST3=nice \
  config2 ./config2.json
```

위 명령은 새 실습 디렉터리에서 사용할 것을 전제로 한다. 리다이렉션은 같은 이름의 기존 파일을 덮어쓸 수 있다.

파일명에는 json 확장자가 붙어 있지만 파일 내용은 JSON 문서가 아니라 Base64 문자열이다. Docker Config는 입력 파일을 확장자에 맞춰 파싱하거나 검증하는 기능이 아니다. 파일 내용을 데이터로 등록하고 서비스에 제공한다. 실제 애플리케이션이 JSON을 요구한다면 형식 검증은 별도로 수행해야 한다.

Config 객체에는 TEST2=hi와 TEST3=nice라는 Label을 지정했다. Label은 설정 파일 내부의 값이 아니라 객체를 분류하기 위한 메타데이터다.

| 항목 | 당시 값 |
| --- | --- |
| 객체 이름 | config2 |
| 입력 파일 | config2.json |
| Label | TEST2=hi |
| Label | TEST3=nice |
| 파일 내용 | SEVMTE8K 및 줄바꿈 |

운영에서는 환경, 서비스, 소유 팀, 설정 버전 등의 Label을 정해 관리할 수 있다. 객체 Label을 붙였다고 해서 Service의 환경변수나 Node Label이 자동 변경되는 것은 아니다.

## 5. Base64를 두 번 디코딩한 이유

앞선 문자열 Config에서는 원문을 바로 등록했다. 두 번째 실습에서는 원문을 먼저 인코딩한 파일을 등록했다. Docker inspect의 Data 필드에서 파일 내용을 다시 Base64 표현으로 확인했기 때문에 인코딩이 두 번 등장했다.

```text
HELLO + LF
  → 첫 번째 Base64 인코딩
SEVMTE8K + LF (config2.json의 실제 파일 내용)
  → Config 등록
  → inspect에서 파일 바이트를 Base64로 표현
U0VNVFRFOEsK
```

따라서 원본의 Data를 한 번 디코딩하면 파일 내용이 나오고, 다시 한 번 디코딩하면 최초 문자열이 나온다.

```bash {class="copy-code"}
printf '%s' 'U0VNVFRFOEsK' | base64 -d
printf '%s' 'U0VNVFRFOEsK' | base64 -d | base64 -d
```

| 디코딩 횟수 | 확인 결과 |
| ---: | --- |
| 0 | U0VNVFRFOEsK |
| 1 | SEVMTE8K |
| 2 | HELLO |

![HELLO 문자열을 먼저 Base64로 파일에 기록하고 Config inspect가 파일 바이트를 다시 Base64로 표현하는 과정](../../images/kt-cloud-bootcamp-20260611/config-double-base64.svg)

> [!RESULT]
> 원본에는 Config 목록, Label 및 Data 조회와 두 단계의 디코딩 결과가 기록되어 있다. 두 번 디코딩한 이유는 Docker가 모든 Config에 이중 암호화를 적용해서가 아니라 실습 파일을 먼저 인코딩했기 때문이다.

실제 서비스를 사용할 때 Docker가 애플리케이션이 원하는 내용으로 추가 디코딩해 주는 것은 아니다. 등록한 파일 내용이 어떤 형식인지 확인하고 그 형식에 맞춰 사용하는 것이 중요하다.

## 6. nginx에 Config로 index.html 주입

이번에는 텍스트를 등록하는 데서 나아가 nginx가 제공할 HTML 파일을 Config로 전달했다.

당시에는 curl -L로 외부 웹페이지의 HTML 응답을 받아 index.html로 저장했다. -L은 HTTP 리다이렉션을 따라가는 옵션이다. HTML 문서 하나를 다운로드한 것이므로 원본 사이트의 서버, 데이터베이스, 외부 API 및 정적 자산까지 복제한 것은 아니다. 내려받은 HTML에 포함된 외부 스크립트나 링크도 남아 있을 수 있다.

실습에서 사용한 외부 사이트의 HTML은 공개 원고에 재배포하지 않는다. 복습할 때는 아래처럼 직접 작성한 짧은 HTML을 사용하면 동작을 분리해 확인할 수 있다. 새 격리 디렉터리에서 실행하는 별도 예제이며 당시 원본 파일 내용은 아니다.

```bash
printf '%s\n' '<h1>Swarm config lab</h1>' > index.html
docker config create myconfig1 index.html
```

nginx의 기본 웹 루트에 Config를 연결하는 방법은 다음과 같다.

```bash
docker service create --replicas 1 --name myconfig1 \
  -p 8010:80 \
  --config source=myconfig1,target=/usr/share/nginx/html/index.html \
  nginx
```

| 옵션 | 역할 |
| --- | --- |
| --replicas 1 | 원하는 Task 수를 하나로 지정 |
| --name myconfig1 | Service 이름 지정 |
| -p 8010:80 | 공개 포트와 컨테이너 대상 포트 연결 |
| source | 등록된 Config의 이름 |
| target | 컨테이너 내부에서 제공할 파일 위치 |
| nginx | 실행할 이미지 |

이 Service는 이미지 안의 기존 index.html을 다시 빌드하지 않고 지정한 경로에서 Config 파일을 제공한다. 대상 파일의 읽기 권한 및 실제 nginx 설정의 document root가 맞아야 한다.

## 7. Config 주입 오류와 브라우저 확인

첫 시도에서 source와 target 사이에 쉼표 대신 점을 넣었다. 원본에 남은 오류의 핵심은 다음과 같다.

```text
config not found: myconfig1.target=/usr/share/nginx/html/index.html
```

| 입력 | 해석 |
| --- | --- |
| source=myconfig1.target=... | 잘못 연결된 Config 이름으로 해석 |
| source=myconfig1,target=... | 두 필드를 구분한 Config 주입 설정 |

쉼표로 수정해 Service를 생성한 뒤 Task가 Running 상태가 되었고 8010 포트에서 저장한 HTML을 기반으로 하는 화면이 표시되었다.

```bash {class="copy-code"}
docker config ls
docker service ls
docker service ps myconfig1
```

![Config myconfig1을 nginx의 index.html 경로에 제공하고 8010 공개 포트로 확인한 실습 구성과 source target 구분](../../images/kt-cloud-bootcamp-20260611/config-nginx-injection.svg)

> [!RESULT]
> 당시 브라우저의 접속 대상은 실습 노드의 8010 포트였으며 nginx 기본 페이지 대신 외부 사이트에서 받아 온 HTML 기반 화면이 표시되었다. 확인한 것은 Config 파일 주입 및 nginx의 응답이다. 해당 사이트 전체를 복제하거나 외부 연동까지 검증한 것은 아니다.

일반적인 ingress publish를 사용하면 실제 접근 가능한 Swarm 노드의 공개 포트에서 요청을 받을 수 있다. 단일 호스트 Port Publish와 동일하게 특정 Task의 실행 위치만으로 접근 가능한 노드를 결정하지 않는다.

## 8. Config 변경과 버전 관리

Swarm Config의 데이터는 생성 후 직접 덮어쓰는 방식으로 관리하지 않는다. 새로운 내용을 반영하려면 별도의 Config를 생성하고 Service가 참조하는 객체를 교체한다.

| 작업 단계 | 확인 사항 |
| --- | --- |
| 새 Config 생성 | 파일 형식·내용·버전·권한 |
| Service 참조 교체 | 이전·신규 Config 이름과 target |
| Task 교체 | 배치 및 실행 상태 |
| 실제 서비스 검사 | 새 설정 반영 및 응답 |
| 이전 Config 정리 | 현재 사용 여부와 롤백 필요성 |

예를 들어 nginx-conf-v1과 nginx-conf-v2처럼 설정 버전을 구분할 수 있다. 참조를 변경하는 작업은 Service 업데이트에 해당하므로 기존 Task가 교체될 수 있다.

이전 Config가 Service의 복구에 필요하다면 참조 관계를 확인하고 보존한다. 새 설정을 등록했다는 이유만으로 기존 객체를 즉시 삭제하지 않는다. 이날 실습에서 실제로 Config 버전 교체 및 장애 롤백까지 수행한 기록은 없다. 위 표는 실습을 운영 방식으로 확장한 복습 내용이다.

## 9. Docker Secret과 Config의 보호 범위

MySQL이나 API 서비스는 실행 중 인증정보가 필요할 수 있다. 평문 비밀번호를 이미지 또는 배포 파일에 기록하면 다른 사용자가 이미지나 Git 이력, 관리 로그를 통해 볼 위험이 있다.

Docker Swarm Secret은 민감한 데이터를 클러스터에서 관리하고 허용된 Service Task에 제공하기 위한 기능이다.

| 구분 | Config | Secret |
| --- | --- | --- |
| 목적 | 일반 설정 데이터 | 인증정보 등 민감 데이터 |
| inspect | 설정 내용이 Base64로 표시될 수 있음 | 실제 Secret 내용은 표시되지 않음 |
| Linux 컨테이너 | 지정 경로에 파일로 제공 | 기본적으로 /run/secrets 아래 파일로 제공 |
| 데이터 변경 | 새로운 객체와 참조 변경 | 새로운 객체와 참조 변경 |
| 접근 경계 | 허용된 Task 및 관리 권한 | 허용된 Task 및 관리·컨테이너 접근 권한 |

Docker는 Swarm Secret의 저장 및 노드 사이 전달 과정에 보호 장치를 사용한다. Linux에서는 허용된 Task의 Secret 파일이 메모리 기반 파일시스템에 제공되는 방식으로 동작한다. Windows 컨테이너는 구현과 제한이 다르므로 이 설명을 그대로 적용하지 않는다.

> [!WARNING]
> Secret은 애플리케이션에 값을 제공해야 하므로 컨테이너 내부의 적절한 권한을 가진 프로세스는 해당 파일을 읽을 수 있다. Docker 관리 권한, exec 권한, 호스트 접근 및 백업을 별도로 보호해야 한다. inspect 결과에서 값이 보이지 않는 것만으로 전체 시스템의 비밀정보 노출이 차단되는 것은 아니다.

## 10. Secret 생성 및 이름 연결

원본에서는 먼저 문자열 Secret을 만들어 목록과 inspect 출력에 실제 값이 노출되지 않는 것을 확인했다. 이어서 MySQL에 연결하기 위한 mysql_pwd라는 이름을 사용했다. 처음 사용한 Secret 이름과 Service에서 참조할 source 이름이 다르면 연결할 객체를 찾지 못할 수 있다.

실제 실습 비밀번호는 원고에 포함하지 않는다. 복습 예제로는 보호된 입력 파일을 읽어 Secret을 등록하는 구조를 사용할 수 있다.

```bash
docker secret create mysql_pwd ./mysql-root.secret
```

위 파일은 별도로 안전하게 준비한 비밀정보 입력 파일을 의미한다. 파일을 Git에 넣거나 공유하지 않고 접근 권한과 보존 기간을 제한해야 한다. 새 실습 환경에서 해당 이름의 Secret이 존재하지 않는 상태를 전제로 한다.

```bash {class="copy-code"}
docker secret ls
docker secret inspect mysql_pwd
```

당시 inspect 출력에서 Name과 Labels 등 메타데이터는 확인할 수 있었지만 Config와 달리 Data 값이 나타나지 않았다.

| 참조 위치 | 역할 |
| --- | --- |
| source=mysql_pwd | Swarm에 등록된 Secret 이름 |
| target=mysql_password | 컨테이너 내부에서 사용할 파일 이름 |
| /run/secrets/mysql_password | Linux 컨테이너에서 제공되는 파일 경로 |

source와 target은 서로 같아야 하는 값이 아니다. source는 기존 객체를 정확하게 참조하고 target은 애플리케이션이 읽을 파일명이나 경로에 맞춰 지정한다.

## 11. MySQL의 _FILE 환경변수

이전 WordPress·MySQL Compose 실습에서는 DB 비밀번호를 환경변수로 전달했다. 이번에는 MySQL 이미지의 초기화 스크립트가 Secret 파일에서 값을 읽도록 지정했다.

원본에 기록된 최종 Service 생성 형태는 다음과 같다. 실제 Secret 값은 필요하지 않으므로 명령에 포함하지 않았다.

```bash
docker service create --name sql \
  --secret source=mysql_pwd,target=mysql_password \
  -e MYSQL_DATABASE=testdb \
  -e MYSQL_ROOT_PASSWORD_FILE=/run/secrets/mysql_password \
  mysql:5.7
```

| 항목 | 의미 |
| --- | --- |
| MYSQL_DATABASE | 최초 초기화 시 만들 데이터베이스 이름 |
| MYSQL_ROOT_PASSWORD_FILE | root 비밀번호를 읽을 파일 경로 |
| mysql:5.7 | 당시 사용한 이미지 버전 |

_FILE은 Docker 자체가 임의의 환경변수를 파일에서 읽어 주는 공통 규칙이 아니다. 해당 이미지의 Entrypoint 또는 애플리케이션에서 지원해야 하는 인터페이스다. MySQL 공식 이미지는 지정된 초기화 환경변수에서 이러한 방식의 입력을 지원한다.

이미 데이터 디렉터리가 초기화되어 있다면 새 Secret을 연결한다고 기존 DB의 사용자 비밀번호가 자동 변경되지 않을 수 있다. DB 내부 인증정보 변경과 애플리케이션 설정 갱신, 이전 연결 정리까지 포함하는 회전 계획이 필요하다.

![Swarm Secret의 source와 target 파일, MySQL ROOT PASSWORD FILE 환경변수의 경로 참조 및 inspect에 실제 값이 표시되지 않는 경계](../../images/kt-cloud-bootcamp-20260611/secret-mysql-file.svg)

> [!WARNING]
> mysql:5.7 및 root 초기화 계정은 과거 실습 기록이다. 실제 운영에는 지원되는 호환 버전과 애플리케이션 전용 계정, 최소 권한, 데이터 백업 및 업그레이드 절차를 적용한다. Secret을 교체하는 것과 DB 비밀번호를 실제로 변경하는 것을 구분한다.

## 12. MySQL Service 오류와 정상 실행 확인

원본에는 서비스 생성 과정에서 세 가지 오류가 발생한 기록이 있다.

| 오류 | 해당 단계 | 해석 및 대응 |
| --- | --- | --- |
| "=" is not a valid repository/tag | 이미지 이름 해석 | 이미지 대신 잘못된 인자가 전달됨 |
| Detected task failure | Task 실행 | Service 생성 이후 컨테이너 실행 실패 |
| service sql already exists | 재생성 | 이전 실패 과정에서 Service 객체가 남음 |

첫 오류는 이미지 위치에 등호가 들어간 명령을 올바른 이미지 참조로 수정하는 문제였다. 두 번째 오류는 원본에 나타난 Task 실패이며, 당시 남은 메시지만으로 실패 원인이 인증정보나 이미지 실행 오류 중 어느 것인지 독립적으로 확정하기는 어렵다.

Service 생성과 Task 실행은 별개다. 실패 이후 같은 이름으로 새 Service를 만드는 대신 기존 객체의 상태와 설정을 확인해야 한다.

```bash {class="copy-code"}
docker service ls
docker service ps sql --no-trunc
docker secret ls
```

추가로 Service 로그를 조회할 수 있지만 로그에 인증정보와 내부 연결 주소가 포함될 수 있으므로 공유 전 확인한다.

원본에서는 실패한 실습용 Service를 정리한 뒤 다시 생성했다. 실제 운영 Service라면 바로 삭제하지 않고 영향도와 데이터 위치, 복구 경로를 먼저 확인하고 수정 또는 롤백을 검토한다.

최종적으로 sql.1 Task가 Manager에서 Running 상태가 되었고 MySQL 컨테이너가 실행 중인 것을 확인했다. 당시에는 컨테이너 내부 Secret 파일의 실제 내용을 읽어 주입을 검증했지만 그 값과 출력은 공개하지 않는다. 파일 존재 및 읽기 가능 여부를 확인하고 실제 응용 계정으로 필요한 DB 연결을 검증하는 방식을 권장한다.

> [!RESULT]
> 실제 기록은 MySQL Task 실행 및 Secret 파일 주입 확인까지다. 데이터베이스 쿼리, 인증정보 회전, 장애 시 데이터 복원까지 성공했다고 주장하지 않는다.

## 13. Elastic Stack을 Swarm에 배포

6월 9일에는 Elasticsearch와 Kibana를 일반 Compose로 실행했다. 이번에는 두 서비스를 Swarm의 Stack으로 구성했다. 이전 실습과 마찬가지로 Logstash까지 배포한 것은 아니다.

| 항목 | 당시 Stack 구성 |
| --- | --- |
| Stack 이름 | yml |
| Elasticsearch Service | yml_es |
| Kibana Service | yml_kibana |
| 이미지 버전 | 7.17.7 |
| 공개 포트 | Elasticsearch 9200 / Kibana 5601 |
| 배치 방식 | Global 및 Manager 조건 |
| 데이터 | local Driver의 data 볼륨 |
| 네트워크 | es-bridge라는 이름의 Overlay |

Global은 조건을 충족하는 활성 노드마다 Task를 배치하는 방식이다. 당시 클러스터에는 Manager 한 대만 있었으므로 Manager 조건을 만족하는 Task가 한 개씩 실행되는 구조였다. Manager가 여러 대로 늘어나면 이 조건은 여러 Task를 생성할 수 있다. single-node Elasticsearch를 Global로 배치하는 것이 다중 노드 클러스터 구성이나 자동 HA를 뜻하지 않는다.

원본의 주요 속성을 정리한 아래 YAML은 과거 학습 환경을 설명하기 위한 예제다. Stack의 기존 v3 호환 형식을 표시하고, 원본의 노드 주소를 문서용 주소로 바꿨다. 그대로 신규 운영 환경에 적용할 설정이 아니다.

```yaml
version: "3.8"
services:
  es:
    image: docker.elastic.co/elasticsearch/elasticsearch:7.17.7
    environment:
      - node.name=single
      - cluster.name=standalone
      - discovery.type=single-node
    volumes:
      - data:/usr/share/elasticsearch/data
    ports:
      - "9200:9200"
    networks:
      - es-bridge
    deploy:
      mode: global
      placement:
        constraints:
          - node.role == manager
      restart_policy:
        condition: on-failure
        max_attempts: 3

  kibana:
    image: docker.elastic.co/kibana/kibana:7.17.7
    ports:
      - "5601:5601"
    environment:
      - ELASTICSEARCH_HOSTS=["http://192.0.2.50:9200"]
    networks:
      - es-bridge
    deploy:
      mode: global
      placement:
        constraints:
          - node.role == manager
      restart_policy:
        condition: on-failure
        max_attempts: 3

volumes:
  data:
    driver: local

networks:
  es-bridge:
    driver: overlay
```

원본의 es-bridge는 네트워크 이름이며 Driver가 bridge라는 뜻은 아니다. 최종 설정에서는 overlay를 사용했다.

당시 Kibana 설정은 노드 IP와 공개된 Elasticsearch 포트를 참조했다. 같은 Overlay에 연결된 서비스라면 내부 서비스명 es와 내부 포트 9200을 이용하는 설계를 검토할 수 있다. 이 방식으로 변경한 뒤 실제 접속을 검증했다는 기록은 없으므로 복습용 개선 방향으로만 제시한다.

일반 Compose에서 사용하는 depends_on을 Stack의 DB·API 준비 상태 보장 기능으로 사용하면 안 된다. Stack은 지원하는 설정 범위와 동작 방식이 다르다. 위 예제는 원본의 depends_on을 그대로 옮기지 않았으며, 실제 서비스에서는 연결 재시도와 상태 검증이 필요하다.

> [!WARNING]
> Elastic 7.17.7은 당시 학습용 이미지다. 현재 지원 정책과 호환 버전, 인증·TLS, 데이터 백업, 메모리 및 커널 요구사항을 확인한다. 인증 없는 Elasticsearch API 및 Kibana 관리 화면을 외부에 노출하지 않는다. 운영 데이터는 해당 노드의 로컬 볼륨에만 의존하지 않도록 장애와 복구 요구사항에 맞춰 설계한다.

## 14. Stack 배포 중 발생한 세 가지 설정 오류

Stack의 YAML은 들여쓰기가 맞는 것만으로 충분하지 않다. 지원되는 스키마, 제약 표현식과 실제 네트워크 Scope도 맞아야 한다.

### 배치 제약의 속성명과 연산자

초기 설정에는 constraint 또는 node.role = manager처럼 잘못된 표현이 있었다.

```text
services.es.deploy.placement Additional property constraint is not allowed
constraint expected one operator from ==, !=
```

올바른 형태는 다음과 같다.

```yaml
deploy:
  placement:
    constraints:
      - node.role == manager
```

### restart_policy의 위치

restart_policy를 services.kibana 바로 아래에 작성했을 때 허용되지 않는 속성이라는 오류가 발생했다.

```yaml
deploy:
  restart_policy:
    condition: on-failure
    max_attempts: 3
```

Swarm Stack의 재시작 정책은 deploy 하위에서 정의한다. max_attempts는 재시작 정책에 대한 제한이며 애플리케이션 전체 복구 시간이나 장애 발생 횟수를 보장하지 않는다.

### Bridge와 Overlay의 Scope

초기 설정에서는 es-bridge의 Driver로 bridge를 사용했다. Swarm Service에서 사용할 수 없는 네트워크 Scope라는 오류가 발생해 overlay로 수정했다.

```yaml
networks:
  es-bridge:
    driver: overlay
```

| 오류 범위 | 확인할 대상 |
| --- | --- |
| Additional property constraint | 속성 이름 |
| constraint expected one operator | 조건식 비교 연산자 |
| Additional property restart_policy | YAML의 속성 위치 |
| network cannot be used with services | 네트워크의 Driver와 Scope |

![Elastic Stack의 배치 제약 키와 비교 연산자, restart_policy 위치, Bridge 네트워크 범위 오류를 수정한 과정](../../images/kt-cloud-bootcamp-20260611/elastic-stack-errors.svg)

> [!TROUBLESHOOT]
> 이 오류들은 각각 다른 검증 단계에서 발생했다. YAML 스키마 오류부터 해결한 뒤 서비스 및 네트워크 생성 상태를 확인해야 한다. 이전 시도가 일부 리소스를 생성했을 수 있으므로 실제 남은 리소스를 조회하고, 필요한 정리 작업만 수행한다. 기존 Stack이나 볼륨을 일괄 삭제하는 것을 기본 대응으로 삼지 않는다.

## 15. Elastic Stack의 배포 결과

원본에서는 elk.yml을 수정한 후 다음 명령으로 배포했다.

```bash
docker stack deploy -c elk.yml yml
```

명령의 마지막 yml은 파일 확장자가 아니라 Stack 이름이다. 이 이름은 생성되는 Service와 네트워크 등에 붙는 접두어의 기준이 된다.

```bash {class="copy-code"}
docker stack ls
docker stack services yml
docker stack ps yml
docker network ls
```

당시 학습 기록에는 9200 포트의 Elasticsearch 접속 확인과 5601 포트의 Kibana 화면에서 Explore on my own을 선택한 내용이 남아 있다. 원본의 Elasticsearch 응답 예시에서는 cluster_name이 standalone이고 버전은 7.17.7이었다. 이 JSON은 원본에 정리된 예시이며 실제 응답 원문 전체의 보존 여부와는 구분한다.

| 검증 대상 | 확인 범위 |
| --- | --- |
| Stack 및 Service 목록 | 배포 객체와 복제 상태 |
| Task 상태 | 배치 및 실행·실패 상태 |
| Overlay 목록 | 네트워크 Driver·Scope |
| Elasticsearch API 접속 | HTTP 응답과 클러스터 정보 확인 |
| Kibana 초기 화면 | 웹 UI 접근 |

Kibana Dev Tools에서 GET /로 Elasticsearch 연결을 추가 확인하는 방법도 학습했다. 실제 색인 데이터의 생성·검색 결과, 전체 클러스터 health, Logstash 파이프라인, 다중 노드 장애 복구까지 검증했다는 기록은 없다.

## 16. 과제 준비: HAProxy, nginx와 Portainer

오전 마지막에는 HAProxy를 외부 요청의 진입점으로 사용하고 Worker의 nginx Task 두 개로 전달하는 과제를 미리 살펴봤다. Portainer를 관리 UI로 연결하는 것도 과제 조건에 포함되어 있었다.

| 구성 요소 | 계획된 역할 |
| --- | --- |
| HAProxy | Manager에 Task 1개, 공개 HTTP 진입점 |
| nginx | Worker에 Task 2개, 내부 웹 서비스 |
| app_net | 두 Service를 연결하는 Overlay |
| Docker Config | HAProxy 설정 파일 주입 |
| Portainer | Docker 리소스 관리 UI |

강의 자료의 HAProxy 설정에서 핵심적인 부분은 다음과 같다.

```text
frontend http_front
  bind *:80
  default_backend nginx_backend

backend nginx_backend
  balance roundrobin
  server nginx nginx:80 check
```

`frontend`는 외부 연결을 받을 설정, `backend`는 전달할 서버 그룹을 정의한다. `check`는 서버의 상태를 검사하도록 지정한다. 단순 TCP 상태 검사와 실제 HTTP 콘텐츠를 검증하는 상태 검사는 구분해야 한다.

이 예제의 `backend`에는 `nginx`라는 Service 이름을 바라보는 `server` 항목 하나가 있다. 기본 **Swarm VIP** 방식에서는 이 이름이 Service의 가상 IP로 해석될 수 있다. 따라서 HAProxy의 `roundrobin` 자체가 두 nginx Task의 개별 주소를 관리하며 정확하게 분배한다고 단정할 수 없다. Task별로 직접 상태 검사 및 트래픽 제어가 필요하면 서비스 디스커버리 방식, DNS 갱신, HAProxy `server-template` 등과 함께 검토한다.

과제의 Stack 파일은 nginx에 별도 공개 포트를 두지 않고 HAProxy만 80번 포트를 Publish하며, 두 서비스에 같은 app_net을 연결하는 구조다. HAProxy 설정 파일은 Config로 등록하여 `/usr/local/etc/haproxy/haproxy.cfg`에 제공한다.

**Manager에 HAProxy Task를 배치하는 것**과 **Manager에서만 공개 포트를 수신하는 것**은 다르다. 기본 `ingress` 모드라면 다른 접근 가능한 노드도 해당 공개 포트를 통해 요청을 전달할 수 있다. 특정 노드만 진입점으로 사용하려면 publish mode, 방화벽 및 외부 접근 경로를 별도로 설계한다.

### Portainer 연결의 추가 조건

과제에는 독립 컨테이너로 Portainer를 실행해 같은 Overlay에 연결하는 방향이 포함되어 있었다. 이 경우 해당 Overlay가 attachable로 생성되어 있는지 확인해야 한다. 일반 Swarm 서비스용 Overlay에 독립 컨테이너가 언제나 직접 참여할 수 있는 것은 아니다.

또한 Docker 소켓을 Portainer에 연결하면 Docker Engine에 대한 강한 관리 권한이 부여될 수 있다. 단순한 웹 UI의 파일 접근처럼 취급하지 않는다. 실제 운영에서는 공식 설치 방법, Agent 구성, 관리 네트워크 접근 제한, 인증과 TLS, 데이터 보존 방식을 함께 검토한다.

![HAProxy nginx Portainer 과제 사전 학습 구조, 공개 포트에서 HAProxy를 거쳐 nginx 서비스 VIP와 Task로 전달되는 개념도](../../images/kt-cloud-bootcamp-20260611/haproxy-assignment.svg)

> [!NOTE]
> 이날 기록은 HAProxy·nginx·Portainer 과제의 사전 학습이다. 과제의 실제 배포 성공, 두 backend의 개별 분산 비율, Portainer 접속 성공 및 장애 시험은 당일 완료 결과로 기록하지 않는다.

오전에는 Config와 Secret을 개별 Service에 연결한 뒤 Stack으로 배포 구성을 묶는 방법을 공부했다. 이러한 이미지·네트워크·설정·인증정보의 분리 개념은 오후에 OpenStack을 구성할 때도 다시 등장한다.

## 17. 클라우드 서비스 모델과 배포 모델

오후에는 NIST(National Institute of Standards and Technology, 미국 국립표준기술연구소)의 클라우드 정의를 바탕으로 클라우드 플랫폼이 제공하는 범위를 공부했다. NIST SP 800-145는 클라우드의 핵심 특성을 주문형 셀프서비스, 폭넓은 네트워크 접근, 자원 공동 활용, 신속한 탄력성, 사용량 측정으로 설명한다.

가상 머신을 사용하는 것만으로 이 특성이 모두 충족되는 것은 아니다. 사용자가 자원을 요청하고 필요한 시간에 배치·확장·반납할 수 있는 관리 체계도 필요하다.

### 서비스 모델

| 모델 | 제공자가 주로 관리하는 영역 | 사용자가 주로 관리하는 영역 |
| --- | --- | --- |
| On-Premises | 계약에 따라 일부 위탁 가능 | 물리 장비부터 애플리케이션까지 |
| IaaS | 컴퓨트·스토리지·네트워크 및 가상화 기반 | Guest OS, 런타임, 애플리케이션, 데이터 |
| PaaS | 인프라, OS와 실행 플랫폼 | 애플리케이션 및 데이터 |
| SaaS | 애플리케이션과 그 실행 기반 | 사용자 설정, 계정, 데이터 이용 |

IaaS(Infrastructure as a Service)는 인프라 자원을 서비스 형태로 제공하고, PaaS(Platform as a Service)는 애플리케이션 개발과 실행에 필요한 플랫폼을 제공한다. SaaS(Software as a Service)는 완성된 소프트웨어를 서비스로 제공한다.

On-Premises는 자원을 자체 환경에 배치하는 방식이며 NIST의 세 가지 클라우드 서비스 모델에 포함되는 네 번째 서비스 모델은 아니다. 표는 책임 범위를 비교하기 위한 것이다. 실제 보안 책임은 제공자, 계약, 사용 서비스 및 구성에 따라 달라진다.

### 배포 모델

| 모델 | 사용 범위 |
| --- | --- |
| Private Cloud | 특정 조직이 독점적으로 사용하는 클라우드 |
| Community Cloud | 공통 요구사항을 가진 특정 조직 집단이 공동 사용 |
| Public Cloud | 일반 사용자에게 제공되는 클라우드 |
| Hybrid Cloud | 독립된 클라우드 환경을 연결하고 데이터 또는 애플리케이션 이동을 지원 |

Private Cloud를 반드시 조직 내부 건물에 설치해야 하는 것은 아니다. 외부 사업자가 운영하는 환경도 특정 조직을 위한 Private Cloud가 될 수 있다. Hybrid Cloud 역시 단순히 두 종류의 서버를 함께 보유하는 것보다 환경 사이의 연동과 운영 경계를 고려해야 한다.

## 18. OpenStack의 위치와 운영 비용

OpenStack(오픈스택)은 컴퓨트, 네트워크 및 저장 자원을 API로 관리할 수 있도록 구성된 오픈소스 클라우드 인프라 플랫폼이다. 수업에서는 이를 이용해 Private IaaS 환경을 직접 구축하는 흐름을 공부했다.

2010년 NASA와 Rackspace의 참여로 시작된 프로젝트이며 이후 여러 커뮤니티와 기업이 개발에 참여해 왔다. 초기 Austin부터 여러 릴리즈가 공개되었으며 현재 사용하는 배포판, 서비스별 릴리즈, 유지보수 상태는 공식 릴리즈 기록을 기준으로 확인한다. 당시 실제 설치 명령은 개발 브랜치를 대상으로 했으므로 특정 정식 릴리즈가 설치되었다고 단정하지 않는다.

| 비교 | 제공되는 Public IaaS 이용 | OpenStack 직접 구축 |
| --- | --- | --- |
| 물리 인프라 | 사업자가 제공 | 운영자가 준비·관리하거나 위탁 |
| 자원 API | 사업자가 운영 | 운영자가 배포·관리 |
| 사용자 관점 | VM·네트워크·볼륨 요청 | 구축 후 동일한 유형의 자원 요청 가능 |
| 장애 대응 | 서비스 책임 범위에 따라 분담 | 플랫폼과 하부 자원 운영 책임 필요 |
| 비용 | 이용료 및 계약 비용 | 하드웨어·전력·회선·인력·지원 비용 |

OpenStack은 Private Cloud에만 쓰이는 소프트웨어는 아니다. 사업자가 이를 기반으로 Public Cloud를 제공할 수도 있다. 반대로 OpenStack을 설치했다고 그 환경의 운영 자동화와 보안, 가용성이 자동으로 완성되는 것도 아니다.

오픈소스 라이선스로 배포된 소프트웨어의 사용과 실제 인프라의 총소유비용(TCO, Total Cost of Ownership)은 구분한다. 운영 인력, 용량 계획, 모니터링, 업데이트, 장애 복구 및 보안 유지가 필요하다.

수업에서는 OpenStack과 Apache CloudStack 같은 IaaS 관리 플랫폼의 존재도 비교했다. 특정 클라우드 사업자의 실제 내부 구현을 제품 이름만으로 추정하지 않는다.

## 19. 모듈형 아키텍처와 공통 인프라

전날 공부한 SDDC(Software Defined Data Center)는 데이터센터 자원을 소프트웨어로 제어하는 개념이다. OpenStack은 API 요청에 따라 가상 머신, 네트워크, 이미지와 저장소 등을 관리하는 서비스들의 조합으로 이를 구현하는 접근 방식 중 하나다.

OpenStack은 단일 프로세스가 아니라 역할별 서비스를 포함한다. 서비스 API, 작업을 수행하는 프로세스, 가상화 계층과 공통 인프라 사이의 연결을 이해해야 한다.

| 공통 구성 요소 | 담당하는 기능 |
| --- | --- |
| MariaDB | 서비스 상태 및 메타데이터의 관계형 저장소 |
| RabbitMQ | 서비스 내부 RPC 및 알림 등 메시징 |
| HAProxy | 서비스 Endpoint의 연결 중계 |
| Keepalived | VIP 관리와 구성에 따른 장애 전환 |
| ProxySQL | 사용하는 구성에서 SQL 연결을 중계하는 프록시 |
| KVM·libvirt | 일반적인 Linux 기반 VM 실행 및 관리 |
| Open vSwitch | 가상 스위치와 네트워크 데이터 전달 |

MariaDB는 OpenStack이 사용자에게 제공하는 모든 블록 디스크와 객체 데이터를 저장하는 DB가 아니다. 서비스 구성, 자원 정보와 작업 상태 등의 메타데이터를 다룬다. 실제 VM 디스크와 이미지·볼륨은 설정한 별도의 저장소에 존재할 수 있다.

공통 서비스에 장애가 생기면 여러 OpenStack 서비스의 API 요청이 실패할 수 있다. 컨테이너가 실행 중이라는 사실만으로 API 인증, RPC, DB 접근이 정상이라고 판단하지 않는다.

![OpenStack의 사용자 API와 역할별 서비스, 공통 메타데이터 DB 및 메시징과 실제 가상화 저장소 네트워크 자원의 개념 구조](../../images/kt-cloud-bootcamp-20260611/openstack-modular.svg)

## 20. RabbitMQ와 메시지 전달

RabbitMQ(래빗엠큐)는 애플리케이션 사이의 메시지를 전달하는 Message Broker다. 수업에서는 OpenStack의 여러 서비스가 독립적으로 동작하면서 작업을 전달하는 데 이러한 메시징 인프라를 이용한다는 점을 학습했다.

| 용어 | 의미 |
| --- | --- |
| Producer | 메시지를 발행하는 주체 |
| Exchange | 규칙에 따라 메시지를 전달할 대상 결정 |
| Binding | Exchange와 Queue 사이의 라우팅 규칙 |
| Queue | 메시지가 소비될 때까지 대기하는 저장 단위 |
| Consumer | 메시지를 전달받아 처리하는 주체 |

AMQP 모델에서 Producer가 발행한 메시지는 Exchange와 Binding을 거쳐 적절한 Queue로 전달될 수 있다. Consumer는 메시지를 받아 작업을 처리한다. 실제 큐의 지속성, 메시지 확인 응답, 재전달 및 라우팅은 구성에 따라 달라진다.

```text
Producer → Exchange → Queue → Consumer
                 Binding
```

Nova의 일부 내부 통신은 oslo.messaging을 통한 RPC 메시지 전달 방식을 사용한다. 그렇다고 OpenStack의 모든 통신이 RabbitMQ를 통해 이루어지는 것은 아니다. 외부 REST API, 서비스 간 HTTP API와 DB 연결도 각각 존재한다.

![Producer가 Exchange에 메시지를 발행하고 Binding 규칙에 따라 Queue로 전달된 메시지를 Consumer가 처리하는 AMQP 개념도](../../images/kt-cloud-bootcamp-20260611/rabbitmq-message-flow.svg)

> [!NOTE]
> 메시지 큐가 있다고 작업의 정확히 한 번 실행이나 장애 복구가 자동 보장되지는 않는다. 재시도·중복 처리·시간 초과 및 서비스 상태를 함께 고려한다. 이날 RabbitMQ의 개별 메시지와 Queue 상태를 측정하거나 독립적으로 장애 시험을 수행한 기록은 없다.

## 21. 핵심 OpenStack 서비스와 AWS 역할 비교

원본에서는 이미 학습한 AWS 서비스를 이용해 OpenStack의 컴포넌트 이름을 익혔다. 아래 표는 기능의 이해를 위한 대응이며 API 호환이나 제품 기능의 일대일 대응을 의미하지 않는다.

| OpenStack 서비스 | 주요 역할 | 비교할 AWS 서비스·기능 |
| --- | --- | --- |
| Nova | 인스턴스 생명주기·컴퓨트 스케줄링 | EC2 |
| Neutron | 가상 네트워크·포트·라우터·보안 정책 | VPC 관련 기능 |
| Glance | 인스턴스용 이미지 등록·조회 | AMI 및 이미지 관리 |
| Keystone | Identity·인증·프로젝트·서비스 카탈로그 | IAM의 일부 역할 |
| Cinder | 인스턴스에 연결할 블록 볼륨 | EBS |
| Swift | 객체 저장소 | S3 |
| Horizon | 웹 관리 대시보드 | Management Console |
| Heat | 템플릿 기반 자원 오케스트레이션 | CloudFormation |
| Trove | DB 서비스 자동화 | RDS |
| Octavia | Load Balancer 서비스 | Elastic Load Balancing |
| Magnum | 컨테이너 오케스트레이션 클러스터 제공 | EKS의 일부 역할 |
| Manila | 공유 파일시스템 서비스 | EFS |
| Ceilometer | 이벤트·사용량·메트릭 수집 | CloudWatch 및 사용량 수집 기능의 일부 |

- **Nova**는 VM을 직접 실행하는 하이퍼바이저와 동일하지 않다. API와 Scheduler 등의 컴포넌트가 인스턴스 생성 작업을 관리하고 Compute 서비스가 설정된 가상화 드라이버를 이용한다.
- **Neutron**은 논리적인 Network, Subnet, Port와 Router 등을 관리하는 API 서비스다. 실제 데이터 전달은 선택한 네트워크 Backend와 에이전트가 구현한다. 이번 실습에서는 Open vSwitch를 사용하는 설정을 준비했다. 다른 Backend를 사용하는 OpenStack 환경도 존재한다.
- **Glance**는 이미지를 등록하고 관리하는 서비스이며 AMI는 AWS의 이미지 자원 개념이다.
- **Cinder**와 **Swift**는 각각 Block Storage와 Object Storage로 접근 방법이 다르다.
- **Manila**는 여러 클라이언트가 파일시스템을 공유하는 서비스다.

| 저장소 유형 | 애플리케이션 접근 방식 | 예 |
| --- | --- | --- |
| Block | 디스크 장치로 연결 후 파일시스템 또는 DB 사용 | Cinder 볼륨 |
| Object | API를 통해 객체와 메타데이터 저장·조회 | Swift |
| File | 공유 파일 경로 접근 | Manila |

**Keystone**은 인증 및 접근 권한 관리와 서비스 Endpoint 정보를 제공하지만 AWS IAM과 정책 모델 및 자원 구조가 동일하지 않다.

**Heat**와 **Terraform**도 선언적으로 리소스를 관리할 수 있으나 지원 대상과 실행 모델에 차이가 있다.

이날에는 핵심 컴포넌트의 역할을 비교했다. 표에 나오는 모든 서비스를 실제로 활성화하거나 기능 검증한 것은 아니다.

## 22. 인스턴스 생성 요청의 개념적 흐름

사용자가 Horizon 또는 CLI로 VM을 요청하면 여러 서비스가 협력해 필요한 자원을 준비한다.

```text
사용자 → Horizon / CLI → Keystone 인증
                        ↓
                      Nova API
                        ↓
             Scheduler / Placement / Conductor
                        ↓
                  Compute 서비스
                        ↓
              가상화 드라이버 → VM

관련 자원:
  Glance  : 부팅 이미지
  Neutron : 네트워크 포트 및 연결
  Cinder  : 필요한 경우 블록 볼륨
```

Keystone을 통해 인증 정보를 확보하고 Nova API에 요청을 보낸다. Nova Scheduler는 Placement 등이 제공하는 자원 정보를 고려해 호스트를 선택한다. Compute는 선택된 호스트의 가상화 계층과 상호작용하고, 관련 서비스는 인스턴스에 필요한 이미지·네트워크·볼륨을 제공한다.

이 흐름은 서비스 간 역할을 이해하기 위해 단순화한 것이다. 실제 호출 순서는 인스턴스 생성 옵션, 캐시 상태, 부팅 방식 및 릴리즈에 따라 달라진다. 모든 VM이 Cinder 볼륨에서 부팅해야 하는 것은 아니며 일부 과정은 병렬 또는 비동기로 진행될 수 있다.

![Keystone 인증 후 Nova API와 Scheduler Placement Compute가 협력하고 Glance Neutron Cinder의 자원을 이용해 인스턴스를 생성하는 개념 흐름](../../images/kt-cloud-bootcamp-20260611/nova-instance-flow.svg)

> [!NOTE]
> API가 요청을 받아들였다는 사실은 VM 부팅 및 사용자 접근 성공과 다르다. 인스턴스 상태, 가상 네트워크 연결, Guest OS 부팅, 실제 서비스 응답까지 확인해야 한다. 6월 11일에는 이 전체 흐름을 실제 VM 생성으로 검증하지 못했다.

## 23. 노드 역할과 1-node PoC

OpenStack 운영 구조에서는 서비스 역할에 따라 호스트를 분리할 수 있다.

| 논리적 역할 | 주요 기능 |
| --- | --- |
| Control Node | API, 인증, Scheduler, DB·메시징 등 제어 영역 |
| Compute Node | 인스턴스 실행과 호스트 자원 관리 |
| Network Node | 구성에 따라 라우팅 및 외부 네트워크 연결 |
| Storage Node | 이미지·볼륨·객체 등의 저장 Backend 제공 |

노드 역할은 논리적인 분류다. 실제 어떤 서비스가 어느 호스트에서 실행되는지는 선택한 배포 구성에 따라 달라진다. 모든 운영 환경이 반드시 네 종류의 물리 서버를 각각 따로 두는 것은 아니다.

이번에는 PoC(Proof of Concept, 개념 검증) 목적의 all-in-one VM을 사용했다. Daily Review에 기록된 할당 사양은 다음과 같다.

| 항목 | 당시 VM 구성 |
| --- | --- |
| CPU | 8개 할당 |
| Memory | 16GB |
| OS 및 설치 디스크 | 160GB |
| 추가 저장소 디스크 | 80GB |
| Network Adapter | NAT 방식 2개 |
| 노드 역할 | control / compute / network / storage 통합 |

단일 노드의 장점은 별도의 여러 호스트 없이 설정과 서비스 의존성을 공부할 수 있다는 것이다. 한편 모든 역할이 동일한 VM의 CPU, 메모리, 디스크 및 네트워크에 의존한다.

> [!WARNING]
> all-in-one에서 VIP와 여러 서비스 컨테이너를 사용해도 호스트 장애를 견디는 HA 구성이 되는 것은 아니다. 실제 운영에서는 장애 영역, 제어 영역의 합의·DB 복제, 저장소 및 네트워크 중복, 백업과 복구 등을 별도로 설계한다.

가상 머신 위에서 다시 인스턴스를 실행할 계획이라면 CPU 가상화 기능과 Nested Virtualization 지원 여부도 확인해야 한다. 이날 VM이 성공적으로 부팅되어 실제 가상화 드라이버가 사용되었다고 확인한 것은 아니다.

## 24. Kolla와 Kolla-Ansible

Kolla는 OpenStack 서비스의 컨테이너 이미지와 관련 구성에 관한 프로젝트다. Kolla-Ansible은 Ansible을 이용해 컨테이너 기반 OpenStack 서비스를 배포하고 구성하는 도구다.

| 구성 | 역할 |
| --- | --- |
| Kolla 이미지 | OpenStack 서비스 실행 환경 |
| Kolla-Ansible | 설치·설정·업데이트 등 자동화 |
| Inventory | 배포 대상과 역할 그룹 지정 |
| globals.yml | 배포 공통 옵션 |
| passwords.yml | 서비스 인증정보 관리 |
| 컨테이너 런타임 | 생성된 서비스 컨테이너 실행 |

오전에는 Swarm Config, Secret과 Stack을 통해 이미지와 설정을 분리하는 방법을 배웠다. Kolla-Ansible에서도 이미지, 생성되는 설정 및 비밀정보를 분리해 배포한다. 다만 Kolla-Ansible을 Docker Stack 파일이나 Swarm Service의 상위 관리 도구로 이해하면 안 된다. 자체 Ansible 역할과 설정 생성·컨테이너 실행 방식이 있다.

실습에서는 Ubuntu VM에 Python 빌드 의존성, git 및 가상환경을 준비했다. Kolla-Ansible을 OpenDev Git 저장소의 master 브랜치에서 설치하고, OpenStack CLI와 Docker Python 라이브러리 등을 추가하는 절차를 진행했다.

원본의 master 설치는 당시 강의 환경을 따른 것이다. 배포 시점의 정확한 Git commit과 컨테이너 이미지 Digest를 별도로 고정한 증거는 남아 있지 않다. 같은 브랜치 이름을 지금 설치해도 당시와 동일한 소프트웨어가 설치된다고 볼 수 없다.

## 25. 관리 네트워크와 Neutron 외부 인터페이스

원본의 Netplan 설정에는 두 인터페이스가 있었다. 주소가 설정된 ens32와 DHCP를 끈 ens33의 역할이 달랐다.

| 인터페이스 | 당시 구성 | 역할 |
| --- | --- | --- |
| ens32 | IPv4 주소·기본 경로·DNS | 관리 통신, API, SSH 및 배포 |
| ens33 | DHCP 비활성화, 별도 IP 없음 | Neutron 외부 네트워크 연결 예정 |

다음은 실제 주소 대신 문서용 주소를 사용한 논리적 구분이다. 호스트 설정 파일을 그대로 재현하기 위한 예제는 아니다.

```text
관리/API:
  ens32  192.0.2.50/24
  VIP    192.0.2.60 (예시 미사용 주소)

외부 데이터 경로:
  Instance → Neutron network → OVS
                                ↓
                         external bridge
                                ↓
                             ens33
                                ↓
                         외부 네트워크
```

Kolla에서 neutron_external_interface로 지정한 인터페이스는 일반적인 OVS 구성에서 외부 Bridge에 연결된다. Neutron Provider Network나 Router의 외부 통신에 이용할 수 있다. 외부망에 연결될 물리 NIC에 직접 IP를 두지 않는 구성은 일반적인 실습 형태다.

관리 네트워크는 호스트가 직접 SSH, API, 패키지 다운로드 등을 수행할 수 있어야 한다. 실제 Provider Network의 외부 접근은 VM 호스트의 NAT 구성, 물리 네트워크, 주소 할당 및 외부 연결 조건에 따라 제한될 수 있다. NAT 어댑터를 두 개 추가한 것만으로 외부에서 Floating IP 접근이 성공하는 것은 아니다.

```bash {class="copy-code"}
ip -br link
ip -br addr
ip route
```

![단일 OpenStack VM의 ens32 관리 API 인터페이스 및 VIP와 ens33 Neutron 외부 연결 인터페이스의 분리된 역할](../../images/kt-cloud-bootcamp-20260611/one-node-network.svg)

> [!WARNING]
> 기존 SSH 접속에 쓰는 인터페이스를 확인하지 않고 Bridge에 편입하거나 Netplan을 변경하면 관리 연결을 잃을 수 있다. 원격 장비에서는 관리 콘솔·기존 설정·복구 경로를 확보한 뒤 변경한다.

## 26. Cinder용 LVM 저장소 준비

두 번째 디스크는 일반 파일 저장용이 아니라 Cinder의 블록 저장소 Backend로 사용하기 위해 준비했다.

LVM(Logical Volume Manager)은 블록 장치를 저장소 풀로 구성하고 논리 볼륨을 관리하는 방식이다.

| 계층 | 역할 |
| --- | --- |
| Disk | 실제 또는 가상 블록 장치 |
| PV(Physical Volume) | LVM이 관리할 블록 장치 |
| VG(Volume Group) | PV를 묶어 구성한 저장소 풀 |
| LV(Logical Volume) | VG에서 할당한 논리 블록 장치 |

당시 장치 이름은 OS 디스크 /dev/sda, 추가 디스크 /dev/sdb였다. 원본에서는 추가 디스크를 PV로 초기화한 다음 cinder-volumes라는 VG를 생성했다. vgdisplay 출력에는 약 80GiB의 VG와 대부분의 여유 공간이 표시되었다.

```text
추가 디스크
  → PV
  → VG: cinder-volumes
  → Cinder가 할당할 LV (배포 이후)
  → 인스턴스에 연결할 블록 볼륨
```

Kolla-Ansible의 LVM Backend 설정은 해당 이름의 VG를 사용할 수 있도록 준비하는 것과 연결된다. LVM2를 통해 만든 볼륨을 인스턴스가 사용할 수 있도록 iSCSI 등의 연결 구성요소가 함께 동작할 수 있다.

```bash {class="copy-code"}
lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS
findmnt
sudo pvs
sudo vgs
sudo lvs
```

![추가 80GB 디스크를 PV로 준비하고 cinder-volumes VG에 할당하며 이후 Cinder가 LV를 제공할 예정인 저장소 계층](../../images/kt-cloud-bootcamp-20260611/cinder-lvm-pool.svg)

> [!WARNING]
> pvcreate와 vgcreate는 저장소 상태를 변경한다. 실제 디스크에 기존 파티션, 파일시스템, 데이터, Mount 또는 다른 VG가 있는지 반드시 확인해야 한다. 장치 이름은 환경마다 다르므로 /dev/sdb라는 이름만 보고 초기화하지 않는다. 원본의 초기화 명령을 복사용으로 제공하지 않는다.

이번에는 VG 준비를 확인한 단계다. Cinder 서비스의 최종 배포, 볼륨 생성, VM 연결 및 읽기·쓰기 검증은 완료되지 않았다. LVM 자체도 디스크 장애 대비나 백업을 자동 제공하는 기술은 아니다.

## 27. Inventory와 배포 설정 준비

Kolla-Ansible 설치 후 예제 설정을 /etc/kolla에 준비하고 all-in-one Inventory를 사용했다. 원본의 가상환경은 시스템 패키지를 함께 참조하는 옵션으로 구성했다. 독립 가상환경과 시스템 패키지 공유 방식은 의존성 격리 범위가 다르므로 버전에 맞는 설치 문서를 따른다.

| 파일·설정 | 확인할 사항 |
| --- | --- |
| all-in-one | 한 호스트의 역할별 Inventory 그룹 |
| multinode | 여러 호스트에 역할을 분리할 때 사용할 예제 |
| /etc/kolla/globals.yml | 이미지·릴리즈·네트워크·활성 서비스 설정 |
| /etc/kolla/passwords.yml | 서비스 간 인증에 필요한 비밀정보 |

원본에서는 암호 생성 도구를 이용해 passwords.yml에 필요한 비밀정보를 생성했다. 파일의 실제 내용이나 인증정보는 공개하지 않는다. 이미 실행 중인 환경에서 이 파일을 임의로 재생성하면 기존 서비스의 인증이 실패할 수 있다.

다음은 당시 globals.yml의 주요 설정을 정리한 축약 예시다. VIP는 문서용 주소로 치환했으며 원본의 개발 브랜치 설정은 당시 기록과 현재 운영 권장을 구분하기 위해 별도 설명한다.

```yaml
kolla_base_distro: "ubuntu"
network_interface: "ens32"
neutron_external_interface: "ens33"
kolla_internal_vip_address: "192.0.2.60"
api_interface: "{{ network_interface }}"
kolla_external_vip_interface: "{{ network_interface }}"
kolla_external_vip_address: "{{ kolla_internal_vip_address }}"
neutron_plugin_agent: "openvswitch"
enable_openstack_core: true
enable_cinder: true
enable_cinder_backend_lvm: true
enable_cinder_backup: true
enable_barbican: true
```

| 변수 | 역할 |
| --- | --- |
| kolla_base_distro | 서비스 컨테이너 이미지의 기반 배포판 |
| network_interface | 기본 관리 통신 인터페이스 |
| api_interface | API 통신에 사용할 인터페이스 |
| neutron_external_interface | Neutron 외부 연결용 NIC |
| kolla_internal_vip_address | 내부 서비스 Endpoint용 VIP |
| kolla_external_vip_address | 외부 API Endpoint 주소 |
| neutron_plugin_agent | 사용할 네트워크 구현 설정 |
| enable_cinder_backend_lvm | Cinder LVM Backend 활성화 |

원본에서는 openstack_release도 master로 지정했다. 이를 현재의 정식 릴리즈 설정 예제로 권장하지 않는다. 배포 도구와 이미지 버전, 호스트 OS 및 지원되는 변수의 호환성을 확인해 고정해야 한다. Cinder Backup과 Barbican의 활성화 설정도 해당 기능의 정상 동작을 의미하지 않는다. 실제 Backup Backend와 키 관리 서비스의 설정·접근 시험이 추가로 필요하다.

## 28. VIP와 서비스 접근 경로

VIP(Virtual IP, 가상 IP)는 물리 인터페이스 주소와 구분하여 서비스 접근에 사용할 수 있는 논리적 주소다. 여러 제어 노드가 있는 구성에서는 Keepalived 등이 VIP 소유권을 관리하고 HAProxy가 서비스의 연결을 전달할 수 있다.

이번 all-in-one에서도 관리/API 네트워크의 사용하지 않는 주소를 VIP로 지정했다. 호스트의 실제 주소와 중복되지 않아야 하며 다른 장비의 주소·DHCP 할당 범위·라우팅 정책과도 충돌하지 않아야 한다.

```text
API 요청
  → 서비스 VIP
  → HAProxy 등의 해당 Endpoint
  → 서비스 프로세스

DB 연결
  → DB Endpoint
  → 구성에 따른 DB 프록시 또는 MariaDB
```

모든 Endpoint가 동일한 HAProxy 경로를 거치는 것은 아니다. 사용하는 Kolla 릴리즈와 설정에 따라 MariaDB 접근에 ProxySQL이 관여할 수 있다. 따라서 어떤 포트를 어떤 프로세스가 수신하는지 실제 설정 및 소켓 상태를 확인한다.

VIP 주소가 보이는지, 해당 IP와 포트가 수신 중인지, Backend 프로세스가 정상인지, API 요청이 정상 응답하는지는 각기 다른 검증 단계다. 단일 노드에서 VIP를 사용한다는 것은 Endpoint의 논리적 분리이며 그 자체로 HA를 증명하지 않는다.

## 29. Kolla-Ansible 배포 단계

원본에서 진행한 명령은 당시 설치된 Kolla-Ansible의 구문을 따른다. 현재 환경에서 실행할 경우에는 해당 릴리즈의 도움말과 공식 Quick Start에 맞춰 인자 순서를 확인한다.

| 단계 | 목적 |
| --- | --- |
| install-deps | 필요한 Ansible Collection 등 의존성 준비 |
| bootstrap-servers | 대상 호스트의 배포 환경 준비 |
| prechecks | 배포 전 설정과 환경 검사 |
| deploy | 구성된 OpenStack 서비스 배포 |
| post-deploy | 정상 배포 후 관리용 접근 설정 준비 |

당시 작업 순서는 다음과 같이 기록되어 있다. 자동으로 연속 실행할 스크립트가 아니라 수행 단계의 기록이다.

```bash
kolla-ansible install-deps
kolla-ansible bootstrap-servers -i all-in-one
kolla-ansible prechecks -i all-in-one
kolla-ansible deploy -i all-in-one
```

각 단계의 종료 상태와 실패한 Ansible Task를 확인한 다음 다음 단계로 진행해야 한다. prechecks가 통과해도 런타임의 포트 준비나 서비스 간 인증·연결이 모두 정상이라는 뜻은 아니다.

정상 배포 후에는 OpenStack CLI의 인증 설정을 준비하여 토큰 발급, Endpoint 접근, 서비스 목록 및 기본 자원 동작을 검증하는 순서를 고려할 수 있다. 이날은 deploy 중 오류로 멈췄으므로 post-deploy와 실제 인스턴스 생성까지 완료했다고 기록하지 않는다.

![Kolla-Ansible 의존성 설치에서 bootstrap prechecks deploy로 이어지며 실패한 당일과 이후 예정된 post-deploy 및 API 검증을 구분한 흐름](../../images/kt-cloud-bootcamp-20260611/kolla-deployment-stages.svg)

## 30. Bootstrap 오류: apt/dpkg Lock

첫 장애는 bootstrap-servers에서 발생했다. Ubuntu 자동 업데이트 프로세스가 패키지 관리 잠금을 가진 상태에서 배포가 패키지 설치를 시도했다.

```text
Unable to acquire the dpkg frontend lock
(/var/lib/dpkg/lock-frontend)
It is held by process ... unattended-upgr
```

오류 메시지에서 Lock을 보유한 프로세스를 확인할 수 있었다. 이 단계에서 우선 식별된 문제는 OpenStack API 설정 자체가 아니라 패키지 관리 작업의 충돌이었다.

```bash {class="copy-code"}
ps -eo pid,stat,etime,comm,args | grep -E '[a]pt|[d]pkg|[u]nattended'
systemctl status apt-daily-upgrade.service --no-pager
```

자동 업데이트가 정상적으로 진행 중이라면 완료를 기다린 뒤 재시도하는 방식이 적절하다. 중단된 패키지 구성이 있는 경우에는 활성 패키지 작업이 종료되고 Lock이 해제된 것을 확인한 뒤 dpkg --configure -a 등의 복구 필요성을 판단한다. 원본에는 패키지 상태 복구와 bootstrap 재시도 절차가 기록되어 있으나 모든 패키지의 최종 정합성을 독립적으로 확인한 결과는 남아 있지 않다.

> [!WARNING]
> Lock 파일이 존재한다는 사실만으로 파일을 삭제하지 않는다. dpkg는 프로세스에 연계된 잠금을 사용하므로 파일을 제거해도 정상적인 잠금 해제 절차가 되지 않는다. 동시에 패키지 데이터베이스를 수정하면 손상이 발생할 수 있다.

## 31. Deploy 오류: HAProxy VIP 61313 Timeout

배포 중에는 HAProxy가 VIP의 61313 포트에서 수신하기를 기다리는 Handler가 제한 시간 내에 통과하지 못했다.

```text
RUNNING HANDLER [loadbalancer : Wait for haproxy to listen on VIP]
Timeout when waiting for 192.0.2.60:61313
```

주소는 당시 내부 주소 대신 문서용 VIP로 치환했다. 61313은 이 실습의 해당 Handler가 검사한 포트다. 모든 OpenStack API가 이 포트를 사용한다는 뜻은 아니다.

| 확인 대상 | 목적 |
| --- | --- |
| VIP 주소 | 예상 인터페이스에 주소가 존재하는지 |
| HAProxy·Keepalived 컨테이너 | 생성·실행·재시작 및 종료 상태 |
| Listener | 해당 포트와 바인딩 주소 |
| 로그와 설정 | 시작 오류·설정 문제·Backend 상태 |
| 접속 경로 | 실제 검사 프로세스에서 Endpoint 접근 가능 여부 |

```bash {class="copy-code"}
ip -br addr
sudo ss -lntp
docker ps -a --filter name=haproxy
docker ps -a --filter name=keepalived
```

당시 기록에는 Keepalived와 HAProxy 재시작 후 주소 및 Listener를 다시 확인하고 배포를 재시도한 흐름이 남아 있다. 일부 정상 상태의 확인 예시도 있었지만 전체 배포가 정상화되었다는 증거는 아니다. VIP 할당 지연, 서비스 시작 순서, 설정 또는 연결 문제 등은 조사 후보이며 근본 원인으로 확정하지 않는다.

운영에서는 로그를 확보하지 않은 채 여러 컨테이너를 일괄 재시작하기보다 실패 지점과 영향 범위를 파악한다. 컨테이너 로그에는 실제 주소 및 인증정보가 포함될 수 있으므로 공개 시 검토한다.

## 32. Deploy 오류: MariaDB VIP 3306 연결 실패

다음으로 MariaDB 준비 상태를 VIP를 통해 확인하는 Task에서 연결 오류가 발생했다. 원본에는 다음과 같은 메시지가 있다.

```text
Wait for MariaDB service to be ready through VIP
Can't connect to MySQL server
[Errno 113] No route to host
```

또한 3306 포트에서 MariaDB 관련 응답 문자열을 기다리다가 Timeout이 발생한 기록도 있다. 당시 일부 검사에는 ignoring 표시가 있었으므로 모든 메시지를 동일한 치명적 실패로 해석하지 않는다. 실제 배포를 중단시킨 Task와 무시하도록 설정된 검사 결과를 구분해야 한다.

No route to host는 연결 경로에서 실패가 보고되었다는 단서다. 반드시 라우팅 테이블에 경로가 없다는 하나의 원인으로 확정되는 것은 아니다. 주소 상태, 방화벽의 거부 응답, VIP 접근, ProxySQL 등 프록시 상태와 실제 DB 준비 여부를 확인한다.

```bash {class="copy-code"}
ip -br addr
ip route
sudo ss -lntp
docker ps -a --filter name=mariadb
docker ps -a --filter name=proxysql
```

| 구분 | 확인할 내용 |
| --- | --- |
| 주소 접근 | VIP 할당 및 동일 네트워크에서의 도달 가능성 |
| 프록시 | 해당 구성에서 DB Endpoint를 중계하는 프로세스 |
| DB 프로세스 | Listener와 초기화·클러스터 상태 |
| 인증 | 서비스가 실제 계정으로 접속 가능한지 |
| Kolla Task | 실패한 Ansible 작업과 종료 결과 |

3306 포트의 Listener만 확인했다고 DB 준비 상태가 모두 정상인 것은 아니다. 적절한 인증을 사용하는 쿼리와 서비스 간 접속이 별도 검증 대상이다.

원본에는 관련 컨테이너의 재시작과 재배포 시도가 남아 있다. 전체 DB 초기화·인증·데이터 정합성을 검증한 최종 성공 기록은 없다.

## 33. Open vSwitch 재구성 오류와 반복 배포 중단

Open vSwitch(OVS)는 소프트웨어로 패킷 전달 및 가상 스위치 구성을 구현하는 기술이다. 이번 실습은 Neutron이 OVS를 통해 네트워크를 구성하도록 준비했다.

배포 과정에서 OVS의 재구성 관련 작업이 반복 실패했다. 원본에 따르면 강사는 OVS 재구성 이후 deploy를 다시 실행하도록 반복 스크립트를 제공했다. 의도한 흐름은 다음과 같다.

```text
OVS 재구성 시도
  ├─ 실패 → 잠시 후 재시도
  └─ 성공 → deploy 시도
                ├─ 실패 → 재시도
                └─ 성공 → 종료
```

스크립트에는 전체 실패 횟수나 총 수행 시간을 제한하는 조건이 없었다. 실제 수업에서는 성공 조건에 도달하지 못해 실행이 계속되었고 강사도 동일한 오류를 경험했다. 수업 종료 시 반복 스크립트를 중단하라는 안내를 받았다.

![당일 관찰된 apt 잠금 HAProxy VIP 61313 MariaDB VIP 3306 OVS 재구성 실패와 반복 실행 중단, 원인 미확정 상태](../../images/kt-cloud-bootcamp-20260611/deployment-failure-boundaries.svg)

> [!TROUBLESHOOT]
> 이날의 실패 원인은 하나로 확정하지 않는다. OVS 재구성의 구체적인 실패 로그와 배포 도구·이미지의 정확한 버전 조합을 확보한 뒤 네트워크 설정, 인터페이스, 서비스 상태를 대조해야 한다. 반복 수행 자체를 복구 성공으로 간주하지 않는다.

운영 자동화라면 재시도 가능한 오류와 즉시 중단해야 할 오류를 구분하고 횟수·총 실행 시간·간격을 제한한다. 실패한 Task와 로그, 상태 변경 내역을 남긴 뒤 관리자가 조치하거나 복구 절차를 선택할 수 있게 한다. 무한 반복 스크립트는 실행 예제로 재배포하지 않는다.

원본에는 RabbitMQ 활성화 옵션의 주석 처리에 관한 강사 설명도 있었다. 당시 확인한 주요 실패 지점은 VIP 및 DB 접근, OVS 재구성 관련이었다. 메시징 서비스를 끄는 것이 확정된 해결 방법이라는 증거는 없다. 의존 관계와 실제 설정 효과를 확인하지 않고 핵심 서비스를 비활성화하지 않는다.

## 34. 6월 11일 실습 결과와 후속 검증 계획

| 학습·검증 항목 | 당일 확인 범위 |
| --- | --- |
| Docker Config | 등록·Label·Base64 해석 및 nginx 파일 주입 |
| Docker Secret | MySQL Task 실행과 Secret 파일 전달 |
| Elastic Stack | 설정 오류 수정 및 웹/API 접속 관련 확인 |
| HAProxy 과제 | 구성과 성공 기준 사전 학습 |
| OpenStack 이론 | 서비스 모델·컴포넌트·메시징·노드 역할 |
| 1-node 환경 | VM·NIC·추가 디스크·LVM 준비 |
| Kolla-Ansible | 배포 설정 및 bootstrap/prechecks/deploy 시도 |
| OpenStack 최종 배포 | 공통 오류로 보류 |
| 인스턴스·네트워크·볼륨 기능 | 미검증 |

이날 오후에는 OpenStack 서비스를 배포하기 위한 준비와 오류 분석을 수행했지만 최종 배포는 성공하지 못했다.

다음 실습에서는 먼저 배포 환경의 상태와 실패 지점을 확인하고, VIP 및 서비스 연결 문제를 해결한 뒤 배포 종료 결과를 확인해야 한다. 배포가 정상화된 이후에야 인증과 API, 서비스 등록, 네트워크, 이미지, 인스턴스 및 Cinder 볼륨의 실제 동작을 단계별로 검사할 수 있다.

오전의 Config·Secret·Stack은 여러 서비스를 구성할 때 이미지와 설정 및 인증정보를 분리하는 이유를 이해하는 데 도움이 되었다. 오후의 OpenStack 실습에서는 이러한 구성 방식에 API, 메시징, 데이터베이스, 가상 네트워크 및 블록 스토리지 의존성이 추가되었다. 설치가 중단된 경험을 통해 자동화 명령의 실행과 서비스 정상 운영을 별도로 검증해야 한다는 점을 확인했다.

## 참고 자료

- [Docker Swarm Config](https://docs.docker.com/engine/swarm/configs/)
- [Docker Swarm Secret](https://docs.docker.com/engine/swarm/secrets/)
- [Docker Service Create](https://docs.docker.com/reference/cli/docker/service/create/)
- [MySQL Official Image](https://hub.docker.com/_/mysql)
- [Docker Stack Deploy](https://docs.docker.com/engine/swarm/stack-deploy/)
- [Compose Deploy Specification](https://docs.docker.com/reference/compose-file/deploy/)
- [Swarm Service Networking](https://docs.docker.com/engine/swarm/networking/)
- [Docker Overlay Network Driver](https://docs.docker.com/engine/network/drivers/overlay/)
- [HAProxy DNS Resolution](https://www.haproxy.com/documentation/haproxy-configuration-tutorials/proxying-essentials/dns-resolution/)
- [Docker Engine Security](https://docs.docker.com/engine/security/)
- [Portainer CE with Docker Swarm on Linux](https://docs.portainer.io/start/install-ce/server/swarm/linux)
- [Elastic 제품 지원 종료 정책](https://www.elastic.co/support/eol)
- [NIST SP 800-145 클라우드 정의](https://csrc.nist.gov/pubs/sp/800/145/final)
- [OpenStack Installation Guide Overview](https://docs.openstack.org/install-guide/overview.html)
- [OpenStack 서비스 설치 문서](https://docs.openstack.org/install-guide/openstack-services.html)
- [OpenStack Releases](https://releases.openstack.org/)
- [Nova System Architecture](https://docs.openstack.org/nova/latest/admin/architecture.html)
- [RabbitMQ AMQP 모델](https://www.rabbitmq.com/tutorials/amqp-concepts)
- [Kolla-Ansible 2026.1 Quick Start](https://docs.openstack.org/kolla-ansible/2026.1/user/quickstart.html)
- [Kolla-Ansible Neutron](https://docs.openstack.org/kolla-ansible/2026.1/reference/networking/neutron.html)
- [Kolla-Ansible Cinder](https://docs.openstack.org/kolla-ansible/2026.1/reference/storage/cinder-guide.html)
- [Debian dpkg FAQ](https://wiki.debian.org/Teams/Dpkg/FAQ)
