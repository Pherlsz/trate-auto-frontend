import {useRef,useState} from 'react';
import {LockKeyhole} from 'lucide-react';
import {Checkbox} from '@/components/ui/checkbox';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {isAmbiguousMutationFailure} from '@/lib/mutation-failure';
import {ApiProblem,Form,Plate,fmt,useFlow} from '@/ui';
import {approvedTotal,last,money,type Job,type Quote} from '../../../shared/domain.ts';
import {canRecordQuoteDecision,manualQuoteDecisionChannels,manualQuoteDecisionLabels,quoteRefusalLabels,type QuoteRefusalCategory} from '../../../shared/quote-decision.ts';
import {RefusalFields,validRefusalDraft,refusalDraftValue} from './refusal-fields';
import './quote-decision.css';

type Decision=NonNullable<Quote['decision']>;
type Channel=(typeof manualQuoteDecisionChannels)[number];
/** This records the client's already-communicated decision, not the attendant's approval. */
export function QuoteDecisionDialog({job,quote}:{job:Job;quote:Quote}){
 const {s,admin,mutate,close}=useFlow(),client=s.clients.find(c=>c.id===job.clientId);
 const [decision,setDecision]=useState<Decision|''>(''),[channel,setChannel]=useState<Channel|''>(''),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[conflict,setConflict]=useState(false);
 const [refusalCategory,setRefusalCategory]=useState<QuoteRefusalCategory|''>(''),[refusalNote,setRefusalNote]=useState('');
 const refusalValid=decision!=='refused'||validRefusalDraft(refusalCategory,refusalNote);
 const refusalReason=decision==='refused'?refusalDraftValue(refusalCategory,refusalNote):undefined;
 const lock=useRef(false),attempt=useRef<unknown>(undefined),current=s.jobs.find(j=>j.id===job.id),latest=current&&last(current);
 const stale=conflict||!current||!latest||latest.version!==quote.version||latest.total!==quote.total||!canRecordQuoteDecision(current,latest);
 const dirty=!!decision||!!channel||!!reason||!!refusalCategory||!!refusalNote||confirmed;
 const guard=useNavigationDraft({dirty:dirty||uncertain,saving,scope:'dialog'});
 const valid=admin&&(uncertain?!!attempt.current:!stale&&!!decision&&!!channel&&reason.trim().length>=2&&reason.trim().length<=240&&refusalValid&&confirmed);
 const disabled=saving||uncertain||stale||!admin;
 const quoteName=(quote.additional?'Adicional':'Orçamento')+' v'+quote.version;
 return <Form title="Registrar resposta do cliente" className="quote-decision-form" submit={uncertain?'Repetir o mesmo registro':'Registrar decisão'} disabled={!valid||saving}
  run={async()=>{
   if(!valid||lock.current)return;
   lock.current=true;guard.markSaving();setSaving(true);
   try{
    if(!uncertain)attempt.current={action:'recordQuoteDecision',version:quote.version,expectedTotal:quote.total,decision,channel,reason:reason.trim(),confirmed:true,...(refusalReason?{refusalReason}:{})};
    await mutate('jobs/'+job.id,attempt.current);
    guard.markClean();close();
   }catch(e){
    const ambiguous=isAmbiguousMutationFailure(e);setUncertain(ambiguous);
    if(e instanceof ApiProblem&&e.status===409)setConflict(true);
    if(!ambiguous)attempt.current=undefined;
    guard.markDirty();throw e;
   }finally{lock.current=false;setSaving(false);}
  }}>
  <div className="quote-decision-context"><div><small>{quoteName} · valor apresentado</small><strong>{money(quote.total)}</strong></div><div className="quote-decision-customer"><Plate value={job.plate} plateStyle={job.plateStyle}/><span>{job.model}<small>{client?.name??'Cliente do atendimento'}</small></span></div></div>
  <p className="field-tip">Use somente se o cliente já informou sua decisão fora do portal. Nenhuma mensagem será enviada.</p>
  {stale&&!uncertain&&<p className="warn" role="alert">A proposta ou o atendimento mudou. Confira o orçamento atualizado antes de registrar.</p>}
  {uncertain&&<p className="warn" role="alert">Não recebemos a confirmação do servidor. Repita somente este mesmo registro; os dados foram preservados para evitar duplicidade.</p>}
  <ChoiceSelect label="Decisão informada pelo cliente" required disabled={disabled} value={decision} onValueChange={value=>{setDecision(value as Decision);if(value!=='refused'){setRefusalCategory('');setRefusalNote('');}setConfirmed(false);}} options={[{value:'approved',label:'Aprovação'},{value:'refused',label:'Recusa'}]}/>
  <ChoiceSelect label="Canal da decisão" required disabled={disabled} value={channel} onValueChange={v=>{setChannel(v as Channel);setConfirmed(false);}} options={manualQuoteDecisionChannels.map(value=>({value,label:manualQuoteDecisionLabels[value]}))}/>
  <label>Registro interno da decisão<textarea required minLength={2} maxLength={240} rows={3} disabled={disabled} value={reason} onChange={e=>{setReason(e.target.value);setConfirmed(false);}} placeholder="Ex.: Cliente confirmou por telefone às 14h"/></label>
  {decision==='refused'&&<RefusalFields label="Motivo informado pelo cliente (opcional)" emptyLabel="Não informado" category={refusalCategory} note={refusalNote} disabled={disabled} onCategoryChange={v=>{setRefusalCategory(v);setConfirmed(false);}} onNoteChange={v=>{setRefusalNote(v);setConfirmed(false);}}/>}
  {quote.additional&&decision&&<>
    <div className="between quote-decision-new-total"><span>{decision==='approved'?'Total autorizado após o aceite':'Total autorizado mantido'}</span><strong>{money(approvedTotal(job)+(decision==='approved'?quote.total:0))}</strong></div>
    {decision==='approved'&&<p className="warn">{job.stage==='ready'?'A OS voltará à execução. ':''}{job.stage==='working'||job.stage==='ready'?'As peças fornecidas pela oficina neste adicional serão baixadas do estoque. Saldo insuficiente impede este registro.':'As peças fornecidas pela oficina serão baixadas do estoque ao iniciar a execução.'}</p>}
  </>}
  <div className="quote-decision-confirm"><Checkbox isSelected={confirmed} isDisabled={disabled||!decision||!channel||reason.trim().length<2||!refusalValid} onChange={setConfirmed} isRequired>Confirmo que o cliente já informou esta {decision==='approved'?'aprovação':decision==='refused'?'recusa':'decisão'} sobre a versão e o valor acima.</Checkbox></div>
 </Form>;
}

