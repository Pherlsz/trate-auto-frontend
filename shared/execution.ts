import {approved,partLines,pendingExtra,type Job,type Item} from './domain.ts';

/** An entry identifies one authorised quote line, not a mutable catalogue item. */
export type ExecutionCheck={lineVersion:number;itemId:string;at:string;byId:string;by:string};
export const executionKey=(lineVersion:number,itemId:string)=>`${lineVersion}:${itemId}`;
export function executionRows(job:Job){
 const checks=new Map((job.executionChecks??[]).map(check=>[executionKey(check.lineVersion,check.itemId),check]));
 return approved(job).flatMap(q=>q.lines.map(line=>{
  const key=executionKey(q.version,line.id);
  return {key,lineVersion:q.version,itemId:line.id,name:line.name,kind:line.kind,qty:line.qty,customerSupplied:line.kind==='part'&&line.customerSupplied===true,check:checks.get(key)};
 }));
}
export function executionSummary(job:Job){
 const rows=executionRows(job),done=rows.filter(row=>row.check).length;
 return {rows,done,total:rows.length,pending:rows.length-done};
}

/** Sum only recorded execution windows; this is elapsed time, not charged labour.
 * Older orders with no periods remain unknown instead of acquiring guessed dates. */
export function executionTiming(job:Job,asOf=Date.now()){
 const periods=(job.executionPeriods??[]).flatMap(period=>{
  const start=Date.parse(period.startedAt),end=period.endedAt?Date.parse(period.endedAt):asOf;
  return Number.isFinite(start)&&Number.isFinite(end)&&end>=start?[{start,end,open:!period.endedAt}]:[];
 });
 const estimated=approved(job).flatMap(q=>q.lines).filter(l=>l.kind==='service'&&l.labor);
 return {recordedPeriods:periods.length,elapsedMinutes:Math.floor(periods.reduce((sum,p)=>sum+p.end-p.start,0)/60000),
   estimatedMinutes:estimated.reduce((sum,l)=>sum+l.labor!.minutes*l.qty,0),estimatedLines:estimated.length};
}

/** Stock requirement for a startable OS; customer supplied lines are excluded by partLines.
 * Batch callers can reuse an item ID → stock index instead of scanning the catalog for every job. */
export function lacksParts(j: Job, items: Item[] | ReadonlyMap<string,number>) {
  if (j.stage !== 'approved' || pendingExtra(j)) return false;
  const required = new Map<string, number>();
  for (const line of partLines(j)) required.set(line.id,(required.get(line.id)??0)+line.qty);
  for (const [id,qty] of required) {
    const stock=Array.isArray(items)?items.find(item=>item.id===id)?.stock:items.get(id);
    if(qty>(stock??0))return true;
  }
  return false;
}
