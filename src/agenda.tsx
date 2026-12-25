import './agenda-workflow.css';
import {businessLocalDateTime,businessDateTimeToISO,businessToday} from '../shared/business-date.ts';
import { DateTimeField } from './components/ui/date-time-field.tsx';
import { FilterTabs } from './components/ui/filter-tabs.tsx';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {vehicleMatches} from '@/lib/registry-search';
import {useRegistryIndex,type RegistryIndex} from '@/lib/use-registry-index';
import {VehicleIdentity} from '@/components/application/vehicle-identity';
import {reminderContactMethods,reminderContactLabels,type Job} from '../shared/domain.ts';
import {maintenanceReturnRows} from '../shared/maintenance-return.ts';
import { useEffect,useState } from 'react';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {parseDate} from '@internationalized/date';
import { CalendarPlus, CalendarDays, ArrowRight, Clock3, ChevronLeft, ChevronRight, AlertTriangle, ClipboardList, Gauge } from 'lucide-react';
import type { Appointment } from '../shared/agenda.ts';
import {isPendingRecommendation,type Recommendation} from '../shared/recommendations.ts';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { Form, useFlow, fmt, day, Plate, Empty, go, SearchBox, match } from './ui.tsx';
const local=businessLocalDateTime;
const label = (value: string) =>
  local(value).slice(0, 10).split('-').reverse().join('/') + ' · ' + local(value).slice(11);
