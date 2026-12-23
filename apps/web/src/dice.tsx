import { useEffect, useRef, useState } from 'react';
import type { Level, Roll } from './contract';
import { drawD10, rot, type V3 } from './d10';
import { Snd } from './sound';
import { reducedMotion, vars } from './ui';

/* 点数、等级和成败全部来自服务器，这里只负责演出来。 */
const LEVEL: Record<Level, string> = {
  crit: '大成功', extreme: '极难成功', hard: '困难成功', regular: '普通成功', fail: '失败', fumble: '大失败',
};
const two = (n: number) => String(n).padStart(2, '0');

const metaOf = (r: Roll) =>
  `${r.what} ${r.skill}，${r.difficulty}难度${r.bonus ? `，${Math.abs(r.bonus)} 枚${r.bonus > 0 ? '奖励骰' : '惩罚骰'}` : ''}`;

function Stamp({ roll }: { roll: Roll }) {
  const short = !roll.success && roll.level !== 'fail' && roll.level !== 'fumble';
  return <em className={`stamp ${roll.success ? 'ok' : 'no'} ${short ? '' : roll.level}`}>{short ? `未达${roll.difficulty}` : LEVEL[roll.level]}</em>;
}

/** 判定尺：把极难、困难、普通、失败的范围画出来，指针停在哪段就是什么结果 */
function RollBar({ skill, at }: { skill: number; at?: number }) {
  const f = skill < 50 ? 95 : 99, k = Math.min(skill, f), e = Math.floor(skill / 5), h = Math.floor(skill / 2);
  const segs: [string, number, number, string][] = [['极难', 0, e, 'e'], ['困难', e, h, 'h'], ['普通', h, k, 'r'], ['失败', k, f, 'f'], ['', f, 100, 'x']];
  return (
    <div className="bar" style={vars({ '--at': at ?? 100 })} aria-hidden="true">
      {segs.filter(s => s[2] > s[1]).map(([t, a, b, c]) => <i key={c} className={c} style={{ flex: b - a }}><span>{t && b - a > 9 ? `${t} ${b}` : ''}</span></i>)}
      <b />
    </div>
  );
}

export function SettledRoll({ roll }: { roll: Roll }) {
  return (
    <div className={`roll ${roll.level}`}>
      <p className="meta">{metaOf(roll)}</p>
      <div className="rr">
        <div className="res"><strong>{two(roll.value)}</strong><Stamp roll={roll} /></div>
        {roll.tens.length > 1 && (
          <p className="cand">十位 {roll.tens.map((t, i) => (i === roll.pick ? <b key={i}>{two(t * 10)} </b> : <s key={i}>{two(t * 10)} </s>))}个位 {roll.ones}</p>
        )}
      </div>
      <RollBar skill={roll.skill} at={roll.value - 0.5} />
    </div>
  );
}

/** 队友的检定：只占一行，数字跳几下就定 */
export function InlineRoll({ roll, live, onDone }: { roll: Roll; live: boolean; onDone: () => void }) {
  const [spin, setSpin] = useState<string | null>(live && !reducedMotion() ? '00' : null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (!live) { setSpin(null); return; }
    let n = 0, timer = 0;
    const finish = () => { setSpin(null); Snd.tap(); timer = window.setTimeout(() => done.current(), 420); };
    const step = () => {
      if (n++ >= 9) { finish(); return; }
      setSpin(two(Math.floor(Math.random() * 100)));
      timer = window.setTimeout(step, 52);
    };
    if (reducedMotion()) finish(); else step();
    return () => window.clearTimeout(timer);
  }, [live, roll.id]);
  return (
    <div className={`roll ${live ? 'rolling' : ''} ${spin === null ? roll.level : ''}`}>
      <span className={`mini ${spin === null ? '' : 'spin'}`}>
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <path d="M20 2l17 16-17 20L3 18z" fill="var(--key)" />
          <path d="M20 2l9 18-9 6-9-6zM3 18l8 2M37 18l-8 2M20 26v12" fill="none" stroke="var(--keyfg)" strokeOpacity=".55" strokeWidth="1.3" />
        </svg>
        <strong>{spin ?? two(roll.value)}</strong>
      </span>
      <span className="meta">{metaOf(roll)}</span>
      <span className="res">{spin === null && <Stamp roll={roll} />}</span>
    </div>
  );
}

