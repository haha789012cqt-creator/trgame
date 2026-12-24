import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ActionForm, stanceOf, type Draft } from './Action';
import type { FlowView, Member, RecordLine } from './contract';
import { nameOf } from './party';
import type { RoomProps } from './RoomPage';
import { Snd } from './sound';
import { isHost } from './useReveal';
import type { Refusal } from './useRoom';

/** 能回应的只有本场公开的叙述和台词。检定、纸条、分隔标题和玩家说的话都不算 */
export const canReply = (members: Member[], fromId: string) => {
  const cast = new Set(members.flatMap(m => [m.name, m.nick])), from = Number(fromId);
  return (l: RecordLine) => !l.private && !l.roll && !l.segment && !l.mine && !!l.text && Number(l.id) >= from && (isHost(l) || !cast.has(l.who));
};

const LIMIT = 800;
/** 最近这么久还在打字，才替玩家续住举手 */
const TYPING_MS = 20_000;
const RENEW_MS = 20_000;
/** 下拉里只列最近几句，更早的在正文里点 */
const RECENT = 12;

const clip = (s: string, n: number) => { const a = Array.from(s.replace(/\s+/g, ' ').trim()); return a.length > n ? `${a.slice(0, n).join('')}…` : a.join(''); };
const quote = (l: RecordLine, n: number) => (isHost(l) ? clip(l.text, n) : `${l.who}：${clip(l.text, n)}`);

interface FlowProps extends RoomProps {
  flow: FlowView;
  telling: boolean; turn: string;
  draft: Draft; setDraft: (d: Draft) => void;
  slim: boolean; open: boolean; setOpen: (open: boolean) => void;
  lines: RecordLine[]; target: string; setTarget: (id: string) => void;
  onSaid: () => void;
  onSkip?: () => void;
  refusal: Refusal | null; forgive: () => void;
  /** 新本才有：把没被接受的话改成问主持 */
  onAsk?: (text: string) => void;
}

