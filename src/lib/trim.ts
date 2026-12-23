import { KEY_PATTERN } from './secrets.ts'
import type { WeekQuestion } from './types.ts'

export function stripUrls(text: string): string {
  return text
    .replace(/\[([^\]\n]*)\]\((?:https?:)?\/\/(?:[^()\s]|\([^()\s]*\))*\)/gi,
      (_, label: string) => /^(?:[\w-]+\.)+[a-z]{2,}(?:\/\S*)?$/i.test(label) ? '' : label)
    .replace(/(?:https?:)?\/\/[^\s<>)\]|]+|\b(?:www\.|(?:[\w-]+\.)+(?:com|co|net|org|kr|io|me|tv|wiki)\b)[^\s<>)\]|]*/gi, '')
    // 줄인 주소(youtu.be/…, kko.to/…). 대문자가 든 이름(Dr.Frost/…)은 제목일 수 있어 건드리지 않는다.
    .replace(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>)\]|]*/g, '')
    .replace(/\(\s*\)|\[\s*\]|<>/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

// 상태 파일에 남기므로 고정 문구와 코드에 정한 항목명만 쓴다.
export class DataError extends Error {}

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new DataError('객체가 필요합니다')
  return value as Record<string, unknown>
}

export function rows(value: unknown) {
  if (!Array.isArray(value)) throw new DataError('목록이 필요합니다')
  return value.map(record)
}

export function field(row: Record<string, unknown>, key: string): string {
  const value = row[key]
  if (typeof value !== 'string' || KEY_PATTERN.test(value)) throw new DataError(`${key} 항목은 잘못된 문자열입니다`)
  return value
}

export function numeric(row: Record<string, unknown>, key: 'rank' | 'weight'): number {
  const value = row[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new DataError(`${key} 항목은 잘못된 숫자입니다`)
  return value
}

export function trimResult(raw: unknown): WeekQuestion {
  const result = record(raw)
  const question = record(result.question)
  return {
    slug: field(question, 'slug'),
    text: stripUrls(field(question, 'text')),
    answers: rows(result.responses).filter(a => a.status === 'ok').map(a => ({
      model: field(a, 'model_id'),
      measured_at: field(a, 'measured_at'),
      entities: rows(a.entities).map(e => ({
        id: field(e, 'id'), slug: field(e, 'slug'), name: field(e, 'name'), rank: numeric(e, 'rank'),
      })),
      text: stripUrls(field(a, 'response_text')),
    })),
  }
}
