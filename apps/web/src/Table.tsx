import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Badge } from './art';
import type { Choice, Member, Room } from './contract';
import { Feed } from './Feed';
import { goLibrary } from './nav';
import type { RoomProps } from './RoomPage';
import { ATTRS } from './rules';
import { Snd } from './sound';
import { STORIES } from './stories';
import { HoldButton, reducedMotion, vars } from './ui';
import type { Reveal } from './useReveal';

type Tab = 'card' | 'clue' | 'chat';
const label = (m: Member) => m.name || m.nick;

/* ---------- 左栏：场景、公共时钟、成员 ---------- */
function LeftPane({ room }: { room: Room }) {
  const s = STORIES[room.story], total = Math.max(0, Math.min(24, room.total)), used = total - Math.max(0, Math.min(total, room.left));
  const status = (m: Member) => (!m.online ? '离线' : room.phase !== 'play' || m.submitted === undefined ? '' : m.submitted ? '已交' : '未交');
  return (
    <aside className="tl">
      <div className="location"><small>{room.ai?'AI 主持':'剧本主持'} · {s.genre}</small><strong>{room.scene}</strong></div>
      <div className="clk">
        <b>{room.clock}</b><span>{s.clockLabel}</span>
        <div className="cells" role="img" aria-label={`共 ${total} 格，还剩 ${total - used} 格`}>{Array.from({ length: total }, (_, i) => <i key={i} className={i < used ? 'x' : ''} />)}</div>
      </div>
      <ul className="mem">
        {room.members.map(m => {
          const st = status(m), job = room.seats.find(x => x.id === m.seat)?.job;
          return (
            <li key={m.id} data-m={m.id} className={`${st === '已交' ? 'ok' : ''} ${m.online ? '' : 'off'} ${m.id === room.me ? 'me' : ''}`} title={label(m)}>
              {m.seat ? <Badge seat={m.seat} spot={s.spot} /> : <i className="nobody" />}
              <div><b>{label(m)}</b><span>{[m.id === room.me ? '你' : m.nick, job].filter(Boolean).join('，')}</span></div>
              {st && <em>{st}</em>}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

/* ---------- 右栏：角色、线索、聊天 ---------- */
function CardTab({ room }: { room: Room }) {
  const me = room.members.find(m => m.id === room.me), seat = room.seats.find(s => s.id === me?.seat);
  const card = room.card ?? seat?.card;
  if (!card || !seat) return <p className="empty">你没有角色卡，可以旁观。</p>;
  const skills = Object.entries(room.skills ?? {}).filter(([k, v]) => v > (room.base[k] ?? 0)).sort((a, b) => b[1] - a[1]);
  return (
    <div className="cs">
      <div className="ch2">
        <Badge seat={seat.id} spot={STORIES[room.story].spot} />
        <div><b>{card.name}</b><span>{seat.job}</span></div>
        {room.hp !== undefined && <div className="hp"><b>{room.hp}</b><span>生命</span></div>}
      </div>
      {room.luck !== undefined && <p className="sub luck">幸运 <b>{room.luck}</b></p>}
      <h3>技能</h3>
      <dl className="sk">{skills.map(([k, v]) => <div key={k} style={vars({ '--v': Math.min(100, v) })}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {seat.gear.length > 0 && <><h3>手边的东西</h3><p>{seat.gear.join('、')}</p></>}
      <h3>属性</h3>
      <dl className="at">{ATTRS.map((a, i) => <div key={a}><dt>{a}</dt><dd>{card.attr[i] ?? 0}</dd></div>)}</dl>
    </div>
  );
}

function ClueTab({ room, busy, command }: RoomProps) {
  const others = room.members.filter(m => m.id !== room.me);
  if (!room.clues.length) return <p className="empty">还没有线索。查设备、读记录、问人，都可能有收获。</p>;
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
/** 提交后，纸条飞到左侧自己的名字上 */
function flySlip(from: DOMRect | undefined, memberId: string, text: string) {
  const to = document.querySelector(`[data-m="${CSS.escape(memberId)}"]`)?.getBoundingClientRect();
  if (!from || !to || !to.width || reducedMotion()) return;
  const el = document.createElement('div');
  el.className = 'slip fly';
  el.style.cssText = `left:${from.left}px;top:${from.top}px;width:${Math.min(240, from.width)}px;height:${Math.min(80, from.height)}px`;
  const b = document.createElement('b');
  b.textContent = text;
  el.append(b);
  document.body.append(el);
  const dx = to.left + 10 - from.left, dy = to.top + 4 - from.top;
  const a = el.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 50}px) scale(.7) rotate(-7deg)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${dx}px,${dy}px) scale(.18) rotate(3deg)`, opacity: 0.5 },
  ], { duration: 520, easing: 'cubic-bezier(.4,0,.3,1)' });
  a.onfinish = a.oncancel = () => el.remove();
}

function Tally({ room }: { room: Room }) {
  const all = room.requiredCount ?? 0, n = room.submittedCount ?? 0;
  if (all < 2) return null;
  return <div className="tally" role="status">{Array.from({ length: all }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}<span>{n}/{all} 已交</span></div>;
}

function Busy({ children }: { children: ReactNode }) {
  return <div className="busy"><i /><p>{children}</p></div>;
}

function ActionForm({ room, busy, command, initial }: RoomProps & { initial: string }) {
  const [picked, setPicked] = useState<string | null>(() => room.choices.find(c => c.label.trim() === initial.trim())?.id ?? null);
  const [text, setText] = useState(initial);
  const [asking, setAsking] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const working = busy.has('submit');
  const choice = room.choices.find(c => c.id === picked);
  // 选了卡又没改字，就按选项提交；改过就只交文字
  const [more,setMore]=useState(false);
  const exact: Choice | undefined = choice && (!room.free || text.trim() === choice.label.trim()) ? choice : undefined;
  const ready = !!exact || (room.free && !!text.trim());
  const reset = () => { setPicked(null); setText(''); setAsking(false); };
  const pick = (c: Choice) => { Snd.tap(); setPicked(c.id); setText(c.label); setAsking(false); };

  const submit = async (confirmed: boolean) => {
    if (!ready || working) return;
    if (exact?.confirm && !confirmed) { setAsking(true); return; }
    const from = area.current?.querySelector('[aria-pressed=true], textarea')?.getBoundingClientRect(), words = exact?.label ?? text.trim();
    const ok = await command('submit', { round: room.round, ...(exact ? { choice: exact.id } : { text: text.trim() }), ...(confirmed ? { confirmed: true } : {}) });
    if (ok) { Snd.stamp(); flySlip(from, room.me, words); reset(); } else setAsking(false);
  };

  if (asking && exact) {
    return (
      <div className="ask">
        <p><b>{exact.label}</b>{exact.hint && <span>{exact.hint}</span>}</p>
        <p className="sub">这一步可能无法反悔，所以要按住一秒。</p>
        <div className="row">
          <HoldButton disabled={working} onDone={() => void submit(true)}>{working ? '正在提交' : '按住，确认'}</HoldButton>
          <button type="button" className="btn alt" disabled={working} onClick={() => setAsking(false)}>再想想</button>
        </div>
      </div>
    );
  }
  return (
    <div ref={area}>
      {room.choices.length > 0 && (
        <div className="slips">
          {room.choices.slice(0,more?undefined:4).map(c => <button type="button" key={c.id} className="slip" aria-pressed={exact?.id === c.id} disabled={working} onClick={() => pick(c)}><b>{c.label}</b>{c.hint && <span>{c.hint}</span>}</button>)}
        </div>
      )}
      {room.choices.length>4 && <button type="button" className="expand-options" aria-expanded={more} onClick={()=>setMore(!more)}>{more?'收起其他做法':'更多做法（'+(room.choices.length-4)+'）'}</button>}
      <form className="cmp" onSubmit={e => { e.preventDefault(); void submit(false); }}>
        {room.free
          ? <textarea value={text} maxLength={800} aria-label="你的行动" placeholder={room.choices.length ? '直接写行动或说话' : '写下你的话'} readOnly={working} onChange={e => setText(e.target.value)} />
          : <p className="sub">{exact ? '' : '先选一张'}</p>}
        <button className="btn" disabled={!ready || working}>{working ? '正在提交' : '提交行动'}</button>
      </form>
    </div>
  );
}

function Dock({ room, busy, command, telling, reveal, onRecap }: RoomProps & { telling: boolean; reveal: Reveal; onRecap: () => void }) {
  // 撤回后把刚才交的内容还给输入框
  const turn = `${room.round}:${!!room.privateTurn}`;
  const [taken, setTaken] = useState({ turn: '', text: '' });
  const head = (title: string, sub?: string) => <div className="dh"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div><Tally room={room} /></div>;
  if (telling) {
    return <div id="dock"><div className="busy"><i /><p>{reveal.current?.roll ? '骰子还没停' : '主持正在讲述'}</p><div className="grow" /><button type="button" className="link" onClick={reveal.skipAll}>直接看完</button></div></div>;
  }
  if (room.phase === 'end') {
    return (
      <div id="dock">
        <div className="dh"><div><h2>{room.ending || '这一局结束了'}</h2>{room.summary && <p>{room.summary}</p>}</div></div>
        <div className="row"><button type="button" className="btn" onClick={onRecap}>看复盘</button><button type="button" className="btn alt" onClick={goLibrary}>返回书架</button></div>
      </div>
    );
  }
  if (room.pending) {
    return (
      <div id="dock" className={room.privateTurn ? 'priv' : ''}>
        {head('行动已交', '收齐之前都能撤回修改。')}
        <div className="cmp sentc">
          <blockquote>{room.pending}</blockquote>
          <button type="button" className="btn alt" disabled={busy.has('withdraw')} onClick={() => { setTaken({ turn, text: room.pending ?? '' }); void command('withdraw', { round: room.round }); }}>撤回修改</button>
        </div>
        {room.waiting && <Busy>{room.waiting}</Busy>}
      </div>
    );
  }
  if (room.canAct) {
    return (
      <div id="dock" className={room.privateTurn ? 'priv' : ''}>
        {room.privateTurn ? <>{head('只有你看得到这一轮', '要不要告诉队友，由你决定。')}{room.prompt && <blockquote>{room.prompt}</blockquote>}</> : head(room.prompt || '你打算做什么？')}
        <ActionForm key={turn} room={room} busy={busy} command={command} initial={taken.turn === turn ? taken.text : ''} />
      </div>
    );
  }
  return <div id="dock">{head(room.waiting || '主持正在处理场景', '你可以查卡、翻记录、聊天。')}<div className="busy"><i /></div></div>;
}

/* ---------- 游戏桌 ---------- */
export function Table({ room, busy, command, reveal, onRecap }: RoomProps & { reveal: Reveal; onRecap: () => void }) {
  const solo = room.capacity === 1;
  const [tab, setTab] = useState<Tab>('card');
  const [pane, setPane] = useState<'feed' | 'info'>('feed');
  const [draft, setDraft] = useState({ text: '', to: '' });
  const props: RoomProps = { room, busy, command };

  /* 同一轮里别人的动静不能打断正在写的行动，只有进入新一轮才收起行动区 */
  const turn = `${room.phase}:${room.round}:${!!room.privateTurn}`;
  const [settled, setSettled] = useState(reveal.current ? '' : turn);
  if (!reveal.current && settled !== turn) setSettled(turn);
  const telling = !!reveal.current && settled !== turn;

  /* 聊天红点 */
  const lastChat = room.chat[room.chat.length - 1]?.id ?? '';
  const [read, setRead] = useState(lastChat);
  const wide = () => matchMedia('(min-width:1000px)').matches;
  const reading = tab === 'chat' && (pane === 'info' || wide());
  if (reading && read !== lastChat) setRead(lastChat);
  const unread = !reading && room.chat.slice(room.chat.findIndex(m => m.id === read) + 1).some(m => !m.mine);

  /* 停在底部时跟随新剧情，往上翻时不打扰 */
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const manual = useRef(0);
  const markScroll = () => {manual.current=performance.now()+550;};
  const [behind, setBehind] = useState(false);
  const toEnd = () => { const s = scroller.current; if (s) { s.scrollTop = s.scrollHeight; pinned.current = true; setBehind(false); } };
  useLayoutEffect(() => {
    const s = scroller.current, c = content.current;
    if (!s || !c) return;
    const follow = () => { if (pinned.current) s.scrollTop = s.scrollHeight; };
    follow();
    const ob = new ResizeObserver(follow);
    ob.observe(s); ob.observe(c);
    return () => ob.disconnect();
  }, []);
  const count = reveal.visible.length, before = useRef(count);
  useEffect(() => { if (count > before.current && !pinned.current) setBehind(true); before.current = count; }, [count]);
  useLayoutEffect(() => {
    const s = scroller.current;
    if (s && pinned.current) s.scrollTop = s.scrollHeight;
  }, [count, turn, telling, pane]);
  const onScroll = () => {
    const s = scroller.current;
    if (!s || !s.clientHeight) return;
    const near = s.scrollHeight - s.scrollTop - s.clientHeight < 60;
    if (near || performance.now()<manual.current) pinned.current=near;
    if (pinned.current) setBehind(false);
  };

  const tabs: [Tab, string][] = [['card', '角色'], ['clue', `线索 ${room.clues.length}`]];
  if (!solo) tabs.push(['chat', '聊天']);
  return (
    <div className="tb" data-pane={pane}>
      <LeftPane room={room} />
      <section className="tc">
        <div id="scroll" ref={scroller} onScroll={onScroll} onWheel={markScroll} onTouchMove={markScroll} onKeyDown={markScroll} onPointerDown={markScroll} tabIndex={0} aria-label="剧情">
          <div id="feed" ref={content} aria-live="polite" aria-relevant="additions">
            <Feed lines={reveal.visible} members={room.members} liveKey={reveal.currentKey} onRolled={reveal.next} />
          </div>
        </div>
        {behind && <button type="button" className="fresh" onClick={toEnd}>有新剧情，看最新</button>}
        <Dock {...props} telling={telling} reveal={reveal} onRecap={onRecap} />
      </section>
      <aside className="tr">
        <div className="tabs" role="tablist">{tabs.map(([k, t]) => <button type="button" role="tab" key={k} aria-selected={tab === k} className={k === 'chat' && unread ? 'new' : ''} onClick={() => setTab(k)}>{t}</button>)}</div>
        {tab === 'card' && <CardTab room={room} />}
        {tab === 'clue' && <ClueTab {...props} />}
        {tab === 'chat' && <ChatTab {...props} draft={draft} setDraft={setDraft} />}
      </aside>
      <nav className="tn" aria-label="切换面板">
        <button type="button" aria-pressed={pane === 'feed'} onClick={() => setPane('feed')}>剧情</button>
        <button type="button" aria-pressed={pane === 'info'} className={unread ? 'new' : ''} onClick={() => setPane('info')}>{solo ? '资料' : '资料与聊天'}</button>
      </nav>
    </div>
  );
}
