---
title: OneReport - 신고 분류와 기관 배정을 일관되게 연결하기
date: 2026-12-29
draft: false
record_period: 2026.08.19~08.21 해커톤
description: 규칙 기반 자동분류, 최종 Category 중심의 Track 및 Routing, 기관별 처리 상태와 Timeline 설계.
categories:
- Lab & Projects
series:
- OneReport
record_type: project
series_order: 2
study_date: '2026-08-19'
slug: onereport-routing-smoke
tags:
- FastAPI
- PostgreSQL
- REST API
- SSE
- AWS
- Testing
---

[OneReport](../onereport-project/)에서 처음 구현한 신고 흐름은 시민이 사고 유형을 직접 선택한 뒤 신고하고, Backend가 해당 유형에 맞는 기관을 배정하는 방식이었다. 하지만 시민이 담당기관을 몰라도 신고할 수 있게 만들겠다는 서비스의 목적에는 여전히 부족했다.

신고 내용을 읽어 자동으로 유형을 추천하도록 바꾸더라도 분석 단계와 실제 접수 단계의 기관 배정 결과가 서로 달라진다면 혼란이 생길 수 있다. 특히 하나의 신고에 여러 사고 유형이 포함되거나 사용자가 추천 유형을 수정하는 경우가 중요했다.

나는 Backend 공동 담당으로 Report·Incident 모델, 기관 배정 및 상태 전이, Timeline REST API와 SSE, 규칙 기반 분석과 API 계약·Smoke Test에 참여했다.

## 수동 분류를 보완하는 자동분류 방식

8월 20일 팀은 기존 수동 Category 선택을 유지하면서 자연어 분석 API를 추가했다. 자동분류의 결과가 항상 정확하다고 가정하지 않고, 사용자가 추천을 확인하거나 수정하고 기존 신고 절차로 이어갈 수 있게 했다.

3일간의 해커톤에서 사용한 방식은 Keyword·Phrase 규칙이었다. 기존 수동 분류를 보완하면서 별도 분석 모델 없이 구현할 수 있었다. 다른 구현 방식과 비교하면 다음과 같다.

| 방식 | 장점 | 고려할 점 |
| --- | --- | --- |
| 수동 Category 선택 | 동작이 명확하고 별도 분석기 불필요 | 시민이 사고 유형을 판단해야 함 |
| Keyword·Phrase 규칙 | 판단 근거 설명과 회귀 시험이 쉬움 | 표현 변화와 중의어에 대응하도록 규칙 관리 필요 |
| LLM 기반 분류 | 자유로운 자연어 표현에 대응할 가능성 | 응답 구조·지연·비용과 오류 통제 필요 |
| Vision을 이용한 분류 | 사진에서 상황 단서를 얻을 가능성 | 이미지 분석 모델과 추가 검증 필요 |

규칙 기반 분류는 기존 Backend의 Category와 기관 배정 로직을 그대로 활용할 수 있었다. LLM과 Vision은 구현하지 않았으며, 사진은 S3 저장·조회에 사용했다.

## 단일 단어보다 문맥을 고려하기

분류기의 입력은 신고 설명 텍스트였다. 텍스트를 정규화한 뒤 Keyword나 Phrase(구절) 규칙으로 유형을 확인하고 복수 Category 및 Severity(우선순위)를 반환하도록 했다.

예를 들어 차량 사고와 인명 피해, 전기 설비 파손이 함께 설명된 신고라면 한 종류만 남기는 것이 아니라 각각의 유형을 유지해야 한다. 같은 사건에 여러 기관의 대응이 필요할 수 있기 때문이다.

하지만 단순히 단어가 포함되는지만 검사하면 문맥을 놓치게 된다. '구조'는 인명을 구하는 행위일 수도 있고 건물 구조를 의미할 수도 있다. '연기'도 화재 상황뿐 아니라 행사 연기를 뜻할 수 있다.

8월 21일에는 자연스러운 사고 설명을 더 잘 처리하도록 구어체와 구절 규칙을 확장하면서 오탐 사례도 보강했다.

