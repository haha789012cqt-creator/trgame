import { useEffect, useMemo, useRef, useState } from 'react';
import type { Journey, Person, Place } from './contract';
import { Snd } from './sound';

/** 定位到正文里的某一行。has 只认已经显示出来的，goTo 切回剧情并标亮 */
export interface Locate { has: (id: string) => boolean; goTo: (id: string) => void }

/** 正文还没放到的行，连带的地点和言行先不露面 */
export function unveil(journey: Journey, hidden: ReadonlySet<string>): { atlas: Place[]; people: Person[] } {
  return {
    atlas: (journey.atlas ?? []).filter(p => !p.event || !hidden.has(p.event)),
    people: (journey.people ?? []).flatMap(p => {
      const events = p.events.filter(e => !hidden.has(e.id));
      return p.events.length && !events.length ? [] : [{ ...p, events }];
    }),
  };
}

/* ---------- 地图 ---------- */
const COLS = [54, 160, 266], ROW = 98;
/** 一行三处，来回折返，像走路一样往下排 */
const spot = (i: number) => { const row = Math.floor(i / 3), n = i % 3; return { x: COLS[row % 2 ? 2 - n : n] ?? 160, y: 34 + row * ROW }; };
/** 地名最多两行，每行六个字，放不下的看详情 */
const wrap = (name: string) => { const c = Array.from(name); return c.length <= 6 ? [name] : [c.slice(0, 6).join(''), c.length > 12 ? `${c.slice(6, 11).join('')}…` : c.slice(6).join('')]; };
const STATUS: Record<Place['status'], string> = { current: '你在这里', visited: '去过', heard: '已听闻', chart: '只在图上见过' };

function Mark({ status }: { status: Place['status'] }) {
  if (status === 'current') return <><circle r="21" className="mk-halo" /><circle r="15" className="mk-here" /><path d="M-3 7V-9L8-5l-11 4" className="mk-flag" /></>;
  if (status === 'visited') return <><path d="M-14 11V-3L0-14 14-3v14z" className="mk-been" /><path d="M-4 11V2h8v9" className="mk-door" /></>;
  if (status === 'heard') return <><circle r="14" className="mk-heard" /><path d="M-6-2q3-5 6 0t6 0M-6 5q3-5 6 0t6 0" className="mk-line" /></>;
  return <><path d="M0-16L16 0 0 16-16 0z" className="mk-chart" /><path d="M-5-5L5 5M5-5L-5 5" className="mk-line" /></>;
}

function Route({ places, walked, graph, picked, onPick, label }: { places: Place[]; walked: boolean; graph?: boolean; picked?: Place; onPick: (p: Place) => void; label: string }) {
  const rows = Math.ceil(places.length / 3), pts = places.map((_, i) => spot(i));
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join('');
  return (
    <svg className="route" viewBox={`0 0 320 ${rows * ROW - 4}`} role="group" aria-label={label}>
      {/* 只有走过的地方之间才连线 */}
      {walked && pts.length > 1 && <><path d={line} className="rt-bed" /><path d={line} className="rt-step" /></>}
      {graph && places.map((from, i) => places.map((to, j) => {
        if (j <= i || !from.links?.includes(to.name)) return null;
        const a = pts[i], b = pts[j], near = picked === from || picked === to;
        const long = j > i+1, side = a.x + b.x > 320 ? 309 : 11;
        const d = long && a.y === b.y ? `M${a.x} ${a.y}Q160 ${a.y-57} ${b.x} ${b.y}` : long ? `M${a.x} ${a.y}Q${side} ${a.y-38} ${side} ${a.y}L${side} ${b.y}Q${side} ${b.y-38} ${b.x} ${b.y}` : `M${a.x} ${a.y}L${b.x} ${b.y}`;
        return <path key={i+'-'+j} d={d} fill="none" stroke={near ? 'var(--key)' : 'var(--ink2)'} strokeWidth={near ? 4 : 2.5} strokeDasharray={long ? '6 4' : undefined}/>;
      }))}
      {places.map((p, i) => {
        const at = pts[i] ?? { x: 160, y: 34 }, on = picked === p, pick = () => { Snd.tap(); onPick(p); };
        return (
          <g key={`${i}:${p.name}`} transform={`translate(${at.x} ${at.y})`} className={`stop ${on ? 'on' : ''}`} role="button" tabIndex={0} aria-pressed={on} aria-label={`${p.name}，${STATUS[p.status]}`}
            onClick={pick} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }}>
            <rect x="-50" y="-30" width="100" height="90" className="stop-hit" />
            <Mark status={p.status} />
            <text textAnchor="middle" y="35">{wrap(p.name).map((t, n) => <tspan key={n} x="0" dy={n ? 16 : 0}>{t}</tspan>)}</text>
          </g>
        );
      })}
    </svg>
  );
}

