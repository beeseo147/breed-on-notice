export type Topic = '미용' | '털 빠짐' | '짖음' | '분리불안' | '운동량' | '훈련' | '건강' | '크기' | '비용'

/** 품종 하나. key는 주소에 쓰는 이름(위키데이터 번호가 있으면 'q38904', 없으면 한국어 이름의 slug). */
export interface Breed {
  key: string
  ko: string            // 화면에 쓰는 이름(위키데이터 한국어 이름표. 없으면 GenRank 이름)
  en: string | null     // 그림 모델에 주는 영어 이름. 없으면 인식 후보에서 빠진다
  names: string[]       // 이 품종으로 묶인 GenRank·보호소 이름 전부(원문 그대로)
}

/** GenRank 답 한 편에서 한 품종을 말하는 줄 하나 */
export interface TalkLine {
  breed: string         // Breed.key
  q: string             // 질문 slug
  week: string          // 'YYYY-MM-DD'
  model: string         // 화면에 쓰는 AI 이름
  text: string          // 문장 원문(마크다운 기호만 걷어 냄)
  topics: Topic[]
  caveat: boolean       // 주의할 점이 붙은 줄인가
  table?: boolean       // 표에서 가져온 인용인가
}

export interface BreedTalk {
  breed: string
  page?: string                         // GenRank의 이 품종 쪽(답에 나온 이름이 있을 때)
  recAnswers: number                    // 이 품종을 권한 답의 수(4주 창)
  answers: number                       // 4주 창의 답 전체 수
  models: number                        // 권한 AI 곳 수(묶은 뒤)
  byQuestion: { q: string; text: string; rec: number; answers: number; url: string }[]
  praise: TalkLine[]                    // 주의점이 없는 줄(대표 문장 고르는 데 씀)
  caveats: { topic: Topic; said: number; lines: TalkLine[] }[]   // said = 권한 답 중 이 주제의 주의점을 말한 답 수. 적은 것부터
  newThisWeek: Topic[]                  // 4주 안에서 가장 새 주에만 나온 주의점 주제
}

/** 화면 맨 위의 사실 한 줄(자료에서 자동으로 고른다) */
export interface Fact {
  text: string; links: { label: string; url: string }[]; week: string
  bars: { label: string; n: number; of: number; unit: string }[]   // 문장의 수를 그린 막대: of 가운데 n
}

/** 품종을 물은 답이 보호소나 유기견을 말한 것 */
export interface ShelterTalk { answers: number; said: number; byQuestion: { q: string; text: string; url: string; said: number; answers: number }[]; lines: TalkLine[] }
/** 돌봄 질문: "다만"의 주제마다 GenRank의 반려동물 서비스·용품 질문 하나 */
export type CareQuestion = { slug: string; text: string }

export interface Dog {
  id: string                            // 유기번호
  kind: string                          // 보호소가 적은 품종 이름 그대로
  breed: string | null                  // Breed.key. 믹스견은 'mix', 못 이으면 null
  born: number | null                   // 태어난 해
  puppy: boolean                        // '60일 미만' 표기
  kg: number | null
  sex: 'M' | 'F' | 'Q'
  neuter: 'Y' | 'N' | 'U'
  color: string
  mark: string                          // 특징 글 그대로
  found: string                         // 발견 장소
  start: string                         // 공고 시작 'YYYY-MM-DD'
  end: string                           // 공고 종료
  state: 'notice' | 'protect'           // 공고 중 | 공고가 끝나 보호 중
  shelter: string                       // Shelter.id
  org: string                           // 관할('경기도 수원시')
  photo: string | null                  // https 주소
  like: [string, number][]              // 닮은 품종 점수 상위 8: [Breed.key, 0~1]. 사진을 못 읽었으면 []
}

export interface Shelter {
  id: string; name: string; addr: string
  tel: string | null                    // 010으로 시작하면 null
  lat: number | null; lng: number | null
  open: string | null; close: string | null; closedDays: string | null
}

/** public/data/dogs.json */
export interface DogsFile { fetchedAt: string; dogs: Dog[]; shelters: Record<string, Shelter> }
/** public/data/model.json — 브라우저가 내 사진의 점수를 만들 때 쓴다 */
export interface ModelFile { model: string; dtype: string; scale: number; breeds: string[]; vectors: number[][]; prior?: number[]; gate: number[][] }   // gate: 개인지 가르는 물음의 글 벡터(첫 줄이 개 사진). prior: 품종마다 softmax 앞에 더하는 값

/** src/data/site.json — 빌드가 읽는다 */
export interface SiteData {
  breeds: Breed[]
  talk: Record<string, BreedTalk>          // Breed.key → 말
  questions: { q: string; text: string; url: string }[]
  fact: Fact
  shelterTalk?: ShelterTalk
  care?: Partial<Record<Topic, { text: string; url: string }>>
  sample: { dog: Dog; twin: Dog; score: number } | null   // 품종이 적힌 개와, 그 개를 가장 닮은 믹스견
  stats: { notice: number; protect: number; mix: number; fetchedAt: string; fixture: boolean; likeMin: number }
  aiNote: string                            // AI 갈래를 묶어 세는 법 한 문장(A가 만든다)
}

// 아래는 genrank.ts와 trim.ts가 GenRank 응답을 다룰 때 쓰는 모양이다.
export type WeekEntity = { id: string; slug: string; name: string; rank: number }
export type WeekAnswer = { model: string; measured_at: string; entities: WeekEntity[]; text: string }
export type WeekQuestion = { slug: string; text: string; answers: WeekAnswer[] }
export type WeekFile = { week: string; methodology: string; questions: WeekQuestion[] }
export type Status = { ok: boolean; week: string; attempted_at: string; reason: string }
