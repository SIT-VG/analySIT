export interface Post {
  id: string
  url: string
  /** Relative to the Pages site. Older snapshots and unavailable covers omit this. */
  thumbnail?: string
  caption: string
  publishedAt: string
  type: 'Image' | 'Video' | 'Carousel' | 'Reel' | 'Post'
  likes: number | null
  comments: number | null
}

export interface Day {
  /** Singapore calendar date, YYYY-MM-DD. */
  date: string
  followers: number | null
}

export interface Dashboard {
  handle: string
  updatedAt: string
  trackingSince: string
  initialFollowers: number | null
  followers: number | null
  totalPosts: number | null
  posts: Post[]
  days: Day[]
  observedPosts: Pick<Post, 'id' | 'publishedAt'>[]
}
