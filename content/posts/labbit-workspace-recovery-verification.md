---
title: Labbit - Workspace 환경 교체와 파일 저장 상태 관리
date: 2026-12-29
draft: false
record_period: 2026.10.20~10.22
description: 사용자별 실습 환경의 세대 변경, 접근 권한과 비동기 응답을 구분하고 미저장 파일을 보호한 React 구현 사례.
categories:
- Lab & Projects
series:
- Labbit
record_type: project
series_order: 2
study_date: '2026-10-20'
slug: labbit-workspace-recovery-verification
tags:
- React
- TypeScript
- API
- HTTP
---

[Labbit](../labbit-project/)에서 나는 브라우저 Workspace와 API 연동을 맡았다. 사용자가 웹으로 파일을 수정하는 동안 실제 실습 VM이 교체되거나 파일 접근 권한이 바뀔 수 있는 환경이었다.

일반 파일 편집기라면 이전에 읽은 내용을 유지하는 편이 편리하다. 하지만 클라우드 실습 환경에서는 그 내용이 현재 접근할 수 없는 VM의 파일일 수도 있다. 그렇다고 일시적인 연결 문제나 환경 교체가 발생할 때마다 사용자가 작성한 내용을 모두 지울 수도 없었다.

파일의 접근 상태와 사용자의 편집 상태를 분리하고, 현재 실습 환경에서 유효한 응답만 화면에 반영하도록 구현했다.

## 같은 화면에 다른 실습 환경이 연결되는 문제

Labbit의 Workspace는 실제 실습 VM과 연결된다. Backend API에서 사용자 실습 환경인 LabInstance의 상태와 generation을 전달받는다. generation은 동일한 LabInstance 안에서 실습 환경의 세대를 구분하는 값이다.

예를 들어 VM을 초기화하는 과정에서 기존 READY 상태가 PROVISIONING으로 넘어갔다가 새 generation의 READY로 바뀔 수 있다. 새 실행에서는 LabInstance 자체가 달라질 수도 있다.

파일 목록과 편집기는 React에서 컴포넌트로 구성하고 API 응답은 TanStack Query(React Query)로 관리했다. 별도의 전역 상태 관리 프레임워크를 도입하지 않고 기존 QueryClient의 서버 데이터 캐시와 React의 상태를 활용했다.

| 상태 | 관리 기준 |
| --- | --- |
| 서버에서 받은 파일 목록·본문 | LabInstance, generation, 파일 또는 폴더 경로 |
| 현재 접근 가능 여부 | LabInstance, generation, 접근 상태가 바뀐 시점 |
| 미저장 수정본 | 기존 환경, 경로, 내용, 저장 전 파일 버전 |
| 저장 요청 진행 상태 | 편집기보다 수명이 긴 부모 페이지 |

API 응답을 캐시할 때도 경로만 키로 사용하지 않았다. 같은 이름의 파일이라도 실습 환경이 다르면 독립적인 데이터다. 기존 코드의 Query Key에 이미 포함된 LabInstance와 generation을 유지하면서 접근 상태와 지연 응답의 처리까지 보완했다.

## 접근이 거부된 뒤 이전 캐시가 나타나지 않도록

### 캐시 전체 삭제 대신 접근 범위를 구분

TanStack Query는 재조회가 실패해도 이전 성공 데이터를 가지고 있을 수 있다. 네트워크가 잠시 끊기는 일반적인 화면에서는 유용하지만, 권한이 회수되거나 Workspace가 교체된 경우에는 이전 파일 이름과 본문을 그대로 보여주면 안 된다.

모든 오류에서 캐시를 비우는 방법도 있지만, 특정 파일에 대한 접근 실패 때문에 다른 경로까지 초기화하거나 일시적인 통신 장애에서 사용자의 작업을 잃게 만들 수 있다. 반대로 실패한 파일 한 곳만 숨기면 Workspace 전체 접근이 없어졌을 때 다른 경로의 캐시가 노출될 수 있다.

팀 Backend가 반환하는 HTTP 상태 코드와 ProblemDetails의 오류 코드를 대조해 오류 범위를 분리했다. ProblemDetails는 HTTP 오류를 구조화해 클라이언트에 전달하는 방식이다.

