import { useEffect, useRef, useState } from 'react';
import { messageOf } from './api';
import type { Card, Fate, Hero } from './contract';
import { FATE, fateOf, lastLife, resolveHero } from './fate';
import { goRoom } from './nav';
import { Snd } from './sound';

export const FateTag = ({ fate }: { fate: Fate }) => <em className={`fate-tag f-${fate}`}>{FATE[fate]}</em>;

const ABOUT: Partial<Record<Fate, string>> = {
  dead: '这位侠客已经去世。名帖留着，供人回看。',
  stranded: '人还活着，但没能脱身，暂时不能再出场。',
  pending: '故事已经结束，主持还没写定去向。写定之前不能再出场。',
  active: '正在一局里，等这一局结束才能再带。',
};
export const aboutFate = (h: Hero) => ABOUT[fateOf(h)] ?? (h.lost ? '这位侠客暂时不能再出场。' : '');

const NUM = '零一二三四五六七八九';
const hanzi = (n: number) => n>=100? String(n) : (n < 10 ? NUM[n] : `${n < 20 ? '' : NUM[Math.floor(n / 10)]}十${n % 10 ? NUM[n % 10] : ''}`);
const day = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
const dateOf = (s: string) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? s : day.format(d); };

/** 旧档只有一句话的经历。同一局若已有完整的一章，就不再重复 */
function earlyTales(hero: Hero): string[] {
  // Every new ending appends both a tale and a chapter in the same transaction.
  return hero.tales.slice(0, Math.max(0, hero.tales.length - (hero.life?.length ?? 0)));
}

interface Chapter { learned?: string[]; title: string; text: string; date?: string; ending?: string; reason?: string; fate?: Fate; code?: string }

/** 生平：来历是第一章，之后一局一章 */
export function Life({ card, hero }: { card: Card; hero: Hero }) {
  const list: Chapter[] = [
    { title: '来历', text: card.bio?.trim() || '没有写过来历。' },
    ...earlyTales(hero).map(text => ({ title: '旧日经历', text })),
    ...(hero.life ?? []).map(e => ({ learned: e.learned, title: e.title, text: e.text, date: e.date, ending: e.ending, reason: e.reason, fate: e.fate, code: e.code })),
  ];
  return (
    <ol className="life">
      {list.map((c, i) => {
        const { code } = c;
        return (
          <li key={`${i}:${code ?? ''}`} className={c.fate ? `f-${c.fate}` : ''}>
            <details open={i === 0 || i === list.length - 1}>
              <summary>
                <span>第{hanzi(i + 1)}章</span><b>{c.title}</b>{c.fate && <FateTag fate={c.fate} />}
                {c.date && <time dateTime={c.date}>{dateOf(c.date)}</time>}
              </summary>
              {c.ending && <p className="life-end">{c.ending}</p>}
              {c.text && <p className="life-text">{c.text}</p>}
              {!!c.learned?.length && <p className="life-why"><b>习得</b>{c.learned.join('、')}</p>}
              {c.reason && <p className="life-why"><b>去向</b>{c.reason}</p>}
              {code && <button type="button" className="link" onClick={() => goRoom(code)}>回看这一局</button>}
            </details>
          </li>
        );
      })}
      {list.length === 1 && <li className="life-next">还没有出过场，下一章等着写。</li>}
    </ol>
  );
}

/* 自动裁定每局只试一次，来回切页面不会重发；手动重试不受限制 */
const tried = new Set<string>();

/** 请主持裁定去向。auto 给出这一局的标识时，打开就自动试一次 */
export function Resolve({ heroId, auto, onDone }: { heroId: string; auto?: string; onDone: (h: Hero) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [still, setStill] = useState(false);
  const alive = useRef(true), done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const run = async () => {
    setBusy(true); setError(''); setStill(false);
    try {
      const hero = await resolveHero(heroId);
      if (alive.current) { setStill(fateOf(hero) === 'pending' || !!lastLife(hero)?.pending); done.current(hero); }
    } catch (e) { if (alive.current) setError(messageOf(e)); }
    if (alive.current) setBusy(false);
  };
  const start = useRef(run);
  useEffect(() => { start.current = run; });
  useEffect(() => {
    if (!auto || tried.has(auto)) return;
    tried.add(auto);
    void start.current();
  }, [auto]);
  return (
    <div className="resolve">
      <p role="status">{busy ? '主持正在回看这一局，写这位侠客的去向。要等一会儿。' : still ? '主持还没能写定，稍后再试一次。' : error ? '' : '去向还没有写定。'}</p>
      {error && <p className="err" role="alert">{error.replace(/。$/, '')}。稍后可以再试一次。</p>}
      <button type="button" className="btn sm" disabled={busy} onClick={() => { Snd.tap(); void run(); }}>{busy ? '正在裁定' : error || still ? '再试一次' : '请主持裁定'}</button>
    </div>
  );
}
