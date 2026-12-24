import { useRef, useState } from 'react';
import { messageOf } from './api';
import type { Card, Fate, Hero, HeroRules, Invention } from './contract';
import { blankCard, cleanCard, customOf, finalOf, hpOf, qiOf, skillsOf, titleOf, topSkills } from './heroRules';
import { FateTag, Life } from './Life';
import { Snd } from './sound';
import type { HeroDesk } from './useHeroes';

/** 姓氏印章，代替头像 */
export const Seal = ({ name }: { name: string }) => <i className="seal" aria-hidden="true">{Array.from(name.trim())[0] ?? '侠'}</i>;

/** 列表里的一张名帖 */
export function HeroLine({ rules, card, note, fate }: { rules: HeroRules; card: Card; note?: string; fate?: Fate }) {
  return (
    <>
      <Seal name={card.name} />
      <span className="hl">
        <b>{card.name}{fate && <FateTag fate={fate} />}</b>
        <span>{titleOf(card)}</span>
        <span className="hl-n">生命 {hpOf(card)}，真气 {qiOf(card)}</span>
        <span className="hl-k">{topSkills(rules, card, 3).map(([k, v]) => <em key={k}>{k} {v}</em>)}</span>
        {note && <strong>{note}</strong>}
      </span>
    </>
  );
}

/** 自创的属性和技能，连同相当于哪项本事一起写明 */
export const OwnList = ({ list, growth = {} }: { list: Invention[]; growth?: Record<string, number> }) => (
  <ul className="own">
    {list.map(x => <li key={x.name}><b>{x.name}<small>{x.kind === 'attribute' ? '自创属性' : '自创技能'}，相当于{x.basis}</small></b><output>{x.value + (growth[x.name] ?? 0)}</output><p>{x.description}</p></li>)}
  </ul>
);

const plus = (n: number) => (n > 0 ? `+${n}` : String(n));

/** 完整人物卡。有名册记录时带上成长、行囊和经历 */
export function HeroBody({ rules, card, hero }: { rules: HeroRules; card: Card; hero?: Hero }) {
  const growth = Object.entries(hero?.growth ?? {}).filter(([, n]) => n), kit = card.kit ? rules.kits[card.kit] ?? [] : [];
  const items = hero?.items ?? kit, trained = card.trained ?? [], own = customOf(card);
  const about: [string, string | undefined][] = [['外貌', card.look], ['牵挂', card.bond], ['来历', hero ? undefined : card.bio]];
  return (
    <div className="hb">
      <header><Seal name={card.name} /><div><h2>{card.name}</h2><p className="sub">{titleOf(card)}</p></div><dl><div><dd>{hpOf(card)}</dd><dt>生命</dt></div><div><dd>{qiOf(card)}</dd><dt>真气</dt></div></dl></header>
      {hero && (
        <section><h3>生平</h3><Life card={card} hero={hero} /></section>
      )}
      {growth.length > 0 && <section><h3>累计成长</h3><dl className="hb-n">{growth.map(([k, n]) => <div key={k}><dt>{k}</dt><dd>{plus(n)}</dd></div>)}</dl></section>}
      {about.some(([, t]) => t?.trim()) && <section className="hb-about">{about.map(([k, t]) => t?.trim() && <p key={k}><b>{k}</b>{t}</p>)}</section>}
      {own.length > 0 && <section><h3>自创</h3><OwnList list={own} growth={hero?.growth} /></section>}
      {hero?.review && <section><h3>主持的审卡意见</h3><p className="gm-says">{hero.review}</p></section>}
      <section><h3>专长</h3>{trained.length ? trained.map(k => <p key={k}><b>{k}</b> {rules.disciplines[k]}</p>) : <p className="sub">没有学过专长。</p>}</section>
      <section><h3>行囊</h3>{items.length ? <ul className="bag">{items.map((x, i) => <li key={`${i}:${x}`}>{x}</li>)}</ul> : <p className="sub">空着。</p>}</section>
      <section><h3>属性</h3><dl className="hb-n">{rules.attributes.map((a, i) => <div key={a}><dt>{a}</dt><dd>{card.attr[i] ?? 0}</dd></div>)}</dl></section>
      <section><h3>技能</h3><dl className="hb-n">{skillsOf(rules, card).map(k => <div key={k}><dt>{k}</dt><dd>{finalOf(rules, card, k)+(hero?.growth[k]??0)}</dd></div>)}</dl></section>
    </div>
  );
}

/** 三种来路：直接用预设、照着预设改、从头写 */
export function Beginnings({ desk, onSaved, disabled = false }: { desk: HeroDesk; onSaved: (h: Hero) => void; disabled?: boolean }) {
  const { rules } = desk;
  const [making, setMaking] = useState(-1);
  const [error, setError] = useState('');
  const lock = useRef(false);
  if (!rules) return null;
  const take = async (card: Card, i: number) => {
    if (lock.current) return;
    lock.current = true; setMaking(i); setError('');
    try { const hero = await desk.save(cleanCard(rules, card)); Snd.stamp(); onSaved(hero); } catch (e) { setError(messageOf(e)); }
    lock.current = false; setMaking(-1);
  };
  const off = disabled || making >= 0;
  return (
    <div className="begin">
      <div className="begin-new">
        <div><b>从头写一位</b><p className="sub">名字、出身、武功和点数都由你定。</p></div>
        <button type="button" className="btn" disabled={off} onClick={() => desk.create(blankCard(rules))}>自由建卡</button>
        {desk.unfinished && <button type="button" className="btn alt" disabled={off} onClick={desk.resume}>接着写{desk.unfinished.card.name.trim() || '草稿'}</button>}
      </div>
      {making >= 0 && <p className="sub" role="status">正在收进名册，主持可能要先看一眼。</p>}
      {error && <p className="err" role="alert">{error}</p>}
      {rules.templates.length > 0 && <h3>现成的侠客</h3>}
      <ul className="hero-grid">
        {rules.templates.map((t, i) => { const taken = desk.nameTaken(t.name); return (
          <li key={`${i}:${t.name}`} className="hero-card">
            <div className="hero-face"><HeroLine rules={rules} card={t} note={(t.trained ?? []).join('、')} /></div>
            {t.bio && <p className="hero-bio">{t.bio}</p>}
            <div className="row">
              <button type="button" className="btn sm" disabled={off || taken} onClick={() => void take(t, i)}>{taken ? '名册里已有同名' : making === i ? '正在收进名册' : '就用这位'}</button>
              <button type="button" className="btn alt sm" disabled={off} onClick={() => desk.create(t)}>改一改</button>
            </div>
          </li>
        ); })}
      </ul>
    </div>
  );
}