| 응답 | 파일 화면의 처리 |
| --- | --- |
| 401 | 인증 세션 만료 처리 및 로그인 이동 |
| 403, 단 파일 자체 권한 오류 제외 | Workspace 단위 접근 상태 변경 |
| 404 + `not_found` | LabInstance 등 접근 대상 부재로 Workspace 단위 처리 |
| 409 | 환경 준비 상태 또는 대상 변경으로 Workspace 단위 처리 |
| 403 + `file_permission_denied`, 404 + `path_not_found` | 해당 파일·경로 오류로 처리 |
| 503, 네트워크 오류 | 일시적 연결 실패로 처리하고 미저장 수정본 보존 |

예를 들어 A 파일에서 LabInstance 전체에 대한 403이 발생했다면 이전에 B 파일을 읽어 둔 캐시도 신뢰할 수 없다. 반면 A 파일의 운영체제 권한 때문에 읽지 못한 상황이라면 B 파일까지 일괄 차단할 필요는 없다.

이것은 Frontend에서 서버 권한을 새로 부여하는 기능이 아니다. 서버가 내린 접근 판단을 화면과 일치시키고 이전 캐시가 다시 표시되지 않도록 하는 처리다.

### 요청의 epoch로 지연 응답 구분

Workspace 단위의 접근 경계를 QueryClient에 메타데이터로 추가했다. 여기에는 접근 시점의 번호인 epoch와 해당 시점 이후 새롭게 조회에 성공한 폴더·파일 경로를 기록했다. 화면이 사라졌다가 다시 만들어져도 같은 QueryClient에 남아 있는 이전 성공 캐시만으로 화면을 복구하지 않기 위해서다.

접근 상태가 변경되면 epoch를 증가시키고 승인된 경로 목록을 비운다. 이후 GET 요청은 시작 시점의 epoch를 기억했다가 응답을 받았을 때 현재 epoch와 비교한다.

~~~text
설명용 예시: 같은 LabInstance, generation 1

epoch 0: B 파일 GET 요청 시작
epoch 1: A 파일에서 Workspace 접근 거부 → 승인 경로 초기화
epoch 0: 지연된 B GET 성공 → 현재 접근 승인으로 인정하지 않음
epoch 1: 새 B GET 성공 → 새 파일 응답 반영 후 B 경로 표시
~~~

새 Tree 조회에 성공했더라도 파일 본문의 접근까지 승인된 것은 아니므로 폴더와 파일을 각각 확인한다. 새 조회 결과를 캐시에 먼저 반영한 뒤 접근을 허용하도록 순서를 정했다. 접근 메타데이터의 변경은 `useSyncExternalStore`를 통해 구독해 Query observer의 일괄 알림 사이에 이전 값이 다시 표시되지 않도록 했다.

## VM이 교체되어도 미저장 수정본은 별도로 보관

실습 환경의 상태가 READY에서 PROVISIONING으로 바뀌면 파일 편집기 컴포넌트가 화면에서 제거된다. 초안이 편집기 내부 상태에만 있으면 컴포넌트가 다시 생성될 때 그 내용도 사라질 수 있다.

초안을 웹 저장소나 별도의 서버에 영구 저장하는 방식도 가능하지만, 실습 파일 내용이 사용자 인증 및 실습 환경의 범위를 벗어나 오래 남는 새로운 문제가 생긴다. 이번에는 새 저장 시스템을 추가하지 않고 부모인 LabPage의 React 메모리에 보관하는 방식을 사용했다.

미저장 수정본에는 원래 LabInstance, generation, 파일 경로, 편집 내용, 읽었을 때의 ETag를 함께 보관했다. 다른 환경으로 바뀌었다고 해서 그 초안이 새 파일의 수정 내용이 되는 것은 아니다.

![Workspace 환경 교체와 미저장 수정본 보호](../../images/labbit-workspace-recovery-verification/workspace-generation.svg)

동일 LabInstance의 새 generation에서는 사용자가 현재 환경의 해당 파일을 확인할 수 있게 했다. 새 GET으로 파일 접근과 ETag를 확인한 후, 최신 파일을 기준으로 사용자가 수정본 복원을 명시적으로 선택하는 경우에만 초안을 새 generation과 파일 버전에 연결했다. 다른 LabInstance로 교체된 경우에는 이전 초안을 새 환경에 적용하지 않고 폐기 선택을 제공했다.

초안은 해당 탭의 메모리에만 남는다. 권한이 없어졌을 때 본문을 다시 보여주지 않으며, 페이지를 벗어나거나 새로고침할 때에는 미저장 수정본이 있는지 확인하도록 했다. 저장 중에는 일반적인 파일·페이지 이동을 차단했다.

