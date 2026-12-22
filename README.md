# 스미마셍

일본 여행 중에 살 물건을 상황별로 고르고, 매장 직원에게 일본어로 보여주는 웹입니다.
일본어로 물었을 때 AI들이 추천한 제품을 GenRank.com API(일본판)로 가져옵니다.

- 써 보기: https://hooniiii-afk.github.io/sumimasen/
- 시연 영상: https://youtu.be/U3og25GhRlw

## 쓴 GenRank.com API

`GET https://www.genrank.com/api/v2/questions/results?language=ja&slugs=질문1,질문2,...`

질문 12개의 AI별 답변에서 제품 이름과 순서를 읽어, 추천한 AI가 많은 순서로 정리합니다.
API 키가 브라우저에 드러나지 않도록 데이터를 미리 받아 저장해 두고, 화면은 저장한 결과로 만듭니다.

## 실행 방법

Node.js 20.6 이상과 Python이 필요합니다.

1. `.env.example`을 `.env`로 복사하고 [GenRank API 키](https://www.genrank.com/api-key)를 넣습니다. `.env`는 GitHub에 올라가지 않습니다.
2. `node --env-file=.env scripts/fetch.mjs`: 데이터를 받아 화면까지 만듭니다.
3. `python -m http.server 4173`을 실행하고 http://localhost:4173 을 엽니다.

키 없이 화면만 다시 만들려면 `node scripts/build.mjs`를 실행합니다.

## 새 측정 결과 반영

`.github/workflows/refresh.yml`이 매주 월요일에 새 결과를 확인하고, 바뀌었으면 화면을 다시 만들어 올립니다.
저장소의 Settings > Secrets and variables > Actions에 `GENRANK_API_KEY`를 넣어야 동작합니다.

## 문제가 생기면

- API 오류: 받아 둔 지난 결과를 그대로 보여주고, 측정한 지 45일이 넘으면 화면에서 알립니다.
- 추천 결과가 없는 상황: 화면에 결과가 없다고 알립니다.
- 담기 기능을 못 불러온 경우: 아래 버튼에 새로고침 안내가 나옵니다.

## 파일

- `questions.json`: 화면에 보이는 상황과 GenRank 질문
- `names.json`: 일본어 제품명의 한국어 표기 (`kr` 한국 브랜드, `skip` 제외, `show` 화면용 일본어)
- `data.json`: API에서 받아 정리한 결과
- `scripts/build.mjs`: `index.html`, `q/`, `sitemap.xml`을 만드는 코드 (만들어진 파일은 직접 고치지 않습니다)
- `scripts/og.py`: 링크를 공유할 때 나오는 그림 `og/`를 만드는 코드

출처: GenRank.com
