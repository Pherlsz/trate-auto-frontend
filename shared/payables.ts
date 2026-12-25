import type {Entry} from './domain.ts';
import {validSupplierSnapshot,type SupplierSnapshot} from './suppliers.ts';
import {normalizeExpenseCategory,type ExpenseCategory} from './expense-category.ts';
import {isExpenseCorrection,isExpenseOriginal} from './expense-correction.ts';

export type Payable=SupplierSnapshot&{
 id:string;
 description:string;
 expenseCategory?:ExpenseCategory;
 amount:number;
 due:string;
 created:string;
 by:string;
 byId:string;
 revision:number;
 cancellation?:{at:string;by:string;byId:string;reason:string;expectedRevision:number};
};
export type PayableProjection={
 paid:number;outstanding:number;
 status:'open'|'partial'|'paid'|'cancelled'|'invalid';
 /** Number of detected inconsistencies; never use invalid projections to settle. */
 invalid:number;
 movements:Entry[];
};

const boundedText=(value:unknown,min:number,max:number)=>typeof value==='string'&&value.trim().length>=min&&value.trim().length<=max;
const nonempty=(value:unknown)=>typeof value==='string'&&!!value.trim();
const timestamp=(value:unknown)=>typeof value==='string'?Date.parse(value):NaN;
const validDue=(value:unknown)=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01')return false;
 const parsed=Date.parse(value+'T12:00:00Z');return Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,10)===value;
};

function indexEntries(entries:readonly Entry[]){
 const index=new Map<string,Entry>(),duplicates=new Set<string>();
 for(const entry of entries){if(index.has(entry.id))duplicates.add(entry.id);index.set(entry.id,entry);}
 return {index,duplicates};
}

/** The linked, immutable cash journal is the sole source of settlement balances.
 * Detect broken revisions, duplicates and mismatched references instead of silently
 * increasing the available balance. The independent cash report remains dated. */
function projectIndexed(payable:Payable,own:readonly Entry[],index:Map<string,Entry>,duplicates:Set<string>):PayableProjection{
 const hasCancellation=payable.cancellation!==undefined;
 const count=payable.revision-(hasCancellation?1:0),created=timestamp(payable.created);
 let invalid=0,paid=0;
 if(!Number.isSafeInteger(payable.amount)||payable.amount<=0||payable.amount>999999999||!Number.isSafeInteger(payable.revision)||count<0||!Number.isFinite(created)||!validDue(payable.due)||!nonempty(payable.by)||!nonempty(payable.byId)||
   !boundedText(payable.description,2,100)||(payable.supplier!==undefined&&!boundedText(payable.supplier,2,150))||
   !validSupplierSnapshot(payable)||(payable.expenseCategory!==undefined&&!normalizeExpenseCategory(payable.expenseCategory)))invalid++;
 const revisions=new Map<number,Entry[]>();
 for(const entry of own){
  const revision=entry.payableRevision,at=timestamp(entry.created);
  if(duplicates.has(entry.id)||entry.payableId!==payable.id||entry.jobId||entry.duplicateOf||entry.description!==payable.description||
    entry.expenseCategory!==payable.expenseCategory||!nonempty(entry.by)||!nonempty(entry.byId)||!Number.isFinite(at)||at<created||
    revision===undefined||!Number.isSafeInteger(revision)||revision<0||revision>=count){invalid++;continue;}
  const group=revisions.get(revision)??[];group.push(entry);revisions.set(revision,group);
 }
 // Processing revision order also verifies every historic balance, not merely the final total.
 const accepted=new Set<Entry>(),corrected=new Set<string>();
 let expected=0,lastTime=created;
 for(const [revision,group] of [...revisions.entries()].sort((a,b)=>a[0]-b[0])){
  if(revision!==expected)invalid++;
  expected=revision+1;
  if(group.length!==1){invalid+=group.length;continue;}
  const entry=group[0],at=timestamp(entry.created);
  if(at<lastTime){invalid++;continue;}
  if(entry.amount>0&&isExpenseOriginal(entry)){
   if(entry.reason!==undefined||entry.amount>payable.amount-paid){invalid++;continue;}
  }else{
   const original=entry.reversalOf?index.get(entry.reversalOf):undefined;
   if(!isExpenseCorrection(entry,original)||!accepted.has(original)||corrected.has(original.id)||paid+entry.amount<0){invalid++;continue;}
   corrected.add(original.id);
  }
  paid+=entry.amount;accepted.add(entry);lastTime=at;
 }
 if(expected!==count)invalid++;
 if(hasCancellation){
  const c=payable.cancellation;
  if(!c||typeof c!=='object'||c.expectedRevision!==count||paid!==0||!Number.isFinite(timestamp(c.at))||timestamp(c.at)<lastTime||!nonempty(c.by)||!nonempty(c.byId)||
    typeof c.reason!=='string'||c.reason.trim().length<2||c.reason.trim().length>240)invalid++;
 }
 const outstanding=Number.isSafeInteger(payable.amount)?Math.max(0,payable.amount-paid):0;
 const status=invalid?'invalid':payable.cancellation?'cancelled':outstanding===0?'paid':paid>0?'partial':'open';
 return {paid,outstanding:status==='cancelled'?0:outstanding,status,invalid,movements:own.filter(e=>accepted.has(e))};
}

export function projectPayable(payable:Payable,entries:readonly Entry[]):PayableProjection{
 const {index,duplicates}=indexEntries(entries);
 const own=entries.filter(e=>e.payableId===payable.id||!!e.reversalOf&&index.get(e.reversalOf)?.payableId===payable.id);
 return projectIndexed(payable,own,index,duplicates);
}

/** Project a list against one ledger index. An inverse with the wrong or absent
 * payableId must still be seen by the original payable, without counting it twice. */
export function projectPayables(payables:readonly Payable[],entries:readonly Entry[]):Map<string,PayableProjection>{
 if(!payables.length)return new Map();
 const {index,duplicates}=indexEntries(entries),groups=new Map<string,Entry[]>();
 const append=(id:string|undefined,e:Entry)=>{
  if(id===undefined)return;
  const group=groups.get(id)??[];group.push(e);groups.set(id,group);
 };
 for(const entry of entries){
  append(entry.payableId,entry);
  const original=entry.reversalOf?index.get(entry.reversalOf)?.payableId:undefined;
  if(original!==entry.payableId)append(original,entry);
 }
 return new Map(payables.map(payable=>[payable.id,projectIndexed(payable,groups.get(payable.id)??[],index,duplicates)]));
}
