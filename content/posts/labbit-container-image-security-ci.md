---
title: Labbit - 컨테이너 이미지 취약점 보완과 PR 전용 보안 CI
date: 2026-12-29
draft: false
record_period: 2026.11.25~11.30
description: Backend 런타임 패키지 취약점을 보완하고 실제 컨테이너 이미지의 보안 검사와 실행 점검을 운영 배포와 분리한 사례.
categories:
- Lab & Projects
series:
- Labbit
record_type: project
series_order: 4
study_date: '2026-11-25'
slug: labbit-container-image-security-ci
tags:
- Docker
- GitHub Actions
- Trivy
- CI/CD
- Security
---

[Labbit](../labbit-project/)의 재해 복구(DR, Disaster Recovery) 준비 과정에서 새 Backend 컨테이너 이미지의 보안 문제가 제기됐다. 배포 담당자가 Amazon ECR의 검사에서 zlib 1.3.2-r1에 대한 Critical 취약점 1건(CVE-2026-4738)을 확인했다고 보고했다.

당시에는 서울의 서비스 상태를 기준으로 다른 리전에서 복구 시험을 준비하고 있었다. 취약점을 보완해야 했지만, 코드 수정과 동시에 운영 이미지가 새로 배포되면 시험의 기준도 달라질 수 있었다.

나는 정식 Dockerfile의 런타임 패키지를 보완하고, 수정한 코드로 만든 최종 이미지를 실제로 읽고 실행해 보는 PR 전용 CI(Continuous Integration)를 추가했다.

## Dockerfile에서 런타임 패키지 수정

Backend는 Go 애플리케이션으로, Docker의 Multi-stage Build(다단계 빌드)를 사용하고 있었다.

~~~text
Builder: golang:alpine
  → Go server 및 migration 바이너리 컴파일

Runner: alpine:3.21
  → 런타임 패키지 설치
  → 바이너리와 SQL 파일 복사
  → non-root 계정으로 Backend 실행
~~~

Go 빌드에 성공했다고 해서 최종 컨테이너의 모든 패키지가 안전하다는 뜻은 아니다. Builder와 Runner는 서로 다른 이미지이고, 코드에서 직접 사용하지 않는 시스템 패키지도 최종 이미지에 존재할 수 있다. 이번 문제는 Go 애플리케이션 코드보다 Runner에 포함된 압축 라이브러리 zlib의 버전에 관련된 것이었다.

11월 23일 별도 DR 시험용 Dockerfile에 이미 사용한 보완 구성이 있었다. 기존 Runner 이미지와 애플리케이션의 실행 방식은 그대로 두고, 그 구성을 정식 Dockerfile에도 반영했다.

~~~diff
-RUN apk --no-cache add ca-certificates tzdata
+RUN apk --no-cache add --upgrade ca-certificates tzdata 'zlib>=1.4-r0'
~~~

Alpine Linux의 패키지 관리자 apk에 업그레이드와 최소 버전 조건을 명시했다. 당시 시험에서 확인된 1.4-r0 이상을 요구했으며, Builder, non-root 사용자, 서버 및 migration 바이너리와 SQL 복사 선언은 그대로 유지했다.

베이스 이미지 전체를 교체하는 방법도 있지만, 실행 환경의 다른 라이브러리나 호환성까지 달라질 수 있다. 기존 시험에서 사용한 패키지 보완을 재사용하는 편이 변경 범위를 좁히기에 적합했다. 최소 버전 조건은 정확히 하나의 패키지 버전에 고정하는 것과 다르므로, 실제로 설치된 버전도 확인할 필요가 있었다.

## 소스 검사와 이미지 검사의 차이

처음 Dockerfile만 변경한 PR은 기존 CI 5개를 통과했다. Backend 이미지 빌드 로그에서도 zlib이 1.3.2-r1에서 1.4-r0로 업그레이드된 것을 확인했다.

