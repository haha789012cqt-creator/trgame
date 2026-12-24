/** 秘境版画。深色块刻出剪影，重复线条用作石纹、瓦片与水纹。 */
import type { ReactNode } from 'react';
const I = '#2B2175',
  P = '#F4F2EC',
  C = 'var(--spot)';
type Plate = { dot: string };
const repeat = (n: number, fn: (i: number) => ReactNode) =>
  Array.from({ length: n }, (_, i) => <g key={i}>{fn(i)}</g>);
const stroke = (color = I, w = 3) => ({
  stroke: color,
  strokeWidth: w,
  fill: 'none',
  strokeLinejoin: 'round' as const,
});
function Peak({ x, y, s = 1, fill = I }: { x: number; y: number; s?: number; fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path fill={fill} d="M-113 210l44-96 9-4 24-50 3-18L0 0l16 28 13 9 11 43 10-6 21 61 18 13 15 62Z" />
      <path
        fill={P}
        d="M0 2l-14 57-10-2-27 48 16-47 1-14ZM-20 69l-7 42-30 44 12-28ZM10 34l22 45-14-8 6-1ZM47 86l-3 36-9 6Z"
      />
      <path d="M2 48l-5 31-12 22M30 110l13 55M-9 120l-22 56" {...stroke(P, 2)} />
    </g>
  );
}
function Bank({ x, y, s = 1, color = P }: { x: number; y: number; s?: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={color}>
      <path d="M0 15h48C44 3 58 0 69 6 81-19 121-19 127 7c8-5 17-4 21 3h32q11 0 10 7H0ZM27 23h95v4H27Zm113 0h67v4h-67ZM5 32h68v3H5Z" />
    </g>
  );
}
function Walker({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        fill={I}
        d="M-19 1L0-8 19 1 5 2l-2 7 7 5 5 17-6-3 7 16-10 1-1 13H2L0 44l-4 14h-4l1-14h-12l9-17-8 5 9-18 6-5-2-7Z"
      />
      <path d="M-14 38 16 9m-7 4 6 6" {...stroke(I, 3)} />
      <path d="M-8 11l14-3q22 2 30-5-7 13-25 10L-5 16Z" fill={C} />
      <path {...stroke(P, 1.3)} d="M-8 23l6 3 12-10M-13 40l8-11M4 29l6 10" />
    </g>
  );
}
function Idol({ x, y, s = 1, dot }: { x: number; y: number; s?: number; dot: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        fill={I}
        d="M-117 190l11-51 21-29 42-18 13-27-9-28 9-21 16-8-4-18 9-11 24 5 3 16-8 8 23 8 6 20-8 24 7 28 57 26 26 75Z"
      />
      <path fill={P} d="M-28 33L0 20l28 13-3 21-9 17L1 84l-18-14-10-15Z" />
      <path
        fill={I}
        d="M-29 38l26 8-7 3-12-4 5 8-9-5Zm58 0L6 43l-4 15 10 3 7-8-10 2 5-7 8-3 1 5Zm-43 26 13-6 13 7 6 11-16-10-17 10Z"
      />
      <path fill={I} d="M-25 57l14 17 9-4 12 6 15-19-5 30-8 21-10 10-11-26-6 15-7-33Z" />
      <path
        d="M-5 78L2 98M7 81l3 8 4-12M-28 27Q0 7 29 26M-17 1L17 4M-40 96l40 41 39-41M-56 103l50 52 58-52M-35 125l-24 44m93-44 32 50"
        {...stroke(P, 3)}
      />
      {[-1, 1].map((k) => (
        <g key={k} transform={`scale(${k} 1)`}>
          <path d="M45 107l38 5 17 12 5 18-39-19-14 17Z" fill={dot} />
          {repeat(4, (i) => (
            <path d={`M${62 + i * 2} ${129 + i * 10}q21-3 45 17`} {...stroke(P, 2.5)} />
          ))}
          <path fill={P} d="M32 51l11-7-4 16-7 6Zm-1 23 10 9 18 5-11 3Z" />
          <path d="M33 100l-9 15 4 11-8 1 3 9" {...stroke(C, 2)} />
        </g>
      ))}
      <path
        d="M-93 182l55-38 17 15 17-3 14 7 10-9 38-8 39 32-67 21h-73Z"
        fill={I}
        stroke={P}
        strokeWidth="3"
      />
      <path d="M10 163l-12 6 21-1-25 10 31-2M-30 163l-18-6-19 17M-17 166l-9 9-17 5" {...stroke(P, 3)} />
    </g>
  );
}
function Horizon({ dot }: { dot: string }) {
  return (
    <>
      <circle cx="333" cy="90" r="80" fill={C} />
      {[24, 97, 146, 216, 287, 418, 490, 550, 618].map((x, i) => (
        <Peak key={x} x={x} y={35 + (i % 3) * 30} s={1.2} fill={dot} />
      ))}
      <Peak x={30} y={25} s={1.3} />
      <Peak x={580} y={46} />
      <Peak x={114} y={106} s={0.78} />
      <Peak x={478} y={118} s={0.76} />
      <Bank x={-28} y={110} />
      <Bank x={443} y={137} />
      <Bank x={155} y={65} s={0.75} />
    </>
  );
}
function Steps({ x, y, width }: { x: number; y: number; width: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {repeat(15, (i) => {
        const half = width * (1 + (i * i) / 46),
          h = i * 3.7 + i * i * 0.45;
        return (
          <path
            fill={I}
            stroke={P}
            strokeWidth="1.6"
            d={`M${-half} ${h}h${half * 2}l${4 + i} ${5 + i}h${-half * 2 - i * 2 - 8}Z`}
          />
        );
      })}
    </g>
  );
}
export function SummitCover({ dot }: Plate) {
  return (
    <>
      <circle cx="148" cy="146" r="126" fill={C} />
      <circle cx="148" cy="146" r="112" {...stroke(P, 2)} />
      {repeat(36, (i) => (
        <path transform={`rotate(${i * 10} 148 146)`} d="M148 6v31" {...stroke(I, 1.6)} />
      ))}
      <Idol x={150} y={85} s={0.96} dot={dot} />
      <Peak x={21} y={92} s={1.45} />
      <Peak x={282} y={132} s={1.3} />
      <Bank x={-58} y={183} s={0.94} />
      <Bank x={172} y={221} />
      <Bank x={-34} y={249} />
      <path fill={P} d="M0 305l86-33 70-6 54 4 90 30v100H0Z" />
      <Peak x={16} y={278} s={1.3} />
      <Peak x={262} y={308} />
      <Steps x={150} y={278} width={18} />
      <circle cx="150" cy="255" r="27" fill={P} />
      <Walker x={150} y={232} s={1.01} />
      <path d="M-10 315Q70 359 124 282M310 315Q235 359 177 282" {...stroke(I, 4)} />
      <path d="M0 352l52-40 37 88H0M300 347l-41-32-45 85h86" fill={I} />
      <path d="M37 356l17-23 6 31M250 347l9-13 24 32" fill={C} />
    </>
  );
}
function Pagoda({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-62 0h124v80H-62Z" fill={I} />
      <path d="M-31 20h62v60h-62Z" fill={P} />
      <path d="M-100-33Q-60-8-29-37L0-58 29-37Q60-8 100-33L80 3H-80Z" fill={I} />
      <path d="M-85-16Q-45-6 0-45 45-6 85-16M-69 6H69M-42 17v59m84-59v59" {...stroke(P)} />
      <path d="M-70 10H70" {...stroke(C, 6)} />
      {[-1, 1].map((k) => (
        <g transform={`scale(${k} 1)`} key={k}>
          <path d="M76 1v49" {...stroke(I, 3)} />
          <rect fill={C} x="68" y="16" width="16" height="23" rx="6" />
        </g>
      ))}
    </g>
  );
}
function Pilgrim({ dot }: Plate) {
  return (
    <>
      <Horizon dot={dot} />
      <Pagoda x={340} y={61} s={0.64} />
      <path d="M282 114l122-4 55 45-238 5Z" fill={I} />
      <Bank x={169} y={151} />
      <Bank x={324} y={177} s={1.3} />
      <Steps x={340} y={117} width={17} />
      <path d="M106 214Q237 232 316 110M520 199Q417 228 367 110" {...stroke(I, 4)} />
      <Walker x={339} y={124} s={0.86} />
      <Peak x={37} y={149} />
      <Peak x={610} y={107} />
    </>
  );
}
function Summit({ dot }: Plate) {
  return (
    <>
      <Horizon dot={dot} />
      <Idol x={318} y={33} s={0.78} dot={dot} />
      <Bank x={89} y={149} />
      <Bank x={371} y={165} />
      <path d="M75 241l98-53 302-2 97 55" fill={I} />
      <ellipse cx="323" cy="196" rx="136" ry="14" {...stroke(P, 3)} />
      <ellipse cx="323" cy="196" rx="78" ry="8" {...stroke(C, 3)} />
      <Walker x={322} y={157} s={0.65} />
    </>
  );
}
function Compass({ dot }: Plate) {
  return (
    <>
      <Horizon dot={dot} />
      {[139, 320, 501].map((x, i) => (
        <Pagoda key={x} x={x} y={i === 1 ? 53 : 82} s={i === 1 ? 0.89 : 0.7} />
      ))}
      <path d="M0 240v-53l161-65h318l161 65v53Z" fill={I} />
      <g transform="translate(320 174) scale(1 .256)">
        {repeat(4, (i) => (
          <circle r={211 - i * 39} {...stroke(i % 2 ? C : P, 6)} />
        ))}
        {repeat(40, (i) => (
          <path transform={`rotate(${9 * i})`} d={i % 5 ? 'M0-200v16' : 'M0-210v80'} {...stroke(P, 5)} />
        ))}
        {repeat(8, (i) => (
          <path transform={`rotate(${i * 45})`} fill={C} d="M0 0l-30-33 30-98Z" />
        ))}
      </g>
      <Walker x={191} y={121} s={0.67} />
    </>
  );
}
function Forest({ dot }: Plate) {
  return (
    <>
      <path fill={C} d="M0 0h640v240H0Z" />
      {repeat(22, (i) => (
        <g transform={`translate(${i * 33 - 36} 0) skewX(${((i * 7) % 17) - 8})`}>
          <rect width={10 + (i % 9)} height="240" fill={i % 3 ? dot : P} />
          {repeat(4, (j) => (
            <path d={`M-2 ${j * 60 + (i % 7) * 5}h22`} {...stroke(I, 2)} />
          ))}
        </g>
      ))}
      <Bank x={126} y={128} />
      <Bank x={369} y={154} />
      {repeat(7, (i) => (
        <g transform={`translate(${i * 84 + 48} ${151 + ((i * 33) % 52)})`}>
          <path d="M-26 0h52v91h-52" fill={I} />
          <ellipse rx="26" ry="8" fill={P} stroke={I} strokeWidth="4" />
          <ellipse rx="16" ry="4" fill={I} />
          <path d="M-16 15v35M-9 22v12" {...stroke(P, 2)} />
        </g>
      ))}
      {[-1, 1].map((k) => (
        <g key={k} transform={`translate(${k === 1 ? 0 : 640} 0) scale(${k} 1)`} fill={I}>
          <path d="M0 0h25l46 240H29ZM97 0h27L88 240H56ZM51 141Q120 40 265 43q-113 7-214 108Z" />
          {repeat(10, (i) => (
            <path
              transform={`translate(${110 + i * 14} ${83 - i * 8 + i * i * 0.38}) rotate(${i % 2 ? 12 : -69})`}
              d="M0 0q52-6 70 29Q25 28 0 0"
            />
          ))}
        </g>
      ))}
      <Walker x={300} y={91} s={1.12} />
    </>
  );
}
function Forge({ dot }: Plate) {
  return (
    <>
      <rect width="640" height="240" fill={I} />
      <path fill={C} d="M0 207l92-41-23-43 59 18-27-93 74 83 19-46q57 80 37 131l-127 24H0Z" />
      <path fill={P} d="M75 208l24-46 34 25 8-54 33 48 17-21 22 54Z" />
      <path fill={dot} d="M440 0h200v156L525 79l43 102-86-54Z" />
      <path
        d="M360-10v66h-49v52h152V56h-50v-66ZM209 143h268l-11 35-40 12v14l52 22H267l43-20v-26Z"
        fill={P}
      />
      <path fill={C} d="M318 71h139v29H318ZM249 151h219l-25 15H297ZM261 134h181v7H261Z" />
      <path d="M347 186h49m-39-10h50m-63 25h42M376 0v54" {...stroke(I, 4)} />
      {repeat(38, (i) => (
        <path
          transform={`translate(${230 + ((i * 79) % 369)} ${34 + ((i * 49) % 102)}) rotate(${((i * 11) % 120) - 60})`}
          d="M0 0l3-12 2 16Z"
          fill={i % 3 ? C : P}
        />
      ))}
    </>
  );
}
function Wheel({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {repeat(12, (i) => (
        <path d={`M0 0V${-r - 11}h26`} {...stroke(I, 8)} transform={`rotate(${i * 30})`} />
      ))}
      <circle r={r} {...stroke(I, 13)} />
      <circle r={r} {...stroke(P, 2)} />
      <circle r="14" fill={C} stroke={I} strokeWidth="5" />
    </g>
  );
}
function Falls({ dot }: Plate) {
  return (
    <>
      <rect width="640" height="240" fill={I} />
      <path fill={dot} d="M20 0h560L409 142 16 224Z" />
      <path fill={C} d="M83 0h282l-39 179 86 61H3l108-114Z" />
      {repeat(19, (i) => (
        <path
          d={`M${94 + 14 * i} 0q${i % 2 ? 9 : -3} ${i * 3 + 57} ${-12 + (i % 6) * 4} ${110 + ((i * 91) % 99)}`}
          {...stroke(P, (i % 4) + 3)}
        />
      ))}
      <path d="M0 133l633-25M0 168l640-28" {...stroke(P, 6)} />
      {repeat(19, (i) => (
        <path d={`M${i * 33} ${131 - i}v33`} {...stroke(I, 6)} />
      ))}
      <Wheel x={402} y={138} r={87} />
      <Bank x={36} y={203} s={1.5} />
      <Bank x={343} y={221} s={1.3} />
      <Walker x={204} y={86} s={0.95} />
    </>
  );
}
function Belfry({ dot }: Plate) {
  return (
    <>
      <Horizon dot={dot} />
      <path d="M0 39h640M320 0v77M101 33v207M539 33v207" {...stroke(I, 20)} />
      <path d="M0 152q320 95 640 0M0 122q320 93 640 0" {...stroke(I, 5)} />
      {repeat(21, (i) => (
        <path d={`M${i * 32} ${121 + 46 - (i - 10) ** 2 * 0.46}v32`} {...stroke(I, 3)} />
      ))}
      <path d="M216 187q32-21 30-71-4-52 74-52t74 52q0 48 30 71Z" fill={I} />
      <ellipse cx="320" cy="187" rx="105" ry="15" fill={P} stroke={I} strokeWidth="6" />
      <circle cx="320" cy="188" r="13" fill={I} />
      <path d="M245 103q74-14 148 0M236 162q84-15 168 0" {...stroke(C, 7)} />
      {repeat(9, (i) => (
        <circle cx={263 + 14 * i} cy={125 + (i - 4) ** 2 * 0.42} r="4.6" fill={P} />
      ))}
    </>
  );
}
function Grotto({ dot }: Plate) {
  return (
    <>
      <rect width="640" height="240" fill={I} />
      <path fill={C} d="M20 149Q180-8 318 27L447 3 628 155Z" />
      <path fill={P} d="M133 144l79-62 11 22 78-44 71 58 65-44 74 73Z" />
      <path
        fill={I}
        d="M110 22l85 80 7-62 41 22 20-58 55 67 15-52 47 22 49-24 37 95 5-88 106 98-1-130H110Z"
      />
      <path fill={dot} d="M0 149h640L310 240Z" />
      {repeat(29, (i) => (
        <path d={`M${(i * 179) % 580} ${145 + 3 * i}h${(i % 7) * 8 + 26}`} {...stroke(i % 3 ? P : C, 2)} />
      ))}
      {repeat(5, (i) => (
        <g transform={`translate(${60 + i * 111} ${177 + ((i * 23) % 46)}) rotate(-9)`} fill={P}>
          <path d="M0 0q12-17 26-10v18Q11 14 0 0M72 0l18-13v26Z" />
          <circle cx="13" cy="-3" r="3" fill={I} />
          <path d="M23 0h54m-43-10L29 0l6 9m10-17-6 8 6 8m11-15-6 7 6 6m10-11-5 5 5 4" {...stroke(P, 3)} />
        </g>
      ))}
    </>
  );
}
function Orchard({ dot }: Plate) {
  return (
    <>
      <Horizon dot={dot} />
      <Pagoda x={454} y={129} s={0.79} />
      <path
        fill={I}
        d="M0 195l123-16 58 28 176-33 113 19 170-36v83H0ZM49 193L158 129l-14-57-93-32V24l111 24 26 43 50-66 33 12-62 65 94-12 34-34 8 26-41 31-93 15-35 54Z"
      />
      <path d="M120 167l51-38-9-60m26 43 60-10" {...stroke(P, 4)} />
      {[
        [73, 24],
        [247, 31],
        [354, 64],
        [114, 40],
        [301, 26],
      ].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          {repeat(6, (i) => (
            <ellipse cx={i * 18 - 53} cy={(i % 2) * 11} rx="38" ry="16" fill={I} />
          ))}
          {repeat(4, (i) => (
            <circle cx={i * 31 - 45} cy={16 + (i % 2) * 12} r="9" fill={C} stroke={I} strokeWidth="2" />
          ))}
        </g>
      ))}
      <Walker x={299} y={146} s={0.7} />
    </>
  );
}
function Quarry({ dot }: Plate) {
  return (
    <>
      <path fill={C} d="M0 0h640v240H0Z" />
      <path fill={dot} d="M0 24l230 59 152 13L640 7v233H0Z" />
      <path d="M0 37h60v19h65v28h390V56h65V37h60" {...stroke(I, 11)} />
      {repeat(3, (row) =>
        repeat(8, (i) => (
          <g transform={`translate(${i * 91 + row * 17 - 25} ${87 + row * 56}) scale(${0.68 + row * 0.2})`}>
            <path
              fill={I}
              stroke={P}
              strokeWidth="2"
              d="M-42 82l6-51 13-12 9-3v-31l14-9 13 9v31l23 12 6 54Z"
            />
            <path d="M-15-3H14M-9 4l5 3M10 4L4 7M-20 24L0 40l20-16M-21 47h42M-21 57h42" {...stroke(P, 3)} />
            <path fill={I} d="M-42 72V-44l-5 5 8-38 7 38-5-5V72Z" />
            <path fill={P} d="M-37-32l17-1 16 8-19-2-14 6Z" />
          </g>
        )),
      )}
      <path fill={I} d="M0 0h36v240H0ZM604 0h36v240h-36Z" />
    </>
  );
}
function Library({ dot }: Plate) {
  return (
    <>
      <Horizon dot={dot} />
      {[-1, 1].map((k) => (
        <g key={k} transform={`translate(${k === 1 ? 0 : 640} 0) scale(${k} 1)`}>
          <path fill={I} d="M0 0h125l27 44 43-11 12 93 46 92H0Z" />
          {repeat(3, (i) => (
            <g transform={`translate(${87 + i * 28} ${26 + 74 * i})`}>
              <path d="M-97 0h145l40-12-16 24H-97Z" fill={C} stroke={I} strokeWidth="3" />
              <rect x="-91" y="14" width="147" height="46" fill={I} />
              {repeat(6, (j) => (
                <g transform={`translate(${j * 22 - 82} 23)`}>
                  <rect width="16" height="24" fill={j % 2 ? C : P} />
                  <path d="M1 9h14M8 0v24" {...stroke(I, 2)} />
                </g>
              ))}
              <path d="M-100 52H75M-97 60H64" {...stroke(P, 4)} />
            </g>
          ))}
        </g>
      ))}
      <g transform="translate(233 21) rotate(23)">
        <path d="M0 0v252M27 0v252" {...stroke(I, 6)} />
        {repeat(17, (i) => (
          <path d={`M-3 ${i * 15}h34`} {...stroke(I, 3)} />
        ))}
      </g>
      <path d="M170 191Q340 250 465 191M177 170Q340 228 468 170" {...stroke(I, 4)} />
      <Walker x={338} y={176} s={0.75} />
    </>
  );
}
function Crag({ dot }: Plate) {
  return (
    <>
      <Horizon dot={dot} />
      <path d="M0 50Q352 245 640 64M0 80Q352 273 640 94" {...stroke(I, 4)} />
      <Peak x={90} y={26} s={1.6} />
      <Peak x={548} y={50} s={1.5} />
      {repeat(3, (i) => (
        <path
          transform={`translate(${258 + i * 84} ${41 + (i % 2) * 35}) scale(${i === 1 ? 1 : 0.51}) rotate(${-23 + i * 15})`}
          d="M-88-23l46 2 39 18L34-26 86-29 67-21l14 2-39 5-26 21-9 3 8 13-20-3 1-10-41-16-32-6 12-4Z"
          fill={I}
        />
      ))}
      <path fill={C} d="M269 168l17 64h54l15-65Z" stroke={I} strokeWidth="5" />
      <path d="M271 168l41-20 43 19M290 176l9 46m30-45-6 45" {...stroke(I, 4)} />
    </>
  );
}
function Mirror({ dot }: Plate) {
  return (
    <>
      <rect width="640" height="240" fill={I} />
      {repeat(14, (i) => (
        <path d={`M${i * 63 - 98} 240L320 110`} {...stroke(C, 2)} />
      ))}
      {repeat(5, (i) => (
        <g transform={`translate(${56 + i * 133} 115) scale(${i === 2 ? 1.36 : 0.93})`}>
          <ellipse rx="62" ry="90" fill={i === 2 ? C : dot} stroke={P} strokeWidth="5" />
          <ellipse rx="56" ry="84" {...stroke(I, 3)} />
          <Walker x={0} y={-45} s={1.76} />
          <path d="M-43-65l34 68-32 58M-9 3l53 48m-16-14 23-62M-9 3L14-83" {...stroke(P, 3)} />
        </g>
      ))}
    </>
  );
}
function Reliquary({ dot }: Plate) {
  return (
    <>
      <rect width="640" height="240" fill={I} />
      {[-1, 1].map((k) => (
        <g key={k} transform={`translate(320 0) scale(${k} 1)`}>
          <path fill={C} d="M0 0h304l-65 38 71-8-28 44-65 63-78-29L0 95Z" />
          <path fill={I} d="M0 6l72 33L215 5l-37 33 53-13-88 61-58-20L3 87Z" />
          <path fill={P} d="M85 52l104-24-55 40Z" />
          <circle cx="128" cy="49" r="12" fill={I} />
          <path fill={P} d="M146 97l41 16-31 92-16-34Zm64 12 21 5-28 47Z" />
          <path fill={dot} d="M0 87l43-34 37 32-38-11Z" />
          {repeat(4, (j) =>
            repeat(4, (i) => (
              <g transform={`translate(${202 + i * 37 - j * 10} ${157 + 23 * j + 10 * (i % 2)})`}>
                <path fill={(i + j) % 2 ? C : P} d="M-18 1h36Q14 17 0 17T-18 1M-10 17h20v4h-20Z" />
              </g>
            )),
          )}
        </g>
      ))}
      <rect x="228" y="132" width="184" height="92" rx="12" fill={C} stroke={P} strokeWidth="5" />
      <path d="M229 166h182m-144-33v90m106-90v90M322 160v22" {...stroke(I, 9)} />
      <circle cx="322" cy="169" r="12" fill={P} />
      <path d="M322 164v12" {...stroke(I, 5)} />
    </>
  );
}
export const summitScenes = {
  pilgrim: { name: '残阶入云', alt: '断阶与铁链连着两峰之间的山门。', draw: Pilgrim },
  compass: { name: '铜盘与三门', alt: '三座门环绕一座嵌着铜盘的圆坪。', draw: Compass },
  forest: { name: '竹阵', alt: '风吹弯两列青竹，崖间一排短桩高低不一。', draw: Forest },
  forge: { name: '地炉', alt: '巨锤悬在铁砧之上，左侧是地火。', draw: Forge },
  falls: { name: '飞瀑栈桥', alt: '水帘从崖上垂下，栈道贴着水车通往山内。', draw: Falls },
  belfry: { name: '山中悬钟', alt: '两根粗柱间吊着巨钟，索桥从钟口下方穿过。', draw: Belfry },
  grotto: { name: '暗湖', alt: '洞顶石笋倒垂，鱼骨在湖面连成一线。', draw: Grotto },
  orchard: { name: '云上药庐', alt: '老树的果子从树梢垂下，药庐在崖边。', draw: Orchard },
  quarry: { name: '兵坑', alt: '持枪的石俑在坑中列成方阵。', draw: Quarry },
  library: { name: '石壁书楼', alt: '两侧山壁上嵌着数层书阁，有竹梯与窄桥相连。', draw: Library },
  crag: { name: '雪崖飞鹰', alt: '鹰群在双峰间盘旋，铁索下挂着一顶小轿。', draw: Crag },
  mirror: { name: '千面铜镜', alt: '一排镜子映出武者的身影，镜面满是裂纹。', draw: Mirror },
  reliquary: { name: '兽口藏金', alt: '两枚尖牙悬在宝箱旁，周围是成堆的金盏。', draw: Reliquary },
  summit: { name: '云上石台', alt: '云海尽头，武神石像俯视着石台上的旅人。', draw: Summit },
};
