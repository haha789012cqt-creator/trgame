/* 立体十面骰。几何与着色沿用原型，用 2D Canvas 绘制。 */
export type V3 = [number, number, number];
export type M3 = [V3, V3, V3];
interface Face { vs: number[]; cen: V3; n: V3; up: V3; rt: V3; d: number }
export interface DrawOptions {
  col: V3; fg: string; tens: boolean; a: number; z: number; yaw: number; crack: number;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const apply = (m: M3, p: V3): V3 => [dot(m[0], p), dot(m[1], p), dot(m[2], p)];

export function rot([x, y, z]: V3, a: number): M3 {
  const c = Math.cos(a), s = Math.sin(a), k = 1 - c;
  return [
    [c + x * x * k, x * y * k - z * s, x * z * k + y * s],
    [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
    [z * x * k - y * s, z * y * k + x * s, c + z * z * k],
  ];
}
function mul(A: M3, B: M3): M3 {
  const row = (r: V3): V3 => [
    r[0] * B[0][0] + r[1] * B[1][0] + r[2] * B[2][0],
    r[0] * B[0][1] + r[1] * B[1][1] + r[2] * B[2][1],
    r[0] * B[0][2] + r[1] * B[1][2] + r[2] * B[2][2],
  ];
  return [row(A[0]), row(A[1]), row(A[2])];
}

const ORDER = [0, 7, 4, 1, 8, 5, 2, 9, 6, 3];
const V: V3[] = [[0, 1.02, 0], [0, -1.02, 0]];
for (let i = 0; i < 10; i++) V.push([Math.cos((i * Math.PI) / 5), i % 2 ? -0.1077 : 0.1077, Math.sin((i * Math.PI) / 5)]);
const at = (i: number): V3 => V[i] ?? [0, 0, 0];

const FACES: Face[] = ORDER.map((d, i) => {
  const e = (k: number) => 2 + ((k + 10) % 10);
  const vs = [i % 2 === 0 ? 0 : 1, e(i), e(i + 1), e(i + 2)];
  const p0 = at(i % 2 === 0 ? 0 : 1), p1 = at(e(i)), p2 = at(e(i + 1)), p3 = at(e(i + 2));
  const mid = (a: 0 | 1 | 2) => (p0[a] + p1[a] + p2[a] * 1.6 + p3[a]) / 4.6;
  const cen: V3 = [mid(0), mid(1), mid(2)];
  let n = norm(cross(sub(p1, p0), sub(p3, p0)));
  if (dot(n, cen) < 0) n = [-n[0], -n[1], -n[2]];
  const up = norm(sub(p0, p2));
  return { vs, cen, n, up, rt: cross(up, n), d };
});

const TILT = mul(rot([1, 0, 0], -0.2), rot([0, 1, 0], 0.16));
const CRACKS: [number, number][][] = [
  [[0, 0], [0.2, -0.3], [0.12, -0.6], [0.34, -0.9]],
  [[0, 0], [-0.32, 0.1], [-0.5, 0.42], [-0.8, 0.4]],
  [[0, 0], [0.3, 0.26], [0.36, 0.6], [0.62, 0.72]],
];

/** 画一枚骰子：spin 归零时，digit 那一面朝向镜头。半透明树脂先背面后正面 */
export function drawD10(x: CanvasRenderingContext2D, px: number, py: number, r: number, digit: number, spin: M3, o: DrawOptions) {
  const f = FACES.find(q => q.d === digit) ?? FACES[0];
  if (!f) return;
  const M = mul(mul(spin, mul(rot([0, 0, 1], o.yaw), TILT)), [f.rt, f.up, f.n]);
  const [h, s, l] = o.col;
  x.save();
  x.globalAlpha = o.a;
  x.translate(px, py - o.z);
  x.lineJoin = 'round';
  const path = (q: Face) => {
    x.beginPath();
    q.vs.forEach((i, j) => { const p = apply(M, at(i)); if (j) x.lineTo(p[0] * r, -p[1] * r); else x.moveTo(p[0] * r, -p[1] * r); });
    x.closePath();
  };
  for (const q of FACES) {
    if (apply(M, q.n)[2] > 0) continue;
    path(q); x.fillStyle = `hsl(${h} ${s}% ${l * 0.55}%)`; x.fill();
  }
  for (const q of FACES) {
    const n = apply(M, q.n);
    if (n[2] <= 0.01) continue;
    path(q);
    const lit = Math.max(0, n[0] * -0.4 + n[1] * 0.62 + n[2] * 0.66), c = apply(M, q.cen), L = l * (0.62 + lit * 0.62);
    const g = x.createLinearGradient(c[0] * r - r * 0.5, -c[1] * r - r * 0.6, c[0] * r + r * 0.5, -c[1] * r + r * 0.6);
    g.addColorStop(0, `hsl(${h} ${s}% ${Math.min(96, L + 9)}% / .93)`);
    g.addColorStop(1, `hsl(${h + 8} ${s}% ${Math.max(4, L - 9)}% / .93)`);
    x.fillStyle = g; x.fill();
    x.lineWidth = Math.max(1, r * 0.022); x.strokeStyle = `hsl(${h} ${s}% ${Math.min(98, l + 34)}% / .75)`; x.stroke();
    if (lit > 0.9) { x.fillStyle = `rgba(255,255,255,${(lit - 0.9) * 2.4})`; x.fill(); }
    const u = apply(M, q.up), rr = apply(M, q.rt);
    x.save();
    x.transform(rr[0], -rr[1], -u[0], u[1], c[0] * r, -c[1] * r);
    x.fillStyle = o.fg; x.font = `600 ${r * (o.tens ? 0.6 : 0.74)}px "TR Num", "Arial Narrow", sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(o.tens ? (q.d ? String(q.d * 10) : '00') : String(q.d), 0, r * 0.03);
    x.restore();
  }
  if (o.crack) {
    x.strokeStyle = '#fff'; x.lineWidth = 2.4; x.globalAlpha = o.a * o.crack;
    for (const line of CRACKS) { x.beginPath(); line.forEach(([a, b], i) => (i ? x.lineTo(a * r, b * r) : x.moveTo(a * r, b * r))); x.stroke(); }
  }
  x.restore();
}
