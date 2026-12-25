import {approved,type Job,type State} from './domain.ts';
import {daysInRange,recordedCivilDay,prettyCivilDay,shiftCivilDay,validCivilDay,type CivilRange} from './civil-range.ts';
import type {CsvCell} from './csv.ts';
import {quoteRefusalCategories,quoteRefusalLabels,type QuoteRefusalCategory} from './quote-decision.ts';

const inRange=(date:string|undefined,r:CivilRange)=>!!date&&date>=r.from&&date<=r.to;
const timestampDay=(stamp?:string)=>stamp?recordedCivilDay(stamp):undefined;
/** A refusal is placed only from a real recorded timestamp, never a date-only
 * value or a calendar date silently rolled over by the JavaScript Date parser. */
function refusalDecisionDay(stamp:unknown):string|undefined{
 if(typeof stamp!=='string')return undefined;
 const match=/^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](\d{2}):([0-5]\d))$/.exec(stamp);
 if(!match||!validCivilDay(match[1]))return undefined;
 if(match[2]&&(Number(match[2])>14||Number(match[2])===14&&Number(match[3])!==0))return undefined;
 const day=recordedCivilDay(stamp);
 return day&&validCivilDay(day)?day:undefined;
}
const elapsed=(start:string,end?:string)=>{
 const a=Date.parse(start),b=end?Date.parse(end):NaN;
 return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?(b-a)/60000:undefined;
};
const safeDate=(day?:string)=>day??'';
function closureDay(job:Job){
 if(job.stage!=='closed')return undefined;
 // The server has a canonical close event but no dedicated closed timestamp.
 // Do not infer from the last event (notes can be added after closure).
 const typed=job.history.filter(event=>event.kind==='status'&&event.label==='Encerrado sem serviço');
 if(typed.length===1)return timestampDay(typed[0].at);
 const legacy=job.history.filter(event=>!event.kind&&event.label==='Encerrado sem serviço');
 return typed.length===0&&legacy.length===1?timestampDay(legacy[0].at):undefined;
}
/** Earliest actual event included by the operational report, not the cash ledger.
 * In particular, a documented refusal may predate an invalid legacy entry date. */
export function operationsFirstDocumentedDay(jobs:readonly Job[],today:string):string{
 let first=today;
 const include=(day:string|undefined)=>{if(day&&day<first)first=day;};
 for(const job of jobs){
  include(timestampDay(job.created));
  if(job.stage==='delivered')include(timestampDay(job.delivered));
  if(job.stage==='cancelled')include(timestampDay(job.cancellation?.at));
  if(job.stage==='closed')include(closureDay(job));
  for(const period of job.executionPeriods??[])if(elapsed(period.startedAt,period.endedAt)!==undefined)include(timestampDay(period.endedAt));
  for(const q of job.quotes)if(q.decision==='refused'&&!q.withdrawn)include(refusalDecisionDay(q.decided));
 }
 return first;
}
type Bucket={from:string;to:string;entries:number;delivered:number;cancelled:number;closed:number};
type Rank={id:string;label:string;detail?:string;quantity:number;visits:number};
type Assignee={id:string;label:string;count:number};
type Duration={count:number;minutes:number;average?:number};
const duration=(values:number[]):Duration=>{
 const minutes=values.reduce((a,b)=>a+b,0);
 return {count:values.length,minutes:Math.floor(minutes),average:values.length?Math.floor(minutes/values.length):undefined};
};
function bucketsFor(range:CivilRange){
 const step=Math.max(1,Math.ceil(daysInRange(range)/12));
 const buckets:Bucket[]=[];
 for(let from=range.from;from<=range.to;from=shiftCivilDay(from,step)){
  const to=shiftCivilDay(from,step-1);
  buckets.push({from,to:to>range.to?range.to:to,entries:0,delivered:0,cancelled:0,closed:0});
 }
 return buckets;
}
type RefusalCategory=QuoteRefusalCategory|'unspecified'|'invalid';
type RefusalBucket={category:RefusalCategory;label:string;total:number;base:number;additional:number};
/** Count refused proposal versions by recorded decision date, independent of the
 * conversion cohort. Free text is intentionally never read or projected. */
