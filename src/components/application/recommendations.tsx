import {useId,useRef,useState} from 'react';
import {ClipboardList,Plus,AlertTriangle,CalendarClock,CheckCircle2,ChevronRight} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {SearchSelect} from '@/components/ui/search-select';
import {DateTimeField} from '@/components/ui/date-time-field';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {Form,day,fmt,key,today,useFlow} from '@/ui';
import type {Job} from '../../../shared/domain.ts';
import {isPendingRecommendation,type Recommendation} from '../../../shared/recommendations.ts';
import './recommendations.css';

type Status=Recommendation['status'];
const statusLabels:Record<Status,string>={open:'Em aberto',deferred:'Adiada',resolved:'Resolvida',dismissed:'Descartada'};
const lastEvent=(r:Recommendation)=>r.history.at(-1);
const sorted=(rows:Recommendation[])=>rows.slice().sort((a,b)=>Number(b.priority==='attention')-Number(a.priority==='attention')||(lastEvent(b)?.at??'').localeCompare(lastEvent(a)?.at??''));

function RecommendationCreate({job}:{job:Job}){
 const {s,mutate,close}=useFlow();
 const [id]=useState(()=>crypto.randomUUID());
 const [description,setDescription]=useState(''),[priority,setPriority]=useState<Recommendation['priority']>('normal');
 const [sourceKey,setSourceKey]=useState(''),[item,setItem]=useState(''),[qty,setQty]=useState('1'),[saving,setSaving]=useState(false);
 const refused=job.quotes.filter(q=>q.decision==='refused').flatMap(q=>q.lines.map(line=>({key:q.version+':'+line.id,version:q.version,line})));
 const source=refused.find(row=>row.key===sourceKey);
 const catalog=s.items.filter(row=>!source||(!source.line.external&&!source.line.customerSupplied&&row.id===source.line.id));
 const selected=s.items.find(row=>row.id===item);
 const quantity=Number(qty),validQty=!item||Number.isInteger(quantity)&&quantity>=1&&quantity<=999;
 const dirty=!!description||priority!=='normal'||!!sourceKey||!!item||qty!=='1';
 const guard=useNavigationDraft({dirty,saving,scope:'dialog'});
 const inFlight=useRef(false);
 const jobStillExists=s.jobs.some(x=>x.id===job.id&&x.vehicleId===job.vehicleId);
 const chooseSource=(value:string)=>{
  setSourceKey(value);
  const row=refused.find(r=>r.key===value);
  if(!row){setItem('');setQty('1');return;}
  setDescription(row.line.name);
  setQty(String(row.line.qty));
  setItem(!row.line.external&&!row.line.customerSupplied&&s.items.some(i=>i.id===row.line.id)?row.line.id:'');
 };
 return <Form title="Registrar recomendação" className="recommendation-form" submit="Salvar recomendação" disabled={!jobStillExists||description.trim().length<2||description.trim().length>300||!validQty||!!item&&!selected||saving}
  run={async()=>{
   if(inFlight.current)return;
   if(!jobStillExists||!validQty||item&&!selected)throw new Error('Confira o veículo e o item vinculado.');
   inFlight.current=true;guard.markSaving();setSaving(true);
   try{
    await mutate('recommendations',{action:'create',id,jobId:job.id,description:description.trim(),priority,...(item?{catalogItemId:item,qty:quantity}:{}),...(source?{source:{kind:'refusedQuote',version:source.version,itemId:source.line.id}}:{})});
    guard.markClean();close();
   }catch(e){guard.markDirty();throw e;}
   finally{inFlight.current=false;setSaving(false);}
  }}>
  <p className="recommendation-help">Registre algo a verificar ou oferecer em um atendimento futuro. Não cria orçamento nem envia mensagem ao cliente.</p>
  {!!refused.length&&<ChoiceSelect disabled={saving} label="Origem (opcional)" value={sourceKey||'manual'} onValueChange={v=>chooseSource(v==='manual'?'':v)}
   options={[{value:'manual',label:'Recomendação manual'},...refused.map(r=>({value:r.key,label:'Orçamento recusado v'+r.version+' · '+r.line.name}))]}/>}
  <label>O que recomenda?<textarea disabled={saving} required minLength={2} maxLength={300} rows={4} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Ex.: Revisar suspensão dianteira na próxima visita"/></label>
  <ChoiceSelect disabled={saving} label="Prioridade" value={priority} onValueChange={v=>setPriority(v as Recommendation['priority'])} options={[{value:'normal',label:'Normal'},{value:'attention',label:'Precisa de atenção'}]}/>
  {catalog.length>0&&<SearchSelect disabled={saving} label="Vincular peça ou serviço (opcional)" value={item} onValueChange={setItem} options={catalog.map(i=>({value:i.id,label:i.name,group:i.kind==='part'?'Peças':'Serviços',keywords:[i.catalog?.brand,i.catalog?.manufacturerCode,i.catalog?.localSku].filter(Boolean).join(' ')}))}/>}
  {item&&<div className="recommendation-link-fields"><label>Quantidade<input disabled={saving} required type="number" min={1} max={999} value={qty} onChange={e=>setQty(e.target.value)}/></label><Button disabled={saving} variant="ghost" onClick={()=>{setItem('');setQty('1');}}>Retirar vínculo</Button></div>}
  {source&&!catalog.length&&<small>O item recusado não pode ser vinculado à venda atual. A recomendação ficará apenas como registro.</small>}
  {!jobStillExists&&<p role="alert" className="warn">O atendimento mudou. Reabra a ficha.</p>}
 </Form>;
}
function RecommendationStatus({recommendation:r}:{recommendation:Recommendation}){
 const {s,mutate,close,admin}=useFlow();
 const [status,setStatus]=useState<Status|''>(''),[reason,setReason]=useState(''),[date,setDate]=useState(''),[resolvedJobId,setResolvedJobId]=useState(''),[saving,setSaving]=useState(false);
 const guard=useNavigationDraft({dirty:!!status||!!reason||!!date||!!resolvedJobId,saving,scope:'dialog'});
 const delivered=s.jobs.filter(j=>j.vehicleId===r.vehicleId&&j.stage==='delivered');
 const current=s.recommendations?.find(x=>x.id===r.id);
 const stale=!current||current.revision!==r.revision;
 const needReason=status==='deferred'||status==='dismissed'||status==='resolved'&&!resolvedJobId;
 const valid=admin&&!stale&&!!status&&(!needReason||reason.trim().length>=2)&&reason.length<=300&&(status!=='deferred'||!date||date>=today());
 return <Form title="Atualizar recomendação" submit="Salvar situação" className="recommendation-form" disabled={!valid||saving}
  run={async()=>{
   if(!valid)throw new Error('Confira a situação e os dados da recomendação.');
   guard.markSaving();setSaving(true);
   try{await mutate('recommendations',{action:'status',id:r.id,expectedRevision:r.revision,status,...(reason.trim()?{reason:reason.trim()}:{}),...(status==='deferred'&&date?{deferredUntil:date}:{}),...(status==='resolved'&&resolvedJobId?{resolvedJobId}:{})});guard.markClean();close();}
   catch(e){guard.markDirty();throw e;}finally{setSaving(false);}
  }}>
  <p className="recommendation-help">{r.description}</p>
  {stale&&<p className="warn" role="alert">A recomendação mudou. Feche e abra novamente.</p>}
  <ChoiceSelect disabled={saving} label="Nova situação" value={status} required onValueChange={v=>{setStatus(v as Status);setDate('');setResolvedJobId('');setReason('');}}
   options={[...(r.status==='deferred'?[{value:'open',label:'Retomar recomendação'}]:[]),...(r.status==='open'?[{value:'deferred',label:'Adiar'}]:[]),{value:'resolved',label:'Marcar como resolvida'},{value:'dismissed',label:'Descartar'}]}/>
  {status==='deferred'&&<DateTimeField disabled={saving} label="Retomar em (opcional)" value={date} onValueChange={setDate} min={today()}/>}
  {status==='resolved'&&delivered.length>0&&<SearchSelect disabled={saving} label="Atendimento em que foi resolvida (opcional)" value={resolvedJobId} onValueChange={setResolvedJobId}
   options={delivered.map(j=>({value:j.id,label:fmt(j.delivered??j.created)+' · '+(j.order?'OS '+key(j.order):'Ficha '+key(j.id))}))}/>}
  {!!status&&<label>{needReason?'Motivo':'Observação (opcional)'}<textarea disabled={saving} value={reason} onChange={e=>setReason(e.target.value)} required={needReason} minLength={needReason?2:undefined} maxLength={300} rows={3}/></label>}
 </Form>;
}

