import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight, ArrowUp, ArrowDown, ChevronDown, CircleAlert, Clock3, Clapperboard, GalleryHorizontalEnd,
  Heart, Image as ImageIcon, LayoutGrid, MessageCircle, RefreshCw, Users, Video,
} from 'lucide-react'
import type { Dashboard, Post } from '../shared/model.ts'
import { calendarDate, count, dateTime, isStale, mean, since, sortedPosts } from './metrics.ts'
import './style.css'

const Trends = lazy(() => import('./charts.tsx').then(m => ({default: m.Trends})))
const Engagement = lazy(() => import('./charts.tsx').then(m => ({default: m.Engagement})))

type Snapshot = Dashboard & {demo?: boolean}
const profile = 'https://www.instagram.com/'
const title = 'analySIT'
const external = {target:'_blank', rel:'noopener noreferrer'}
const typeIcons = { Carousel: GalleryHorizontalEnd, Reel: Clapperboard, Video, Image: ImageIcon, Post: ImageIcon }

function Brand() {
  return <a className="brand" href="#overview" aria-label="analySIT overview">
    <img alt="" src="./mark.svg" width="33" height="33"/><span>analy<strong>SIT</strong></span>
  </a>
}

function Camera() {
  return <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="2.5" y="2.5" width="19" height="19" rx="5.75"/>
    <circle cx="12" cy="12" r="4.5"/><circle cx="17.7" cy="6.4" r="1.2" fill="currentColor" stroke="none"/>
  </svg>
}

function Nav() {
  const [current,setCurrent] = useState('overview')
  useEffect(() => {
    function locate() {
      const visible = (id:string) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 130
      setCurrent(visible('posts') ? 'posts' : visible('trends') ? 'trends' : 'overview')
    }
    locate()
    window.addEventListener('scroll',locate,{passive:true})
    return () => window.removeEventListener('scroll',locate)
  }, [])
  return <nav aria-label="Dashboard">
    {['Overview','Trends','Posts'].map(item => <a key={item} href={'#' + item.toLowerCase()}
      aria-current={current === item.toLowerCase() ? 'location' : undefined}>{item}</a>)}
  </nav>
}

function Cover({post, featured = false}: {post: Post, featured?: boolean}) {
  const [failed, setFailed] = useState(false)
  const Icon = typeIcons[post.type]
  const src = post.thumbnail
  if (!src || failed || !/^thumbnails\/[a-f0-9]{24}\.webp$/.test(src)) {
    return <span className="cover missing" title="Thumbnail unavailable"><Icon size={featured ? 28 : 20} aria-hidden="true"/></span>
  }
  return <img className="cover" src={'./' + src} width={320} height={320} alt=""
    loading={featured ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(true)}/>
}

function Latest({post, now, demo}: {post?: Post, now:number, demo?:boolean}) {
  const cover = post && <Cover key={post.id + post.thumbnail} post={post} featured/>
  return <section className="latest" aria-labelledby="last-post">
    <svg className="tracks" viewBox="0 0 240 180" aria-hidden="true">
      {Array.from({length:9}, (_,i) => <path key={i} d="M248 -28 C135 -28 165 120 38 120 L-62 120"
        transform={'translate(' + i*7 + ',' + i*7 + ')'} fill="none" stroke="currentColor" strokeWidth="1.2"/>)}
    </svg>
    <div className="latest-top">
      <div>
        <h2 id="last-post"><Clock3 size={17}/>Time since last post</h2>
        {post && <>
          <div className="elapsed">{since(post.publishedAt, now)}</div>
          <p className="when"><time dateTime={post.publishedAt}>{dateTime(post.publishedAt)} SGT</time></p>
        </>}
      </div>
      {post && (demo ? cover : <a className="cover-link" href={post.url} {...external}
        aria-label="Open the latest post on Instagram in a new tab">{cover}</a>)}
    </div>
    {post ? <>
      <div className="latest-detail">
        <p>{post.caption || post.type + ' without a caption'}</p>
        <div className="latest-actions">
          <span aria-label={count(post.likes) + ' likes'}><Heart size={16}/>{count(post.likes)}</span>
          <span aria-label={count(post.comments) + ' comments'}><MessageCircle size={16}/>{count(post.comments)}</span>
          {demo ? <a href="#recent">See sample posts <ArrowDown size={14}/></a>
            : <a href={post.url} {...external}>View on Instagram <ArrowUpRight size={16}/></a>}
        </div>
      </div>
    </> : <div className="no-post"><strong>No posts yet</strong><p>The most recent public post will appear here after the next successful check.</p></div>}
  </section>
}

