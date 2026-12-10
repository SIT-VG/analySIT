// Synthetic data for local previews and the separate public example. Never read a token.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Dashboard, Post } from '../shared/model.ts'
import { DAY, dayKey } from '../src/metrics.ts'

const destination = process.argv[2]
if (!destination) throw new Error('Supply a destination for the sample dashboard.')
const now = Date.now()
const date = (daysAgo: number) => new Date(now - daysAgo * DAY).toISOString()
const captions = [
  'A few moments from our final training session of the term. Thank you to everyone who took part!',
  'Thank you to everyone who joined us at the open session.',
  'Behind the scenes at our weekend workshop.',
  'Registration for next week’s session is now open.',
  'Meet the team organising our next event.',
  'A look back at our first month together.',
  'New to the club? Come along to our introduction session.',
  'Our volunteers getting ready for the afternoon.',
  'Highlights from a busy weekend on campus.',
  'Here are the training dates for this month.',
  'What to bring to your first session.',
  'Welcoming our new members this term.',
]
const ages = [2.18, 5, 8, 10, 14, 18, 21, 23, 25, 28, 32, 37, 39, 43, 45, 46, 48, 51, 55, 59, 64, 66, 72, 73, 74, 77, 78, 81, 86]
const types: Post['type'][] = ['Carousel', 'Image', 'Reel', 'Image', 'Video']
const posts = captions.map((caption, i) => ({
  id: 'sample-' + i, publishedAt: date(ages[i]), caption, type: types[i % types.length],
  url: '', likes: [142, 96, 178, 87, 131, 105, 158, 92, 180, 143, 75, 128][i],
  comments: [16, 7, 28, 9, 13, 11, 19, 13, 32, 17, 6, 12][i],
}))
const days = Array.from({length: 90}, (_, i) => ({
  date: dayKey(now - (89-i)*DAY),
  followers: 1120 + Math.round(i * 1.38 + 6*Math.sin(i/7) + 3*Math.sin(i/2) + 1.6*Math.sin(i*3)),
}))
const example: Dashboard & {demo: true} = {
  demo: true, handle: 'example', updatedAt: date(0), trackingSince: date(89),
  initialFollowers: days[0].followers, followers: days[89].followers, totalPosts: 186,
  posts, days, observedPosts: ages.map((age,i) => ({id: 'sample-' + i, publishedAt: date(age)})),
}
mkdirSync(dirname(destination), {recursive: true})
writeFileSync(destination, JSON.stringify(example) + '\n')
