import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { buildDashboard } from '../scripts/history.ts'
import { imageSources, trustedImage } from '../scripts/image-sources.ts'
import { makeThumbnails } from '../scripts/thumbnails.ts'

const cover = 'https://scontent-sin1-1.cdninstagram.com/photo.jpg?signature=private-value'
const timestamp = '2026-01-01T11:30:00Z'
const parent = {shortCode: 'parent', type:'Sidecar', timestamp, url:'https://www.instagram.com/p/parent/?igsh=ignored'}
function profile(...latestPosts: unknown[]) {
  return [{username:'example', private:false, latestPosts, postsCount:latestPosts.length}]
}

test('keeps signed image URLs separate and links a carousel to its parent', () => {
  const response = profile(
    {...parent,childPosts:[{shortCode:'child', displayUrl:cover}]},
    {...parent, shortCode:'clip', productType:'clips', displayUrl:cover, videoUrl:'https://bad.example/movie.mp4',
      url:'https://www.instagram.com/reel/clip/?query=remove#fragment'},
    {...parent, shortCode:'old', images:[cover], url:'https://instagram.com/tv/old/'},
    {...parent, shortCode:'photo', url:'https://www.instagram.com/reel/wrong/', videoUrl:cover},
  )
  const data = buildDashboard('example', response)
  assert.deepEqual(imageSources(response,data),{parent:cover,clip:cover,old:cover})
  assert.deepEqual(data.posts.map(p=>p.url),['p/parent','reel/clip','tv/old','p/photo'].map(p=>'https://www.instagram.com/'+p+'/'))
  assert.doesNotMatch(JSON.stringify(data),/cdninstagram|signature|ignored|child|wrong/)
})

test('chooses a valid parent cover before alternatives and ignores unselected posts',()=>{
  const response=profile({...parent,displayUrl:cover, images:['https://a.fbcdn.net/other.jpg']})
  const data=buildDashboard('example',response)
  assert.deepEqual(imageSources(response,data),{parent:cover})
  assert.deepEqual(imageSources(response,{...data,posts:[]}),{})
})

test('allows HTTPS Instagram media hosts and rejects unrelated, credentialled or local addresses',()=>{
  assert.ok(trustedImage(cover))
  assert.ok(trustedImage('https://scontent.xx.fbcdn.net/photo.jpg'))
  for(const bad of [undefined,'file:///tmp/photo','http://x.cdninstagram.com/a','https://127.0.0.1/',
    'https://x.cdninstagram.com.bad.test/','https://user:pw@x.fbcdn.net/','https://x.fbcdn.net:444/',
    'https://cdninstagram.com@bad.test/','https://evilfbcdn.net/']) assert.equal(trustedImage(bad),false)
})

test('creates a small local WebP, strips the source metadata and isolates each failed image', async t=>{
  const directory=await mkdtemp(join(tmpdir(),'analysit-images-'))
  t.after(()=>rm(directory,{recursive:true,force:true}))
  const image=await sharp({create:{width:1000,height:600,channels:3,background:'red'}}).withMetadata().jpeg().toBuffer()
  const ids=['ok','expired','malformed','huge','hidden','video','missing']
  const response=profile(...ids.map(shortCode=>({...parent,shortCode,displayUrl:shortCode==='missing'?null:cover+'&id='+shortCode})))
  const data=buildDashboard('example',response)
  const calls:string[]=[]
  const request: typeof fetch = async (url,options)=>{
    const id=new URL(String(url)).searchParams.get('id')!
    calls.push(id)
    assert.equal(options?.redirect,'error')
    assert.equal(options?.credentials,'omit')
    assert.equal(new Headers(options?.headers).has('authorization'),false)
    if(id==='expired') return new Response(null,{status:403})
    if(id==='hidden') throw new Error('Simulated image download failure')
    const headers = {'Content-Type':id==='video'?'video/mp4':'image/jpeg',
      'Content-Length':id==='huge'?'8000000':String(image.length)}
    return new Response(id==='malformed'?'<svg/>':new Uint8Array(image),{headers})
  }
  assert.equal(await makeThumbnails(data,imageSources(response,data),directory,request),1)
  assert.deepEqual(calls.sort(),ids.slice(0,-1).sort())
  const path=data.posts[0].thumbnail!
  assert.match(path,/^thumbnails\/[a-f0-9]{24}\.webp$/)
  const meta=await sharp(await readFile(join(directory,path))).metadata()
  assert.deepEqual([meta.format,meta.width,meta.height,meta.exif],['webp',320,320,undefined])
  assert.equal((await readdir(join(directory,'thumbnails'))).length,1)
  assert.ok(data.posts.slice(1).every(post=>!post.thumbnail && post.url.endsWith('/'+post.id+'/')))
  assert.doesNotMatch(JSON.stringify(data),/cdninstagram|signature|private-value/)
})
