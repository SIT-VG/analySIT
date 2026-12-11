import type { Dashboard, Day, Post } from '../shared/model.ts'
import { CollectorError, isRecord } from './config.ts'

const singaporeDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Singapore' })
const day = 86_400_000
const codePattern = /^[A-Za-z0-9_-]{1,64}$/

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}

function timestamp(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) {
    return null
  }
  const time = Date.parse(value)
  return Number.isFinite(time) ? new Date(time).toISOString() : null
}

export function postFrom(item: unknown, updatedAt: string): Post | null {
  if (!isRecord(item)) return null
  const publishedAt = timestamp(item.timestamp)
  if (!publishedAt || publishedAt > updatedAt) return null

  // The shortcode identifies a post across responses, including pinned copies.
  // Rebuild the link so query strings and arbitrary external URLs never reach Pages.
  const link = typeof item.url === 'string'
    ? /^https:\/\/(?:www\.)?instagram\.com\/(p|reel|tv)\/([\w-]+)\/?(?:[?#].*)?$/.exec(item.url)
    : null
  const id = item.shortCode ?? link?.[2]
  if (typeof id !== 'string' || !codePattern.test(id)) return null
  const sourcePath = link?.[2] === id ? link[1] : null
  const reel = sourcePath === 'reel' || item.productType === 'clips' || item.type === 'Reel'
  const type = reel ? 'Reel' : item.type === 'Sidecar' || item.type === 'Carousel' ? 'Carousel'
    : item.type === 'Image' || item.type === 'Video' ? item.type : 'Post'
  const text = typeof item.caption === 'string' ? item.caption.trim().replace(/\s+/gu, ' ') : ''
  const chars = Array.from(text)
  return {
    id,
    url: 'https://www.instagram.com/' + (sourcePath ?? (reel ? 'reel' : 'p')) + '/' + id + '/',
    publishedAt,
    type,
    caption: chars.length > 180 ? chars.slice(0, 179).join('') + '…' : text,
    likes: item.likesHidden || item.likeAndViewCountsDisabled ? null : count(item.likesCount),
    comments: item.isCommentsDisabled || item.commentsDisabled ? null : count(item.commentsCount),
  }
}

function readProfile(handle: string, response: unknown, updatedAt: string) {
  const profile: unknown = Array.isArray(response) && response.length === 1 ? response[0] : null
  if (!isRecord(profile) || profile.error || typeof profile.username !== 'string' || profile.username.toLowerCase() !== handle) {
    throw new CollectorError('No matching Instagram profile returned. Check the handle and its availability.')
  }
  if (profile.private !== false) throw new CollectorError('Could not confirm that the Instagram account is public.')
  if (!Array.isArray(profile.latestPosts)) throw new CollectorError('The profile response is missing its list of posts.')
  const totalPosts = count(profile.postsCount)
  const unique = new Map<string, Post>()
  for (const item of profile.latestPosts) {
    const post = postFrom(item, updatedAt)
    if (post && !unique.has(post.id)) unique.set(post.id, post)
  }
  const posts = [...unique.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 12)
  if (!posts.length && (totalPosts !== 0 || profile.latestPosts.length)) {
    throw new CollectorError('No usable post dates were returned for this profile. The previous update is unchanged.')
  }
  return { totalPosts, followers: count(profile.followersCount), posts }
}

function readHistory(handle: string, previous: unknown, now: string) {
  if (previous === undefined) return null
  const corrupt = new CollectorError('The previous activity file is invalid. Check the data branch before retrying.')
  if (!isRecord(previous) || typeof previous.handle !== 'string') throw corrupt
  if (previous.handle !== handle) return null
  const trackingSince = timestamp(previous.trackingSince)
  const lastUpdate = timestamp(previous.updatedAt)
  if (!trackingSince || !lastUpdate || trackingSince > lastUpdate || lastUpdate > now ||
    !Array.isArray(previous.days) || !Array.isArray(previous.observedPosts)) throw corrupt

  // Carry forward only the historical fields. Old captions and provider data are never merged.
  const days: Day[] = previous.days.map((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) throw corrupt
    return { date: entry.date, followers: count(entry.followers) }
  })
  const observedPosts = previous.observedPosts.map((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.id !== 'string' || !codePattern.test(entry.id)) throw corrupt
    const publishedAt = timestamp(entry.publishedAt)
    if (!publishedAt || publishedAt > lastUpdate) throw corrupt
    return { id: entry.id, publishedAt }
  })
  return { trackingSince, initialFollowers: count(previous.initialFollowers), days, observedPosts }
}

export function buildDashboard(handle: string, response: unknown, previous?: unknown, now = new Date()): Dashboard {
  const updatedAt = now.toISOString()
  const profile = readProfile(handle, response, updatedAt)
  const history = readHistory(handle, previous, updatedAt)
  const trackingSince = history?.trackingSince ?? updatedAt
  const today = singaporeDate.format(now)
  const firstDate = singaporeDate.format(now.getTime() - 89 * day)

  // Keep the last valid reading of each Singapore day. Never interpolate missed days.
  const daily = new Map<string, Day>()
  for (const sample of history?.days ?? []) {
    if (sample.date >= firstDate && sample.date <= today) daily.set(sample.date, sample)
  }
  daily.set(today, { date: today, followers: profile.followers ?? daily.get(today)?.followers ?? null })

  const observed = new Map<string, Pick<Post, 'id' | 'publishedAt'>>()
  for (const { id, publishedAt } of [...(history?.observedPosts ?? []), ...profile.posts]) {
    if (publishedAt >= trackingSince && singaporeDate.format(Date.parse(publishedAt)) >= firstDate) {
      observed.set(id, { id, publishedAt })
    }
  }
  return {
    handle,
    updatedAt,
    trackingSince,
    initialFollowers: history ? history.initialFollowers : profile.followers,
    ...profile,
    days: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    observedPosts: [...observed.values()].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt)),
  }
}
