import type { Dashboard } from '../shared/model.ts'
import { isRecord } from './config.ts'
import { postFrom } from './history.ts'

export function trustedImage(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 8192 || !URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'https:' && !url.port && !url.username && !url.password
    && (url.hostname.endsWith('.cdninstagram.com') || url.hostname.endsWith('.fbcdn.net'))
}

// Use the parent shortcode even for a carousel. Never choose a video stream or profile photo.
export function imageSources(response: unknown, dashboard: Dashboard) {
  const result = new Map<string, string>()
  const selected = new Set(dashboard.posts.map(post => post.id))
  const profile = Array.isArray(response) ? response[0] : null
  if (isRecord(profile) && Array.isArray(profile.latestPosts)) {
    for (const item of profile.latestPosts) {
      if (!isRecord(item)) continue
      const post = postFrom(item, dashboard.updatedAt)
      if (!post || !selected.has(post.id) || result.has(post.id)) continue
      const child = Array.isArray(item.childPosts) ? item.childPosts[0] : undefined
      const cover = [item.displayUrl, item.thumbnailUrl,
        Array.isArray(item.images) ? item.images[0] : undefined,
        isRecord(child) ? child.displayUrl : undefined,
      ].find(trustedImage)
      if (cover) result.set(post.id, cover)
    }
  }
  return Object.fromEntries(result)
}
