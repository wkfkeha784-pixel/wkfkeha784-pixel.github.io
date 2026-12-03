# jaradom

기술과 일상 기록을 위한 개인 블로그. 기존 사이트 이름과 별개로 게시글 URL과 발행 기록은 그대로 유지합니다.

Hugo 기반의 개인 기술·일상 블로그입니다. 외부 테마나 데이터베이스 없이 Markdown으로 글을 관리합니다.

- 운영 주소: https://wkfkeha784-pixel.github.io/
- Hugo 0.171.0, GitHub Pages, GitHub Actions
- PR에서 빌드·검증, main 반영 후 자동 배포

## 글 작성 및 발행

1. 공개 가능한 글을 Markdown으로 작성합니다. 개인 노트는 공개용으로 정리하고 민감정보·저작권·기술 정확성을 검토합니다.
2. 공개가 결정된 글만 `content/posts/<slug>.md`에 추가합니다. GitHub 웹 편집기 또는 로컬 편집기를 사용할 수 있습니다.
3. 다음 Front Matter를 작성합니다(날짜와 분류·태그는 실제 글에 맞게 변경).

```yaml
---
title: "글 제목"
date: YYYY-MM-DD
record_period: "학습 기간 YYYY.MM.DD~YYYY.MM.DD"
draft: false
description: "글의 간단한 설명"
categories: ["Engineering"]
series: []
weeks: []
record_type: "article"
study_date: ""
tags: ["Linux"]
---
```

`date`는 실제 발행일을 기록합니다. 과거 학습·작업 날짜로 소급하지 않습니다. 화면에는 선택 항목인 `record_period`만 표시합니다(예: `학습 기간 2026.05.12~2026.05.15`, `작업일 2026.08.13`, `조사일 2026.12.03`). 표시할 날짜가 없으면 생략하거나 빈 문자열로 둡니다. 글 목록 정렬과 RSS 발행일은 실제 `date` 기준이며 공개 Git 이력에도 발행 시점이 남습니다.

4. 별도 브랜치에서 PR을 생성하고 CI 통과 및 변경 내용을 확인한 뒤 main에 병합합니다.
5. Actions의 배포 성공과 실제 게시글 URL을 확인합니다. 수정할 때는 같은 slug를 유지합니다.

카테고리는 Engineering, Lab & Projects, Learning, Tech Insights, Productivity, Life & Culture 중 실제 글에 맞게 선택합니다. 태그는 필요한 것만 추가합니다.

### 분류 및 탐색 규칙

- `categories`: 기존 상위 카테고리, 보통 1개. 기존 카테고리 URL 유지.
- `series`: 동일한 교육 과정·프로젝트·연속 학습의 이름. 해당 시리즈는 한 상위 카테고리에서 관리합니다.
- `weeks`: 시리즈 이름을 포함하는 고유 주차 이름(예: `KT Cloud 부트캠프 1주차`). 전체 목차에는 주차를 넣지 않습니다.
- `record_type`: `index`(전체 목차), `weekly`(주간 기록), `daily`(상세 기록), `article`(독립 기술 글), `project`(프로젝트) 중 하나.
- `study_date`: 기록 정렬 기준일 `YYYY-MM-DD` 문자열. 기간 기록은 실제 시작일, 확인되지 않으면 빈 문자열. 발행일 `date`는 변경하지 않습니다.
- `tags`: Network, Linux, AWS 등 기술 축. 시리즈와 분류는 별도 메타데이터이며 파일/URL을 이동하지 않습니다.

글 목록과 검색 페이지는 전체 공개 JSON 인덱스에 대해 제목/본문/태그 검색, 복합 조건, 날짜 정렬과 15개씩 동적 페이지 이동을 지원합니다. 분류 페이지에서는 해당 분류의 글만 검색합니다. URL 쿼리에 필터 상태를 보존하며 JS 또는 인덱스 오류 시 기존 정적 목록과 링크를 사용할 수 있습니다. 이전·다음 글은 같은 시리즈와 글 유형의 기록일 순서(독립 글은 같은 분류 발행일 순서)를 따릅니다. 이론·실습·개인 기여·팀 성과를 구분하고 필요한 경우 공식 출처와 검증일을 기록합니다.

**주의:** 이 저장소는 공개입니다. `draft: true`는 사이트 빌드에서 글을 제외할 뿐, GitHub의 원문·브랜치·PR·커밋 이력을 비공개로 만들지 않습니다. 비공개 초안, 개인정보, 인증정보, 내부 자료는 커밋하지 않습니다. 공개가 승인된 첨부 파일도 동일하게 검토합니다.

## 개발 및 검증

- 로컬 미리보기: `hugo server --bind 127.0.0.1`
- 빌드: `hugo build --gc --minify --panicOnWarning`
- 검사: `python3 scripts/verify_site.py --hugo hugo` (Python 3.11 이상)
- CI는 Node 내장 테스트, 격리된 테스트 글, 실제 발행용 빌드 및 로컬 HTTP 서버의 Chromium/Chrome 헤드리스 브라우저 기능 검증을 수행합니다. `python3 scripts/verify_site.py --hugo hugo --browser`로 재현할 수 있습니다(Chrome 또는 Chromium 필요). 실제 배포 URL 브라우저 검증은 별도입니다.

[Hugo 공식 문서](https://gohugo.io/)

## 배포 캐시 일관성

CSS·JavaScript 및 검색 데이터는 Hugo SHA-256 fingerprint 경로로 참조합니다. 기존 정적 경로와 `index.json`은 호환성을 위해 보존하되 새 화면은 해당 배포의 fingerprint 자산을 사용합니다. CI에서 fingerprint 무결성, 기존 경로에 오래된 자산을 넣은 격리 브라우저, 필터의 실제 computed style을 검사합니다. 운영 화면이 비정상이면 원격 URL과 로딩 자산 버전을 별도로 확인합니다.

## 브랜드 자산

`static/images/jaradom-logo.svg`는 확정된 기하학적 물고기 심볼이다. 헤더와 SVG 파비콘은 동일한 SHA-256 fingerprint 자산을 사용한다. 사이트의 기존 라이트·다크 팔레트, 게시글 URL, 검색·분류 및 배포 규칙을 유지한다.

## 소개 및 외부 공유

소개 페이지는 닉네임 중심으로 운영하고 공개 GitHub 프로필·웹 포트폴리오로 연결한다. 공통 헤더의 Open Graph 및 Twitter Card 메타데이터는 각 페이지 제목·설명·canonical URL을 사용한다. `static/images/jaradom-og-v1.png`는 1200×630 공통 공유 이미지(브랜드 원본의 웹용 4색 PNG)이며, 변경 시 버전 파일명과 검증 SHA-256을 함께 갱신한다. 외부 서비스별 공유 캐시는 별도 확인이 필요하다.