그러나 기존 Security Scan의 Trivy는 소스 저장소를 대상으로 하는 파일시스템 검사(`fs`)였고, Backend Delivery는 PR에서 이미지를 빌드하더라도 최종 결과를 로컬 Docker에 로드해 실행하거나 검사하는 단계가 없었다.

Trivy는 검사 대상에 포함된 OS 패키지와 언어별 의존성 등의 알려진 취약점을 찾는 도구다. 소스 저장소를 검사하는 것과 최종 Runner의 파일시스템 및 설치 패키지를 검사하는 것은 대상이 다르다.

코드 리뷰에서도 실제 이미지의 설치 버전, 실행 상태, 이미지 검사 근거가 필요하다는 요청이 나왔다. 기존 빌드 로그를 다시 확인하는 것만으로는 부족했다.

## 기존 CD를 변경하지 않고 PR 전용 CI 추가

기존 CD(Continuous Delivery/Deployment)는 main에 코드가 반영되면 이미지를 레지스트리에 게시하고 GitOps 저장소의 배포용 이미지 태그를 갱신하는 경로를 포함하고 있었다. GitOps의 변경은 이후 Kubernetes 배포에도 영향을 줄 수 있다.

이를 이용해 실제 레지스트리에 먼저 이미지를 게시한 후 검사하는 방법은 최종 게시물을 확인할 수 있다는 장점이 있다. 하지만 당시에는 DR 시험의 기준을 유지해야 했고, 검증만을 위해 레지스트리나 운영 배포 경로를 변경할 필요도 없었다.

기존 Delivery Workflow에 검사 단계를 직접 추가하는 대신 별도의 PR 전용 Workflow를 작성했다. 팀의 보안 및 배포 담당자와 검토한 뒤, 기존 CD와 전역 보안 기준은 그대로 유지하고 GitHub-hosted Runner에서 이미지 검사를 수행하도록 했다.

| 구성 | 선택 이유 |
| --- | --- |
| main 대상 pull_request | 코드 병합 전에 검토할 이미지에 한정 |
| Dockerfile 또는 검증 Workflow 변경 | 이번 런타임 보완의 재검증 범위 제한 |
| contents: read | 소스 조회에 필요한 최소 권한 |
| linux/amd64 | 당시 대상 Backend 이미지의 실행 플랫폼 |
| push: false, load: true | 레지스트리 게시 없이 Runner의 Docker에 최종 이미지 로드 |

검증용 Workflow에는 레지스트리 로그인, AWS 인증, GitOps 수정 및 배포 단계를 넣지 않았다. 기존 CD는 운영 게시 및 배포를 담당하고, 새 Workflow는 PR에서 변경한 이미지 자체의 검증을 담당하게 했다.

## 빌드한 이미지와 검사한 이미지가 같은지 확인

CI에서 빌드를 한 번 수행하고 동일 Runner에 로드한 이미지를 이후 검사에 사용했다. Docker Buildx의 Build and Push Action에서 `push: false`와 `load: true`를 함께 설정한 이유다.

~~~text
PR HEAD의 소스 확인
  → root Dockerfile로 linux/amd64 빌드
  → Runner의 로컬 Docker에 이미지 로드
      ├─ 패키지·사용자·파일·offline smoke
      └─ Trivy image scan → JSON 판정
  → 검사 결과 Artifact 보관
~~~

같은 태그라도 언제 빌드했느냐에 따라 실제 이미지가 다를 수 있으므로 태그만으로 동일성을 판단하지 않았다. 실제 checkout한 Git SHA와 PR HEAD를 비교하고 Dockerfile의 Git blob 식별자를 남겼다. 이후 Docker에서 빌드 결과의 Image ID를 읽고 Trivy 보고서에 기록된 Image ID와 대조했다.

