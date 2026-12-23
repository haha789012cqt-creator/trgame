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
            {m.hp !== undefined && <em>{Math.max(0, m.hp)}{m.maxHp ? `/${m.maxHp}` : ''}</em>}
          </li>
        );
      })}
    </ul>
  );
}

/** 当前怪物：名称、血量、下一步意图，贴在剧情上方 */
export function BattleBar({ battle }: { battle: NonNullable<Room['battle']> }) {
  return (
    <section className="battle" aria-label="战斗">
      <div className="foe"><b>{battle.name}</b><span>第 {battle.round} 回合</span></div>
      <div className="foe-hp"><HpBar hp={battle.hp} max={battle.maxHp} label={`${battle.name}生命`} /><em aria-hidden="true">{Math.max(0, battle.hp)}/{battle.maxHp}</em></div>
      {battle.intent && <p><small>下一步</small>{battle.intent}</p>}
    </section>
  );
}
