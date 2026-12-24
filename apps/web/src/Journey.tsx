import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { messageOf, post } from './api';
import type { Room } from './contract';
import { OwnList, Seal } from './HeroCards';
import { customOf, titleOf } from './heroRules';
import { HpBar, hpText, Party } from './party';
import type { DicePref } from './RoomPage';
import { vars } from './ui';
import { useHeroRules } from './useHeroes';

/** 新本的角色页：近况在前，数值在后 */
export function JourneyCard({ room, fast, setFast }: { room: Room } & DicePref) {
  const rules = useHeroRules(), { card, journey } = room;
  if (!card || !journey) return <p className="empty">你没有角色卡。</p>;
  const growth = Object.entries(room.growth ?? {}).filter(([, n]) => n);
  const skills = Object.entries(room.skills ?? {}).sort((a, b) => b[1] - a[1]);
  const strong = skills.filter(([k, v]) => v > (room.base[k] ?? 0)), rest = skills.filter(([k, v]) => v <= (room.base[k] ?? 0));
  const list = (rows: [string, number][]) => <dl className="sk">{rows.map(([k, v]) => <div key={k} style={vars({ '--v': Math.min(100, v) })}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
  return (
    <div className="cs jc">
      <div className="jc-top"><Seal name={card.name} /><div><b>{card.name}</b><span>{titleOf(card)}</span></div></div>
      <dl className="jc-bars">
        {room.hp !== undefined && <div><dt>生命</dt><dd>{hpText(room.hp, room.maxHp, room)}</dd><HpBar hp={room.hp} max={room.maxHp} label="生命" /></div>}
        {journey.qi !== undefined && <div className="qi"><dt>真气</dt><dd>{Math.max(0, journey.qi)}{journey.maxQi ? `/${journey.maxQi}` : ''}</dd><HpBar hp={journey.qi} max={journey.maxQi} label="真气" /></div>}
      </dl>
      {journey.goal && <div className="jc-goal on-phone"><b>{journey.chapter || '眼下的目标'}</b><p>{journey.goal}</p></div>}
      {journey.boost && <p className="gm-says">占得先机 · 下次检定有奖励骰</p>}
      {journey.ward && <p className="sub">{journey.ward === 'spent' ? '护心玉本局已经救过你一次。' : '护心玉可在战斗中抵挡一次致命伤。'}</p>}
      <h3>招式</h3>
      {journey.moves.length ? <ul className="jc-moves">{journey.moves.map((m, i) => <li key={`${i}:${m}`}>{m}</li>)}</ul> : <p className="sub">没有学过招式。</p>}
      {customOf(card).length > 0 && <><h3>自创</h3><OwnList list={customOf(card)} growth={room.growth} /></>}
      {journey.admission && <details><summary>主持的入场意见</summary><p className="gm-says">{journey.admission}</p></details>}
      <h3>行囊</h3>
      {room.inventory?.length ? <ul className="bag">{room.inventory.map((x, i) => <li key={`${i}:${x}`}>{x}</li>)}</ul> : <p className="sub">空着。</p>}
      {journey.memories.length > 0 && <><h3>见闻与交情</h3><ul className="jc-mem">{journey.memories.map((m, i) => <li key={`${i}:${m}`}>{m}</li>)}</ul></>}
      {growth.length > 0 && <><h3>成长</h3><dl className="grown">{growth.map(([k, n]) => <div key={k}><dt>{k}</dt><dd>{n > 0 ? `+${n}` : n}</dd></div>)}</dl></>}
      <h3>技能</h3>
      {list(strong)}
      {rest.length > 0 && <details><summary>其他技能</summary>{list(rest)}</details>}
      {room.luck !== undefined && <p className="sub luck">幸运 <b>{room.luck}</b></p>}
      {/* 属性名称以服务器规则表为准，没取到时不猜 */}
      {rules && <><h3>属性</h3><dl className="at">{rules.attributes.map((a, i) => <div key={a}><dt>{a}</dt><dd>{card.attr[i] ?? 0}</dd></div>)}</dl></>}
      {[['外貌', card.look], ['牵挂', card.bond], ['来历', card.bio]].map(([k, t]) => t?.trim() && <p className="jc-about" key={k}><b>{k}</b>{t}</p>)}
      {room.members.length > 1 && <div className="on-phone"><h3>队伍</h3><Party room={room} /></div>}
      <button type="button" className="link dice-pref" aria-pressed={!fast} onClick={() => setFast(!fast)}>{fast ? '打开骰子动画' : '关掉骰子动画，直接看结果'}</button>
    </div>
  );
}

/* ---------- 问主持 ---------- */
const ASK_MAX = 300;
/** 追问时带上最近三次问答，主持才知道「这个」指什么 */
const RECENT = 3, Q_MAX = 300, A_MAX = 1000;
const cut = (s: string, n: number) => Array.from(s).slice(0, n).join('');
const MORE = ['为什么用这个技能？', '还有别的办法吗？'];
const SAMPLES = ['我现在是什么处境？', '我有哪些招式能用？', '检定是怎么算的？'];

/** 问答只在自己这里，不进正文，也不占行动。放在游戏桌上保存，切页签不会丢 */
export function useAsk(code: string) {
  const [text, setText] = useState('');
  const [log, setLog] = useState<{ q: string; a: string }[]>([]);
  const [asking, setAsking] = useState('');
  const [error, setError] = useState('');
  const lock = useRef(false), alive = useRef(true), past = useRef(log);
  useEffect(() => { past.current = log; });
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const ask = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q || lock.current) return;
    lock.current = true; setAsking(q); setError('');
    try {
      const { answer } = await post<{ answer: string }>(`/rooms/${code}/ask`, { text: q, history: past.current.slice(-RECENT).map(x => ({ q: cut(x.q, Q_MAX), a: cut(x.a, A_MAX) })) });
      if (alive.current) { setLog(l => [...l, { q, a: answer }]); setText(t => (t.trim() === q ? '' : t)); }
    } catch (e) { if (alive.current) setError(messageOf(e)); }
    lock.current = false;
    if (alive.current) setAsking('');
  }, [code]);
  return { text, setText: (t: string) => setText(t.slice(0, ASK_MAX)), log, asking, error, ask };
}
export type Ask = ReturnType<typeof useAsk>;