function Stat({icon, label, value, children}: {icon:ReactNode, label:string, value:number|null, children:ReactNode}) {
  return <div className="stat">
    <dt>{icon}{label}</dt><dd className={value === null ? 'unknown' : undefined}>{count(value)}</dd>
    <dd className="hint">{children}</dd>
  </div>
}

function Stats({data}: {data:Dashboard}) {
  const likes = mean(data.posts, 'likes')
  const comments = mean(data.posts, 'comments')
  const change = data.initialFollowers !== null && data.followers !== null ? data.followers-data.initialFollowers : null
  const sample = (n:number) => n ? 'Across ' + n + (n===1 ? ' recent post' : ' recent posts') : 'No public counts'
  return <dl className="stats">
    <Stat label="Followers" value={data.followers} icon={<Users/>}>
      {change === null ? 'Change unavailable' : <>
        <span className={change < 0 ? 'loss' : 'gain'}>{change > 0 ? '+' : ''}{count(change)}</span>
        {' since ' + calendarDate(data.trackingSince)}</>}
    </Stat>
    <Stat label="Total posts" value={data.totalPosts} icon={<LayoutGrid/>}>On Instagram</Stat>
    <Stat label="Avg. likes" value={likes.average} icon={<Heart/>}>{sample(likes.samples)}</Stat>
    <Stat label="Avg. comments" value={comments.average} icon={<MessageCircle/>}>{sample(comments.samples)}</Stat>
  </dl>
}

function Posts({data}: {data:Snapshot}) {
  const [sort,setSort] = useState<Parameters<typeof sortedPosts>[1]>('newest')
  const ordered = sortedPosts(data.posts,sort)
  return <section id="posts" aria-labelledby="posts-heading">
    <div className="section-title"><h2 id="posts-heading">Recent posts</h2>
      <span className="secondary">{data.posts.length} {data.posts.length === 1 ? 'post' : 'posts'}</span></div>
    {!ordered.length ? <p className="panel empty-chart">There are no posts to compare yet.</p> : <>
      <Suspense fallback={<div className="plot">Loading chart…</div>}>
        <Engagement posts={data.posts}/>
      </Suspense>
      <div id="recent" className="panel post-list">
        <div className="panel-head">
          <h3>Post details</h3>
          <label className="select"><select aria-label="Sort posts" value={sort}
            onChange={e => setSort(e.target.value as typeof sort)}>
            <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
            <option value="likes">Most liked</option><option value="comments">Most commented</option>
          </select><ChevronDown size={16} aria-hidden="true"/></label>
        </div>
        <table aria-label="Recent Instagram posts">
          <thead><tr><th scope="col">Post</th><th scope="col">Published (SGT)</th><th scope="col">Likes</th><th scope="col">Comments</th></tr></thead>
          <tbody>{ordered.map(post => {
            const preview = <>
              <Cover key={post.id + post.thumbnail} post={post}/>
              <span className="post-copy">
                <span className="post-kind">{post.type}</span>
                <span>{post.caption || 'No caption'}</span>
                {!data.demo && <span className="open-post">View on Instagram <ArrowUpRight size={14}/></span>}
              </span>
            </>
            return <tr key={post.id}>
              <th scope="row">
                {data.demo ? <div className="post-content">{preview}</div> :
                  <a className="post-content" href={post.url} {...external}>{preview}</a>}
              </th>
              <td><time dateTime={post.publishedAt}>{dateTime(post.publishedAt)}</time></td>
              <td><span className="narrow">Likes </span>{count(post.likes)}</td>
              <td><span className="narrow">Comments </span>{count(post.comments)}</td>
            </tr>
          })}</tbody>
        </table>
      </div>
    </>}
  </section>
}

