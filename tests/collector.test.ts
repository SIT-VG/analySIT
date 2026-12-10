import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fetchProfile } from '../scripts/collect.ts'
import { parseHandle } from '../scripts/config.ts'
import { buildDashboard } from '../scripts/history.ts'

const handle = 'sample_club'
const config = { instagramHandle: ' @Sample_club ', timezone: 'Asia/Singapore' }
const start = new Date('2026-01-01T15:00:00Z')
const post = {
  shortCode: 'code-1',
  timestamp: '2025-12-30T00:00:00.000Z',
  type: 'Image',
  caption: 'Open session',
  commentsCount: 0,
  likesCount: 10,
}
const profile = {
  username: handle.toUpperCase(),
  private: false,
  postsCount: 50,
  followersCount: 102,
  latestPosts: [post],
}

test('normalises public handles and keeps the unused template blank', () => {
  assert.equal(parseHandle(config), handle)
  assert.equal(parseHandle({ ...config, instagramHandle: ' ' }), '')
  assert.equal(parseHandle({ ...config, instagramHandle: 'One.2_club' }), 'one.2_club')
  for (const instagramHandle of [null, '@', '@@a', 'a..b', 'a.', '.a', 'a'.repeat(31), 'a b', 'a\nb', 'https://instagram.com/x']) {
    assert.throws(() => parseHandle({ ...config, instagramHandle }))
  }
  assert.throws(() => parseHandle({ ...config, timezone: 'UTC' }))
})

test('pinned and duplicate entries cannot displace the latest post, and carousel children do not count', () => {
  const recent = {
    ...post, shortCode: 'new', type: 'Sidecar', timestamp: '2025-12-31T13:00:00+08:00',
    childPosts: [post], likesCount: -1, caption: 'a \n  b ' + '🏃'.repeat(220),
    url: 'https://malicious.invalid/token', displayUrl: 'sensitive',
  }
  const result = buildDashboard(handle, [{
    ...profile, biography: 'sensitive', latestPosts: [{ ...post, isPinned: true }, recent, post],
  }], undefined, start)
  assert.equal(result.posts.length, 2)
  assert.equal(result.posts[0].type, 'Carousel')
  assert.equal(result.posts[0].url, 'https://www.instagram.com/p/new/')
  assert.equal(result.posts[0].publishedAt, '2025-12-31T05:00:00.000Z')
  assert.equal(result.posts[0].likes, null)
  assert.equal(result.posts[0].comments, 0)
  assert.equal(result.posts[0].caption, 'a b ' + '🏃'.repeat(175) + '…')
  assert.doesNotMatch(JSON.stringify(result), /malicious|sensitive|childPosts|isPinned/)
  assert.equal(result.observedPosts.length, 0)
})

test('keeps the latest 12 usable posts, rejects unsafe links and separates unavailable counts from zero', () => {
  const latestPosts = Array.from({ length: 15 }, (_, index) => ({
    ...post, shortCode: 'p' + index, timestamp: new Date(Date.UTC(2025, 10, index + 1)).toISOString(),
  }))
  const result = buildDashboard(handle, [{ ...profile, latestPosts: [
    ...latestPosts, { ...post, shortCode: 'bad/link' }, { ...post, timestamp: null },
    { url: 'https://www.instagram.com/reel/xY_4/?token=test', timestamp: post.timestamp,
      likesCount: 43, likesHidden: true, isCommentsDisabled: true, commentsCount: 0 },
  ] }], undefined, start)
  assert.equal(result.posts.length, 12)
  assert.deepEqual(result.posts[0], {
    id: 'xY_4', type: 'Reel', publishedAt: post.timestamp, caption: '',
    likes: null, comments: null, url: 'https://www.instagram.com/reel/xY_4/',
  })
  assert.equal(result.posts[1].id, 'p14')
})

test('only an explicitly empty public profile may return zero posts', () => {
  const empty = { ...profile, postsCount: 0, followersCount: 0, latestPosts: [] }
  const result = buildDashboard(handle, [empty], undefined, start)
  assert.deepEqual(result.posts, [])
  assert.equal(result.totalPosts, 0)
  assert.equal(result.followers, 0)
  for (const input of [
    null, [], [null], [profile, profile], [{ ...profile, username: 'other' }],
    [{ ...profile, error: 'private' }], [{ ...profile, private: true }], [{ ...profile, private: undefined }],
    [{ ...profile, latestPosts: [] }], [{ ...profile, latestPosts: null }],
    [{ ...profile, latestPosts: [{ ...post, timestamp: 'invalid' }] }],
    [{ ...profile, latestPosts: [{ ...post, timestamp: '2027-01-01T00:00:00Z' }] }],
  ]) {
    assert.throws(() => buildDashboard(handle, input, undefined, start))
  }
})

