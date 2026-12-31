// 달력에 넣기: 공고가 끝나는 날의 종일 일정 한 건(iCalendar, RFC 5545). DOM을 쓰지 않는다.
import { noticeUrl } from '../lib/render.ts'

const text = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
const compact = (date: string) => date.replaceAll('-', '')
const plus = (date: string, n: number) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10)

/** 공고 종료는 끝이 아니라 입양을 문의할 수 있게 되는 날이다. stamp는 만든 날(`YYYY-MM-DD`) */
export function recheckIcs(dog: { id: string; kind: string; org: string; end: string }, stamp: string): string {
  // ponytail: 75옥텟에서 줄을 접지 않는다(규격의 권고) → 긴 줄을 못 읽는 달력 앱이 나오면 접는다
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//breed-on-notice//KO', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${dog.id}-${compact(dog.end)}@breed-on-notice`,
    `DTSTAMP:${compact(stamp)}T000000Z`,
    `DTSTART;VALUE=DATE:${compact(dog.end)}`,
    `DTEND;VALUE=DATE:${compact(plus(dog.end, 1))}`,
    `SUMMARY:${text(`${dog.kind}(${dog.org}) 공고가 끝나는 날: 다시 확인`)}`,
    `DESCRIPTION:${text(`공고가 끝나면 입양을 문의할 수 있습니다. 가시기 전에 보호소에 전화로 먼저 확인해 주세요. 공고 원문: ${noticeUrl(dog.id)}`)}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n')
}
