import {useRef,useState} from 'react';
import {AlarmClock,CheckCircle2,ClipboardList,Plus} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {DateTimeField} from '@/components/ui/date-time-field';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {isAmbiguousMutationFailure} from '@/lib/mutation-failure';
import {ApiProblem,Form,day,fmt,today,useFlow} from '@/ui';
import {terminalVehicleStages,type Job} from '../../../shared/domain.ts';
import {activeOperationalIssue,operationalIssueCategories,operationalIssueLabels,type OperationalIssue} from '../../../shared/operational-issue.ts';
import './operational-issue.css';

type Category=OperationalIssue['category'];
const validNote=(note:string)=>note.trim().length>=2&&note.trim().length<=240;
const isTerminal=(job:Job)=>terminalVehicleStages.includes(job.stage);
function FormFields({job,resolve=false}:{job:Job;resolve?:boolean}){
 const {s,mutate,close}=useFlow();
 const initial=activeOperationalIssue(job),revision=job.operationalIssue?.revision??0;
 const [category,setCategory]=useState<Category|''>(initial?.category??''),[description,setDescription]=useState(initial?.description??''),[followUp,setFollowUp]=useState(initial?.followUp??''),[reason,setReason]=useState(''),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[conflict,setConflict]=useState(false);
 const inFlight=useRef(false),attempt=useRef<unknown>(undefined),current=s.jobs.find(j=>j.id===job.id),stale=conflict||!current||isTerminal(current)||(current.operationalIssue?.revision??0)!==revision;
 const dirty=resolve?!!reason:category!==(initial?.category??'')||description!==(initial?.description??'')||followUp!==(initial?.followUp??'');
 const guard=useNavigationDraft({dirty:dirty||uncertain,saving,scope:'dialog'});
 const valid=uncertain?!!attempt.current:!stale&&(resolve?!!initial&&validNote(reason):!!category&&validNote(description)&&(!followUp||followUp>='1900-01-01')&&dirty);
 const fieldsDisabled=saving||uncertain||stale;
 return <Form title={resolve?'Resolver pendência':initial?'Editar pendência':'Registrar pendência'} submit={uncertain?'Repetir o mesmo registro':resolve?'Confirmar resolução':'Salvar pendência'} disabled={!valid||saving}
  run={async()=>{
   if(inFlight.current)return;
   if(!valid)throw new Error('Confira a pendência e os dados do atendimento.');
   inFlight.current=true;guard.markSaving();setSaving(true);
   try{
    if(!uncertain)attempt.current=resolve?{action:'resolveOperationalIssue',expectedRevision:revision,reason:reason.trim()}:
     {action:'setOperationalIssue',expectedRevision:revision,category,description:description.trim(),...(followUp?{followUp}:{})};
    await mutate('jobs/'+job.id,attempt.current);
    guard.markClean();close();
   }catch(e){
    const ambiguous=isAmbiguousMutationFailure(e);
    setUncertain(ambiguous);
    if(e instanceof ApiProblem&&e.status===409)setConflict(true);
    if(!ambiguous)attempt.current=undefined;
    guard.markDirty();throw e;
   }
   finally{inFlight.current=false;setSaving(false);}
  }}>
  {stale&&!uncertain&&<p role="alert" className="warn">A pendência ou o atendimento mudou. Feche e abra a ficha atualizada.</p>}
  {uncertain&&<p role="alert" className="warn">Não recebemos a confirmação do servidor. Repita somente este mesmo registro; os dados foram preservados para evitar duplicidade.</p>}
  {resolve?<>
    <div className="operational-issue-dialog-summary"><strong>{initial&&operationalIssueLabels[initial.category]}</strong><p>{initial?.description}</p></div>
    <label>Como foi resolvida?<textarea disabled={fieldsDisabled} required minLength={2} maxLength={240} rows={3} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Ex.: Cliente trouxe a peça solicitada"/></label>
  </>:<>
    <p className="field-tip">Registro interno para acompanhar uma situação que não altera a etapa da OS nem gera cobrança.</p>
    <ChoiceSelect label="Tipo de pendência" required disabled={fieldsDisabled} value={category} options={operationalIssueCategories.map(value=>({value,label:operationalIssueLabels[value]}))} onValueChange={v=>setCategory(v as Category)}/>
    <label>O que falta?<textarea disabled={fieldsDisabled} required minLength={2} maxLength={240} rows={3} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Ex.: Aguardando o componente trazido pelo cliente"/></label>
    <DateTimeField label="Acompanhar em (opcional)" disabled={fieldsDisabled} value={followUp} onValueChange={setFollowUp} min="1900-01-01"/>
    <small>Data para conferência pela equipe, sem mensagem ou lembrete automático.</small>
  </>}
 </Form>;
}