Trivy의 기본 탐색은 로컬 이미지가 없으면 다른 이미지 저장소를 확인할 수 있다. 이번에는 `TRIVY_IMAGE_SRC: docker`로 제한하여 로컬에 방금 빌드한 이미지가 없을 때 다른 레지스트리의 이미지를 검사하는 상황을 피했다.

함께 기록한 식별값의 역할은 서로 다르다.

| 식별값 | 의미 |
| --- | --- |
| Git commit SHA / Dockerfile blob | 어느 소스와 Dockerfile을 사용했는가 |
| Local Image ID | Runner에서 실행·검사한 로컬 이미지 |
| Registry manifest digest | 실제 게시된 이미지 manifest의 식별값 |

Local Image ID와 레지스트리의 manifest digest는 같은 종류의 해시가 아니다. PR 검증에서 Image ID가 일치했다는 사실은 그 PR의 로컬 이미지 검사에 대한 근거이며, 이후 ECR에 게시할 이미지가 동일하다는 증거로 사용하지 않았다.

## 최종 이미지에서 직접 확인한 항목

### Offline Smoke Test

Smoke Test(스모크 테스트)는 만들어진 결과물이 기본적인 실행 조건을 충족하는지 확인하는 간단한 시험이다. 이번에는 이미지가 실제 DB나 Provider에 연결되지 않아도 확인할 수 있는 조건을 기준으로 삼았다.

컨테이너 실행에는 `--pull never`와 `--network none`을 사용했다. 새 이미지를 가져오거나 외부 네트워크에 접속하지 않고, 로컬에 로드한 이미지로만 다음을 확인했다.

- `apk list -I zlib`로 설치된 zlib 버전을 읽고 `apk version -t`로 최소 버전과 비교
- 기본 실행 사용자의 실제 UID가 0이 아닌지 확인
- Backend 서버 및 migration 바이너리의 실행 권한 확인
- Git에서 추적하는 migration SQL 파일이 이미지 안에 존재하고 실행 사용자가 읽을 수 있는지 확인

Dockerfile에 non-root 사용자와 파일 복사를 선언해 둔 것만 확인하지 않고 실제 컨테이너 내부에서 해당 조건을 읽었다.

서버는 필수 환경설정이 비어 있는 상태에서 실행하고, migration 바이너리는 필요한 인자를 제공하지 않은 상태에서 실행했다. 정상 서비스 기동을 시도하는 대신 두 실행 파일이 각자 예상한 오류 메시지와 종료 코드로 응답하는지 확인하는 Negative Startup/Usage Test였다.

별도로 실제 DB를 만들거나 연결하지 않았으므로 DB migration 성공이나 Backend readiness(실제 요청을 받을 준비 상태)를 시험하는 것은 아니었다.

### Trivy Image Scan과 판정 분리

Trivy는 로컬 이미지에 대해 OS 및 라이브러리 취약점을 검사하고 JSON을 생성하도록 구성했다. UNKNOWN부터 CRITICAL까지 검사 결과를 보존하고, 수정 버전이 없는 항목도 제외하지 않았다.

Trivy의 취약점 발견 자체로 즉시 검사를 중단하지 않도록 `exit-code: '0'`을 지정했다. 이는 취약점이 없다는 판정을 뜻하는 것이 아니라 결과를 수집한 뒤 기존 기준으로 별도로 판단하기 위한 설정이다.

이어 jq(JSON 처리 도구)를 사용해 세 가지를 확인했다.

- JSON 보고서가 실제 컨테이너 이미지 형식이고 OS 패키지 검사 결과가 존재하는가.
- 보고서의 Image ID가 Docker에서 읽은 로컬 Image ID와 일치하는가.
- Critical, High 및 이번에 대응하는 CVE의 검출 건수가 모두 0인가.

기존 보안 기준을 통과시키기 위해 예외 정책을 추가하거나 발견 항목을 숨기지 않았다. 소스 식별 정보, Smoke 결과, 전체 Trivy JSON 및 판정 요약은 Actions Artifact에 보존해 실패한 실행에서도 원인을 살펴볼 수 있도록 했다.

