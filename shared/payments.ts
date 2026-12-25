import {activeOrder,approvedTotal,paid,type Entry,type Job,type PaymentInstallment} from './domain.ts';
import {businessToday} from './business-date.ts';

/** A single posted receipt, with no internal ledger notes or costs. */
export type PaymentReceiptData={
 id:string;order:string;shop:string;customer:string;model:string;plate:string;
 amount:number;method:string;receivedAt:string;reversedAt?:string;
};
export type InstallmentStatus='paid'|'overdue'|'due'|'upcoming';
export type ScheduledPayment=PaymentInstallment&{index:number;applied:number;remaining:number;status:InstallmentStatus};
/** Actual receipts (net of reversals) settle installments oldest first.
 * Installments are an agreed forecast, never ledger entries or a card-processing simulation.
 * An approved additional quote may leave some of the current balance unscheduled. */
export function paymentSchedule(job:Job,entries:Entry[],asOf=businessToday()){
 const total=activeOrder(job)?approvedTotal(job):0;
 let available=Math.max(0,Math.min(total,paid(entries,job)));
 const received=available;
 const scheduled=activeOrder(job)?job.paymentPlan?.installments??[]:[];
 const rows:ScheduledPayment[]=scheduled.map((line,index)=>{
  const applied=Math.min(line.amount,available);available-=applied;
  const remaining=line.amount-applied;
  const status:InstallmentStatus=remaining===0?'paid':line.due<asOf?'overdue':line.due===asOf?'due':'upcoming';
  return {...line,index:index+1,applied,remaining,status};
 });
 const scheduledTotal=rows.reduce((sum,row)=>sum+row.amount,0);
 const remaining=Math.max(0,total-received);
 const unscheduled=Math.max(0,remaining-rows.reduce((sum,row)=>sum+row.remaining,0));
 const overdue=rows.reduce((sum,row)=>sum+(row.status==='overdue'?row.remaining:0),0);
 return {rows,scheduledTotal,unscheduled,remaining,overdue,received,total};
}
/** Bulk projection for receivables: group ledger entries once, preserving the
 * exact ordering and arithmetic of the single-order schedule. */
export function paymentSchedules(jobs: readonly Job[], entries: readonly Entry[], asOf = businessToday()) {
 const byJob = new Map<string, Entry[]>();
 for (const entry of entries) {
  if (!entry.jobId) continue;
  const rows = byJob.get(entry.jobId) ?? [];
  rows.push(entry);
  byJob.set(entry.jobId, rows);
 }
 return new Map(jobs.map(job => [job.id, paymentSchedule(job, byJob.get(job.id) ?? [], asOf)]));
}

/** Exact integer-cent split, adding the remaining centavos to earlier installments. */
export function splitInstallmentAmounts(total:number,count:number):number[]{
 if(!Number.isSafeInteger(total)||!Number.isInteger(count)||count<1||count>24||total<count)return [];
 const unit=Math.floor(total/count),extra=total%count;
 return Array.from({length:count},(_,index)=>unit+(index<extra?1:0));
}
/** Monthly due dates keep the original civil day where possible (31 → last day of February → 31). */
export function installmentDueDates(first:string,count:number):string[]{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(first)||!Number.isInteger(count)||count<1||count>24)return [];
 const [year,month,day]=first.split('-').map(Number);
 const date=new Date(Date.UTC(year,month-1,day,12));
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==first)return [];
 return Array.from({length:count},(_,index)=>{
  const last=new Date(Date.UTC(year,month+index,0,12)).getUTCDate();
  return new Date(Date.UTC(year,month-1+index,Math.min(day,last),12)).toISOString().slice(0,10);
 });
}