function RecommendationRow({r,job,finalized=false}:{r:Recommendation;job:Job;finalized?:boolean}){
 const {s,admin,open}=useFlow(),event=lastEvent(r),item=s.items.find(i=>i.id===r.catalogItemId);
 return <li className="recommendation-row">
  <div className="recommendation-row-main">
   <div className="recommendation-title"><strong>{r.description}</strong><div className="recommendation-tags">
    <span className="recommendation-status" data-status={r.status}>{statusLabels[r.status]}</span>
    {r.priority==='attention'&&<span className="recommendation-attention"><AlertTriangle aria-hidden/> Atenção</span>}
   </div></div>
   <div className="recommendation-meta">
    {item&&<small>{item.name}{r.qty!==undefined?' · '+r.qty+' un.':''}</small>}
    {r.catalogItemId&&!item&&<small>Item vinculado indisponível no catálogo</small>}
    {r.source&&<small>Origem: orçamento recusado v{r.source.version}</small>}
    {event&&<small>{fmt(event.at)} · {event.by}</small>}
    {r.status==='deferred'&&event?.deferredUntil&&<small className="recommendation-due"><CalendarClock aria-hidden/> Retomar em {day(event.deferredUntil)}</small>}
    {event?.reason&&<small className="recommendation-reason">Motivo: {event.reason}</small>}
    {r.sourceJobId!==job.id&&<a href={'#ficha/'+r.sourceJobId}>Atendimento de origem <ChevronRight aria-hidden/></a>}
    {event?.resolvedJobId&&<a href={'#ficha/'+event.resolvedJobId}>Atendimento de resolução <ChevronRight aria-hidden/></a>}
   </div>
  </div>
  {admin&&!finalized&&<Button variant="outline" className="recommendation-change" onClick={()=>open(<RecommendationStatus recommendation={r}/>)}>Atualizar</Button>}
  {r.history.length>1&&<details className="recommendation-history"><summary>Histórico ({r.history.length})</summary><ul>{r.history.slice().reverse().map((h,i)=><li key={i}><span>{statusLabels[h.status]} · {fmt(h.at)} · {h.by}</span>{h.reason&&<small>{h.reason}</small>}</li>)}</ul></details>}
 </li>;
}

