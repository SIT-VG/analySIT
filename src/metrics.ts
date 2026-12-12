import type { Dashboard, Post } from '../shared/model.ts'

export const DAY = 86_400_000
const timeZone = 'Asia/Singapore'
const full = new Intl.DateTimeFormat('en-GB', {
  timeZone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
})
const short = new Intl.DateTimeFormat('en-GB', {timeZone, day:'numeric', month:'short'})
const calendar = new Intl.DateTimeFormat('en-GB', {timeZone, day:'numeric', month:'short', year:'numeric'})
const numbers = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 })
export const count = (n: number | null) => n === null ? 'Unavailable' : numbers.format(n)
export const shortDate = (iso: string) => short.format(new Date(iso))
export const calendarDate = (iso: string) => calendar.format(new Date(iso))
export const dateTime = (iso: string) => full.format(new Date(iso))
export const dayKey = (ms: number) => new Date(ms + 8 * 3_600_000).toISOString().slice(0,10)
// Allow a day for a delayed weekly run.
export const isStale = (updatedAt: string, now: number) => now - Date.parse(updatedAt) >= 8 * DAY

export function since(iso: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000))
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor(minutes / 60) % 24
  if (!minutes) return 'Just now'
  return [days ? days + 'd' : '', hours || days ? hours + 'h' : '', minutes % 60 + 'm'].filter(Boolean).join(' ')
}

export function mean(posts: Post[], key: 'likes' | 'comments') {
  const values = posts.map(p => p[key]).filter(v => v !== null)
  return { average: values.length ? values.reduce((a, b) => a+b, 0) / values.length : null, samples: values.length }
}

export function sortedPosts(posts: Post[], sort: 'newest' | 'oldest' | 'likes' | 'comments') {
  const copy = [...posts]
  if (sort === 'oldest') return copy.reverse()
  if (sort === 'newest') return copy
  return copy.sort((a,b) => (b[sort] ?? -1) - (a[sort] ?? -1))
}

// Use UTC midnight for date arithmetic only, after reducing timestamps to Singapore calendar dates.
const singaporeDay = (iso: string) => Date.parse(dayKey(Date.parse(iso)))
const mondayOf = (day: number) => day - ((new Date(day).getUTCDay() + 6) % 7) * DAY

export function trends(data: Dashboard, range: number) {
  const end = singaporeDay(data.updatedAt)
  const start = Math.max(end - (range - 1) * DAY, singaporeDay(data.trackingSince))
  const daily = data.days.filter(d => d.date >= dayKey(start) && d.date <= dayKey(end))
  const totals = new Map<number, number>()
  for (const post of data.observedPosts) {
    const ms = singaporeDay(post.publishedAt)
    if (ms < start || ms > end) continue
    const monday = mondayOf(ms)
    totals.set(monday, (totals.get(monday) ?? 0) + 1)
  }
  const checkedWeeks = new Set(daily.map(d => mondayOf(Date.parse(d.date))))
  const weekly = []
  for (let monday = mondayOf(start); monday <= end; monday += 7 * DAY) {
    const from = Math.max(start, monday)
    const to = Math.min(end, monday + 6 * DAY)
    // Partial weeks may exclude Monday. A late check still covers its week.
    const missing = monday >= start && to === monday + 6 * DAY && !checkedWeeks.has(monday)
    weekly.push({
      date: dayKey(from), end: dayKey(to), missing,
      posts: totals.get(monday) ?? (missing ? null : 0),
    })
  }
  return { daily, weekly }
}
