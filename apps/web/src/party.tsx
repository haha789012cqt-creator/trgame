import { useLayoutEffect, useRef } from 'react';
import { Badge } from './art';
import type { Room } from './contract';
import { storyOf } from './stories';
import { vars } from './ui';

export const nameOf = (m: Room['members'][number]) => m.name || m.nick;
const ratio = (n: number, max: number) => (max > 0 ? Math.max(0, Math.min(1, n / max)) : 0);

/** 血条。数字始终写在旁边或无障碍文本里，不只靠颜色 */
export function HpBar({ hp, max, label }: { hp?: number; max?: number; label: string }) {
  if (hp === undefined || !max) return null;
  const r = ratio(hp, max);
  return <span className={`hpbar ${r <= 1 / 3 ? 'low' : ''}`} role="img" aria-label={`${label} ${Math.max(0, hp)}/${max}`} style={vars({ '--r': r })} />;
}

/** 队伍一览：手机上的资料页，和观战者的角色页 */
export function Party({ room }: { room: Room }) {
  return (
    <ul className="party">
      {room.members.map(m => {
        const job = room.seats.find(s => s.id === m.seat)?.job;
        return (
          <li key={m.id} className={m.online ? '' : 'off'}>
            {m.seat ? <Badge seat={m.seat} spot={storyOf(room.story).spot} /> : <i className="nobody" />}
            <div>
              <b>{nameOf(m)}{m.id === room.me && <small>你</small>}</b>
              <span>{[m.name && m.nick !== m.name ? m.nick : '', job, m.online ? '' : '离线'].filter(Boolean).join('，')}</span>
              <HpBar hp={m.hp} max={m.maxHp} label="生命" />
            </div>
            {m.hp !== undefined && <em>{hpText(m.hp, m.maxHp, room)}</em>}
          </li>
        );
      })}
    </ul>
  );
}

/** 归零是倒地，不等于去世；结团后的去向另有结论 */
export const hpText = (hp: number, max: number | undefined, room: Room) => `${Math.max(0, hp)}${max ? `/${max}` : ''}${hp <= 0 && room.phase === 'play' ? '，倒地' : ''}`;

/** 当前怪物：名称、血量、下一步意图，贴在剧情上方 */
export function BattleBar({ battle, aim }: { battle: NonNullable<Room['battle']>; aim?: string }) {
  const list=useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const el=list.current, picked=el?.querySelector<HTMLElement>('.aim');
    if (!el || !picked) return;
    if (el.scrollWidth>el.clientWidth) el.scrollLeft += picked.getBoundingClientRect().left - el.getBoundingClientRect().left;
    else if(el.scrollHeight>el.clientHeight) el.scrollTop += picked.getBoundingClientRect().top-el.getBoundingClientRect().top;
  },[aim,battle.round]);
  if (battle.foes?.length) {
    return (
      <section className="battle many" aria-label="战斗">
        <p className="round"><b>第 {battle.round} 回合</b>还有 {battle.foes.filter(f => f.hp > 0).length} 个对手</p>
        <ul ref={list} tabIndex={0} aria-label="对手">
          {battle.foes.map(f => (
            <li key={f.id} className={`${f.hp <= 0 ? 'gone' : ''} ${f.id === aim ? 'aim' : ''}`}>
              <div className="foe"><b>{f.name}</b>{f.id === aim && <small>目标</small>}</div>
              {f.hp > 0 ? <div className="foe-hp"><HpBar hp={f.hp} max={f.maxHp} label={`${f.name}生命`} /><em aria-hidden="true">{f.hp}/{f.maxHp}</em></div> : <span className="foe-out">已经倒下</span>}
              {f.hp > 0 && f.intent && <p>{f.intent} · 敏捷 {f.dex} · 闪避 {f.dodge}</p>}
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section className="battle" aria-label="战斗">
      <div className="foe"><b>{battle.name}</b><span>第 {battle.round} 回合</span></div>
      <div className="foe-hp"><HpBar hp={battle.hp} max={battle.maxHp} label={`${battle.name}生命`} /><em aria-hidden="true">{Math.max(0, battle.hp)}/{battle.maxHp}</em></div>
      {battle.intent && <p><small>下一步</small>{battle.intent}</p>}
    </section>
  );
}
