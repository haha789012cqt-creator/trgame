import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { ApiError, get, messageOf, post } from './api';
import type { RecordLine, Room } from './contract';

export const lineKey = (l: RecordLine) => (l.roll ? `r:${l.roll.id}` : l.id);

type Status = 'loading' | 'join' | 'gone' | 'ready';
interface State {
  status: Status;
  room: Room | null;
  /** 当前数据来自第几次请求，同版本时用来判断先后 */
  seq: number;
  /** 不需要播放动画的记录：初次加载，或断线期间错过的 */
  quiet: ReadonlySet<string>;
  message: string;
  offline: boolean;
}
const START: State = { status: 'loading', room: null, seq: 0, quiet: new Set(), message: '', offline: false };
const POLL_MS = 10_000;
const ADMIN_POLL_MS = 4_000;

/** 行动或插话被拒的原因，说清楚之前一直留着 */
export interface Refusal { text: string; at: number; question: boolean }
const SPEAKING = new Set(['submit', 'intervene', 'ready']);

export type Command = (type: string, fields?: Record<string, unknown>) => Promise<boolean>;

/** adminWatch 是管理观战：只读管理接口，不加入、不写入，也不退回普通接口 */
export function useRoom(code: string, onError: (message: string, kind: string) => void, adminWatch = false) {
  const report = useRef(onError);
  useEffect(() => { report.current = onError; });
  const [state, setState] = useState<State>(START);
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const forgive = useCallback(() => setRefusal(null), []);
  const seq = useRef(0);
  const alive = useRef(true);
  const loading = useRef(false);
  const realtime = useRef(false);
  const again = useRef(false);
  const quietNext = useRef(false);
  const running = useRef(new Set<string>());
  const left = useRef(false);

  const accept = useCallback((next: Room, from: number, quietly: boolean) => {
    if (!alive.current || !next || next.code !== code) return;
    setState(s => {
      const prev = s.room;
      // 过期的响应不能盖掉更新的版本；玩家和观战两种视角之间切换时只看请求先后
      const turned = !!prev && !!prev.spectator !== !!next.spectator;
      if (prev && turned && from < s.seq) return s;
      if (prev && !turned && (next.version < prev.version || (next.version === prev.version && from < s.seq))) return s.offline ? { ...s, offline: false } : s;
      let quiet = s.quiet;
      if (!prev || turned || quietly) {
        const had = new Set(turned ? [] : prev?.feed.map(lineKey));
        quiet = new Set([...quiet, ...next.feed.map(lineKey).filter(k => !had.has(k))]);
      }
      return { status: 'ready', room: next, seq: from, quiet, message: '', offline: false };
    });
  }, [code]);

  const refresh = useCallback(async () => {
    if (left.current) return;
    if (loading.current) { again.current = true; return; }
    loading.current = true;
    do {
      again.current = false;
      const from = ++seq.current, quietly = quietNext.current;
      quietNext.current = false;
      try {
        const next = await get<Room>(adminWatch ? `/admin/rooms/${code}` : `/rooms/${code}${realtime.current ? '' : '?playback=poll'}`);
        // 自己也在局里时，管理观战同样只收观战视角
        if (adminWatch && !next.spectator) throw new ApiError('没有拿到观战视角，已停止显示', 403);
        accept(next, from, quietly);
      } catch (e) {
        if (!alive.current) break;
        const status = e instanceof ApiError ? e.status : -1;
        if (adminWatch && (status === 401 || status === 403)) {
          // 撤权或登录失效：清掉画面，不给加入弹窗
          setState({ ...START, status: 'gone', message: messageOf(e) });
          report.current(messageOf(e), 'denied');
        } else if (status === 403) setState({ ...START, status: 'join' });
        else if (status === 401 || status === 404) setState({ ...START, status: 'gone', message: messageOf(e) });
        else {
          quietNext.current = true;
          setState(s => (s.room ? { ...s, offline: true } : s.status === 'join' ? s : { ...s, status: 'gone', message: messageOf(e) }));
        }
      }
    } while (again.current && alive.current && !left.current);
    loading.current = false;
  }, [accept, code, adminWatch]);

  useEffect(() => {
    alive.current = true;
    void refresh();
    return () => { alive.current = false; };
  }, [refresh]);

  /* 进房之后再连，握手时才带得上房间身份 */
  const seated = state.status === 'ready';
  const watching = !!state.room?.spectator;
  useEffect(() => {
    if (!seated) return;
    const socket = io({ auth: adminWatch ? { adminWatch: code } : { code }, path: '/trgame/socket.io/', withCredentials: true, forceNew: true });
    let dropped = false;
    socket.on('connect', () => {
      realtime.current = true;
      if (watching && !adminWatch) socket.emit('watch', code); // 每次重连都要重新登记，之后再补取一次
      if (dropped) quietNext.current = true;
      dropped = false;
      void refresh();
    });
    socket.on('disconnect', () => { realtime.current = false; dropped = true; });
    socket.on('changed', () => void refresh());
    const timer = window.setInterval(() => void refresh(), adminWatch ? ADMIN_POLL_MS : POLL_MS);
    const wake = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      realtime.current = false;
      socket.disconnect();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [seated, watching, code, adminWatch, refresh]);

  const run = useCallback(async (key: string, work: () => Promise<void>) => {
    if (adminWatch || running.current.has(key)) return false; // 加入和所有命令都经过这里，管理观战一律不发
    running.current.add(key);
    setBusy(new Set(running.current));
    if (SPEAKING.has(key)) setRefusal(null);
    try {
      await work();
      return true;
    } catch (e) {
      // 登录失效由 App 统一接管；加入时恰好满员，重取一次就会变成观战
      // 续举手是后台动作，失败不弹提示，重取一次就知道手还在不在
      if (alive.current && !(e instanceof ApiError && e.status === 401)) {
        if (SPEAKING.has(key)) setRefusal({ text: messageOf(e), at: Date.now(), question: e instanceof ApiError && e.question });
        if (key !== 'renewHand') report.current(messageOf(e), key);
        void refresh();
      }
      return false;
    } finally {
      running.current.delete(key);
      if (alive.current) setBusy(new Set(running.current));
    }
  }, [refresh, adminWatch]);

  const command = useCallback<Command>((type, fields = {}) => run(type, async () => {
    const from = ++seq.current;
    if (type === 'leave') left.current = true;
    try {
      const next = await post<Room>(`/rooms/${code}/command`, { type, ...fields });
      if (type !== 'leave') accept(next, from, false);
    } catch (e) {
      left.current = false;
      throw e;
    }
  }), [accept, code, run]);

  const join = useCallback((nick: string) => run('join', async () => {
    const from = ++seq.current;
    accept(await post<Room>('/join', { code, nick }), from, true);
  }), [accept, code, run]);

  return { ...state, busy, refusal, forgive, command, join, refresh };
}
