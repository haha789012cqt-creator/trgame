import { useState } from 'react';
import type { Member, RecordLine } from './contract';
import { InlineDamage, SettledDamage } from './damage';
import { InlineRoll, SettledRoll } from './dice';
import { Scene } from './Scenes';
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

function Line({ line, voice, live, onRolled, reply, found }: { line: RecordLine; voice: 'gm' | 'act' | 'say'; live: boolean; onRolled: () => void; reply?: Reply; found: boolean }) {
  const [checked, setChecked] = useState(false); // 同一行既有检定又有伤害时，检定停了才掷伤害
  if (line.segment) return <div className={`it k-seg ${live ? 'in' : ''} ${found ? 'found' : ''}`}><div className="sg"><span>{line.text}</span></div>{line.art && <Scene art={line.art} />}</div>;
  const kind = line.roll || line.damage ? 'roll' : line.private ? 'note' : voice;
  const who = voice === 'gm' ? <b className="nm gm">{line.who}</b> : <b className="nm">{line.who}</b>;
  const can = !!reply?.ids.has(line.id);
  // 键盘和读屏在底部的「回应某一句」里选，这里不给每一行都加按钮；划选文字时不算点击
  const tap = () => { if (getSelection()?.isCollapsed !== false) reply?.pick(line.id); };
  return (
    <div className={`it k-${kind} ${live ? 'in' : ''} ${can ? 'can' : ''} ${can && reply?.on === line.id ? 'on' : ''} ${found ? 'found' : ''}`} onClick={can ? tap : undefined}>
      {who}
      <div className="bd">
        {line.art && <Scene art={line.art} />}
        {line.roll && (line.mine ? <SettledRoll roll={line.roll} /> : <InlineRoll roll={line.roll} live={live} onDone={line.damage ? () => setChecked(true) : onRolled} />)}
        {line.damage && (line.mine ? <SettledDamage damage={line.damage} /> : (!live || !line.roll || checked) && <InlineDamage damage={line.damage} live={live} onDone={onRolled} />)}
        {/* 别人的伤害骰没停之前，不让正文先说出结果 */}
        {line.text && !(live && line.damage && !line.mine) && (line.private ? <Note text={line.text} /> : <p className={voice}>{live && voice === 'gm' && !line.roll && !line.damage ? <Typed text={line.text} /> : line.text}</p>)}
      </div>
    </div>
  );
}

const nothing = () => undefined;

/** 像剧本一样排：左边是谁，右边是说了什么 */
export function Feed({ lines, members, liveKey = '', onRolled = nothing, reply, found }: { lines: RecordLine[]; members: Member[]; liveKey?: string; onRolled?: () => void; reply?: Reply; found?: string }) {
  const cast = new Set(members.flatMap(m => [m.name, m.nick]));
  return (
    <>
      {lines.map(l => {
        const key = lineKey(l);
        return <Line key={key} line={l} voice={isHost(l) ? 'gm' : cast.has(l.who) ? 'act' : 'say'} live={key === liveKey} onRolled={onRolled} reply={reply} found={!!found && l.id === found} />;
      })}
    </>
  );
}
