import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { messageOf } from './api';
import type { Card, Hero, HeroRules, Invention } from './contract';
import {
  ATTR, attrLeft, attrMax, basisOf, checkCard, cleanCard, copyCard, customOf, fillAttrs, fillSkills, finalOf, hpOf, LIMITS, OWN, ownMax, qiOf, skillLeft, skillMax, skillsOf, SKILL_CAP, TRAIN_MAX,
  type Part, type TextField,
} from './heroRules';
import { Snd } from './sound';
import { Modal, reducedMotion, vars } from './ui';
import { isDirty, type HeroDesk } from './useHeroes';

function Dial({ label, value, min, max, step, typed = false, disabled, onChange }: { label: string; value: number; min: number; max: number; step: number; typed?: boolean; disabled: boolean; onChange: (n: number) => void }) {
  const set = (n: number) => onChange(Math.max(min, Math.min(max, n)));
  return (
    <span className="dial">
      <button type="button" aria-label={`${label}减 ${step}`} disabled={disabled || value <= min} onClick={() => set(value - step)}>−</button>
      {typed
        ? <input value={value} inputMode="numeric" aria-label={`${label}投入`} disabled={disabled} onFocus={e => e.currentTarget.select()} onChange={e => set(Number(e.target.value.replace(/\D/g, '')) || 0)} />
        : <output aria-label={label}>{value}</output>}
      <button type="button" aria-label={`${label}加 ${step}`} disabled={disabled || value >= max} onClick={() => set(value + step)}>+</button>
    </span>
  );
}

function Field({ card, field, label, hint, long = false, required = false, disabled, onChange }: { card: Card; field: TextField; label: string; hint: string; long?: boolean; required?: boolean; disabled: boolean; onChange: (c: Card) => void }) {
  const value = card[field] ?? '', max = LIMITS[field];
  const props = { value, maxLength: max, placeholder: hint, disabled, autoComplete: 'off' };
  return (
    <label className={`fld hx-f ${long ? 'long' : ''}`}>
      <span>{label}{required && <small>必填</small>}{value.length > max * 0.8 && <small>{value.length}/{max}</small>}</span>
      {long
        ? <textarea {...props} rows={field === 'bio' ? 4 : 2} onChange={e => onChange({ ...card, [field]: e.target.value })} />
        : <input {...props} onChange={e => onChange({ ...card, [field]: e.target.value })} />}
    </label>
  );
}

function Section({ part, title, note, tools, children }: { part: Part; title: string; note: string; tools?: ReactNode; children: ReactNode }) {
  return (
    <section className="hx-s" data-part={part}>
      <div className="hx-h"><div><h3 tabIndex={-1}>{title}</h3><p className="sub">{note}</p></div>{tools}</div>
      {children}
    </section>
  );
}

