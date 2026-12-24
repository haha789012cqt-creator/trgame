import { useState } from 'react';
import type { Member, RecordLine } from './contract';
import { InlineRoll, SettledRoll } from './dice';
import { reducedMotion } from './ui';
import { isHost, typeStep } from './useReveal';
import { lineKey } from './useRoom';

function Note({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`note ${open ? 'op' : ''}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? '只有你知道' : '一张只给你的纸条，点开看'}</button>
      <div aria-hidden={!open}><p>{text}</p></div>
    </div>
  );
}

function Typed({ text }: { text: string }) {
  if (reducedMotion()) return <>{text}</>;
  const step = typeStep(text);
  return (
    <>
      <span className="sr">{text}</span>
      <span aria-hidden="true">{Array.from(text).map((c, i) => <span key={i} className="ch" style={{ animationDelay: `${Math.round(i * step)}ms` }}>{c}</span>)}</span>
    </>
  );
}

/** 连续剧本里可以点着回应的正文。点一下选中，再点一下取消 */
export interface Reply { ids: ReadonlySet<string>; on?: string; pick: (id: string) => void }

function Line({ line, voice, live, onRolled, reply }: { line: RecordLine; voice: 'gm' | 'act' | 'say'; live: boolean; onRolled: () => void; reply?: Reply }) {
  if (line.segment) return <div className={`it k-seg ${live ? 'in' : ''}`}><div className="sg"><span>{line.text}</span></div></div>;
  const kind = line.roll ? 'roll' : line.private ? 'note' : voice;
  const who = voice === 'gm' ? <b className="nm gm">{line.who}</b> : <b className="nm">{line.who}</b>;
  const can = !!reply?.ids.has(line.id);
  // 键盘和读屏在底部的「回应某一句」里选，这里不给每一行都加按钮；划选文字时不算点击
  const tap = () => { if (getSelection()?.isCollapsed !== false) reply?.pick(line.id); };
  return (
    <div className={`it k-${kind} ${live ? 'in' : ''} ${can ? 'can' : ''} ${can && reply?.on === line.id ? 'on' : ''}`} onClick={can ? tap : undefined}>
      {who}
      <div className="bd">
        {line.roll && (line.mine ? <SettledRoll roll={line.roll} /> : <InlineRoll roll={line.roll} live={live} onDone={onRolled} />)}
        {line.text && (line.private ? <Note text={line.text} /> : <p className={voice}>{live && voice === 'gm' && !line.roll ? <Typed text={line.text} /> : line.text}</p>)}
      </div>
    </div>
  );
}

const nothing = () => undefined;

/** 像剧本一样排：左边是谁，右边是说了什么 */
export function Feed({ lines, members, liveKey = '', onRolled = nothing, reply }: { lines: RecordLine[]; members: Member[]; liveKey?: string; onRolled?: () => void; reply?: Reply }) {
  const cast = new Set(members.flatMap(m => [m.name, m.nick]));
  return (
    <>
      {lines.map(l => {
        const key = lineKey(l);
        return <Line key={key} line={l} voice={isHost(l) ? 'gm' : cast.has(l.who) ? 'act' : 'say'} live={key === liveKey} onRolled={onRolled} reply={reply} />;
      })}
    </>
  );
}