| 입력 사례 | 분류 시 고려한 문제 |
| --- | --- |
| 전선에서 불꽃이 난다 | 화재 및 전기 설비 위험의 문맥 |
| 불꽃놀이 소리가 시끄럽다 | '불꽃'이라는 단어만으로 화재로 판단하면 오탐 |
| 전기요금이 많이 나왔다 | '전기'가 있다고 설비 파손은 아님 |
| 가스레인지가 오래됐다 | '가스'가 있다고 누출은 아님 |

구체적인 유형이 잡히지 않아도 충분한 신고 설명이라면 기타 생활·공공신고인 OTHER_CIVIC으로 연결했다. 반대로 인사말이나 의미 없는 짧은 입력까지 강제로 생활신고로 분류하지 않았다.

## 최종 Category를 기준으로 기관을 배정하기

![분석 결과의 확인과 수정 이후 최종 Category 기준 기관 배정](../../images/onereport-routing-smoke/routing-flow.svg)

같은 신고 유형을 선택했는데도 자동분석과 실제 접수 과정에서 서로 다른 기관이 배정된다면 추천 결과를 신뢰하기 어렵다. 이를 막기 위해 분석기 내부에 기관 목록을 따로 구현하는 대신 기존 공통 Routing 함수를 재사용했다.

~~~text
분석 API
  텍스트 → 추천 Category → route_categories → 추천기관

신고 접수 API
  사용자 확정 Category → route_categories → 실제 기관 배정
~~~

아래는 당시 PoC의 대표적인 유형과 기관 역할의 매핑을 정리한 것이다. 실제 공공기관의 관할을 판정하는 시스템은 아니었다.

| Category | PoC 기관 역할 |
| --- | --- |
| TRAFFIC_ACCIDENT | 경찰, 도로관리 |
| HUMAN_INJURY / FIRE_RISK | 소방 |
| ELECTRIC_DAMAGE | 전력 |
| ROAD_DAMAGE | 도로관리 |
| GAS_RISK | 가스 |
| ANIMAL_CARCASS / OTHER_CIVIC | 지자체 |

인명 피해와 화재 위험이 함께 분류되면 두 Category 모두 소방을 요구하지만, 실제 기관 배정 목록에는 소방이 한 번만 들어가도록 했다. 유형은 복수로 유지하면서 처리기관의 중복은 제거한 것이다.

마지막 날에는 긴급·복합대응(EMERGENCY)과 생활·공공신고(CIVIC)의 처리 Track을 도입했다. Track은 어떤 업무 흐름을 적용할지 나타내고 Severity는 우선순위를 나타낸다. 둘을 같은 값으로 다루지 않았다.

Track을 DB에 별도로 저장하는 대신 최종 Category에서 파생하도록 한 것도 중요했다.

~~~text
최종 Category 중 긴급 유형 존재 → EMERGENCY
생활·공공 유형만 존재            → CIVIC
유형 없음                        → Track 미결정
~~~

예를 들어 사용자가 추천된 긴급 유형을 삭제하고 도로 파손 유형만 남겼다면 분석 당시의 긴급 Track을 계속 사용해서는 안 된다. 최종 Category를 단일 기준(Source of Truth)으로 두고 Track과 Routing을 계산하면 독립 필드가 서로 어긋나는 상태를 줄일 수 있다.

## 하나의 사건과 여러 기관의 처리 상태를 분리하기

기관별 처리 상태를 Incident의 한 컬럼에만 저장하면 경찰이 처리를 끝냈지만 도로관리기관은 아직 현장 확인 중인 상황을 표현하기 어렵다.

그래서 팀은 PostgreSQL에서 Report, Incident, IncidentAgency, TimelineEvent를 구분했다.

~~~text
Report 1 ─ 1 Incident
Incident 1 ─ N IncidentAgency N ─ 1 Agency
Incident 1 ─ N TimelineEvent
~~~

Report와 Incident를 별개로 모델링했지만 당시 구현의 관계는 1:1이었다. 여러 시민의 동일 사건 신고를 N:1로 합치는 것은 구현 범위가 아니었다.