/** For external decisions, the timestamp is registration time, not inferred consent time. */
export const quoteDecisionLabel=(quote:Quote)=>quote.manualDecision||quote.decisionRecordedByWorkshop
 ? quote.decision==='approved'?'Aprovação registrada':'Recusa registrada'
 : quote.decision==='approved'?'Aprovado':'Recusado';

/** Internal metadata is never included in the printed quotation or work order. */
export function RecordedQuoteDecision({quote}:{quote:Quote}){
 const {admin}=useFlow(),detail=admin?quote.manualDecision:undefined;
 const refusal=admin&&quote.decision==='refused'?quote.refusalReason:undefined;
 const manual=!!detail||!!quote.decisionRecordedByWorkshop;
 if(!manual&&!refusal)return null;
 return <div className="quote-decision-record no-print"><LockKeyhole aria-hidden/><div>
  {manual&&<strong>Decisão registrada pela oficina</strong>}
  {detail&&<><small>{manualQuoteDecisionLabels[detail.channel]} · Registrada por {detail.recordedBy}{quote.decided?' · '+fmt(quote.decided):''}</small><p>{detail.reason}</p></>}
  {refusal&&<div className="quote-decision-refusal"><strong>Motivo informado pelo cliente</strong><p>{quoteRefusalLabels[refusal.category]}</p>{refusal.note&&<p>{refusal.note}</p>}</div>}
 </div></div>;
}
