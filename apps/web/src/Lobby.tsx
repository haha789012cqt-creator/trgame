import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Badge } from './art';
import type { Card, Member, Seat } from './contract';
import { goLibrary } from './nav';
import type { RoomProps } from './RoomPage';
import {
  ATTRS, autofill, blankCard, checkCard, cleanCard, copyCard, CREDIT, finalOf, hpOf, intSkills, intTotal, occSkills, occTotal, sum, topSkills,
  type Base, type Pool,
} from './rules';
import { Snd } from './sound';
import { storyOf } from './stories';
import { vars } from './ui';

type Mode = 'preset' | 'tweak' | 'new';
const MODES: [Mode, string][] = [['preset', '直接用预设'], ['tweak', '改一改'], ['new', '自己建卡']];
const NAME_MAX = 8;
/** 单人剧本的主人公只有一张固定卡，只能改名 */
const isFixed = (seat: string) => seat === 'S';

async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 非 HTTPS 时没有剪贴板权限，换旧办法 */ }
  const t = document.createElement('textarea');
  t.value = text; t.style.cssText = 'position:fixed;opacity:0';
  document.body.append(t); t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  t.remove();
  return ok;
}

export function Invite({ code }: { code: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'manual'>('idle');
  const link = `${location.origin}${location.pathname}#/room/${code}`;
  useEffect(() => {
    if (state !== 'ok') return;
    const t = window.setTimeout(() => setState('idle'), 2000);
    return () => window.clearTimeout(t);
  }, [state]);
  return (
    <div className="inv">
      <span>房间码</span><b>{code}</b>
      <button type="button" className="btn alt sm" onClick={() => void copyText(link).then(ok => setState(ok ? 'ok' : 'manual'))}>{state === 'ok' ? '已复制' : '复制邀请链接'}</button>
      {state === 'manual' && <input readOnly value={link} aria-label="邀请链接" onFocus={e => e.target.select()} autoFocus />}
    </div>
  );
}

export function Chat({ room, busy, command }: RoomProps) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [room.chat.length]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (t && await command('chat', { text: t })) setText(now => (now.trim() === t ? '' : now));
  };
  return (
    <>
      <h3>房间聊天</h3>
      <div className="rchat" ref={box} aria-live="polite">
        {room.chat.length ? room.chat.map(m => <p key={m.id}><b>{m.who}</b>{m.text}</p>) : <p className="sub">还没有人说话。</p>}
      </div>
      <form className="inl" onSubmit={send}>
        <input value={text} maxLength={500} aria-label="房间聊天" placeholder="说点什么" autoComplete="off" onChange={e => setText(e.target.value)} />
        <button className="btn alt sm" disabled={busy.has('chat') || !text.trim()}>发送</button>
      </form>
    </>
  );
}

/** 开局人数以服务器给的下限为准，没给时按坐满算 */
export const minOf = (room: RoomProps['room']) => Math.min(room.capacity, Math.max(1, room.minPlayers ?? room.capacity));
const rangeOf = (room: RoomProps['room']) => (minOf(room) === room.capacity ? `需要 ${room.capacity} 人` : `${minOf(room)}～${room.capacity} 人都能开局`);

/** 满员未开局时的观战页：只有等候信息和成员 */
export function WaitingRoom({ room }: { room: RoomProps['room'] }) {
  return (
    <div className="waitroom">
      <p className="sub">房间 {room.code}</p>
      <h1>{storyOf(room.story).title}</h1>
      <p>这桌{room.members.length === room.capacity ? '已经坐满，' : ''}正在等开局。开局后，剧情会自动出现在这里。</p>
      <h2>成员 {room.members.length}/{room.capacity}</h2>
      <ul className="mem">
        {room.members.map(m => (
          <li key={m.id} className={m.online ? '' : 'off'}>
            {m.seat ? <Badge seat={m.seat} spot={storyOf(room.story).spot} /> : <i className="nobody" />}
            <div><b>{m.nick}{m.host && <small>房主</small>}</b><span>{[m.name, room.seats.find(s => s.id === m.seat)?.job, m.online ? '' : '离线'].filter(Boolean).join('，') || '还没选角色'}</span></div>
          </li>
        ))}
      </ul>
      <div className="busy"><i /><p>等待开局</p></div>
      <button type="button" className="btn alt" onClick={goLibrary}>返回书架</button>
    </div>
  );
}

