import {BUSINESS_TIME_ZONE} from './business-date.ts';
import {recordedCivilDay as financeDay,civilToday as financeToday,prettyCivilDay as prettyDay,civilDayEpoch as epoch,validCivilDay as validFinanceDay,shiftCivilDay as shiftFinanceDay,daysInRange,validCivilRange as validFinanceRange,calendarRangeFor,type CivilRange as FinanceRange,type CivilPreset as FinancePreset} from './civil-range.ts';
import {encodeCsv} from './csv.ts';
import {isExpenseCorrection} from './expense-correction.ts';
import {expenseCategoryLabel,normalizeExpenseCategory,type ExpenseCategory} from './expense-category.ts';

import {activeOrder,approved,approvedTotal,type Entry,type Job,type Quote,type State} from './domain.ts';

export const financeTimezone=BUSINESS_TIME_ZONE;
export {financeDay,financeToday,prettyDay,validFinanceDay,shiftFinanceDay,daysInRange,validFinanceRange,calendarRangeFor};
export type {FinanceRange,FinancePreset};
type Input=Pick<State,'jobs'|'entries'>;
export type FinanceMovement={entry:Entry;day:string;type:'receipt'|'reversal'|'expense'|'expenseReversal';expenseCategory?:ExpenseCategory;originalExpense?:Pick<Entry,'id'|'created'|'description'>;order?:string;model?:string;plate?:string;incoming:number;outgoing:number;net:number};
export const financeMovementLabels={receipt:'Recebimento',reversal:'Estorno',expense:'Despesa',expenseReversal:'Correção de despesa'} as const;
export type ExpenseCategoryKey=ExpenseCategory|'uncategorized';
export const isExpenseMovement=(row:Pick<FinanceMovement,'type'>)=>row.type==='expense'||row.type==='expenseReversal';
export const expenseCategoryKey=(row:Pick<FinanceMovement,'expenseCategory'>):ExpenseCategoryKey=>row.expenseCategory??'uncategorized';
export type Receivable={job:Job;approved:number;paid:number;due:number;firstApprovalDay?:string;ageDays?:number};
export type ReceivableSnapshot={total:number;rows:Receivable[];asOf:string;historical:boolean;available:boolean;unknownDates:number};
export type CashTotals={received:number;reversed:number;netReceipts:number;expenses:number;expenseReversals:number;netExpenses:number;outflow:number;net:number;count:number};
export type ApprovalTotals={value:number;additionalValue:number;count:number;orders:number;average:number;estimatedCosts:number;cancellations:number;cancelledValue:number;cancellationPartCost:number;cancellationLaborCost:number;missingDates:number};
const fmtDtf=new Intl.DateTimeFormat('pt-BR',{timeZone:financeTimezone,dateStyle:'short',timeStyle:'medium'});
export const financeTimestamp=(time:string)=>Number.isFinite(Date.parse(time))?fmtDtf.format(new Date(time)):time;
export const previousFinanceRange=(r:FinanceRange):FinanceRange=>({from:shiftFinanceDay(r.from,-daysInRange(r)),to:shiftFinanceDay(r.from,-1)});
const within=(d:string|undefined,r:FinanceRange)=>!!d&&d>=r.from&&d<=r.to;

export function firstDocumentedDay(state:Input,today=financeToday()){
 let earliest=today;
 const include=(date:string|undefined)=>{const day=date?financeDay(date):undefined;if(day&&day<earliest)earliest=day;};
 for(const e of state.entries)include(e.created);
 for(const j of state.jobs){
  include(j.created);for(const q of approved(j))include(q.decided);include(j.cancellation?.at);
 }
 return earliest;
}
export function financeRangeFor(preset:Exclude<FinancePreset,'custom'>,state:Input,today=financeToday()):FinanceRange{
 return calendarRangeFor(preset,today,preset==='all'?firstDocumentedDay(state,today):undefined);
}

