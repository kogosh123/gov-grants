# 나도 받을 수 있는 정부 지원금

조건(만 나이, 사는 곳, 상황, 분야)을 고르면 받을 수 있을 만한 정부 혜택을 보여 주는 정적 웹사이트. 혜택마다 설명 페이지가 있다.

## 구조
- config.json: 사이트 이름, 도메인(baseUrl), 문의 메일, 운영명, 애드센스 게시자 ID. 빈칸이면 해당 기능은 꺼진다.
- data/curated.json: 직접 정리한 혜택 18건 (2026-12-13 기준). src/content.mjs 에 설명 글.
- data/api.json: scripts/fetch-data.mjs 가 행정안전부 API에서 받아 만드는 전체 혜택 (git에는 안 올림).
- src/: 화면 스타일(style.css), 조건 찾기 동작(finder.js), 설명 글(content.mjs).
- scripts/build.mjs: 위 파일로 dist/ 를 만든다. dist/ 가 그대로 올릴 사이트.
- .github/workflows/deploy.yml: 매일 데이터 갱신 + 빌드 + GitHub Pages 배포.

## 명령
```
node scripts/build.mjs                                   # 예시 데이터로 빌드
DATA_GO_KR_KEY=인증키 node scripts/fetch-data.mjs          # 전체 혜택 받기
node scripts/build.mjs                                   # 합쳐서 다시 빌드
```

## 확인된 것과 아닌 것
- 빌드, 조건 매칭, API 응답 변환은 가짜 응답으로 시험해 봤다.
- 실제 API 호출과 GitHub Actions 배포는 아직 돌려 보지 않았다.
- API 지원조건 코드 매핑(JA0110 나이 등)은 공공데이터포털 명세서 코드표를 따랐다.
