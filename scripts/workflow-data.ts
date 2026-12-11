import { appendFile, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CollectorError, failRun, readHandle } from './config.ts'

// Steps with GitHub credentials use only Node built-ins and never execute club code.
export async function run(
  task: string,
  env: NodeJS.ProcessEnv,
  request: typeof fetch = fetch,
) {
  const { GITHUB_REPOSITORY: repo, GH_TOKEN: token, RUNNER_TEMP: dir, GITHUB_OUTPUT: output } = env
  if (!repo || !token || !dir || !output) throw new CollectorError('Missing GitHub Actions environment.')
  const file = (name: string) => join(dir, name)

  async function api(path: string, method = 'GET', body?: object) {
    const response = await request(`https://api.github.com/repos/${repo}/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: path.startsWith('contents/') ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
      redirect: 'error',
    })
    if (response.status === 404 && path === 'git/ref/heads/data') return null
    if (!response.ok) {
      throw new CollectorError(`GitHub returned ${response.status} for ${method} ${path.split('?')[0]}. Check repository permissions and branch rules.`)
    }
    return response.json()
  }

  if (task === 'prepare') {
    const config = await api(`contents/config.json?ref=${env.GITHUB_SHA}`)
    await writeFile(file('config.json'), JSON.stringify(config))
    const handle = await readHandle(file('config.json'))
    if (!handle) {
      console.log('No Instagram handle configured. Skipping collection and publication.')
      return
    }
    const demo = env.DEMO === 'true'
    if (demo && (repo.toLowerCase() !== 'sit-vg/analysit-demo' || handle !== 'example')) {
      throw new CollectorError('The demonstration requires the example handle in the demonstration repository.')
    }

    const branch = await api('git/ref/heads/data')
    if (branch) {
      const parent = branch.object.sha
      const commit = await api(`git/commits/${parent}`)
      const { tree, truncated } = await api(`git/trees/${commit.tree.sha}`)
      if (truncated || tree.length !== 1 || tree[0].path !== 'dashboard.json' || tree[0].mode !== '100644') {
        throw new CollectorError('The data branch contains other files. Reserve it for the dashboard or rename it before continuing.')
      }
      const previous = await api(`contents/dashboard.json?ref=${parent}`)
      if ((previous.demo === true) !== demo) {
        throw new CollectorError('Live and demonstration data cannot share a data branch.')
      }
      await writeFile(file('previous.json'), JSON.stringify(previous))
    }
    await writeFile(file('parent'), branch?.object.sha ?? '')
    await appendFile(output, `handle=${handle}\n`)
    return
  }

  if (task !== 'save') throw new CollectorError('Unknown workflow task.')
  const parent = await readFile(file('parent'), 'utf8')
  const content = await readFile(file('dashboard.json'), 'utf8')
  if (JSON.parse(content).handle !== await readHandle(file('config.json'))) {
    throw new CollectorError('The collected profile does not match the configuration.')
  }

  // Use an independent root commit on the first run. Only fast-forward an existing
  // branch, so a concurrent edit cannot silently replace a newer snapshot.
  const tree = await api('git/trees', 'POST', {
    tree: [{ path: 'dashboard.json', mode: '100644', type: 'blob', content }],
  })
  const commit = await api('git/commits', 'POST', {
    message: 'Update Instagram activity',
    tree: tree.sha,
    parents: parent ? [parent] : [],
  })
  if (parent) {
    await api('git/refs/heads/data', 'PATCH', { sha: commit.sha, force: false })
  } else {
    await api('git/refs', 'POST', { ref: 'refs/heads/data', sha: commit.sha })
  }
  await appendFile(output, `snapshot=${commit.sha}\n`)
}

if (import.meta.main) run(process.argv[2], process.env).catch(failRun)
