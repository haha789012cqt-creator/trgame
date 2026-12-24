import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, get, messageOf } from './api';
import type { AdminPage, AdminRoomEntry, Room } from './contract';
import { goAdminWatch, goLibrary } from './nav';

type Phase = Room['phase'];
const FILTERS: [Phase | '', string][] = [['', '全部'], ['play', '进行中'], ['lobby', '等人入座'], ['end', '已结束']];
const PHASE: Record<Phase, string> = { play: '进行中', lobby: '等人入座', end: '已结束' };
const GO: Record<Phase, string> = { play: '直接观战', lobby: '旁观等候室', end: '看公开复盘' };

/* 不指定时区，按这台设备的本地时间显示 */
const day = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const clock = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dateOf = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : day.format(d); };

/* 看完一局回来，筛选还在。只记条件不记数据，换了账号就不用 */
let kept: { account: string; q: string; phase: Phase | '' } = { account: '', q: '', phase: '' };

function placeOf(e: AdminRoomEntry) {
  if (e.phase === 'end') return e.ending ? `结局：${e.ending}` : '没有公开结局';
  if (e.phase === 'lobby') return '还没开局';
  return e.scene ? `当前地点：${e.scene}` : '还没有公开地点';
}

/** 房间管理：只读列表，从这里进入管理观战。只有管理员会挂载 */
export function AdminRooms({ account, onDenied }: { account: string; onDenied: () => void }) {
  const [start] = useState(() => (kept.account === account ? kept : { account, q: '', phase: '' as const }));
  const [typed, setTyped] = useState(start.q);
  const [q, setQ] = useState(start.q);
  const [phase, setPhase] = useState<Phase | ''>(start.phase);
  const [entries, setEntries] = useState<AdminRoomEntry[] | null>(null);
  const [counts, setCounts] = useState<AdminPage['counts'] | null>(null);
  const [next, setNext] = useState<string | undefined>();
  const [at, setAt] = useState<Date | null>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState<{ text: string; cursor?: string } | null>(null);
  const [denied, setDenied] = useState(false);
  const turn = useRef(0);

  useEffect(() => {
    const t = window.setTimeout(() => setQ(typed.trim()), 350);
    return () => window.clearTimeout(t);
  }, [typed]);
  useEffect(() => { kept = { account, q, phase }; }, [account, q, phase]);

  const load = useCallback(async (cursor?: string) => {
    const mine = ++turn.current, query = new URLSearchParams();
    if (q) query.set('q', q);
    if (phase) query.set('phase', phase);
    if (cursor) query.set('cursor', cursor);
    const tail = query.toString();
    setBusy(true); setFailed(null);
    try {
      const page = await get<AdminPage>(`/admin/rooms${tail ? `?${tail}` : ''}`);
      if (mine !== turn.current) return;
      setEntries(old => {
        if (!cursor || !old) return page.entries;
        const had = new Set(old.map(e => e.code));
        return [...old, ...page.entries.filter(e => !had.has(e.code))];
      });
      setCounts(page.counts); setNext(page.next); setDenied(false);
      if (!cursor) setAt(new Date());
    } catch (e) {
      if (mine !== turn.current) return;
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        // 权限没了，已经列出来的也立刻收走
        setEntries(null); setCounts(null); setNext(undefined); setAt(null); setDenied(true);
        onDenied();
      } else setFailed({ text: messageOf(e), cursor });
    }
    setBusy(false);
  }, [q, phase, onDenied]);
  useEffect(() => {
    setEntries(null); setNext(undefined); setAt(null);
    void load();
    return () => { turn.current++; };
  }, [load]);

  if (denied) {
    return (
      <div className="void">
        <h1>看不了房间管理</h1>
        <p className="err" role="alert">这个账号现在没有管理权限。</p>
        <div className="row">
          <button type="button" className="btn" onClick={goLibrary}>返回书架</button>
          <button type="button" className="btn alt" disabled={busy} onClick={() => void load()}>{busy ? '正在核对' : '再试一次'}</button>
        </div>
      </div>
    );
  }
  const countOf = (k: Phase | '') => (!counts ? undefined : k ? counts[k] : counts.play + counts.lobby + counts.end);
  return (
    <div className="hall adm">
      <div className="hall-head adm-head">
        <div><h1>房间管理</h1><p className="sub">只能查看公开内容，不会加入房间。时间按这台设备的本地时间显示。</p></div>
        <button type="button" className="btn alt sm" disabled={busy} onClick={() => void load()}>{busy ? '正在刷新' : '刷新'}</button>
      </div>
      <div className="arc-find" role="search">
        <input type="search" value={typed} maxLength={60} aria-label="搜索房间" placeholder="搜房间码或剧本" autoComplete="off" onChange={e => setTyped(e.target.value)} />
        <div className="seg" role="group" aria-label="房间状态">
          {FILTERS.map(([k, t]) => <button type="button" key={k} aria-pressed={phase === k} onClick={() => setPhase(k)}>{t}{counts && <span className="adm-n">{countOf(k)}</span>}</button>)}
        </div>
      </div>
      <p className="sub adm-at" role="status">{entries && at ? `已列出 ${entries.length} 个房间，${clock.format(at)} 刷新` : ''}</p>
      {!!entries?.length && (
        <ul className="adm-list" aria-busy={busy}>
          {entries.map(e => {
            const empty = e.phase === 'play' && e.online === 0, when = dateOf(e.updated);
            return (
              <li key={e.code}>
                <div className="adm-main">
                  <h2>{e.title}</h2>
                  <p className="adm-tags"><b className={`arc-ph ${e.phase}`}>{PHASE[e.phase]}</b>{empty && <span className="adm-idle">还没打完，暂时没人在线</span>}</p>
                  <p>{placeOf(e)}</p>
                </div>
                <dl>
                  <div><dt>房间码</dt><dd className="adm-code">{e.code}</dd></div>
                  <div><dt>玩家</dt><dd>{e.count} 人，{e.online} 人在线</dd></div>
                  <div><dt>最近更新</dt><dd>{when ? <time dateTime={e.updated}>{when}</time> : '未知'}</dd></div>
                </dl>
                <button type="button" className={`btn sm ${e.phase === 'play' ? '' : 'alt'}`} aria-label={`${GO[e.phase]}，${e.title}，房间 ${e.code}`} onClick={() => goAdminWatch(e.code)}>{GO[e.phase]}</button>
              </li>
            );
          })}
        </ul>
      )}
      {!busy && !failed && entries?.length === 0 && <p className="empty">{q || phase ? '没有找到，换个词或看看全部。' : '现在还没有房间。'}</p>}
      {failed && <p className="err" role="alert">{failed.text} <button type="button" className="link" onClick={() => void load(failed.cursor)}>再试一次</button></p>}
      {busy ? <div className="busy"><i /><p>正在取房间列表</p></div> : next && !failed && <button type="button" className="btn alt arc-more" onClick={() => void load(next)}>再看更多</button>}
    </div>
  );
}
