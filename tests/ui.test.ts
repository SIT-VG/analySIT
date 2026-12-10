import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Dashboard, Post } from '../shared/model.ts'
import { dayKey, isStale, mean, since, sortedPosts, trends } from '../src/metrics.ts'

const publishedAt = '2026-07-05T15:59:00Z'
const base:Post = {id:'sample',publishedAt,type:'Image',likes:0,comments:0,caption:'',url:''}
const posts = [base, {...base,id:'b',likes:null,comments:6}, {...base,id:'c',likes:21,comments:null}]
const data:Dashboard = {
  handle:'sample',updatedAt:'2026-07-13T00:00:00Z', trackingSince:'2026-07-04T16:00:00Z',
  followers:101,initialFollowers:100,totalPosts:3,posts,
  days:[{date:'2026-07-05',followers:100},{date:'2026-07-13',followers:101}],
  observedPosts:[{id:'x',publishedAt},{id:'y',publishedAt:'2026-07-05T16:00:00Z'}],
}

test('uses Singapore dates, elapsed time and the three-hour warning boundary',()=>{
  const start = Date.parse(publishedAt)
  assert.equal(dayKey(start),'2026-07-05')
  assert.equal(dayKey(start+60_000),'2026-07-06')
  assert.equal(since(publishedAt,start+1000),'Just now')
  assert.equal(since(publishedAt,start+93_780_000),'1d 2h 3m')
  assert.equal(isStale(publishedAt,start+10_799_999),false)
  assert.equal(isStale(publishedAt,start+10_800_000),true)
})

test('averages include real zeros and exclude hidden figures, with hidden figures sorted last',()=>{
  assert.deepEqual(mean(posts,'likes'),{average:10.5,samples:2})
  assert.deepEqual(mean(posts,'comments'),{average:3,samples:2})
  assert.equal(mean([],'likes').average,null)
  assert.deepEqual(sortedPosts(posts,'likes').map(p=>p.id),['c','sample','b'])
  assert.deepEqual(sortedPosts(posts,'comments').map(p=>p.id),['b','sample','c'])
  assert.equal(sortedPosts(posts,'oldest')[0].id,'c')
  assert.equal(posts[0].id,'sample')
})

test('Monday starts a new Singapore week, preserving missed days and partial weeks',()=>{
  const full=trends(data,90)
  assert.equal(full.daily.length,9)
  assert.equal(full.daily[1].followers,null)
  assert.deepEqual(full.weekly.map(w=>w.posts),[1,1,0])
  assert.equal(full.weekly[1].missing,7)
  const last=trends({...data,observedPosts:[]},7)
  assert.equal(last.daily.length,7)
  assert.deepEqual(last.weekly.map(w=>w.posts),[null,0])
  assert.deepEqual(trends(data,7).weekly.map(w=>w.posts),[null,0])
})
