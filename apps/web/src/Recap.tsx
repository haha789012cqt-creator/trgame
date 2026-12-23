import { Cover } from './art';
import { Feed } from './Feed';
import { goLibrary } from './nav';
import type { RoomProps } from './RoomPage';

export function Recap({ room, busy, command, onBack }: RoomProps & { onBack: () => void }) {
  const votes = room.votes ?? 0, all = room.members.length;
  const nums: [number, string][] = [
    [Math.max(0, room.total - room.left), '用掉的时段'],
    [room.feed.filter(l => l.roll).length, '你看到的检定'],
    [room.feed.filter(l => l.private).length, '只给你的纸条'],
  ];
  return (
    <div className="rec">
      <section className="rs">
        <div className="ec"><Cover story={room.story} /><h1>{room.ending || '这一局结束了'}</h1></div>
        {room.summary && <p className="lead">{room.summary}</p>}
        <dl className="nums">{nums.map(([n, t]) => <div key={t}><dd>{n}</dd><dt>{t}</dt></div>)}</dl>
        <div className="row"><button type="button" className="btn" onClick={goLibrary}>返回书架</button><button type="button" className="btn alt" onClick={onBack}>回到桌边</button></div>
        <div className="secret">
          <h2>想知道全部真相吗？</h2>
          {room.reveal ? <p className="truth">{room.reveal}</p> : (
            <>
              <p className="sub">{all > 1 ? '主持底稿默认保密。所有人都同意才会公开。' : '主持底稿默认保密，你同意后就会公开。'}</p>
              <button type="button" className="btn alt" disabled={room.voted || busy.has('vote')} onClick={() => void command('vote')}>{room.voted ? `已同意，${votes}/${all}` : votes > 0 ? `我也同意公开，${votes}/${all}` : '提议公开'}</button>
            </>
          )}
        </div>
      </section>
      <section>
        <div className="shead"><h2>你的这一局</h2><p className="sub">只列出你当时能看到的内容。</p></div>
        <div id="feed" className="stat"><Feed lines={room.feed} members={room.members} /></div>
      </section>
    </div>
  );
}
