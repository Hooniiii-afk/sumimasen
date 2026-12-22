# 스미마셍

일본에서 사려던 물건이 한국에도 있는지 가려 주고, 엔화 가격을 한국 가격과 비교해 주는 웹입니다.
같은 종류를 일본어로 물었을 때와 한국어로 물었을 때 AI들이 추천한 제품을 맞춰 봅니다. 살 것은 담아서 매장 직원에게 일본어로 보여줄 수 있습니다.

- 써 보기: https://hooniiii-afk.github.io/sumimasen/
- 시연 영상과 심사평: https://www.genrank.com/ko-kr/contest/works/dev/0468

## 쓴 GenRank.com API

- `GET https://www.genrank.com/api/v2/questions/results?language=ja&slugs=질문1,질문2,...`
  질문 12개의 AI별 답변에서 제품 이름과 순서를 읽어, 추천한 AI가 많은 순서로 정리합니다.
- `GET https://www.genrank.com/api/v2/categories/{key}/rankings?language=ko&limit=100&offset=...`
  같은 종류의 한국판 순위를 500위까지 받아, 일본 AI가 추천한 제품이나 브랜드가 있는지 찾습니다. 지난주 순위(`previous_rank`)로 이번 주에 움직인 제품도 보여줍니다.

API 키가 브라우저에 드러나지 않도록 데이터를 미리 받아 저장해 두고, 화면은 저장한 결과로 만듭니다.

## 함께 쓴 데이터

- 환율: [Frankfurter](https://frankfurter.dev) (유럽중앙은행 기준). 화면을 열 때 새로 받고, 못 받으면 저장해 둔 환율을 씁니다.
- 면세 한도: [관세청](https://www.customs.go.kr/kcs/cm/cntnts/cntntsView.do?cntntsId=829&mi=2842) (800달러, 술은 따로 2L 이하 400달러 이하)
- 글꼴: [Pretendard](https://github.com/orioncactus/pretendard) (SIL Open Font License)

한국판 순위에 있다고 해서 꼭 한국 매장에서 파는 것은 아닙니다. 그래서 화면에서는 근거가 된 순위를 보여주고 가격을 직접 확인하게 합니다.

## 실행 방법

Node.js 20.6 이상과 Python이 필요합니다.

1. `.env.example`을 `.env`로 복사하고 [GenRank API 키](https://www.genrank.com/api-key)를 넣습니다. `.env`는 GitHub에 올라가지 않습니다.
2. `node --env-file=.env scripts/fetch.mjs`: 데이터를 받아 화면까지 만듭니다. API 한도(1분 30건)에 맞춰 받아서 1~2분 걸립니다.
3. `python -m http.server 4173`을 실행하고 http://localhost:4173 을 엽니다.

키 없이 화면만 다시 만들려면 `node scripts/build.mjs`를 실행합니다.

## 새 측정 결과 반영

`.github/workflows/refresh.yml`이 매주 월요일에 새 결과를 확인하고, 바뀌었으면 화면을 다시 만들어 올립니다.
저장소의 Settings > Secrets and variables > Actions에 `GENRANK_API_KEY`를 넣어야 동작합니다.

## 문제가 생기면

- 환율이 늦거나 못 받은 경우: 가격 비교 화면에 알리고, 저장해 둔 환율로 계산합니다. 다시 받기 버튼이 나옵니다.
- 인터넷이 끊긴 경우: 화면에 알립니다. 담은 것과 직원 카드는 계속 쓸 수 있습니다.
- API 오류: 받아 둔 지난 결과를 그대로 보여주고, 일본판이 45일, 한국판이 4주를 넘으면 화면에서 알립니다.
- 추천 결과가 없는 상황: 화면에 결과가 없다고 알립니다.
- 담기 기능을 못 불러온 경우: 아래 버튼에 새로고침 안내가 나옵니다.

## 파일

- `questions.json`: 화면에 보이는 상황과 GenRank 질문
- `names.json`: 일본어 제품명의 한국어 표기 (`kr` 한국 브랜드, `skip` 제외, `show` 화면용 일본어)
- `matches.json`: 한국판에서 표기가 다른 제품을 찾는 이름 (`near`는 같은 브랜드의 다른 제품)
- `data.json`: API에서 받아 정리한 결과
- `scripts/build.mjs`: `index.html`, `q/`, `sitemap.xml`을 만드는 코드 (만들어진 파일은 직접 고치지 않습니다)
- `scripts/og.py`: 링크를 공유할 때 나오는 그림 `og/`를 만드는 코드

출처: GenRank.com