function movementsFor(state:Input){
 const jobs=new Map(state.jobs.map(j=>[j.id,j]));
 const entries=new Map(state.entries.map(e=>[e.id,e]));
 const corrections=new Map<string,Entry>();
 // The backend permits only one correction. If damaged legacy data contains
 // duplicates, retain the earliest valid record; later copies are invalid.
 for(const e of state.entries){
  if(!e.reversalOf||e.jobId)continue;
  const original=entries.get(e.reversalOf);
  if(!isExpenseCorrection(e,original))continue;
  const prior=corrections.get(original.id);
  if(!prior||Date.parse(e.created)<Date.parse(prior.created)||(Date.parse(e.created)===Date.parse(prior.created)&&e.id<prior.id))corrections.set(original.id,e);
 }
 const rows:FinanceMovement[]=[],recordedCorrections=new Set<string>();let invalid=0;
 for(const e of state.entries){
  const day=financeDay(e.created);
  if(!day||!Number.isSafeInteger(e.amount)||e.amount===0){invalid++;continue;}
  const job=e.jobId?jobs.get(e.jobId):undefined;
  let type:FinanceMovement['type'],originalExpense:FinanceMovement['originalExpense'],expenseCategory:ExpenseCategory|undefined;
  if(e.jobId&&e.amount>0&&!e.reversalOf)type='receipt';
  else if(e.jobId&&e.amount<0&&e.reversalOf)type='reversal';
  else if(!e.jobId&&e.amount>0&&!e.reversalOf){type='expense';expenseCategory=normalizeExpenseCategory(e.expenseCategory);}
  else if(e.reversalOf&&corrections.get(e.reversalOf)===e&&!recordedCorrections.has(e.reversalOf)){
   type='expenseReversal';recordedCorrections.add(e.reversalOf);
   const original=entries.get(e.reversalOf)!;
   originalExpense={id:original.id,created:original.created,description:original.description};
   // Categorize a correction by its immutable source, never by the inverse row.
   expenseCategory=normalizeExpenseCategory(original.expenseCategory);
  }else {invalid++;continue;}
  const incoming=type==='receipt'||type==='expenseReversal'?Math.abs(e.amount):0;
  const outgoing=type==='reversal'||type==='expense'?Math.abs(e.amount):0;
  rows.push({entry:e,day,type,...(expenseCategory?{expenseCategory}:{}),...(originalExpense?{originalExpense}:{}),order:job?.order,model:job?.model,plate:job?.plate,incoming,outgoing,net:incoming-outgoing});
 }
 // Preserve ledger order as a tie-breaker; JS stable sort handles equal time.
 rows.sort((a,b)=>Date.parse(b.entry.created)-Date.parse(a.entry.created));
 return {rows,invalid};
}
export function cashTotals(rows:FinanceMovement[]):CashTotals{
 let received=0,reversed=0,expenses=0,expenseReversals=0;
 for(const r of rows){
  if(r.type==='receipt')received+=r.incoming;
  else if(r.type==='reversal')reversed+=r.outgoing;
  else if(r.type==='expenseReversal')expenseReversals+=r.incoming;
  else expenses+=r.outgoing;
 }
 return {received,reversed,netReceipts:received-reversed,expenses,expenseReversals,netExpenses:expenses-expenseReversals,
  outflow:reversed+expenses,net:received+expenseReversals-reversed-expenses,count:rows.length};
}
const firstApproval=(j:Job,quotes:Quote[]=approved(j))=>quotes.map(q=>q.decided?financeDay(q.decided):undefined).filter((d):d is string=>!!d).sort()[0];
const ageSince=(first:string|undefined,date:string)=>first?Math.max(0,Math.round((epoch(date)-epoch(first))/86400000)):undefined;
const paymentMap=(entries:Entry[])=>{
 const map=new Map<string,number>();for(const e of entries)if(e.jobId&&Number.isSafeInteger(e.amount))map.set(e.jobId,(map.get(e.jobId)??0)+e.amount);return map;
};
export function currentOpenReceivables(state:Input,today=financeToday()):ReceivableSnapshot{
 const pay=paymentMap(state.entries);
 const rows:Receivable[]=state.jobs.filter(activeOrder).flatMap(job=>{
  const value=approvedTotal(job),paid=pay.get(job.id)??0,due=value-paid;
  if(due<=0)return [];
  const firstApprovalDay=firstApproval(job);
  return [{job,approved:value,paid,due,firstApprovalDay,ageDays:ageSince(firstApprovalDay,today)}];
 });
 rows.sort((a,b)=>b.due-a.due);
 return {rows,total:rows.reduce((s,v)=>s+v.due,0),asOf:today,historical:false,available:true,unknownDates:0};
}
/** A past receivable position is reconstructible only while approval, ledger
 * and cancellation dates are documented. Never apply the current stage retroactively. */