function validSnapshot(value: unknown): value is Snapshot {
  const d = value as Snapshot
  const validDate = (s:string) => typeof s === 'string' && Number.isFinite(Date.parse(s))
  return !!d && /^[a-z0-9._]{1,30}$/.test(d.handle) && validDate(d.updatedAt) && validDate(d.trackingSince)
    && Array.isArray(d.days) && d.days.every(day => validDate(day.date))
    && Array.isArray(d.observedPosts) && d.observedPosts.every(p => validDate(p.publishedAt))
    && Array.isArray(d.posts) && d.posts.every(p => validDate(p.publishedAt) && Object.hasOwn(typeIcons, p.type)
      && (d.demo === true || /^https:\/\/www\.instagram\.com\/(p|reel|tv)\/[\w-]+\/$/.test(p.url)))
}

function App() {
  const [data,setData] = useState<Snapshot>()
  const [busy,setBusy] = useState(true)
  const [message,setMessage] = useState('')
  const [now,setNow] = useState(Date.now)
  const loading = useRef(false)
  async function refresh(manual=false) {
    if (loading.current) return
    loading.current = true
    setBusy(true)
    try {
      const response = await fetch('./dashboard.json',{cache:'no-store', signal: AbortSignal.timeout(15000)})
      if (!response.ok) throw new Error()
      const snapshot:unknown = await response.json()
      if (!validSnapshot(snapshot)) throw new Error()
      setData(snapshot)
      setNow(Date.now())
      document.title = (snapshot.demo ? 'Sample dashboard' : '@' + snapshot.handle) + ' | ' + title
      setMessage(manual ? 'Loaded the latest published data.' : '')
    } catch {
      setMessage('Could not load the latest update. Please try again.')
    } finally {
      loading.current = false
      setBusy(false)
    }
  }
  useEffect(() => {
    void refresh()
    const clock = window.setInterval(() => setNow(Date.now()), 15_000)
    const update = window.setInterval(() => { if (!document.hidden) void refresh() }, 300_000)
    function onVisible() { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange',onVisible)
    return () => {
      clearInterval(clock)
      clearInterval(update)
      document.removeEventListener('visibilitychange',onVisible)
    }
  }, [])
  const stale = data && !data.demo && isStale(data.updatedAt,now)
  return <>
    <a href="#main" className="skip">Skip to content</a>
    <header><div className="wrap header-inner">
      <Brand/>{data && <Nav/>}
      <div className="sync">
        {data && <span className={stale ? 'late' : ''}>{data.demo ? 'Sample data' : 'Updated ' + dateTime(data.updatedAt) + ' SGT'}</span>}
        <button type="button" className="icon-button" aria-label="Reload published data" title="Reload published data"
          disabled={busy} onClick={() => void refresh(true)}><RefreshCw size={16}/></button>
      </div>
    </div></header>
    <main id="main" className="wrap">
      {!data ? <section className="notice" role="status">
        <h1>{busy ? 'Loading activity…' : 'Dashboard unavailable'}</h1>
        {!busy && <><p>{message}</p><button type="button" onClick={() => void refresh(true)}>Try again</button></>}
      </section> : <>
        <div className="account">
          <h1>Instagram activity</h1>
          {data.demo ? <span className="handle"><Camera/>@{data.handle}</span> :
            <a className="handle" href={profile + data.handle + '/'} {...external}><Camera/>@{data.handle}<ArrowUpRight size={16}/></a>}
        </div>
        <div role="status" className={message && !message.startsWith('Loaded') ? 'warning' : 'sr'}>{message}</div>
        {stale && <div className="warning" role="status"><CircleAlert size={18}/>No successful update in the last three hours. Figures may be out of date.</div>}
        <div className="summary">
          <Latest post={data.posts[0]} now={data.demo ? Date.parse(data.updatedAt) : now} demo={data.demo}/>
          <Stats data={data}/>
        </div>
        <Suspense fallback={<div className="plot">Loading activity trends…</div>}>
          <Trends data={data}/>
        </Suspense>
        <Posts data={data}/>
        <footer>
          <span>{data.demo ? 'Sample figures and captions. No Instagram account is connected.' : 'Public Instagram activity via Apify. Times shown in Singapore time.'}</span>
          <a href="https://github.com/SIT-VG/analySIT" {...external}>analySIT on GitHub <ArrowUpRight size={14}/></a>
        </footer>
      </>}
    </main>
    <a className="back" href="#overview" aria-label="Back to overview"><ArrowUp size={17}/> Back to top</a>
  </>
}

createRoot(document.getElementById('root')!).render(<App/>)
