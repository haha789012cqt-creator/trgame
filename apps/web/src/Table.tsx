import { useCallback, useLayoutEffect, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ActionForm, aimOf, BLANK, Busy, stanceOf, type Draft } from './Action';
import { Badge } from './art';
import type { Member, Room } from './contract';
import { Feed } from './Feed';
import { canReply, FlowDock } from './Flow';
import { AskTab, JourneyCard, useAsk } from './Journey';
import { goLibrary } from './nav';
import { MapTab, PeopleTab, unveil, useHidden, type Locate } from './Notes';
import { BattleBar, HpBar, hpText, nameOf as label, Party } from './party';
import type { DicePref, RoomProps } from './RoomPage';
import { ATTRS } from './rules';
import { Snd } from './sound';
import { isFlow, storyOf } from './stories';
import { reducedMotion, useWide, vars } from './ui';
import type { Reveal } from './useReveal';
import type { Refusal } from './useRoom';

type Tab = 'card' | 'clue' | 'map' | 'people' | 'chat' | 'ask';

/* ---------- 左栏：场景、公共时钟、成员 ---------- */
function LeftPane({ room }: { room: Room }) {
  const s = storyOf(room.story), total = Math.max(0, room.total), used = total - Math.max(0, Math.min(total, room.left));
  const flow = room.phase === 'play' ? room.flow : undefined, mine = room.members.find(m => m.id === room.me);
  const flowing = !!flow || isFlow(room.story), motive = flowing && room.seats.find(x => x.id === mine?.seat);
  const status = (m: Member) => (!m.online ? '离线' : flow ? (flow.heldBy.includes(m.id) ? '举手' : '') : room.spectator || room.phase !== 'play' || m.submitted === undefined ? '' : m.submitted ? '已交' : '未交');
  return (
    <aside className="tl">
      <div className="location"><small>{room.journey?.chapter || `${room.ai ? 'AI 主持' : '剧本主持'} · ${s.genre}`}</small><strong>{room.scene}</strong></div>
      {flowing ? (
        <>
          <div className="clk now"><b>{room.scene}</b></div>
          {room.journey ? room.journey.goal && <div className="motive"><b>眼下的目标</b><p>{room.journey.goal}</p></div> : motive && mine && <div className="motive"><b>{label(mine)}</b><p>{motive.desc}</p></div>}
        </>
      ) : (
        <div className="clk">
          <b>{room.clock}</b><span>{s.clockLabel}</span>
          {total > 12 ? <progress aria-label="剩余轮次" value={room.left} max={total}/> : total > 0 && <div className="cells" role="img" aria-label={`共 ${total} 格，还剩 ${total - used} 格`}>{Array.from({ length: total }, (_, i) => <i key={i} className={i < used ? 'x' : ''} />)}</div>}
        </div>
      )}
      <ul className="mem">
        {room.members.map(m => {
          const st = status(m), job = room.seats.find(x => x.id === m.seat)?.job;
          return (
            <li key={m.id} data-m={m.id} className={`${st === '已交' || st === '举手' ? 'ok' : ''} ${m.online ? '' : 'off'} ${m.id === room.me ? 'me' : ''}`} title={label(m)}>
              {m.seat ? <Badge seat={m.seat} spot={s.spot} /> : <i className="nobody" />}
              <div><b>{label(m)}</b><span>{[m.id === room.me ? '你' : m.nick, job].filter(Boolean).join('，')}</span>{m.hp !== undefined && <span className="hpn">生命 {hpText(m.hp, m.maxHp, room)}</span>}</div>
              {st && <em>{st}</em>}
              <HpBar hp={m.hp} max={m.maxHp} label={`${label(m)}生命`} />
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

/* ---------- 右栏：角色、线索、聊天 ---------- */
/** 成长里既有技能也有计数，技能写成增量 */
const growthText = (room: Room, k: string, v: number) => (k in room.base || k in (room.skills ?? {})) && v > 0 ? `+${v}` : String(v);

function CardTab({ room, fast, setFast }: { room: Room } & DicePref) {
  const me = room.members.find(m => m.id === room.me), seat = room.seats.find(s => s.id === me?.seat);
  const card = room.card ?? seat?.card;
  if (!card || !seat) return <p className="empty">你没有角色卡。</p>;
  const growth = Object.entries(room.growth ?? {});
  const skills = Object.entries(room.skills ?? {}).filter(([k, v]) => v > (room.base[k] ?? 0)).sort((a, b) => b[1] - a[1]);
  return (
    <div className="cs">
      <div className="ch2">
        <Badge seat={seat.id} spot={storyOf(room.story).spot} />
        <div><b>{card.name}</b><span>{seat.job}</span></div>
        {room.hp !== undefined && <div className="hp"><b>{Math.max(0, room.hp)}{room.maxHp ? <small>/{room.maxHp}</small> : null}</b><span>生命</span></div>}
      </div>
      <HpBar hp={room.hp} max={room.maxHp} label="生命" />
      {isFlow(room.story) && seat.desc && <p className="on-phone why">{seat.desc}</p>}
      {room.luck !== undefined && <p className="sub luck">幸运 <b>{room.luck}</b></p>}
      {room.inventory && <><h3>背包</h3>{room.inventory.length ? <ul className="bag">{room.inventory.map((x, i) => <li key={`${i}:${x}`}>{x}</li>)}</ul> : <p className="sub">还是空的。</p>}</>}
      {growth.length > 0 && <><h3>成长</h3><dl className="grown">{growth.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{growthText(room, k, v)}</dd></div>)}</dl></>}
      <h3>技能</h3>
      <dl className="sk">{skills.map(([k, v]) => <div key={k} style={vars({ '--v': Math.min(100, v) })}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {seat.gear.length > 0 && <><h3>手边的东西</h3><p>{seat.gear.join('、')}</p></>}
      <h3>属性</h3>
      <dl className="at">{ATTRS.map((a, i) => <div key={a}><dt>{a}</dt><dd>{card.attr[i] ?? 0}</dd></div>)}</dl>
      {room.members.length > 1 && <div className="on-phone"><h3>队伍</h3><Party room={room} /></div>}
      <button type="button" className="link dice-pref" aria-pressed={!fast} onClick={() => setFast(!fast)}>{fast ? '打开骰子动画' : '关掉骰子动画，直接看结果'}</button>
    </div>
  );
}

function ClueTab({ room, busy, command }: RoomProps) {
  const others = room.members.filter(m => m.id !== room.me);
  if (!room.clues.length) return <p className="empty">还没有线索。{room.journey ? '多看、多问，都可能有收获。' : '查设备、读记录、问人，都可能有收获。'}</p>;
  const share = (clue: string, to: string) => void command('share', { clue, to }).then(ok => { if (ok) Snd.tap(); });
  return (
    <>
      {room.clues.map(c => (
        <div className="clue" key={c.id}>
          <p>{c.text}</p>
          {others.length > 0 && (c.shared ? <p className="sub">全队都知道了</p> : room.phase === 'play' && (
            <div className="row">
              <span className="sub">转告</span>
              {others.map(m => <button type="button" key={m.id} className="chip" disabled={busy.has('share')} onClick={() => share(c.id, m.id)}>{label(m)}</button>)}
              {others.length > 1 && <button type="button" className="chip" disabled={busy.has('share')} onClick={() => share(c.id, 'all')}>所有人</button>}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}

function ChatTab({ room, busy, command, draft, setDraft }: RoomProps & { draft: { text: string; to: string }; setDraft: (d: { text: string; to: string }) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const others = room.members.filter(m => m.id !== room.me);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [room.chat.length]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.text.trim();
    if (text && await command('chat', { text, ...(draft.to ? { to: draft.to } : {}) })) setDraft({ ...draft, text: '' });
  };
  const tag = (m: Room['chat'][number]) => {
    if (!m.to) return null;
    const to = room.members.find(x => x.id === m.to);
    return <small>{m.mine && to ? `私聊给${label(to)}` : '私聊'}</small>;
  };
  return (
    <>
      <div className="cl" ref={box} aria-live="polite">
        {room.chat.length ? room.chat.map(m => <p key={m.id}><b>{m.who}</b>{tag(m)}{m.text}</p>) : <p className="empty">在这里商量。聊天不算交行动。</p>}
      </div>
      <form id="chatf" onSubmit={send}>
        <select aria-label="发给谁" value={draft.to} onChange={e => setDraft({ ...draft, to: e.target.value })}>
          <option value="">所有人</option>
          {others.map(m => <option key={m.id} value={m.id}>只给{label(m)}</option>)}
        </select>
        <div className="inl">
          <input value={draft.text} maxLength={500} aria-label="聊天内容" placeholder="说点什么" autoComplete="off" readOnly={busy.has('chat')} onChange={e => setDraft({ ...draft, text: e.target.value })} />
          <button className="btn alt sm" disabled={busy.has('chat') || !draft.text.trim()}>发送</button>
        </div>
      </form>
    </>
  );
}

/* ---------- 底部行动区 ---------- */
function Tally({ room }: { room: Room }) {
  const all = room.requiredCount ?? 0, n = room.submittedCount ?? 0;
  if (all < 2) return null;
  return <div className="tally" role="status">{Array.from({ length: all }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}<span>{n}/{all} 已交</span></div>;
}

interface DockProps extends RoomProps {
  telling: boolean; reveal: Reveal; onRecap: () => void;
  draft: Draft; setDraft: (d: Draft) => void;
  /** 手机上默认收成一条，点开才占地方；桌面始终展开 */
  slim: boolean; open: boolean; setOpen: (open: boolean) => void;
}

function Dock({ room, busy, command, telling, reveal, onRecap, draft, setDraft, slim, open, setOpen }: DockProps) {
  const fold = slim && <button type="button" className="fold" onPointerDown={e=>e.preventDefault()} onClick={() => setOpen(false)}>收起，继续读</button>;
  const head = (title: string, sub?: string) => <div className="dh"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div><div className="dh-side"><Tally room={room} />{fold}</div></div>;
  const line = (text: string) => <div id="dock" className="slim"><Busy>{text}</Busy></div>;

  if (telling) {
    return <div id="dock" className={slim ? 'slim' : ''}><div className="busy"><i /><p>{reveal.current?.roll || reveal.current?.damage ? '骰子还没停' : '主持正在讲述'}</p><div className="grow" /><button type="button" className="link" onClick={reveal.skipAll}>直接看完</button></div></div>;
  }

  /* 收起时表单仍然挂着，只是藏起来 */
  const shell = (cta: string, body: ReactNode, priv = false) => {
    const closed = slim && !open, all = room.requiredCount ?? 0;
    return (
      <div id="dock" className={`${priv ? 'priv' : ''} ${closed ? 'slim' : ''}`}>
        {closed && (
          <button type="button" className="unfold" aria-expanded={false} onClick={() => setOpen(true)}>
            <b>{cta}</b>{room.phase === 'play' && !room.spectator && all > 1 && <span>{room.submittedCount ?? 0}/{all} 已交</span>}
          </button>
        )}
        <div hidden={closed}>{body}</div>
      </div>
    );
  };

  if (room.phase === 'end') {
    return shell('查看结局', (
      <>
        <div className="dh"><div><h2>{room.ending || '这一局结束了'}</h2>{room.summary && <p>{room.summary}</p>}</div>{fold && <div className="dh-side">{fold}</div>}</div>
        <div className="row"><button type="button" className="btn" onClick={onRecap}>{room.spectator ? '看公开记录' : '看复盘'}</button><button type="button" className="btn alt" onClick={goLibrary}>返回书架</button></div>
      </>
    ));
  }
  if (room.spectator) return line('玩家正在行动，新剧情会自动出现');
  if (room.pending) {
    const pending = room.pending;
    const takeBack = () => {
      const label = pending.trim();
      setDraft({ picked: room.choices.find(c => c.label.trim() === label)?.id ?? null, text: pending, ...stanceOf(room) });
      void command('withdraw', { round: room.round }).then(ok => { if (ok) setOpen(true); });
    };
    return shell('行动已交，查看', (
      <>
        {head('行动已交', '收齐之前都能撤回修改。')}
        <div className="cmp sentc">
          <blockquote>{pending}</blockquote>
          <button type="button" className="btn alt" disabled={busy.has('withdraw')} onClick={takeBack}>撤回修改</button>
        </div>
        {room.waiting && <Busy>{room.waiting}</Busy>}
      </>
    ), room.privateTurn);
  }
  if (room.canAct) {
    return shell(draft.text.trim() ? '查看行动，草稿还在' : '查看行动', (
      <>
        {room.privateTurn ? <>{head('只有你看得到这一轮', '要不要告诉队友，由你决定。')}{room.prompt && <blockquote>{room.prompt}</blockquote>}</> : head(room.prompt || '你打算做什么？')}
        <ActionForm key={`${room.round}:${!!room.privateTurn}`} room={room} busy={busy} command={command} draft={draft} setDraft={setDraft} onSent={() => setOpen(false)} />
      </>
    ), room.privateTurn);
  }
  if (slim) return line(room.waiting || '主持正在处理场景');
  return <div id="dock">{head(room.waiting || '主持正在处理场景', '你可以查卡、翻记录、聊天。')}<div className="busy"><i /></div></div>;
}

/* ---------- 游戏桌 ---------- */
/** 离底部这么近就算读到了末尾 */
const NEAR = 60;

export function Table({ room: latest, busy, command, reveal, onRecap, fast, setFast, refusal, forgive }: RoomProps & DicePref & { reveal: Reveal; onRecap: () => void; refusal: Refusal | null; forgive: () => void }) {
  const watching = !!latest.spectator, wide = useWide();
  const [tab, setTab] = useState<Tab>('card');
  const [pane, setPane] = useState<'feed' | 'info'>('feed');
  const [chatDraft, setChatDraft] = useState({ text: '', to: '' });
  const asks = useAsk(latest.code);

  /* 剧情和骰子还没放完时，血量、背包、战况停在上一刻，免得先剧透结果 */
  const [calm, setCalm] = useState(latest);
  if (!reveal.current && calm !== latest) setCalm(latest);
  const past = reveal.current ? calm : latest;
  const room: Room = past === latest ? latest : {
    ...latest, scene:past.scene, clock:past.clock, battle: past.battle, hp: past.hp, maxHp: past.maxHp, inventory: past.inventory, growth: past.growth, journey: past.journey,
    members: latest.members.map(m => { const old = past.members.find(x => x.id === m.id); return old ? { ...m, hp: old.hp, maxHp: old.maxHp } : m; }),
  };
  const solo = room.capacity === 1 || room.members.length === 1;
  const props: RoomProps = { room, busy, command };

  /* 同一轮里别人的动静不能打断正在写的行动，只有进入新一轮才收起行动区 */
  const flow = room.phase === 'play' ? room.flow : undefined;
  /* 连续剧本没有轮次，用场景版本区分。正文读完、真正走到抉择，才露出问题 */
  const turn = flow ? `flow:${flow.revision}:${!!room.privateTurn}` : `${room.phase}:${room.round}:${!!room.privateTurn}`;
  const arrived = !reveal.current && (!flow || flow.mode === 'decision');
  const [settled, setSettled] = useState(arrived ? turn : '');
  if (arrived && settled !== turn) setSettled(turn);
  const telling = !!reveal.current && settled !== turn;

  /* 展开状态和草稿都记着属于哪一轮，换轮自然折起、清空 */
  const [openTurn, setOpenTurn] = useState('');
  const [action, setAction] = useState({ turn: '', draft: BLANK });
  const draft = action.turn === turn ? action.draft : BLANK;

  /* 可以回应的正文：本场已经显示出来的公开叙述和台词 */
  const fromId = flow?.fromId;
  const lines = useMemo(() => (fromId === undefined || watching ? [] : reveal.visible.filter(canReply(latest.members, fromId))), [reveal.visible, latest.members, fromId, watching]);
  const [target, setTarget] = useState('');
  const aimed = lines.some(l => l.id === target) ? target : '';
  const raised = !!flow?.handId;
  const bound = flow?.heldBy.length ? flow.anchorEventId : undefined;
  const reply = useMemo(() => {
    if (!lines.length) return undefined;
    const ids = new Set(lines.map(l => l.id));
    return { ids, on: raised ? bound : aimed || bound, pick: (id: string) => {
      if (raised || busy.has('raiseHand')) return;
      setTarget(t => t === id ? '' : id);
      if (flow?.canRaise && room.journey) void command('raiseHand', {sceneRevision: flow.revision, anchorEventId: id});
    } };
  }, [lines, bound, aimed, raised, busy, command, flow, room.journey]);

  /* 聊天红点 */
  const lastChat = room.chat[room.chat.length - 1]?.id ?? '';
  const [read, setRead] = useState(lastChat);
  const reading = tab === 'chat' && (pane === 'info' || wide);
  if (reading && read !== lastChat) setRead(lastChat);
  const unread = !watching && !reading && room.chat.slice(room.chat.findIndex(m => m.id === read) + 1).some(m => !m.mine);

  /* 跟随新剧情，但最多把本轮第一行顶到最上面，没读过的正文不会被滚走。
     轮到自己之后，同一轮补充的内容不再滚动，只给提示。 */
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLElement>(null);
  const pinned = useRef(true);
  const manual = useRef(0);
  const markScroll = () => { manual.current = performance.now() + 550; };
  const [behind, setBehind] = useState(false);
  const count = reveal.visible.length;
  const before = useRef(reveal.current && !reveal.myRoll ? count - 1 : count);
  const anchor = useRef<Element | null>(null);
  const anchorTurn = useRef(reveal.current ? '' : turn);
  const wasTelling = useRef(telling);

  const anchorTop = () => {
    const s = scroller.current, a = anchor.current;
    return s && a ? a.getBoundingClientRect().top - s.getBoundingClientRect().top + s.scrollTop - 12 : Infinity;
  };
  const follow = useCallback((added: boolean) => {
    const s = scroller.current;
    if (!s || !s.clientHeight) return;
    const end = s.scrollHeight - s.clientHeight;
    let capped = false;
    if (pinned.current) {
      const target = Math.min(end, anchorTop());
      if (target > s.scrollTop) s.scrollTop = target;
      capped = end - s.scrollTop >= NEAR;
    }
    pinned.current = end - s.scrollTop < NEAR;
    if (pinned.current) setBehind(false); else if (added || capped) setBehind(true);
  }, []);
  useLayoutEffect(() => {
    const s = scroller.current, c = content.current;
    if (!s || !c) return;
    const ob = new ResizeObserver(() => follow(false));
    ob.observe(s); ob.observe(c);
    return () => ob.disconnect();
  }, [follow]);
  useLayoutEffect(() => {
    const first = content.current?.children[before.current], added = count > before.current, story = telling || wasTelling.current;
    before.current = count;
    wasTelling.current = telling;
    if (flow) {
      // 新段落各自顶多滚到开头。正在写字、举着手或面对抉择时不动
      if (added) {
        anchor.current = first ?? null;
        const el = document.activeElement;
        if (flow.handId || (room.canAct && !telling) || (el instanceof HTMLTextAreaElement && column.current?.contains(el))) pinned.current = false;
      }
    } else if (added && story && anchorTurn.current !== turn) { anchorTurn.current = turn; anchor.current = first ?? null; }
    else if (added && !story && room.canAct) pinned.current = false;
    follow(added);
  }, [count, turn, telling, pane, room.canAct, !!flow, flow?.handId, follow]);
  const onScroll = () => {
    const s = scroller.current;
    if (!s || !s.clientHeight) return;
    const near = s.scrollHeight - s.scrollTop - s.clientHeight < NEAR;
    if (near || performance.now() < manual.current) pinned.current = near;
    if (pinned.current) setBehind(false);
  };
  /* 本轮开头还在下面就先跳到开头，否则往下翻一屏 */
  const readOn = () => {
    const s = scroller.current;
    if (!s) return;
    const top = anchorTop(), fresh = Number.isFinite(top) && top > s.scrollTop + s.clientHeight;
    s.scrollTo({ top: fresh ? top : s.scrollTop + s.clientHeight - 56, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };

  /* 自己的话说出去了，回到最新的地方听回应 */
  const said = () => { setTarget(''); pinned.current = true; anchor.current = null; follow(false); };

  /* 从地图和记事本跳回正文：切到剧情，滚到那一行，标亮一会儿 */
  const [found, setFound] = useState<{ id: string } | null>(null);
  const locate: Locate = {
    has: id => reveal.visible.some(l => l.id === id),
    goTo: id => { pinned.current = false; markScroll(); setPane('feed'); setFound({ id }); },
  };
  useLayoutEffect(() => {
    const s = scroller.current, i = found ? reveal.visible.findIndex(l => l.id === found.id) : -1, el = content.current?.children[i];
    if (!found || !s || !(el instanceof HTMLElement)) return;
    pinned.current = false;
    s.scrollTop += el.getBoundingClientRect().top - s.getBoundingClientRect().top - Math.min(72, s.clientHeight / 5);
    if (s.scrollHeight - s.clientHeight - s.scrollTop >= NEAR) setBehind(true);
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
    const t = window.setTimeout(() => setFound(f => (f === found ? null : f)), 3200);
    return () => window.clearTimeout(t);
    // 只在点了定位时滚一次，之后来新剧情不再拉回去
  }, [found]);

  /* 地图和记事本只有入座的本人才有，正文没放到的内容先不出现 */
  const hidden = useHidden(latest.feed, reveal.visible);
  const notes = useMemo(() => (room.journey && !watching ? unveil(room.journey, hidden) : { atlas: [], people: [] }), [room.journey, watching, hidden]);
  const tabs: [Tab, string][] = [['card', '角色'], ['clue', `线索 ${room.clues.length}`]];
  if (notes.atlas.length) tabs.push(['map', '地图']);
  if (notes.people.length) tabs.push(['people', '记事本']);
  if (!solo) tabs.push(['chat', '聊天']);
  /* 问主持只给入座的人，开局后随时能用，不碰行动区 */
  const canAsk = !!latest.journey && !watching && latest.phase === 'play';
  if (canAsk) tabs.push(['ask', '问主持']);
  if (!tabs.some(([k]) => k === tab)) setTab('card');
  const openAsk = (text: string) => { if (text) asks.setText(text); setTab('ask'); setPane('info'); };
  return (
    <div className={`tb ${watching ? 'watch' : ''}`} data-pane={pane}>
      <LeftPane room={room} />
      <section className="tc" ref={column}>
        {room.battle && room.journey && !watching && <div className="battle-self">
          <span>生命 {room.hp}/{room.maxHp}</span>
          <span>真气 {room.journey.qi}/{room.journey.maxQi}</span>
          {room.journey.ward && <span>护心玉{room.journey.ward === 'spent' ? '已碎' : '可用'}</span>}
        </div>}
        {room.battle && <BattleBar battle={room.battle} aim={room.canAct && !watching ? aimOf(room, draft) : undefined} />}
        <div id="scroll" ref={scroller} onScroll={onScroll} onWheel={markScroll} onTouchMove={markScroll} onKeyDown={markScroll} onPointerDown={markScroll} tabIndex={0} aria-label="剧情">
          <div id="feed" ref={content} aria-live="polite" aria-relevant="additions">
            <Feed lines={reveal.visible} members={room.members} liveKey={reveal.currentKey} onRolled={reveal.next} reply={reply} found={found?.id} />
          </div>
        </div>
        {behind && <button type="button" className="fresh" onClick={readOn}>下面还有，接着读</button>}
        {flow ? !watching && (
          <FlowDock
            {...props} flow={flow} telling={telling} turn={turn}
            draft={draft} setDraft={d => setAction({ turn, draft: d })}
            slim={!wide} open={openTurn === turn} setOpen={o => setOpenTurn(o ? turn : '')}
            lines={lines} target={aimed} setTarget={setTarget} onSaid={said}
            refusal={refusal} forgive={forgive} onAsk={canAsk ? openAsk : undefined}
            onSkip={latest.feed.length - reveal.visible.length > 1 ? reveal.skipAll : undefined}
          />
        ) : (
          <Dock
            {...props} telling={telling} reveal={reveal} onRecap={onRecap}
            draft={draft} setDraft={d => setAction({ turn, draft: d })}
            slim={!wide} open={openTurn === turn} setOpen={o => setOpenTurn(o ? turn : '')}
          />
        )}
      </section>
      <aside className="tr">
        {watching ? <><h2>角色</h2><Party room={room} /></> : (
          <>
            <div className={`tabs ${tabs.length > 4 ? 'lots' : tabs.length > 3 ? 'many' : ''}`} role="tablist">{tabs.map(([k, t]) => <button type="button" role="tab" key={k} aria-selected={tab === k} className={k === 'chat' && unread ? 'new' : ''} onClick={() => setTab(k)}>{t}</button>)}</div>
            {tab === 'card' && (room.journey ? <JourneyCard room={room} fast={fast} setFast={setFast} /> : <CardTab room={room} fast={fast} setFast={setFast} />)}
            {tab === 'clue' && <ClueTab {...props} />}
            {tab === 'map' && <MapTab seals={room.journey?.seals} places={notes.atlas} locate={locate} />}
            {tab === 'people' && <PeopleTab people={notes.people} locate={locate} />}
            {tab === 'ask' && canAsk && <AskTab desk={asks} />}
            {tab === 'chat' && <ChatTab {...props} draft={chatDraft} setDraft={setChatDraft} />}
          </>
        )}
      </aside>
      <nav className="tn" aria-label="切换面板">
        <button type="button" aria-pressed={pane === 'feed'} onClick={() => setPane('feed')}>剧情</button>
        <button type="button" aria-pressed={pane === 'info' && tab !== 'ask'} className={unread ? 'new' : ''} onClick={() => { if (tab === 'ask') setTab('card'); setPane('info'); }}>{watching ? '角色' : solo ? '资料' : '资料与聊天'}</button>
        {canAsk && <button type="button" aria-pressed={pane === 'info' && tab === 'ask'} onClick={() => openAsk('')}>问主持</button>}
      </nav>
    </div>
  );
}
