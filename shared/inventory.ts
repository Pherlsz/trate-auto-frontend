import {partLines,type Item,type Job} from './domain.ts';

export type InventoryNeed={item:Item;approvedDemand:number;shortage:number;minimum:number|undefined;recommended:number};
/** Approved work not yet started is known demand, not a reservation. Working
 * lines were already deducted; unapproved proposals are deliberately excluded. */
export function inventoryNeeds(items:Item[],jobs:Job[]):InventoryNeed[]{
 const demand=new Map<string,number>();
 for(const job of jobs){
  if(job.stage!=='approved')continue;
  for(const line of partLines(job))demand.set(line.id,(demand.get(line.id)??0)+line.qty);
 }
 return items.filter(item=>item.kind==='part').map(item=>{
  const approvedDemand=demand.get(item.id)??0;
  return {item,approvedDemand,shortage:Math.max(0,approvedDemand-item.stock),minimum:item.minStock,
   recommended:Math.max(0,approvedDemand+(item.minStock??0)-item.stock)};
 }).sort((a,b)=>b.shortage-a.shortage||b.recommended-a.recommended||a.item.name.localeCompare(b.item.name,'pt-BR'));
}