export function receivablesAt(state:Input,end:string,today=financeToday()):ReceivableSnapshot{
 if(end===today)return currentOpenReceivables(state,today);
 let unknownDates=0;
 for(const e of state.entries)if(e.jobId&&!financeDay(e.created))unknownDates++;
 for(const j of state.jobs){
  for(const q of approved(j))if(!q.decided||!financeDay(q.decided))unknownDates++;
  if(j.stage==='cancelled'&&(!j.cancellation?.at||!financeDay(j.cancellation.at)))unknownDates++;
 }
 if(unknownDates)return {...currentOpenReceivables(state,today),available:false,unknownDates};
 const pay=paymentMap(state.entries.filter(e=>{const d=financeDay(e.created);return !!d&&d<=end;}));
 const rows:Receivable[]=state.jobs.flatMap(job=>{
  if(!job.order)return [];
  const cancelledDay=job.cancellation?.at&&financeDay(job.cancellation.at);
  if(cancelledDay&&cancelledDay<=end)return [];
  const quotes=approved(job).filter(q=>{const day=q.decided&&financeDay(q.decided);return !!day&&day<=end;});
  const value=quotes.reduce((s,q)=>s+q.total,0),paid=pay.get(job.id)??0,due=value-paid;
  if(!quotes.length||due<=0)return [];
  const firstApprovalDay=firstApproval(job,quotes);
  return [{job,approved:value,paid,due,firstApprovalDay,ageDays:ageSince(firstApprovalDay,end)}];
 });
 rows.sort((a,b)=>b.due-a.due);
 return {rows,total:rows.reduce((s,v)=>s+v.due,0),asOf:end,historical:true,available:true,unknownDates:0};
}
export function approvalTotals(jobs:Job[],range:FinanceRange):ApprovalTotals{
 let value=0,additionalValue=0,count=0,estimatedCosts=0,cancellations=0,cancelledValue=0,cancellationPartCost=0,cancellationLaborCost=0,missingDates=0;
 const orders=new Set<string>();
 for(const j of jobs){
  for(const q of approved(j)){
   const date=q.decided&&financeDay(q.decided);
   if(!date){missingDates++;continue;}
   if(!within(date,range))continue;
   value+=q.total;count++;orders.add(j.id);if(q.additional)additionalValue+=q.total;
   estimatedCosts+=q.lines.reduce((s,l)=>s+l.qty*l.cost,0);
  }
  const c=j.cancellation;
  if(j.stage==='cancelled'&&(!c?.at||!financeDay(c.at)))missingDates++;
  if(c&&within(financeDay(c.at),range)){
   cancellations++;cancelledValue+=approvedTotal(j);cancellationPartCost+=c.partsCost;cancellationLaborCost+=c.laborCost;
  }
 }
 return {value,additionalValue,count,orders:orders.size,average:orders.size?Math.round(value/orders.size):0,estimatedCosts,cancellations,cancelledValue,cancellationPartCost,cancellationLaborCost,missingDates};
}

