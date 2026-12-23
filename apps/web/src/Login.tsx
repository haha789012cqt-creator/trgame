import { useRef, useState, type FormEvent } from 'react';
import { login, messageOf } from './api';
import { writePref } from './prefs';

/** 登录入口。账号密码只在提交时从输入框读一次，不进组件状态、不落存储 */
export function Login({ code, expired }: { code: string | null; expired: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shown, setShown] = useState(false);
  const account = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const a = account.current, p = password.current;
    if (busy || !a || !p) return;
    if (!a.value.trim()) { setError('填上用户名或手机号'); a.focus(); return; }
    if (!p.value) { setError('填上密码'); p.focus(); return; }
    setBusy(true); setError('');
    try {
      await login(a.value.trim(), p.value);
      p.value = '';
      writePref('signed-in', String(Date.now())); // 只通知其他标签页，不含账号
      location.reload(); // 地址里的房间片段会保留
    } catch (err) {
      p.value = '';
      setError(messageOf(err));
      setBusy(false);
      p.focus();
    }
  };

  return (
    <div className="door">
      <div className="door-print" aria-hidden="true"><strong>TR<br />Game</strong><span>文字跑团</span></div>
      <form className="door-form" method="post" onSubmit={submit}>
        <h1>{code ? '登录后回到这一桌' : '登录后入座'}</h1>
        <p className="sub">{expired ? '登录已经失效，请重新登录。' : ''}{code ? <>房间 <b className="door-code">{code}</b> ，登录后将返回这间房。</> : '和 Kotobit 用同一个账号。'}</p>
        <label className="fld">用户名或手机号
          <input ref={account} name="account" type="text" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={() => setError('')} />
        </label>
        <div className="fld">
          <label htmlFor="door-password">密码</label>
          <span className="secret-in">
            <input ref={password} id="door-password" name="password" type={shown ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={() => setError('')} />
            <button type="button" aria-pressed={shown} aria-label="显示密码" onClick={() => setShown(s => !s)}>{shown ? '隐藏' : '显示'}</button>
          </span>
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? '正在登录' : '登录'}</button>
        <p className="sub">还没有账号？<a href="/kotobit/">去 Kotobit 注册</a></p>
      </form>
    </div>
  );
}
