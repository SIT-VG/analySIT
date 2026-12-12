import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Dashboard, Post } from '../shared/model.ts'
import { DAY, dayKey, isStale, mean, since, sortedPosts, trends } from '../src/metrics.ts'

const publishedAt = '2026-07-05T15:59:00Z'
const base:Post = {id:'sample',publishedAt,type:'Image',likes:0,comments:0,caption:'',url:''}
const posts = [base, {...base,id:'b',likes:null,comments:6}, {...base,id:'c',likes:21,comments:null}]
const data:Dashboard = {
  handle:'sample',updatedAt:'2026-07-13T00:00:00Z', trackingSince:'2026-07-04T16:00:00Z',
  followers:101,initialFollowers:100,totalPosts:3,posts,
  days:[{date:'2026-07-05',followers:100},{date:'2026-07-13',followers:101}],
  observedPosts:[{id:'x',publishedAt},{id:'y',publishedAt:'2026-07-05T16:00:00Z'}],
}

test('uses Singapore dates and allows one day for a delayed weekly check',()=>{
  const start = Date.parse(publishedAt)
  assert.equal(dayKey(start),'2026-07-05')
  assert.equal(dayKey(start+60_000),'2026-07-06')
  assert.equal(since(publishedAt,start+1000),'Just now')
  assert.equal(since(publishedAt,start+93_780_000),'1d 2h 3m')
  assert.equal(isStale(publishedAt,start+7*DAY),false)
  assert.equal(isStale(publishedAt,start+8*DAY-1),false)
  assert.equal(isStale(publishedAt,start+8*DAY),true)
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

test('only a full Singapore week without readings counts as missed',()=>{
  const full=trends(data,90)
  assert.deepEqual(full.daily,data.days)
  assert.deepEqual(full.weekly.map(w=>w.posts),[1,1,0])
  assert.deepEqual(full.weekly.map(w=>w.missing),[false,true,false])
  const last=trends({...data,observedPosts:[]},7)
  assert.deepEqual(last.daily,data.days.slice(-1))
  assert.deepEqual(last.weekly.map(w=>w.posts),[0,0])
  assert.ok(last.weekly.every(w=>!w.missing))
})

test('Monday midnight checks do not create six missed readings between updates',()=>{
  const days = [{date:'2026-07-06',followers:100},{date:'2026-07-13',followers:101}]
  const snapshot = {...data,trackingSince:'2026-07-05T16:00:00Z',updatedAt:'2026-07-12T16:00:00Z',
    days,posts:[],observedPosts:[]}
  const full=trends(snapshot,90)
  assert.deepEqual(full.daily,days)
  assert.deepEqual(full.weekly.map(w=>w.posts),[0,0])
  assert.ok(full.weekly.every(w=>!w.missing))
  assert.deepEqual(trends({...snapshot,days:days.slice(1)},90).weekly.map(w=>w.posts),[null,0])
})
