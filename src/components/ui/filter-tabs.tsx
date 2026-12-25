import type { ReactNode } from 'react';
import {PillTab} from '@/components/base/tabs/pill-tab';

export type FilterTab<T extends string> = { value:T; label:ReactNode; count?:number; disabled?:boolean };

/** BoardUI pills use the app CSS selection state; no hidden animated thumb or layout observers. */
export function FilterTabs<T extends string>({label,items,value,onValueChange,className=''}:{
 label:string; items:readonly FilterTab<T>[]; value:T; onValueChange:(value:T)=>void; className?:string;
}){
 return <div role="group" className={`relative inline-flex items-center gap-1 ds-filter-tabs ${className}`} aria-label={label}>
  {items.map(item=>item.disabled?<button key={item.value} type="button" disabled aria-pressed={value===item.value}>{item.label}{item.count!==undefined&&<span className="ds-filter-count">{item.count}</span>}</button>:<PillTab key={item.value} variant="gray" isSelected={value===item.value} onSelect={()=>onValueChange(item.value)}>{item.label}{item.count!==undefined&&<span className="ds-filter-count">{item.count}</span>}</PillTab>)}
 </div>;
}
