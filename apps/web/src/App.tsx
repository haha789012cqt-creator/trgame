import { useCallback, useEffect, useRef, useState } from 'react';
import { get, messageOf } from './api';
import type { Home } from './contract';
import { Library } from './Library';
import { roomFromHash, type Where } from './nav';
import { readPref, writePref } from './prefs';
import { RoomPage } from './RoomPage';
import { Snd } from './sound';
import { STORIES, loadCatalog } from './stories';
import { vars } from './ui';

export function App() {
  const [code, setCode] = useState(roomFromHash);
  const [where, setWhere] = useState<Where>({ page: 'library' });
  const [home, setHome] = useState<Home | null>(null);
  const [homeError, setHomeError] = useState('');
  const [dark, setDark] = useState(() => readPref('theme') === 'dark');
  const [sound, setSound] = useState(Snd.on);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastId = useRef(0);

  const loadHome = useCallback(async () => {
    try { setHome(loadCatalog(await get<Home>('/home'))); setHomeError(''); } catch (e) { setHomeError(messageOf(e)); }
  }, []);
  const showError = useCallback((text: string) => setToast({ id: ++toastId.current, text }), []);

  useEffect(() => {
    const change = () => { setCode(roomFromHash()); setToast(null); window.scrollTo(0, 0); };
    const wake = () => Snd.init();
    const accountChanged = (e: StorageEvent) => {if(e.key==='trgame:signed-out')location.reload();};
    window.addEventListener('storage',accountChanged);
    window.addEventListener('hashchange', change);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.removeEventListener('hashchange', change);
      window.removeEventListener('storage',accountChanged);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  // iOS also changes visualViewport without resizing the layout when a keyboard opens.
  useEffect(() => {
    const vv = window.visualViewport;
    const fit = () => {
      if (!vv || vv.scale !== 1) return;
      document.documentElement.style.setProperty('--visible-h', vv.height+'px');
      document.documentElement.style.setProperty('--visible-top', vv.offsetTop+'px');
    };
    fit();
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    return () => {vv?.removeEventListener('resize', fit);vv?.removeEventListener('scroll', fit);};
  }, []);

  // 每次回到书架都重取续玩列表
  useEffect(() => {
    if (!code) setWhere({ page: 'library' });
    void loadHome();
  }, [code, loadHome]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    writePref('theme', dark ? 'dark' : 'light');
  }, [dark]);
  useEffect(() => {
    document.title = where.story ? `${STORIES[where.story].title} · TR Game` : 'TR Game';
  }, [where.story]);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  return (
    <div className="app" data-page={where.page} style={vars({ '--spot': STORIES[where.story ?? 'train']?.spot ?? '#F2C230' })}>
      <header id="top">
        <a href="#/" className="logo">TR Game</a>
        <nav id="nav" aria-label="主导航">
          <a href="/">主站</a>
          <a href="#/" aria-current={code ? undefined : 'page'}>剧本库</a>
        </nav>
        {where.story && where.code && <div id="where">{STORIES[where.story].title}<span>房间 {where.code}</span></div>}
        <div className="grow" />
        <button type="button" className="tbn" onClick={() => setDark(d => !d)}>{dark ? '浅色' : '深色'}</button>
        <button type="button" className="tbn" onClick={() => { Snd.set(!sound); setSound(!sound); }}>{sound ? '声音开' : '声音关'}</button>
        {home && (home.loggedIn ? <span className="me-name">{home.name}</span> : <a className="tbn login" href="/">登录</a>)}
      </header>
      <main id="main">
        {!home ? <div className="void"><p>{homeError||'正在打开书架…'}</p>{homeError&&<button className="btn" onClick={loadHome}>重新连接</button>}</div> : !home.loggedIn ? <div className="void"><h1>登录后入座</h1><p>请先用 Kotobit 账号登录，再回到游戏桌。</p><a className="btn" href="/kotobit/">去登录</a><button className="link" onClick={loadHome}>我已登录，继续</button></div> : code
          ? <RoomPage key={code} code={code} homeName={home?.name ?? ''} setWhere={setWhere} onError={showError} />
          : <Library home={home} error={homeError} onRetry={loadHome} />}
      </main>
      {toast && <div className="toast" role="alert" key={toast.id}><span>{toast.text}</span><button type="button" onClick={() => setToast(null)}>知道了</button></div>}
    </div>
  );
}