const actions = {
  created: 'Criado',
  cancelled: 'Cancelado',
  rescheduled: 'Reagendado',
  arrived: 'Recebido',
};
function Booking({ a, cancel = false, onSaved, fromReturn, initialVehicleId, fromRecommendation }: { a?: Appointment; cancel?: boolean; onSaved?:(a:Appointment)=>void; fromReturn?:Job; initialVehicleId?:string; fromRecommendation?:Recommendation }) {
  const { s, mutate, close, refresh } = useFlow();
  const [id] = useState(() => a?.id ?? crypto.randomUUID());
  const [q, set] = useState('');
  const initialSelected = a?.vehicleId ?? fromReturn?.vehicleId ?? initialVehicleId ?? '';
  const suggestedDate=fromReturn?.reminder?.date??(fromRecommendation?.status==='deferred'?fromRecommendation.history.at(-1)?.deferredUntil:undefined);
  const initialDate = a?local(a.startsAt):suggestedDate&&suggestedDate>=businessToday()?suggestedDate:'';
  const initialReason = cancel?'':a?.reason??fromReturn?.reminder?.description??fromRecommendation?.description??'';
  const [selected, pick] = useState(initialSelected);
  const [appointmentDate,setAppointmentDate]=useState(initialDate);
  const [reason,setReason]=useState(initialReason);
  const [saving,setSaving]=useState(false);
  const [dateEdited,setDateEdited]=useState(false);
  const dirty=selected!==initialSelected||appointmentDate!==initialDate||reason!==initialReason||(dateEdited&&!appointmentDate);
  const draft=useNavigationDraft({dirty,saving,scope:'dialog'});
  const coincidences=appointmentDate.includes('T')?s.appointments.filter(x=>x.id!==a?.id&&x.status==='scheduled'&&local(x.startsAt)===appointmentDate).length:0;
  const {owners,vehiclesById,visits,scheduledByVehicle}=useRegistryIndex(s);
  const owner=(id:string)=>owners.get(id);
  const options = s.vehicles.filter(
    (v) =>
      !scheduledByVehicle.has(v.id) &&
      vehicleMatches(q,v,owner(v.clientId)),
  );
  const vehicle=vehiclesById.get(selected);
  const currentReturn=fromReturn&&s.jobs.find(j=>j.id===fromReturn.id);
  const blockedReturn=!!fromReturn&&(!fromReturn.reminder||!currentReturn?.reminder||currentReturn.reminder.done||vehicle?.clientId!==fromReturn.clientId||(currentReturn.reminder.revision??0)!==(fromReturn.reminder.revision??0));
  const visit=visits.get(selected),lastVisit=visit?.jobs[0];
  return (
    <Form
      title={cancel ? 'Cancelar agendamento' : a ? 'Reagendar veículo' : 'Novo agendamento'}
      disabled={!vehicle||blockedReturn}
      destructive={cancel}
      submit={cancel ? 'Confirmar cancelamento' : a ? 'Salvar novo horário' : 'Agendar entrada'}
      run={async (d) => {
        if (!selected) throw new Error('Selecione um veículo cadastrado.');
        if(blockedReturn)throw new Error('O retorno ou o proprietário mudou. Confira a ficha de origem.');
        draft.markSaving();setSaving(true);
        try {
          const saved=await mutate<Appointment>('appointment', {
            action: cancel ? 'cancel' : a ? 'reschedule' : 'create',
            id,
            version: a?.version,
            vehicleId: a ? undefined : selected,
            reason: d.reason,
            startsAt: cancel ? undefined : businessDateTimeToISO(d.date),
            ...(!a&&!cancel&&fromReturn?.reminder?{sourceReminder:{jobId:fromReturn.id,revision:fromReturn.reminder.revision??0}}:{}),
          });
          draft.markClean();
          if(!cancel)onSaved?.(saved);
          close();
        } catch (e) {
          await refresh();
          if(dirty)draft.markDirty();else draft.markClean();
          throw e;
        }finally{setSaving(false);}
      }}
    >
      {blockedReturn?<p className="warn">Este retorno não pode ser agendado por aqui. O proprietário ou o lembrete mudou; confira a ficha de origem.</p>:vehicle ? (
        <div className="between">
          <VehicleIdentity v={vehicle} client={owner(vehicle.clientId)} art/>
          {!a&&!fromReturn&&!initialVehicleId && (
            <Button variant="outline" size="sm" disabled={saving} onClick={() => pick('')}>Trocar</Button>
          )}
        </div>
      ) : (
        <>
          <SearchBox q={q} set={set} placeholder="Buscar placa, modelo ou cliente" />
          {options.length>10&&<small>Mostrando 10 de {options.length}; refine a busca.</small>}
          <div className="car-picks">
            {options.slice(0, 10).map((v) => (
              <Button variant="ghost" className="plain between agenda-pick" key={v.id} disabled={saving} onClick={() => pick(v.id)}>
                <VehicleIdentity v={v} client={owner(v.clientId)} art/>
              </Button>
            ))}
            {!options.length && <Empty>Sem veículos livres para este filtro.</Empty>}
          </div>
          <a href="#clientes">Cadastrar cliente ou veículo</a>
        </>
      )}
      {!blockedReturn&&vehicle&&lastVisit&&<div className="crm-summary"><small>Última visita registrada</small><b>{lastVisit.km.toLocaleString('pt-BR')} km</b><small>{fmt(lastVisit.created)}. Confirme a leitura ao receber o veículo.</small></div>}
      {!blockedReturn&&vehicle&&visit?.active&&<small className="field-tip">Este veículo está no pátio; confirme que o novo agendamento é para outra visita.</small>}
      {fromReturn?.reminder?.targetKm!==undefined&&!fromReturn.reminder.date&&!blockedReturn&&<p className="field-tip">Retorno por quilometragem. Escolha a data e o horário combinados com o cliente.</p>}
      {a && <p>Horário atual · {label(a.startsAt)}</p>}
      {!cancel && (
        <><DateTimeField label="Data e hora de chegada (Brasília)" name="date" required withTime disabled={saving} value={appointmentDate} onValueChange={value=>{setDateEdited(true);setAppointmentDate(value)}}/>{coincidences>0&&<p className="agenda-overlap" role="status">Já há {coincidences} {coincidences===1?'chegada agendada':'chegadas agendadas'} neste horário. Você pode agendar mesmo assim.</p>}</>
      )}
      <label>
        {cancel ? 'Motivo do cancelamento' : 'Motivo da visita'}
        <textarea
          required
          name="reason"
          disabled={saving}
          maxLength={1200}
          minLength={2}
          value={reason}
          onChange={e=>setReason(e.target.value)}
        />
      </label>
      {fromReturn&&<small>O lembrete fica pendente até ser concluído na OS.</small>}
      {fromRecommendation&&<small>Agendar não resolve a recomendação nem autoriza serviço.</small>}
      <small>
        {cancel
          ? 'O registro ficará no histórico.'
          : 'O veículo só vai para o pátio ao registrar a entrada. Nenhuma mensagem será enviada.'}
      </small>
    </Form>
  );
}
export type AgendaView='Semana'|'Dia'|'Pendentes'|'Atrasados'|'Retornos'|'Histórico'|'Recomendações';
const dayOf=(a:Appointment)=>local(a.startsAt).slice(0,10);
const civilDate=(day:string)=>new Date(day+'T12:00:00Z');
const shiftDay=(day:string,days:number)=>parseDate(day).add({days}).toString();
const monday=(day:string)=>shiftDay(day,-((civilDate(day).getUTCDay()+6)%7));
const shortWeekday=new Intl.DateTimeFormat('pt-BR',{weekday:'short',timeZone:'UTC'});
const dayFormatter=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric',timeZone:'UTC'});
const shortDate=new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',timeZone:'UTC'});
const lateAppointment=(a:Appointment)=>a.status==='scheduled'&&Date.parse(a.startsAt)<Date.now();