export function Members({ room }: { room: RoomProps['room'] }) {
  const line = (m: Member) => {
    if (!m.online) return '离线';
    if (m.ready) return m.name || room.seats.find(s => s.id === m.seat)?.job || '';
    return room.journey ? '正在挑侠客' : '正在选席位';
  };
  return (
    <>
      <h3>成员 {room.members.length}/{room.capacity}</h3>
      {room.capacity > 1 && <p className="sub range">{rangeOf(room)}</p>}
      <ul className="mem">
        {room.members.map(m => (
          <li key={m.id} className={`${m.ready ? 'ok' : ''} ${m.online ? '' : 'off'}`}>
            {m.seat ? <Badge seat={m.seat} spot={storyOf(room.story).spot} /> : <i className="nobody" />}
            <div><b>{m.nick}{m.host && <small>房主</small>}{m.id === room.me && <small>你</small>}</b><span>{line(m)}</span></div>
            <em>{m.ready ? '已准备' : ''}</em>
          </li>
        ))}
      </ul>
      {room.members.length < room.capacity && <p className="sub">{room.members.length < minOf(room) ? `还差 ${minOf(room) - room.members.length} 人，把链接发给朋友。` : `人数够了，还可以再来 ${room.capacity - room.members.length} 人。开局后来的朋友只能观战。`}</p>}
    </>
  );
}

