/* 多面骰的形体。顶点按正多面体给出，面由顶点推出来，画的时候按真实朝向投影。
   数字印在面上，跟着骰子一起转；停下时朝前的那一面就是服务器给的点数。 */
type V = readonly [number, number, number];
export type M = readonly [V, V, V];
interface Face { at: number[]; n: V; c: V; up: V; right: V; num: boolean }
interface Shape { v: V[]; f: Face[]; type: number }

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mean = (p: V[]): V => { const s = p.reduce<V>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]); return [s[0] / p.length, s[1] / p.length, s[2] / p.length]; };
const turn = (m: M, a: V): V => [dot(m[0], a), dot(m[1], a), dot(m[2], a)];
export const mul = (a: M, b: M): M => {
  const col = (i: 0 | 1 | 2): V => [b[0][i], b[1][i], b[2][i]], row = (r: V): V => [dot(r, col(0)), dot(r, col(1)), dot(r, col(2))];
  return [row(a[0]), row(a[1]), row(a[2])];
};
/** 绕单位轴转一个角度 */
export const spin = (axis: V, t: number): M => {
  const [x, y, z] = unit(axis), c = Math.cos(t), s = Math.sin(t), k = 1 - c;
  return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]];
};

const P = (1 + Math.sqrt(5)) / 2, S = [-1, 1];
const cyc = (a: number, b: number): V[] => S.flatMap(i => S.flatMap((j): V[] => [[0, i * a, j * b], [i * a, j * b, 0], [j * b, 0, i * a]]));
const cube: V[] = S.flatMap(x => S.flatMap(y => S.map((z): V => [x, y, z])));
const POINTS: Record<number, () => V[]> = {
  3: () => S.flatMap(z => [0, 1, 2].map((i): V => [Math.cos(i * 2.0944) * 0.86, Math.sin(i * 2.0944) * 0.86, z * 0.95])),
  4: () => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
  6: () => cube,
  8: () => S.flatMap((s): V[] => [[s, 0, 0], [0, s, 0], [0, 0, s]]),
  10: () => {
    const h = (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5)), ring = Array.from({ length: 10 }, (_, i): V => [Math.cos(i * Math.PI / 5), Math.sin(i * Math.PI / 5), i % 2 ? h : -h]);
    return [...ring, [0, 0, 1], [0, 0, -1]];
  },
  12: () => [...cube, ...cyc(1 / P, P)],
  20: () => cyc(1, P),
};

function build(type: number): Shape {
  const raw = (POINTS[type] ?? POINTS[20])?.() ?? [], far = Math.max(...raw.map(p => Math.hypot(...p)));
  const v = raw.map((p): V => [p[0] / far, p[1] / far, p[2] / far]), f: Face[] = [], known = new Set<string>();
  const EPS = 1e-3, get = (i: number): V => v[i] ?? [0, 0, 0];
  for (let a = 0; a < v.length; a++) for (let b = a + 1; b < v.length; b++) for (let c = b + 1; c < v.length; c++) {
    let n = unit(cross(sub(get(b), get(a)), sub(get(c), get(a))));
    const d = dot(n, get(a)), side = v.map(p => dot(n, p) - d);
    if (side.some(s => s > EPS) && side.some(s => s < -EPS)) continue;
    if (side.some(s => s > EPS)) n = [-n[0], -n[1], -n[2]];
    const at = side.flatMap((s, i) => (Math.abs(s) <= EPS ? [i] : [])), key = at.join();
    if (known.has(key)) continue;
    known.add(key);
    const mid = mean(at.map(get)), longest = (p: V[]) => p.reduce((x, y) => (Math.hypot(...sub(y, mid)) > Math.hypot(...sub(x, mid)) + EPS ? y : x));
    // 方形的面以边为上，其余以最远的尖角为上
    const boxy = type === 6 || type === 3;
    let up = unit(sub(longest(at.map(get)), mid)), right = cross(up, n);
    const order = () => at.sort((i, j) => Math.atan2(dot(sub(get(i), mid), up), dot(sub(get(i), mid), right)) - Math.atan2(dot(sub(get(j), mid), up), dot(sub(get(j), mid), right)));
    order();
    if (boxy) { up = unit(sub(longest(at.map((i, k) => mean([get(i), get(at[(k + 1) % at.length] ?? i)]))), mid)); right = cross(up, n); }
    f.push({ at, n, c: mid, up, right, num: type !== 3 || at.length === 4 });
  }
  return { v, f, type };
}
const shapes = new Map<number, Shape>();
export function shapeOf(sides: number): Shape {
  const type = POINTS[sides] ? sides : 20, old = shapes.get(type);
  if (old) return old;
  const made = build(type);
  shapes.set(type, made);
  return made;
}

/** 停稳时的姿态：第一个带数字的面朝前，稍微侧一点，看得出是立体的 */
export function rest(s: Shape): M {
  const f = s.f.find(x => x.num);
  return f ? mul(mul(spin([1, 0, 0], 0.26), spin([0, 1, 0], -0.3)), [f.right, f.up, f.n]) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
}

const SIZE: Record<number, number> = { 3: 0.72, 4: 0.6, 6: 0.72, 8: 0.56, 10: 0.5, 12: 0.5, 20: 0.36 };
const LIGHT = unit([-0.45, 0.7, 0.75]);

/** value 是最后朝前的点数，其余的面按顺序往下排 */
export function drawPoly(x: CanvasRenderingContext2D, X: number, Y: number, r: number, s: Shape, sides: number, value: number, m: M, col: readonly [number, number, number]) {
  const p = s.v.map(v => turn(m, v)), first = s.f.findIndex(f => f.num);
  let n = 0;
  s.f.forEach((f, i) => {
    const mark = f.num ? (i === first ? value : sides === s.type ? ((value - 1 + ++n) % sides) + 1 : 0) : 0, z = turn(m, f.n);
    if (z[2] <= 0.02) return;
    const k = 0.5 + 0.62 * Math.max(0, dot(z, LIGHT)), tone = (c: number) => Math.round(Math.min(255, c * Math.min(1, k) + Math.max(0, k - 1) * 255));
    x.beginPath();
    f.at.forEach((q, j) => { const v = p[q] ?? [0, 0, 0]; if (j) x.lineTo(X + v[0] * r, Y - v[1] * r); else x.moveTo(X + v[0] * r, Y - v[1] * r); });
    x.closePath();
    x.fillStyle = `rgb(${tone(col[0])},${tone(col[1])},${tone(col[2])})`; x.fill();
    x.strokeStyle = '#F4F2EC'; x.lineWidth = Math.max(1.4, r * 0.035); x.lineJoin = 'round'; x.stroke();
    if (!mark) return;
    const c = turn(m, f.c), u = turn(m, f.up), w = turn(m, f.right);
    x.save();
    x.transform(w[0], -w[1], -u[0], u[1], X + c[0] * r, Y - c[1] * r);
    x.fillStyle = '#fff'; x.font = `700 ${r * (SIZE[s.type] ?? 0.4) * (mark > 9 && s.type < 20 ? 0.8 : 1)}px "TR Num","DIN Condensed","Arial Narrow",sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(mark), 0, r * 0.04);
    x.restore();
  });
}