/** 自创属性和技能。数值从同一份余点里扣，主持审过才能用 */
function Inventions({ rules, card, disabled, onChange }: { rules: HeroRules; card: Card; disabled: boolean; onChange: (c: Card) => void }) {
  const list = customOf(card), full = list.length >= OWN.max, attrs = list.filter(x => x.kind === 'attribute').length;
  const put = (next: Invention[]) => onChange(copyCard({ ...card, custom: next }));
  const set = (i: number, part: Partial<Invention>) => put(list.map((x, n) => (n === i ? { ...x, ...part } : x)));
  const add = (kind: Invention['kind']) => {
    Snd.tap();
    const left = kind === 'attribute' ? attrLeft(rules, card) : skillLeft(rules, card);
    put([...list, { name: '', kind, description: '', value: Math.max(OWN.min, Math.min(40, Math.floor(left / OWN.step) * OWN.step)), basis: '' }]);
  };
  return (
    <Section part="own" title="自创能力" note={`可以不写。最多 ${OWN.max} 项，其中属性最多 ${OWN.attrs} 项。数值从上面的余点里扣，收进名册和入场时主持都会审。`}
      tools={<div className="row"><button type="button" className="btn alt sm" disabled={disabled || full} onClick={() => add('skill')}>添一项技能</button><button type="button" className="btn alt sm" disabled={disabled || full || attrs >= OWN.attrs} onClick={() => add('attribute')}>添一项属性</button></div>}>
      {list.length > 0 && (
        <ul className="hx-own">
          {list.map((x, i) => {
            const kind = x.kind === 'attribute' ? '自创属性' : '自创技能', label = x.name.trim() || kind;
            return (
              <li key={i}>
                <div className="hx-own-h"><b>{kind}</b><button type="button" className="link" aria-label={`删去${label}`} disabled={disabled} onClick={() => put(list.filter((_, n) => n !== i))}>删去</button></div>
                <label className="fld hx-f"><span>名字<small>汉字、字母或数字</small></span><input value={x.name} maxLength={OWN.name} autoComplete="off" disabled={disabled} onChange={e => set(i, { name: e.target.value })} /></label>
                <label className="fld hx-f"><span>相当于</span>
                  <select value={x.basis} disabled={disabled} onChange={e => set(i, { basis: e.target.value })}>
                    <option value="" disabled>选一项已有的{x.kind === 'attribute' ? '属性' : '技能'}</option>
                    {basisOf(rules, x.kind).map(k => <option key={k} value={k}>{k}</option>)}
                  </select>
                </label>
                <div className="hx-own-v"><span>最终数值</span><Dial label={label} value={x.value} min={OWN.min} max={ownMax(rules, card, x)} step={OWN.step} disabled={disabled} onChange={value => set(i, { value })} /></div>
                <label className="fld hx-f long"><span>说明<small>{Array.from(x.description).length}/{OWN.desc}</small></span><textarea rows={3} value={x.description} maxLength={OWN.desc} placeholder="怎么用，什么时候用得上，有什么限制" disabled={disabled} onChange={e => set(i, { description: e.target.value })} /></label>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function Editor({ rules, card, disabled, onChange }: { rules: HeroRules; card: Card; disabled: boolean; onChange: (c: Card) => void }) {
  const trained = card.trained ?? [], text = { card, disabled, onChange };
  const setAttr = (i: number, n: number) => { const c = copyCard(card); c.attr[i] = n; onChange(c); };
  const setSkill = (k: string, n: number) => { const c = copyCard(card); if (n > 0) c.occ[k] = n; else delete c.occ[k]; onChange(c); };
  const learn = (k: string) => {
    Snd.tap();
    const c = copyCard(card);
    // 放弃一门专长，投在上面的点数一起退回
    if (trained.includes(k)) { c.trained = trained.filter(x => x !== k); delete c.occ[k]; } else c.trained = [...trained, k];
    onChange(c);
  };
  return (
    <>
      <Section part="who" title="身世" note="写你想成为的人，故事里的人会照着称呼你。">
        <div className="hx-who">
          <Field {...text} field="name" label="姓名" hint="江湖上怎么叫你" required />
          <Field {...text} field="job" label="出身职业" hint="镖师、郎中、说书人……" required />
          <Field {...text} field="school" label="门派" hint="可以没有" />
          <Field {...text} field="look" label="外貌" hint="别人第一眼看到什么" long />
          <Field {...text} field="bond" label="牵挂" hint="放不下的人或事" long />
          <Field {...text} field="bio" label="来历" hint="从哪里来，为什么上路" long />
        </div>
      </Section>
      <Section part="attr" title="属性" note={`九项合计不超过 ${rules.budget}，最多两项达到 ${ATTR.high}。`}
        tools={<button type="button" className="btn alt sm" disabled={disabled} onClick={() => onChange(fillAttrs(rules, card))}>补齐余点</button>}>
        <ul className="hx-attr">
          {rules.attributes.map((a, i) => {
            const v = card.attr[i] ?? 0;
            return <li key={a}><b>{a}</b><i style={vars({ '--v': v / ATTR.max })} /><Dial label={a} value={v} min={ATTR.min} max={attrMax(rules, card, i)} step={ATTR.step} disabled={disabled} onChange={n => setAttr(i, n)} /></li>;
          })}
        </ul>
      </Section>
      <Section part="art" title="专长与行囊" note={`专长最多两门，也可以不学。已选 ${trained.length}/${TRAIN_MAX}。`}>
        <div className="hx-arts" role="group" aria-label="专长">
          {Object.entries(rules.disciplines).map(([k, about]) => {
            const on = trained.includes(k);
            return <button type="button" key={k} className="slip" aria-pressed={on} disabled={disabled || (!on && trained.length >= TRAIN_MAX)} onClick={() => learn(k)}><b>{k}</b><span>{about}</span></button>;
          })}
        </div>
        <fieldset className="hx-kits" disabled={disabled}>
          <legend>随身物品</legend>
          {Object.entries(rules.kits).map(([k, items]) => (
            <label key={k}><input type="radio" name="kit" checked={card.kit === k} onChange={() => onChange({ ...card, kit: k })} /><span><b>{k}</b>{items.join('、')}</span></label>
          ))}
        </fieldset>
      </Section>
      <Section part="skill" title="技能" note={`共 ${rules.skillPoints} 点随意投，初始最高 ${SKILL_CAP}。没学的专长不会出现在这里。`}
        tools={<div className="row"><button type="button" className="btn alt sm" disabled={disabled} onClick={() => onChange(fillSkills(rules, card))}>自动分配</button><button type="button" className="link" disabled={disabled} onClick={() => onChange({ ...copyCard(card), occ: {} })}>清空投点</button></div>}>
        <ul className="hx-skill">
          {skillsOf(rules, card).map(k => {
            const base = rules.base[k] ?? 0, add = card.occ[k] ?? 0;
            return (
              <li key={k} className={trained.includes(k) ? 'art' : ''}>
                <b>{k}<small>基础 {base}</small></b>
                <Dial label={k} value={add} min={0} max={skillMax(rules, card, k)} step={5} typed disabled={disabled} onChange={n => setSkill(k, n)} />
                <output aria-label={`${k}最终`}>{finalOf(rules, card, k)}</output>
                <i style={vars({ '--b': base / 100, '--v': (base + add) / 100 })} />
              </li>
            );
          })}
        </ul>
      </Section>
      <Inventions rules={rules} card={card} disabled={disabled} onChange={onChange} />
    </>
  );
}

/** 写卡。每次改动都进草稿，关掉页面再回来还在 */
export function HeroForm({ desk, onSaved, saveText = '收进名册' }: { desk: HeroDesk; onSaved: (h: Hero) => void; saveText?: string }) {
  const { rules, draft } = desk;
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const box = useRef<HTMLFormElement>(null);
  if (!rules || !draft) return null;
  const { card } = draft, taken = desk.nameTaken(card.name, draft.id), audit = customOf(card).length > 0;
  const problems = [...(taken ? [{ part: 'who' as const, text: `名册里已经有一位${card.name.trim()}，换个名字` }] : []), ...checkCard(rules, card)], attrs = attrLeft(rules, card), points = skillLeft(rules, card);
  const change = (c: Card) => { setError(''); desk.change(c); };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const bad = problems[0];
    if (bad) {
      setTried(true);
      const head = box.current?.querySelector<HTMLElement>(`[data-part=${bad.part}] h3`);
      head?.focus({ preventScroll: true });
      head?.closest('section')?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
      return;
    }
    setBusy(true); setError('');
    try { const hero = await desk.submit(cleanCard(rules, card)); Snd.stamp(); onSaved(hero); } catch (err) { setError(messageOf(err)); }
    setBusy(false);
  };
  return (
    <form className="hx" ref={box} onSubmit={save} noValidate>
      <div className="hx-top">
        <h2>{draft.id ? `修改${draft.from.name}` : '写一位新侠客'}</h2>
        {isDirty(draft) && <button type="button" className="link" disabled={busy} onClick={() => change(copyCard(draft.from))}>恢复到动笔前</button>}
      </div>
      <dl className="hx-sum">
        <div className={attrs < 0 ? 'over' : ''}><dt>属性余点</dt><dd>{attrs}</dd></div>
        <div className={points < 0 ? 'over' : ''}><dt>技能余点</dt><dd>{points}</dd></div>
        <div><dt>生命</dt><dd>{hpOf(card)}</dd></div>
        <div><dt>真气</dt><dd>{qiOf(card)}</dd></div>
      </dl>
      <Editor rules={rules} card={card} disabled={busy} onChange={change} />
      <div className="hx-end">
        <p role="status" className={error || taken || (tried && problems.length) ? 'err' : 'sub'}>
          {busy ? (audit ? '主持正在审这张卡和自创能力，要等一会儿。没通过也不会丢，可以接着改。' : '正在收进名册，主持可能要先看一眼。') : error || problems[0]?.text || (attrs + points > 0 ? '还有余点，可以留着，也可以直接收进名册。' : '配点已核对。')}
        </p>
        <button type="button" className="btn alt" disabled={busy} onClick={desk.close}>{isDirty(draft) ? '先放着' : '返回'}</button>
        <button className="btn" disabled={busy}>{busy ? (audit ? '正在审卡' : '正在保存') : saveText}</button>
      </div>
    </form>
  );
}

/** 已有没写完的新人，又要新开一张时问一句 */
export function DraftClash({ desk }: { desk: HeroDesk }) {
  if (!desk.clash) return null;
  return (
    <Modal label="还有没写完的草稿" onClose={desk.cancelClash}>
      <div className="box">
        <h2>还有一张没写完的卡</h2>
        <p>{desk.unfinished?.card.name.trim() || '没起名字的侠客'}还在草稿里。新开一张会替换掉它。</p>
        <div className="row">
          <button type="button" className="btn" autoFocus onClick={desk.resume}>接着写草稿</button>
          <button type="button" className="btn alt" onClick={desk.replace}>换成新的</button>
        </div>
      </div>
    </Modal>
  );
}
