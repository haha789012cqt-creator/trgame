import { SummitCover } from './SummitArt';
import { useId } from 'react';
import type { Story } from './contract';
import { storyOf } from './stories';

/* 双色油印：墨色一版，专色一版，故意错开几像素。图形沿用原型。 */
export const INK = '#2B2175';
export const PAPER = '#F4F2EC';

export const useSvgId = (prefix: string) => prefix + useId().replace(/[^a-zA-Z0-9]/g, '');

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

/* 《尸城破晓》：木刻的城门压着满月，斗笠行者背对着我们，尸影从门洞和右侧围上来 */
function CityCover({ dot, c }: { dot: string; c: string }) {
  const bricks = [268, 284, 300, 316, 332];
  const knife = { fill: 'none', stroke: PAPER, strokeWidth: 2.4, strokeLinecap: 'round' } as const;
  return (
    <>
      <path d="M0 0h300v400H0z" fill={INK} />
      {/* 满月，墨版和专色版错开几像素。月晕用刻刀排线 */}
      <circle cx="146" cy="104" r="84" fill={PAPER} />
      <circle cx="151" cy="109" r="84" fill={c} />
      <g {...knife}><circle cx="150" cy="107" r="98" strokeDasharray="22 9 7 11" /><circle cx="150" cy="107" r="110" strokeDasharray="9 15 28 12" strokeWidth="2" /><circle cx="150" cy="107" r="123" strokeDasharray="5 21 14 17" strokeWidth="1.600" /></g>
      <g stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none"><path d="M96 74q12-10 24-6M104 86q8-6 18-4M182 60q12 4 17 15M190 78q5 5 5 13M128 48q8-3 15 0" /></g>
      {/* 横云 */}
      <path d="M-8 92h74q10 0 10 6t-10 6H-8zM206 122h60q9 0 9 5t-9 5h42v10h-86q-8 0-8-5t8-5h-16q-8 0-8-5t8-5zM34 134h70q8 0 8 4t-8 4H34q-8 0-8-4t8-4z" fill={INK} stroke={PAPER} strokeWidth="2.400" />
      {/* 城楼上层 */}
      <path d="M145 90h10v16h-10z" fill={INK} />
      <path d="M78 146q34-6 50-40h44q16 34 50 40l8-9-3 21H73l-3-21z" fill={INK} stroke={PAPER} strokeWidth="3" strokeLinejoin="round" />
      <path d="M134 112l-24 38M144 112l-10 38M156 112l10 38M166 112l24 38" {...knife} />
      <path d="M100 158h100v22H100z" fill={INK} stroke={PAPER} strokeWidth="3" />
      {[108, 126, 144, 162, 180].map(x => <path key={x} d={`M${x} 163h12v12h-12z`} fill={c} />)}
      {/* 城楼下层 */}
      <path d="M48 212q40-6 58-34h88q18 28 58 34l9-10-4 23H43l-4-23z" fill={INK} stroke={PAPER} strokeWidth="3" strokeLinejoin="round" />
      <path d="M112 184l-34 34M126 184l-20 34M142 184l-6 34M158 184l6 34M174 184l20 34M188 184l34 34" {...knife} />
      <path d="M70 225h160v24H70z" fill={INK} stroke={PAPER} strokeWidth="3" />
      {[80, 105, 180, 205].map(x => <path key={x} d={`M${x} 230h15v15h-15z`} fill={c} />)}
      <path d="M129 228h42v17h-42z" fill={PAPER} stroke={INK} strokeWidth="2" /><path d="M137 233v7M146 233v7M155 233v7M163 233v7" stroke={INK} strokeWidth="3" />
      {/* 城墙：垛口、砖缝，右半压一层网点作背光 */}
      <path d="M-4 352V246h16v-12h20v12h16v-12h20v12h164v-12h20v12h16v-12h20v12h16v106z" fill={PAPER} stroke={INK} strokeWidth="4" />
      <path d="M196 250h104v100H196z" fill={dot} />
      <g stroke={INK} strokeWidth="2">{bricks.map((y, i) => <g key={y}><path d={`M0 ${y}h100M200 ${y}h100`} />{[0, 1, 2, 3].map(n => <path key={n} d={`M${12 + n * 27 + (i % 2) * 13} ${y - 16}v16M${208 + n * 27 + (i % 2) * 13} ${y - 16}v16`} />)}</g>)}</g>
      {/* 门洞里是火光，尸影拥在门口 */}
      <path d="M96 354v-46q0-52 54-52t54 52v46z" fill={INK} />
      <path d="M107 354v-45q0-42 43-42t43 42v45z" fill={c} />
      <g fill={INK} stroke={INK} strokeLinecap="round">
        <path d="M118 354l3-36q9-6 18 0l3 36zM156 354l2-32q9-6 17 0l4 32z" stroke="none" />
        <circle cx="128" cy="306" r="8" stroke="none" /><circle cx="168" cy="311" r="7.500" stroke="none" />
        <path d="M122 322l-14 5M137 322l14-7M159 326l-13 4M174 325l13-6" strokeWidth="5" fill="none" />
        <path d="M121 299l-4-6M127 297v-7M134 299l4-5M163 303l-4-5M170 302l3-6" strokeWidth="2.500" fill="none" />
      </g>
      {/* 出城的路 */}
      <path d="M-4 350h308v54H-4z" fill={INK} />
      <path d="M108 352h84l62 52H34z" fill={PAPER} /><path d="M108 352h84l62 52H34z" fill={dot} />
      <path d="M8 364h54M-4 380h40M214 360h70M250 376h54M14 393h22" {...knife} />
      {/* 斗笠行者：背影，剑斜背，红巾被风扯起 */}
      <path d="M34 364L142 288" stroke={PAPER} strokeWidth="12" strokeLinecap="round" /><path d="M34 364L142 288" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <path d="M124 290l12 17" stroke={PAPER} strokeWidth="7" strokeLinecap="round" />
      <path d="M72 372l-6 34h15l6-30zM98 374l5 32h15l-7-36z" fill={INK} stroke={PAPER} strokeWidth="3" />
      <path d="M66 280q24 10 50 0 8 40 24 92l-15-7-7 15-16-9-12 14-13-13-15 10-3-16-14 5q17-48 21-91z" fill={INK} stroke={PAPER} strokeWidth="4" strokeLinejoin="round" />
      <path d="M74 300q-3 34-12 62M88 302q0 36-3 66M104 300q4 34 12 60" {...knife} />
      <path d="M68 280q24 12 48 0l3 13q-27 12-54 0z" fill={c} stroke={PAPER} strokeWidth="2.500" />
      <path d="M114 284q22-14 38 0 12 9 26 0-10 18-28 12-16-7-34 1z" fill={c} stroke={PAPER} strokeWidth="2.500" strokeLinejoin="round" />
      <path d="M91 226l57 47q-57 24-114 0z" fill={PAPER} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <path d="M91 230L52 274M91 230l-19 49M91 230v52M91 230l19 49M91 230l39 44" stroke={INK} strokeWidth="2.200" /><path d="M70 252q21 9 42 0" fill="none" stroke={c} strokeWidth="5" />
      {/* 近处的尸影，伸手去抓 */}
      <path d="M246 406l-14-86q20-20 46-10l30 14v82z" fill={INK} stroke={PAPER} strokeWidth="4" strokeLinejoin="round" />
      <path d="M242 326l-54 8M246 346l-46 16" stroke={PAPER} strokeWidth="17" strokeLinecap="round" /><path d="M244 326l-55 8M248 346l-47 16" stroke={INK} strokeWidth="10" strokeLinecap="round" />
      <path d="M188 330l-12-5M187 335l-13 2M190 340l-10 6M200 357l-11-1M200 363l-11 5M204 368l-6 8" stroke={PAPER} strokeWidth="3" strokeLinecap="round" />
      <path d="M238 294q-4-26 19-29 25-2 26 24 0 20-15 27-23 4-30-22z" fill={INK} stroke={PAPER} strokeWidth="4" />
      <path d="M244 270l-7-12M254 265l-2-14M265 265l5-13M275 271l10-9" stroke={PAPER} strokeWidth="3" strokeLinecap="round" />
      <path d="M244 289l10 2M260 291l9-3" stroke={c} strokeWidth="5" strokeLinecap="round" /><path d="M247 304q8-5 17-1" {...knife} />
      <path d="M262 324l-5 24M274 326l1 34M286 332l4 26M256 366l8 26M280 374l3 22" {...knife} />
    </>
  );
}

export function Cover({ story }: { story: Story }) {
  const id = useSvgId('h');
  const info = storyOf(story), c = info.spot;
  if (story !== 'wushen' && story !== 'train' && story !== 'tape' && story !== 'fog' && story !== 'pier' && story !== 'city' && story !== 'city2') {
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
      {story === 'wushen' ? <g style={{'--spot':c} as React.CSSProperties}><SummitCover dot={dot}/></g> : story === 'city' || story === 'city2' ? <CityCover dot={dot} c={c} /> : story === 'fog' ? <FogCover dot={dot} c={c} /> : story === 'pier' ? <PierCover dot={dot} c={c} /> : story === 'train' ? <>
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
