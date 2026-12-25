import {useEffect,useMemo,useState} from 'react';
import {ArrowDownLeft,ArrowUpRight,Download,Package,RefreshCw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {PeriodRangePicker} from '@/components/ui/period-range-picker';
import {EmptyState} from '@/components/ui/empty-state';
import {api,csv,SearchBox,useFlow} from '@/ui';
import {matchSearchText,searchWords} from '@/lib/search-text';
import {calendarRangeFor,civilToday,prettyCivilDay,validCivilDay,type CivilRange,type CivilPreset} from '../../../shared/civil-range.ts';
import type {StockAnalyticsResult,StockAnalyticsRow,StockAnalyticsTotals} from '../../../shared/stock-analytics.ts';
import './stock-analytics.css';

type Sort='grossOut'|'returned'|'received'|'name';
type Filter='all'|'A'|'B'|'C'|'none';
const n=(value:number)=>value.toLocaleString('pt-BR');
const stats=[{key:'grossOut',label:'Baixas para OS',icon:ArrowUpRight},{key:'returned',label:'Devoluções de OS',icon:ArrowDownLeft},{key:'netOut',label:'Saída líquida de OS',icon:Package},{key:'received',label:'Recebimentos de compra',icon:ArrowDownLeft}] as const;
const columns=[{key:'grossOut',label:'Baixas'},{key:'returned',label:'Devoluções'},{key:'netOut',label:'Saída líquida'},{key:'received',label:'Compras recebidas'},{key:'adjustmentIn',label:'Ajustes +'}, {key:'adjustmentOut',label:'Ajustes −'},{key:'initial',label:'Cadastro inicial'}] as const;
const sorter=(sort:Sort)=>(a:StockAnalyticsRow,b:StockAnalyticsRow)=> (sort==='name'?a.name.localeCompare(b.name,'pt-BR'):b[sort]-a[sort])||a.name.localeCompare(b.name,'pt-BR')||a.itemId.localeCompare(b.itemId);

const isRecord=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const isCount=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
function validTotals(value:unknown):value is StockAnalyticsTotals{
 return isRecord(value)&&isCount(value.grossOut)&&isCount(value.returned)&&isCount(value.received)&&isCount(value.adjustmentIn)&&isCount(value.adjustmentOut)&&isCount(value.initial)&&isCount(value.count)&&value.netOut===value.grossOut-value.returned;
}
function validRow(value:unknown):value is StockAnalyticsRow{
 if(!isRecord(value))return false;
 const abc=value.abc;
 return typeof value.itemId==='string'&&!!value.itemId.trim()&&typeof value.name==='string'&&!!value.name.trim()&&
  (value.code===undefined||typeof value.code==='string')&&(value.abc===undefined||value.abc==='A'||value.abc==='B'||value.abc==='C')&&validTotals(value)&&(value.grossOut>0||abc===undefined);
}
function validReport(value:unknown,range:CivilRange,today:string):value is StockAnalyticsResult{
 if(!(isRecord(value)&&isRecord(value.range)&&value.range.from===range.from&&value.range.to===range.to&&
  (value.firstDay===undefined||typeof value.firstDay==='string'&&validCivilDay(value.firstDay)&&value.firstDay>='1900-01-01'&&value.firstDay<=today)&&
  isCount(value.invalidMovements)&&validTotals(value.totals)&&Array.isArray(value.rows)&&value.rows.every(validRow)&&new Set(value.rows.map(row=>row.itemId)).size===value.rows.length))return false;
 const fields=['grossOut','returned','received','adjustmentIn','adjustmentOut','initial','count'] as const;
 const totals=value.totals,rows:StockAnalyticsRow[]=value.rows;
 return fields.every(field=>{const sum=rows.reduce((total,row)=>total+row[field],0);return isCount(sum)&&sum===totals[field]});
}


/** Read-only operational ledger report. The API applies the role and civil date range. */
export function StockAnalytics({onItem}:{onItem:(id:string)=>void}){
 const {s,admin}=useFlow(),today=civilToday();
 const [preset,setPreset]=useState<CivilPreset>('month'),[custom,setCustom]=useState<CivilRange>(()=>calendarRangeFor('month',today));
 const [firstDay,setFirstDay]=useState<string|undefined>(),[revision,reload]=useState(0),[query,setQuery]=useState(''),[sort,setSort]=useState<Sort>('grossOut'),[abc,setAbc]=useState<Filter>('all'),[limit,setLimit]=useState(12);
 const range=preset==='custom'?custom:calendarRangeFor(preset,today,firstDay);
 const ledgerCount=Object.values(s.stockMovementCounts??{}).reduce((sum,count)=>sum+count,0);
 const itemVersion=s.stateVersion??JSON.stringify(s.items.map(i=>[i.id,i.revision??0,i.name,i.catalog?.manufacturerCode,i.catalog?.localSku]));
 const requestKey=JSON.stringify([s.me.id,range.from,range.to,ledgerCount,itemVersion,revision]);
 const [request,setRequest]=useState<{key:string;data?:StockAnalyticsResult;error?:string}>();
 useEffect(()=>{
  if(!admin)return;
  const controller=new AbortController();
  const timer=window.setTimeout(()=>{if(controller.signal.aborted)return;controller.abort();setRequest({key:requestKey,error:'A consulta demorou demais. Tente novamente.'});},15_000);
  api<unknown>('stock-analytics?'+new URLSearchParams({from:range.from,to:range.to}),undefined,undefined,undefined,controller.signal).then(data=>{
   if(controller.signal.aborted)return;
   if(!validReport(data,range,today))throw new Error('Os dados recebidos estão incompletos ou inconsistentes.');
   setFirstDay(data.firstDay);setRequest({key:requestKey,data});
  }).catch(error=>{if(!controller.signal.aborted)setRequest({key:requestKey,error:error instanceof Error?error.message:'Não foi possível consultar as movimentações.'});}).finally(()=>window.clearTimeout(timer));
  return ()=>{window.clearTimeout(timer);controller.abort();};
 },[admin,requestKey,range.from,range.to,today]);
 const settled=request?.key===requestKey?request:undefined,data=settled?.data;
 const rows=useMemo(()=>{const words=searchWords(query);return (data?.rows??[]).filter(row=>(abc==='all'||(abc==='none'?!row.abc:row.abc===abc))&&words.every(word=>matchSearchText(word,row.name,row.code??''))).sort(sorter(sort));},[data?.rows,query,abc,sort]);
 const localIds=useMemo(()=>new Set(s.items.filter(i=>i.kind==='part').map(i=>i.id)),[s.items]);
 const selectedTotal=rows.reduce((a,r)=>a+r.grossOut,0);
 const exportRows=()=>csv('movimentacoes-estoque-'+range.from+'-'+range.to,[['Peça','Código','ID','De','Até','Baixas (un.)','Devoluções (un.)','Saída líquida (un.)','Compras recebidas (un.)','Ajustes + (un.)','Ajustes − (un.)','Cadastro inicial (un.)','Movimentações','ABC por baixas'],...rows.map(r=>[r.name,r.code??'',r.itemId,range.from,range.to,r.grossOut,r.returned,r.netOut,r.received,r.adjustmentIn,r.adjustmentOut,r.initial,r.count,r.abc??''])]);
 if(!admin)return <p role="alert">Análise de estoque disponível apenas para gestão.</p>;
 return <section className="stock-analytics" aria-label="Movimentações de estoque">
  <header className="stock-analytics-header"><div><h2>Movimentações de estoque</h2><small>Baixas e devoluções registradas, sem estimar vendas, custos ou instalação.</small></div><Button variant="outline" onClick={()=>reload(x=>x+1)} disabled={!settled}><RefreshCw aria-hidden size={16}/>Atualizar</Button></header>
  <div className="stock-analytics-period"><PeriodRangePicker preset={preset} range={range} allFrom={firstDay} today={today} onChange={(p,r)=>{setPreset(p);setCustom(r);setLimit(12);}}/>{firstDay&&<small>Primeiro movimento válido: {prettyCivilDay(firstDay)}.</small>}</div>
  {!settled?<p className="card stock-analytics-state" role="status">Consultando movimentações…</p>:settled.error?<div className="card stock-analytics-state" role="alert"><strong>Não foi possível consultar o estoque.</strong><p>{settled.error}</p><Button variant="outline" onClick={()=>reload(x=>x+1)}>Tentar novamente</Button></div>:data&&<>
   {data.invalidMovements>0&&<p className="warn" role="status">{n(data.invalidMovements)} registro(s) inválido(s) no histórico foram excluídos. Confira os dados antes de interpretar os totais.</p>}
   <div className="stock-analytics-stats" aria-label="Totais do período">{stats.map(({key,label,icon:Icon})=><article key={key} className="card stock-analytics-stat"><div><span>{label}</span><Icon size={18} aria-hidden/></div><strong>{n(data.totals[key])} <small>un.</small></strong></article>)}</div>
   <div className="card stock-analytics-adjustments"><dl><div><dt>Ajustes de entrada</dt><dd>{n(data.totals.adjustmentIn)} un.</dd></div><div><dt>Ajustes de saída</dt><dd>{n(data.totals.adjustmentOut)} un.</dd></div><div><dt>Saldo inicial cadastrado</dt><dd>{n(data.totals.initial)} un.</dd></div></dl><small>Os ajustes e saldos iniciais não entram nas baixas de OS. Devoluções de baixas anteriores podem deixar a saída líquida negativa.</small></div>
   <section className="card stock-analytics-table" aria-labelledby="stock-analytics-list"><div className="stock-analytics-list-header"><h3 id="stock-analytics-list">Peças movimentadas</h3><Button variant="outline" disabled={!rows.length} onClick={exportRows}><Download aria-hidden size={16}/>Exportar seleção CSV</Button></div>
    <div className="stock-analytics-filters"><SearchBox q={query} set={v=>{setQuery(v);setLimit(12)}} placeholder="Peça ou código" ariaLabel="Buscar peça movimentada"/><ChoiceSelect label="Ordenar" value={sort} onValueChange={v=>{setSort(v as Sort);setLimit(12);}} options={[{value:'grossOut',label:'Mais baixas'},{value:'returned',label:'Mais devoluções'},{value:'received',label:'Mais compras recebidas'},{value:'name',label:'Nome'}]}/><ChoiceSelect label="ABC por baixas" value={abc} onValueChange={v=>{setAbc(v as Filter);setLimit(12)}} options={[{value:'all',label:'Todas as classes'},{value:'A',label:'A'},{value:'B',label:'B'},{value:'C',label:'C'},{value:'none',label:'Sem baixa no período'}]}/></div>
    <p className="stock-analytics-result" role="status">{rows.length} de {data.rows.length} peças · {n(selectedTotal)} un. baixadas nesta seleção</p>
    <small>ABC por quantidade baixada: classes A, B e C definidas pela participação acumulada nas baixas brutas do período (limiares 80% e 95%). Não é ABC de valor financeiro; o filtro não altera a classificação.</small>
    {rows.length>0?<div className="stock-analytics-list">{rows.slice(0,limit).map(row=><article key={row.itemId} className="stock-analytics-row"><div className="stock-analytics-item"><div><strong>{row.name}</strong>{row.code&&<small>{row.code}</small>}</div><small>{row.abc?'ABC '+row.abc:'Sem classificação'}</small></div><dl>{columns.map(({key,label})=><div key={key}><dt>{label}</dt><dd>{n(row[key])} un.</dd></div>)}</dl><small>{row.count} {row.count===1?'movimentação':'movimentações'}</small>{localIds.has(row.itemId)&&<Button variant="ghost" size="sm" onClick={()=>onItem(row.itemId)} aria-label={'Ver no estoque: '+row.name}>Ver no estoque</Button>}</article>)}</div>:<EmptyState title={data.rows.length?'Nenhuma peça corresponde aos filtros':'Nenhuma movimentação registrada no período'} description={data.rows.length?'Ajuste a busca ou a classe ABC.':'Altere o período. O relatório não reconstrói saldos anteriores ao histórico disponível.'} icon={<Package aria-hidden/>}/>}
    {rows.length>limit&&<Button variant="outline" onClick={()=>setLimit(x=>x+12)}>Mostrar mais ({rows.length-limit})</Button>}
   </section>
  </>}
 </section>;
}
