import {useState} from 'react';
import {CalendarClock,Plus,Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {DateTimeField} from '@/components/ui/date-time-field';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {Input} from '@/components/base/input/input';
import {Chip} from '@/components/base/badges/chip';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {activeOrder,approvedTotal,cents,money,pendingExtra,type Job,type PaymentInstallment} from '../../../shared/domain.ts';
import {paymentSchedule,splitInstallmentAmounts,installmentDueDates,type InstallmentStatus} from '../../../shared/payments.ts';
import {Form,useFlow,day,price,key} from '@/ui';
import './payment-plan.css';

type DraftRow={id:string;due:string;amount:string};
const draftRow=(line?:PaymentInstallment):DraftRow=>({id:crypto.randomUUID(),due:line?.due??'',amount:line?price(line.amount):''});
const signature=(rows:DraftRow[])=>JSON.stringify(rows.map(({due,amount})=>({due,amount})));
const statusLabel:Record<InstallmentStatus,string>={paid:'Quitada',overdue:'Vencida',due:'Vence hoje',upcoming:'A vencer'};
const statusColor={paid:'cyan',overdue:'rose',due:'yellow',upcoming:'neutral'} as const;

export function PaymentPlanEditor({job}:{job:Job}){
 const {s,admin,mutate,close}=useFlow();
 const total=approvedTotal(job),current=s.jobs.find(j=>j.id===job.id),revision=job.paymentPlan?.revision??0;
 const editable=admin&&activeOrder(job)&&!pendingExtra(job)&&!!current&&activeOrder(current)&&!pendingExtra(current)&&approvedTotal(current)===total&&(current.paymentPlan?.revision??0)===revision;
 const [rows,setRows]=useState<DraftRow[]>(()=>job.paymentPlan?.installments.length?job.paymentPlan.installments.map(draftRow):[draftRow({due:'',amount:total})]);
 const [initial]=useState(()=>signature(rows));
 const [count,setCount]=useState(String(Math.max(1,rows.length))),[first,setFirst]=useState(rows[0]?.due??''),[saving,setSaving]=useState(false);
 const dirty=signature(rows)!==initial;
 const guard=useNavigationDraft({dirty,saving,scope:'dialog'});
 const amounts=rows.map(r=>cents(r.amount));
 const sum=amounts.reduce((acc,n)=>acc+(Number.isSafeInteger(n)?n:0),0);
 const datesValid=rows.every((r,i)=>/^\d{4}-\d{2}-\d{2}$/.test(r.due)&&(i===0||rows[i-1].due<=r.due));
 const valid=rows.length>=1&&rows.length<=24&&amounts.every(n=>Number.isSafeInteger(n)&&n>0)&&datesValid&&sum===total;
 const generatedAmounts=splitInstallmentAmounts(total,Number(count)),generatedDates=installmentDueDates(first,Number(count));
 function update(index:number,change:Partial<DraftRow>){guard.markDirty();setRows(v=>v.map((row,i)=>i===index?{...row,...change}:row));}
 function generate(){if(!generatedAmounts.length||generatedAmounts.length!==generatedDates.length)return;guard.markDirty();setRows(generatedAmounts.map((amount,i)=>draftRow({amount,due:generatedDates[i]})));}
 return <Form title={job.paymentPlan?'Editar programação de pagamento':'Programar pagamento'} submit="Salvar programação" dialogSize="wide" disabled={!editable||!valid} run={async()=>{
   if(!editable||!valid)throw new Error('Confira as parcelas e o total autorizado.');
   guard.markSaving();setSaving(true);
   try{await mutate('jobs/'+job.id,{action:'paymentPlan',expectedRevision:revision,expectedTotal:total,installments:rows.map((r,i)=>({due:r.due,amount:amounts[i]}))});guard.markClean();close();}
   catch(e){guard.markDirty();throw e;}
   finally{setSaving(false);}
 }}>
  <div className="payment-plan-overview"><div><small>OS {key(job.order??job.id)} · Total autorizado</small><strong>{money(total)}</strong></div><div><small>Total programado</small><strong>{money(sum)}</strong></div></div>
  <p className="payment-plan-note">Combine datas e valores com o cliente. O parcelamento não cobra nem registra recebimentos.</p>
  {!editable&&<p className="payment-plan-alert" role="alert">O total ou a programação mudou, ou há proposta pendente. Reabra a ficha.</p>}
  <div className="payment-plan-generator"><h3>Dividir em parcelas mensais</h3><div className="payment-plan-generator-fields"><ChoiceSelect label="Quantidade" value={count} onValueChange={setCount} options={Array.from({length:Math.min(24,total)},(_,i)=>({value:String(i+1),label:String(i+1)+(i===0?' parcela':' parcelas')}))}/><DateTimeField label="Primeiro vencimento" value={first} onValueChange={setFirst}/></div><Button variant="outline" disabled={!editable||!generatedAmounts.length||generatedAmounts.length!==generatedDates.length} onClick={generate}>Preencher parcelas</Button></div>
  <div className="payment-plan-rows">{rows.map((r,i)=><div key={r.id} className="payment-plan-edit-row"><strong>Parcela {i+1}</strong><DateTimeField label={'Vencimento da parcela '+(i+1)} value={r.due} onValueChange={due=>update(i,{due})} required/><Input className="ds-form-field" fieldClassName="ds-board-field" label={'Valor da parcela '+(i+1)+' (R$)'} value={r.amount} onChange={amount=>update(i,{amount})} inputMode="decimal" maxLength={10} isRequired validationBehavior="native"/><Button variant="ghost" size="icon" aria-label={'Remover parcela '+(i+1)} disabled={rows.length===1||!editable} onClick={()=>{guard.markDirty();setRows(v=>v.filter((_,index)=>index!==i))}}><Trash2 size={17} aria-hidden="true"/></Button></div>)}</div>
  {rows.length<Math.min(24,total)&&<Button variant="outline" disabled={!editable} onClick={()=>{guard.markDirty();setRows(v=>[...v,draftRow()])}}><Plus size={16} aria-hidden="true"/> Adicionar parcela</Button>}
  <div className="payment-plan-difference" role="status">{sum===total?'Soma igual ao total da OS':sum<total?'Faltam '+money(total-sum)+' para completar':'Soma excede o total em '+money(sum-total)}</div>
  {!datesValid&&<small>Informe os vencimentos em ordem cronológica.</small>}
  {amounts.some(n=>!Number.isSafeInteger(n)||n<=0)&&<small>Informe valores positivos em todas as parcelas.</small>}
  {job.paymentPlan&&<p className="payment-plan-note">Ao editar, os recebimentos existentes serão atribuídos às parcelas em ordem de vencimento. O caixa não muda.</p>}
 </Form>;
}

export function PaymentSchedulePanel({job}:{job:Job}){
 const {s,admin,open}=useFlow();
 if(!admin||!activeOrder(job)||approvedTotal(job)<=0)return null;
 const schedule=paymentSchedule(job,s.entries);
 const canEdit=!pendingExtra(job);
 return <section className="card payment-schedule" aria-labelledby="payment-schedule-heading">
  <div className="payment-schedule-header"><div><h2 id="payment-schedule-heading"><CalendarClock size={20} aria-hidden="true"/> Vencimentos combinados</h2><small>Previsão de recebimento, separada do caixa.</small></div><Button variant={job.paymentPlan?'outline':'default'} disabled={!canEdit} onClick={()=>open(<PaymentPlanEditor job={job}/>)}>{job.paymentPlan?'Editar programação':'Programar pagamento'}</Button></div>
  {!canEdit&&<small>Resolva a proposta adicional antes de alterar a programação.</small>}
  {!job.paymentPlan?<p className="payment-plan-note">Nenhum vencimento definido. {schedule.remaining>0?'Em aberto: '+money(schedule.remaining)+'.':''}</p>:<>
    <div className="payment-schedule-summary"><div><small>Programado</small><strong>{money(schedule.scheduledTotal)}</strong></div><div><small>Recebido líquido</small><strong>{money(schedule.received)}</strong></div><div><small>Saldo em aberto</small><strong>{money(schedule.remaining)}</strong></div>{schedule.overdue>0&&<div><small>Vencido</small><strong className="payment-schedule-overdue">{money(schedule.overdue)}</strong></div>}</div>
    {schedule.unscheduled>0&&<p className="payment-plan-alert">{money(schedule.unscheduled)} em aberto sem vencimento definido. Atualize a programação.</p>}
    <div className="payment-schedule-list" role="list">{schedule.rows.map(r=><div role="listitem" key={r.index} className="payment-schedule-row"><div><strong>Parcela {r.index}</strong><small>{day(r.due)}</small></div><div><small>Valor</small><strong>{money(r.amount)}</strong></div><div><small>Em aberto</small><strong>{money(r.remaining)}</strong></div><Chip color={statusColor[r.status]} variant="caption">{statusLabel[r.status]}</Chip></div>)}</div>
    <small>Os recebimentos registrados, descontados os estornos, quitam primeiro os vencimentos mais antigos.</small>
  </>}
 </section>;
}
