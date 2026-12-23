import { useId } from 'react';
import type { Story } from './contract';
import { STORIES } from './stories';

/* 双色油印：墨色一版，专色一版，故意错开几像素。图形沿用原型。 */
const INK = '#2B2175';
const PAPER = '#F4F2EC';

const useSvgId = (prefix: string) => prefix + useId().replace(/[^a-zA-Z0-9]/g, '');

export function Cover({ story }: { story: Story }) {
  const id = useSvgId('h');
  const c = STORIES[story].spot;
  if (story !== 'train' && story !== 'tape') {
    return <span aria-hidden="true" className="generated-cover" style={{backgroundColor:c}}><small>TR Game</small><strong>{STORIES[story].title}</strong><small>{STORIES[story].genre}</small></span>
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
      {story === 'train' ? <>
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
