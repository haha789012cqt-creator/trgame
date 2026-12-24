import { useCallback, useEffect, useRef, useState } from 'react';
import { get, logout, messageOf, onAuthLost } from './api';
import type { Home } from './contract';
import { AdminRooms } from './AdminRooms';
import { Archive } from './Archive';
import { Heroes } from './Heroes';
import { Library } from './Library';
import { Login } from './Login';
import { ADMIN_HALL, adminWatchFromHash, hallFromHash, HALLS, roomFromHash, type Where } from './nav';
import { readPref, writePref } from './prefs';
import { RoomPage } from './RoomPage';
import { Snd } from './sound';
import { STORIES, loadCatalog, storyOf } from './stories';
import { Modal, vars } from './ui';

function LogoutDialog({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const leave = async () => {
    setBusy(true); setError('');
    try {
      await logout();
      writePref('signed-out', String(Date.now())); // 其他标签页监听到后一起重载
      location.reload();
    } catch (e) { setError(messageOf(e)); setBusy(false); }
  };
  return (
    <Modal label="退出登录" onClose={onClose}>
      <div className="box">
        <h2>要退出登录吗？</h2>
        <p>Kotobit 也会一起退出。没打完的局会保留，登录后可以接着玩。</p>
        {error && <p className="err" role="alert">{error}</p>}
        <div className="row">
          <button type="button" className="btn" disabled={busy} onClick={() => void leave()}>{busy ? '正在退出' : '退出登录'}</button>
          <button type="button" className="btn alt" disabled={busy} autoFocus onClick={onClose}>留下</button>
        </div>
      </div>
    </Modal>
  );
}

export function App() {
  const [code, setCode] = useState(roomFromHash);
  const [watchCode, setWatchCode] = useState(adminWatchFromHash);
  const [hashHall, setHall] = useState(hallFromHash);
  const [where, setWhere] = useState<Where>({ page: 'library' });
  const [home, setHome] = useState<Home | null>(null);
  const [homeError, setHomeError] = useState('');
  const [dark, setDark] = useState(() => readPref('theme') === 'dark');
  const [sound, setSound] = useState(Snd.on);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [expired, setExpired] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const toastId = useRef(0);
  const homeTurn = useRef(0);

  const loadHome = useCallback(async () => {
    const turn = ++homeTurn.current;
    try {
      const next = loadCatalog(await get<Home>('/home'));
      if (turn !== homeTurn.current) return;
      setHome(next); setHomeError('');
      if (next.loggedIn) setExpired(false);
    } catch (e) { if (turn === homeTurn.current) setHomeError(messageOf(e)); }
  }, []);

  /* 登录失效：作废在途的旧响应，卸下房间页，屏幕上不留任何对局内容 */
  useEffect(() => onAuthLost(() => {
    homeTurn.current++;
    setExpired(true); setHome(null); setHomeError(''); setToast(null); setLeaving(false);
  }), []);
  /* 管理接口拒绝时核对一次身份，权限真没了页签和页面会一起收走 */
  const recheck = useCallback(() => { void loadHome(); }, [loadHome]);
  const showError = useCallback((text: string) => setToast({ id: ++toastId.current, text }), []);

  useEffect(() => {
    const change = () => { setCode(roomFromHash()); setWatchCode(adminWatchFromHash()); setHall(hallFromHash()); setToast(null); window.scrollTo(0, 0); };
    const wake = () => Snd.init();
    const accountChanged = (e: StorageEvent) => {
      if (e.key === 'trgame:signed-out') location.reload();
      if (e.key === 'trgame:signed-in') void loadHome();
    };
    // 在主站或 Kotobit 退出不会发通知，回到这个标签页时核对一次
    const back = () => { if (!document.hidden) void loadHome(); };
    const restored = (e: PageTransitionEvent) => { if (e.persisted) location.reload(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', restored);
    window.addEventListener('storage',accountChanged);
    window.addEventListener('hashchange', change);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('pageshow', restored);
      window.removeEventListener('hashchange', change);
      window.removeEventListener('storage',accountChanged);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, [loadHome]);

  // iOS also changes visualViewport without resizing the layout when a keyboard opens.
  useEffect(() => {
    const vv = window.visualViewport;
    const fit = () => {
      if (!vv || vv.scale !== 1) return;
      document.documentElement.style.setProperty('--visible-h', vv.height+'px');
      document.documentElement.style.setProperty('--visible-top', vv.offsetTop+'px');
      // iOS 弹出键盘不触发 max-height 媒体查询，用类名补上
      document.documentElement.classList.toggle('short', vv.height < 540);
    };
    fit();
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    return () => {vv?.removeEventListener('resize', fit);vv?.removeEventListener('scroll', fit);};
  }, []);

  const signedIn = !!home?.loggedIn;
  const guest = expired || (!!home && !signedIn);

  // 管理入口只认服务器给的 admin。普通用户手输链接，看到的就是书架，也不会去取管理数据
  const admin = signedIn && home?.admin === true;
  const adminCode = admin ? watchCode : null, roomCode = code ?? adminCode;
  const hall = hashHall === 'admin' && !admin ? 'library' : hashHall;
  const halls = admin ? [...HALLS, ADMIN_HALL] : HALLS;

  // 每次回到书架都重取续玩列表
  useEffect(() => { void loadHome(); }, [code, watchCode, loadHome]);
  useEffect(() => {
    if (hashHall !== 'admin' || !admin) return;
    const timer = window.setInterval(recheck, 30_000);
    return () => window.clearInterval(timer);
  }, [hashHall, admin, recheck]);
  // 离开房间，或管理权限被收回，标题和顶栏都不留房间信息
  useEffect(() => { if (!roomCode) setWhere({ page: 'library' }); }, [roomCode]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    writePref('theme', dark ? 'dark' : 'light');
  }, [dark]);
  // 页面开着时新上架的剧本：重取一次目录
  useEffect(() => { if (where.story && !STORIES[where.story]) void loadHome(); }, [where.story, loadHome]);
  // 退出后不在标题和顶栏留下上一局的名字
  useEffect(() => { if (guest) setWhere({ page: 'library' }); }, [guest]);
  const title = where.story ? storyOf(where.story).title : '';
  const tabTitle = title || (!guest && !roomCode && hall !== 'library' ? halls.find(([k]) => k === hall)?.[2] ?? '' : '');
  useEffect(() => { document.title = tabTitle ? `${tabTitle} · TR Game` : 'TR Game'; }, [tabTitle]);
  // 名字可能重复或改过，认账号只看 accountKey。换了账号，下面每个页面都整页重来
  const account = home ? home.accountKey ?? home.name : '';
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  return (
    <div className="app" data-page={guest ? 'login' : where.page} style={vars({ '--spot': where.story ? storyOf(where.story).spot : '#F2C230' })}>
      <header id="top">
        <a href="#/" className="logo">TR Game</a>
        <nav id="nav" aria-label="主导航">
          <a href="/">主站</a>
          {!guest && code && <a href="#/">剧本库</a>}
          {!guest && adminCode && <a href="#/admin">房间管理</a>}
        </nav>
        {!guest && title && where.code && <div id="where">{title}<span>房间 {where.code}{where.watching && '，观战'}</span></div>}
        <div className="grow" />
        <button type="button" className="tbn" onClick={() => setDark(d => !d)}>{dark ? '浅色' : '深色'}</button>
        <button type="button" className="tbn" onClick={() => { Snd.set(!sound); setSound(!sound); }}>{sound ? '声音开' : '声音关'}</button>
        {signedIn && home && <><span className="me-name">{home.name}</span><button type="button" className="tbn" onClick={() => setLeaving(true)}>退出</button></>}
      </header>
      {!guest && home && !roomCode && (
        <nav className="halls" aria-label="我的冒险">{halls.map(([k, href, t]) => <a key={k} href={href} aria-current={hall === k ? 'page' : undefined}>{t}</a>)}</nav>
      )}
      <main id="main">
        {guest ? <Login code={code} expired={expired} />
          : !home ? <div className="void"><p>{homeError || '正在打开书架…'}</p>{homeError && <button type="button" className="btn" onClick={() => void loadHome()}>重新连接</button>}</div>
          : code ? <RoomPage key={`room:${account}:${code}`} code={code} account={account} homeName={home.name} setWhere={setWhere} onError={showError} />
          : adminCode ? <RoomPage key={`admin:${account}:${adminCode}`} adminWatch code={adminCode} account={account} homeName={home.name} setWhere={setWhere} onError={showError} onDenied={recheck} />
          : hall === 'admin' ? <AdminRooms key={`rooms:${account}`} account={account} onDenied={recheck} />
          : hall === 'heroes' ? <Heroes key={`heroes:${account}`} account={account} />
          : hall === 'archive' ? <Archive key={`archive:${account}`} />
          : <Library key={`library:${account}`} home={home} error={homeError} onRetry={() => void loadHome()} />}
      </main>
      {leaving && <LogoutDialog onClose={() => setLeaving(false)} />}
      {toast && <div className="toast" role="alert" key={toast.id}><span>{toast.text}</span><button type="button" onClick={() => setToast(null)}>知道了</button></div>}
    </div>
  );
}