기관별 처리 상태는 같은 Backend enum을 사용했다.

| 상태 | 긴급 대응 화면 | 생활·공공신고 화면 |
| --- | --- | --- |
| ASSIGNED | 배정됨 | 담당 배정 |
| RECEIVED | 접수 | 접수 |
| DISPATCHED | 출동 | 처리 준비 |
| ARRIVED | 현장 도착 | 현장 확인 |
| IN_PROGRESS | 조치 중 | 처리 중 |
| COMPLETED | 완료 | 완료 |

처리 대상이 생활·공공신고로 늘어나더라도 상태 관리 로직 전체를 새로 구현하는 대신 업무 의미에 맞는 표시를 적용할 수 있었다. 모든 참여기관의 처리가 완료되면 사건을 RESOLVED로 전환하고, 관리자가 필요한 경우 CLOSED로 종료하는 구조였다.

## 상태 변경을 저장하고 화면에도 전달하기

기관의 상태 변경은 단순히 화면의 문자 하나를 갱신하는 일이 아니다. 사건 처리 상태를 DB에 남겨야 다음 조회에서도 같은 결과를 얻고, 시민과 다른 참여기관도 변경사항을 알 수 있어야 한다.

당시 구성에서는 상태 변경 요청을 Backend가 처리하고 TimelineEvent를 저장한 뒤 DB 트랜잭션이 완료되면 SSE 이벤트를 전달하도록 했다.

~~~text
기관 상태 변경 요청
  → 기관별 상태와 Timeline 저장
  → DB Commit
  → SSE 이벤트 전달
  → 브라우저 상태 갱신
~~~

Timeline은 영속적으로 남는 사건 이력이고 SSE는 변경을 빠르게 전달하는 수단이다. 사용자가 지속적으로 HTTP 요청을 보내는 Polling 대신 서버에서 화면으로 변경을 알려줄 수 있는 SSE를 사용했다. 양방향 메시지 전송이 필요한 상황이라면 WebSocket도 대안이지만, 이 프로젝트에서는 일반 상태 변경 요청을 REST API로 처리하고 화면에 전달할 이벤트를 분리하는 것이 가능했다. 이벤트 연결이 끊기면 REST 상세 조회로 최종 상태를 다시 맞췄다.

## 분류 규칙과 API 응답을 따로 생각해야 했던 사례

8월 21일 분류 규칙 확장 후 Backend CI에서 Integration Test 한 건이 실패했다. 화재 오탐을 막기 위해 '불꽃'보다 문맥이 있는 '불꽃이' 계열 표현으로 제한했는데, 실제 분류는 정상이어도 사용자에게 제공하는 설명 문구가 함께 바뀌었다.

팀은 판별에 사용하는 표현과 사용자 표시용 Reason을 분리해 수정했다. '불꽃놀이' 오탐 방지 규칙을 되돌리지 않고 설명만 자연스러운 기존 표현으로 정규화했다. 규칙의 정확성뿐 아니라 기존 API 응답 계약도 함께 보존해야 한다는 사례다.

분류 Unit Test가 통과했어도 Backend Integration Test에서는 응답 회귀가 드러났다. 수정 이후 8월 21일 최종 Backend·Frontend 테스트와 TypeScript 검사, 프로덕션 빌드가 통과했다.

실제 배포 환경에서는 이전에 API health가 502를 반환했던 기록이 있었다. 팀의 배포 정상화 이후 마지막 날 HTTPS, 사용자 인증, 복합 신고 분석과 기관 배정, RDS에 신고 생성, S3 사진 업로드 및 Presigned GET, 기관 상태·Timeline·협업기관 추가, 관리자 조회까지 주요 흐름을 연결해 Smoke Test를 마쳤다. 소스 코드의 성공과 실제 환경의 연결을 별개의 기준으로 확인한 것이다.

## 참고자료

- [FastAPI - Request Body](https://fastapi.tiangolo.com/tutorial/body/)
- [MDN - Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)
- [AWS S3 - Presigned URL](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html)
