import {activeOrder,approvedTotal,type State} from './domain.ts';
import {currentReceiptsAndReceivables,financeToday} from './finance-v6.ts';

type Input=Pick<State,'jobs'|'entries'>;
export type ClientFinancialOverview={
 asOf:string;authorizedOrders:number;authorizedTotal:number;netReceipts:number;outstanding:number;
 receivables:{jobId:string;order:string;model:string;plate:string;approved:number;paid:number;due:number}[];invalidMovements:number;paymentLedgerWarnings:number;
};
/** A financial relationship belongs to the customer on the historical intake,
 * not to a vehicle's current owner. Do not derive debt by subtracting lifetime
 * cash from approved totals: cancelled orders, reversals and per-OS balances
 * have different rules. Reuse the same source as the workshop cash report. */
export function clientFinancialOverview(state:Input,clientId:string,today=financeToday()):ClientFinancialOverview{
 const jobs=state.jobs.filter(j=>j.clientId===clientId);
 const jobIds=new Set(jobs.map(j=>j.id));
 const entries=state.entries.filter(e=>!!e.jobId&&jobIds.has(e.jobId));
 const input={jobs,entries};
 const orders=jobs.filter(activeOrder);
 const report=currentReceiptsAndReceivables(input,today);
 return {asOf:today,authorizedOrders:orders.length,authorizedTotal:orders.reduce((sum,j)=>sum+approvedTotal(j),0),
  netReceipts:report.netReceipts,outstanding:report.position.total,receivables:report.position.rows.map(({job,approved,paid,due})=>({jobId:job.id,order:job.order!,model:job.model,plate:job.plate,approved,paid,due})),
  invalidMovements:report.invalidMovements,paymentLedgerWarnings:report.paymentLedgerWarnings};
}
