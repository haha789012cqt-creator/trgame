import { useState, type FormEvent } from 'react';
import { messageOf, post } from './api';
import { Cover } from './art';
import type { Home, Room, Story } from './contract';
import { goRoom } from './nav';
import { readPref, writePref } from './prefs';
import { Snd } from './sound';
import { STORIES } from './stories';
import { Modal, vars } from './ui';

export const NICK_MAX = 12;
export const defaultNick = (homeName: string) => (homeName || readPref('nick') || '').slice(0, NICK_MAX);
const PHASES: Record<string, string> = { lobby: '等人入座', play: '进行中', end: '已经结束' };
const phaseText = (r: Home['rooms'][number]) => [PHASES[r.phase], r.phase === 'play' ? r.clock : ''].filter(Boolean).join('，');

function JoinForm() {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) { setMsg('房间码是六位字母和数字'); return; }
    goRoom(code);
  };
  return (
    <section className="join">
      <h2>朋友发来了房间码？</h2>
      <form id="joinf" onSubmit={submit}>
        <input
          id="code" value={code} maxLength={12} placeholder="六位房间码" aria-label="六位房间码" autoComplete="off" autoCapitalize="characters" spellCheck={false}
          onChange={e => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)); setMsg(''); }}
        />
        <button className="btn alt">进入房间</button>
      </form>
      <p className={`sub ${msg ? 'err' : ''}`} role={msg ? 'alert' : undefined}>{msg || '不用注册，填个昵称就能坐下。'}</p>
    </section>
  );
}

function Book({ story, homeName, onClose }: { story: Story; homeName: string; onClose: () => void }) {
  const s = STORIES[story];
  const [nick, setNick] = useState(() => defaultNick(homeName));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const create = async (e: FormEvent) => {
    e.preventDefault();
    const name = nick.trim();
    if (!name) { setError('先填个昵称'); return; }
    if (busy) return;
    setBusy(true); setError('');
    try {
      const room = await post<Room>('/rooms', { story, nick: name });
      writePref('nick', name);
      goRoom(room.code);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };
  return (
    <Modal label={s.title} onClose={onClose}>
      <div className="spread" style={vars({ '--spot': s.spot })}>
        <div className="leaf"><Cover story={story} /></div>
        <form className="page" onSubmit={create}>
          <h2>{s.title}</h2>
          <p className="sub">{s.playersLabel}，{s.genre}，{s.time}</p>
          <div className="intro">{s.intro.map(p => <p key={p}>{p}</p>)}</div>
          <ul className="ticks">{s.rules.map(r => <li key={r}>{r}</li>)}</ul>
          <label className="fld">你的昵称<input value={nick} maxLength={NICK_MAX} autoComplete="nickname" onChange={e => { setNick(e.target.value); setError(''); }} /></label>
          {error && <p className="err" role="alert">{error}</p>}
          <div className="row">
            <button className="btn" disabled={busy}>{busy ? '正在开房间' : s.players > 1 ? '开一个房间' : '开始单人局'}</button>
            <button type="button" className="btn alt" onClick={onClose}>返回书架</button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

export function Library({ home, error, onRetry }: { home: Home | null; error: string; onRetry: () => void }) {
  const [open, setOpen] = useState<Story | null>(null);
  const rooms = home?.rooms ?? [];
  const ids = Object.keys(home?.catalog ?? {});
  const featured = ids[0];
  if (!featured) return <div className="void">暂无可开的剧本</div>;
  const last = rooms.find(r => r.phase !== 'end') ?? rooms[0];
  const rest = rooms.filter(r => r !== last);
  return (
    <div className="lib">
      {last ? (
        <section className="cont">
          <div className="cpic"><Cover story={last.story} /></div>
          <div>
            <h1>{last.phase === 'end' ? '上次的结局' : '接着上次的地方'}</h1>
            <p className="q">《{last.title || STORIES[last.story].title}》</p>
            <p className="sub">房间 {last.code}，{phaseText(last)}</p>
            <button type="button" className="btn" onClick={() => goRoom(last.code)}>{last.phase === 'end' ? '看复盘' : last.phase === 'lobby' ? '回到房间' : '回到桌边'}</button>
          </div>
        </section>
      ) : (
        <section className="cont">
          <div className="cpic"><Cover story={featured} /></div>
          <div>
            <h1>找个剧本，坐下来跑一局</h1>
            {error
              ? <><p className="err" role="alert">{error}</p><button type="button" className="btn" onClick={onRetry}>重新连接</button></>
              : <><p className="q">{home?.ai ? "和朋友一起探索，或独自接听一通来自过去的呼唤。AI 主持已就绪。" : "选好角色就能开始。支持单人冒险和四人合作。"}</p><button type="button" className="btn" onClick={() => { Snd.tap(); setOpen(featured); }}>翻开《{STORIES[featured].title}》</button></>}
          </div>
        </section>
      )}
      <JoinForm />
      {rest.length > 0 && (
        <section className="more">
          <h2>其他房间</h2>
          <ul>{rest.map(r => (
            <li key={r.code}><button type="button" onClick={() => goRoom(r.code)}><b>{r.title || STORIES[r.story].title}</b><span>{phaseText(r)}</span><i>{r.code}</i></button></li>
          ))}</ul>
        </section>
      )}
      <section className="shelf">
        <div className="shead"><h2>挑一个剧本</h2></div>
        <div className="books">
          {ids.map(id => (
            <button type="button" className="book" key={id} onClick={() => { Snd.tap(); setOpen(id); }}>
              <span className="bc"><Cover story={id} /></span>
              <b>{STORIES[id].title}</b>
              <span className="sub">{STORIES[id].playersLabel}，{STORIES[id].genre}，{STORIES[id].time}</span>
            </button>
          ))}
        </div>
      </section>
      {open && <Book story={open} homeName={home?.name ?? ''} onClose={() => setOpen(null)} />}
    </div>
  );
}
