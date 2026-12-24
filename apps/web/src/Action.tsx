import { useRef, useState, type ReactNode } from 'react';
import type { Choice } from './contract';
import type { RoomProps } from './RoomPage';
import { Snd } from './sound';
import { HoldButton, reducedMotion } from './ui';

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

export function Busy({ children }: { children: ReactNode }) {
  return <div className="busy"><i /><p>{children}</p></div>;
}

/** 草稿放在游戏桌上保存：收起行动区、切到资料页、别人提交，都不会清掉 */
export interface Draft { picked: string | null; text: string }
export const BLANK: Draft = { picked: null, text: '' };

interface FormProps extends RoomProps {
  draft: Draft; setDraft: (d: Draft) => void; onSent: () => void;
  /** 连续剧本：先给输入框，现成的做法收在「需要提示」里 */
  tucked?: boolean;
  /** 有同伴正在说话，暂时不能提交。写着的内容不受影响 */
  blocked?: boolean;
}

export function ActionForm({ room, busy, command, draft, setDraft, onSent, tucked = false, blocked = false }: FormProps) {
  const { picked, text } = draft;
  const [asking, setAsking] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const working = busy.has('submit');
  const choice = room.choices.find(c => c.id === picked);
  // 选了卡又没改字，就按选项提交；改过就只交文字
  const [more,setMore]=useState(false);
  const [hinting, setHinting] = useState(false);
  // 交手时做法多，直接多摆两张
  const first = room.flow && room.battle ? 6 : 4;
  const exact: Choice | undefined = choice && (!room.free || text.trim() === choice.label.trim()) ? choice : undefined;
  const ready = !!exact || (room.free && !!text.trim());
  const reset = () => { setDraft(BLANK); setAsking(false); };
  const pick = (c: Choice) => { Snd.tap(); setDraft({ picked: c.id, text: c.label }); setAsking(false); };

  const submit = async (confirmed: boolean) => {
    if (!ready || working || blocked) return;
    if (exact?.confirm && !confirmed) { setAsking(true); return; }
    const from = area.current?.querySelector('[aria-pressed=true], textarea')?.getBoundingClientRect(), words = exact?.label ?? text.trim();
    const ok = await command('submit', { round: room.round, ...(exact ? { choice: exact.id } : { text: text.trim() }), ...(confirmed ? { confirmed: true } : {}) });
    if (ok) { Snd.stamp(); flySlip(from, room.me, words); reset(); onSent(); } else setAsking(false);
  };

  if (asking && exact) {
    return (
      <div className="ask">
        <p><b>{exact.label}</b>{exact.hint && <span>{exact.hint}</span>}</p>
        <p className="sub">这一步可能无法反悔，所以要按住一秒。</p>
        <div className="row">
          <HoldButton disabled={working || blocked} onDone={() => void submit(true)}>{working ? '正在提交' : '按住，确认'}</HoldButton>
          <button type="button" className="btn alt" disabled={working} onClick={() => setAsking(false)}>再想想</button>
        </div>
      </div>
    );
  }
  const slips = room.choices.length > 0 && (
    <>
      <div className="slips">
        {room.choices.slice(0,more?undefined:first).map(c => <button type="button" key={c.id} className="slip" aria-pressed={exact?.id === c.id} disabled={working} onClick={() => pick(c)}><b>{c.label}</b>{c.hint && <span>{c.hint}</span>}</button>)}
      </div>
      {room.choices.length>first && <button type="button" className="expand-options" aria-expanded={more} onClick={()=>setMore(!more)}>{more?'收起其他做法':'更多做法（'+(room.choices.length-first)+'）'}</button>}
    </>
  );
  const fold = tucked && room.free;
  return (
    <div ref={area}>
      {!fold && slips}
      <form className="cmp" onSubmit={e => { e.preventDefault(); void submit(false); }}>
        {room.free
          ? <textarea value={text} maxLength={800} aria-label="你的行动" placeholder={fold ? '说一句话，或写你要做的事' : room.choices.length ? '直接写行动或说话' : '写下你的话'} readOnly={working} onChange={e => setDraft({ picked, text: e.target.value })} />
          : <p className="sub">{exact ? '' : '先选一张'}</p>}
        <button className="btn" onPointerDown={e=>e.preventDefault()} disabled={!ready || working || blocked}>{working ? '正在提交' : '提交行动'}</button>
      </form>
      {fold && slips && (
        <div className="hints">
          <button type="button" className="link" aria-expanded={hinting} onClick={() => setHinting(!hinting)}>{hinting ? '收起提示' : '需要提示'}</button>
          {hinting && slips}
        </div>
      )}
    </div>
  );
}
