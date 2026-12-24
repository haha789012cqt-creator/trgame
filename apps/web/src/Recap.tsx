import { useCallback } from 'react';
import { Cover } from './art';
import type { Hero, Journey } from './contract';
import { Feed } from './Feed';
import { lastLife } from './fate';
import { FateTag, Resolve } from './Life';
import { goArchive, goHeroes, goLibrary } from './nav';
import type { RoomProps } from './RoomPage';
import { isFlow } from './stories';
import { useRoster } from './useHeroes';

/** 自己这位侠客的结局。去向还没写定时，打开复盘会自动请主持裁定一次 */
function Destiny({ journey, code, name, refresh }: { journey: Journey; code: string; name: string; refresh: () => void }) {
  const { roster, patch } = useRoster(`end:${code}`);
  const hero = roster?.heroes.find(h => h.id === journey.heroId), entry = hero && lastLife(hero, code);
  const waiting = entry ? entry.pending : journey.fate === 'pending', fate = entry?.fate ?? journey.fate;
  const gains = Object.entries(journey.gains ?? {}).filter(([, n]) => n), outcome = entry && !entry.pending ? entry.reason : journey.outcome || entry?.reason;
  const done = useCallback((h: Hero) => { patch(h); refresh(); }, [patch, refresh]);
  if (!fate && !outcome && !gains.length) return null;
  return (
    <section className={`fate ${fate ? `f-${fate}` : ''}`}>
      <h2>{name || '这位侠客'}的去向{fate && <FateTag fate={fate} />}</h2>
      {fate === 'dead' && <p className="life-end">{name || '这位侠客'}死在了这一局里。</p>}
      {outcome && <p>{outcome}</p>}
      {entry?.text && !entry.pending && <p className="life-text">{entry.text}</p>}
      {waiting && journey.heroId && <Resolve heroId={journey.heroId} auto={`${code}:${journey.heroId}`} onDone={done} />}
      {gains.length > 0 && <dl className="grown">{gains.map(([k, n]) => <div key={k}><dt>{k}</dt><dd>{n > 0 ? `+${n}` : n}</dd></div>)}</dl>}
    </section>
  );
}

export function Recap({ room, busy, command, onBack, refresh }: RoomProps & { onBack: () => void; refresh: () => void }) {
  const votes = room.votes ?? 0, all = room.members.length, watching = !!room.spectator;
  const journey = watching ? undefined : room.journey;
  const feed = watching ? room.feed.filter(l => !l.private) : room.feed;
  const nums: [number, string][] = [[feed.filter(l => l.roll).length, watching ? '公开检定' : '你看到的检定']];
  if (room.total > 0 && !isFlow(room.story)) nums.unshift([Math.max(0, room.total - room.left), '用掉的时段']);
  if (!watching) nums.push([feed.filter(l => l.private).length, '只给你的纸条']);
  return (
    <div className="rec">
      <section className="rs">
        <div className="ec"><Cover story={room.story} /><h1>{room.ending || '这一局结束了'}</h1></div>
        {room.summary && <p className="lead">{room.summary}</p>}
        {journey && <Destiny journey={journey} code={room.code} name={room.card?.name ?? ''} refresh={refresh} />}
        <dl className="nums">{nums.map(([n, t]) => <div key={t}><dd>{n}</dd><dt>{t}</dt></div>)}</dl>
        {journey && journey.fate !== 'pending' && <p className="sub">成长和经历已经记进名册。</p>}
        <div className="row">{journey && <button type="button" className="btn" onClick={goHeroes}>看我的侠客</button>}<button type="button" className={`btn ${journey ? 'alt' : ''}`} onClick={goLibrary}>返回书架</button><button type="button" className="btn alt" onClick={onBack}>回到桌边</button>{!watching && <button type="button" className="link" onClick={goArchive}>去档案里导出</button>}</div>
        {!watching && <div className="secret">
          <h2>想知道全部真相吗？</h2>
          {room.reveal ? <p className="truth">{room.reveal}</p> : (
            <>
              <p className="sub">{all > 1 ? '主持底稿默认保密。所有人都同意才会公开。' : '主持底稿默认保密，你同意后就会公开。'}</p>
              <button type="button" className="btn alt" disabled={room.voted || busy.has('vote')} onClick={() => void command('vote')}>{room.voted ? `已同意，${votes}/${all}` : votes > 0 ? `我也同意公开，${votes}/${all}` : '提议公开'}</button>
            </>
          )}
        </div>}
      </section>
      <section>
        <div className="shead"><h2>{watching ? '公开记录' : '你的这一局'}</h2><p className="sub">{watching ? '私密内容只有玩家自己能看到。' : '只列出你当时能看到的内容。'}</p></div>
        <div id="feed" className="stat"><Feed lines={feed} members={room.members} /></div>
      </section>
    </div>
  );
}