/** 连续剧本的底部：平时只有一条安静的举手入口，走到抉择时上面多出问题 */
export function FlowDock({ room, flow, busy, command, telling, turn, draft, setDraft, slim, open, setOpen, lines, target, setTarget, onSaid, onSkip, refusal, forgive, onAsk }: FlowProps) {
  const { handId, revision } = flow;
  /* 插话草稿记着写在哪个场景里。换了场景要玩家自己确认，绝不带过去就发 */
  const [words, setWords] = useState({ text: '', revision });
  const [folded, setFolded] = useState(false);
  const [raising, setRaising] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  const sending = busy.has('intervene');
  const written = !!words.text.trim();
  const stale = written && words.revision !== revision;
  const editing = !!handId || raising || sending || (written && !folded);
  const held = !!handId && !raising;

  /* 点举手的同时就聚焦，手机键盘才会跟着弹出来 */
  useLayoutEffect(() => { if (raising) area.current?.focus(); }, [raising]);
  useEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    button.current?.focus({ preventScroll: true });
  }, [editing]);

  /* 还在打字才续期，停笔就让它自然过期 */
  const typed = useRef(0);
  const renew = useRef<() => void>(() => undefined);
  useEffect(() => { renew.current = () => { if (handId && !sending) void command('renewHand', { sceneRevision: revision, handId }); }; });
  useEffect(() => {
    if (!handId) return;
    let last = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (now - typed.current > TYPING_MS || now - last < RENEW_MS) return;
      last = now;
      renew.current();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [handId]);

  /* 场景换了，上一场留下的拒绝原因也收走；刚收到的那条除外 */
  const refused = useRef(refusal);
  useEffect(() => { refused.current = refusal; }, [refusal]);
  useEffect(() => { if (refused.current && Date.now() - refused.current.at > 5000) forgive(); }, [turn, forgive]);

  const write = (text: string) => {
    typed.current = Date.now();
    // 已经写了一半的内容仍算旧场景的，从空白写起才算现在的
    setWords(w => ({ text, revision: w.text.trim() ? w.revision : revision }));
  };
  const raise = async (carry: boolean) => {
    if (raising || handId || !flow.canRaise) return;
    Snd.tap();
    const anchor = target || lines[lines.length - 1]?.id;
    setFolded(false);
    setRaising(true);
    const ok = await command('raiseHand', { sceneRevision: revision, ...(anchor ? { anchorEventId: anchor } : {}) });
    setRaising(false);
    if (ok && carry) setWords(w => ({ ...w, revision }));
  };
  const say = async () => {
    const text = words.text.trim();
    if (!handId || !text || stale || sending) return;
    if (!await command('intervene', { sceneRevision: revision, handId, text })) return;
    Snd.stamp();
    refocus.current = true;
    setWords({ text: '', revision });
    onSaid();
  };
  const lower = () => {
    refocus.current = true;
    setFolded(true);
    if (handId) void command('releaseHand', { sceneRevision: revision, handId });
  };
  const discard = () => { refocus.current = true; setWords({ text: '', revision }); if (handId) lower(); };
  const keys = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape' && !sending) { e.preventDefault(); lower(); }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void say(); }
  };

  const who = (id: string) => { const m = room.members.find(x => x.id === id); return m ? nameOf(m) : ''; };
  const others = flow.heldBy.filter(id => id !== room.me).map(who).filter(Boolean);
  const aim = handId ? flow.anchorEventId : target, anchored = aim ? lines.find(l => l.id === aim) : undefined;

  /* ---------- 抉择 ---------- */
  const fold = slim && <button type="button" className="fold" onPointerDown={e => e.preventDefault()} onClick={() => setOpen(false)}>收起，继续读</button>;
  const head = (title: string, sub = '') => <div className="dh"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{fold && <div className="dh-side">{fold}</div>}</div>;
  const lead = flow.lead && flow.lead !== room.me ? who(flow.lead) : '';
  const blocked = flow.heldBy.length > 0;
  let ask: { cta: string; body: ReactNode } | null = null, waitFor: ReactNode = null;
  if (flow.mode === 'decision' && !telling) {
    if (room.pending) {
      const pending = room.pending;
      const takeBack = () => {
        const said = pending.trim();
        setDraft({ picked: room.choices.find(c => c.label.trim() === said)?.id ?? null, text: pending, ...stanceOf(room) });
        void command('withdraw', { round: room.round }).then(ok => { if (ok) setOpen(true); });
      };
      ask = { cta: '已经决定，查看', body: (
        <>
          {head('你已经决定了', '故事往下走之前，还可以撤回修改。')}
          <div className="cmp sentc"><blockquote>{pending}</blockquote><button type="button" className="btn alt" disabled={busy.has('withdraw')} onClick={takeBack}>撤回修改</button></div>
        </>
      ) };
    } else if (room.canAct || (blocked && !lead)) {
      const fighting = !!room.battle;
      const title = room.privateTurn ? '私下回答' : fighting ? '该你出招了' : flow.lead && room.members.length > 1 ? '在等你回答' : room.members.length > 1 ? '说说你的决定' : '你的回答';
      ask = { cta: draft.text.trim() ? '查看行动，草稿还在' : fighting ? '查看行动，该你出招' : '查看行动', body: (
        <>
          {head(title)}
          <ActionForm key={turn} room={room} busy={busy} command={command} draft={draft} setDraft={setDraft} onSent={() => setOpen(false)} tucked={!fighting && room.story !== 'wushen'} blocked={blocked} />
          {blocked && others.length > 0 && <p className="sub hush">等{others.join('、')}说完就能提交，写好的内容会留着。</p>}
        </>
      ) };
    } else if (lead) {
      waitFor = <p className="fw-wait"><b>在等{lead}回答</b></p>;
    }
  }
  const closed = !!ask && slim && !open;

  /* ---------- 举手与插话 ---------- */
  const note = raising || held && !stale || sending ? ''
    : stale ? (held ? '这段是在上一个场景写的，还没有发出去。看看现在说合不合适。' : '故事已经往前走了，这段没有发出去。')
    : '停笔有一会儿，手先放下了。写的还在，没有发出去。';
  const recent = lines.slice(-RECENT).reverse(), older = target && !recent.some(l => l.id === target) ? lines.find(l => l.id === target) : undefined;

  return (
    <div id="dock" onMouseDown={e => {
      // WebKit sends a synthetic mouse down after touchend. Blurring the textarea here
      // moves the buttons out from under the finger before the click is dispatched.
      if (document.activeElement instanceof HTMLTextAreaElement && e.target instanceof Element && e.target.closest('button')) e.preventDefault();
    }} className={`flow ${ask && !editing && room.privateTurn ? 'priv' : ''} ${closed && !editing ? 'duo' : ''}`}>
      <p className="fw-hands" role="status">{others.length > 0 && <span>{others.join('、')}举手了，听听要说什么</span>}</p>
      {refusal && (
        <div className={refusal.question ? "fw-no consultation" : "fw-no"} role={refusal.question ? "status" : "alert"}>
          <p>{refusal.question && <strong>主持 · 仅你可见<br /></strong>}{refusal.text}</p>
          {onAsk && <button type="button" className="link" onPointerDown={e => e.preventDefault()} onClick={() => { onAsk((editing ? words.text : draft.text).trim()); if(held) lower(); forgive(); }}>{refusal.question ? '继续问主持' : '改成问主持'}</button>}
          <button type="button" className="link" onPointerDown={e => e.preventDefault()} onClick={forgive}>知道了</button>
        </div>
      )}
      {!editing && waitFor}
      {ask && (
        <div className="fw-ask" hidden={editing}>
          {closed && <button type="button" className="unfold" aria-expanded={false} onClick={() => setOpen(true)}><b>{ask.cta}</b></button>}
          {/* 收起时表单仍然挂着，写到一半的内容不会丢 */}
          <div hidden={closed}>{ask.body}</div>
        </div>
      )}
      {editing ? (
        <form className="fw-say" onSubmit={e => { e.preventDefault(); void say(); }}>
          {anchored && <p className="fw-to">接着这句：{quote(anchored, 40)}</p>}
          {note && <p className="fw-note" role="status">{note}</p>}
          <textarea ref={area} value={words.text} maxLength={LIMIT} aria-label="插话内容" placeholder="说一句话，或写你要做的事" readOnly={sending} onChange={e => write(e.target.value)} onKeyDown={keys} />
          <div className="fw-row">
            {/* 三个按钮各有 key：否则同一次点击里按钮变成提交，旧草稿会被直接发出去 */}
            {raising || sending || (held && !stale) ? <button key="say" className="btn" onPointerDown={e => e.preventDefault()} disabled={!held || !written || sending}>{sending ? '正在说' : '说出去'}</button>
              : held ? <button key="keep" type="button" className="btn" onPointerDown={e => e.preventDefault()} onClick={() => setWords(w => ({ ...w, revision }))}>留着，现在说</button>
              : <button key="raise" type="button" className="btn" onPointerDown={e => e.preventDefault()} disabled={!flow.canRaise} onClick={() => void raise(true)}>重新举手</button>}
            <button type="button" className="btn alt" disabled={raising || sending} onPointerDown={e => e.preventDefault()} onClick={lower}>{held ? '先不说了' : '收起'}</button>
            {note && <button type="button" className="link" onPointerDown={e => e.preventDefault()} onClick={discard}>清掉草稿</button>}
            {words.text.length > LIMIT - 100 && <span className="sub">{words.text.length}/{LIMIT}</span>}
          </div>
        </form>
      ) : (
        <div className="fw-bar">
          <button type="button" ref={button} className="btn alt fw-hand" disabled={!flow.canRaise} onClick={() => void raise(false)}>{written ? '举手，草稿还在' : target ? '举手回应' : '举手'}</button>
          {lines.length > 0 && (
            <select className={target ? 'set' : ''} aria-label="回应哪一句" value={target} onChange={e => setTarget(e.target.value)}>
              <option value="">{target ? '不针对某一句' : '回应某一句'}</option>
              {older && <option value={older.id}>{quote(older, 24)}</option>}
              {recent.map(l => <option key={l.id} value={l.id}>{quote(l, 24)}</option>)}
            </select>
          )}
          {onSkip && <button type="button" className="link" onClick={onSkip}>直接看完</button>}
        </div>
      )}
    </div>
  );
}
