# 기술과 일상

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
tags: ["Linux"]
---
```

`date`는 실제 발행일을 기록합니다. 과거 학습·작업 날짜로 소급하지 않습니다. 화면에는 선택 항목인 `record_period`만 표시합니다(예: `학습 기간 2026.05.12~2026.05.15`, `작업일 2026.08.13`, `조사일 2026.12.03`). 표시할 날짜가 없으면 생략하거나 빈 문자열로 둡니다. 글 목록 정렬과 RSS 발행일은 실제 `date` 기준이며 공개 Git 이력에도 발행 시점이 남습니다.

4. 별도 브랜치에서 PR을 생성하고 CI 통과 및 변경 내용을 확인한 뒤 main에 병합합니다.
5. Actions의 배포 성공과 실제 게시글 URL을 확인합니다. 수정할 때는 같은 slug를 유지합니다.

카테고리는 Engineering, Lab & Projects, Learning, Tech Insights, Productivity, Life & Culture 중 실제 글에 맞게 선택합니다. 태그는 필요한 것만 추가합니다. 이론·실습·개인 기여·팀 성과를 구분하고 필요한 경우 공식 출처와 검증일을 기록합니다.

**주의:** 이 저장소는 공개입니다. `draft: true`는 사이트 빌드에서 글을 제외할 뿐, GitHub의 원문·브랜치·PR·커밋 이력을 비공개로 만들지 않습니다. 비공개 초안, 개인정보, 인증정보, 내부 자료는 커밋하지 않습니다. 공개가 승인된 첨부 파일도 동일하게 검토합니다.

## 개발 및 검증

- 로컬 미리보기: `hugo server --bind 127.0.0.1`
- 빌드: `hugo build --gc --minify --panicOnWarning`
- 검사: `python3 scripts/verify_site.py --hugo hugo` (Python 3.11 이상)
- CI는 격리된 테스트 글과 실제 발행용 빌드를 검증합니다. 실제 운영 브라우저 검증은 별도입니다.

[Hugo 공식 문서](https://gohugo.io/)