export function AskTab({ desk }: { desk: Ask }) {
  const { text, setText, log, asking, error, ask } = desk;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [log.length, asking]);
  const send = (e: FormEvent) => { e.preventDefault(); void ask(text); };
  return (
    <>
      <div className="cl ask-log" ref={box} aria-live="polite">
        {!log.length && !asking && (
          <div className="ask-hello"><p>想弄清近况、能力或规则，就在这里问。只有你看得到，不占行动，故事也不会因此往前走。</p>
            {SAMPLES.map(s => <button type="button" className="chip" key={s} onClick={() => void ask(s)}>{s}</button>)}</div>
        )}
        {log.map((x, i) => <div className="qa" key={i}><p className="q">{x.q}</p><p>{x.a}</p></div>)}
        {asking && <div className="qa"><p className="q">{asking}</p><div className="busy"><i /><p>主持在想</p></div></div>}
        {log.length > 0 && !asking && <div className="row ask-more">{MORE.map(s => <button type="button" className="chip" key={s} onClick={() => void ask(s)}>{s}</button>)}</div>}
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      <form className="inl ask-form" onSubmit={send}>
        <input value={text} maxLength={ASK_MAX} aria-label="问主持" placeholder={log.length ? '接着问' : '问一句'} autoComplete="off" onChange={e => setText(e.target.value)} />
        <button className="btn sm" disabled={!!asking || !text.trim()}>问</button>
      </form>
    </>
  );
}
