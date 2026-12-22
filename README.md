# 스미마셍

일본 여행 중에 살 물건을 상황별로 고르고, 매장 직원에게 일본어로 보여주는 웹입니다.
일본어로 물었을 때 AI들이 추천한 제품을 GenRank.com API(일본판)로 가져옵니다.

## 실행

1. `.env.example`을 `.env`로 복사하고 API 키를 넣습니다. `.env`는 GitHub에 올라가지 않습니다.
2. `node --env-file=.env scripts/fetch.mjs` 로 `data.js`를 새로 만듭니다.
3. `index.html`을 엽니다.

- `questions.json`: 화면에 보이는 상황과 GenRank 질문
- `names.json`: 일본어 제품명의 한국어 표기 (`kr` 한국 브랜드, `skip` 제외, `show` 화면용 일본어)

출처: GenRank.com