export function cashTimeline(rows:FinanceMovement[],range:FinanceRange){
 const span=daysInRange(range),groups=new Map<string,{label:string;rows:FinanceMovement[]}>();
 for(const row of rows){
  let key:string,label:string;
  if(span<=31){key=row.day;label=prettyDay(key);}
  else if(span<=120){const i=Math.floor((epoch(row.day)-epoch(range.from))/86400000/7);key=shiftFinanceDay(range.from,7*i);const end=shiftFinanceDay(key,6);label=prettyDay(key)+' – '+prettyDay(end<range.to?end:range.to);}
  else{key=row.day.slice(0,7);label=key.slice(5)+'/'+key.slice(0,4);}
  const group=groups.get(key)??{label,rows:[]};group.rows.push(row);groups.set(key,group);
 }
 return [...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,g])=>({key,label:g.label,...cashTotals(g.rows)}));
}
export function cashByMethod(rows:FinanceMovement[]){
 const groups=new Map<string,FinanceMovement[]>();
 for(const r of rows)if(r.type==='receipt'||r.type==='reversal'){const key=r.entry.description;const group=groups.get(key)??[];group.push(r);groups.set(key,group);}
 return [...groups.entries()].map(([method,group])=>({method,...cashTotals(group)})).sort((a,b)=>b.received-a.received||a.method.localeCompare(b.method));
}
export type ExpenseCategoryTotal={category:ExpenseCategoryKey;gross:number;corrections:number;net:number;count:number};
/** Only standalone expenses and their valid corrections, on the actual date of each movement. */
export function expensesByCategory(rows:FinanceMovement[]):ExpenseCategoryTotal[]{
 const groups=new Map<ExpenseCategoryTotal['category'],ExpenseCategoryTotal>();
 for(const row of rows){
  if(!isExpenseMovement(row))continue;
  const category=expenseCategoryKey(row);
  const group=groups.get(category)??{category,gross:0,corrections:0,net:0,count:0};
  if(row.type==='expense')group.gross+=row.outgoing;
  else group.corrections+=row.incoming;
  group.net=group.gross-group.corrections;group.count++;
  groups.set(category,group);
 }
 return [...groups.values()].sort((a,b)=>b.gross-a.gross||b.corrections-a.corrections||expenseCategoryLabel(a.category).localeCompare(expenseCategoryLabel(b.category),'pt-BR'));
}
export function ageReceivables(rows:Receivable[]){
 const buckets=[{label:'Até 7 dias',test:(x:number)=>x<=7},{label:'8 a 30 dias',test:(x:number)=>x>7&&x<=30},{label:'31 a 60 dias',test:(x:number)=>x>30&&x<=60},{label:'Mais de 60 dias',test:(x:number)=>x>60}];
 const groups=buckets.map(b=>{const matched=rows.filter(r=>r.ageDays!==undefined&&b.test(r.ageDays));return {label:b.label,total:matched.reduce((s,r)=>s+r.due,0),count:matched.length};});
 const unknown=rows.filter(r=>r.ageDays===undefined);
 if(unknown.length)groups.push({label:'Sem data comprovada',total:unknown.reduce((s,r)=>s+r.due,0),count:unknown.length});
 return groups;
}
/** Audit persisted OS payments without changing historical cash or balances.
 * Missing legacy reasons/dates alone do not invalidate a reversal reference. */
function countPaymentLedgerWarnings(entries:Entry[]):number{
 const byId=new Map(entries.map(entry=>[entry.id,entry]));
 const reversed=new Set<string>();
 let warnings=0;
 for(const entry of entries){
  if(!entry.jobId)continue;
  if(!Number.isSafeInteger(entry.amount)||entry.amount===0){warnings++;continue;}
  if(entry.amount>0){if(entry.reversalOf)warnings++;continue;}
  const original=entry.reversalOf?byId.get(entry.reversalOf):undefined;
  if(!original||original.jobId!==entry.jobId||original.reversalOf||
    !Number.isSafeInteger(original.amount)||original.amount<=0||
    original.amount!==-entry.amount||original.description!==entry.description||
    reversed.has(original.id)){
   warnings++;
   continue;
  }
  reversed.add(original.id);
 }
 return warnings;
}
/** Current all-documented cash and receivables without unrelated historical charts,
 * comparisons, approval cost breakdowns or expense report aggregations. */