/** The strip is internal and contextual; stage, stock and next action are unchanged. */
export function OperationalIssuePanel({job}:{job:Job}){
 const {open}=useFlow(),issue=job.operationalIssue,terminal=isTerminal(job),active=activeOperationalIssue(job);
 if(terminal&&!issue)return null;
 const ended=!!issue&&terminal&&issue.status==='open';
 const resolved=issue?.status==='resolved';
 const followUp=active?.followUp;
 const late=!!followUp&&followUp<today();
 const Icon=active?AlarmClock:resolved?CheckCircle2:ClipboardList;
 return <section className="operational-issue no-print" aria-label="Pendência operacional">
   <div className="operational-issue-content">
    <Icon aria-hidden className="operational-issue-icon"/>
    <div className="operational-issue-details">
      <div className="operational-issue-label"><strong>{issue?operationalIssueLabels[issue.category]:'Pendência operacional'}</strong>{issue&&<span className="operational-issue-state" data-state={active?'open':resolved?'resolved':'ended'}>{active?'Em aberto':resolved?'Resolvida':'Encerrada com a ficha'}</span>}</div>
      {issue?<>
        <p>{issue.description}</p>
        <div className="operational-issue-meta"><small>{resolved&&issue.resolvedAt?`Resolvida por ${issue.resolvedBy??'Equipe'} · ${fmt(issue.resolvedAt)}`:`Registrada por ${issue.openedBy} · ${fmt(issue.openedAt)}`}</small>{followUp&&<small className="operational-issue-followup" data-late={late||undefined}><AlarmClock aria-hidden/>{late?'Atrasada desde ':'Acompanhar em '}{day(followUp)}</small>}</div>
        {resolved&&issue.resolutionReason&&<small className="operational-issue-resolution">Resolução: {issue.resolutionReason}</small>}
        {ended&&<small>Sem confirmação de resolução antes do encerramento do atendimento.</small>}
      </>:<small>Acompanhe impedimentos que não alteram a etapa do atendimento.</small>}
    </div>
   </div>
   {!terminal&&<div className="operational-issue-actions">{active?<>
     <Button variant="outline" onClick={()=>open(<FormFields job={job}/>)}>Editar</Button>
     <Button onClick={()=>open(<FormFields job={job} resolve/>)}><CheckCircle2 aria-hidden/>Resolver</Button>
   </>:<Button variant="outline" onClick={()=>open(<FormFields job={job}/>)}><Plus aria-hidden/>Registrar pendência</Button>}</div>}
 </section>;
}

/** Closing is allowed, but the unresolved issue stays in the private history. */
export function OperationalIssueClosingNotice({job}:{job:Job}){
 const {s}=useFlow(),current=s.jobs.find(j=>j.id===job.id)??job,issue=activeOperationalIssue(current);
 return issue?<div className="warn"><strong>Pendência em aberto: {operationalIssueLabels[issue.category]}</strong><p>{issue.description}</p>{issue.followUp&&<p>Acompanhar em {day(issue.followUp)}</p>}<p>Ela deixará a fila junto com o atendimento, sem ser marcada como resolvida.{issue.category==='customer-part'&&' O encerramento não confirma o recebimento da peça do cliente.'}</p></div>:null;
}