## 첫 실행에서 발견한 문제와 최종 결과

첫 번째 이미지 검증에서는 빌드와 Trivy 검사가 성공했고, zlib 1.4-r0 설치 출력도 확인했다. 그러나 Smoke 단계가 버전 확인 직후 종료 코드 1로 실패했다. 이후 사용자나 바이너리 검사는 진행되지 않았으므로 전체 Workflow를 실패로 기록했다.

버전 추출에 사용한 `apk info -v`의 출력 처리 방식을 원인 후보로 보고 실제 설치 출력이 확인된 `apk list -I zlib`에서 패키지 버전을 추출하도록 변경했다. 비교 결과도 로그에서 확인할 수 있게 했다. 수정한 HEAD로 다시 빌드하고 해당 이미지에 대해 처음부터 검사했다.

11월 25일 최종 PR 검사 결과는 다음과 같다.

| 확인 항목 | 결과 |
| --- | --- |
| zlib 설치 버전 | 1.4-r0 |
| 기본 실행 사용자 | UID 100 (non-root) |
| migration SQL | 15개 확인 |
| 서버·migration offline smoke | 예상 종료 코드 1·2 및 오류 메시지 확인 |
| Trivy Critical / High / 대상 CVE | 각각 0건 |
| 해당 HEAD의 전체 PR CI | 6/6 성공 |

전체 Trivy 결과에는 동일 Go 취약점의 UNKNOWN 2건도 남았다. 보안 담당자는 미사용 패키지에 대한 모듈 단위 탐지라는 판단을 전달했고, 차단 대상으로 분류하지 않았다. 실제 바이너리에서 취약 코드에 도달할 수 있는지 별도로 입증한 것은 아니다. 나는 검사 원본을 유지하고 별도 무시 규칙을 추가하지 않았다. 따라서 위의 0건은 명시한 세 가지 판정 항목의 결과이며 모든 형태의 취약점이 없다는 뜻은 아니다.

## 코드 병합과 운영 배포의 분리

코드 리뷰에서 수정한 Dockerfile과 PR 전용 검증 Workflow에 대해 승인을 받았다. 실제 DR 시험과 원복 전까지 운영 이미지 변경을 보류하기로 했으므로, 코드 승인과 운영 배포 승인을 구분했다.

프로젝트 기술 업무 종료일인 11월 30일에는 추가 클라우드 시험을 종료하라는 팀 결정에 따라 PR을 코드만 병합했다. 이미 승인된 PR HEAD에 대한 CI 결과는 유지하고, 해당 squash merge 커밋의 메시지에 `[skip ci]`를 넣어 기존 push-triggered CI/CD가 자동으로 새 이미지 게시와 태그 갱신을 진행하지 않도록 조치했다. 이것은 당시 프로젝트 종료를 위한 승인된 조치였으며 일반적인 보안 배포 절차로 사용하는 방법은 아니다.

코드 작성과 정적 점검에는 AI 도구를 활용했다. 나는 관련 담당자와 검사 기준 및 병합 범위를 조율하고, PR 이미지 검증 결과를 확인한 뒤 승인된 코드 병합을 마쳤다. 운영 레지스트리의 최종 이미지 검사, Kubernetes 배포와 DR 전환은 이 작업에 포함되지 않았다.

## 참고자료

- [Docker - Test before push with GitHub Actions](https://docs.docker.com/build/ci/github-actions/test-before-push/)
- [Trivy - Container Image](https://trivy.dev/docs/latest/target/container_image/)
- [Trivy - Vulnerability Scanning](https://trivy.dev/docs/v0.71/guide/scanner/vulnerability/)
- [OCI Image Manifest Specification](https://specs.opencontainers.org/image-spec/manifest/?v=v1.1.0)
- [GitHub Actions - Skipping workflow runs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs)
