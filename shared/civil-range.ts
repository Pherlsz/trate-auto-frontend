import {businessToday} from './business-date.ts';

export type CivilRange={from:string;to:string};
export type CivilPreset='today'|'yesterday'|'month'|'7days'|'30days'|'previousMonth'|'year'|'previousYear'|'all'|'custom';
export const recordedCivilDay=(time:string|Date):string|undefined=>{
 const date=new Date(time);
 if(!Number.isFinite(date.getTime()))return undefined;
 return businessToday(date);
};
export const civilToday=(now:Date=new Date())=>recordedCivilDay(now)!;
export const prettyCivilDay=(day:string)=>day.split('-').reverse().join('/');
export const civilDayEpoch=(day:string)=>Date.parse(day+'T12:00:00Z');
export function validCivilDay(value:string){
 return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(civilDayEpoch(value))&&new Date(civilDayEpoch(value)).toISOString().slice(0,10)===value;
}
export function shiftCivilDay(day:string,offset:number){
 return new Date(civilDayEpoch(day)+offset*86400000).toISOString().slice(0,10);
}
export const daysInRange=(r:CivilRange)=>Math.round((civilDayEpoch(r.to)-civilDayEpoch(r.from))/86400000)+1;
export function validCivilRange(r:CivilRange,today=civilToday()){
 return validCivilDay(r.from)&&validCivilDay(r.to)&&r.from<=r.to&&r.to<=today;
}
/** Calendar presets use the workshop civil date, with the historical start supplied by the caller. */
export function calendarRangeFor(preset:Exclude<CivilPreset,'custom'>,today:string,allFrom?:string):CivilRange{
 if(preset==='today')return {from:today,to:today};
 if(preset==='yesterday'){const day=shiftCivilDay(today,-1);return {from:day,to:day};}
 if(preset==='year')return {from:today.slice(0,4)+'-01-01',to:today};
 if(preset==='previousYear'){const end=shiftCivilDay(today.slice(0,4)+'-01-01',-1);return {from:end.slice(0,4)+'-01-01',to:end};}
 if(preset==='all')return {from:allFrom??today,to:today};
 if(preset==='7days')return {from:shiftCivilDay(today,-6),to:today};
 if(preset==='30days')return {from:shiftCivilDay(today,-29),to:today};
 const monthStart=today.slice(0,7)+'-01';
 if(preset==='previousMonth'){
  const end=shiftCivilDay(monthStart,-1);return {from:end.slice(0,7)+'-01',to:end};
 }
 return {from:monthStart,to:today};
}
