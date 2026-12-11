import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import type { Dashboard, Post } from '../shared/model.ts'
import { trustedImage } from './image-sources.ts'

const limit = 6 * 1024 * 1024

async function fetchImage(url: string, request: typeof fetch) {
  if (!trustedImage(url)) throw new Error('Untrusted image address.')
  const response = await request(url, {
    redirect: 'error', signal: AbortSignal.timeout(10_000), credentials: 'omit',
    headers: { Accept: 'image/jpeg,image/png,image/webp' },
  })
  const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (!response.ok || !response.body || !mime || !['image/jpeg','image/png','image/webp'].includes(mime)
      || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel()
    throw new Error('Unsupported image response.')
  }

  const chunks: Uint8Array[] = []
  let bytes = 0
  for await (const chunk of response.body) {
    bytes += chunk.byteLength
    if (bytes > limit) throw new Error('Image is too large.')
    chunks.push(chunk)
  }
  const image = Buffer.concat(chunks)
  // Do not send HTML, SVG or video bodies to a decoder, even under a misleading content type.
  const raster = image.subarray(0,3).equals(Buffer.from([255,216,255]))
    || image.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    || (image.toString('ascii',0,4) === 'RIFF' && image.toString('ascii',8,12) === 'WEBP')
  if (!raster) throw new Error('Unsupported file signature.')
  return image
}

export async function makeThumbnails(
  dashboard: Dashboard & {demo?:boolean}, sources: Record<string,string>,
  directory: string, request: typeof fetch = fetch,
) {
  const folder = join(directory, 'thumbnails')
  await mkdir(folder, {recursive:true})
  let made = 0
  async function processPost(post:Post, index:number) {
    delete post.thumbnail
    try {
      // Only the synthetic dashboard uses bundled, trusted SVG illustrations.
      const input = dashboard.demo
        ? await readFile(new URL('../demo-art/' + (index % 6) + '.svg', import.meta.url))
        : await fetchImage(sources[post.id],request)
      const bytes = await sharp(input, {limitInputPixels: 20_000_000, failOn:'error'})
        .rotate().resize(320,320,{fit:'cover',withoutEnlargement:true}).webp({quality:82}).toBuffer()
      const filename = createHash('sha256').update(bytes).digest('hex').slice(0,24) + '.webp'
      await writeFile(join(folder,filename),bytes)
      post.thumbnail = 'thumbnails/' + filename
      made++
    } catch {
      // A missing or expired cover must not stop the metrics update or disclose a signed URL.
    }
  }
  for (let i=0; i<dashboard.posts.length; i+=3) {
    await Promise.all(dashboard.posts.slice(i,i+3).map((post,j) => processPost(post,i+j)))
  }
  return made
}

async function run() {
  const [file, sourcePath] = process.argv.slice(2)
  const dashboard = JSON.parse(await readFile(file,'utf8'))
  const sources = dashboard.demo ? {} : JSON.parse(await readFile(sourcePath,'utf8'))
  const made = await makeThumbnails(dashboard, sources, dirname(file))
  console.log('Prepared ' + made + ' of ' + dashboard.posts.length + ' post thumbnails.')
  if (dashboard.demo && made !== dashboard.posts.length) throw new Error('Missing sample artwork.')
  if (made) {
    await writeFile(file + '.next', JSON.stringify(dashboard, null, 2) + '\n')
    await rename(file + '.next', file)
  }
}

if (import.meta.main) run().catch(() => {
  console.error('Thumbnail preparation failed. Check the image files and Sharp installation.')
  process.exitCode = 1
})