function ExpeditionMap({ places, locate, seals }: { seals?: string[]; places: Place[]; locate: Locate }) {
  const [name, setName] = useState('');
  const current = places.find(p => p.status === 'current') ?? places[0];
  const picked = places.find(p => p.name === name) ?? current;
  const branch = (p: Place) => p.region || '未到访';
  const region = branch(picked);
  const regions = [...new Set(places.map(branch))];
  const part = places.filter(p => branch(p) === region);
  const connections = places.filter(p => picked.links?.includes(p.name));
  const select = (p: Place) => { Snd.tap(); setName(p.name); };
  return (
    <div className="atlas trek">
      <button type="button" className="link here" onClick={() => select(current)}>当前位置 · {current.name}</button>
      {!!seals?.length && <p className="sub">全队印记 · {seals.length} 枚<br/>{seals.join('、')}</p>}
      <section className={`place s-${picked.status}`} aria-live="polite">
        <h3>{picked.name}<small>{STATUS[picked.status]}</small></h3>
        <p>{picked.description}</p>
        {picked.via && <p className="sub">据{picked.via}所示</p>}
        {connections.length > 0 && <div className="near"><b>走过的邻路</b>{connections.map(p =>
          <button type="button" className="link" key={p.name} onClick={() => select(p)}>{p.name}{branch(p) !== region ? ' ↗' : ''}</button>
        )}</div>}
        {picked.event && locate.has(picked.event) && <button type="button" className="link" onClick={() => locate.goTo(picked.event!)}>回看这一段</button>}
      </section>
      <div className="zones" role="group" aria-label="地图分区">{regions.map(key =>
        <button type="button" key={key} aria-pressed={key === region}
          onClick={() => select(key === branch(current) ? current : places.find(p => branch(p) === key)!)}>{key}</button>
      )}</div>
      <p className="sub">只连走过的路，点地点看详情。虚线表示折返或岔路。</p>
      <Route places={part} walked={false} graph picked={picked} onPick={select} label={region} />
    </div>
  );
}

export function MapTab({ places, locate, seals }: { seals?: string[]; places: Place[]; locate: Locate }) {
  const [name, setName] = useState<string | null>(null);
  if (places.some(p => p.region)) return <ExpeditionMap seals={seals} places={places} locate={locate} />;
  const picked = places.find(p => p.name === name) ?? places.find(p => p.status === 'current') ?? places[0];
  const groups: [string, string, Place[], boolean][] = [
    ['走过的地方', '', places.filter(p => p.status === 'visited' || p.status === 'current'), true],
    ['听闻的地点', '还没去过', places.filter(p => p.status === 'heard'), false],
    ['图上标着', '还没去过', places.filter(p => p.status === 'chart'), false],
  ];
  const { event } = picked ?? {};
  return (
    <div className="atlas">
      <p className="sub">示意图，不代表远近和方位。点一处看详情。</p>
      {groups.map(([title, note, list, walked]) => list.length > 0 && (
        <section key={title}><h3>{title}{note && <small>{note}</small>}</h3><Route places={list} walked={walked} picked={picked} onPick={p => setName(p.name)} label={title} /></section>
      ))}
      {picked && (
        <div className={`place s-${picked.status}`} aria-live="polite">
          <h3>{picked.name}<small>{STATUS[picked.status]}</small></h3>
          {picked.description && <p>{picked.description}</p>}
          {picked.via && <p className="sub">来源：{picked.via}</p>}
          {event && locate.has(event) && <button type="button" className="link" onClick={() => locate.goTo(event)}>看正文里的这一段</button>}
        </div>
      )}
    </div>
  );
}

/* ---------- 记事本 ---------- */
export function PeopleTab({ people, locate }: { people: Person[]; locate: Locate }) {
  const [name, setName] = useState<string | null>(null);
  const head = useRef<HTMLHeadingElement>(null), list = useRef<HTMLUListElement>(null), last = useRef('');
  const who = people.find(p => p.name === name);
  const shown = who?.name;
  useEffect(() => {
    // 进出一页时把焦点带过去，读屏和键盘不会丢位置
    if (shown) { last.current = shown; head.current?.focus(); return; }
    if (last.current) Array.from(list.current?.querySelectorAll('button') ?? []).find(b => b.dataset.who === last.current)?.focus();
    last.current = '';
  }, [shown]);
  if (!who) {
    return (
      <div className="people">
        <p className="sub">见过和听说过的人，都记在这里。</p>
        <ul ref={list}>
          {people.map(p => (
            <li key={p.name}><button type="button" data-who={p.name} onClick={() => { Snd.tap(); setName(p.name); }}>
              <i className="seal" aria-hidden="true">{Array.from(p.name)[0]}</i><span><b>{p.name}</b><span>{p.stance || p.description}</span></span>{p.events.length > 0 && <em>{p.events.length} 条</em>}
            </button></li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="people">
      <button type="button" className="link back" onClick={() => setName(null)}>回到人物清单</button>
      <h3 ref={head} tabIndex={-1}>{who.name}</h3>
      {who.description && <p>{who.description}</p>}
      {who.stance && <p className="stance"><b>已知立场</b>{who.stance}</p>}
      <h4>做过的事，说过的话</h4>
      {who.events.length ? (
        <ol className="deeds">
          {who.events.map((e, i) => {
            const body = <><small>{[e.scene, e.speech ? '原话' : ''].filter(Boolean).join('，')}</small><span className={e.speech ? 'said' : ''}>{e.text}</span></>;
            return <li key={`${i}:${e.id}`}>{locate.has(e.id) ? <button type="button" onClick={() => locate.goTo(e.id)}>{body}<u>看正文</u></button> : <div>{body}</div>}</li>;
          })}
        </ol>
      ) : <p className="sub">还没有记下什么。</p>}
    </div>
  );
}

/** 已经收到、但剧情还没放到的行 */
export const useHidden = (feed: { id: string }[], visible: { id: string }[]) => useMemo(() => {
  const seen = new Set(visible.map(l => l.id));
  return new Set(feed.filter(l => !seen.has(l.id)).map(l => l.id));
}, [feed, visible]);
