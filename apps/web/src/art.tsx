import { useId } from 'react';
import type { Story } from './contract';
import { storyOf } from './stories';

/* 双色油印：墨色一版，专色一版，故意错开几像素。图形沿用原型。 */
const INK = '#2B2175';
const PAPER = '#F4F2EC';

const useSvgId = (prefix: string) => prefix + useId().replace(/[^a-zA-Z0-9]/g, '');

function FogCover({ dot, c }: { dot: string; c: string }) {
  return (
    <>
      {/* 夜空与光束 */}
      <path d="M0 0h300v286H0z" fill={INK} />
      <path d="M176 112L-12 34v128zM180 112L312 62v86z" fill={c} transform="translate(4 3)" />
      <path d="M176 112L-12 58v26z" fill={PAPER} />
      <g fill={PAPER}><circle cx="42" cy="26" r="2.400" /><circle cx="98" cy="18" r="1.800" /><circle cx="236" cy="28" r="2.600" /><circle cx="274" cy="176" r="1.900" /><circle cx="34" cy="190" r="2.200" /><circle cx="110" cy="150" r="1.600" /><circle cx="252" cy="206" r="2.200" /></g>
      {/* 远处的雾 */}
      <path d="M0 236q38-22 76 0t76 0 76 0 76 0v70H0z" fill={PAPER} />
      <path d="M0 236q38-22 76 0t76 0 76 0 76 0v70H0z" fill={dot} />
      {/* 灯塔 */}
      <path d="M155 142h46l17 172h-80z" fill={PAPER} stroke={INK} strokeWidth="5" />
      <path d="M152 176h52l4.500 40h-61zM143 256h70l4 42h-78z" fill={c} transform="translate(4 3)" />
      <path d="M152 176h52l4.500 40h-61zM143 256h70l4 42h-78z" fill="none" stroke={INK} strokeWidth="4" />
      <path d="M184 142h17l17 172h-22z" fill={INK} opacity=".88" />
      <path d="M146 130h64v13h-64z" fill={PAPER} stroke={INK} strokeWidth="5" />
      <path d="M159 96h38v34h-38z" fill={c} stroke={INK} strokeWidth="5" />
      <circle cx="178" cy="113" r="9" fill={PAPER} />
      <path d="M152 97q26-36 52 0z" fill={PAPER} stroke={INK} strokeWidth="5" />
      <path d="M178 80V60" stroke={PAPER} strokeWidth="5" />
      <path d="M166 314v-20q0-10 9-10t9 10v20z" fill={INK} />
      {/* 礁石 */}
      <path d="M92 336l22-26 26-6 18 10 34-12 30 10 34 28z" fill={INK} stroke={PAPER} strokeWidth="3" />
      {/* 近处的雾与浪 */}
      <path d="M-10 322q40-24 80 0t80 0 80 0 80 0v90H-10z" fill={PAPER} />
      <path d="M-10 322q40-24 80 0t80 0 80 0 80 0v44H-10z" fill={dot} />
      <path d="M-30 356q30-20 60 0t60 0 60 0 60 0 60 0 60 0v60H-30z" fill={INK} />
      {[374, 390].map((y, i) => <path key={y} d={`M${-44 + i * 22} ${y}q30-18 60 0t60 0 60 0 60 0 60 0 60 0`} fill="none" stroke={i ? c : PAPER} strokeWidth={4 - i} />)}
    </>
  );
}

