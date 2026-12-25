import {lazy,useMemo,useState,type ReactNode} from 'react';
import {Download,Plus,ChevronRight,ArrowDownLeft,ArrowUpRight,Undo2,Wallet,ChevronDown,ArrowRight,ReceiptText} from 'lucide-react';
import {firstDocumentedDay,financeToday,financeRangeFor,financeReport,financeTimestamp,prettyDay,ledgerCsvRows,reportCsvRows,cashTotals,ageReceivables,daysInRange,shiftFinanceDay,financeMovementLabels,isExpenseMovement,expenseCategoryKey,type ExpenseCategoryKey,type FinanceMovement,type FinancePreset,type FinanceRange,type FinanceReport} from '../shared/finance-v6.ts';
import {paymentSchedules,type paymentSchedule} from '../shared/payments.ts';
import {isCorrectableExpense} from '../shared/expense-correction.ts';
import {expenseCategories,expenseCategoryLabel,normalizeExpenseCategory} from '../shared/expense-category.ts';
import {money,pendingExtra} from '../shared/domain.ts';
import {PaymentPlanEditor} from './components/application/payment-plan';
import {ChoiceSelect} from './components/ui/choice-select';
import {PeriodRangePicker} from '@/components/ui/period-range-picker';
import {PlainStatCard} from './components/application/dashboard/stat-cards.tsx';
import {Button} from './components/ui/button';
import {Dropdown,DropdownTrigger,DropdownPopover,DropdownGroup,DropdownItem} from '@/components/base/dropdown/dropdown';
import {FilterTabs} from './components/ui/filter-tabs';
import {Chip} from '@/components/base/badges/chip';
import {Empty,useFlow,key,csv} from './ui.tsx';
import {ManagementSearch,matchesSearch} from './management-search';
import {ExpenseCorrection,Transaction} from './payment-actions';
import {PayablesPanel,PayableDetails} from './components/application/payables';
import './finance-v6.css';

const PaymentReceipt=lazy(()=>import('./components/application/payment-receipt.tsx').then(m=>({default:m.PaymentReceipt})));

type FinanceCsvRows=(string|{cents:number})[][];
function FinanceMetric({label,value,note,previous,hasPrevious,icon,highlight=false}:{label:string;value:number;note:string;previous?:number;hasPrevious?:boolean;icon?:ReactNode;highlight?:boolean}){
 const delta=previous!==undefined&&hasPrevious?value-previous:undefined;
 const caption=previous===undefined?undefined:hasPrevious?'Período anterior: '+money(previous):'Sem registros no período anterior';
 return <PlainStatCard stat={{label,value:money(value),highlight,note,caption,delta:delta===undefined?undefined:'Diferença: '+(delta>0?'+':'')+money(delta),icon}}/>;
}
const chartKinds=[{key:'received',label:'Recebimentos',className:'received'},{key:'reversed',label:'Estornos de recebimento',className:'reversed'},{key:'expenses',label:'Despesas brutas',className:'expense'},{key:'expenseReversals',label:'Correções de despesa',className:'expense-correction'}] as const;
/** All buckets are equal calendar intervals except the final, shorter bucket.
 * Reuse cashTotals so the chart and CSV reconcile, including zero movements. */
