import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RecordLine } from './contract';
import { lineKey } from './useRoom';

export const isHost = (l: RecordLine) => !l.who || l.who === '主持' || l.who === 'AI 主持';
/** 打字节奏：长段落加快，单段不超过约两秒半 */
export const typeStep = (text: string) => Math.min(22, 2400 / Math.max(1, Array.from(text).length));

/** 要掷骰的行：检定、伤害，或两样都有 */
const thrown = (l: RecordLine) => !!(l.roll || l.damage);
const pause = (l: RecordLine) => {
  if (l.segment) return 350;
  if (l.private) return 300;
  return isHost(l) ? 350 + typeStep(l.text) * Array.from(l.text).length : 320;
};

/** 新记录逐条出现。检定没演完之前，后面的结果先不露出来 */
export function useReveal(feed: RecordLine[], quiet: ReadonlySet<string>, enabled: boolean, fast: boolean) {
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const at = enabled ? feed.findIndex(l => !quiet.has(lineKey(l)) && !seen.has(lineKey(l))) : -1;
  const current = at < 0 ? null : feed[at] ?? null;
  const key = current ? lineKey(current) : '';

  const next = useCallback(() => { if (key) setSeen(s => new Set(s).add(key)); }, [key]);
  const skipAll = useCallback(() => setSeen(s => {
    // 停在下一次自己的检定之前，骰子不会被一起跳过
    const out = new Set(s);
    for (const l of feed) { if (!fast && thrown(l) && l.mine && !quiet.has(lineKey(l)) && !out.has(lineKey(l))) break; out.add(lineKey(l)); }
    return out;
  }), [feed, quiet, fast]);

  // 关掉骰子动画时，自己的检定直接落成结果，不占住流程
  const rolling = !!current && thrown(current) && !(fast && current.mine);
  const ms = !current || rolling ? 0 : thrown(current) ? 450 : pause(current);
  useEffect(() => {
    if (!key || rolling) return;
    const t = window.setTimeout(next, ms);
    return () => window.clearTimeout(t);
  }, [key, rolling, ms, next]);

  const myRoll = !fast && current && thrown(current) && current.mine ? current : null;
  const visible = useMemo(() => (at < 0 ? feed : feed.slice(0, myRoll ? at : at + 1)), [feed, at, myRoll]);
  return { visible, current, currentKey: key, myRoll, next, skipAll };
}
export type Reveal = ReturnType<typeof useReveal>;
