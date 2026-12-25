import {stages,type Portal} from './domain.ts';
import {damageTypes,phases,regions,results} from './inspection.ts';

const record=(value:unknown):value is Record<string,unknown> => typeof value==='object'&&value!==null&&!Array.isArray(value);
const text=(value:unknown):value is string => typeof value==='string';
const date=(value:unknown):value is string => text(value)&&Number.isFinite(Date.parse(value));
const amount=(value:unknown):value is number => typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const positive=(value:unknown):value is number => amount(value)&&value>0;
const optional=(value:unknown,valid:(value:unknown)=>boolean) => value===undefined||valid(value);
const key=(value:unknown,values:object) => text(value)&&Object.hasOwn(values,value);
const array=(value:unknown,valid:(value:unknown)=>boolean) => Array.isArray(value)&&value.every(valid);

function quote(value:unknown):value is Portal['quote'] {
  if(!record(value)||!positive(value.version)||!date(value.created)||!amount(value.total)||!amount(value.discount)||
    !optional(value.additional,x=>typeof x==='boolean')||!optional(value.withdrawn,date)||
    !optional(value.decision,x=>x==='approved'||x==='refused')||!optional(value.decided,date)||
    (value.decision!==undefined&&!date(value.decided))||!optional(value.decisionRecordedByWorkshop,x=>x===true)||
    Object.hasOwn(value,'manualDecision')||Object.hasOwn(value,'refusalReason')||!Array.isArray(value.lines)) return false;
  let subtotal=0;
  for(const line of value.lines){
    if(!record(line)||!text(line.name)||(line.kind!=='part'&&line.kind!=='service')||!positive(line.qty)||!amount(line.price)||
      Object.hasOwn(line,'identity')||!optional(line.customerSupplied,x=>x===true)||
      (line.customerSupplied===true&&(line.kind!=='part'||line.price!==0))||
      !optional(line.labor,x=>record(x)&&positive(x.minutes)&&positive(x.rateCents))) return false;
    subtotal+=line.qty*line.price;
    if(!Number.isSafeInteger(subtotal))return false;
  }
  return subtotal-value.discount===value.total;
}

/** Validate the public document fields used by the portal before replacing an
 * authorized snapshot. This does not authorize a decision; the server still
 * owns token, stage, version and transaction checks. */
export function isPortalResponse(value:unknown):value is Portal {
  if(!record(value)||Object.hasOwn(value,'refusalReason')||!text(value.shop)||!text(value.model)||!key(value.stage,stages)||
    !optional(value.shopPhone,text)||!optional(value.due,date)||!optional(value.warranty,date)||
    !amount(value.approvedTotal)||!quote(value.quote)||!Array.isArray(value.previous)||
    !array(value.history,x=>record(x)&&text(x.label)&&date(x.at))||
    !array(value.inspections,x=>record(x)&&key(x.phase,phases)&&positive(x.version)&&date(x.at)&&
      Array.isArray(x.counts)&&x.counts.length===results.length&&x.counts.every(amount)&&
      array(x.damages,d=>record(d)&&key(d.region,regions)&&damageTypes.some(t=>t===d.type)))) return false;
  // The displayed authorized amount must reconcile with distinct approved versions.
  let approvedTotal=value.quote.decision==='approved'?value.quote.total:0;
  const versions=new Set<number>();
  for(const previous of value.previous){
    if(!quote(previous)||previous.decision!=='approved'||previous.version>=value.quote.version||versions.has(previous.version))return false;
    versions.add(previous.version);
    approvedTotal+=previous.total;
    if(!Number.isSafeInteger(approvedTotal))return false;
  }
  return value.approvedTotal===approvedTotal;
}