function chartBuckets(report:FinanceReport){
 const span=daysInRange(report.range),step=Math.max(1,Math.ceil(span/12));
 const groups=Array.from({length:Math.ceil(span/step)},(_,i)=>({from:shiftFinanceDay(report.range.from,i*step),to:shiftFinanceDay(report.range.from,Math.min(span-1,(i+1)*step-1)),rows:[] as FinanceMovement[]}));
 for(const row of report.rows){const index=Math.floor((daysInRange({from:report.range.from,to:row.day})-1)/step);groups[index]?.rows.push(row);}
 return groups.map(g=>({...g,...cashTotals(g.rows)}));
}
function MovementChart({report}:{report:FinanceReport}){
  const buckets=chartBuckets(report),max=Math.max(1,...buckets.flatMap(b=>chartKinds.map(k=>b[k.key])));
  const axisMax=Math.ceil(max/100)*100;
  const chartLabel=(day:string)=>daysInRange(report.range)>180?day.slice(5,7)+'/'+day.slice(2,4):prettyDay(day).slice(0,5);
  return <section className="card finance6-panel finance6-trend-panel" id="finance6-trend-panel" aria-labelledby="finance6-trend">
    <div className="finance6-section-heading"><h2 id="finance6-trend" tabIndex={-1}>Movimentação ao longo do período</h2><small>Entradas, saídas e correções de registro · valores em reais</small></div>
    {report.rows.length>0?<>
      <div className="finance6-chart-legend" aria-label="Legenda do gráfico">{chartKinds.map(k=><span key={k.key}><i className={'finance6-chart-key '+k.className} aria-hidden="true"/>{k.label}</span>)}</div>
      <div className="finance6-chart" aria-hidden="true">
       <div className="finance6-chart-axis"><span>{money(axisMax)}</span><span>{money(Math.round(axisMax/2))}</span><span>R$ 0</span></div>
       <div className="finance6-chart-plot">
        <div className="finance6-chart-gridlines"><i/><i/><i/></div>
        <div className="finance6-chart-groups" style={{gridTemplateColumns:`repeat(${buckets.length},minmax(0,1fr))`}}>
         {buckets.map(b=><div className="finance6-chart-bucket" key={b.from} title={`${prettyDay(b.from)} a ${prettyDay(b.to)} | Recebimentos ${money(b.received)} | Estornos de recebimento ${money(b.reversed)} | Despesas brutas ${money(b.expenses)} | Correções de despesa ${money(b.expenseReversals)}`}>
          <div className="finance6-chart-bars">{chartKinds.map(k=><i key={k.key} className={'finance6-chart-bar '+k.className} style={{height:`${100*b[k.key]/axisMax}%`}}/>)}</div>
          <span className="finance6-chart-date">{chartLabel(b.from)}</span>
         </div>)}
        </div>
       </div>
      </div>
      <small>Intervalos de calendário na mesma escala, incluindo dias sem lançamentos.</small>
      <details className="finance6-chart-details">
       <summary>Ver valores por intervalo <ChevronDown aria-hidden="true" size={16}/></summary>
       <div className="finance6-trend-list">
        {buckets.map(b=><article key={b.from} className="finance6-trend-period"><div className="finance6-trend-heading"><strong>{prettyDay(b.from)}{b.to!==b.from?' – '+prettyDay(b.to):''}</strong><small>Líquido <b className={b.net<0?'finance6-negative':''}>{money(b.net)}</b></small></div>
          {chartKinds.map(k=><div className="finance6-bar-row" key={k.key}><span>{k.label}</span><span className="finance6-bar-track" aria-hidden="true"><i className={'finance6-bar '+k.className} style={{width:(100*b[k.key]/axisMax)+'%'}}/></span><b>{money(b[k.key])}</b></div>)}
        </article>)}
       </div>
      </details>
    </>:<Empty>Sem movimentações no período selecionado. Registre recebimentos nas fichas ou despesas para acompanhar o caixa.</Empty>}
  </section>;
}
function MethodBreakdown({report,onMethod}:{report:FinanceReport;onMethod:(method:string)=>void}){
 return <section className="card finance6-panel" aria-labelledby="finance6-methods">
   <div className="finance6-section-heading"><h2 id="finance6-methods" tabIndex={-1}>Recebimentos por forma</h2><small>Entradas e estornos de recebimento, sem despesas e correções</small></div>
   {report.byMethod.length>0?<div className="finance6-method-list">
     {report.byMethod.map(m=><div key={m.method} className="finance6-method">
       <div className="finance6-method-title"><div><strong>{m.method}</strong><small>{m.count} {m.count===1?'movimentação':'movimentações'}</small></div><Button variant="ghost" size="sm" onClick={()=>onMethod(m.method)}>Ver lançamentos <ChevronRight size={14}/></Button></div>
       <dl><div><dt>Bruto</dt><dd>{money(m.received)}</dd></div><div><dt>Estornos</dt><dd>{money(m.reversed)}</dd></div><div><dt>Líquido</dt><dd className={m.netReceipts<0?'finance6-negative':''}>{money(m.netReceipts)}</dd></div></dl>
     </div>)}
   </div>:<Empty>Nenhum pagamento ou estorno neste período.</Empty>}
   <div className="finance6-cash-note">
     <strong>Movimentação acumulada registrada</strong>
     <dl><div><dt>Antes do período</dt><dd>{money(report.openingNetMovement)}</dd></div><div><dt>Até o fim do período</dt><dd>{money(report.closingNetMovement)}</dd></div></dl>
     <small>Acúmulo dos lançamentos disponíveis, não saldo bancário reconciliado.</small>
   </div>
 </section>;
}
type ExpenseFilter=ExpenseCategoryKey|'all';
function ExpenseBreakdown({report,onCategory}:{report:FinanceReport;onCategory:(category:Exclude<ExpenseFilter,'all'>)=>void}){
 return <section className="card finance6-panel finance6-expense-breakdown" aria-labelledby="finance6-expense-categories">
   <div className="finance6-section-heading"><h2 id="finance6-expense-categories" tabIndex={-1}>Despesas por categoria</h2><small>Saídas registradas e correções na data do lançamento</small></div>
   {report.expenseByCategory.length>0?<div className="finance6-method-list">
     {report.expenseByCategory.map(row=><div key={row.category} className="finance6-method">
       <div className="finance6-method-title"><div><strong>{expenseCategoryLabel(row.category)}</strong><small>{row.count} {row.count===1?'lançamento':'lançamentos'}</small></div><Button variant="ghost" size="sm" aria-label={'Ver lançamentos: '+expenseCategoryLabel(row.category)} onClick={()=>onCategory(row.category)}>Ver lançamentos <ChevronRight size={14} aria-hidden="true"/></Button></div>
       <dl><div><dt>Bruto</dt><dd>{money(row.gross)}</dd></div><div><dt>Correções</dt><dd>{money(row.corrections)}</dd></div><div><dt>Líquido</dt><dd>{money(row.net)}</dd></div></dl>
     </div>)}
   </div>:<Empty>Nenhuma despesa ou correção neste período.</Empty>}
   <small>Uma correção de despesa anterior pode deixar o líquido negativo. O custo de estoque não vira despesa do caixa automaticamente.</small>
 </section>;
}
function ApprovalPanel({report}:{report:FinanceReport}){
 const a=report.approvals,p=report.previousApprovals;
 return <section className="card finance6-panel" id="finance6-approval-panel" aria-labelledby="finance6-approvals">
  <div className="finance6-section-heading"><h2 id="finance6-approvals" tabIndex={-1}>Aprovações e custos previstos</h2><small>O que o cliente autorizou, independentemente de quanto pagou</small></div>
  <div className="finance6-approval-grid">
   <FinanceMetric label="Valor aprovado" value={a.value} note={a.orders+' OS · '+a.count+' versões aprovadas'} previous={p.value} hasPrevious={p.count>0}/>
   <FinanceMetric label="Adicionais aprovados" value={a.additionalValue} note="Já incluídos no valor aprovado"/>
   <FinanceMetric label="Ticket médio de aprovações" value={a.average} note="Valor aprovado / OS distintas com aprovação" previous={p.average} hasPrevious={p.orders>0}/>
   <FinanceMetric label="Custos previstos" value={a.estimatedCosts} note="Custo das linhas nas versões aprovadas"/>
  </div>
  <div className="finance6-cancellation">
   <div><small>OS canceladas no período</small><strong>{a.cancellations}</strong></div>
   <div><small>Valor aprovado anulado</small><strong>{money(a.cancelledValue)}</strong></div>
   <div><small>Custo registrado em cancelamentos</small><strong>{money(a.cancellationPartCost+a.cancellationLaborCost)}</strong><small>Peças {money(a.cancellationPartCost)} · Mão de obra {money(a.cancellationLaborCost)}</small></div>
  </div>
  <small>Aprovações incluem OS depois canceladas. Custos previstos e de cancelamento não são despesas de caixa nem cálculo de lucro.</small>
  {a.missingDates>0&&<p className="finance6-warning" role="status">{a.missingDates} aprovações ou cancelamentos sem data comprovada não entraram no recorte temporal.</p>}
 </section>;
}
function ReceivablesPanel({report}:{report:FinanceReport}){
 const {open,s}=useFlow();
 const [expanded,setExpanded]=useState(false),[query,setQuery]=useState(''),[order,setOrder]=useState<'amount'|'oldest'|'due'>('amount');
 const [dueFilter,setDueFilter]=useState<'all'|'overdue'|'due'|'next7'|'unscheduled'|'planned'>('all');
 const [age,setAge]=useState('all');
 const p=report.position;
 // Plans are current negotiated schedules; historic snapshots cannot reconstruct
 // earlier versions. Never apply today's plan to a past financial period.
 const currentPlans=p.available&&!p.historical;
 const schedules=useMemo(()=>currentPlans?paymentSchedules(p.rows.map(r=>r.job),s.entries,p.asOf):new Map<string,ReturnType<typeof paymentSchedule>>(),[currentPlans,p.rows,s.entries,p.asOf]);
 const scheduleFor=(row:typeof p.rows[number])=>schedules.get(row.job.id);
 const nextDue=(row:typeof p.rows[number])=>scheduleFor(row)?.rows.find(x=>x.remaining>0)?.due;
 const through=shiftFinanceDay(p.asOf,7);
 const dueNext7=(schedule:ReturnType<typeof paymentSchedule>)=>schedule.rows.reduce((sum,row)=>sum+(row.remaining>0&&row.due>p.asOf&&row.due<=through?row.remaining:0),0);
 const next7Total=[...schedules.values()].reduce((sum,s)=>sum+dueNext7(s),0);
 const matchesDue=(row:typeof p.rows[number])=>{
   if(!currentPlans||dueFilter==='all')return true;
   const schedule=scheduleFor(row)!;
   return dueFilter==='overdue'?schedule.overdue>0:dueFilter==='due'?schedule.rows.some(x=>x.status==='due'):dueFilter==='next7'?dueNext7(schedule)>0:dueFilter==='unscheduled'?schedule.unscheduled>0:schedule.rows.some(x=>x.remaining>0);
 };
 const planOverdue=[...schedules.values()].reduce((sum,s)=>sum+s.overdue,0),planDueToday=[...schedules.values()].reduce((sum,s)=>sum+s.rows.filter(r=>r.status==='due').reduce((x,r)=>x+r.remaining,0),0),planUnscheduled=[...schedules.values()].reduce((sum,s)=>sum+s.unscheduled,0);
 const ageMatches=(row:typeof p.rows[number])=>age==='all'||ageReceivables([row]).some(b=>b.label===age&&b.count>0);
 const filtered=p.rows.filter(r=>ageMatches(r)&&matchesDue(r)&&matchesSearch(query,r.job.model,r.job.plate,r.job.order,key(r.job.order??r.job.id))).sort((a,b)=>order==='oldest'?(b.ageDays??-1)-(a.ageDays??-1)||b.due-a.due:order==='due'&&currentPlans?(nextDue(a)??'9999-12-31').localeCompare(nextDue(b)??'9999-12-31')||b.due-a.due:b.due-a.due);
 const shown=expanded?filtered:filtered.slice(0,7);
 const filteredTotal=filtered.reduce((sum,r)=>sum+r.due,0);
 const filteredNext7=currentPlans&&dueFilter==='next7'?filtered.reduce((sum,r)=>sum+dueNext7(scheduleFor(r)!),0):undefined;
 function exportReceivables(){
   const headings=['Posição em','Origem','OS','Veículo','Placa','Dias desde aprovação','Aprovado (R$)','Recebido líquido (R$)','Saldo em aberto (R$)'];
   if(currentPlans)headings.push('Vencido por plano (R$)','Vencimento mais antigo em aberto','Saldo sem vencimento (R$)','Vencem nos próximos 7 dias (R$)');
   csv('a-receber-'+p.asOf,[headings,...filtered.map((r):FinanceCsvRows[number]=>{const row:FinanceCsvRows[number]=[p.asOf,p.available?(p.historical?'Histórica':'Atual'):'Atual (histórico indisponível)',r.job.order??r.job.id,r.job.model,r.job.plate,r.ageDays===undefined?'Sem data':String(r.ageDays),{cents:r.approved},{cents:r.paid},{cents:r.due}];const schedule=scheduleFor(r);if(schedule)row.push({cents:schedule.overdue},nextDue(r)??'',{cents:schedule.unscheduled},{cents:dueNext7(schedule)});return row;})]);
 }
 return <section className="card finance6-panel finance6-position-panel" id="finance6-position-panel" aria-labelledby="finance6-position">
   <div className="finance6-position-heading">
    <div><h2 id="finance6-position" tabIndex={-1}>Contas a receber</h2><small>{p.historical?'Posição no fim do período':'Posição atual'} · {prettyDay(p.asOf)} · {p.rows.length} OS</small></div>
    <strong className="finance6-value">{money(p.total)}</strong>
   </div>
   {!p.available&&<p className="finance6-warning" role="status">Posição histórica indisponível: {p.unknownDates} registro(s) sem data. Exibindo posição atual.</p>}
   {currentPlans&&p.rows.length>0&&<div className="finance6-plan-summary" aria-label="Vencimentos da posição atual"><div><small>Vencidos</small><strong className={planOverdue?'finance6-negative':''}>{money(planOverdue)}</strong></div><div><small>Vencem hoje</small><strong>{money(planDueToday)}</strong></div><div><small>Sem vencimento</small><strong>{money(planUnscheduled)}</strong></div></div>}
   {p.historical&&<small>Vencimentos combinados são exibidos na posição atual; versões anteriores não foram reconstruídas.</small>}
   {p.rows.length>0?<><div className="finance6-aging-heading"><small>Desde a aprovação, não o vencimento</small>{age!=='all'&&<Button variant="ghost" size="sm" onClick={()=>{setAge('all');setExpanded(false)}}>Limpar faixa</Button>}</div><div className="finance6-aging" role="group" aria-label="Filtrar idade do saldo desde a primeira aprovação">
     {report.receivableAge.map(b=><Button key={b.label} variant="outline" className="finance6-age-filter" aria-pressed={age===b.label} disabled={!b.count&&age!==b.label} onClick={()=>{setAge(v=>v===b.label?'all':b.label);setExpanded(false)}}><small>{b.label}</small><b>{money(b.total)}</b><small>{b.count} OS</small></Button>)}
   </div>
   <div className="finance6-list-controls">
    <ManagementSearch label="Buscar OS a receber" placeholder="Placa, veículo ou OS" value={query} onChange={v=>{setQuery(v);setExpanded(false)}}/>
    <ChoiceSelect label="Ordenar OS" value={order} onValueChange={v=>{if(v==='amount'||v==='oldest'||v==='due')setOrder(v);setExpanded(false)}} options={[{label:'Maior saldo',value:'amount'},{label:'Aprovação mais antiga',value:'oldest'},...(currentPlans?[{label:'Vencimento mais antigo',value:'due'}]:[])]}/>
   </div>{currentPlans&&<ChoiceSelect label="Vencimentos" value={dueFilter} onValueChange={v=>{if(v==='all'||v==='overdue'||v==='due'||v==='next7'||v==='unscheduled'||v==='planned')setDueFilter(v);setExpanded(false)}} options={[{value:'all',label:'Todos os vencimentos'},{value:'overdue',label:'Parcelas vencidas'},{value:'due',label:'Vencem hoje'},{value:'next7',label:'Próximos 7 dias · '+money(next7Total)},{value:'planned',label:'Com vencimento em aberto'},{value:'unscheduled',label:'Saldo sem vencimento definido'}]}/>}
   <div className="finance6-result-actions"><small role="status">{filtered.length} de {p.rows.length} OS · {money(filteredTotal)} em aberto{filteredNext7!==undefined&&<><br/>{money(filteredNext7)} vence de amanhã até {prettyDay(through)}</>}</small><Button variant="outline" size="sm" disabled={!filtered.length} onClick={exportReceivables}><Download size={15}/> Exportar seleção</Button></div></>:null}
   <div className="finance6-receivable-list">
    {shown.map(r=>{const schedule=scheduleFor(r),oldestDue=nextDue(r);return <div className="finance6-receivable-row" key={r.job.id}>
     <a href={'#ficha/'+r.job.id} className="finance6-receivable-link"><div><strong>{r.job.model}</strong><small>OS {key(r.job.order!)} · {r.job.plate}</small><small>{r.ageDays===undefined?'Sem data de aprovação':r.ageDays+' dias desde aprovação'}</small></div><ChevronRight aria-hidden="true"/></a>
     <div className="finance6-receivable-amount"><strong>{money(r.due)}</strong><small>Aprovado {money(r.approved)} · Recebido {money(r.paid)}</small>{schedule&&<><small className={schedule.overdue?'finance6-negative':undefined}>{schedule.overdue?'Vencido: '+money(schedule.overdue):oldestDue?'Vencimento: '+prettyDay(oldestDue):'Sem vencimento definido'}</small>{schedule.unscheduled>0&&oldestDue&&<small>Sem vencimento: {money(schedule.unscheduled)}</small>}{dueFilter==='next7'&&<small>Próximos 7 dias: {money(dueNext7(schedule))}</small>}</>}</div>
     {currentPlans&&<div className="finance6-receive-actions"><Button variant="outline" size="sm" className="finance6-receive" aria-label={'Receber pagamento da OS '+key(r.job.order!)} onClick={()=>open(<Transaction j={r.job}/>)}>Receber <ArrowRight size={14} aria-hidden="true"/></Button>{schedule&&schedule.unscheduled>0&&!pendingExtra(r.job)&&<Button variant="ghost" size="sm" onClick={()=>open(<PaymentPlanEditor job={r.job}/>)} aria-label={'Programar pagamento da OS '+key(r.job.order!)}>Programar</Button>}</div>}
    </div>})}
   </div>
   {!p.rows.length&&<Empty>Nenhuma OS com saldo a receber nesta posição.</Empty>}
   {p.rows.length>0&&!filtered.length&&<Empty>Nenhuma OS corresponde à busca.</Empty>}
   {filtered.length>7&&<Button variant="outline" className="finance6-more" onClick={()=>setExpanded(x=>!x)}>{expanded?'Mostrar menos OS':'Ver todas as '+filtered.length+' OS'}</Button>}
   <small>Saldo de OS autorizadas e não canceladas, descontados os pagamentos líquidos.</small>
 </section>;
}
type LedgerFilter='all'|FinanceMovement['type'];
function LedgerPanel({report,method,setMethod,category,setCategory}:{report:FinanceReport;method:string;setMethod:(v:string)=>void;category:ExpenseFilter;setCategory:(v:ExpenseFilter)=>void}){
 const {s,open,admin}=useFlow();
 const reversedIds=useMemo(()=>new Set(s.entries.flatMap(e=>e.reversalOf?[e.reversalOf]:[])),[s.entries]);
 const payableById=useMemo(()=>new Map((s.payables??[]).map(p=>[p.id,p])),[s.payables]);
 const expenseCorrectionsByOriginal=useMemo(()=>new Map(report.expenseCorrections.map(c=>[c.originalId,c])),[report.expenseCorrections]);
 const [expanded,setExpanded]=useState(false),[query,setQuery]=useState(''),[filter,setFilter]=useState<LedgerFilter>('all');
 const filtered=report.rows.filter(r=>(filter==='all'||r.type===filter)&&(method==='all'||(r.type==='receipt'||r.type==='reversal')&&r.entry.description===method)&&(category==='all'||isExpenseMovement(r)&&expenseCategoryKey(r)===category)&&matchesSearch(query,r.entry.description,r.model,r.plate,r.order,r.entry.by,r.entry.id,r.entry.reversalOf,r.entry.reason,r.entry.payableId,r.entry.payableId?key(r.entry.payableId):undefined,r.entry.payableId?payableById.get(r.entry.payableId)?.supplier:undefined,r.originalExpense?.description,isExpenseMovement(r)?expenseCategoryLabel(r.expenseCategory):undefined,r.order?key(r.order):undefined));
 const shown=expanded?filtered:filtered.slice(0,12);
 const totals=cashTotals(filtered);
 const counts={receipt:0,reversal:0,expense:0,expenseReversal:0};
 for(const row of report.rows)counts[row.type]++;
 return <section className="card finance6-panel" id="finance6-ledger-panel" aria-labelledby="finance6-ledger">
   <div className="finance6-section-heading"><h2 id="finance6-ledger" tabIndex={-1}>Movimentações do período</h2><small>{report.rows.length} {report.rows.length===1?'lançamento':'lançamentos'} · Mais recentes primeiro</small></div>
   <FilterTabs<LedgerFilter> label="Tipo de lançamento" className="finance6-ledger-filters" value={filter} onValueChange={v=>{setFilter(v);setExpanded(false);if(v==='expense'||v==='expenseReversal')setMethod('all');if(v==='receipt'||v==='reversal')setCategory('all')}} items={[{value:'all',label:'Todos',count:report.rows.length},{value:'receipt',label:'Recebimentos',count:counts.receipt},{value:'reversal',label:'Estornos',count:counts.reversal},{value:'expense',label:'Despesas',count:counts.expense},{value:'expenseReversal',label:'Correções',count:counts.expenseReversal}]}/>
   <div className="finance6-list-controls finance6-ledger-controls"><ManagementSearch label="Buscar movimentações" placeholder="Buscar no caixa" value={query} onChange={v=>{setQuery(v);setExpanded(false)}}/><ChoiceSelect label="Forma de pagamento" value={method} onValueChange={v=>{setMethod(v);setExpanded(false);if(v!=='all'){setCategory('all');if(filter==='expense'||filter==='expenseReversal')setFilter('all')}}} options={[{value:'all',label:'Todas as formas'},...report.byMethod.map(m=>({value:m.method,label:m.method}))]}/><ChoiceSelect label="Categoria da despesa" value={category} onValueChange={v=>{const next=v==='uncategorized'?v:normalizeExpenseCategory(v)??'all';setCategory(next);setExpanded(false);if(next!=='all'){setMethod('all');if(filter==='receipt'||filter==='reversal')setFilter('all')}}} options={[{value:'all',label:'Todas as categorias'},...expenseCategories.map(value=>({value,label:expenseCategoryLabel(value)})),{value:'uncategorized',label:'Sem categoria'}]}/></div>
   <div className="finance6-ledger-summary"><span role="status">{filtered.length} {filtered.length===1?'lançamento':'lançamentos'} · <strong>Líquido {money(totals.net)}</strong></span><Button variant="outline" size="sm" disabled={!filtered.length} onClick={()=>csv('caixa-filtrado-'+report.range.from+'-'+report.range.to,ledgerCsvRows({...report,rows:filtered}))}><Download size={15}/> Exportar seleção</Button></div>
   {shown.length>0?<div className="finance6-ledger-list" role="list">
    {shown.map(r=><div key={r.entry.id} className="finance6-ledger-row" role="listitem">
      <div className="finance6-ledger-detail">
       <Chip variant="caption" color={r.type==='receipt'?'cyan':r.type==='reversal'?'yellow':r.type==='expenseReversal'?'blue':'rose'} className="finance6-tipo">{financeMovementLabels[r.type]}</Chip>
       <strong>{r.entry.description}</strong>
       {isExpenseMovement(r)&&<small className="finance6-ledger-category">{expenseCategoryLabel(r.expenseCategory)}</small>}
       {r.order&&<a className="finance6-ledger-link" href={'#ficha/'+r.entry.jobId}>{r.model} · OS {key(r.order)} <ChevronRight size={14} aria-hidden="true"/></a>}
       {r.entry.payableId&&payableById.has(r.entry.payableId)&&<Button variant="outline" size="sm" className="payable-ledger-link" onClick={()=>open(<PayableDetails payableId={r.entry.payableId!}/>)}>Conta a pagar {key(r.entry.payableId)} <ChevronRight size={14} aria-hidden="true"/></Button>}
       <small>{financeTimestamp(r.entry.created)} · {r.entry.by} · {key(r.entry.id)}</small>
       {r.entry.reversalOf&&<small>{r.type==='expenseReversal'?'Correção de':'Estorno de'} {key(r.entry.reversalOf)}{r.originalExpense?' · Despesa em '+financeTimestamp(r.originalExpense.created):''} · {r.entry.reason}</small>}
       {r.entry.duplicateOf&&<small>Parcela conferida · Ref. {key(r.entry.duplicateOf)}</small>}
      </div>
      <div className="finance6-ledger-actions"><strong className={r.net<0?'finance6-negative':'finance6-positive'}>{r.net<0?'− ':'+ '}{money(Math.abs(r.net))}</strong>
       {r.type==='receipt'&&reversedIds.has(r.entry.id)&&<small className="finance6-ledger-reversed">Recebimento estornado</small>}
       {r.type==='expense'&&expenseCorrectionsByOriginal.has(r.entry.id)&&<small className="finance6-ledger-reversed">Despesa corrigida em {financeTimestamp(expenseCorrectionsByOriginal.get(r.entry.id)!.created)} · {key(expenseCorrectionsByOriginal.get(r.entry.id)!.id)}</small>}
       {r.type==='expense'&&reversedIds.has(r.entry.id)&&!expenseCorrectionsByOriginal.has(r.entry.id)&&<small className="finance6-ledger-reversed">Referência de correção a conferir</small>}
       {admin&&r.type==='expense'&&!r.entry.payableId&&isCorrectableExpense(r.entry)&&!reversedIds.has(r.entry.id)&&<Button variant="outline" size="sm" onClick={()=>open(<ExpenseCorrection entry={r.entry}/>)}><Undo2 size={15} aria-hidden/> Corrigir despesa</Button>}
       {admin&&r.type==='receipt'&&<Button variant="outline" size="sm" aria-label={'Comprovante do recebimento '+key(r.entry.id)} onClick={()=>open(<PaymentReceipt entryId={r.entry.id}/>)}><ReceiptText size={15} aria-hidden/> Comprovante</Button>}
      </div>
    </div>)}
   </div>:<Empty>{report.rows.length?'Nenhum lançamento corresponde aos filtros.':'Sem movimentações no período selecionado.'}</Empty>}
   {filtered.length>12&&<Button variant="outline" className="finance6-more" onClick={()=>setExpanded(x=>!x)}>{expanded?'Mostrar menos':'Ver todos os '+filtered.length+' lançamentos'}</Button>}
   <small>Caixa CSV exporta o período completo. Exportar seleção respeita os filtros acima.</small>
 </section>;
}
function jumpToFinanceSection(id:string){
 const heading=document.getElementById(id);if(!heading)return;
 heading.focus({preventScroll:true});heading.scrollIntoView({block:'start',behavior:'instant'});
}
export function Finance() {
  const { s, open,admin } = useFlow();
  const today=financeToday();
  const [preset,setPreset]=useState<FinancePreset>('month');
  const [custom,setCustom]=useState<FinanceRange>(()=>financeRangeFor('month',s,today));
  const [method,setMethod]=useState('all');
  const [category,setCategory]=useState<ExpenseFilter>('all');
  const [ledgerRevision,setLedgerRevision]=useState(0);
  const [exportOpen,setExportOpen]=useState(false);
  const range=preset==='custom'?custom:financeRangeFor(preset,s,today);
  const report=useMemo(()=>financeReport(s,range,today),[s,range.from,range.to,today]);
  const c=report.cash,p=report.previousCash;
  const prior=p.count>0;
  if(!admin)return <p role="alert">Financeiro disponível apenas para gestão.</p>;
  return <div className="finance6">
    <section className="card finance6-filter" aria-label="Filtros financeiros">
      <div className="finance6-filter-main">
        <PeriodRangePicker preset={preset} range={range} allFrom={firstDocumentedDay(s,today)} today={today} onChange={(next,selected)=>{setPreset(next);setCustom(selected);setMethod('all');setCategory('all')}}/>
        <div className="finance6-filter-current" role="status" aria-live="polite" aria-atomic="true"><small>Comparação: {prettyDay(report.previousRange.from)} a {prettyDay(report.previousRange.to)}</small></div>
        <div className="finance6-export-actions">
          <Dropdown isOpen={exportOpen} onOpenChange={setExportOpen}>
            <DropdownTrigger className="finance6-export-trigger" aria-label="Exportar"><Download aria-hidden="true"/> Exportar <ChevronDown aria-hidden="true"/></DropdownTrigger>
            <DropdownPopover aria-label="Exportar relatório" placement="bottom end" variant="compact" className="ds-menu"><DropdownGroup>
              <DropdownItem className="ds-menu-item" onSelect={()=>{setExportOpen(false);csv('caixa',ledgerCsvRows(report))}}>Caixa CSV</DropdownItem>
              <DropdownItem className="ds-menu-item" onSelect={()=>{setExportOpen(false);csv('relatorio-financeiro-'+range.from+'-'+range.to,reportCsvRows(report))}}>Relatório CSV</DropdownItem>
            </DropdownGroup></DropdownPopover>
          </Dropdown>
          <Button className="primary" onClick={()=>open(<Transaction/>)}><Plus aria-hidden="true"/> Despesa</Button>
        </div>
      </div>
    </section>

    {report.invalidMovements>0&&<p className="finance6-warning" role="status">{report.invalidMovements} lançamento(s) com dados inválidos foram excluídos dos totais; confira os registros.</p>}
    {report.paymentLedgerWarnings>0&&<p className="finance6-warning" role="status">{report.paymentLedgerWarnings} {report.paymentLedgerWarnings===1?'recebimento ou estorno tem':'recebimentos ou estornos têm'} referência ou valor inconsistente no histórico. Os saldos podem divergir; confira os registros antes de usar os totais. Nenhuma correção automática foi realizada.</p>}
    <section className="finance6-cash" aria-labelledby="finance6-cash">
      <div className="finance6-cash-heading"><div className="finance6-section-heading"><h2 id="finance6-cash" tabIndex={-1}>Resumo do caixa</h2><small>Movimentações na data do lançamento</small></div><Button variant="outline" className="finance6-position-preview" onClick={()=>jumpToFinanceSection('finance6-position')}><span><small>{report.position.historical?'A receber na data':'A receber agora'} · {report.position.rows.length} OS</small><strong>{money(report.position.total)}</strong></span><ChevronRight size={18}/></Button></div>
      <div className="finance6-primary-grid">
        <FinanceMetric label="Caixa no período" value={c.net} note="Recebimentos − estornos − despesas líquidas" previous={p.net} hasPrevious={prior} icon={<Wallet size={21}/>} highlight/>
        <FinanceMetric label="Recebimentos brutos" value={c.received} note={'Após estornos: '+money(c.netReceipts)} previous={p.received} hasPrevious={prior} icon={<ArrowDownLeft size={21}/>}/>
        <FinanceMetric label="Estornos de recebimento" value={c.reversed} note="" previous={p.reversed} hasPrevious={prior} icon={<Undo2 size={21}/>}/>
        <FinanceMetric label="Despesas líquidas" value={c.netExpenses} note={'Brutas: '+money(c.expenses)+' · Correções: '+money(c.expenseReversals)} previous={p.netExpenses} hasPrevious={prior} icon={<ArrowUpRight size={21}/>}/>
      </div>
      <small>Fluxo de caixa registrado, não lucro nem saldo bancário.{c.expenseReversals>0&&' Correções podem se referir a despesas de períodos anteriores.'}</small>
    </section>
    <nav className="finance6-section-nav" aria-label="Seções do relatório">{[{id:'finance6-position',label:'A receber'},{id:'finance6-payables',label:'A pagar'},{id:'finance6-ledger',label:'Lançamentos'},{id:'finance6-expense-categories',label:'Despesas por categoria'},{id:'finance6-approvals',label:'Aprovações'}].map(item=><Button key={item.id} variant="ghost" onClick={()=>jumpToFinanceSection(item.id)}>{item.label} <ChevronRight size={14} aria-hidden="true"/></Button>)}</nav>
    <div className="finance6-two-col"><div className="finance6-cash-breakdown"><MovementChart report={report}/><MethodBreakdown report={report} onMethod={m=>{setMethod(m);setCategory('all');setLedgerRevision(n=>n+1);requestAnimationFrame(()=>jumpToFinanceSection('finance6-ledger'))}}/><ExpenseBreakdown report={report} onCategory={c=>{setCategory(c);setMethod('all');setLedgerRevision(n=>n+1);requestAnimationFrame(()=>jumpToFinanceSection('finance6-ledger'))}}/></div><ReceivablesPanel key={range.to} report={report}/></div>
    <PayablesPanel/>
    <LedgerPanel key={range.from+'|'+range.to+'|'+ledgerRevision} report={report} method={report.byMethod.some(m=>m.method===method)?method:'all'} setMethod={setMethod} category={category} setCategory={setCategory}/>
    <ApprovalPanel report={report}/>
  </div>;
}