interface Die { v: number; tens: boolean; out: boolean; tx: number; ty: number; yaw: number; delay: number; axis: V3; spin: number }
interface Drop { x: number; y: number; vx: number; vy: number; r: number; l: number; c: string }

/** 自己的检定：树脂骰从屏幕右下抛进来，落在判定条上方。点一下跳过 */
export function DiceTable({ roll, who, onDone, onFast }: { roll: Roll; who: string; onDone: () => void; onFast: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pit = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const skip = useRef(false);
  const finish = useRef(onDone);
  const [step, setStep] = useState(0); // 0 滚动，1 指针就位，2 盖章
  useEffect(() => { finish.current = onDone; });

  useEffect(() => {
    const cv = canvas.current, x = cv?.getContext('2d'), box = pit.current?.getBoundingClientRect();
    if (!cv || !x || !box) { finish.current(); return; }
    const still = reducedMotion(), d = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    cv.width = W * d; cv.height = H * d;
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2, T = still ? 1 : 1250;
    const faces = [...roll.tens.map((v, i) => ({ v, tens: true, out: i !== roll.pick })), { v: roll.ones, tens: false, out: false }];
    const r = Math.min(62, box.width / faces.length / 2.7), gap = r * 2.55;
    const dice: Die[] = faces.map((q, i) => {
      const a: V3 = [-0.45 - Math.random() * 0.3, 1, 0.25 + Math.random() * 0.3], l = Math.hypot(...a);
      return {
        ...q,
        tx: cx + (i - (faces.length - 1) / 2) * gap, ty: cy + (i % 2 ? 7 : -5),
        yaw: (i % 2 ? -0.12 : 0.1) + (Math.random() - 0.5) * 0.1, delay: still ? 0 : i * 80,
        axis: [a[0] / l, a[1] / l, a[2] / l], spin: 13 + Math.random() * 4,
      };
    });
    const end = T + dice.length * 80, tail = dice.some(q => q.out) ? 420 : 0, drops: Drop[] = [];
    let alive = true, down = false, crack = 0, raf = 0, fx: ((now: number) => void) | null = null;
    let land: () => void = () => undefined;
    const landed = new Promise<void>(res => { land = res; });
    const wait = (ms: number) => new Promise<void>(res => { window.setTimeout(res, ms); });
    skip.current = false;
    let hurried = false; // 跳过后结果只停一瞬，不用再点第二下
    setStep(0);
    Snd.dice(6 + dice.length);
    const t0 = performance.now();

    const frame = (now: number) => {
      if (!alive) return;
      const t = skip.current || down ? 1e6 : now - t0;
      x.setTransform(d, 0, 0, d, 0, 0);
      x.clearRect(0, 0, W, H);
      fx?.(now);
      for (const q of dice) {
        const p = Math.min(1, Math.max(0, (t - q.delay) / T)), e = 1 - Math.pow(1 - p, 2.6);
        const sx = W + 90, sy = H * 0.82, X = sx + (q.tx - sx) * e, Y = sy + (q.ty - sy) * e;
        const z = Math.abs(Math.cos(e * Math.PI * 3.5)) * Math.pow(1 - e, 1.15) * 240;
        const fade = q.out ? 1 - 0.8 * Math.min(1, Math.max(0, (t - end - 120) / 400)) : 1;
        x.save();
        x.globalAlpha = (0.26 * fade) / (1 + z * 0.012); x.fillStyle = '#120c3a';
        x.beginPath(); x.ellipse(X + 6 + z * 0.3, Y + r * 0.9 + z * 0.12, r * (0.92 + z * 0.003), r * (0.24 + z * 0.001), 0, 0, 7); x.fill();
        x.restore();
        drawD10(x, X, Y, r * (q.out ? 0.86 + 0.14 * fade : 1), q.v, rot(q.axis, (1 - e) * q.spin), {
          col: q.tens ? [249, 62, 45] : [45, 30, 93], fg: q.tens ? '#fff' : '#2B2175',
          tens: q.tens, a: fade, z, yaw: q.yaw * p, crack: q.out ? 0 : crack,
        });
      }
      for (const p of drops) {
        p.x += p.vx; p.y += p.vy; p.vx *= 0.9; p.vy *= 0.9; p.l -= 0.008;
        x.globalAlpha = Math.max(0, Math.min(1, p.l * 1.6)); x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill();
      }
      x.globalAlpha = 1;
      if (t >= end + tail && !down) { down = true; land(); }
      raf = requestAnimationFrame(frame);
    };

    /* 大失败：红墨晕开 */
    const spill = () => {
      const s0 = performance.now();
      const shape = Array.from({ length: 22 }, (_, i) => (i % 2 ? 0.98 : 0.78) + Math.random() * 0.2);
      const dots = Array.from({ length: 9 }, () => ({ a: Math.random() * 6.283, m: 1.12 + Math.random() * 0.3, z: 0.05 + Math.random() * 0.1 }));
      fx = now => {
        const k = Math.min(1, Math.max(0, (now - s0) / 700)), rr = (1 - (1 - k) ** 3) * r * 2.5;
        const P = shape.map((m, i) => ({ x: cx + Math.cos((i / 22) * 6.283) * rr * m * 1.35, y: cy + r * 0.3 + Math.sin((i / 22) * 6.283) * rr * m * 0.44 }));
        x.fillStyle = '#B3261E'; x.globalAlpha = 0.88; x.beginPath();
        P.forEach((q, i) => {
          const prev = P[(i + 21) % 22] ?? q, next = P[(i + 1) % 22] ?? q;
          if (!i) x.moveTo((prev.x + q.x) / 2, (prev.y + q.y) / 2);
          x.quadraticCurveTo(q.x, q.y, (q.x + next.x) / 2, (q.y + next.y) / 2);
        });
        x.fill();
        for (const q of dots) { x.beginPath(); x.arc(cx + Math.cos(q.a) * rr * q.m * 1.35, cy + r * 0.3 + Math.sin(q.a) * rr * q.m * 0.44, q.z * r * k, 0, 7); x.fill(); }
        x.globalAlpha = 1;
      };
      card.current?.animate([0, -12, 10, -7, 5, 0].map(q => ({ transform: `translateX(${q}px)` })), { duration: 380 });
    };

    const play = async () => {
      await landed; if (!alive) return;
      hurried = skip.current;
      setStep(1);
      await wait(skip.current || still ? 60 : 620); if (!alive) return;
      hurried ||= skip.current;
      setStep(2);
      Snd.stamp();
      window.setTimeout(() => { if (alive) { if (roll.success) Snd.win(); else Snd.lose(); } }, 130);
      if (roll.level === 'crit' && !still) for (let i = 0; i < 90; i++) {
        const a = Math.random() * 6.3, s = 3 + Math.random() * 17;
        drops.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, r: 1.5 + Math.random() ** 3 * 13, l: 0.8 + Math.random() * 0.4, c: Math.random() < 0.5 ? '#F2A900' : '#4B3BD0' });
      }
      if (roll.level === 'fumble' && !still) { crack = 1; spill(); }
      const hold = hurried ? 480 : roll.level === 'crit' || roll.level === 'fumble' ? 1900 : 1150;
      skip.current = false;
      for (let i = 0; i < hold && !skip.current; i += 60) { await wait(60); if (!alive) return; }
      root.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
      await wait(200); if (!alive) return;
      finish.current();
    };
    raf = requestAnimationFrame(frame);
    void play();
    const key = (e: KeyboardEvent) => { if (e.target instanceof Element && root.current?.contains(e.target)) return; if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); skip.current = true; } };
    window.addEventListener('keydown', key);
    return () => { alive = false; cancelAnimationFrame(raf); window.removeEventListener('keydown', key); };
    // 每次检定只演一遍，刷新数据不应重新掷
  }, [roll.id]);

  return (
    <div className="rt" ref={root} role="dialog" aria-label={`${who}掷骰`} onClick={() => { skip.current = true; }}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="rtc" ref={card}>
        <p className="who">{who}掷骰</p>
        <p className="meta">{metaOf(roll)}</p>
        <div className="pit" ref={pit} />
        <RollBar skill={roll.skill} at={step > 0 ? roll.value - 0.5 : undefined} />
        <div className="res" aria-live="assertive">{step > 1 && <><strong>{two(roll.value)}</strong><Stamp roll={roll} /></>}</div>
        <p className="skip"><button type="button">跳过这次</button><button type="button" onClick={e => { e.stopPropagation(); onFast(); }}>以后直接看结果</button></p>
      </div>
    </div>
  );
}
