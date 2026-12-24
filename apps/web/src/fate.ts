import { post } from './api';
import type { Fate, Hero, LifeEntry } from './contract';

export const FATE: Record<Fate, string> = { new: '新人', active: '正在出场', pending: '待主持裁定', escaped: '已脱身', stranded: '活着，未脱身', dead: '已故' };

/** 旧档没有 fate 时，按留下的痕迹推断；只知道不能再出场的，不说成去世 */
export const fateOf = (h: Hero): Fate => h.fate ?? (h.lost ? 'stranded' : h.busyCode ? 'active' : h.tales.length || h.life?.length ? 'escaped' : 'new');

/** 能带进新局，也能照着写新人的，只有闲着的新人和脱身的人 */
export const isFree = (h: Hero) => { const f = fateOf(h); return (f === 'new' || f === 'escaped') && !h.busyCode && !h.lost; };

/* 同一位侠客同时只发一次裁定请求，来回切页面也共用这一次 */
const flights = new Map<string, Promise<Hero>>();
export function resolveHero(id: string): Promise<Hero> {
  const on = flights.get(id);
  if (on) return on;
  const p = post<Hero>(`/heroes/${encodeURIComponent(id)}/resolve`, {}).finally(() => flights.delete(id));
  flights.set(id, p);
  return p;
}

/** 最近的一章；给了房间码就只看那一局的 */
export const lastLife = (h: Hero, code?: string): LifeEntry | undefined => { const l = (h.life ?? []).filter(e => !code || e.code === code); return l[l.length - 1]; };
