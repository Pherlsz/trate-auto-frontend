import {useId,useRef,useState} from 'react';
import {AlarmClock,CalendarDays,ClipboardList,Clock3,FileText,History,Link2,LockKeyhole,MessageSquare,ScanLine,ShieldCheck,Wallet,Wrench} from 'lucide-react';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {Button} from '@/components/ui/button';
import {EmptyState} from '@/components/ui/empty-state';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {Form,SearchBox,fmt,match,useFlow} from '@/ui';
import {BUSINESS_TIME_ZONE,businessToday} from '../../../shared/business-date.ts';
import {jobEventKinds,type Job,type JobEventKind,type JobHistoryEvent} from '../../../shared/domain.ts';
import './job-activity.css';

const kinds={
  intake:{label:'Entrada',icon:ClipboardList},
  note:{label:'Nota interna',icon:MessageSquare},
  planning:{label:'Planejamento',icon:CalendarDays},
  quote:{label:'Orçamento',icon:FileText},
  execution:{label:'Execução',icon:Wrench},
  status:{label:'Etapa',icon:ShieldCheck},
  payment:{label:'Pagamento',icon:Wallet},
  inspection:{label:'Vistoria',icon:ScanLine},
  reminder:{label:'Retorno',icon:AlarmClock},
  operationalIssue:{label:'Pendência operacional',icon:ClipboardList},
  link:{label:'Link do cliente',icon:Link2},
} satisfies Record<JobEventKind,{label:string;icon:typeof History}>;
const pageSize=6;
const eventTime=new Intl.DateTimeFormat('pt-BR',{timeZone:BUSINESS_TIME_ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const dateLabel=new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const dayLabel=(date:string)=>{
  const today=businessToday();
  if(date===today)return 'Hoje';
  const yesterday=new Date(today+'T12:00:00Z');yesterday.setUTCDate(yesterday.getUTCDate()-1);
  if(date===yesterday.toISOString().slice(0,10))return 'Ontem';
  return dateLabel.format(new Date(date+'T12:00:00Z'));
};

function PrivateNote({job}:{job:Job}){
  const {mutate}=useFlow();
  const [note,setNote]=useState('');
  const [saving,setSaving]=useState(false);
  const [saved,setSaved]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const textarea=useRef<HTMLTextAreaElement>(null);
  const toggle=useRef<HTMLButtonElement>(null);
  const formId=useId();
  const show=expanded||note.length>0||saving;
  const inFlight=useRef(false);
  const guard=useNavigationDraft({dirty:note.length>0,saving,scope:'page'});
  const descriptionId=useId();
  function toggleComposer(){
    if(saving)return;
    if(show){
      if(note.length&&!window.confirm("Descartar a nota ainda não salva?"))return;
      guard.markClean();setNote("");setExpanded(false);return;
    }
    setExpanded(true);setSaved(false);
    requestAnimationFrame(()=>textarea.current?.focus());
  }
  return <div className="job-activity-note" data-expanded={show||undefined}>
    <div className="job-activity-note-head">
      <span className="job-activity-note-icon"><LockKeyhole aria-hidden/></span>
      <div className="job-activity-note-heading"><h3>Nota interna</h3><p id={descriptionId}>Só a equipe da oficina vê estas notas. Não aparecem no link do cliente.</p></div>
      <Button ref={toggle} variant="outline" className="job-activity-note-toggle" aria-expanded={show} aria-controls={formId} disabled={saving} onClick={toggleComposer}>{show?"Recolher":"Adicionar nota"}</Button>
    </div>
    <div id={formId} className="job-activity-note-composer"><Form secondary className="job-activity-note-form" submit="Salvar nota" disabled={saving||note.trim().length<2}
      run={async()=>{
        if(inFlight.current)return;
        inFlight.current=true;
        guard.markSaving();setSaving(true);setSaved(false);
        try{
          await mutate('jobs/'+job.id,{action:'note',note});
          guard.markClean();setNote('');setSaved(true);setExpanded(false);
          if(window.matchMedia('(max-width:767px)').matches)requestAnimationFrame(()=>toggle.current?.focus());
        }catch(error){
          guard.markDirty();throw error;
        }finally{
          inFlight.current=false;setSaving(false);
        }
      }}>
      <textarea ref={textarea} aria-label="Nota interna" aria-describedby={descriptionId} required minLength={2} maxLength={1200} rows={3} disabled={saving}
        value={note} placeholder="Registrar uma observação…" onChange={event=>{setNote(event.target.value);setSaved(false);}}/>
      <small className="job-activity-note-count">{note.length}/1200 caracteres</small>
    </Form></div>
    <p className="job-activity-saved" role="status">{saved?"Nota adicionada ao histórico.":""}</p>
  </div>;
}

function ActivityRow({event}:{event:JobHistoryEvent}){
  const type=event.kind?kinds[event.kind]:undefined;
  const Icon=type?.icon??History;
  const long=event.label.length>220;
  return <li className="job-activity-event" data-kind={event.kind}>
    <span className="job-activity-event-icon"><Icon aria-hidden/></span>
    <div className="job-activity-event-copy">
      <div className="job-activity-event-head">
        {type&&<span className="job-activity-kind">{type.label}</span>}
        <time dateTime={event.at} title={fmt(event.at)}><Clock3 aria-hidden/> {eventTime.format(new Date(event.at))}</time>
      </div>
      {long?<details className="job-activity-long">
        <summary><span className="job-activity-preview">{Array.from(event.label).slice(0,180).join('')}…</span><span className="job-activity-expand">Ver registro completo</span><span className="job-activity-collapse">Recolher registro</span></summary>
        <p>{event.label}</p>
      </details>:<p className="job-activity-text">{event.label}</p>}
      {(event.by||event.visible)&&<div className="job-activity-meta">
        {!!event.by&&<small>{event.by}</small>}
        {event.visible&&<span className="job-activity-visible">Visível ao cliente</span>}
      </div>}
    </div>
  </li>;
}

/** Event kinds come from the server. Legacy messages are preserved verbatim
 * and remain searchable in Todos, without guessing an event category. */
export function JobActivity({job}:{job:Job}){
  const titleId=useId();
  const [q,search]=useState('');
  const [kind,select]=useState<JobEventKind|'all'>('all');
  const [limit,setLimit]=useState(pageSize);
  const counts=new Map<JobEventKind,number>();
  for(const event of job.history)if(event.kind&&Object.hasOwn(kinds,event.kind))counts.set(event.kind,(counts.get(event.kind)??0)+1);
  const options=[{value:'all',label:'Todos os tipos'},...jobEventKinds.filter(k=>counts.has(k)).map(k=>({value:k,label:kinds[k].label+' · '+counts.get(k)}))];
  const filtered=job.history.map((event,index)=>({event,index})).filter(({event})=>(kind==='all'||event.kind===kind)&&match(q,event.label,event.by??'',event.kind?kinds[event.kind]?.label??'':'',fmt(event.at)))
    .sort((a,b)=>b.event.at.localeCompare(a.event.at)||b.index-a.index);
  const visible=filtered.slice(0,limit);
  const groups:Map<string,typeof visible>=new Map();
  for(const item of visible){
    const date=businessToday(item.event.at);
    const group=groups.get(date)??[];
    group.push(item);groups.set(date,group);
  }
  const clear=()=>{search('');select('all');setLimit(pageSize);};
  const refined=!!q.trim()||kind!=='all';
  return <section className="card job-activity no-print" aria-labelledby={titleId}>
    <header className="job-activity-heading">
      <div><h2 id={titleId}>Histórico interno</h2><p>Registros e notas do atendimento.</p></div>
      <span className="job-activity-total">{job.history.length}</span>
    </header>
    <PrivateNote key={job.id} job={job}/>
    <div className="job-activity-history">
      <div className="job-activity-controls">
        <SearchBox q={q} set={value=>{search(value);setLimit(pageSize);}} placeholder="Buscar no histórico" ariaLabel="Buscar no histórico por registro, responsável ou data"/>
        {options.length>1&&<ChoiceSelect label="Tipo de registro" hideLabel value={kind} options={options} onValueChange={value=>{select(value as JobEventKind|'all');setLimit(pageSize);}}/>}
      </div>
      {!!filtered.length&&<small className="job-activity-result" role="status">Mostrando {visible.length} de {filtered.length} {filtered.length===1?'registro':'registros'}</small>}
      {!filtered.length?<EmptyState className="job-activity-empty" icon={<History aria-hidden/>}
        title={job.history.length?'Nenhum registro encontrado':'Nenhum registro ainda'}
        description={job.history.length?'Confira a busca ou o tipo selecionado.':'As atividades deste atendimento aparecerão aqui.'}>
        {refined&&<Button variant="outline" onClick={clear}>Limpar filtros</Button>}
      </EmptyState>:<div className="job-activity-days">
        {[...groups.entries()].map(([date,items])=><section className="job-activity-day" key={date}>
          <h3><time dateTime={date}>{dayLabel(date)}</time></h3>
          <ol>{items.map(({event,index})=><ActivityRow event={event} key={index}/>)}</ol>
        </section>)}
      </div>}
      {visible.length<filtered.length&&<Button variant="outline" className="job-activity-more" onClick={()=>setLimit(value=>value+pageSize)}>Mostrar anteriores</Button>}
    </div>
  </section>;
}