## ETag로 파일 저장 충돌을 제어

Labbit의 파일 API는 GET으로 읽은 파일의 버전 정보를 HTTP 응답 헤더인 ETag(Entity Tag)로 전달한다. Frontend는 PUT으로 저장할 때 그 값을 `If-Match` 헤더에 담아 보낸다.

다른 사용자나 프로세스가 먼저 파일을 변경했다면 서버가 조건을 비교해 저장을 거절한다. Labbit Backend는 이 경우 412 Precondition Failed와 `stale_revision` 오류를 반환한다.

~~~http
# 설명용 HTTP 요청의 핵심 필드
PUT /lab-instances/example-instance/files/content?path=README.md
If-Match: "revision-1"
Content-Type: application/json

{"content":"updated text"}
~~~

기존 조건부 저장 API를 그대로 활용했다. ETag가 맞는다고 해서 이전 VM의 초안을 새 VM에 자동 적용해도 된다는 뜻은 아니다. 먼저 현재 LabInstance와 generation을 확인하고 복원을 선택한 뒤, 현재 파일에서 읽은 ETag로 저장한다.

서버가 412를 반환하면 파일을 다시 읽고 내용을 확인해야 한다. 저장 결과 자체를 알 수 없는 503 오류에도 자동 PUT을 반복하지 말고 다시 읽어 확인하도록 안내했다. 일시적인 전송 실패와 저장 충돌을 구분한 이유다.

### 저장 완료 응답이 늦게 도착할 때

초안을 부모 페이지에 올렸지만 저장 요청의 상태를 편집기 내부에만 두면 문제가 남는다. 기존 편집기가 사라지고 새 편집기가 생성되는 동안 처음 PUT 요청이 아직 실행 중일 수 있기 때문이다.

저장 시작부터 HTTP 요청이 실제로 끝날 때까지 부모 페이지의 pending 상태를 유지하도록 변경했다. 이를 통해 편집기 재생성 중에도 중복 저장과 편집·이동을 막았다.

저장 성공 시에도 무조건 미저장 표시를 지우지 않았다. 현재 Class 조회 결과의 READY 상태와 LabInstance, generation, 파일 경로가 원래 요청과 일치하는지 확인하고, 보관한 초안의 ETag와 내용까지 비교해 해당 수정본의 저장 성공일 때만 보관본을 제거하도록 했다.

반대로 새 generation에서 사용자가 초안을 명시적으로 복원한 경우라면 복원 시점의 ETag와 generation으로 보관본을 갱신해야 한다. 그렇지 않으면 추가 입력 없이 바로 저장했을 때 파일은 저장됐는데 미저장 표시가 계속 남을 수 있다. 마지막 코드 리뷰에서 이 경로를 보완했다.

## 구현 범위와 실제 확인

10월 20일 내가 보완한 Workspace 파일 접근 PR은 LabPage, WorkspaceFilePanels와 관련 회귀 테스트를 변경했다. Backend API나 VM 제어 로직을 새로 구현한 것이 아니라 팀이 제공한 계약을 이용해 Frontend의 캐시, 초안, 비동기 요청의 상태를 맞춘 작업이다.

마지막 리뷰에서는 LabInstance 부재를 나타내는 404 이후 다른 파일의 캐시가 표시되는 경우와 새 generation에서 복원한 초안이 저장 후에도 남는 경우를 테스트에 추가했다. 두 경로는 수정 전에 실패했고 수정 후 파일 접근 테스트 26건이 모두 통과했다. CODEOWNER의 최종 승인과 병합까지 확인했다.

10월 22일에는 AWS 환경에 실제 접속해 강사와 학생 각각 READY Workspace 진입, File Tree와 Terminal Targets의 HTTP 200 응답을 확인했다. 앞서 File API가 503을 반환했을 때 Connector 설정과 VM 파일 전송 환경은 해당 담당자가 조치했고, 나는 두 계정의 복구된 파일 목록과 정상 빈 폴더 표시를 다시 확인했다.

실제 브라우저에서 확인한 것은 이 조회 경로까지다. 환경 교체·권한 회수와 저장 경합에 대한 위 조건은 코드 및 자동 회귀 시험에서 확인한 동작이다.

## 참고자료

- [TanStack Query - Query Keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys)
- [React - Preserving and Resetting State](https://react.dev/learn/preserving-and-resetting-state)
- [RFC 9110 - If-Match](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1)