export function currentReceiptsAndReceivables(state:Input,today=financeToday()){
 if(!validFinanceDay(today))throw Error('Selecione data válida para a posição atual.');
 const all=movementsFor(state);
 return {netReceipts:cashTotals(all.rows.filter(row=>row.day<=today)).netReceipts,position:currentOpenReceivables(state,today),
  invalidMovements:all.invalid,paymentLedgerWarnings:countPaymentLedgerWarnings(state.entries)};
}

export function financeReport(state:Input,range:FinanceRange,today=financeToday()){
 if(!validFinanceRange(range,today))throw Error('Selecione período válido até hoje.');
 const all=movementsFor(state);const previousRange=previousFinanceRange(range);
 const rows=all.rows.filter(row=>within(row.day,range)),previous=all.rows.filter(row=>within(row.day,previousRange));
 const cash=cashTotals(rows),previousCash=cashTotals(previous);
 const openingNetMovement=cashTotals(all.rows.filter(row=>row.day<range.from)).net;
 const expenseCorrections=all.rows.flatMap(r=>r.type==='expenseReversal'&&r.originalExpense&&r.day<=today?[{originalId:r.originalExpense.id,id:r.entry.id,created:r.entry.created}]:[]);
 const approvals=approvalTotals(state.jobs,range);
 const previousApprovals=approvalTotals(state.jobs,previousRange);
 const position=receivablesAt(state,range.to,today);
 return {range,previousRange,rows,cash,previousCash,expenseCorrections,openingNetMovement,closingNetMovement:openingNetMovement+cash.net,
  approvals,previousApprovals,position,receivableAge:ageReceivables(position.rows),timeline:cashTimeline(rows,range),byMethod:cashByMethod(rows),expenseByCategory:expensesByCategory(rows),invalidMovements:all.invalid,paymentLedgerWarnings:countPaymentLedgerWarnings(state.entries)};
}
export type FinanceReport=ReturnType<typeof financeReport>;
export type FinanceCsvCell=string|{cents:number};
const amount=(cents:number):FinanceCsvCell=>({cents});
/** Text cells can contain names/reasons supplied by users. Only typed cents
 * become numeric CSV cells; no formula prefix is allowed in text. */
