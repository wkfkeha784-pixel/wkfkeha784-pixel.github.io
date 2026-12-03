# 기술과 일상

Hugo 기반의 개인 기술·일상 블로그입니다. 외부 테마나 데이터베이스 없이 Markdown으로 글을 관리합니다.

## 개발

- Hugo 0.171.0
- 로컬 미리보기: hugo server --bind 127.0.0.1
- 빌드: hugo build --gc --minify --panicOnWarning
- 검사: python3 scripts/verify_site.py --hugo hugo

공개 저장소에는 공개 가능한 콘텐츠만 포함합니다. CI는 임시 디렉터리에서 빌드와 테스트를 수행합니다. 현재 워크플로에는 배포 단계가 없습니다.

[Hugo 공식 문서](https://gohugo.io/)
