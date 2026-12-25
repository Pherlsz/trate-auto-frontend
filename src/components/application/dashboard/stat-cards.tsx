
/**
 * Adapted from BoardUI's PlainStatCard and StatCards grid (MIT).
 * Source: https://github.com/BoardUI/boardui/blob/8190cb4318307e7c3ed193e2a6bc6c18fcc73517/components/application/dashboard/stat-cards.tsx
 * Copyright (c) 2026 Mertcan Dundar Esmergul (BoardUI).
 * See LICENSE.boardui-stat-cards.md beside this file.
 * Only the plain card structure is retained; semantic workshop tokens, no
 * demo numbers, no count-up, no default data or dependency on a Pro template.
 */
import type {ReactNode} from 'react';
import {Chip} from '@/components/base/badges/chip';

export type Stat={
 label:string;value:string;icon?:ReactNode;
 delta?:string;caption?:string;note?:string;highlight?:boolean;
};

/** BoardUI plain stat card — icon tile, label, value and delta chip. */
export function PlainStatCard({stat}:{stat:Stat}){
 return <article className={'finance6-metric'+(stat.highlight?' finance6-metric-primary':'')} aria-label={stat.label}>
   <div className="finance6-metric-title">
     <span>{stat.label}</span>
     {stat.icon&&<span className="finance6-card-icon" aria-hidden="true">{stat.icon}</span>}
   </div>
   <div className="finance6-stat-value">
     <strong className="finance6-value">{stat.value}</strong>
     {stat.delta!==undefined&&<Chip variant="caption" color="neutral" className="finance6-delta-chip">{stat.delta}</Chip>}
   </div>
   {stat.note&&<small>{stat.note}</small>}
   {stat.caption&&<small className="finance6-change">{stat.caption}</small>}
 </article>;
}

export function StatCards({stats,className='finance6-primary-grid'}:{stats:Stat[];className?:string}){
 return <div className={className}>{stats.map(stat=><PlainStatCard key={stat.label} stat={stat}/>)}</div>;
}
