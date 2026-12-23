// satori의 형 선언이 'react'의 형을 가져온다. 이 저장소는 React를 쓰지 않으므로(객체로 된 나무를 넘긴다) 형 이름만 채워 둔다.
declare module 'react' {
  export type ReactNode = unknown
}