function PresetSheet({ seat, card, base, skills }: { seat: Seat; card: Card; base: Base; skills?: Record<string, number> }) {
  const top = skills ? Object.entries(skills).filter(([k, v]) => k !== CREDIT && v > (base[k] ?? 0)).sort((a, b) => b[1] - a[1]) : topSkills(base, card);
  return (
    <div className="pre">
      <div className="pf"><Badge seat={seat.id}  /><div><h2>{card.name.trim() || seat.card.name}</h2><p>{seat.desc}</p>{seat.gear.length > 0 && <p className="sub">手边有{seat.gear.join('、')}</p>}</div></div>
      <div className="big">{top.slice(0, 4).map(([k, v]) => <div key={k}><b>{v}</b><span>{k}</span></div>)}</div>
      <details>
        <summary>展开全部数值</summary>
        <div className="full">
          <dl>{ATTRS.map((a, i) => <div key={a}><dt>{a}</dt><dd>{card.attr[i] ?? 0}</dd></div>)}<div><dt>生命</dt><dd>{hpOf(card)}</dd></div></dl>
          <dl>{top.slice(4).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </div>
      </details>
    </div>
  );
}

function Step({ skill, pool, value, disabled, onChange }: { skill: string; pool: Pool; value: number; disabled: boolean; onChange: (n: number) => void }) {
  return (
    <span className="step">
      <button type="button" aria-label={`${skill}减 5`} disabled={disabled} onClick={() => onChange(Math.max(0, value - 5))}>−</button>
      <input
        value={value} inputMode="numeric" aria-label={`${skill}，${pool === 'occ' ? '职业' : '兴趣'}投入`} disabled={disabled}
        onFocus={e => e.target.select()} onChange={e => onChange(Math.min(99, Number(e.target.value.replace(/\D/g, '')) || 0))}
      />
      <button type="button" aria-label={`${skill}加 5`} disabled={disabled} onClick={() => onChange(Math.min(99, value + 5))}>+</button>
    </span>
  );
}

function Editor({ seat, card, base, locked, onChange }: { seat: Seat; card: Card; base: Base; locked: boolean; onChange: (c: Card) => void }) {
  const [swap, setSwap] = useState<number | null>(null);
  const occ = occSkills(seat), interest = new Set(intSkills(base));
  const rows = [...occ, ...Object.keys(base).filter(k => !occ.includes(k))];
  const invest = (pool: Pool, k: string, n: number) => { const c = copyCard(card); c[pool][k] = n; onChange(c); };
  const pick = (i: number) => {
    if (swap === null) { setSwap(i); return; }
    if (swap !== i) {
      const c = copyCard(card);
      c.attr = card.attr.map((v, n) => (n === i ? card.attr[swap] ?? v : n === swap ? card.attr[i] ?? v : v));
      onChange(c);
    }
    setSwap(null);
  };
  const pools: [string, Pool, number][] = [['职业点', 'occ', occTotal(seat.id, card)], ['兴趣点', 'int', intTotal(card)]];
  return (
    <div className="ed">
      <div className="el">
        <label>姓名<input value={card.name} maxLength={NAME_MAX} placeholder="角色叫什么" disabled={locked} onChange={e => onChange({ ...card, name: e.target.value })} /></label>
        <p className="sub">{seat.job}的设备不变：{seat.gear.join('、')}</p>
        <h3>属性</h3>
        <p className="sub">八个数字固定，点两项就能互换。</p>
        <div className="attrs">{ATTRS.map((a, i) => <button type="button" key={a} aria-pressed={swap === i} disabled={locked} onClick={() => pick(i)}><span>{a}</span><b>{card.attr[i] ?? 0}</b></button>)}</div>
        <p className="sub">生命上限 {hpOf(card)}</p>
      </div>
      <div className="er">
        <div className="pools">
          {pools.map(([label, k, all]) => {
            const used = sum(card[k]);
            return <div key={k} className={`pool ${k} ${used > all ? 'over' : ''}`}><span>{label}</span><b>{all - used}</b><i><u style={{ width: `${all ? Math.min(100, (used / all) * 100) : 0}%` }} /></i></div>;
          })}
        </div>
        <table>
          <thead><tr><th>技能</th><th>职业</th><th>兴趣</th><th className="vb" /><th>最终</th></tr></thead>
          <tbody>
            {rows.map(k => {
              const f = finalOf(base, card, k), o = card.occ[k] ?? 0, n = card.int[k] ?? 0;
              const bad = f > 80 || (k === CREDIT && (f < 10 || f > 40));
              return (
                <tr key={k} className={bad ? 'over' : ''}>
                  <th scope="row">{k}</th>
                  <td>{occ.includes(k) && <Step skill={k} pool="occ" value={o} disabled={locked} onChange={v => invest('occ', k, v)} />}</td>
                  <td>{interest.has(k) && <Step skill={k} pool="int" value={n} disabled={locked} onChange={v => invest('int', k, v)} />}</td>
                  <td className="vb"><i style={vars({ '--b': base[k] ?? 0, '--o': o, '--n': n })} /></td>
                  <td><b>{f}</b></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Lobby(props: RoomProps) {
  const { room, busy, command } = props;
  const { base, seats } = room;
  const me = room.members.find(m => m.id === room.me);
  const ready = !!me?.ready;
  const solo = room.capacity === 1;
  const [picked, setPicked] = useState<string | null>(me?.seat ?? (seats.length === 1 ? seats[0]?.id ?? null : null));
  // 刷新后沿用已经交给服务器的那张卡
  const [mode, setMode] = useState<Mode>(() => {
    const preset = seats.find(s => s.id === me?.seat)?.card;
    return room.card && me?.seat && !isFixed(me.seat) && JSON.stringify(cleanCard(room.card)) !== JSON.stringify(preset && cleanCard(preset)) ? 'tweak' : 'preset';
  });
  const [drafts, setDrafts] = useState<Record<string, Card>>(() => (room.card && me?.seat ? { [`${me.seat}:${isFixed(me.seat) ? 'preset' : 'tweak'}`]: copyCard(room.card) } : {}));

  const seatId = (ready && me?.seat) || picked;
  const seat = seats.find(s => s.id === seatId);
  const fixed = !!seat && isFixed(seat.id);
  const key = `${seatId}:${fixed ? 'preset' : mode}`;
  const fresh = (s: Seat) => (mode === 'new' && !fixed ? blankCard(s) : copyCard(s.card));
  const draft = seat ? (mode === 'preset' && !fixed ? copyCard(seat.card) : drafts[key] ?? fresh(seat)) : null;
  const card = ready && room.card ? room.card : draft;
  const update = (c: Card) => setDrafts(d => ({ ...d, [key]: c }));

  const holder = (id: string) => room.members.find(m => m.id !== room.me && m.ready && m.seat === id);
  const taken = seat && !ready ? holder(seat.id) : undefined;
  const errors = !seat || !draft ? [] : fixed ? (draft.name.trim() ? [] : ['给角色起个名字']) : checkCard(seat.id, base, draft);
  const readyCount = room.members.filter(m => m.ready).length;
  const present = room.members.length, lacking = Math.max(0, minOf(room) - present);
  const startable = lacking === 0 && readyCount === present;
  const working = busy.has('ready') || busy.has('unready') || busy.has('start') || busy.has('leave');

  const status = () => {
    if (ready) {
      if (lacking) return `${readyCount}/${present} 已准备，还差 ${lacking} 人才能开局`;
      if (!startable) return `${readyCount}/${present} 已准备，等朋友选好就能开局`;
      return me?.host ? (present < room.capacity ? `${present} 人已就位，现在就能开局` : '可以开局了') : '都准备好了，等房主开局';
    }
    if (!seat || !draft) return '先选一个席位';
    if (taken) return <span className="err">{taken.nick}选走了这个席位，换一个吧</span>;
    if (errors[0]) return <span className="err">{errors[0]}</span>;
    const spare = fixed ? 0 : occTotal(seat.id, draft) - sum(draft.occ) + intTotal(draft) - sum(draft.int);
    return spare > 0 ? `还有 ${spare} 点没用，也可以直接准备` : fixed ? `${draft.name.trim()}，可以坐下了` : `${draft.name.trim()}，配点已核对`;
  };

  return (
    <>
      <div className="room">
        <aside className="rl">
          <h2>{storyOf(room.story).title}</h2>
          <Invite code={room.code} />
          <Members room={room} />
          {solo ? <div className="grow" /> : <Chat {...props} />}
          <button type="button" className="link leave" disabled={working} onClick={() => void command('leave').then(ok => { if (ok) goLibrary(); })}>离开房间</button>
        </aside>
        <section className="rmain">
          <div className="rhead">
            <h1>{solo ? '这一局，你是' : '你想坐哪个席位？'}</h1>
            <p className="sub">{solo ? '主人公的能力固定，名字可以换成你喜欢的。' : '设备和权限跟着席位走。看卡不会占座，点「使用并准备」才算选定。'}</p>
          </div>
          {!solo && (
            <div className="seats">
              {seats.map(s => {
                const by = holder(s.id);
                return (
                  <button type="button" key={s.id} className="seat" aria-pressed={seatId === s.id} disabled={!!by || (ready && seatId !== s.id)} onClick={() => { Snd.tap(); setPicked(s.id); }}>
                    <Badge seat={s.id} /><span><b>{s.job}</b>{by ? `${by.nick}已选` : s.desc}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div id="sheet">
            {!seat || !card ? <p className="empty">点开一个席位，看它能做什么。</p> : (
              <>
                {fixed ? (
                  <div className="shh"><label className="fld wide">主人公的名字<input value={card.name} maxLength={NAME_MAX} disabled={ready} onChange={e => update({ ...card, name: e.target.value })} /></label></div>
                ) : (
                  <div className="shh">
                    <div className="seg" role="group" aria-label="建卡方式">{MODES.map(([k, t]) => <button type="button" key={k} aria-pressed={mode === k} disabled={ready} onClick={() => setMode(k)}>{t}</button>)}</div>
                    {mode !== 'preset' && !ready && (
                      <>
                        <button type="button" className="btn alt sm" onClick={() => update(autofill(seat, base, card))}>自动补齐点数</button>
                        <button type="button" className="link" onClick={() => update(fresh(seat))}>{mode === 'new' ? '清空重来' : '恢复预设'}</button>
                      </>
                    )}
                  </div>
                )}
                {fixed || mode === 'preset'
                  ? <PresetSheet seat={seat} card={card} base={base} skills={fixed || ready ? room.skills : undefined} />
                  : <Editor key={key} seat={seat} card={card} base={base} locked={ready} onChange={update} />}
              </>
            )}
          </div>
        </section>
      </div>
      <div className="rbar">
        <p role="status">{status()}</p>
        {ready ? (
          <>
            <button type="button" className="btn alt" disabled={working} onClick={() => void command('unready')}>取消准备</button>
            {me?.host && <button type="button" className="btn" disabled={working || !startable} onClick={() => void command('start')}>{busy.has('start') ? '正在开局' : '开局'}</button>}
          </>
        ) : (
          <button
            type="button" className="btn" disabled={working || !seat || !!taken || errors.length > 0}
            onClick={() => { if (seat && draft) void command('ready', { seat: seat.id, card: cleanCard(draft) }).then(ok => { if (ok) Snd.stamp(); }); }}
          >使用并准备</button>
        )}
      </div>
    </>
  );
}
