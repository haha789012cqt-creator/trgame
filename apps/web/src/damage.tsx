import { useEffect, useRef, useState } from 'react';
import type { Damage, RecordLine } from './contract';
import { DiceTable } from './dice';
import { drawPoly, mul, rest, shapeOf, spin, type M } from './poly';
import { Snd } from './sound';
import { reducedMotion } from './ui';

/* 每一枚的点数、加值、护甲和伤害都来自服务器，这里只演出来，不会重掷。 */

/** 每枚骰子各是几面。式子里写不清的，按能装下点数的最小一种算 */
export function sidesOf(d: Damage): number[] {
  const out = [...d.formula.matchAll(/(\d*)\s*[Dd]\s*(\d+)/g)].flatMap(m => Array.from({ length: Math.min(20, Number(m[1] || 1)) }, () => Number(m[2])));
  return d.dice.map((v, i) => out[i] ?? [4, 6, 8, 10, 12, 20].find(n => n >= v) ?? 20);
}
export const sumOf = (d: Damage) => {
  const terms = d.dice.join(' + ') + (d.modifier ? ` ${d.modifier > 0 ? '+' : '−'} ${Math.abs(d.modifier)}` : '');
  return d.dice.length > 1 || d.modifier ? `${terms} = ${d.total}` : String(d.total);
};
export const lossOf = (d: Damage) => (d.loss > 0 ? `${d.target}失去 ${d.loss} 点生命` : `没有伤到${d.target}`);

const OUTLINE: Record<number, string> = {
  3: 'M20 5L36 33H4z', 4: 'M20 3l18 32H2z', 6: 'M6 6h28v28H6z', 8: 'M20 2l15 18-15 18L5 20z', 10: 'M20 2l17 19-17 17L3 21z', 12: 'M20 3l17 13-6 20H9L3 16z', 20: 'M20 2l16 9v18l-16 9-16-9V11z',
};
const Chip = ({ sides, text }: { sides: number; text: string }) => (
  <svg className="chip-die" viewBox="0 0 40 40" aria-hidden="true"><path d={OUTLINE[sides] ?? OUTLINE[20]} /><text x="20" y={sides === 3 || sides === 4 ? 31 : 27} textAnchor="middle">{text}</text></svg>
);
const Chips = ({ damage, faces }: { damage: Damage; faces?: number[] }) => {
  const sides = sidesOf(damage);
  return <span className="chips">{damage.dice.map((v, i) => <Chip key={i} sides={sides[i] ?? 6} text={String(faces?.[i] ?? v)} />)}</span>;
};

/** 自己的伤害，落定后留在正文里 */
export function SettledDamage({ damage }: { damage: Damage }) {
  return (
    <div className="roll dmg">
      <p className="meta">伤害 {damage.formula}</p>
      <div className="rr"><Chips damage={damage} /><strong>{sumOf(damage)}</strong>{damage.armor > 0 && <span className="meta">护甲 {damage.armor}</span>}</div>
      <p className="dmg-loss">{lossOf(damage)}</p>
    </div>
  );
}

/** 别人的伤害只占一行，跳几下就定 */
export function InlineDamage({ damage, live, onDone }: { damage: Damage; live: boolean; onDone: () => void }) {
  const [faces, setFaces] = useState<number[] | undefined>(() => (live && !reducedMotion() ? sidesOf(damage).map(() => 1) : undefined));
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (!live) { setFaces(undefined); return; }
    const sides = sidesOf(damage);
    let n = 0, timer = 0;
    const finish = () => { setFaces(undefined); Snd.tap(); timer = window.setTimeout(() => done.current(), 420); };
    const step = () => {
      if (n++ >= 8) { finish(); return; }
      setFaces(sides.map(s => 1 + Math.floor(Math.random() * s)));
      timer = window.setTimeout(step, 56);
    };
    if (reducedMotion()) finish(); else step();
    return () => window.clearTimeout(timer);
    // 刷新数据不重演
  }, [live]);
  return (
    <div className="roll dmg line">
      <Chips damage={damage} faces={faces} />
      <span className="meta">伤害 {damage.formula}</span>
      {!faces && <><b>{sumOf(damage)}</b>{damage.armor > 0 && <span className="meta">护甲 {damage.armor}</span>}<span className="dmg-loss">{lossOf(damage)}</span></>}
    </div>
  );
}

const TONES = [[213, 70, 48], [58, 45, 180], [35, 112, 74], [150, 84, 20]] as const;

