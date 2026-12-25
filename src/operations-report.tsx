import {useMemo,useState,type ReactNode} from 'react';
import {ArrowDownLeft,ArrowUpRight,Clock3,Download,Package,Wrench,UsersRound,Info,ChartNoAxesCombined} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {PeriodRangePicker} from '@/components/ui/period-range-picker';
import {EmptyState} from '@/components/ui/empty-state';
import {useFlow,csv} from '@/ui';
import {civilToday,prettyCivilDay,daysInRange,calendarRangeFor,type CivilRange,type CivilPreset} from '../shared/civil-range.ts';
import {operationsReport,operationsCsvRows,operationsFirstDocumentedDay,type OperationsReport as Report} from '../shared/operations-report.ts';
import './operations-report.css';

const n=(value:number)=>value.toLocaleString('pt-BR',{maximumFractionDigits:2});
function minutesLabel(minutes?:number){
 if(minutes===undefined)return '—';
 if(minutes===0)return '<1 min';
 const d=Math.floor(minutes/1440),h=Math.floor(minutes%1440/60),m=minutes%60;
 return [d?d+'d':'',h?h+'h':'',m||(!d&&!h)?m+'min':''].filter(Boolean).join(' ');
}
const spanLabel=(from:string,to:string,range:CivilRange)=>{
 const long=daysInRange(range)>365,acrossYears=range.from.slice(0,4)!==range.to.slice(0,4);
 const label=(day:string)=>long?day.slice(5,7)+'/'+day.slice(2,4):acrossYears?prettyCivilDay(day).slice(0,6)+day.slice(2,4):prettyCivilDay(day).slice(0,5);
 return from===to?label(from):label(from)+'–'+label(to);
};
function Metric({label,value,description,icon,featured=false}:{label:string;value:string;description:string;icon:ReactNode;featured?:boolean}){
 return <article className={'ops-metric'+(featured?' ops-metric-featured':'')}>
  <div className="ops-metric-header"><span>{label}</span>{icon}</div>
  <strong>{value}</strong><small>{description}</small>
 </article>;
}
function Ranking({title,description,icon,rows,empty,units='OS'}:{title:string;description:string;icon:ReactNode;rows:{id:string;label:string;detail?:string;count:number;quantity?:number}[];empty:string;units?:string}){
 const [expanded,setExpanded]=useState(false);
 const max=Math.max(1,...rows.map(row=>row.count));
 return <section className="ops-panel">
  <div className="ops-panel-head"><div className="ops-panel-title">{icon}<div><h2>{title}</h2><p>{description}</p></div></div></div>
  {rows.length?<><ol className="ops-rank">{rows.slice(0,expanded?undefined:6).map(row=><li key={row.id}>
   <div className="ops-rank-text"><div><strong>{row.label}</strong>{row.detail&&<small>{row.detail}</small>}</div><span>{n(row.count)} {units}{row.quantity!==undefined&&<small>{n(row.quantity)} qtd.</small>}</span></div>
   <div className="ops-rank-track" aria-hidden><span style={{width:100*row.count/max+'%'}}/></div>
  </li>)}</ol>
  {rows.length>6&&<Button variant="ghost" className="ops-see-all" onClick={()=>setExpanded(!expanded)}>{expanded?'Mostrar menos':'Ver todas ('+rows.length+')'}</Button>}</>
  :<EmptyState className="ops-empty" title={empty} description="Nenhum registro correspondente neste período." icon={icon}/>}
 </section>;
}
function ActivityBars({report:r}:{report:Report}){
 const max=Math.max(1,...r.buckets.flatMap(b=>[b.entries,b.delivered]));
 const hasMovement=r.entries+r.delivered>0;
 return <section className="ops-panel ops-trend">
  <div className="ops-panel-head"><div><h2>Movimento da oficina</h2><p>Entradas e entregas pela data registrada.</p></div><div className="ops-legend"><span><i/>Entradas</span><span><i/>Entregas</span></div></div>
  {hasMovement?<div className="ops-chart" role="group" tabIndex={0} aria-label="Entradas e entregas por intervalo">
   {r.buckets.map(b=><div className="ops-chart-col" key={b.from} role="img" aria-label={prettyCivilDay(b.from)+(b.from===b.to?'':' a '+prettyCivilDay(b.to))+': '+b.entries+' entradas, '+b.delivered+' entregas'}>
    <div className="ops-bar-pair" aria-hidden>
     <div className="ops-bar-slot"><span>{b.entries||''}</span><i style={{height:100*b.entries/max+'%'}}/></div>
     <div className="ops-bar-slot ops-bar-delivered"><span>{b.delivered||''}</span><i style={{height:100*b.delivered/max+'%'}}/></div>
    </div><small>{spanLabel(b.from,b.to,r.range)}</small>
   </div>)}
  </div>:<EmptyState className="ops-empty" icon={<ChartNoAxesCombined/>} title="Sem entradas ou entregas no período" description="Selecione outro período para consultar entradas e entregas."/>}
  <div className="ops-outcomes"><div><span>Canceladas</span><strong>{n(r.cancelled)}</strong></div><div><span>Encerradas sem serviço</span><strong>{n(r.closed)}</strong></div></div>
 </section>;
}
function RefusalPanel({refusals:r}:{refusals:Report['refusals']}){
 const total=Math.max(1,r.total);
 return <section className="ops-panel ops-refusals" aria-labelledby="ops-refusals-heading">
  <div className="ops-panel-head"><div><h2 id="ops-refusals-heading">Motivos de recusa</h2><p>Versões recusadas pela data da decisão, independentemente da data de entrada do veículo.</p></div></div>
  <div className="ops-refusals-body">
   <div className="ops-refusals-summary">
    <div className="ops-refusals-total"><small>Versões recusadas</small><strong>{n(r.total)}</strong></div>
    <dl><div><dt>Orçamentos iniciais</dt><dd>{n(r.base)}</dd></div><div><dt>Orçamentos adicionais</dt><dd>{n(r.additional)}</dd></div></dl>
    {r.total>0&&<small>Motivo válido em {n(r.withReason)} de {n(r.total)} versões.</small>}
   </div>
   {r.byCategory.length?<div className="ops-refusals-breakdown">
    <h3>Distribuição por motivo</h3>
    <ul className="ops-rank">{r.byCategory.map(row=><li key={row.category}>
     <div className="ops-rank-text"><div><strong>{row.label}</strong><small>Iniciais {n(row.base)} · Adicionais {n(row.additional)}</small></div><span><b>{n(row.total)} {row.total===1?'versão':'versões'}</b><small>{100*row.total/total<0.01?'<0,01%':n(100*row.total/total)+'%'}</small></span></div>
     <div className={'ops-rank-track'+(row.category==='unspecified'||row.category==='invalid'?' ops-refusals-unclassified':'')} aria-hidden="true"><span style={{width:100*row.total/total+'%'}}/></div>
    </li>)}</ul>
   </div>:<EmptyState className="ops-empty" title="Nenhuma recusa no período" description="Não há versões recusadas com data válida neste intervalo." icon={<Info aria-hidden/>}/>}
  </div>
  {r.invalidReason>0&&<p className="ops-refusals-warning" role="status">{n(r.invalidReason)} {r.invalidReason===1?'versão apresenta motivo inválido':'versões apresentam motivo inválido'}; confira os registros.</p>}
  {r.missingDate>0&&<p className="ops-refusals-warning" role="status">{n(r.missingDate)} {r.missingDate===1?'recusa sem data válida em toda a base foi excluída':'recusas sem data válida em toda a base foram excluídas'} da contagem por período.</p>}
  <p className="ops-context"><Info aria-hidden/> Cada versão recusada conta uma vez. Uma mesma OS pode ter mais de uma recusa; este indicador não representa clientes perdidos ou faturamento.</p>
 </section>;
}

