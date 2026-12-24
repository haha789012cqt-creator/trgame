import { resolveHero } from './fate';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Room } from './contract';
import { MyDice } from './damage';
import { JourneyLobby } from './JourneyLobby';
import { defaultNick, NICK_MAX } from './Library';
import { Lobby, WaitingRoom } from './Lobby';
import { goAdmin, goLibrary, type Page, type Where } from './nav';
import { readPref, writePref } from './prefs';
import { Recap } from './Recap';
import { Table } from './Table';
import { Modal } from './ui';
import { useReveal } from './useReveal';
import { useRoom, type Command } from './useRoom';

export interface RoomProps { room: Room; busy: ReadonlySet<string>; command: Command }
/** 骰子动画开关。关掉后自己的检定直接显示结果 */
export interface DicePref { fast: boolean; setFast: (fast: boolean) => void }

function JoinDialog({ code, homeName, busy, serverError, onJoin }: { code: string; homeName: string; busy: boolean; serverError: string; onJoin: (nick: string) => Promise<boolean> }) {
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState('');
  const nick = typed ?? defaultNick(homeName); // 名字可能比弹窗晚到
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = nick.trim();
    if (!name) { setError('先填个昵称'); return; }
    if (await onJoin(name)) writePref('nick', name);
  };
  return (
    <Modal label="加入房间" onClose={goLibrary}>
      <form className="box" onSubmit={submit}>
        <h2>坐到这一桌</h2>
        <p className="inv"><span>房间码</span><b>{code}</b></p>
        <label className="fld">你的昵称<input autoFocus value={nick} maxLength={NICK_MAX} autoComplete="nickname" onChange={e => { setTyped(e.target.value); setError(''); }} /></label>
        {(error || serverError) && <p className="err" role="alert">{error || serverError}</p>}
        <div className="row">
          <button className="btn" disabled={busy}>{busy ? '正在入座' : '加入房间'}</button>
          <button type="button" className="btn alt" onClick={goLibrary}>返回书架</button>
        </div>
      </form>
    </Modal>
  );
}

export function RoomPage({ code, account, homeName, setWhere, onError, adminWatch = false, onDenied }: { code: string; account: string; homeName: string; setWhere: (w: Where) => void; onError: (m: string) => void; adminWatch?: boolean; onDenied?: () => void }) {
  const [joinError, setJoinError] = useState('');
  // 连续剧本里行动或插话被拒，原因留在输入框旁边，不用一闪而过的提示
  const inline = useRef<string[]>([]);
  const { room, status, quiet, message, offline, busy, refusal, forgive, command, join, refresh } = useRoom(code, (m, kind) => {
    if (kind === 'denied') onDenied?.(); else if (kind === 'join') setJoinError(m); else if (!inline.current.includes(kind)) onError(m);
  }, adminWatch);
  const flowing = !!room?.flow && room.phase === 'play' && !room.spectator, casting = !!room?.journey && room.phase === 'lobby';
  useEffect(() => { inline.current = flowing ? ['submit', 'intervene'] : casting ? ['ready'] : []; }, [flowing, casting]);
  const [fast, saveFast] = useState(() => readPref('dice') === 'fast');
  const setFast = (on: boolean) => { saveFast(on); writePref('dice', on ? 'fast' : 'full'); };
  const watching = adminWatch || !!room?.spectator;
  // 服务器已经过滤过，观战视角再挡一层私密记录
  const feed = useMemo(() => {
    const open = watching ? (room?.feed ?? []).filter(l => !l.private) : room?.feed ?? [];
    // 管理观战里没有「自己的骰子」，都按旁观者的样子放
    return adminWatch ? open.map(l => (l.mine ? { ...l, mine: false } : l)) : open;
  }, [room, watching, adminWatch]);
  const reveal = useReveal(feed, quiet, !!room && room.phase !== 'lobby', fast);
  // 进来时已经结束就直接看复盘；在桌边等到结局的，自己点过去
  const [recap, setRecap] = useState<boolean | null>(null);
  const phase = room?.phase;
  const heroId = room?.journey?.heroId;
  const previousPhase = useRef(phase);
  useEffect(() => {
    // Trigger only for the logged-in participant whose own table just finished.
    if (previousPhase.current === 'play' && phase === 'end' && heroId && !watching) {
      void resolveHero(heroId).then(() => refresh(), () => undefined);
    }
    previousPhase.current = phase;
  }, [phase, heroId, watching, refresh]);
  if (phase && recap === null) setRecap(phase === 'end');

  const story = room?.story;
  const page: Page = phase === 'lobby' ? 'room' : phase === 'end' && recap ? 'recap' : phase ? 'table' : 'library';
  useEffect(() => { setWhere({ page, story, code: story && code, watching }); }, [page, story, code, watching, setWhere]);

  if (status === 'join' && !adminWatch) {
    return (
      <div className="void">
        <JoinDialog code={code} homeName={homeName} busy={busy.has('join')} serverError={joinError} onJoin={nick => { setJoinError(''); return join(nick); }} />
      </div>
    );
  }
  if (!room) {
    return (
      <div className="void">
        {status === 'loading'
          ? <div className="busy"><i /><p>正在找这个房间</p></div>
          : <><h1>进不去这个房间</h1><p className="err" role="alert">{message}</p><div className="row"><button type="button" className="btn" onClick={() => void refresh()}>再试一次</button><button type="button" className="btn alt" onClick={adminWatch ? goAdmin : goLibrary}>{adminWatch ? '回到房间管理' : '返回书架'}</button></div></>}
      </div>
    );
  }
  const props: RoomProps = { room, busy, command };
  const me = room.members.find(m => m.id === room.me);
  return (
    <>
      {offline && <p className="offline" role="status">连接断开，正在重新连接</p>}
      {adminWatch ? <div className="watching adm-bar" role="note"><span><b>管理观战</b>只能看公开的剧情和检定</span><button type="button" className="link" onClick={goAdmin}>回到房间管理</button></div> : watching && <p className="watching" role="note"><b>观战</b>只能看公开的剧情和检定</p>}
      {page === 'room' ? (watching ? <WaitingRoom room={room} /> : room.journey ? <JourneyLobby {...props} account={account} refusal={refusal} forgive={forgive} /> : <Lobby {...props} />) : page === 'recap' ? <Recap {...props} refresh={() => void refresh()} onBack={() => setRecap(false)} /> : <Table {...props} reveal={reveal} fast={fast} setFast={setFast} onRecap={() => setRecap(true)} refusal={refusal} forgive={forgive} />}
      {page === 'table' && reveal.myRoll && <MyDice key={reveal.currentKey} line={reveal.myRoll} who={me?.name || me?.nick || '你'} onDone={reveal.next} onFast={() => setFast(true)} />}
    </>
  );
}
