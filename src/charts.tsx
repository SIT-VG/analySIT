import { useState, type ReactNode } from 'react'
import { ChartColumn, Table2 } from 'lucide-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import type { Dashboard, Post } from '../shared/model.ts'
import { count, dateTime, shortDate, trends } from './metrics.ts'

const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--sub)', fontSize: 11 } }
const grid = <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4" />
const margin = { top: 9, left: 0, right: 17, bottom: 0 }
const radius: [number, number, number, number] = [4,4,0,0]

function Panel({ title, subtitle, chart, headings, rows, note, empty }: {
  title: string, subtitle: ReactNode, chart: ReactNode, headings: string[],
  rows: string[][], note?: ReactNode, empty?: string,
}) {
  const [table, setTable] = useState(false)
  return <section className="panel" aria-label={title}>
    <div className="panel-head">
      <div><h3>{title}</h3><div className="secondary">{subtitle}</div></div>
      <button className="icon-button" type="button" onClick={() => setTable(!table)}
        title={table ? 'Show chart' : 'Show table'}
        aria-label={'Show ' + title.toLowerCase() + ' as a ' + (table ? 'chart' : 'table')}>
        {table ? <ChartColumn size={18}/> : <Table2 size={18}/>}
      </button>
    </div>
    {table ?
      <div tabIndex={0} className="table-window" role="region" aria-label={title + ' data'}>
        <table>
          <thead><tr>{headings.map(v => <th scope="col" key={v}>{v}</th>)}</tr></thead>
          <tbody>{rows.map((row, i) => <tr key={i}>{row.map((v,j) => j
            ? <td key={j}>{v}</td> : <th key={j} scope="row">{v}</th>)}</tr>)}</tbody>
        </table>
        {!rows.length && <p>No records available.</p>}
      </div>
      : empty ? <div className="empty-chart">{empty}</div> : <div className="plot">{chart}</div>}
    {note && <p className="chart-note">{note}</p>}
  </section>
}

const tooltip = {
  cursor: {fill: 'var(--hover)', stroke: 'var(--line)'},
  contentStyle: {borderRadius: 8, borderColor: 'var(--line)', fontSize: 13, background: 'var(--surface)'},
  itemStyle: {color: 'var(--ink)'}, isAnimationActive: false, filterNull: false,
}
const yAxis = <YAxis {...axis} allowDecimals={false} width={35} tickMargin={8} tickCount={5}/>
const formatValue = (v: unknown) => typeof v === 'number' ? count(v) : 'Unavailable'
const readingDate = (time: unknown) => typeof time === 'number' ? shortDate(new Date(time).toISOString()) : ''