export function OperationsReport(){
 const {s,admin}=useFlow(),today=civilToday();
 const firstDay=useMemo(()=>admin?operationsFirstDocumentedDay(s.jobs,today):today,[admin,s.jobs,today]);
 const [period,setPeriod]=useState<CivilPreset>('30days');
 const [custom,setCustom]=useState<CivilRange>(()=>calendarRangeFor('30days',today));
 const range=period==='custom'?custom:calendarRangeFor(period,today,firstDay);
 const report=useMemo(()=>admin?operationsReport({jobs:s.jobs,users:s.users},range):undefined,[admin,s.jobs,s.users,range.from,range.to]);
 if(!report)return <p role="alert">Relatório operacional disponível apenas para gestão.</p>;
 const r=report,c=r.conversion,missing=Object.values(r.unplaced).reduce((a,b)=>a+b,0);
 return <div className="ops-report">
  <header className="ops-head">
   <div><p>Relatório operacional de entradas, entregas e tempo de atendimento.</p></div>
   <Button variant="outline" onClick={()=>csv('relatorio-operacional-'+range.from+'-'+range.to,operationsCsvRows(r))}><Download aria-hidden/> Exportar CSV</Button>
  </header>
  <section className="ops-period" aria-label="Selecionar período operacional">
   <PeriodRangePicker preset={period} range={range} allFrom={firstDay} today={today} onChange={(preset,range)=>{setPeriod(preset);setCustom(range);}}/>
  </section>
  <div className="ops-metrics" aria-label="Indicadores operacionais">
   <Metric label="Entradas" value={n(r.entries)} description="Atendimentos recebidos" icon={<ArrowDownLeft aria-hidden/>}/>
   <Metric label="Entregas" value={n(r.delivered)} description="Veículos entregues" icon={<ArrowUpRight aria-hidden/>} featured/>
   <Metric label="Tempo médio de atendimento" value={minutesLabel(r.cycle.average)} description={r.cycle.count?r.cycle.count+' de '+r.delivered+' entregas · tempo corrido':'Sem entregas com datas completas'} icon={<Clock3 aria-hidden/>}/>
   <Metric label="Tempo registrado de execução" value={minutesLabel(r.execution.count?r.execution.minutes:undefined)} description={r.execution.count?r.execution.count+' períodos completos · '+r.execution.jobs+' atendimentos':'Sem períodos completos registrados'} icon={<Wrench aria-hidden/>}/>
  </div>
  <div className="ops-insights">
   <ActivityBars report={r}/>
   <section className="ops-panel ops-conversion">
    <div className="ops-panel-head"><div><h2>Conversão de orçamentos</h2><p>Entradas do período, situação atual.</p></div></div>
    <div className="ops-conversion-value"><strong>{c.rate===undefined?'—':c.rate+'%'}</strong><span>{c.quoted?c.approved+' de '+c.quoted+' com orçamento aprovado':'Nenhum orçamento inicial para estas entradas'}</span></div>
    <div className="ops-conversion-track" aria-hidden><span style={{width:(c.rate??0)+'%'}}/></div>
    <dl><div><dt>Entradas no período</dt><dd>{n(r.entries)}</dd></div><div><dt>Com orçamento inicial</dt><dd>{n(c.quoted)}</dd></div><div><dt>Orçamento inicial aprovado</dt><dd>{n(c.approved)}</dd></div><div><dt>Sem orçamento</dt><dd>{n(c.unquoted)}</dd></div></dl>
    <p className="ops-context"><Info aria-hidden/> A taxa inclui aprovações após o período e cancelamentos posteriores à aprovação. Não mede apenas decisões no intervalo.</p>
   </section>
  </div>
  <RefusalPanel refusals={r.refusals}/>
  <div className="ops-rankings" data-customer-parts={r.customerParts.length>0||undefined}>
   <Ranking title="Serviços mais entregues" description="Por número de atendimentos entregues." icon={<Wrench aria-hidden/>} rows={r.services.map(x=>({...x,count:x.visits}))} empty="Sem serviços entregues"/>
   <Ranking title="Peças fornecidas pela oficina" description="Peças fornecidas pela oficina, por atendimento entregue." icon={<Package aria-hidden/>} rows={r.parts.map(x=>({...x,count:x.visits}))} empty="Sem peças da oficina entregues"/>
   {r.customerParts.length>0&&<Ranking title="Peças fornecidas pelo cliente" description="Separadas das peças da oficina; sem movimentação de estoque." icon={<Package aria-hidden/>} rows={r.customerParts.map(x=>({...x,count:x.visits}))} empty="Sem peças fornecidas pelo cliente"/>}
   <Ranking title="Entregas por responsável" description="Responsável atual informado na OS." icon={<UsersRound aria-hidden/>} rows={r.assignees} empty="Sem entregas registradas"/>
  </div>
  <aside className="ops-method"><Info aria-hidden/><div><strong>Como ler os indicadores</strong><p>Horário de Brasília. Duração de atendimento: tempo corrido da entrada à entrega. Execução: tempo integral dos períodos completos terminados no intervalo, arredondado para minutos completos, não horas faturadas nem produtividade (média por período: {minutesLabel(r.execution.average)}). Peças e serviços vêm dos orçamentos aprovados dos veículos entregues, incluindo adicionais aprovados; as quantidades são as registradas na OS. Peças fornecidas pelo cliente aparecem separadamente e não representam venda ou movimentação de estoque da oficina.</p>{missing>0&&<p className="ops-warning">{missing} registros na base não têm data válida de movimentação ou encerramento; foram excluídos das contagens por período.</p>}</div></aside>
 </div>;
}
