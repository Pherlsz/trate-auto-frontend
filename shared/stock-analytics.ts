import type {Item} from './domain.ts';
import {recordedCivilDay,civilToday,validCivilRange,type CivilRange} from './civil-range.ts';
import {stockMovementKinds,type StockMovement} from './stock.ts';

export type StockAnalyticsTotals={
 grossOut:number;returned:number;netOut:number;received:number;
 adjustmentIn:number;adjustmentOut:number;initial:number;count:number;
};
export type StockAnalyticsRow=StockAnalyticsTotals&{itemId:string;name:string;code?:string;abc?:'A'|'B'|'C'};
export type StockAnalyticsResult={
 range:CivilRange;firstDay?:string;totals:StockAnalyticsTotals;
 rows:StockAnalyticsRow[];invalidMovements:number;
};
const emptyTotals=():StockAnalyticsTotals=>({grossOut:0,returned:0,netOut:0,received:0,adjustmentIn:0,adjustmentOut:0,initial:0,count:0});
const quantity=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=999999;
const compareText=(a:string,b:string)=>a.localeCompare(b,'pt-BR')||(a<b?-1:a>b?1:0);
export const validStockAnalyticsRange=(range:CivilRange,today=civilToday())=>range.from>='1900-01-01'&&validCivilRange(range,today);

const nonempty=(value:unknown):value is string=>typeof value==='string'&&value.trim().length>0;
function movementDay(m:StockMovement,today:string):string|undefined{
 if(!m||typeof m!=='object'||!nonempty(m.id)||!nonempty(m.itemId)||!nonempty(m.itemName)||
    !stockMovementKinds.includes(m.kind)||!quantity(m.before)||!quantity(m.after)||m.delta!==m.after-m.before||m.delta===0)return;
 if((m.kind==='initial'&&(m.before!==0||m.delta<=0))||
    (m.kind==='consumption'&&m.delta>=0)||((m.kind==='return'||m.kind==='purchase')&&m.delta<=0))return;
 const onOrder=m.kind==='consumption'||m.kind==='return',onPurchase=m.kind==='purchase';
 if(onOrder){
  if(!nonempty(m.jobId)||!nonempty(m.orderId)||
     (m.quoteVersion!==undefined&&(!Number.isSafeInteger(m.quoteVersion)||m.quoteVersion<=0)))return;
 }else if(m.jobId!==undefined||m.orderId!==undefined||m.quoteVersion!==undefined)return;
 if(onPurchase){
  if(!nonempty(m.purchaseOrderId)||!nonempty(m.purchaseReceiptId))return;
 }else if(m.purchaseOrderId!==undefined||m.purchaseReceiptId!==undefined)return;
 // All movements are recorded by Store.now() as UTC ISO millisecond timestamps.
 // Reject normalized-but-invalid dates instead of silently assigning a day.
 if(typeof m.at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(m.at))return;
 const timestamp=Date.parse(m.at);
 if(!Number.isFinite(timestamp)||new Date(timestamp).toISOString()!==m.at)return;
 const day=recordedCivilDay(m.at);
 return day&&day>='1900-01-01'&&day<=today?day:undefined;
}

/** Period quantities, not revenue/installation or on-hand inventory. */
export function stockAnalytics(movements:readonly StockMovement[],items:readonly Item[],range:CivilRange,today=civilToday()):StockAnalyticsResult{
 if(!validStockAnalyticsRange(range,today))throw new RangeError('Período de estoque inválido.');
 const current=new Map(items.filter(i=>i.kind==='part').map(i=>[i.id,i]));
 const group=new Map<string,StockAnalyticsRow>();
 const fallback=new Map<string,{at:string;name:string}>();
 // Corrupted duplicate IDs cannot be resolved without inventing which ledger
 // row is authoritative. Exclude every ambiguous occurrence and count it.
 const seenIds=new Set<string>(),duplicates=new Set<string>();
 for(const movement of movements){
  if(!movement||!nonempty(movement.id))continue;
  if(seenIds.has(movement.id))duplicates.add(movement.id);
  seenIds.add(movement.id);
 }
 let firstDay:string|undefined,invalidMovements=0;
 for(const movement of movements){
  const day=movement&&duplicates.has(movement.id)?undefined:movementDay(movement,today);
  if(!day){invalidMovements++;continue;}
  if(firstDay===undefined||day<firstDay)firstDay=day;
  // Resolve fallback consistently to the latest documented name, including
  // movements outside this period. Do not mistake a rename for a new SKU.
  const prior=fallback.get(movement.itemId);
  if(!prior||movement.at>prior.at||(movement.at===prior.at&&compareText(movement.itemName,prior.name)<0))
   fallback.set(movement.itemId,{at:movement.at,name:movement.itemName});
  if(day<range.from||day>range.to)continue;
  let row=group.get(movement.itemId);
  if(!row){
   const item=current.get(movement.itemId);
   const code=item?.catalog?.localSku??item?.catalog?.manufacturerCode??item?.catalog?.catalogSku;
   row={itemId:movement.itemId,name:item?.name??movement.itemName,...(code?{code}:{}),...emptyTotals()};
   group.set(movement.itemId,row);
  }
  row.count++;
  switch(movement.kind){
   case 'consumption':row.grossOut-=movement.delta;break;
   case 'return':row.returned+=movement.delta;break;
   case 'purchase':row.received+=movement.delta;break;
   case 'initial':row.initial+=movement.delta;break;
   case 'adjustment':if(movement.delta>0)row.adjustmentIn+=movement.delta;else row.adjustmentOut-=movement.delta;break;
  }
 }
 const rows=[...group.values()];
 const totals=emptyTotals();
 for(const row of rows){
  if(!current.has(row.itemId))row.name=fallback.get(row.itemId)!.name;
  row.netOut=row.grossOut-row.returned;
  for(const key of Object.keys(totals) as (keyof StockAnalyticsTotals)[])totals[key]+=row[key];
 }
 rows.sort((a,b)=>b.grossOut-a.grossOut||b.returned-a.returned||compareText(a.name,b.name)||compareText(a.itemId,b.itemId));
 // SKU crossing a cumulative threshold belongs to the earlier group.
 // No ABC label for SKUs without gross recorded OS withdrawal.
 let preceding=0;
 for(const row of rows){
  if(!row.grossOut)break;
  const priorShare=preceding/totals.grossOut;
  row.abc=priorShare<0.8?'A':priorShare<0.95?'B':'C';
  preceding+=row.grossOut;
 }
 return {range:{...range},...(firstDay?{firstDay}:{}),totals,rows,invalidMovements};
}
