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
export const isStale = (updatedAt: string, now: number) => now - Date.parse(updatedAt) >= 10_800_000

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
export function trends(data: Dashboard, range: number) {
  const end = Date.parse(dayKey(Date.parse(data.updatedAt)))
  const start = Math.max(end - (range - 1) * DAY, Date.parse(dayKey(Date.parse(data.trackingSince))))
  const records = new Map(data.days.map(d => [d.date, d.followers]))
  const daily = []
  const weeks = new Map<string, {date: string, end: string, posts: number | null, missing: number}>()
  for (let ms = start; ms <= end; ms += DAY) {
    const date = dayKey(ms)
    daily.push({date, followers: records.get(date) ?? null})
    const monday = dayKey(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY)
    const group = weeks.get(monday) ?? { date, end: date, posts: null, missing: 0 }
    group.end = date
    if (records.has(date)) group.posts ??= 0
    else group.missing++
    weeks.set(monday, group)
  }
  for (const post of data.observedPosts) {
    const ms = Date.parse(dayKey(Date.parse(post.publishedAt)))
    if (ms < start || ms > end) continue
    const monday = dayKey(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY)
    const group = weeks.get(monday)!
    group.posts = (group.posts ?? 0) + 1
  }
  return { daily, weekly: Array.from(weeks.values()) }
}