/** 自己的伤害骰：多面骰从右下抛进来，停稳后加总，再减去护甲 */
function DamageTable({ damage, who, onDone, onFast }: { damage: Damage; who: string; onDone: () => void; onFast: () => void }) {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), pit = useRef<HTMLDivElement>(null);
  const skip = useRef(false), finish = useRef(onDone);
  const [step, setStep] = useState(0); // 0 滚动，1 加总，2 伤害落定
  useEffect(() => { finish.current = onDone; });

  useEffect(() => {
    const cv = canvas.current, x = cv?.getContext('2d'), box = pit.current?.getBoundingClientRect();
    if (!cv || !x || !box) { finish.current(); return; }
    const still = reducedMotion(), d = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    cv.width = W * d; cv.height = H * d;
    const sides = sidesOf(damage), kinds = [...new Set(sides)], n = damage.dice.length, per = Math.min(n, 5), rows = Math.ceil(n / Math.max(1, per)), T = still ? 1 : 1050;
    const r = Math.min(58, box.width / Math.max(1, per) / 2.5, box.height / Math.max(1, rows) / 2.05);
    const dice = damage.dice.map((v, i) => {
      const shape = shapeOf(sides[i] ?? 6), row = Math.floor(i / per), inRow = Math.min(per, n - row * per);
      return {
        v, shape, sides: sides[i] ?? 6, col: TONES[kinds.indexOf(sides[i] ?? 6) % TONES.length] ?? TONES[0], pose: rest(shape),
        tx: box.left + box.width / 2 + ((i % per) - (inRow - 1) / 2) * r * 2.4, ty: box.top + box.height / 2 + (row - (rows - 1) / 2) * r * 2.05,
        delay: still ? 0 : i * 80, axis: [-0.5 - Math.random() * 0.4, 1, 0.3 + Math.random() * 0.4] as const, turns: 11 + Math.random() * 4,
      };
    });
    const end = T + n * 80;
    let alive = true, down = false, raf = 0, land: () => void = () => undefined;
    const landed = new Promise<void>(res => { land = res; }), wait = (ms: number) => new Promise<void>(res => { window.setTimeout(res, ms); });
    skip.current = false;
    setStep(0);
    if (n) Snd.dice(4 + n);
    const t0 = performance.now();
    const frame = (now: number) => {
      if (!alive) return;
      const t = skip.current || down ? 1e6 : now - t0;
      x.setTransform(d, 0, 0, d, 0, 0);
      x.clearRect(0, 0, W, H);
      for (const q of dice) {
        const p = Math.min(1, Math.max(0, (t - q.delay) / T)), e = 1 - Math.pow(1 - p, 2.6);
        const X = W + 80 + (q.tx - W - 80) * e, Y = H * 0.82 + (q.ty - H * 0.82) * e, z = Math.abs(Math.cos(e * Math.PI * 3.5)) * Math.pow(1 - e, 1.15) * 200;
        x.save();
        x.globalAlpha = 0.26 / (1 + z * 0.012); x.fillStyle = '#120c3a';
        x.beginPath(); x.ellipse(X + 5 + z * 0.3, Y + r * 0.9 + z * 0.12, r * 0.9, r * 0.22, 0, 0, 7); x.fill();
        x.restore();
        const pose: M = mul(spin(q.axis, (1 - e) * q.turns), q.pose);
        drawPoly(x, X, Y - z, r, q.shape, q.sides, q.v, pose, q.col);
      }
      if (t >= end && !down) { down = true; land(); }
      // 停稳就不再重画，画面留在最后一帧
      if (!down) raf = requestAnimationFrame(frame);
    };
    const play = async () => {
      await landed; if (!alive) return;
      const hurried = skip.current;
      setStep(1);
      await wait(hurried || still ? 60 : 480); if (!alive) return;
      setStep(2);
      Snd.stamp();
      const hold = hurried ? 480 : 1250;
      skip.current = false;
      for (let i = 0; i < hold && !skip.current; i += 60) { await wait(60); if (!alive) return; }
      root.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still ? 1 : 200, fill: 'forwards' });
      await wait(still ? 1 : 200); if (!alive) return;
      finish.current();
    };
    raf = requestAnimationFrame(frame);
    void play();
    const key = (e: KeyboardEvent) => { if (e.target instanceof Element && root.current?.contains(e.target)) return; if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); skip.current = true; } };
    window.addEventListener('keydown', key);
    return () => { alive = false; cancelAnimationFrame(raf); window.removeEventListener('keydown', key); };
    // 每次伤害只演一遍，刷新数据不重演
  }, []);

  return (
    <div className="rt" ref={root} role="dialog" aria-label={`${who}的伤害骰`} onClick={() => { skip.current = true; }}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="rtc">
        <p className="who">{who}的伤害骰</p>
        <p className="meta">{damage.formula}，对{damage.target}</p>
        <div className="pit" ref={pit} />
        <div className="dmg-sum" aria-live="assertive">
          {step > 0 && <strong>{sumOf(damage)}</strong>}
          {step > 0 && damage.armor > 0 && <span className="meta">护甲 {damage.armor}</span>}
          {step > 1 && <p className="dmg-loss">{lossOf(damage)}</p>}
        </div>
        <p className="skip"><button type="button">跳过这次</button><button type="button" onClick={e => { e.stopPropagation(); onFast(); }}>以后直接看结果</button></p>
      </div>
    </div>
  );
}

/** 自己这一行的骰子：先检定，再伤害，都放完才露出正文 */
export function MyDice({ line, who, onDone, onFast }: { line: RecordLine; who: string; onDone: () => void; onFast: () => void }) {
  const [checked, setChecked] = useState(!line.roll);
  const { roll, damage } = line;
  if (roll && !checked) return <DiceTable roll={roll} who={who} onDone={damage ? () => setChecked(true) : onDone} onFast={onFast} />;
  return damage ? <DamageTable damage={damage} who={who} onDone={onDone} onFast={onFast} /> : null;
}
