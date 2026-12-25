import './job-actions.css';
import {useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {DateTimeField} from '@/components/ui/date-time-field';
import {CustodyFields,custodyPayload} from './custody';
import {OperationalIssueClosingNotice} from './operational-issue';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {confirmLeaveDraft,clearDraftNavigation} from '@/navigation-draft';
import type {CustodyPartyInput} from '../../../shared/custody.ts';
import {Form,ApiProblem,go,useFlow,Plate,day,readCash,today} from '@/ui';
import {balance,partLines,pendingExtra,paid,last,money,nextStage,type Job,type Quote,type Stage} from '../../../shared/domain.ts';
import {allowedPhase,currentInspection,isCurrent} from '../../../shared/inspection.ts';
import {executionSummary,lacksParts} from '../../../shared/execution.ts';
import {activeOperationalIssue,operationalIssueLabels} from '../../../shared/operational-issue.ts';
import {businessLocalDateTime,businessDateTimeToISO} from '../../../shared/business-date.ts';

type Props={j:Job};
export function Share({j,q}:{j:Job;q:Quote}){
  const {mutate,close}=useFlow();
  return <Form title="Portal simulado do cliente" submit="Abrir portal simulado" run={async()=>{
    if(!confirmLeaveDraft())return;
    const r=await mutate<{token:string}>('jobs/'+j.id,{action:'share',version:q.version});
    clearDraftNavigation();close();go('cliente/'+r.token);
  }}>
    <p>{q.additional?'Adicional':'Orçamento'} v{q.version} · {money(q.total)}. Veja os valores, etapas e previsão pelo perfil do cliente.</p>
    <p className="field-tip">O portal funciona nesta janela da demonstração, até reiniciar. Você poderá simular a resposta e voltar à oficina. Nenhuma mensagem ou link externo é enviado.</p>
    <Button variant="outline" type="button" onClick={close}>Cancelar</Button>
  </Form>;
}
export function Plan({ j }: Props) {
  const { s, mutate, close } = useFlow();
  const current = j.due ? new Date(j.due) : new Date(Date.now() + 3 * 3600000);
  return (
    <Form
      title="Planejar execução"
      submit="Salvar planejamento"
      run={async (d) => {
        await mutate('jobs/' + j.id, {
          action: 'plan',
          expectedRevision:j.planRevision??0,
          assigned: d.assigned,
          due: businessDateTimeToISO(d.due),
        });
        close();
      }}
    >
      <ChoiceSelect label="Responsável" required name="assigned" defaultValue={j.assigned??''}
        options={s.users.filter(u=>u.active).map(u=>({value:u.id,label:u.name}))}/>
      <DateTimeField label="Previsão de entrega" name="due" required withTime defaultValue={businessLocalDateTime(current)}/>
      <small>Horário de Brasília.</small>
    </Form>
  );
}
export function Cancel({ j }: Props) {
  const { s, mutate, close } = useFlow();
  const parts = j.stage === 'approved' ? [] : partLines(j);
  if (paid(s.entries, j) > 0 || pendingExtra(j))
    return (
      <div className="stack">
        <h2 id="dialog-title">Cancelamento bloqueado</h2>
        <p>
          {pendingExtra(j)
            ? 'Resolva ou retire o adicional pendente.'
            : 'Concilie o caixa e estorne os pagamentos antes de cancelar.'}
        </p>
      </div>
    );
  return (
    <Form
      title="Cancelar OS"
      destructive
      submit="Confirmar cancelamento"
      run={async (d) => {
        await mutate('jobs/' + j.id, {
          action: 'cancel',
          from: j.stage,
          version: j.quotes.length,
          reason: d.reason,
          returns: parts.map((_, i) => Number(d['part' + i])),
          laborCost: readCash(d.labor || '0'),
        });
        close();
      }}
    >
      <p>
        O link será revogado e a OS sairá da cobrança. Autorizações e lançamentos ficarão no histórico.
      </p>
      <OperationalIssueClosingNotice job={j}/>
      {parts.length > 0 && (
        <p className="warn">
          Informe apenas peças devolvidas fisicamente em condições de uso. As demais ficam como custo do
          cancelamento.
        </p>
      )}
      {parts.map((l, i) => (
        <label key={i}>
          Devolução · {l.name} · v{l.version} (até {l.qty})
          <input type="number" name={'part' + i} required min="0" max={l.qty} />
        </label>
      ))}
      {j.stage !== 'approved' && (
        <label>
          Custo de mão de obra incorrido (R$)
          <input required inputMode="decimal" name="labor" />
        </label>
      )}
      <label>
        Motivo do cancelamento
        <textarea required name="reason" minLength={2} maxLength={1200} />
      </label>
      <label>
        <span>
          <input type="checkbox" required className="tick" /> Conferi o estoque e o caixa. O cancelamento
          é definitivo.
        </span>
      </label>
    </Form>
  );
}
export function ProgressDialog({j,target}:{j:Job;target:Stage}) {
  const {s, admin, mutate, close} = useFlow();
  const current=s.jobs.find(x=>x.id===j.id);
  const due=admin&&target==='delivered'?balance(s.entries,current??j):0;
  const [conflict,setConflict]=useState(false);
  const [custody,setCustody]=useState<CustodyPartyInput>();
  const [saving,setSaving]=useState(false);
  const guard=useNavigationDraft({dirty:target==='delivered'&&!!custody,saving,scope:'dialog'});
  const stale=!current||current.stage!==j.stage||current.quotes.length!==j.quotes.length||nextStage[current.stage]!==target||pendingExtra(current);
  const issue=activeOperationalIssue(current??j);
  const pendingChecks=target==='ready'?executionSummary(current??j).pending:0;
  return <Form disabled={conflict||stale||saving}
    title={target==='working'?'Iniciar execução':target==='ready'?'Concluir execução':'Entregar veículo'}
    submit={target==='working'?(issue?'Iniciar com pendência':'Iniciar serviço'):target==='ready'?'Confirmar conclusão':'Confirmar entrega'}
    run={async d=>{
      if (stale||conflict) throw new Error('Esta etapa não está disponível. Atualize a ficha.');
      guard.markSaving();setSaving(true);
      try {
        await mutate('jobs/'+j.id,{action:'progress',target,warranty:d.warranty,version:j.quotes.length,...(target==='delivered'?{custody:custodyPayload(custody)}:{})});
        guard.markClean();close();
      } catch(error) {
        if(error instanceof ApiProblem&&error.status===409) setConflict(true);
        if(custody)guard.markDirty();else guard.markClean();throw error;
      }finally{setSaving(false);}
    }}
  >
    {(conflict||stale) && <p className="warn">A OS precisa ser conferida novamente. Feche esta confirmação e use a ficha atualizada antes de continuar.</p>}
    <div className="job-confirm-vehicle"><Plate value={j.plate} plateStyle={j.plateStyle}/><strong>{j.model}</strong></div>
    {issue&&target!=='delivered'&&<div className="warn"><strong>Pendência em aberto: {operationalIssueLabels[issue.category]}</strong><p>{issue.description}</p>{issue.followUp&&<p>Acompanhar em {day(issue.followUp)}</p>}<p>{target==='working'?'O início do serviço':'A conclusão da execução'} não resolve esta pendência{issue.category==='customer-part'?' nem confirma o recebimento da peça do cliente':''}.</p></div>}
    {target==='working'? <p>As peças fornecidas pela oficina serão descontadas do estoque. Peças do cliente não alteram o saldo.</p>
    :target==='ready'? <><p>O cliente verá que o veículo está pronto para retirada.</p>{pendingChecks>0&&<p className='warn'>Há {pendingChecks} itens sem apontamento de conclusão. Confirme que o veículo está pronto; os apontamentos não serão preenchidos automaticamente.</p>}</>
    : <>
      <OperationalIssueClosingNotice job={j}/>
      {admin && due > 0 && <p className="warn">Restam {money(due)} em aberto. A entrega mantém o saldo a receber.</p>}
      <CustodyFields direction="released" value={custody} onChange={setCustody} disabled={conflict||stale||saving}/>
      <DateTimeField label="Garantia até" name="warranty" min={today()} required/>
    </>}
  </Form>;
}
/** A single next action in Pátio (both views) and the atendimento header. */
export function JobNextAction({j,detail=false,className='',partsShortage}:Props&{detail?:boolean;className?:string;partsShortage?:boolean}) {
  const {s,admin,open}=useFlow();
  const phase=j.stage==='intake'||j.stage==='ready'?allowedPhase(j):undefined;
  const report=phase&&currentInspection(j,phase);
  const quote=last(j);
  const next=nextStage[j.stage];
  const hasInspection=!!(report&&isCurrent(j,report));
  const pending=pendingExtra(j);
  const shortage=partsShortage??lacksParts(j,s.items);
  let label:string;
  let action:()=>void;
  const ficha=()=>go('ficha/'+j.id);
  const share=()=>{if(quote)open(<Share j={j} q={quote}/>);};
  const focusExecution=()=>{
    const heading=document.getElementById('execution-title');heading?.scrollIntoView({block:'start'});heading?.focus({preventScroll:true});
  };
  if (pending) {
    if(!admin&&j.stage==='working'&&executionSummary(j).total>0){
      label='Conferir itens autorizados';action=detail?focusExecution:ficha;
    }else{
      if(detail&&!admin)return null;
      label=detail?'Link do adicional':'Acompanhar adicional';action=detail?share:ficha;
    }
  } else if (shortage) {
    label='Conferir estoque';action=()=>go('catalogo');
  } else if (phase&&!hasInspection) {
    label=phase==='entry'?'Inspecionar entrada':'Inspecionar saída';action=()=>go('inspecao/'+j.id);
  } else if (j.stage==='intake'||j.stage==='refused') {
    if(detail&&!admin)return null;
    label=admin?(j.stage==='refused'?'Revisar orçamento':'Criar orçamento'):'Ver diagnóstico';
    action=admin?()=>go('orcamento/'+j.id):ficha;
  } else if (j.stage==='waiting') {
    if(detail&&!admin)return null;
    label=admin?'Portal simulado':'Ver proposta';
    action=admin&&(detail||!j.expires||j.expires<Date.now())?share:ficha;
    if(!quote&&detail)return null;
  } else if (j.stage==='approved'&&(!j.assigned||!j.due)) {
    label='Planejar execução';action=()=>open(<Plan j={j}/>);
  } else if (next==='working'&&activeOperationalIssue(j)) {
    label=detail?'Iniciar com pendência':'Conferir pendência';action=detail?()=>open(<ProgressDialog j={j} target={next}/>):ficha;
  } else if (next) {
    if(next==='ready'&&executionSummary(j).pending>0){label='Conferir execução';action=detail?focusExecution:ficha;}
    else {label=next==='working'?'Iniciar execução':next==='ready'?'Marcar como pronto':'Entregar veículo';action=()=>open(<ProgressDialog j={j} target={next}/>);}
  } else {
    if(detail)return null;
    label='Abrir ficha';action=ficha;
  }
  return <Button variant={detail?'default':'ghost'} className={className} onClick={action}>{label}<ArrowRight aria-hidden/></Button>;
}