export function RecommendationPanel({job}:{job:Job}){
 const {s,open}=useFlow(),titleId=useId();
 const all=(s.recommendations??[]).filter(r=>r.vehicleId===job.vehicleId),current=sorted(all.filter(isPendingRecommendation)),ended=sorted(all.filter(r=>!isPendingRecommendation(r)));
 return <section className="card recommendation-panel no-print" aria-labelledby={titleId}>
  <header className="recommendation-head"><div><h2 id={titleId}><ClipboardList aria-hidden/> Recomendações do veículo</h2><p>Registro interno para futuras visitas.</p></div><Button variant={current.length?'outline':'default'} onClick={()=>open(<RecommendationCreate job={job}/>)}><Plus aria-hidden/> Adicionar</Button></header>
  {current.length?<ul className="recommendation-list">{current.map(r=><RecommendationRow key={r.id} r={r} job={job}/>)}</ul>:<div className="recommendation-empty"><CheckCircle2 aria-hidden/><p>Nenhuma recomendação pendente.</p></div>}
  {!!ended.length&&<details className="recommendation-finalized"><summary>Finalizadas ({ended.length})</summary><ul className="recommendation-list">{ended.map(r=><RecommendationRow key={r.id} r={r} job={job} finalized/>)}</ul></details>}
 </section>;
}