test('preserves each observed post once, replaces same-day readings, and leaves missing days absent', () => {
  const initial = buildDashboard(handle, [profile], undefined, start)
  const recent = { ...post, shortCode: 'post2', timestamp: '2026-01-01T15:20:00Z' }
  const changed = { ...profile, latestPosts: [recent, post], followersCount: 109 }
  const second = buildDashboard(handle, [changed], initial, new Date('2026-01-01T15:59:59Z'))
  const third = buildDashboard(handle, [changed], second, new Date('2026-01-01T16:00:00Z'))
  const fourth = buildDashboard(handle, [profile], third, new Date('2026-01-03T16:00:00Z'))
  assert.deepEqual(fourth.days, [
    { date: '2026-01-01', followers: 109 },
    { date: '2026-01-02', followers: 109 },
    { date: '2026-01-04', followers: 102 },
  ])
  assert.deepEqual(fourth.observedPosts, [{ id: 'post2', publishedAt: '2026-01-01T15:20:00.000Z' }])
  assert.equal(fourth.trackingSince, start.toISOString())
  assert.equal(fourth.initialFollowers, 102)
  assert.equal(initial.days[0].followers, 102)
  assert.equal(fourth.posts.length, 1)
})

test('retains 90 Singapore dates including today, even when an old post is still pinned', () => {
  let dashboard = buildDashboard(handle, [profile], undefined, start)
  const recent = { ...post, timestamp: '2026-01-01T15:30:00Z' }
  for (let i = 1; i <= 90; i++) {
    dashboard = buildDashboard(handle, [{ ...profile, latestPosts: [recent], followersCount: 200 + i }], dashboard,
      new Date(start.getTime() + i * 86_400_000))
    assert.equal(dashboard.observedPosts.length, i < 90 ? 1 : 0)
  }
  assert.equal(dashboard.days.length, 90)
  assert.equal(dashboard.days[0].date, '2026-01-02')
  assert.equal(dashboard.days.at(-1)?.date, '2026-04-01')
  assert.equal(dashboard.initialFollowers, 102)
  assert.equal(dashboard.followers, 290)
})

test('changing the handle resets history, and corrupted same-account data fails safely', () => {
  const initial = buildDashboard(handle, [profile], undefined, start)
  const next = new Date('2026-02-12T23:00:00Z')
  const changed = buildDashboard('other', [{ ...profile, username: 'other', followersCount: 405 }], initial, next)
  assert.equal(changed.trackingSince, next.toISOString())
  assert.equal(changed.initialFollowers, 405)
  assert.equal(changed.days.length, 1)
  assert.throws(() => buildDashboard(handle, [profile], { ...initial, days: null }, next))
  assert.throws(() => buildDashboard(handle, [profile], initial, new Date(0)))
  const revised = buildDashboard(handle, [{ ...profile, followersCount: null }], initial, start)
  assert.equal(revised.followers, null)
  assert.equal(revised.days[0].followers, 102)
})

test('makes one capped request and sends the token only in the authorisation header', async () => {
  let calls = 0
  const request: typeof fetch = async (target, options) => {
    calls++
    const url = new URL(String(target))
    assert.equal(url.origin, 'https://api.apify.com')
    assert.equal(url.searchParams.get('maxTotalChargeUsd'), '0.01')
    assert.equal(url.searchParams.get('restartOnError'), 'false')
    assert.doesNotMatch(url.href, /test-key/)
    assert.equal(options?.method, 'POST')
    assert.equal(options?.redirect, 'error')
    assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer test-key')
    assert.deepEqual(JSON.parse(String(options?.body)), { usernames: [handle], includeAboutSection: false })
    return Response.json([profile])
  }
  await assert.rejects(fetchProfile(handle, ' ', request), /APIFY_TOKEN/)
  assert.deepEqual(await fetchProfile(handle, 'test-key', request), [profile])
  assert.equal(calls, 1)
})

test('does not retry a timed-out or rejected POST or expose raw errors', async () => {
  for (const status of [401, 402, 429, 500, 200, 0]) {
    let calls = 0
    const result = fetchProfile(handle, 'secret', async () => {
      calls++
      if (!status) throw new Error('secret')
      return new Response('secret', { status })
    })
    await assert.rejects(result, (error: Error) => {
      assert.doesNotMatch(error.message, /secret/)
      if (status >= 400) assert.match(error.message, new RegExp(String(status)))
      return true
    })
    assert.equal(calls, 1)
  }
})

test('the CLI runs offline with a fixture and a missing history file, leaving earlier output untouched on failure', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'analysit-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const [setup, fixture, output] = ['config.json', 'fixture.json', 'dashboard.json'].map(name => join(dir, name))
  await Promise.all([writeFile(setup, JSON.stringify(config)), writeFile(fixture, JSON.stringify([profile]))])
  const run = () => spawnSync(process.execPath, ['scripts/collect.ts', setup, output, output], {
    encoding: 'utf8', env: { ...process.env, APIFY_TOKEN: '', ANALYSIT_FIXTURE: fixture },
  })
  const successful = run()
  assert.equal(successful.status, 0, successful.stderr)
  const before = await readFile(output, 'utf8')
  assert.equal(JSON.parse(before).handle, handle)
  await writeFile(fixture, 'private response')
  const failed = run()
  assert.equal(failed.status, 1)
  assert.doesNotMatch(failed.stderr, /private response/)
  assert.equal(await readFile(output, 'utf8'), before)
})
