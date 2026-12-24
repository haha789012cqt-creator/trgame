import { useState } from 'react';
import type { Hero } from './contract';
import { Beginnings, HeroBody, HeroLine } from './HeroCards';
import { DraftClash, HeroForm } from './HeroForm';
import { canEdit } from './heroRules';
import { goRoom } from './nav';
import { Snd } from './sound';
import { Modal } from './ui';
import { useHeroDesk, type HeroDesk } from './useHeroes';

const noteOf = (h: Hero) => (h.lost ? '仍困在城里，暂不能再出场' : h.busyCode ? '正在一局里' : h.tales.length ? `走过 ${h.tales.length} 段故事` : '还没有出过场');

function Sheet({ desk, hero, onClose }: { desk: HeroDesk; hero: Hero; onClose: () => void }) {
  const { rules } = desk, code = hero.busyCode;
  if (!rules) return null;
  const leave = (then: () => void) => () => { onClose(); then(); };
  return (
    <Modal label={hero.card.name} onClose={onClose}>
      <div className="hero-sheet">
        <div className="hs-body" tabIndex={0} aria-label="人物卡">
          {hero.lost && <p className="hs-note">这位侠客暂时无法再出场。可以在下方查看最后的去向。</p>}
          <HeroBody rules={rules} card={hero.card} hero={hero} />
        </div>
        <div className="hs-foot">
          {code && <button type="button" className="btn" onClick={() => goRoom(code)}>回到这一局</button>}
          {canEdit(hero) && <button type="button" className="btn" onClick={leave(() => desk.edit(hero))}>修改</button>}
          <button type="button" className="btn alt" onClick={leave(() => desk.create(hero.card))}>照着写新人</button>
          <button type="button" className="btn alt" onClick={onClose}>关上</button>
          {!canEdit(hero) && <p className="sub">出过场或正在局里的卡不能改。照着写新人时，只带走最初的卡，不带成长和经历。</p>}
        </div>
      </div>
    </Modal>
  );
}

/** 我的侠客 */
export function Heroes({ account }: { account: string }) {
  const desk = useHeroDesk(account);
  const [open, setOpen] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const { rules, heroes } = desk, shown = heroes.find(h => h.id === open);
  if (!rules) {
    return <div className="void">{desk.error ? <><p className="err" role="alert">{desk.error}</p><button type="button" className="btn" onClick={() => void desk.reload()}>重新连接</button></> : <div className="busy"><i /><p>正在翻名册</p></div>}</div>;
  }
  const saved = (h: Hero) => { setSaid(`${h.card.name}已收进名册，开局时可以带上。`); window.scrollTo(0, 0); };
  if (desk.draft) return <div className="hall"><HeroForm key={desk.draft.id ?? 'new'} desk={desk} onSaved={saved} /></div>;
  return (
    <div className="hall">
      <div className="hall-head"><h1>我的侠客</h1><p className="sub">同一位侠客可以走过许多故事，成长和经历都会记下来。</p></div>
      {desk.error && <p className="err" role="alert">{desk.error} <button type="button" className="link" onClick={() => void desk.reload()}>重新连接</button></p>}
      <p className="hall-said" role="status">{said}</p>
      {heroes.length > 0 ? (
        <ul className="hero-grid mine">
          {heroes.map(h => (
            <li key={h.id} className={`hero-card ${h.lost ? 'lost' : ''}`}>
              <button type="button" className="hero-face" onClick={() => { Snd.tap(); setOpen(h.id); }}><HeroLine rules={rules} card={h.card} note={noteOf(h)} /></button>
              {h.busyCode && <button type="button" className="link" onClick={() => { if (h.busyCode) goRoom(h.busyCode); }}>回到这一局</button>}
            </li>
          ))}
        </ul>
      ) : <p className="empty">名册还空着。挑一位现成的，或者自己写一位。</p>}
      <section className="hall-new"><h2>添一位侠客</h2><Beginnings desk={desk} onSaved={saved} /></section>
      {shown && <Sheet desk={desk} hero={shown} onClose={() => setOpen(null)} />}
      <DraftClash desk={desk} />
    </div>
  );
}