export function Trends({data}: {data: Dashboard}) {
  const [range, setRange] = useState(90)
  const { daily, weekly } = trends(data, range)
  const readableWeek = (i: number) => {
    const w = weekly[i]
    return w.date === w.end ? shortDate(w.date) : shortDate(w.date) + ' to ' + shortDate(w.end)
  }
  const validDays = daily.filter(p => p.followers !== null)
  const readings = daily.map(d => ({...d, time: Date.parse(d.date)}))
  const missing = weekly.some(w => w.missing)
  const first = daily[0]?.date
  const last = daily.at(-1)?.date
  const dates = first && first !== last ? shortDate(first) + ' to ' + shortDate(last!) : 'Tracking since ' + shortDate(data.trackingSince)
  return <section id="trends" aria-labelledby="trends-title">
    <div className="section-title">
      <h2 id="trends-title">Activity trends</h2>
      <div className="period" role="group" aria-label="Activity period">
        {[7,30,90].map(n => <button key={n} type="button" onClick={() => setRange(n)} aria-pressed={n===range}>
          {n}<span className="wide"> days</span><span className="narrow">d</span>
        </button>)}
      </div>
    </div>
    <div className="chart-row">
      <Panel title="Posting frequency" subtitle={'Posts per week · ' + shortDate(weekly[0].date) + ' to ' + shortDate(weekly.at(-1)!.end)}
        headings={['Week', 'Posts']}
        rows={weekly.map((w,i) => [readableWeek(i),count(w.posts)])}
        empty={weekly.length === 1 && !data.observedPosts.length ? 'New posts will appear here from the start of tracking.' : undefined}
        note={missing && 'Some weeks had no checks. Weekly totals may be incomplete.'}
        chart={<ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart data={weekly} margin={margin} barCategoryGap="22%" title="Posts by week">
            {grid}{yAxis}
            <XAxis {...axis} dataKey="date" tickFormatter={shortDate} minTickGap={16} tickMargin={10} height={32} />
            <Tooltip {...tooltip} formatter={formatValue} labelFormatter={label => {
              const i = weekly.findIndex(w => w.date === label)
              return i === -1 ? '' : readableWeek(i)
            }}/>
            <Bar name="Posts" dataKey="posts" fill="var(--teal)" maxBarSize={35} radius={radius} isAnimationActive={false}/>
          </BarChart>
        </ResponsiveContainer>}/>
      <Panel title="Follower growth" subtitle={'Follower counts · ' + dates}
        headings={['Date','Followers']} rows={daily.map(p => [shortDate(p.date),count(p.followers)])}
        empty={validDays.length < 2 ? 'The graph needs follower counts from two different days.' : undefined}
        note={validDays.length >= 2 && daily.length > validDays.length && 'Gaps indicate days without a follower count.'}
        chart={<ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart data={readings} margin={margin} title="Follower counts by check date">
            <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--teal)" stopOpacity={0.19}/>
              <stop offset="100%" stopColor="var(--teal)" stopOpacity={0.015}/>
            </linearGradient></defs>
            {grid}
            <YAxis {...axis} allowDecimals={false} width={52} tickCount={5} tickMargin={9}
              domain={[(min:number) => Math.max(0,min-2), (max:number) => max+2]} tickFormatter={count}/>
            <XAxis {...axis} dataKey="time" type="number" domain={['dataMin','dataMax']}
              ticks={readings.map(d => d.time)} interval="preserveStartEnd" tickFormatter={readingDate}
              minTickGap={23} tickMargin={10} height={32}/>
            <Tooltip {...tooltip} formatter={formatValue} labelFormatter={readingDate}/>
            <Area name="Followers" dataKey="followers" type="linear" stroke="var(--teal)" strokeWidth={2.5}
              fill="url(#fill)" dot={daily.length <= 7 || daily.length !== validDays.length ? {r: 2, fill:'var(--teal)'} : false}
              activeDot={{r:4}} connectNulls={false} isAnimationActive={false}/>
          </AreaChart>
        </ResponsiveContainer>}/>
    </div>
  </section>
}

export function Engagement({ posts }: {posts: Post[]}) {
  const chronological = [...posts].reverse()
  return <Panel title="Engagement by post" subtitle={<span className="legend">
    <span>Likes</span><span>Comments</span>
  </span>} headings={['Published (SGT)','Likes','Comments']}
    rows={chronological.map(p => [dateTime(p.publishedAt), count(p.likes), count(p.comments)])}
    empty={posts.some(p => p.likes !== null || p.comments !== null) ? undefined : 'No public engagement counts are available.'}
    note={posts.some(p => p.likes === null || p.comments === null) && 'Hidden counts are marked as unavailable in the table.'}
    chart={<ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={chronological} barGap={3} barCategoryGap="22%" margin={margin} title="Likes and comments per post">
        {grid}{yAxis}
        <XAxis {...axis} dataKey="publishedAt" tickFormatter={shortDate} tickMargin={10} minTickGap={14} height={32}/>
        <Tooltip {...tooltip} formatter={formatValue} labelFormatter={v => dateTime(String(v)) + ' SGT'}/>
        <Bar name="Likes" dataKey="likes" radius={radius} fill="var(--teal)" maxBarSize={31} isAnimationActive={false}/>
        <Bar name="Comments" dataKey="comments" radius={radius} fill="var(--orange)" maxBarSize={31} isAnimationActive={false}/>
      </BarChart>
    </ResponsiveContainer>}/>
}
