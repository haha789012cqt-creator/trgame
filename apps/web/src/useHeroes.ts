import { useCallback, useEffect, useRef, useState } from 'react';
import { get, messageOf, post } from './api';
import type { Card, Hero, HeroRules, Invention, Roster } from './contract';
import { copyCard } from './heroRules';
import { readPref, writePref } from './prefs';

/* 规则表人人相同，可以跨页面留着。人物名册只放在组件里，换账号随页面一起卸下 */
let known: HeroRules | null = null;

/** 游戏桌只需要属性名称等规则表 */
export function useHeroRules(): HeroRules | null {
  const [rules, setRules] = useState(known);
  useEffect(() => {
    if (known) return;
    let alive = true;
    void get<Roster>('/heroes').then(r => { known = r.rules; if (alive) setRules(r.rules); }, () => undefined);
    return () => { alive = false; };
  }, []);
  return rules;
}

/** stamp 变化时重取，例如准备状态变了 */
export function useRoster(stamp: string) {
  const [roster, setRoster] = useState<Roster | null>(null);
  const [error, setError] = useState('');
  const turn = useRef(0), alive = useRef(true);
  const reload = useCallback(async (): Promise<Roster | null> => {
    const mine = ++turn.current;
    try {
      const next = await get<Roster>('/heroes');
      known = next.rules;
      if (alive.current && mine === turn.current) { setRoster(next); setError(''); }
      return next;
    } catch (e) {
      if (alive.current && mine === turn.current) setError(messageOf(e));
      return null;
    }
  }, []);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => { void reload(); }, [reload, stamp]);

  const save = useCallback(async (card: Card, old?: { id: string; revision: number }) => {
    const hero = await post<Hero>('/heroes', { card, ...(old ? { id: old.id, revision: old.revision } : {}) });
    turn.current++; // 在途的旧名册不能盖掉刚存下的这位
    if (alive.current) setRoster(r => r && { ...r, heroes: r.heroes.some(h => h.id === hero.id) ? r.heroes.map(h => (h.id === hero.id ? hero : h)) : [hero, ...r.heroes] });
    return hero;
  }, []);
  /** 裁定回来的新版本，直接换进名册 */
  const patch = useCallback((hero: Hero) => {
    turn.current++;
    if (alive.current) setRoster(r => r && { ...r, heroes: r.heroes.map(h => (h.id === hero.id ? hero : h)) });
  }, []);
  return { roster, error, reload, save, patch };
}

/* ---------- 草稿 ---------- */
/** from 是动笔时的样子，用来判断有没有改过，也用来恢复 */
export interface CardDraft { card: Card; from: Card; id?: string; revision?: number }
type Drafts = Record<string, CardDraft>;
const NEW = 'new';
const isCard = (c: unknown): c is Card => {
  const x = c as Partial<Card> | null;
  const own = (v: unknown) => { const i = v as Partial<Invention> | null; return !!i && typeof i.name === 'string' && typeof i.description === 'string' && typeof i.value === 'number' && typeof i.basis === 'string' && (i.kind === 'attribute' || i.kind === 'skill'); };
  return !!x && (x.custom === undefined || (Array.isArray(x.custom) && x.custom.every(own))) && typeof x.name === 'string' && Array.isArray(x.attr) && x.attr.every(n => typeof n === 'number') && !!x.occ && typeof x.occ === 'object';
};
function loadDrafts(key: string): Drafts {
  try {
    const all = JSON.parse(readPref(key) ?? '{}') as Record<string, Partial<CardDraft> | null>;
    return Object.fromEntries(Object.entries(all).filter((e): e is [string, CardDraft] => !!e[1] && isCard(e[1].card) && isCard(e[1].from)));
  } catch { return {}; }
}
export const isDirty = (d: CardDraft) => JSON.stringify(d.card) !== JSON.stringify(d.from);

/** 名册、草稿和正在写的那张卡。人物库和开局前的房间共用；草稿按账号分开存 */
export function useHeroDesk(account: string, stamp = '') {
  const { roster, error, reload, save, patch } = useRoster(stamp);
  const key = `hero-drafts:${account}`;
  const [drafts, setDrafts] = useState<Drafts>(() => loadDrafts(key));
  const [open, setOpen] = useState<string | null>(null);
  const [clash, setClash] = useState<CardDraft | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    writePref(key, JSON.stringify(drafts));
  }, [drafts, key]);

  const rules = roster?.rules ?? null;
  const fits = (d: CardDraft | undefined) => (d && rules && d.card.attr.length === rules.attributes.length ? d : undefined);
  const put = (slot: string, d: CardDraft | null) => setDrafts(now => {
    const next = { ...now };
    if (d) next[slot] = d; else delete next[slot];
    return next;
  });
  const waiting = fits(drafts[NEW]);
  const unfinished = waiting && isDirty(waiting) ? waiting : undefined;

  const start = (d: CardDraft) => { const slot = d.id ?? NEW; put(slot, d); setClash(null); setOpen(slot); };
  /** 名册里已有的名字不能再建，去世的也算 */
  const nameTaken = (name: string, id?: string) => !!name.trim() && !!roster?.heroes.some(h => h.id !== id && h.card.name.trim() === name.trim());
  /** 照着一张卡写新人。已有没写完的新人时先问一句 */
  const create = (from: Card) => {
    // 同名不能再建，照着已有的人写时名字留空
    const card = nameTaken(from.name) ? { ...from, name: '' } : from;
    const d: CardDraft = { card: copyCard(card), from: copyCard(card) };
    if (unfinished) setClash(d); else start(d);
  };
  const edit = (h: Hero) => {
    const old = fits(drafts[h.id]);
    if (old && old.revision === h.revision) { setOpen(h.id); return; }
    start({ card: copyCard(h.card), from: copyCard(h.card), id: h.id, revision: h.revision });
  };
  const draft = open ? fits(drafts[open]) : undefined;
  const change = (card: Card) => { if (open && draft) put(open, { ...draft, card }); };
  const close = () => {
    if (open && draft && !isDirty(draft)) put(open, null);
    setOpen(null);
  };
  /** 存不下时抛出原因，草稿原样留着 */
  const submit = async (card: Card): Promise<Hero> => {
    if (!open || !draft) throw new Error('没有正在写的卡');
    const slot = open, old = draft.id && draft.revision !== undefined ? { id: draft.id, revision: draft.revision } : undefined;
    try {
      const hero = await save(card, old);
      put(slot, null); setOpen(null);
      return hero;
    } catch (e) {
      const now = old && (await reload())?.heroes.find(h => h.id === old.id);
      if (now && old && now.revision !== old.revision) {
        put(slot, { ...draft, revision: now.revision });
        throw new Error(`${messageOf(e)}。这张卡在别处改过，再存一次会用这份覆盖。`);
      }
      throw e;
    }
  };
  return {
    rules, heroes: roster?.heroes ?? [], error, reload, save, patch, nameTaken,
    draft, change, close, submit, create, edit,
    unfinished, resume: () => { setClash(null); setOpen(NEW); }, drop: () => put(NEW, null),
    clash, replace: () => { if (clash) start(clash); }, cancelClash: () => setClash(null),
  };
}
export type HeroDesk = ReturnType<typeof useHeroDesk>;
