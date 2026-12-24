import { summitScenes } from './SummitArt';
import { useState, type MouseEvent, type ReactNode } from 'react';
import { INK, PAPER, useSvgId } from './art';
import type { Illustration } from './contract';
import { Snd } from './sound';

/* 正文里的横幅木刻。只画场所本身，不画路线，也不画剧情结果。
   墨色一版，专色跟着剧本走，专色故意错开几像素。 */
const C = 'var(--spot)';
const cut = { stroke: PAPER, strokeWidth: 2.4, strokeLinecap: 'round', fill: 'none' } as const;
const ink = { stroke: INK, strokeWidth: 3, strokeLinecap: 'round', fill: 'none' } as const;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** 水纹：一排排断续的短弧 */
const Waves = ({ y, rows, from = 0, to = 640, style = ink }: { y: number; rows: number; from?: number; to?: number; style?: object }) => (
  <g {...style}>{range(rows).map(r => <path key={r} d={range(Math.floor((to - from) / 58)).map(i => `M${from + 8 + i * 58 + (r % 2) * 26} ${y + r * 14}q9-6 18 0t18 0`).join('')} />)}</g>
);
/** 行尸：佝偻、伸手，用镜像和缩放变出一群 */
const Husk = ({ x, y, k = 1, flip = false }: { x: number; y: number; k?: number; flip?: boolean }) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -k : k} ${k})`}>
    <path d="M-10 0l3-34q-4-16 8-20 14-2 15 14l-2 18 5 22h-9l-5-18-6 18z" fill={INK} stroke={PAPER} strokeWidth="2" strokeLinejoin="round" />
    <path d="M10-46l22 5M8-40l20 9" stroke={INK} strokeWidth="5.500" strokeLinecap="round" /><path d="M32-41l6-3M32-40l6 3M28-31l6 1" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    <circle cx="9" cy="-61" r="8.500" fill={INK} stroke={PAPER} strokeWidth="2" /><path d="M3-68l-4-5M9-70v-6M15-67l4-4" {...ink} strokeWidth="2" /><path d="M11-62h4" stroke={C} strokeWidth="2.600" />
  </g>
);

function Gate({ dot }: { dot: string }) {
  return (
    <>
      <circle cx="455" cy="70" r="52" fill={C} /><path d="M0 0h640v150H0z" fill={dot} opacity=".55" />
      <path d="M392 60h92q8 0 8 5t-8 5H380q-8 0-8 5M60 38h110q8 0 8 5t-8 5H40" {...ink} strokeWidth="4" />
      {/* 城楼 */}
      <path d="M232 62q36-6 52-34h72q16 28 52 34l8-8-3 20H227l-3-20z" fill={INK} stroke={PAPER} strokeWidth="3" /><path d="M292 34l-26 28M308 34l-10 28M332 34l10 28M348 34l26 28" {...cut} />
      <path d="M248 74h144v24H248z" fill={INK} />{range(7).map(i => <path key={i} d={`M${258 + i * 18} 80h11v12h-11z`} fill={C} />)}
      {/* 城墙 */}
      <path d={`M-4 206V110${range(20).map(i => `h17v${i % 2 ? 10 : -10}h16v${i % 2 ? -10 : 10}`).join('')}V206z`} fill={INK} />
      <g {...cut} strokeWidth="1.600" opacity=".75">{range(5).map(r => <path key={r} d={range(15).map(i => `M${6 + i * 44 + (r % 2) * 20} ${124 + r * 17}h26`).join('')} />)}</g>
      {/* 门洞 */}
      <path d="M262 208v-42q0-50 58-50t58 50v42z" fill={PAPER} /><path d="M270 208v-40q0-44 50-44t50 44v40z" fill={C} transform="translate(3 2)" />
      <path d="M270 208v-40q0-44 24-44v84zM370 208v-40q0-44-22-43v83z" fill={INK} /><path d="M278 150v50M362 150v50" {...cut} strokeDasharray="1 9" strokeWidth="4" />
      <path d="M0 206h640v34H0z" fill={PAPER} /><path d="M0 206h262l-40 34H0zM378 206h262v34H420z" fill={INK} /><path d="M20 222h80M130 230h60M450 220h70M550 231h66" {...cut} />
      <Husk x={318} y={210} k={0.72} /><Husk x={150} y={228} k={1.15} /><Husk x={76} y={234} k={0.9} /><Husk x={512} y={230} k={1.2} flip /><Husk x={586} y={236} k={0.95} flip />
    </>
  );
}

function Yard({ dot }: { dot: string }) {
  const cloth = [[250, 62, 74], [322, 44, 56], [376, 78, 66], [462, 50, 80]] as const;
  return (
    <>
      <path d="M0 0h640v132H0z" fill={dot} /><circle cx="560" cy="48" r="26" fill={PAPER} stroke={INK} strokeWidth="3" />
      {/* 院墙和瓦檐 */}
      <path d="M170 98h474v72H170z" fill={PAPER} stroke={INK} strokeWidth="3" /><path d="M166 88h478v13H166z" fill={INK} /><path d={range(24).map(i => `M${176 + i * 20} 101q8 8 16 0`).join('')} {...ink} />
      <path d="M590 170v-46q0-22 22-22h30v68z" fill={INK} /><path d="M602 170v-42q0-14 14-14h26v56z" fill={C} />
      {/* 屋子在左边 */}
      <path d="M-4 170V78h164v92z" fill={INK} /><path d="M-8 82L20 30h126l42 52z" fill={INK} stroke={PAPER} strokeWidth="3" /><path d="M30 36L14 78M56 36L46 78M82 36v42M108 36l10 42M134 36l22 42" {...cut} />
      <path d="M22 102h54v44H22z" fill={C} /><path d="M40 102v44M58 102v44M22 124h54" stroke={INK} strokeWidth="4" /><path d="M100 100h40v70h-40z" fill={PAPER} /><path d="M120 100v70M106 118h8M126 118h8" {...ink} />
      {/* 地面 */}
      <path d="M0 170h640v70H0z" fill={PAPER} /><path d="M0 170h640" {...ink} /><path d="M20 196h70M120 220h90M250 200h40M520 192h80M440 226h120M580 214h40" {...ink} strokeWidth="2" />
      {/* 晾衣架：两组叉杆架着长竿，布影落在地上 */}
      <path d="M244 214h110l24 12H262zM372 216h150l20 12H390z" fill={dot} />
      <g stroke={INK} strokeWidth="6" strokeLinecap="round"><path d="M214 56l26 162M240 54l-32 164M528 52l28 168M554 50l-34 170" /><path d="M196 62L576 54" /></g>
      {cloth.map(([x, w, h], i) => <g key={x}><path d={`M${x} 60h${w}l${i % 2 ? 5 : -3} ${h}q-${w / 4} 9-${w / 2} 0t-${w / 2} 2z`} fill={i % 2 ? INK : C} stroke={INK} strokeWidth="3" strokeLinejoin="round" /><path d={`M${x + w * 0.3} 68l-2 ${h - 18}M${x + w * 0.68} 68l3 ${h - 22}`} {...(i % 2 ? cut : ink)} strokeWidth="2" /></g>)}
    </>
  );
}

function Clinic({ dot }: { dot: string }) {
  return (
    <>
      {/* 屋里：墙、药柜 */}
      <path d="M0 0h390v240H0z" fill={INK} /><path d="M24 26h118v136H24z" fill={PAPER} /><path d="M24 26h118v136H24z" fill={dot} />
      <g fill={PAPER} stroke={INK} strokeWidth="3">{range(16).map(i => <path key={i} d={`M${30 + (i % 4) * 27} ${33 + Math.floor(i / 4) * 31}h24v26H${30 + (i % 4) * 27}z`} />)}</g>
      <g fill={INK}>{range(16).map(i => <circle key={i} cx={42 + (i % 4) * 27} cy={46 + Math.floor(i / 4) * 31} r="3" />)}</g>
      {/* 格子窗，窗光斜落在地上 */}
      <path d="M176 34h176v104H176z" fill={C} stroke={PAPER} strokeWidth="5" /><path d="M220 34v104M264 34v104M308 34v104M176 68h176M176 103h176" stroke={INK} strokeWidth="5" /><path d="M264 34v104" stroke={PAPER} strokeWidth="4" />
      <path d="M190 196h166l26 34H200z" fill={C} opacity=".9" /><path d="M234 196l14 34M278 196l18 34M320 196l22 34" stroke={INK} strokeWidth="5" />
      {/* 诊案、药罐 */}
      <path d="M30 178h134v11H30z" fill={PAPER} /><path d="M42 189v42M152 189v42" stroke={PAPER} strokeWidth="6" /><path d="M56 178q-8-22 6-24h16q14 2 6 24zM110 178v-10h34v10z" fill={C} stroke={PAPER} strokeWidth="2.500" /><path d="M64 150h12" {...cut} strokeWidth="4" />
      {/* 廊：一排柱子往远处收 */}
      <path d="M390 0h250v240H390z" fill={PAPER} /><path d="M390 0h250L520 92h-28L390 28z" fill={INK} /><path d="M390 240L492 142h28l120 98z" fill={dot} /><path d="M390 240L492 142M640 240L520 142" {...ink} />
      <path d="M492 92h28v50h-28z" fill={C} stroke={INK} strokeWidth="3" />
      <path d="M396 18h17v210h-17zM438 48h12v138h-12zM468 70h8v90h-8zM616 14h19v216h-19zM574 44h13v142h-13zM544 68h8v90h-8z" fill={INK} />
      <path d="M420 206l72-58M424 220l72-66M612 206l-86-58" {...ink} strokeWidth="2" /><path d="M430 24l70 60M470 12l34 70M560 12l-42 70" {...cut} />
      <path d="M594 60v18M588 78h13v20h-13z" fill={C} stroke={INK} strokeWidth="3" />
    </>
  );
}

function Market({ dot }: { dot: string }) {
  const fish = (x: number, y: number, k = 1) => <g key={x} transform={`translate(${x} ${y}) scale(${k})`}><path d="M0-22v8" {...ink} /><path d="M0-14q12 14 0 36-12-22 0-36zM0 20l-8 12h16z" fill={INK} stroke={PAPER} strokeWidth="1.500" /><circle cx="0" cy="-5" r="1.800" fill={PAPER} /></g>;
  return (
    <>
      <path d="M0 0h640v96H0z" fill={dot} />
      {/* 地面以上：一溜棚子和鱼摊 */}
      {[10, 150, 290].map((x, i) => (
        <g key={x}>
          <path d={`M${x + 8} 58v78M${x + 118} 58v78`} stroke={INK} strokeWidth="6" />
          <path d={`M${x} 62l14-30h98l14 30z`} fill={i % 2 ? INK : C} stroke={INK} strokeWidth="3.500" strokeLinejoin="round" /><path d={`M${x + 34} 34l-8 28M${x + 63} 34v28M${x + 92} 34l8 28`} {...(i % 2 ? cut : ink)} />
          <path d={`M${x + 14} 74h98`} {...ink} strokeWidth="2" />{[30, 52, 74, 96].map(d => fish(x + d, 92, 0.62))}
          <path d={`M${x + 12} 118h102l-6 20H${x + 18}z`} fill={PAPER} stroke={INK} strokeWidth="3" /><path d={`M${x + 24} 116q12-10 24 0l9-5v10l-9-5M${x + 70} 116q12-10 24 0l9-5v10l-9-5`} fill={INK} stroke={INK} strokeWidth="2" />
        </g>
      ))}
      <path d="M0 138h640v102H0z" fill={INK} /><path d="M12 156h70M110 172h90M30 196h80M150 214h70M20 226h50M250 160h60" {...cut} opacity=".7" />
      {/* 地面以下：冰窖剖面，台阶下去，冰砖成垛 */}
      <path d="M470 138V96q0-26 44-26t44 26v42z" fill={INK} stroke={PAPER} strokeWidth="3" /><path d="M484 138v-34q0-18 30-18t30 18v34z" fill={C} />
      <path d="M340 230v-46q0-24 30-24h114l12-22h34v18h16v18h16v18h16v38z" fill={PAPER} /><path d="M340 230v-46q0-24 30-24h114l12-22h34v18h16v18h16v18h16v38z" fill={dot} opacity=".5" />
      <g fill={PAPER} stroke={INK} strokeWidth="3" strokeLinejoin="round">{([[354, 206], [396, 206], [438, 206], [374, 182], [416, 182]] as const).map(([x, y]) => <g key={`${x}${y}`}><path d={`M${x} ${y}h40v23h-40z`} /><path d={`M${x + 8} ${y + 14}l10-9M${x + 22} ${y + 16}l8-8`} strokeWidth="2" /></g>)}</g>
      <path d="M530 156h16v18h16v18h16v18" {...ink} strokeWidth="4" />
    </>
  );
}

function Tag({ x, y, to, children }: { x: number; y: number; to: [number, number]; children: string }) {
  const w = children.length * 19 + 14;
  return <g><path d={`M${x + w / 2} ${y + 12}L${to[0]} ${to[1]}`} stroke={INK} strokeWidth="6" /><path d={`M${x + w / 2} ${y + 12}L${to[0]} ${to[1]}`} stroke={PAPER} strokeWidth="2.500" /><circle cx={to[0]} cy={to[1]} r="5" fill={PAPER} stroke={INK} strokeWidth="2.500" /><rect x={x} y={y} width={w} height="26" fill={PAPER} stroke={INK} strokeWidth="2.500" /><text x={x + w / 2} y={y + 19.5} textAnchor="middle" fontSize="18" fontWeight="800" fill={INK}>{children}</text></g>;
}

function Winch({ dot }: { dot: string }) {
  const chain = (x: number, from: number, n: number) => <g fill="none" stroke={INK} strokeWidth="3.500">{range(n).map(i => <ellipse key={i} cx={x} cy={from + i * 13} rx={i % 2 ? 2 : 5} ry="8" />)}</g>;
  return (
    <>
      <path d="M0 0h640v170H0z" fill={dot} opacity=".5" />
      {/* 横梁和滑轮 */}
      <path d="M150 26h440v16H150z" fill={INK} /><path d="M166 32h180M380 34h190" {...cut} />
      {[214, 470].map(x => <g key={x}><circle cx={x} cy="52" r="15" fill={C} stroke={INK} strokeWidth="5" /><circle cx={x} cy="52" r="4" fill={INK} /></g>)}
      {/* 左：绞盘与手刹 */}
      <path d="M40 180l28-74h16l28 74zM196 180l26-74h16l28 74z" fill={INK} /><path d="M76 96h152v44H76z" fill={PAPER} stroke={INK} strokeWidth="4" /><path d={range(11).map(i => `M${88 + i * 13} 96l-4 44`).join('')} {...ink} strokeWidth="5" />
      <circle cx="58" cy="118" r="34" fill="none" stroke={INK} strokeWidth="7" /><circle cx="58" cy="118" r="8" fill={INK} /><path d="M58 76v84M16 118h84M28 88l60 60M88 88l-60 60" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <path d="M246 140l54-60" stroke={INK} strokeWidth="13" strokeLinecap="round" /><path d="M246 140l54-60" stroke={C} strokeWidth="7" strokeLinecap="round" /><circle cx="246" cy="140" r="8" fill={INK} />
      <path d="M200 98L200 54M228 48L456 48" {...ink} strokeDasharray="9 5" strokeWidth="5" />
      {/* 中：配重 */}
      {chain(362, 52, 4)}<path d="M334 104h56l8 48h-72z" fill={INK} stroke={PAPER} strokeWidth="2.500" /><path d="M342 118h40M338 134h48" {...cut} /><circle cx="362" cy="48" r="9" fill={C} stroke={INK} strokeWidth="4" />
      {/* 右：水栅，两侧石墩 */}
      {chain(470, 70, 4)}
      <path d="M420 92h26v148h-26zM566 92h28v148h-28z" fill={INK} /><path d="M426 116h14M426 146h14M426 176h14M572 116h16M572 146h16M572 176h16" {...cut} />
      <path d="M448 122h116M448 150h116M448 178h116M460 114v110M482 114v110M506 114v110M530 114v110M552 114v110" stroke={INK} strokeWidth="6" />
      {range(5).map(i => <path key={i} d={`M${455 + i * 23} 222l5 12 6-12z`} fill={INK} />)}<path d="M470 114h40" stroke={INK} strokeWidth="6" />
      <path d="M0 180h420v60H0z" fill={INK} /><path d="M20 200h90M150 216h110M290 198h90M60 228h60" {...cut} /><path d="M446 194h120v46H446z" fill={C} opacity=".55" /><Waves y={202} rows={3} from={440} to={572} />
      <Tag x={96} y={196} to={[140, 122]}>绞盘</Tag><Tag x={262} y={196} to={[276, 107]}>手刹</Tag><Tag x={336} y={168} to={[362, 128]}>配重</Tag><Tag x={384} y={60} to={[470, 88]}>链条</Tag><Tag x={504} y={62} to={[518, 136]}>水栅</Tag>
    </>
  );
}

function Boat({ dot }: { dot: string }) {
  return (
    <>
      <path d="M0 0h640v110H0z" fill={dot} /><circle cx="118" cy="56" r="34" fill={C} />
      <path d="M0 104q60-30 130-16t150-12 170 8 190-10v40H0z" fill={INK} /><path d="M30 98q40-14 80-6M320 90q50-8 100 0M500 92q40-8 90-6" {...cut} />
      <path d="M0 112h640v128H0z" fill={PAPER} /><Waves y={126} rows={8} />
      <path d="M90 128h56M98 140h42M106 152h24" stroke={C} strokeWidth="6" strokeLinecap="round" />
      {/* 渡船：篷、橹 */}
      <path d="M212 206q34 8 122 6t130-22l18-18q-60 16-142 16t-150-14z" fill={INK} stroke={PAPER} strokeWidth="4" strokeLinejoin="round" /><path d="M232 194q90 14 216-8" {...cut} />
      <path d="M276 184v-22q0-32 52-32t54 32v20z" fill={C} stroke={INK} strokeWidth="5" /><path d="M296 180v-40M314 182v-50M332 182v-52M350 182v-50M368 180v-40M278 160h102" {...ink} />
      <path d="M452 178L540 92" stroke={INK} strokeWidth="6" strokeLinecap="round" /><path d="M446 182l-22 40" stroke={INK} strokeWidth="8" strokeLinecap="round" /><path d="M224 176v-44" stroke={INK} strokeWidth="4" /><path d="M217 118h15v18h-15z" fill={C} stroke={INK} strokeWidth="3" />
      {/* 木排：原木并着，绳子捆两道 */}
      <g fill={PAPER} stroke={INK} strokeWidth="4">{range(5).map(i => <path key={i} d={`M${498 - i * 9} ${186 + i * 10}h${108}q8 0 8 5t-8 5h-108z`} />)}</g>{range(5).map(i => <circle key={i} cx={608 - i * 9} cy={191 + i * 10} r="4" fill={C} stroke={INK} strokeWidth="2.500" />)}
      <path d="M526 184l-38 54M580 184l-38 54" stroke={INK} strokeWidth="6" />
    </>
  );
}

function Tower({ dot }: { dot: string }) {
  return (
    <>
      <path d="M0 0h640v132H0z" fill={dot} /><circle cx="412" cy="62" r="46" fill={C} />
      <path d="M0 130q70-22 150-12h90v22H0zM400 128q90-20 240-10v22H400z" fill={INK} /><path d="M20 126q50-10 90-6M470 124q60-10 120-4" {...cut} />
      <path d="M0 136h640v104H0z" fill={INK} /><Waves y={152} rows={6} style={cut} />
      {/* 石基劈开水流 */}
      <path d="M206 206l30-62h168l30 62q-114 26-228 0z" fill={PAPER} stroke={INK} strokeWidth="4" /><path d="M232 162h176M222 182h196M262 146v16M310 146v16M358 146v16M284 162v20M336 162v20M388 162v20M250 182v20M306 182v26M366 182v24" {...ink} strokeWidth="2.500" />
      <path d="M170 214q40-14 48-2M470 214q-40-14-48-2M150 226q90 14 170 12t170-12" {...cut} strokeWidth="4" />
      {/* 关楼两层 */}
      <path d="M250 104h140v42H250z" fill={INK} stroke={PAPER} strokeWidth="2.500" /><path d="M300 146v-20q0-14 20-14t20 14v20z" fill={C} />{[262, 280, 348, 366].map(x => <path key={x} d={`M${x} 114h11v16h-11z`} fill={C} />)}
      <path d="M222 104q32-4 46-26h104q14 22 46 26l7-7-2 17H217l-2-17z" fill={INK} stroke={PAPER} strokeWidth="3" /><path d="M280 82l-20 22M300 82l-8 22M320 82v22M340 82l8 22M360 82l20 22" {...cut} />
      <path d="M276 52h88v26h-88z" fill={INK} stroke={PAPER} strokeWidth="2.500" />{range(4).map(i => <path key={i} d={`M${284 + i * 20} 58h11v14h-11z`} fill={C} />)}
      <path d="M250 52q30-4 44-28h52q14 24 44 28l6-6-2 15H246l-2-15z" fill={INK} stroke={PAPER} strokeWidth="3" /><path d="M300 28l-14 22M320 26v24M340 28l14 22" {...cut} />
      <path d="M320 24V6" {...ink} strokeWidth="4" /><path d="M322 7h26l-7 6 7 7h-26z" fill={C} stroke={INK} strokeWidth="2.500" />
    </>
  );
}

function Tunnel({ dot }: { dot: string }) {
  return (
    <>
      <path d="M0 0h640v240H0z" fill={INK} />
      <g {...cut} strokeWidth="1.700" opacity=".6">{range(9).map(r => <path key={r} d={range(16).map(i => `M${4 + i * 42 + (r % 2) * 20} ${14 + r * 27}h28`).join('')} />)}</g>
      {/* 左边井筒，天光落下来 */}
      <path d="M96 0h104v182H96z" fill={PAPER} /><path d="M96 0h104v182H96z" fill={dot} /><path d="M122 0h52l22 190H100z" fill={C} /><path d="M96 0v182M200 0v128" stroke={INK} strokeWidth="6" />
      <path d="M96 30h16M96 58h20M96 86h16M96 114h20M96 142h16M184 44h16M180 72h20M184 100h16" {...ink} strokeWidth="4" /><path d="M148 0v116" {...ink} strokeWidth="4" strokeDasharray="7 4" /><path d="M136 116h24l-3 22h-18z" fill={INK} stroke={PAPER} strokeWidth="2" />
      {/* 右边砖券暗渠，一层层往里收 */}
      <path d="M196 240V128q20-74 178-74t186 86v100z" fill={PAPER} /><path d="M196 240V128q20-74 178-74t186 86v100z" fill={dot} />
      <path d="M262 212v-52q0-72 112-72t114 72v52z" fill={INK} stroke={PAPER} strokeWidth="4" /><path d="M306 204v-36q0-46 68-46t70 46v36z" fill={PAPER} /><path d="M306 204v-36q0-46 68-46t70 46v36z" fill={dot} /><path d="M340 198v-22q0-24 34-24t36 24v22z" fill={INK} />
      <path d="M210 124l54 24M262 82l30 38M330 60l12 32M412 60l-10 32M484 80l-32 38M540 122l-54 26" {...ink} strokeWidth="5" />
      {/* 渠水 */}
      <path d="M0 196h640v44H0z" fill={INK} /><path d="M100 196h100l20 44H84z" fill={C} opacity=".85" /><path d="M340 198h70l80 42H262z" fill={PAPER} opacity=".22" /><Waves y={208} rows={3} style={cut} />
    </>
  );
}

function Dawn({ dot }: { dot: string }) {
  return (
    <>
      <circle cx="398" cy="112" r="74" fill={C} /><path d="M0 0h640v52H0z" fill={dot} opacity=".6" /><g stroke={C} strokeWidth="7" strokeLinecap="round"><path d="M398 26V8M322 58l-16-14M474 58l16-14M296 100h-26M500 100h26" /></g>
      <path d="M40 60h120q8 0 8 5t-8 5H70M500 34h96q8 0 8 5t-8 5h-60" {...ink} strokeWidth="4" />
      <path d="M200 48q8-9 14 0 6-9 14 0M244 66q6-7 11 0 5-7 11 0M168 78q6-7 11 0 5-7 11 0" {...ink} />
      <path d="M0 116q90-22 200-8t210-4 230 4v18H0z" fill={INK} /><path d="M40 114q60-12 110-4M470 110q60-6 120 0" {...cut} />
      <path d="M0 126h640v114H0z" fill={PAPER} /><Waves y={138} rows={5} /><path d="M362 136h76M372 150h56M384 164h34" stroke={C} strokeWidth="7" strokeLinecap="round" />
      {/* 沙洲和芦苇 */}
      <path d="M-4 240v-42q90-34 210-18t196 26 130 34z" fill={PAPER} stroke={INK} strokeWidth="4" /><path d="M-4 240v-42q90-34 210-18t196 26 130 34z" fill={dot} opacity=".7" /><path d="M40 210h50M120 198h60M210 212h70M90 228h80M300 226h60M400 230h40" {...ink} strokeWidth="2.500" />
      <g {...ink}>{range(9).map(i => <path key={i} d={`M${30 + i * 13} ${204 - (i % 3) * 3}q${4 + i}-40 ${(i % 2 ? 12 : -6) + i}-${66 + (i % 4) * 11}`} />)}</g>
      <g fill={INK}>{range(9).map(i => <ellipse key={i} cx={30 + i * 13 + (i % 2 ? 12 : -6) + i} cy={204 - (i % 3) * 3 - 72 - (i % 4) * 11} rx="4" ry="12" transform={`rotate(${i % 2 ? 14 : -8} ${30 + i * 13 + (i % 2 ? 12 : -6) + i} ${132 - (i % 4) * 11})`} />)}</g>
      <path d="M560 222q20-22 34-26M572 226q24-16 42-14M584 230q22-6 40 0" {...ink} />
    </>
  );
}

const SCENES: Record<Illustration, { name: string; alt: string; draw: (p: { dot: string }) => ReactNode }> = {
  ...summitScenes,
  gate: { name: '古城门', alt: '高大的城门立在城墙正中，门洞里透着火光，城门内外都有行尸的影子。', draw: Gate },
  yard: { name: '小院', alt: '屋子在左，院墙围着，院子当中支着晾衣架，几块布垂下来。', draw: Yard },
  clinic: { name: '医馆', alt: '左边是药柜、诊案和格子窗，右边是一条立着柱子的长廊。', draw: Clinic },
  market: { name: '鱼市', alt: '地面上一溜鱼摊棚子，地下是堆着冰砖的冰窖，有台阶通下去。', draw: Market },
  winch: { name: '绞盘与水栅', alt: '绞盘在左，旁边斜着手刹。链条绕过横梁上的滑轮，中间吊着配重，右边吊着水栅。', draw: Winch },
  boat: { name: '渡船与木排', alt: '河面上停着一条带篷的渡船，右边漂着捆好的木排。', draw: Boat },
  tower: { name: '河心关楼', alt: '两层关楼立在河心的石基上，四面都是水。', draw: Tower },
  tunnel: { name: '暗渠', alt: '左边井筒里落下天光，右边是一层层往里收的砖券暗渠，脚下有水。', draw: Tunnel },
  dawn: { name: '天亮后的沙洲', alt: '太阳升到河面上，近处是长着芦苇的沙洲。', draw: Dawn },
};

/** 正文里的一幅插画。平时是窄横幅，点开看全图；认不出的标识不画 */
export function Scene({ art }: { art: Illustration }) {
  const id = useSvgId('s'), [open, setOpen] = useState(false);
  const scene = Object.prototype.hasOwnProperty.call(SCENES, art) ? SCENES[art] : undefined;
  if (!scene) return null;
  const Draw = scene.draw;
  // 正文整行可以点着回应，点插画不算
  const toggle = (e: MouseEvent) => { e.stopPropagation(); Snd.tap(); setOpen(o => !o); };
  return (
    <figure className={`scene ${open ? 'open' : ''}`}>
      <div className="scene-pic" onClick={toggle}>
        <svg viewBox="0 0 640 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs><pattern id={id} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><circle cx="3.5" cy="3.5" r="1.9" fill={C} /></pattern></defs>
          <rect width="640" height="240" fill={PAPER} />
          <Draw dot={`url(#${id})`} />
        </svg>
      </div>
      <button type="button" aria-expanded={open} aria-label={`${scene.name}插画，${open ? '收起' : '展开'}`} onClick={toggle}><b>{scene.name}</b><span>{open ? '收起' : '展开'}</span></button>
      <figcaption hidden={!open}>{scene.alt}</figcaption>
    </figure>
  );
}