export const encodeFinanceCSV=(rows:FinanceCsvCell[][])=>encodeCsv(rows);
export function ledgerCsvRows(report:FinanceReport):FinanceCsvCell[][]{
 return [
  ['Período inicial','Período final','Data e hora (São Paulo)','Data ISO','Tipo','OS','Veículo','Descrição','Entrada ou correção positiva (R$)','Saída (R$)','Movimento líquido (R$)','Responsável','Código','Estorno ou correção de','Motivo','Repetição conferida','Data e hora da despesa original (São Paulo)','Data ISO da despesa original','Categoria da despesa'],
  ...report.rows.map((r):FinanceCsvCell[]=>[report.range.from,report.range.to,financeTimestamp(r.entry.created),r.entry.created,financeMovementLabels[r.type],r.order??'',r.model??'',r.entry.description,amount(r.incoming),amount(r.outgoing),amount(r.net),r.entry.by,r.entry.id,r.entry.reversalOf??'',r.entry.reason??'',r.entry.duplicateOf??'',r.originalExpense?financeTimestamp(r.originalExpense.created):'',r.originalExpense?.created??'',isExpenseMovement(r)?expenseCategoryLabel(r.expenseCategory):'']),
 ];
}
export function reportCsvRows(report:FinanceReport):FinanceCsvCell[][]{
 const {cash:c,previousCash:p,approvals:a,previousApprovals:pa,position}=report;
 const metrics:[string,number,number|undefined,string][]=[
  ['Recebimentos brutos',c.received,p.received,'Pagamentos lançados no período'],
  ['Estornos',c.reversed,p.reversed,'No dia do próprio estorno, não retroativo'],
  ['Recebimentos líquidos',c.netReceipts,p.netReceipts,'Brutos menos estornos'],
  ['Despesas brutas',c.expenses,p.expenses,'Lançamentos avulsos originais sem OS'],
  ['Correções de despesas',c.expenseReversals,p.expenseReversals,'Correções de registro na própria data, não representam reembolso bancário'],
  ['Despesas líquidas',c.netExpenses,p.netExpenses,'Brutas menos correções do período; pode ser negativo se corrigir despesa anterior'],
  ['Fluxo líquido registrado',c.net,p.net,'Não é saldo bancário nem lucro'],
  ['Movimentação acumulada antes do período',report.openingNetMovement,undefined,'Desde o primeiro lançamento conhecido'],
  ['Movimentação acumulada até o fim',report.closingNetMovement,undefined,'Não é saldo bancário'],
  ['Valor aprovado no período',a.value,pa.value,'Orçamentos e adicionais pela data de aprovação; inclui posteriormente cancelados'],
  ['Valor de adicionais aprovados',a.additionalValue,pa.additionalValue,'Já incluído no valor aprovado'],
  ['Ticket médio de aprovações por OS',a.average,pa.average,'Valor aprovado / OS distintas com aprovação no intervalo'],
  ['Custos previstos aprovados',a.estimatedCosts,pa.estimatedCosts,'Custo unitário das linhas aprovadas; não é saída de caixa'],
  ['Valor de OS canceladas no período',a.cancelledValue,pa.cancelledValue,'Total previamente aprovado nas OS canceladas no intervalo'],
  ['Custos de peças em cancelamentos',a.cancellationPartCost,pa.cancellationPartCost,'Registro de peças não devolvidas'],
  ['Custos de mão de obra em cancelamentos',a.cancellationLaborCost,pa.cancellationLaborCost,'Registro de cancelamento; não é necessariamente saída de caixa'],
  ['A receber '+prettyDay(position.asOf),position.total,undefined,position.available?'Saldo das OS autorizadas não canceladas na data':'Posição ATUAL; histórico indisponível por datas ausentes']
 ];
 return [
 ['Período inicial','Período final','Comparativo inicial','Comparativo final','Seção','Indicador / OS','Valor atual (R$)','Valor anterior (R$)','Qtd. / data base','Observação'],
 ...metrics.map(([label,cur,prev,note]):FinanceCsvCell[]=>[report.range.from,report.range.to,report.previousRange.from,report.previousRange.to,'Resumo',label,amount(cur),prev===undefined?'':amount(prev),'',note]),
 ...report.byMethod.map(m=>[report.range.from,report.range.to,report.previousRange.from,report.previousRange.to,'Recebimentos por forma',m.method,amount(m.netReceipts),'',String(m.count),'Brutos '+(m.received/100).toFixed(2)+'; estornos '+(m.reversed/100).toFixed(2)]),
 ...report.expenseByCategory.map(g=>[report.range.from,report.range.to,report.previousRange.from,report.previousRange.to,'Despesas por categoria',expenseCategoryLabel(g.category),amount(g.net),'',String(g.count),'Brutas '+(g.gross/100).toFixed(2)+'; correções '+(g.corrections/100).toFixed(2)]),
 ...position.rows.map(r=>[report.range.from,report.range.to,'','','Contas a receber',r.job.order??r.job.id,amount(r.due),'',position.asOf,r.job.model+' · '+r.job.plate+' · idade desde aprovação: '+(r.ageDays??'sem data')]),
 [report.range.from,report.range.to,'','','Qualidade dos dados','Movimentos inválidos / excluídos','','',String(report.invalidMovements),'Confirme registros'],
 [report.range.from,report.range.to,'','','Qualidade dos dados','Pagamentos ou estornos a conferir','','',String(report.paymentLedgerWarnings),'Conferir registros; totais do histórico podem divergir; nenhuma correção automática'],
 [report.range.from,report.range.to,'','','Qualidade dos dados','Aprovações ou cancelamentos sem data','','',String(a.missingDates),'Não incluídos no valor datado'],
 ];
}
