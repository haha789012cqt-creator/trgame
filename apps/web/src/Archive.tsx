import { useCallback, useEffect, useRef, useState } from 'react';
import { get, messageOf } from './api';
import { Cover } from './art';
import type { Chronicle, HistoryEntry, HistoryPage, RecordLine, Room } from './contract';
import { lossOf, sumOf } from './damage';
import { goRoom } from './nav';
import { Modal } from './ui';

type Phase = Room['phase'] | '';
const FILTERS: [Phase, string][] = [['', '全部'], ['play', '进行中'], ['end', '已结束'], ['lobby', '等人入座']];
const PHASE: Record<Room['phase'], string> = { lobby: '等人入座', play: '进行中', end: '已结束' };
const GO: Record<Room['phase'], string> = { lobby: '回到房间', play: '接着玩', end: '看复盘' };
const LEVEL: Record<NonNullable<RecordLine['roll']>['level'], string> = { crit: '大成功', extreme: '极难成功', hard: '困难成功', regular: '成功', fail: '失败', fumble: '大失败' };

const clock = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const dateOf = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : clock.format(d); };

/* ---------- 导出 ---------- */
type Scope = 'personal' | 'public';
const plain = (s: string) => s.replace(/([\\`*_[\]<>#|~])/g, '\\$1');

function markdownOf(c: Chronicle, scope: Scope) {
  const lines = [`# ${plain(c.title)}`, '', `${PHASE[c.phase]}，${scope === 'personal' ? '个人记录，含只有你看得到的内容' : '公开记录'}`, ''];
  if (c.ending) lines.push(`**结局**：${plain(c.ending)}`, '');
  if (c.outcome) lines.push(`**你的去向**：${plain(c.outcome)}`, '');
  for (const l of c.feed) {
    if (l.segment) { lines.push(`## ${plain(l.text)}`, ''); continue; }
    const who = l.who ? `**${plain(l.who)}**${l.private ? '（只给你）' : ''}：` : l.private ? '（只给你）' : '';
    if (l.roll) lines.push(`> ${who}${plain(l.roll.what)}检定，${l.roll.difficulty}难度，技能 ${l.roll.skill}，掷出 ${l.roll.value}，${LEVEL[l.roll.level]}`, '');
    if (l.damage) lines.push(`> ${l.roll ? '' : who}伤害 ${plain(l.damage.formula)}，${plain(sumOf(l.damage))}${l.damage.armor > 0 ? `，护甲 ${l.damage.armor}` : ''}，${plain(lossOf(l.damage))}`, '');
    if (l.text) lines.push(`${l.roll || l.damage ? '' : who}${plain(l.text).replace(/\n/g, '  \n')}`, '');
  }
  return lines.join('\n');
}

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` })), a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function ExportDialog({ entry, onClose }: { entry: HistoryEntry; onClose: () => void }) {
  const [scope, setScope] = useState<Scope>('personal');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const save = async (kind: 'md' | 'json') => {
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      const got = await get<Chronicle>(`/history/${encodeURIComponent(entry.code)}/export?scope=${scope}`);
      // 服务器已按范围过滤，公开版在这里再挡一层
      const c: Chronicle = scope === 'public' ? { ...got, feed: got.feed.filter(l => !l.private) } : got;
      const name = `${(c.title || '冒险记录').replace(/[\\/:*?"<>|\s]+/g, '_')}_${entry.updated.slice(0,10)}_${scope === 'personal' ? '个人' : '公开'}.${kind}`;
      if (kind === 'md') download(name, 'text/markdown', markdownOf(c, scope)); else download(name, 'application/json', JSON.stringify(c, null, 2));
      setMessage({ text: '文件已经交给浏览器保存。', bad: false });
    } catch (e) { setMessage({ text: messageOf(e), bad: true }); }
    setBusy(false);
  };
  const scopes: [Scope, string, string][] = [
    ['personal', '个人记录', '含个人可见的剧情、纸条和检定，不含聊天和底稿。适合自己留着。'],
    ['public', '公开记录', '只有全桌都能看到的剧情和检定。适合发给别人。'],
  ];
  return (
    <Modal label="导出记录" onClose={onClose}>
      <div className="box export">
        <h2>导出《{entry.title}》</h2>
        <fieldset disabled={busy}><legend className="sr">导出范围</legend>
          {scopes.map(([k, t, about]) => <label key={k}><input type="radio" name="scope" checked={scope === k} onChange={() => { setScope(k); setMessage(null); }} /><span><b>{t}</b>{about}</span></label>)}
        </fieldset>
        <p className="sub">Markdown 适合阅读，JSON 适合存档或交给别的工具。文件只存到这台设备，不会自动分享。</p>
        {message && <p className={message.bad ? 'err' : 'sub'} role={message.bad ? 'alert' : 'status'}>{message.text}</p>}
        <div className="row">
          <button type="button" className="btn" disabled={busy} onClick={() => void save('md')}>下载 Markdown</button>
          <button type="button" className="btn alt" disabled={busy} onClick={() => void save('json')}>下载 JSON</button>
          <button type="button" className="link" onClick={onClose}>关上</button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- 列表 ---------- */
/** 冒险档案：玩过的每一局，新旧剧本都在 */
export function Archive() {
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [phase, setPhase] = useState<Phase>('');
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [next, setNext] = useState<string | undefined>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState<HistoryEntry | null>(null);
  const turn = useRef(0);

  useEffect(() => {
    const t = window.setTimeout(() => setQ(typed.trim()), 350);
    return () => window.clearTimeout(t);
  }, [typed]);

  const load = useCallback(async (cursor?: string) => {
    const mine = ++turn.current, query = new URLSearchParams();
    if (cursor) query.set('cursor', cursor);
    if (q) query.set('q', q);
    if (phase) query.set('phase', phase);
    const tail = query.toString();
    setBusy(true); setError('');
    try {
      const page = await get<HistoryPage>(`/history${tail ? `?${tail}` : ''}`);
      if (mine !== turn.current) return;
      setEntries(old => {
        if (!cursor || !old) return page.entries;
        const had = new Set(old.map(e => e.code));
        return [...old, ...page.entries.filter(e => !had.has(e.code))];
      });
      setNext(page.next);
    } catch (e) {
      if (mine !== turn.current) return;
      setError(messageOf(e));
    }
    setBusy(false);
  }, [q, phase]);
  useEffect(() => {
    setEntries(null); setNext(undefined);
    void load();
    return () => { turn.current++; };
  }, [load]);

  const filtered = !!q || !!phase;
  return (
    <div className="hall">
      <div className="hall-head"><h1>冒险档案</h1><p className="sub">玩过的每一局都在这里，包括已经下架的旧剧本。</p></div>
      <div className="arc-find" role="search">
        <input type="search" value={typed} maxLength={60} aria-label="搜索档案" placeholder="搜剧本或角色" onChange={e => setTyped(e.target.value)} />
        <div className="seg" role="group" aria-label="进度">{FILTERS.map(([k, t]) => <button type="button" key={k} aria-pressed={phase === k} onClick={() => setPhase(k)}>{t}</button>)}</div>
      </div>
      <ul className="arc" aria-busy={busy}>
        {entries?.map(e => (
          <li key={e.code}>
            <div className="arc-pic"><Cover story={e.story} /></div>
            <div className="arc-text">
              <h2>{e.title}</h2>
              <p className="arc-role">{e.role || '还没选角色'}<span>{e.count} 人</span></p>
              <p className="sub"><b className={`arc-ph ${e.phase}`}>{PHASE[e.phase]}</b>{dateOf(e.updated)}</p>
              {e.phase === 'end' ? (e.ending || e.outcome) && <p className="arc-end">{[e.ending, e.outcome].filter(Boolean).join('。')}</p> : e.scene && <p>停在{e.scene}</p>}
              {e.summary && <p className="arc-sum">{e.summary}</p>}
            </div>
            <div className="arc-do">
              <button type="button" className={`btn sm ${e.phase === 'end' ? 'alt' : ''}`} onClick={() => goRoom(e.code)}>{GO[e.phase]}</button>
              {e.phase !== 'lobby' && <button type="button" className="link" onClick={() => setExporting(e)}>导出</button>}
            </div>
          </li>
        ))}
      </ul>
      {!busy && !error && entries?.length === 0 && <p className="empty">{filtered ? '没有找到，换个词或看看全部。' : '还没有档案。开过一局，这里就会记下来。'}</p>}
      {error && <p className="err" role="alert">{error} <button type="button" className="link" onClick={() => void load(entries ? next : undefined)}>再试一次</button></p>}
      {busy ? <div className="busy"><i /><p>正在翻档案</p></div> : next && !error && <button type="button" className="btn alt arc-more" onClick={() => void load(next)}>再看更早的</button>}
      {exporting && <ExportDialog entry={exporting} onClose={() => setExporting(null)} />}
    </div>
  );
}