export function refusalReport(jobs:readonly Job[],range:CivilRange){
 const categories:RefusalCategory[]=[...quoteRefusalCategories,'unspecified','invalid'];
 const groups=new Map<RefusalCategory,RefusalBucket>(categories.map(category=>[category,{category,
  label:category==='unspecified'?'Não informado':category==='invalid'?'Motivo inválido':quoteRefusalLabels[category],total:0,base:0,additional:0}]));
 let total=0,base=0,additional=0,missingDate=0;
 for(const job of jobs)for(const q of job.quotes){
  if(q.decision!=='refused'||q.withdrawn)continue;
  const day=refusalDecisionDay(q.decided);
  if(!day){missingDate++;continue;}
  if(!inRange(day,range))continue;
  const reason=q.refusalReason;
  const category:RefusalCategory=reason===undefined?'unspecified':
   reason&&typeof reason==='object'&&!Array.isArray(reason)?quoteRefusalCategories.find(c=>c===reason.category)??'invalid':'invalid';
  const group=groups.get(category)!;
  group.total++;total++;
  if(q.additional===true){group.additional++;additional++;}else{group.base++;base++;}
 }
 const missingReason=groups.get('unspecified')!.total,invalidReason=groups.get('invalid')!.total;
 return {total,base,additional,withReason:total-missingReason-invalidReason,missingReason,invalidReason,missingDate,
  byCategory:[...groups.values()].filter(g=>g.total>0).sort((a,b)=>b.total-a.total)};
}
/** Operational facts from job snapshots, not receipts. Civil date filters and
 * elapsed minutes are distinct; no estimation of technician productivity. */
