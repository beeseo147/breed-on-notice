// GenRank 키(grk_…) 또는 공공데이터포털 키(16진수 64자. 더 긴 16진수의 일부는 빼고 본다)
export const KEY_PATTERN = /grk_[A-Za-z0-9_-]{20,}|(?<![0-9A-Fa-f])[0-9A-Fa-f]{64}(?![0-9A-Fa-f])/

/** 찾은 키를 `grk_AB…(68자)`처럼 가려서 돌려준다. 머리말이 없는 공공데이터포털 키는 `…(64자)`. */
export function findSecrets(text: string): string[] {
  return (text.match(new RegExp(KEY_PATTERN, 'g')) ?? []).map((k) => `${k.startsWith('grk_') ? k.slice(0, 6) : ''}…(${k.length}자)`)
}