function PierCover({ dot, c }: { dot: string; c: string }) {
  const rain = [[24, 84], [70, 118], [112, 78], [150, 128], [262, 176], [36, 168], [282, 112], [134, 196], [16, 232], [276, 236], [88, 66], [184, 214]];
  return (
    <>
      {/* 雨夜与面摊的灯 */}
      <path d="M0 0h300v320H0z" fill={INK} />
      <circle cx="222" cy="126" r="74" fill={dot} />
      <path d="M222 40v52" stroke={PAPER} strokeWidth="4" />
      <circle cx="225" cy="123" r="15" fill={c} />
      <path d="M192 118l16-28h28l16 28z" fill={PAPER} stroke={INK} strokeWidth="4" />
      {/* 渡轮 */}
      <path d="M112 162v-46M112 118l34 44" fill="none" stroke={PAPER} strokeWidth="3" />
      <path d="M112 116l-22 8 22 8z" fill={c} stroke={PAPER} strokeWidth="2.500" />
      <path d="M54 164h20v-30H54z" fill={c} transform="translate(4 3)" />
      <path d="M54 164h20v-30H54z" fill="none" stroke={PAPER} strokeWidth="4" />
      <path d="M40 188v-26h108l12 26z" fill={PAPER} />
      <path d="M22 214v-28h160v28z" fill={PAPER} />
      <path d="M52 169h18v11H52zM80 169h18v11H80zM108 169h18v11h-18z" fill={c} transform="translate(2 2)" stroke={INK} strokeWidth="3" />
      {[40, 66, 92, 118, 144].map(x => <circle key={x} cx={x + 6} cy="199" r="6" fill={c} stroke={INK} strokeWidth="3" />)}
      <path d="M4 212h198l-20 34H26z" fill={INK} stroke={PAPER} strokeWidth="4" />
      <path d="M12 224h184" stroke={c} strokeWidth="5" />
      {/* 水面与倒影 */}
      <path d="M-10 244q20-12 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0v90H-10z" fill={INK} />
      {[244, 262, 281].map((y, i) => <path key={y} d={`M${-10 - i * 13} ${y}q20-12 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0`} fill="none" stroke={i === 1 ? c : PAPER} strokeWidth={4 - i * .7} />)}
      {/* 斜雨 */}
      <g stroke={PAPER} strokeWidth="2.600" strokeLinecap="round">{rain.map(([x, y]) => <path key={`${x}:${y}`} d={`M${x} ${y}l-8 24`} />)}</g>
      {/* 雨棚 */}
      <path d="M0 0h300v30H0z" fill={PAPER} />
      {[0, 1, 2, 3, 4, 5].map(i => <path key={i} d={`M${i * 50} 0h50v34a25 17 0 0 1-50 0z`} fill={i % 2 ? PAPER : c} stroke={INK} strokeWidth="4" />)}
      {/* 柜台和一碗面 */}
      <path d="M0 338h300v62H0z" fill={PAPER} />
      <path d="M0 350h300v50H0z" fill={dot} />
      <path d="M0 338h300" stroke={INK} strokeWidth="6" />
      <g fill="none" stroke={PAPER} strokeWidth="7" strokeLinecap="round"><path d="M172 262q-15-17 0-33t0-34" /><path d="M202 262q-15-15 0-29t0-28" /><path d="M232 262q-15-17 0-33" /></g>
      <path d="M118 286h166q-4 62-58 76v12h-50v-12q-54-14-58-76z" fill={c} transform="translate(5 4)" />
      <path d="M118 286h166q-4 62-58 76v12h-50v-12q-54-14-58-76z" fill="none" stroke={INK} strokeWidth="6" />
      <path d="M130 316q71 22 142 0" fill="none" stroke={PAPER} strokeWidth="7" />
      <ellipse cx="201" cy="286" rx="83" ry="19" fill={PAPER} stroke={INK} strokeWidth="6" />
      <path d="M140 287q15-13 30 0t30 0 30 0 30 0M150 295q14-10 28 0t28 0 28 0" fill="none" stroke={c} strokeWidth="4" />
      <path d="M92 300l150-31M90 288l152-27" stroke={PAPER} strokeWidth="10" strokeLinecap="round" />
      <path d="M92 300l150-31M90 288l152-27" stroke={INK} strokeWidth="5" strokeLinecap="round" />
    </>
  );
}