export function operationsReport(state:Pick<State,'jobs'|'users'>,range:CivilRange){
 const entries:Job[]=[],delivered:Job[]=[],cancelled:Job[]=[],closed:Job[]=[];
 const cycle:number[]=[],execution:number[]=[];
 const buckets=bucketsFor(range),unplaced={entries:0,delivered:0,cancelled:0,closed:0};
 let executionJobs=0;
 const put=(key:keyof typeof unplaced,day?:string)=>{
  if(!day){unplaced[key]++;return false;}
  if(!inRange(day,range))return false;
  const bucket=buckets.find(b=>day>=b.from&&day<=b.to);
  if(bucket)bucket[key]++;
  return true;
 };
 for(const job of state.jobs){
  if(put('entries',timestampDay(job.created)))entries.push(job);
  if(job.stage==='delivered'&&put('delivered',timestampDay(job.delivered))){
   delivered.push(job);const minutes=elapsed(job.created,job.delivered);if(minutes!==undefined)cycle.push(minutes);
  }
  if(job.stage==='cancelled'&&put('cancelled',timestampDay(job.cancellation?.at)))cancelled.push(job);
  if(job.stage==='closed'&&put('closed',closureDay(job)))closed.push(job);
  let hasPeriod=false;
  for(const period of job.executionPeriods??[]){
   const minutes=elapsed(period.startedAt,period.endedAt);
   if(minutes===undefined||!inRange(timestampDay(period.endedAt),range))continue;
   execution.push(minutes);hasPeriod=true;
  }
  if(hasPeriod)executionJobs++;
 }
 const budgetCohort=entries.filter(j=>j.quotes.some(q=>!q.additional));
 const converted=budgetCohort.filter(j=>j.quotes.some(q=>!q.additional&&q.decision==='approved')).length;
 const conversion={quoted:budgetCohort.length,approved:converted,rate:budgetCohort.length?Math.round(converted/budgetCohort.length*100):undefined,unquoted:entries.length-budgetCohort.length};
 const itemMap=new Map<string,Rank&{kind:'part'|'service';customerSupplied:boolean;jobIds:Set<string>;latest:string}>();
 const users=new Map(state.users.map(user=>[user.id,user.name]));
 const byAssignee=new Map<string,Assignee>();
 for(const job of delivered){
  const person=job.assigned??'';
  const row=byAssignee.get(person)??{id:person,label:person?users.get(person)??'Responsável não cadastrado':'Sem responsável',count:0};row.count++;byAssignee.set(person,row);
  for(const quote of approved(job))for(const line of quote.lines){
   if(!Number.isFinite(line.qty)||line.qty<=0)continue;
   const customerSupplied=line.kind==='part'&&line.customerSupplied===true;
   const id=line.kind+':'+(customerSupplied?'cliente:':'')+line.id;
   const label=line.name,detail=[line.identity?.brand,line.identity?.manufacturerCode].filter(Boolean).join(' · ')||undefined;
   const date=safeDate(job.delivered);
   const item=itemMap.get(id)??{id,label,detail,kind:line.kind,customerSupplied,quantity:0,visits:0,jobIds:new Set<string>(),latest:date};
   if(date>=item.latest){item.label=label;item.detail=detail;item.latest=date;}
   item.quantity+=line.qty;item.jobIds.add(job.id);item.visits=item.jobIds.size;itemMap.set(id,item);
  }
 }
 const ranked=[...itemMap.values()].sort((a,b)=>b.visits-a.visits||b.quantity-a.quantity||a.label.localeCompare(b.label,'pt-BR'));
 const items=(kind:'part'|'service',customerSupplied=false):Rank[]=>ranked.filter(row=>row.kind===kind&&row.customerSupplied===customerSupplied).map(({id,label,detail,quantity,visits})=>({id,label,detail,quantity,visits}));
 return {range,entries:entries.length,delivered:delivered.length,cancelled:cancelled.length,closed:closed.length,buckets,conversion,refusals:refusalReport(state.jobs,range),cycle:duration(cycle),execution:{...duration(execution),jobs:executionJobs},services:items('service'),parts:items('part'),customerParts:items('part',true),assignees:[...byAssignee.values()].sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'pt-BR')),unplaced};
}
export type OperationsReport=ReturnType<typeof operationsReport>;
export function operationsCsvRows(report:OperationsReport):CsvCell[][]{
 const {range:r,conversion:c,cycle,execution,refusals}=report;
 const rows:CsvCell[][]=[
  ['Seção','Indicador','Valor','Unidade','Contexto'],
  ['Período','Data inicial',prettyCivilDay(r.from),'','Brasília (inclusive)'],
  ['Período','Data final',prettyCivilDay(r.to),'','Brasília (inclusive)'],
  ['Movimentação','Entradas',report.entries,'atendimentos','Data de entrada'],
  ['Movimentação','Entregas',report.delivered,'atendimentos','Data de entrega registrada'],
  ['Movimentação','Canceladas',report.cancelled,'atendimentos','Data de cancelamento registrada'],
  ['Movimentação','Encerradas sem serviço',report.closed,'atendimentos','Evento de encerramento registrado'],
  ['Conversão','Com orçamento base',c.quoted,'atendimentos','Coorte de entradas; situação atual'],
  ['Conversão','Com aprovação base',c.approved,'atendimentos','Inclui cancelamentos posteriores à aprovação'],
  ['Conversão','Taxa',c.rate??'Sem base','%','Aprovadas / entradas com orçamento base'],
  ['Ciclo','Tempo médio entrada → entrega',cycle.average??'Sem registro','minutos corridos inteiros',cycle.count+' de '+report.delivered+' entregues'],
  ['Execução','Tempo registrado total',execution.count?execution.minutes:'Sem registro','minutos corridos inteiros',execution.count+' períodos completos; '+execution.jobs+' atendimentos; término no intervalo (não faturável)'],
  ['Execução','Tempo médio por período',execution.average??'Sem registro','minutos corridos inteiros','Períodos completos com término no intervalo'],
 ];
 rows.push(['Recusas','Versões recusadas',refusals.total,'versões','Data da decisão registrada, não data de entrada'],
  ['Recusas','Orçamentos iniciais recusados',refusals.base,'versões','Data da decisão registrada'],
  ['Recusas','Adicionais recusados',refusals.additional,'versões','Data da decisão registrada']);
 for(const group of refusals.byCategory)rows.push(['Motivos das recusas',group.label,group.total,'versões','Total no período'],
  ['Motivos das recusas',group.label,group.base,'versões','Orçamentos iniciais'],
  ['Motivos das recusas',group.label,group.additional,'versões','Adicionais']);
 if(refusals.missingDate)rows.push(['Qualidade do registro','Recusas sem data válida',refusals.missingDate,'versões','Em todo o histórico; fora dos totais do período']);
 for(const b of report.buckets)for(const [name,key] of [['Entradas','entries'],['Entregas','delivered'],['Canceladas','cancelled'],['Encerradas','closed']] as const)rows.push(['Evolução',name,b[key],'atendimentos',prettyCivilDay(b.from)+' a '+prettyCivilDay(b.to)]);
 for(const a of report.assignees)rows.push(['Entregas por responsável atual',a.label,a.count,'atendimentos','Responsável informado na OS']);
 for(const [title,items] of [['Serviços entregues',report.services],['Peças fornecidas pela oficina',report.parts],['Peças fornecidas pelo cliente',report.customerParts]] as const)for(const item of items){
  rows.push([title,item.label,item.visits,'atendimentos',item.detail??''],[title,item.label,item.quantity,'quantidade no orçamento aprovado',item.detail??'']);
 }
 for(const [label,key] of [['Entradas','entries'],['Entregas','delivered'],['Canceladas','cancelled'],['Encerradas','closed']] as const)if(report.unplaced[key])rows.push(['Qualidade do registro',label,report.unplaced[key],'sem data válida','Em toda a base; excluídas da série']);
 return rows;
}
