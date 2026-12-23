# 그 품종은 공고 중

강아지 사진 한 장(또는 품종 고르기)으로, AI가 그 품종을 권하며 붙인 “다만”과 그 품종이거나 그 사진을 닮은 개가 오늘 어느 보호소에 있는지를 나란히 보여 줍니다. 강아지를 처음 키워 보려는 사람이 품종을 정하기 전에 엽니다.

- 배포 주소: https://beeseo147.github.io/breed-on-notice/
- 출처: [GenRank.com](https://www.genrank.com/ko-kr/c/animals-dogs) · 사진·공고: [국가동물보호정보시스템(농림축산검역본부)](https://www.animal.go.kr/)
- 갱신: 매일 04:10(한국 시각), [.github/workflows/daily.yml](.github/workflows/daily.yml)

| 받는 것(API) | 언제 | 화면의 어느 줄이 되나 | 코드 |
|---|---|---|---|
| GenRank API v2: `animals-dogs` 질문들에 AI가 한 답 | 매주(월, 실패하면 화) | 첫 화면의 사실 한 줄, 품종의 머리(“답 N편 중 M편에서 권함”), AI의 말, “다만” | [fetch-genrank.ts](scripts/fetch-genrank.ts) → [talk.ts](src/lib/talk.ts), [fact.ts](src/lib/fact.ts) |
| 공공데이터포털 「구조동물 조회」: 공고 중·보호 중인 개 전부 | 매일 | 개 한 줄(사진, 나이·체중, 관할, 남은 공고일), 닮은 개 | [fetch-shelter.ts](scripts/fetch-shelter.ts) → [shelter.ts](src/lib/shelter.ts), [likeness.ts](src/lib/likeness.ts) |
| 공공데이터포털 「동물보호센터 정보」 | 매일 | [보호소 전화], [길찾기], 운영 시간, [내 지역] | 위와 같음 |
| 위키데이터: 개 품종의 한국어·영어 이름 | 매주 | 두 자료의 품종 이름 잇기, 그림 모델에 주는 이름 | [fetch-names.ts](scripts/fetch-names.ts) → [names.ts](src/lib/names.ts) |

```sh
npm ci              # Node 24 이상
npm run dev         # http://localhost:4321 — 키 없이도 뜬다(보호소는 견본 20마리, 화면이 견본임을 밝힌다)
npm run shelter     # 오늘의 보호소 자료 받기. DATA_GO_KR_KEY가 있어야 한다
npm run profile     # 보호소 사진의 점수 만들기. 키가 필요 없고, 처음에는 모델과 사진을 모두 받는다
npm run build       # dist/. 배포 주소는 SITE_URL, BASE_PATH로 준다
npm test            # 배포 폴더 검사는 빌드 뒤 npm run test:dist
```

**키는 저장소에 없습니다.** `GENRANK_API_KEY`와 `DATA_GO_KR_KEY`는 GitHub Actions의 비밀값과 저장소 바깥의 `../.env.txt`에서 환경 변수로만 읽고, 받는 단계에만 줍니다. 키 모양은 커밋 훅([.githooks/pre-commit](.githooks/pre-commit), 켜기: `git config core.hooksPath .githooks`), `npm test`, 빌드 뒤 `dist/` 검사가 각각 막습니다([check-secrets.ts](scripts/check-secrets.ts)). 사람이 손으로 채우는 자료 표도 없습니다.

## 화면

390×844, 2026-12-23에 그날 받은 자료로 찍었습니다.

| 첫 화면 | 품종을 골랐을 때: 기록된 개 | 사진을 골랐을 때: 내 사진과 나란히 |
|---|---|---|
| <img src="docs/shots/01-home.png" width="250" alt="첫 화면. 제목, 하는 일 한 줄, 믹스견을 꼽은 답의 수를 견준 사실 한 줄, 오늘 보호소의 마릿수, 강아지 사진 고르기 단추, 품종 고르기, 견본의 두 사진"> | <img src="docs/shots/04-breed-dogs.png" width="250" alt="푸들로 기록된 개의 목록. 개마다 사진, 나이와 체중, 보호소, 입양 문의 가능, 보호소 전화와 기억해 두기 단추. 첫 줄은 펼쳐서 특징과 길찾기가 보인다"> | <img src="docs/shots/06-photo-alike.png" width="250" alt="내 사진을 닮은 개의 목록. 줄마다 왼쪽에 내 사진, 오른쪽에 보호소 사진, 나이와 체중, 공고 남은 날"> |

셋째 화면의 왼쪽 사진(시험용): 위키미디어 공용 [File:2021-03-25 21.38.13 poodle ggomi.jpg](https://commons.wikimedia.org/wiki/File:2021-03-25_21.38.13_poodle_ggomi.jpg), Choikwangmo9, CC0.

## 응답 한 건이 화면의 한 줄이 되기까지

**보호소 공고** `441405202603768`(2026-12-23에 받음):

| 응답의 칸 | 값 | 화면 |
|---|---|---|
| `kindNm`, `age`, `weight`, `sexCd` | `보더 콜리`, `2024(년생)`, `20(Kg)`, `M` | 보더 콜리 2024년생 · 20kg · 수컷 |
| `orgNm`, `careNm` | `경기도 용인시`, `용인시 동물보호센터` | 경기도 용인시 · 용인시 동물보호센터 |
| `noticeEdt` | `20270102` | 공고 10일 남음 1월 2일까지 |
| `popfile1` | 사진 주소 | 사진(https로 바꾸어 그대로 건다). 그림 모델의 점수가 붙어 닮은 개를 찾는 데 쓰인다 |
| `desertionNo` | `441405202603768` | 사진과 이름에 걸린 공고 원문 링크 |
| `careOwnerNm`, `rfidCd`, 010 번호 | — | 받는 자리에서 버린다 |

**GenRank 답**: 질문 [훈련이 가장 쉬운 강아지 품종은?](https://www.genrank.com/ko-kr/q/dog-breeds-easiest-train-ko), 2026-12-20 측정 주, Claude

1. `entities`에 `보더 콜리`가 있다 → 보더 콜리를 “권한 답” 한 편.
2. `text`의 첫 줄 “훈련이 가장 쉬운 품종으로는 보더콜리가 가장 많이 꼽힙니다. 지능이 높고 주인의 지시를 빠르게 익히지만, 에너지가 많아 매일 운동과 놀이가 필요합니다.” → 한 품종만 말하는 줄이므로 그 품종의 말이 된다.
3. ‘운동’과 ‘필요’가 같은 마디에 있다 → “다만 · 운동량”을 말한 답 한 편. [보더 콜리 쪽](https://beeseo147.github.io/breed-on-notice/breed/q37710/)이 수를 세고, 인용한 문장마다 AI 이름, 측정 주, 질문 원본 링크를 단다.

## 자동 갱신

[daily.yml](.github/workflows/daily.yml)이 매일 04:10(한국 시각), `main`에 push할 때, 손으로 누를 때 돕니다.

1. 지난 실행의 `.cache/`(보호소 자료, 사진 벡터, 모델)를 되살린다.
2. 월·화에는 GenRank의 새 주와 위키데이터 이름을, 매일 보호소 공고를 받는다.
3. 새로 올라온 개의 사진에만 그림 모델을 돌린다.
4. 테스트 → 빌드 → [배포 폴더 검사](tests/dist.test.ts)(키, 대표자 이름, 휴대전화 번호, 견본, 품종 쪽, 사이트맵) → 바뀐 GenRank·이름 자료만 커밋 → GitHub Pages.

받기에 실패하거나 0건이 온 날은 앞서 받은 자료를 지우지 않고 그것으로 배포합니다. 받은 시각은 늘 화면에 있고, 36시간이 넘으면 “자료가 낡았습니다”라고 알립니다([app.ts:34](src/client/app.ts#L34)).

## 닮음을 재는 법

1. **후보 품종**: 공고에 10마리 이상 나왔거나 AI가 3편 이상 권한 품종. 믹스견은 후보가 아니다([build-data.ts](scripts/build-data.ts)의 `pickCandidates`).
2. **점수**: 그림 모델 `Xenova/siglip-base-patch16-224`로 사진과 “a photo of a (품종) dog.”이 가까운 정도를 내어 위에서 여덟 품종을 남긴다. 보호소 사진은 빌드가, 내 사진은 폰 안에서 같은 모델이 읽는다. 두 쪽 모두 사진을 224px로 제대로 줄여서 넣는다(줄이는 법이 다르면 같은 사진도 점수가 달라진다). 내 사진은 폰 밖으로 나가지 않는다([recognize.ts](src/client/recognize.ts)).
3. **닮음**: 두 점수 묶음의 코사인(0~1). 0.85 이상만 “닮은 개”라고 부른다([likeness.ts](src/lib/likeness.ts)).

## 잰 값

모두 **2026-12-23에 잰 값**입니다. 날마다 자료가 바뀌므로 화면의 수와 다를 수 있습니다.

| 무엇 | 값 | 어떻게 쟀나 |
|---|---|---|
| 보호소의 개 | 3,446마리(공고 중 1,489, 공고가 끝나 보호 중 1,957). 믹스견 2,976마리(86%) | 15:25에 받은 자료 |
| GenRank의 답 | 156편(질문 6개, 측정 주 4개: 11-29 ~ 12-20) | `data/genrank/` |
| 품종 이름 잇기 | 보호소 408/422마리(96.7%), GenRank 추천 900/943건(95.4%) | 보호소는 믹스견과 ‘기타’를 뺀 개 |
| 후보 품종 | 33개 | 위의 규칙 |
| 기록된 품종이 닮은 품종 셋 안에 듦 | 337/367마리(91.8%) | 후보 품종으로 기록된 개. 후보가 아닌 품종으로 기록된 47마리는 처음부터 맞힐 수 없어 뺐다 |
| 기록된 품종이 첫째 | 264/367마리(71.9%) | 위와 같음 |
| 사진이 가장 닮은 다른 품종견도 같은 품종 | 283/367마리(77.1%) | 위와 같음 |
| 닮음 0.85 이상인 품종견 쌍이 같은 품종 | 3,461/4,782쌍(72.4%) | 기준이 0.8이면 68.4%, 0.9면 78.6% |
| 읽지 못한 보호소 사진 | 54/3,446장(1.6%), 모두 404 | `npm run profile` |
| 같은 보호소 사진을 빌드와 브라우저가 따로 읽은 점수의 닮음 | 평균 0.974, 최소 0.887. 20장 모두 0.85를 넘음 | 품종견 10장, 믹스견 10장. 데스크톱 크롬(WebGPU) |
| 사진 점수를 만드는 시간 | 처음 전부 911초, 새 사진이 없는 날 3~13초 | 데스크톱 CPU |
| 내 사진을 고른 뒤 결과까지 | 0.11~0.22초 | 데스크톱 크롬(WebGPU), 모델을 올린 뒤 |
| 390px 가로 넘침 | 0px | 첫 화면, 결과 셋, 품종 쪽 둘, 안내, 404 |
| 390px에서 44px보다 작은 누르는 자리 | 0개 | 위와 같음 |
| 390×844 첫 화면의 자리(위~아래) | 제목 61~97, 사실 한 줄 186~357, 사진 고르기 단추 369~425, 견본의 두 사진 592~767px | 스크롤 없이 견본의 사진 설명(~810px)까지 보인다 |
| 개 한 줄의 높이 | 닫힘 225, 펼침 383, 내 사진과 나란히 259px | 사진 한 장 96×96 |

## 색과 글꼴

게시판에 붙은 공고 쪽지: 종이색, 먹색, 도장색 하나. AI의 말과 제목은 고운바탕, 값과 단추는 Pretendard이고 글꼴은 사이트가 함께 내보냅니다. [src/styles/tokens.css 3~11줄](src/styles/tokens.css#L3-L11):

```css
  --paper: #f2eee3;      /* 누런 게시판 종이 */
  --ink: #1d1c1a;        /* 글자, 선, 주 단추 (종이 위 14.69:1) */
  --ink-soft: #5c574d;   /* 보조 글자 (6.19:1) */
  --rule: #8f8875;       /* 괘선 (3.05:1) */
  --stamp: #a82a1e;      /* 공고 도장색 하나: 도장, "다만" 표시 (6.01:1). 남은 날짜에는 쓰지 않는다 */

  /* 글꼴: AI의 말과 제목은 바탕체(붙여 둔 글), 값과 단추는 돋움체(읽는 자료) */
  --font-said: "Gowun Batang", "Nanum Myeongjo", serif;
  --font-body: "Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
```

글자 크기는 13·16·20·28px 넷([tokens.css:14](src/styles/tokens.css#L14)), 간격은 4px 배수([tokens.css:23](src/styles/tokens.css#L23)), 누르는 자리는 44px 이상([tokens.css:33](src/styles/tokens.css#L33)), “다만”의 도장색 줄은 [base.css](src/styles/base.css)의 `.but`.

## 한계

- 닮음은 사진이 닮았다는 자동 판정이며 혈통이 아닙니다. 맞는지는 품종이 적힌 개로만 잴 수 있고, 믹스견에는 정답이 없습니다.
- 후보가 아닌 품종은 사진에서 알아보지 못합니다. 그 품종으로 기록된 개는 품종 고르기로 볼 수 있습니다.
- 같은 사진도 빌드와 브라우저의 점수가 조금 다릅니다(위 표).
- “다만”의 주제는 낱말 규칙으로 가르므로 놓치거나 잘못 잡는 줄이 있습니다.
- 자료는 하루 한 번 받습니다. 그사이 소유자를 만났거나 입양되었을 수 있으니 가기 전에 보호소에 전화로 확인해야 합니다.
- 실제 휴대폰에서 모델을 받고 사진을 읽는 시간은 아직 재지 않았습니다. 처음 한 번 모델 약 55MB와 실행기 27MB를 받습니다. 받지 못하면 품종 고르기로 같은 결과를 볼 수 있습니다.

[GenRank.com 개발·영상 공모전 2027](https://www.genrank.com/ko-kr/contest) 개발 트랙 출품작입니다. 코드는 [MIT](LICENSE)입니다.
