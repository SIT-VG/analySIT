import { readFile, writeFile } from 'node:fs/promises'
import { CollectorError, failRun, readHandle } from './config.ts'
import { buildDashboard } from './history.ts'
import { imageSources } from './image-sources.ts'

const endpoint = 'https://api.apify.com/v2/actors/apify~instagram-profile-scraper/run-sync-get-dataset-items'

/** A POST starts a potentially billable run. A timeout must not cause an automatic retry. */
export async function fetchProfile(handle: string, token: string, request = fetch): Promise<unknown> {
  if (!token.trim()) throw new CollectorError('Add APIFY_TOKEN as a repository Actions secret.')
  const url = new URL(endpoint)
  url.search = new URLSearchParams({
    timeout: '180',
    maxTotalChargeUsd: '0.01',
    restartOnError: 'false',
    fields: 'username,private,followersCount,postsCount,latestPosts,error',
  }).toString()
  try {
    const response = await request(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token.trim(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernames: [handle], includeAboutSection: false }),
      signal: AbortSignal.timeout(210_000),
      redirect: 'error',
    })
    if (!response.ok) {
      const advice = response.status === 401 || response.status === 403 ? 'Check APIFY_TOKEN and its access.'
        : response.status === 402 || response.status === 429 ? 'Check Apify credits and usage limits.'
          : 'Check the Apify run before retrying.'
      throw new CollectorError('Apify returned HTTP ' + response.status + '. ' + advice)
    }
    return await response.json()
  } catch (error) {
    if (error instanceof CollectorError) throw error
    throw new CollectorError('No valid response from Apify. Check the run before retrying.')
  }
}

async function readPrevious(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw new CollectorError('Cannot read the previous activity file. Check the data branch.')
  }
}

async function collect(): Promise<void> {
  const [config, previousPath, output] = process.argv.slice(2)
  if (!config || !previousPath || !output) throw new CollectorError('Supply configuration, previous and output paths.')
  const [handle, previous] = await Promise.all([readHandle(config), readPrevious(previousPath)])
  if (!handle) throw new CollectorError('Set instagramHandle before collecting data.')
  const fixture = process.env.ANALYSIT_FIXTURE
  const response: unknown = fixture
    ? JSON.parse(await readFile(fixture, 'utf8'))
    : await fetchProfile(handle, process.env.APIFY_TOKEN ?? '')
  const dashboard = buildDashboard(handle, response, previous)
  // Signed CDN URLs are short-lived. Only the token-free preview step needs them.
  const sourcesFile = process.env.ANALYSIT_IMAGE_SOURCES
  if (sourcesFile) {
    await writeFile(sourcesFile, JSON.stringify(imageSources(response, dashboard)), {mode: 0o600})
  }
  await writeFile(output, JSON.stringify(dashboard, null, 2) + '\n')
}

if (import.meta.main) collect().catch(failRun)
