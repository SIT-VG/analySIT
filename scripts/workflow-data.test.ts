import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { run } from './workflow-data.ts'

async function setup(t: TestContext, instagramHandle = 'example') {
  const dir = await mkdtemp(join(tmpdir(), 'analysit-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const env = {
    GITHUB_REPOSITORY: 'SIT-VG/analySIT-demo',
    GITHUB_SHA: 'source',
    RUNNER_TEMP: dir,
    GITHUB_OUTPUT: join(dir, 'output'),
    GH_TOKEN: 'test-only',
    DEMO: 'true',
  }
  const data = { handle: 'example', demo: true }
  const responses: Record<string, unknown> = {
    'GET contents/config.json?ref=source': { instagramHandle, timezone: 'Asia/Singapore' },
    'GET git/ref/heads/data': null,
    'GET git/commits/old': { tree: { sha: 'oldtree' } },
    'GET git/trees/oldtree': { tree: [{ path: 'dashboard.json', mode: '100644' }] },
    'GET contents/dashboard.json?ref=old': data,
    'POST git/trees': { sha: 'newtree' },
    'POST git/commits': { sha: 'new' },
    'POST git/refs': {},
    'PATCH git/refs/heads/data': {},
  }
  const calls: Record<string, unknown> = {}
  const request: typeof fetch = async (url, init) => {
    const base = `https://api.github.com/repos/${env.GITHUB_REPOSITORY}/`
    assert.ok(String(url).startsWith(base))
    const key = `${init?.method} ${String(url).slice(base.length)}`
    assert.ok(Object.hasOwn(responses, key), key)
    calls[key] = init?.body ? JSON.parse(String(init.body)) : null
    const response = responses[key]
    if (response instanceof Response) return response
    return Response.json(response, { status: response === null ? 404 : 200 })
  }
  await writeFile(join(dir, 'dashboard.json'), JSON.stringify(data))
  return { env, calls, responses, runTask: (task: string) => run(task, env, request) }
}

test('a blank template makes no data requests', async t => {
  const { calls, runTask } = await setup(t, '')
  await runTask('prepare')
  assert.deepEqual(Object.keys(calls), ['GET contents/config.json?ref=source'])
})

test('first snapshot creates an independent branch with a single JSON file', async t => {
  const { calls, env, runTask } = await setup(t)
  await runTask('prepare')
  await runTask('save')
  assert.deepEqual(calls['POST git/trees'], {
    tree: [{ path: 'dashboard.json', mode: '100644', type: 'blob', content: '{"handle":"example","demo":true}' }],
  })
  assert.deepEqual(calls['POST git/commits'], { message: 'Update Instagram activity', tree: 'newtree', parents: [] })
  assert.deepEqual(calls['POST git/refs'], { ref: 'refs/heads/data', sha: 'new' })
  assert.equal(await readFile(env.GITHUB_OUTPUT, 'utf8'), 'handle=example\nsnapshot=new\n')
})

test('a subsequent snapshot fast-forwards the same data branch', async t => {
  const { calls, responses, runTask } = await setup(t)
  responses['GET git/ref/heads/data'] = { object: { sha: 'old' } }
  await runTask('prepare')
  await runTask('save')
  assert.ok('GET contents/dashboard.json?ref=old' in calls)
  assert.deepEqual(calls['POST git/commits'], { message: 'Update Instagram activity', tree: 'newtree', parents: ['old'] })
  assert.deepEqual(calls['PATCH git/refs/heads/data'], { sha: 'new', force: false })
})

test('a branch read failure never starts a fresh history', async t => {
  const { responses, runTask } = await setup(t)
  responses['GET git/ref/heads/data'] = new Response(null, { status: 503 })
  await assert.rejects(runTask('prepare'), /503/)
})

test('the tracker refuses an unrelated data branch', async t => {
  const { responses, runTask } = await setup(t)
  responses['GET git/ref/heads/data'] = { object: { sha: 'old' } }
  responses['GET git/trees/oldtree'] = { tree: [{ path: 'other.txt' }] }
  await assert.rejects(runTask('prepare'), /other files/)
})

test('synthetic collection is restricted to the demonstration repository and handle', async t => {
  const { env, runTask } = await setup(t)
  env.GITHUB_REPOSITORY = 'club/activity'
  await assert.rejects(runTask('prepare'), /demonstration repository/)
  await assert.rejects((await setup(t, 'other')).runTask('prepare'), /example handle/)
})

test('a live run cannot import synthetic history', async t => {
  const { env, responses, runTask } = await setup(t)
  env.DEMO = 'false'
  responses['GET git/ref/heads/data'] = { object: { sha: 'old' } }
  await assert.rejects(runTask('prepare'), /cannot share/)
})