export function Cover({ story }: { story: Story }) {
  const id = useSvgId('h');
  const info = storyOf(story), c = info.spot;
  if (story !== 'train' && story !== 'tape' && story !== 'fog' && story !== 'pier') {
    return <span aria-hidden="true" className="generated-cover" style={{backgroundColor:c}}><small>TR Game</small><strong>{info.title}</strong><small>{info.genre}</small></span>
  }
  const dot = `url(#${id})`;
  return (
    <svg className="cv" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern id={id} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
          <circle cx="3.5" cy="3.5" r="2.1" fill={c} />
        </pattern>
      </defs>
      <rect width="300" height="400" fill={PAPER} />
      {story === 'fog' ? <FogCover dot={dot} c={c} /> : story === 'pier' ? <PierCover dot={dot} c={c} /> : story === 'train' ? <>
      <circle cx="154" cy="158" r="112" fill={c}/>
      <path d="M0 0h300v96Q150 20 0 96z" fill={INK}/>
      <path d="M52 330V150q0-66 98-66t98 66v180z" fill={INK}/>
      <path d="M78 208v-48q0-34 72-34t72 34v48z" fill={c} transform="translate(4 3)"/>
      <path d="M146 122h8v90h-8z" fill={INK}/>
      <circle cx="112" cy="172" r="13" fill={INK}/>
      <path d="M92 212q2-26 20-26t20 26z" fill={INK}/>
      <circle cx="188" cy="172" r="13" fill={INK}/>
      <path d="M168 212q2-26 20-26t20 26z" fill={INK}/>
      <circle cx="92" cy="258" r="15" fill={PAPER}/>
      <circle cx="208" cy="258" r="15" fill={PAPER}/>
      <path d="M130 250h40v5h-40zM130 262h40v5h-40z" fill={PAPER}/>
      <path d="M0 300q25-14 50 0t50 0 50 0 50 0 50 0 50 0v100H0z" fill={PAPER}/>
      <path d="M0 300q25-14 50 0t50 0 50 0 50 0 50 0 50 0v100H0z" fill={dot}/>
      {[300, 322, 346, 372].map((y, i) => <path key={y} d={`M${-20 - i * 9} ${y}q25-14 50 0t50 0 50 0 50 0 50 0 50 0 50 0`} fill="none" stroke={INK} strokeWidth={6 - i} />)}
      </> : <>
      <rect width="300" height="400" fill={dot}/>
      <g transform="rotate(-9 150 200)"><rect x="26" y="112" width="248" height="162" rx="12" fill={c}/>
      <g transform="translate(-5 -4)"><rect x="26" y="112" width="248" height="162" rx="12" fill="none" stroke={INK} strokeWidth="7"/>
      <path d="M44 130h212v74H44z" fill={PAPER} stroke={INK} strokeWidth="5"/>
      <path d="M58 146h104M58 160h70" stroke={INK} strokeWidth="4"/>
      <text x="222" y="166" fontFamily="TR Sans" fontWeight="900" fontSize="34" fill={INK} textAnchor="middle">B</text>
      <path d="M74 274l16-44h120l16 44z" fill={INK}/>
      </g>
      <rect x="86" y="178" width="118" height="42" rx="21" fill={INK}/>
      <circle cx="107" cy="199" r="14" fill={PAPER}/>
      <circle cx="183" cy="199" r="14" fill={PAPER}/>
      <circle cx="107" cy="199" r="6" fill={INK}/>
      <circle cx="183" cy="199" r="6" fill={INK}/>
      </g>
      <path d="M62 268C20 330 90 352 130 330s96-28 170 26" fill="none" stroke={INK} strokeWidth="5"/>
      <path d="M30 60v26M48 60v26M70 60h48v26" stroke={INK} strokeWidth="9" fill="none"/>
      </>}
    </svg>
  );
}

export function Badge({seat,spot}: {seat:string;spot?:string}) {
  return <i className="bu letter-badge" style={{backgroundColor:spot}} aria-hidden="true">{seat}</i>
}
