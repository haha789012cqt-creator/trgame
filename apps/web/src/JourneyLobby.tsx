import { useState } from 'react';
import type { Hero } from './contract';
import { Beginnings, HeroBody, HeroLine } from './HeroCards';
import { DraftClash, HeroForm } from './HeroForm';
import { Chat, Invite, Members, minOf } from './Lobby';
import { goLibrary } from './nav';
import type { RoomProps } from './RoomPage';
import { Snd } from './sound';
import { storyOf } from './stories';
import { useHeroDesk } from './useHeroes';

/** 新本的开局前：带一位自己的侠客，席位由服务器安排 */
export function JourneyLobby({ account, ...props }: RoomProps & { account: string }) {
  const { room, busy, command } = props;
  const me = room.members.find(m => m.id === room.me), ready = !!me?.ready;
  const desk = useHeroDesk(account, ready ? 'ready' : 'idle');
  const { rules, heroes, reload } = desk;
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const mine = (h: Hero) => !h.busyCode || h.busyCode === room.code;
  const alive = heroes.filter(h => !h.lost), usable = alive.filter(mine), away = alive.filter(h => !mine(h));
  const chosen = usable.find(h => h.id === (ready ? room.journey?.heroId : picked));
  const card = ready ? room.card ?? chosen?.card : chosen?.card;

  const readyCount = room.members.filter(m => m.ready).length, present = room.members.length;
  const lacking = Math.max(0, minOf(room) - present), startable = lacking === 0 && readyCount === present;
  const working = ['ready', 'unready', 'start', 'leave'].some(k => busy.has(k));
  const writing = !!desk.draft;

  const take = (h: Hero) => { setPicked(h.id); setAdding(false); };
  const status = () => {
    if (ready) {
      if (lacking) return `${readyCount}/${present} 已准备，还差 ${lacking} 人才能开局`;
      if (!startable) return `${readyCount}/${present} 已准备，等朋友选好就能开局`;
      return me?.host ? (present < room.capacity ? `${present} 人已就位，现在就能开局` : '可以开局了') : '都准备好了，等房主开局';
    }
    if (writing) return '写完这张卡，再决定带谁出发';
    return chosen ? `带${chosen.card.name}出发` : '先挑一位侠客';
  };
  const go = async () => {
    if (!chosen) return;
    if (await command('ready', { heroId: chosen.id, revision: chosen.revision })) Snd.stamp(); else void reload();
  };

  const body = () => {
    if (!rules) return desk.error ? <><p className="err" role="alert">{desk.error}</p><button type="button" className="btn alt" onClick={() => void reload()}>重新连接</button></> : <div className="busy"><i /><p>正在翻名册</p></div>;
    if (ready) return card ? <><p className="sub">想换人，先取消准备。</p><HeroBody rules={rules} card={card} hero={chosen} /></> : null;
    if (writing) return <HeroForm key={desk.draft?.id ?? 'new'} desk={desk} saveText="收好，选这位" onSaved={take} />;
    const start = adding || !usable.length;
    return (
      <>
        {desk.error && <p className="err" role="alert">{desk.error} <button type="button" className="link" onClick={() => void reload()}>重新连接</button></p>}
        {usable.length > 0 && (
          <ul className="hero-grid pick">
            {usable.map(h => <li key={h.id}><button type="button" className="hero-card hero-face" aria-pressed={chosen?.id === h.id} disabled={working} onClick={() => { Snd.tap(); take(h); }}><HeroLine rules={rules} card={h.card} note={h.tales.length ? `走过 ${h.tales.length} 段故事` : undefined} /></button></li>)}
          </ul>
        )}
        {away.length > 0 && <p className="sub">{away.map(h => h.card.name).join('、')}正在别的局里，暂时不能带。</p>}
        {usable.length > 0 && <button type="button" className="btn alt add-hero" aria-expanded={start} onClick={() => setAdding(!adding)}>{start ? '收起' : '添一位新侠客'}</button>}
        {start && <Beginnings desk={desk} disabled={working} onSaved={take} />}
        {!start && chosen && <div className="picked"><HeroBody rules={rules} card={chosen.card} hero={chosen} /></div>}
      </>
    );
  };

  return (
    <>
      <div className="room">
        <aside className="rl">
          <h2>{storyOf(room.story).title}</h2>
          <Invite code={room.code} />
          <Members room={room} />
          {room.capacity === 1 ? <div className="grow" /> : <Chat {...props} />}
          <button type="button" className="link leave" disabled={working} onClick={() => void command('leave').then(ok => { if (ok) goLibrary(); })}>离开房间</button>
        </aside>
        <section className="rmain">
          <div className="rhead"><h1>{ready ? '这一局，你是' : '带哪位侠客出发？'}</h1>{!ready && !writing && <p className="sub">选中不会占用，点「带上并准备」才算定下。</p>}</div>
          <div className="journey-pick">{body()}</div>
          <DraftClash desk={desk} />
        </section>
      </div>
      <div className="rbar">
        <p role="status">{status()}</p>
        {ready ? (
          <>
            <button key="un" type="button" className="btn alt" disabled={working} onClick={() => void command('unready')}>取消准备</button>
            {me?.host && <button key="start" type="button" className="btn" disabled={working || !startable} onClick={() => void command('start')}>{busy.has('start') ? '正在开局' : '开局'}</button>}
          </>
        ) : <button key="go" type="button" className="btn" disabled={working || !chosen || writing} onClick={() => void go()}>{busy.has('ready') ? '正在准备' : '带上并准备'}</button>}
      </div>
    </>
  );
}