function RegisterReturnContact({job}:{job:Job}){
 const {s,mutate,close}=useFlow();
 const reminder=job.reminder!;
 const current=s.jobs.find(j=>j.id===job.id),vehicle=s.vehicles.find(v=>v.id===job.vehicleId);
 const stale=vehicle?.clientId!==job.clientId||!current?.reminder||current.reminder.done||(current.reminder.revision??0)!==(reminder.revision??0);
 return <Form title="Registrar contato de retorno" submit="Salvar contato" disabled={stale} run={async d=>{if(stale)throw new Error('O retorno ou o proprietário mudou. Confira a ficha de origem.');await mutate('jobs/'+job.id,{action:'reminderContact',expectedRevision:reminder.revision??0,method:d.method,...(d.note?.trim()?{note:d.note.trim()}: {})});close()}}>
   <p><strong>{job.model} · {job.plate}</strong><br/>{reminder.description}</p>
   <p>Registre um contato que já ocorreu com o cliente. Nenhuma mensagem será enviada.</p>
   {stale&&<p className="warn" role="alert">O retorno ou o proprietário mudou. Confira a ficha de origem antes de registrar outro contato.</p>}
   <ChoiceSelect label="Forma de contato" name="method" required options={reminderContactMethods.map(value=>({value,label:reminderContactLabels[value]}))}/>
   <label>Nota (opcional)<textarea name="note" maxLength={300} placeholder="Ex.: combinamos ligar na próxima semana"/></label>
 </Form>;
}
function RecommendationQueue({rows,query,index,today,reveal,clearSearch}:{rows:Recommendation[];query:string;index:RegistryIndex;today:string;reveal:(a:Appointment)=>void;clearSearch:()=>void}){
 const {open}=useFlow();
 const {owners,vehiclesById,visits,scheduledByVehicle}=index;
 const due=(r:Recommendation)=>r.status==='deferred'?r.history.at(-1)?.deferredUntil:undefined;
 const ordered=[...rows].sort((a,b)=>Number(b.priority==='attention')-Number(a.priority==='attention')||(due(a)??'9999-12-31').localeCompare(due(b)??'9999-12-31'));
 const groups=new Map<string,Recommendation[]>();
 for(const r of ordered){
   const v=vehiclesById.get(r.vehicleId),client=v?owners.get(v.clientId):undefined;
   if(!match(query,v?.plate??'',v?.model??'',client?.name??'',r.description))continue;
   const list=groups.get(r.vehicleId)??[];list.push(r);groups.set(r.vehicleId,list);
 }
 const matched=[...groups.values()].reduce((n,list)=>n+list.length,0);
 return <section className="agenda-board" aria-label="Recomendações pendentes">
   <div className="agenda-results"><h2>Recomendações pendentes</h2><small role="status">{matched} de {rows.length} em aberto · {groups.size} veículos</small></div>
   <small className="agenda-timezone">Combine a visita com o cliente. A recomendação permanece aberta até ser atualizada na ficha.</small>
   {!matched&&<EmptyState className="agenda-empty" icon={<ClipboardList aria-hidden/>} heading="h3" title={query?'Nenhuma recomendação encontrada':'Sem recomendações pendentes'} description={query?'Confira a busca.':'Registre recomendações na ficha de um veículo.'}>{query&&<Button variant="outline" onClick={clearSearch}>Limpar busca</Button>}</EmptyState>}
   {[...groups].map(([vehicleId,list])=>{
     const v=vehiclesById.get(vehicleId),client=v?owners.get(v.clientId):undefined,existing=scheduledByVehicle.get(vehicleId),active=visits.get(vehicleId)?.active;
     return <article key={vehicleId} className="booking agenda-booking agenda-recommendation">
      <div className="agenda-recommendation-heading">{v?<VehicleIdentity v={v} client={client} art showPhone={false}/>:<strong>Veículo não localizado</strong>}<Badge variant="secondary">{list.length} {list.length===1?'recomendação':'recomendações'}</Badge></div>
      <ul className="agenda-recommendation-list">{list.map(r=>{const when=due(r),event=r.history.at(-1);return <li key={r.id}>
       <strong>{r.description}</strong><div className="agenda-recommendation-status"><Badge variant={r.priority==='attention'?'destructive':'secondary'}>{r.priority==='attention'?<><AlertTriangle aria-hidden size={13}/> Atenção</>:'Normal'}</Badge><Badge variant="secondary">{r.status==='deferred'?'Adiada':'Em aberto'}</Badge>{when&&<span className={when<today?'agenda-recommendation-overdue':undefined}>{when<today?'Retomar: em atraso desde ':'Retomar em '}{when.split('-').reverse().join('/')}</span>}</div>
       <small>{event&&fmt(event.at)} · <a href={'#ficha/'+r.sourceJobId}>Ficha de origem <ChevronRight aria-hidden size={13}/></a></small>
      </li>})}</ul>
      {existing&&<small className="agenda-return-notice">Já há uma visita em {label(existing.startsAt)}. Confira se corresponde à recomendação.</small>}
      <div className="agenda-actions">{v&&<Button onClick={()=>{if(existing)reveal(existing);else open(<Booking initialVehicleId={vehicleId} fromRecommendation={list.length===1?list[0]:undefined} onSaved={reveal}/>);}}>{existing?'Conferir agendamento':'Agendar visita'} <ArrowRight aria-hidden/></Button>}{active&&<Button variant="outline" onClick={()=>go('ficha/'+active.id)}>Abrir ficha atual</Button>}</div>
     </article>;
   })}
 </section>;
}
export function Agenda({initialView='Semana',initialVehicleId}:{initialView?:AgendaView;initialVehicleId?:string}={}) {
  const {s,open,admin}=useFlow();
  const index=useRegistryIndex(s);
  const {owners,vehiclesById,visits,scheduledByVehicle}=index;
  const today=businessToday();
  const [view,setView]=useState<AgendaView>(initialView),[anchor,setAnchor]=useState(today),[q,search]=useState('');
  const [focusedAppointment,setFocusedAppointment]=useState<{id:string}>();
  const [missingVehicle,setMissingVehicle]=useState(false);
  useEffect(()=>setView(initialView),[initialView]);
  const weekStart=monday(anchor),weekDays=Array.from({length:7},(_,i)=>shiftDay(weekStart,i)),weekEnd=weekDays[6];
  const sorted=[...s.appointments].sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
  const pending=sorted.filter(a=>a.status==='scheduled'),late=pending.filter(lateAppointment),history=sorted.filter(a=>a.status!=='scheduled').reverse();
  const counts=new Map<string,number>(),timeCounts=new Map<string,number>();
  for(const a of pending){const minute=local(a.startsAt),day=minute.slice(0,10);counts.set(day,(counts.get(day)??0)+1);timeCounts.set(minute,(timeCounts.get(minute)??0)+1);}
  const returnJobs=maintenanceReturnRows(s.jobs,s.vehicles,today);
  const returnData=view==='Retornos'?returnJobs.filter(({job,reminder,info})=>match(q,job.plate,job.model,owners.get(job.clientId)?.name??'',reminder.description,info.date??'',info.targetKm!==undefined?info.targetKm.toLocaleString('pt-BR')+' km':'',info.ownerChanged?'Proprietário alterado':'')):[];
  const recommendations=(s.recommendations??[]).filter(isPendingRecommendation);
  const calendarMode=view==='Semana'||view==='Dia';
  const next=pending.find(a=>Date.parse(a.startsAt)>=Date.now());
  const selected=view==='Semana'?pending.filter(a=>{const day=dayOf(a);return day>=weekStart&&day<=weekEnd;}):
    view==='Dia'?pending.filter(a=>dayOf(a)===anchor):
    view==='Pendentes'?pending:view==='Atrasados'?late:view==='Histórico'?history:[];
  const data=selected.map(a=>{const v=vehiclesById.get(a.vehicleId),client=v?owners.get(v.clientId):undefined;return {a,v,client};}).filter(({a,v,client})=>match(q,v?.plate??'',v?.model??'',client?.name??'',a.reason));
  const dateGroups=new Map<string,typeof data>();
  for(const row of data){const day=dayOf(row.a),items=dateGroups.get(day)??[];items.push(row);dateGroups.set(day,items);}
  const reveal=(a:Appointment)=>{setAnchor(dayOf(a));setView(a.status==='scheduled'?'Dia':'Histórico');search('');setFocusedAppointment({id:a.id});};
  // The shell dismisses dialogs on route changes. Open this shortcut on the
  // next task, once that dismissal has completed; do not rerun on refresh.
  useEffect(()=>{
    setMissingVehicle(false);
    if(!initialVehicleId)return;
    const timer=window.setTimeout(()=>{
      const v=vehiclesById.get(initialVehicleId);
      if(!v){setMissingVehicle(true);return;}
      const existing=scheduledByVehicle.get(v.id);
      if(existing)reveal(existing);
      else open(<Booking initialVehicleId={v.id} onSaved={reveal}/>);
    },0);
    return ()=>window.clearTimeout(timer);
  },[initialVehicleId]);
  useEffect(()=>{
    if(!focusedAppointment)return;
    const frame=requestAnimationFrame(()=>{
      const record=document.getElementById('agenda-appointment-'+focusedAppointment.id);
      record?.focus({preventScroll:true});record?.scrollIntoView({block:'nearest'});
    });
    return ()=>cancelAnimationFrame(frame);
  },[focusedAppointment]);
  const booking=(a?:Appointment,cancel=false)=>open(<Booking a={a} cancel={cancel} onSaved={reveal}/>);
  const bookReturn=(j:Job)=>{if(vehiclesById.get(j.vehicleId)?.clientId!==j.clientId)return;const existing=scheduledByVehicle.get(j.vehicleId);if(existing)reveal(existing);else open(<Booking fromReturn={j} onSaved={reveal}/>)};
  const changeDay=(day:string)=>{if(day){setAnchor(day);if(!calendarMode)setView('Dia');}};
  const rangeLabel=view==='Dia'?dayFormatter.format(civilDate(anchor)):shortDate.format(civilDate(weekStart))+(weekStart.slice(0,4)!==weekEnd.slice(0,4)?' '+weekStart.slice(0,4):'')+' – '+shortDate.format(civilDate(weekEnd))+' de '+weekEnd.slice(0,4);
  const emptyTitle=q?'Nenhum resultado':view==='Atrasados'?'Nenhuma chegada atrasada':view==='Histórico'?'Sem histórico de agendamentos':view==='Dia'?'Nenhuma chegada nesta data':view==='Semana'?'Nenhuma chegada nesta semana':'Sem agendamentos pendentes';
  return <section className="agenda-page stack">
    <div className="agenda-toolbar"><SearchBox q={q} set={search} placeholder="Placa, modelo ou cliente"/><Button onClick={()=>booking()}><CalendarPlus aria-hidden/> Novo agendamento</Button></div>
    {missingVehicle&&<p role="status">Veículo não localizado. Escolha um veículo cadastrado para agendar.</p>}
    <div className="agenda-overview" aria-label="Resumo da agenda">
      <div className="agenda-overview-item"><span>Chegadas hoje</span><strong>{counts.get(today)??0}</strong></div>
      {next&&<Button variant="outline" className="agenda-next" onClick={()=>reveal(next)}><span><small>Próxima chegada</small><strong>{shortDate.format(civilDate(dayOf(next)))} · {local(next.startsAt).slice(11)}</strong></span><ChevronRight size={17} aria-hidden="true"/></Button>}
    </div>
    <div className="agenda-calendar">
      <div className="agenda-viewbar"><FilterTabs<AgendaView> className="agenda-calendar-mode" label="Visualização do calendário" items={[{value:'Semana',label:'Semana'},{value:'Dia',label:'Dia'}]} value={view} onValueChange={setView}/><FilterTabs<AgendaView> className="agenda-list-mode" label="Filtrar agendamentos e acompanhamentos" items={[{value:'Pendentes',label:'Pendentes',count:pending.length},{value:'Atrasados',label:'Atrasados',count:late.length},{value:'Retornos',label:'Retornos',count:returnJobs.length},{value:'Histórico',label:'Histórico',count:history.length},{value:'Recomendações',label:'Recomendações',count:recommendations.length}]} value={view} onValueChange={setView}/></div>
      {calendarMode&&<>
        <div className="agenda-calendar-toolbar">
          <div className="agenda-calendar-navigation"><Button variant="outline" size="sm" aria-label={view==='Dia'?'Dia anterior':'Semana anterior'} onClick={()=>setAnchor(d=>shiftDay(d,view==='Dia'?-1:-7))}><ChevronLeft aria-hidden="true"/></Button><Button variant="outline" size="sm" onClick={()=>setAnchor(today)}>Hoje</Button><Button variant="outline" size="sm" aria-label={view==='Dia'?'Próximo dia':'Próxima semana'} onClick={()=>setAnchor(d=>shiftDay(d,view==='Dia'?1:7))}><ChevronRight aria-hidden="true"/></Button></div>
          <strong className="agenda-range" aria-live="polite">{rangeLabel}</strong>
          <DateTimeField label="Ir para data" value={anchor} onValueChange={changeDay} min="1900-01-01" max="9999-12-31"/>
        </div>
        <div className="agenda-week-strip" role="group" aria-label="Dias da semana">
          {weekDays.map(day=>{const count=counts.get(day)??0,date=civilDate(day);return <Button key={day} variant="outline" className="agenda-week-day" aria-pressed={day===anchor} data-today={day===today||undefined} onClick={()=>{setAnchor(day);setView('Dia')}}><small>{shortWeekday.format(date).replace('.','')}</small>{' '}<strong>{day.slice(8)}</strong>{' '}<span className="agenda-day-count">{count}</span><span className="sr-only"> {count===1?'chegada agendada':'chegadas agendadas'} · {dayFormatter.format(date)}</span></Button>})}
        </div>
        <small className="agenda-timezone">Horários de Brasília · números indicam chegadas agendadas</small>
      </>}
    </div>
    {view==='Recomendações'?<RecommendationQueue rows={recommendations} query={q} index={index} today={today} reveal={reveal} clearSearch={()=>search('')}/>:view==='Retornos'?<section className="agenda-board" aria-label="Retornos de manutenção">
      <div className="agenda-results"><h2>Retornos de manutenção</h2><small role="status">{returnData.length} de {returnJobs.length} pendentes</small></div>
      <small className="agenda-timezone">Lembretes de OS não reservam horário. A quilometragem é avaliada apenas pela última leitura registrada, não pela leitura atual.</small>
      {!returnData.length&&<EmptyState className="agenda-empty" heading="h3" icon={<CalendarDays aria-hidden/>} title={q?'Nenhum retorno encontrado':'Sem retornos pendentes'} description={q?'Confira a busca.':'Agende lembretes pela ficha de uma OS entregue.'}>{q&&<Button variant="outline" onClick={()=>search('')}>Limpar busca</Button>}</EmptyState>}
      {returnData.map(({job:j,reminder,info})=>{const existing=info.ownerChanged?undefined:scheduledByVehicle.get(j.vehicleId),v=vehiclesById.get(j.vehicleId),client=owners.get(j.clientId);return <article className="booking agenda-booking agenda-return" key={j.id} data-late={!info.ownerChanged&&info.dateLate||undefined}>
        <div className="agenda-booking-main">
          <div className="agenda-time agenda-return-target">
            {info.date&&<span><CalendarDays aria-hidden/><span>Data prevista <time dateTime={info.date}>{day(info.date)}</time></span></span>}
            {info.targetKm!==undefined&&<span><Gauge aria-hidden/><span>Retorno aos <b>{info.targetKm.toLocaleString('pt-BR')} km</b></span></span>}
          </div>
          <div className="agenda-car">{v&&!info.ownerChanged?<VehicleIdentity v={v} client={client} art showPhone={false}/>:<><Plate value={j.plate} plateStyle={j.plateStyle}/><div className="grow crm-identity-copy"><strong>{j.model}</strong><small>{client?.name??'Cliente da OS de origem'}</small></div></>}</div>
          <div className="agenda-return-status">
            {info.ownerChanged?<Badge variant="secondary">Proprietário alterado</Badge>:<>
              <Badge variant="secondary">{existing?'Agendado':reminder.contact?'Contatado':'A contatar'}</Badge>
              {info.dateLate?<Badge variant="destructive">Data em atraso</Badge>:info.dateDue?<Badge variant="secondary">Previsto para hoje</Badge>:null}
              {info.kmReached&&<Badge variant="secondary">Meta atingida na última leitura</Badge>}
            </>}
          </div>
        </div>
        <p className="agenda-reason">{reminder.description}</p>
        {info.targetKm!==undefined&&<small className="agenda-return-reading">{info.reading?<>{info.ownerChanged?'Última leitura do proprietário anterior':'Última leitura registrada'}: {info.reading.km.toLocaleString('pt-BR')} km · {day(businessToday(info.reading.created))}.</>:'Sem leitura de quilometragem registrada.'} Quilometragem atual não confirmada.</small>}
        {info.ownerChanged&&<small className="agenda-return-notice">Lembrete da OS anterior. Não agende nem registre contato usando o vínculo antigo.</small>}
        {j.warranty&&<small className="agenda-timezone">Garantia registrada até {day(j.warranty)} · {j.warranty>=today?'Vigente na data de hoje':'Encerrada'}</small>}
        {reminder.contact&&<small className="agenda-contact-record">Último contato: {reminderContactLabels[reminder.contact.method]} · {fmt(reminder.contact.at)} · {reminder.contact.by}{reminder.contact.note?' · '+reminder.contact.note:''}</small>}
        {existing&&<small className="agenda-return-notice">Já há uma visita em {label(existing.startsAt)}. Confira se corresponde a este retorno.</small>}
        <div className="agenda-actions">{!info.ownerChanged&&<><Button onClick={()=>bookReturn(j)}>{existing?'Conferir agendamento':'Agendar chegada'} <ArrowRight aria-hidden/></Button>{admin&&<Button variant="outline" onClick={()=>open(<RegisterReturnContact job={j}/>)}>Registrar contato</Button>}</>}<Button variant="outline" onClick={()=>go('ficha/'+j.id)}>Abrir OS</Button></div>
      </article>})}
    </section>:<section className="agenda-board" aria-label="Agendamentos">
      <div className="agenda-results"><h2>{view==='Histórico'?'Histórico de visitas':view==='Pendentes'?'Próximas chegadas e pendências':view==='Atrasados'?'Chegadas em atraso':'Chegadas agendadas'}</h2><small role="status">{data.length} {data.length===1?'agendamento':'agendamentos'}{q?' encontrado(s)':''}</small></div>
      {!data.length&&<EmptyState className="agenda-empty" heading="h3" icon={<CalendarDays aria-hidden/>} title={emptyTitle} description={q?'Confira a busca ou limpe o filtro.':view==='Histórico'?'Visitas recebidas e canceladas aparecem aqui.':view==='Atrasados'?undefined:'Você pode escolher outra data ou agendar uma visita.'}>
        {q?<Button variant="outline" onClick={()=>search('')}>Limpar busca</Button>:calendarMode&&next&&dayOf(next)!==anchor?<Button variant="outline" onClick={()=>reveal(next)}>Ir para próxima chegada</Button>:view==='Histórico'||view==='Atrasados'?<Button variant="outline" onClick={()=>setView('Pendentes')}>Ver pendentes</Button>:<Button variant="outline" onClick={()=>booking()}>Agendar visita</Button>}
      </EmptyState>}
      {[...dateGroups.entries()].map(([day,rows])=><section className="agenda-day-entry" key={day} aria-label={dayFormatter.format(civilDate(day))}>
        <h3 className="agenda-day-label"><CalendarDays aria-hidden/>{day===today?'Hoje · ':''}{dayFormatter.format(civilDate(day))}<span>{rows.length}</span></h3>
        {rows.map(({a,v,client})=>{const late=lateAppointment(a),simultaneous=a.status==='scheduled'?timeCounts.get(local(a.startsAt))??0:0,activeJob=a.status==='scheduled'?visits.get(a.vehicleId)?.active:undefined;return <article className="booking agenda-booking" key={a.id} id={'agenda-appointment-'+a.id} tabIndex={-1} aria-label={'Agendamento '+(v?.plate??'')+' · '+label(a.startsAt)} data-late={late||undefined}>
          <div className="agenda-booking-main"><div className="agenda-time"><Clock3 aria-hidden/><time dateTime={a.startsAt}>{label(a.startsAt)}</time></div><div className="agenda-car">{v?<VehicleIdentity v={v} client={client} art showPhone={false}/>:<strong>Veículo não localizado</strong>}</div><Badge variant={late?'destructive':'secondary'}>{late?'Em atraso':a.status==='scheduled'?'Agendado':a.status==='arrived'?'Recebido':'Cancelado'}</Badge></div>
          <p className="agenda-reason">{a.reason}</p>
          {simultaneous>1&&<small className="agenda-overlap">{simultaneous} chegadas agendadas neste horário</small>}
          {activeJob&&<small className="agenda-timezone">Este veículo já está no pátio. Receba a próxima visita após encerrar a ficha atual.</small>}
          <div className="agenda-actions">{a.status==='scheduled'?<>{activeJob?<Button onClick={()=>go('ficha/'+activeJob.id)}>Abrir ficha atual <ArrowRight aria-hidden/></Button>:<Button onClick={()=>go('chegada/'+a.id+'/'+a.version)}>Receber veículo <ArrowRight aria-hidden/></Button>}<Button variant="outline" onClick={()=>booking(a)}>Reagendar</Button><Button variant="ghost" onClick={()=>booking(a,true)}>Cancelar</Button></>:a.jobId?<Button variant="outline" onClick={()=>go('ficha/'+a.jobId)}>Abrir ficha <ArrowRight aria-hidden/></Button>:null}
          <details className="agenda-history"><summary>Histórico</summary>{a.history.map((e,i)=><p key={i}>{fmt(e.at)} · {e.byName} · {actions[e.action]} · {label(e.startsAt)} · {e.reason}</p>)}</details></div>
        </article>})}
      </section>)}
    </section>}
  </section>;
}
