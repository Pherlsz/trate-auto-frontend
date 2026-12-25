import {demoPhotoUrl} from './demo/api.ts';
import {lazy,useState} from 'react';
import './job-workflow.css';
import {Button} from '@/components/ui/button';
import {ExecutionChecklist} from '@/components/application/execution-checklist';
import {JobActivity} from '@/components/application/job-activity';
import {RecommendationPanel} from '@/components/application/recommendations';
import {PaymentSchedulePanel} from '@/components/application/payment-plan';
import {CustodyPanel} from '@/components/application/custody';
import {OperationalIssuePanel,OperationalIssueClosingNotice} from '@/components/application/operational-issue';
import {QuoteDecisionDialog,RecordedQuoteDecision,quoteDecisionLabel} from '@/components/application/quote-decision';
import {canRecordQuoteDecision} from '../shared/quote-decision.ts';
import {executionSummary,executionTiming,lacksParts} from '../shared/execution.ts';
import {activeOperationalIssue,operationalIssueLabels} from '../shared/operational-issue.ts';
import {canLinkReturnVisit,returnVisitLabel} from '../shared/return-visit.ts';
import {fuelLevelLabel} from '../shared/fuel-level.ts';
import {maintenanceReturnInfo,latestMaintenanceReading} from '../shared/maintenance-return.ts';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {Share,Plan,Cancel,ProgressDialog,JobNextAction} from '@/components/application/job-actions';
import {laborDurationLabel} from '../shared/shop-settings.ts';
import { DateTimeField } from './components/ui/date-time-field.tsx';
import { vehicleHistory } from '../shared/domain.ts';
import { VehicleArt } from './illustrations.tsx';
import { resolveVisualAsset } from '../shared/visual-reference.ts';
import {
  Plus,
  Link2,
  CalendarDays,
  ClipboardList, Clock3, UserRound, Wallet, CheckCircle2, ChevronRight,
} from 'lucide-react';
import {
  balance,
  activeOrder,
  approvedTotal,
  approved,
  partLines,
  pendingExtra,
  paid,
  checkLabels,
  conditions,
  last,
  money,
  reminderContactLabels,
  nextStage,
  type Job,
} from '../shared/domain.ts';
import {
  Form,
  useFlow,
  Plate,
  fmt,
  Badge,
  Timeline,
  Receipt,
  Print,
  key,
  today,
  day,
} from './ui.tsx';
import { Transaction, Reverse } from './payment-actions.tsx';

import {HistoryList} from '@/components/application/vehicle-identity';
import {prettyPhone} from '@/lib/registry-search';
import { InspectionPanel } from './components/application/inspection-panel';
import { SummaryView } from './components/application/inspection-summary';
import { published, allowedPhase, currentInspection, isCurrent } from '../shared/inspection.ts';
const PaymentReceipt=lazy(()=>import('./components/application/payment-receipt.tsx').then(m=>({default:m.PaymentReceipt})));
const Estimate=lazy(()=>import('./components/application/estimate.tsx').then(m=>({default:m.Estimate})));
type Props = { j: Job };
type ReminderMode='date'|'km'|'either';
const reminderModes=[{value:'date',label:'Por data'},{value:'km',label:'Por quilometragem'},{value:'either',label:'O que acontecer primeiro'}] as const;

function ReminderDialog({j}:Props){
  const {s,mutate,close}=useFlow();
  const initialMode:ReminderMode=j.reminder?.targetKm!==undefined?(j.reminder.date?'either':'km'):'date';
  const initialDate=j.reminder?.date??'';
  const initialKm=j.reminder?.targetKm?.toString()??'';
  const initialDescription=j.reminder?.description??'';
  const [mode,setMode]=useState<ReminderMode>(initialMode),[date,setDate]=useState(initialDate),[km,setKm]=useState(initialKm),[description,setDescription]=useState(initialDescription),[saving,setSaving]=useState(false),[dateEdited,setDateEdited]=useState(false);
  const useDate=mode!=='km',useKm=mode!=='date';
  const reading=latestMaintenanceReading(s.jobs,j.vehicleId,j.clientId);
  const owner=s.vehicles.find(v=>v.id===j.vehicleId)?.clientId;
  const ownerChanged=owner!==j.clientId;
  const dirty=mode!==initialMode||date!==initialDate||km!==initialKm||description!==initialDescription||(dateEdited&&!date);
  const draft=useNavigationDraft({dirty,saving,scope:'dialog'});
  return <Form title="Próxima manutenção" submit="Salvar lembrete" disabled={ownerChanged||saving} run={async()=>{
    if(ownerChanged)throw new Error('O proprietário do veículo mudou.');
    if(useDate&&(!date||date<today()))throw new Error('Escolha uma data a partir de hoje.');
    const targetKm=Number(km);
    if(useKm&&(!/^\d+$/.test(km)||!Number.isSafeInteger(targetKm)||targetKm<Math.max(1,j.km)||targetKm>9999999))throw new Error('Informe uma quilometragem válida, igual ou maior que a registrada nesta OS.');
    draft.markSaving();setSaving(true);
    try{
      await mutate('jobs/'+j.id,{action:'reminder',expectedRevision:j.reminder?.revision??0,description:description.trim(),...(useDate?{date}:{}),...(useKm?{targetKm}:{})});
      draft.markClean();close();
    }catch(e){if(dirty)draft.markDirty();else draft.markClean();throw e;}
    finally{setSaving(false);}
  }}>
    <ChoiceSelect label="Quando lembrar" options={reminderModes} value={mode} onValueChange={value=>{if(value==='date'||value==='km'||value==='either')setMode(value);}} required disabled={saving}/>
    {useDate&&<DateTimeField label="Data do retorno" value={date} onValueChange={value=>{setDate(value);setDateEdited(true);}} required min={today()} disabled={saving}/>}
    {useKm&&<label>Quilometragem de retorno (km)<input type="number" inputMode="numeric" min={Math.max(1,j.km)} max={9999999} step={1} required value={km} onChange={e=>setKm(e.target.value)} disabled={saving} placeholder="Ex.: 80000"/></label>}
    {reading&&<p className="job-reminder-reading">Última quilometragem registrada: <strong>{reading.km.toLocaleString('pt-BR')} km</strong> · {fmt(reading.created)}</p>}
    {mode==='either'&&<p className="job-reminder-reading">O retorno será sinalizado quando a data ou a quilometragem registrada atingir o limite.</p>}
    <label>Manutenção<input required minLength={2} maxLength={100} value={description} onChange={e=>setDescription(e.target.value)} disabled={saving}/></label>
    <small>Nenhum contato ou agendamento será realizado automaticamente.</small>
    {ownerChanged&&<p className="warn">O proprietário do veículo mudou. Não é possível editar este lembrete histórico.</p>}
  </Form>;
}

function Execution({ j }: Props) {
  const { s, open, mutate, admin } = useFlow();
  const next = nextStage[j.stage];
  const route = 'jobs/' + j.id;
  const due = balance(s.entries, j);
  const timing=executionTiming(j);
  const exitReport=currentInspection(j,'exit');
  const returnedParts=j.cancellation?partLines(j):[];
  const reading=latestMaintenanceReading(s.jobs,j.vehicleId,j.clientId);
  const returnInfo=maintenanceReturnInfo(j,reading,s.vehicles.find(v=>v.id===j.vehicleId)?.clientId,today());
  const alternativeProgress=next&&!pendingExtra(j)&&!lacksParts(j,s.items)&&((j.stage==='approved'&&(!j.assigned||!j.due))||(j.stage==='ready'&&!(exitReport&&isCurrent(j,exitReport)))||(j.stage==='working'&&executionSummary(j).pending>0));
  return (
    <>
      <section id="job-planning" tabIndex={-1} className="card stack job-operations">
        <h2>Planejamento</h2>
        {pendingExtra(j) && (
          <p className="warn">Mudança de etapa indisponível enquanto o adicional estiver pendente.</p>
        )}
        {j.cancellation && (
          <>
            <p>
              OS cancelada em {fmt(j.cancellation.at)} · {j.cancellation.reason}
            </p>
            {admin && (
              <small>
                Custos retidos · peças {money(j.cancellation.partsCost)} · mão de obra{' '}
                {money(j.cancellation.laborCost)}
              </small>
            )}
            {j.cancellation.returns.map((qty, i) => (
              <small key={i}>
                {returnedParts[i].name} · {qty} de {returnedParts[i].qty} devolvidas
              </small>
            ))}
          </>
        )}
        {(timing.recordedPeriods>0||timing.estimatedLines>0)&&<dl className="job-timing">
          {timing.recordedPeriods>0&&<div><dt>Tempo corrido em execução</dt><dd>{laborDurationLabel(timing.elapsedMinutes)||'Menos de 1 min'}</dd><small>Não representa horas faturadas.</small></div>}
          {timing.estimatedLines>0&&<div><dt>Tempo informado no orçamento</dt><dd>{laborDurationLabel(timing.estimatedMinutes)}</dd><small>{timing.estimatedLines} serviços com tempo calculado.</small></div>}
        </dl>}
        <div className="between">
          <div>
            <b>{s.users.find((u) => u.id === j.assigned)?.name ?? 'Sem responsável'}</b>
            <small>
              {j.delivered
                ? 'Entregue em ' + fmt(j.delivered)
                : j.due
                  ? 'Previsão ' + fmt(j.due)
                  : 'Sem previsão'}
            </small>
          </div>
          {next && (
            <Button variant="outline" onClick={() => open(<Plan j={j} />)}>
              <CalendarDays />
              Planejar
            </Button>
          )}
        </div>
        {alternativeProgress && next && (
          <Button variant="outline" onClick={() => open(<ProgressDialog j={j} target={next}/>)}>
            {next === 'working' ? 'Iniciar sem planejamento' : next === 'delivered' ? 'Entregar sem vistoria' : 'Concluir mesmo com itens pendentes'}
          </Button>
        )}
        {next && admin && <Button variant="outline" onClick={() => open(<Cancel j={j} />)}>Cancelar OS</Button>}
        {j.warranty&&<p>Garantia até {day(j.warranty)}</p>}
        {j.reminder&&<div className="job-reminder">
          <strong>{j.reminder.done?'Retorno concluído':'Lembrete de retorno'}</strong>
          <p>{j.reminder.description}</p>
          <small>{[returnInfo.date?'Data: '+day(returnInfo.date):undefined,returnInfo.targetKm!==undefined?'Quilometragem: '+returnInfo.targetKm.toLocaleString('pt-BR')+' km':undefined].filter(Boolean).join(' · ')}</small>
          {returnInfo.date&&returnInfo.targetKm!==undefined&&<small>O que acontecer primeiro.</small>}
          {returnInfo.targetKm!==undefined&&returnInfo.reading&&<small>Última leitura registrada: {returnInfo.reading.km.toLocaleString('pt-BR')} km · {fmt(returnInfo.reading.created)}</small>}
          {returnInfo.ownerChanged?<p className="warn">Proprietário alterado. Lembrete histórico.</p>:!j.reminder.done&&returnInfo.due&&<p className="warn">{[returnInfo.dateLate?'Data vencida':returnInfo.dateDue?'Data atingida':undefined,returnInfo.kmReached?'Quilometragem atingida':undefined].filter(Boolean).join(' · ')||'Retorno a acompanhar'}</p>}
          {j.reminder.contact&&<small>Contato: {reminderContactLabels[j.reminder.contact.method]} · {fmt(j.reminder.contact.at)}</small>}
        </div>}
        {admin&&j.stage==='delivered'&&<>
          {j.reminder&&!j.reminder.done&&<Form secondary submit="Concluir lembrete" run={()=>mutate(route,{action:'completeReminder',expectedRevision:j.reminder?.revision??0})}/>}
          {!returnInfo.ownerChanged&&<Button variant="outline" onClick={()=>open(<ReminderDialog j={j}/>)}>{j.reminder&&!j.reminder.done?'Editar lembrete':'Agendar manutenção'}</Button>}
        </>}
      </section>
      {admin && (
        <section id="job-payment" tabIndex={-1} className="card stack job-payment">
          <h2>Pagamentos</h2>
          <div className="between">
            <span>Recebido</span>
            <b>{money(paid(s.entries, j))}</b>
          </div>
          {s.entries
            .filter((e) => e.jobId === j.id)
            .map((e) => (
              <div className="between sub" key={e.id}>
                <small>
                  {fmt(e.created)} · {key(e.id)} · {e.by} · {e.description} · {money(e.amount)}
                  {e.reversalOf && ' · Estorno de ' + key(e.reversalOf) + ' · ' + e.reason}
                  {e.duplicateOf && ' · Nova parcela conferida com ' + key(e.duplicateOf)}
                </small>
                {!e.reversalOf&&e.amount>0&&<div className="row">
                  <Button variant="outline" onClick={()=>open(<PaymentReceipt entryId={e.id}/>)}>Comprovante</Button>
                  {activeOrder(j)&&!s.entries.some(r=>r.reversalOf===e.id)&&<Button variant="ghost" onClick={()=>open(<Reverse entry={e}/>)}>Estornar</Button>}
                </div>}
              </div>
            ))}
          {due > 0 ? (
            <>
              <div className="job-balance">
                <span>Em aberto</span>
                <strong>{money(due)}</strong>
              </div>
              <Button onClick={() => open(<Transaction j={j} />)}>Receber pagamento</Button>
            </>
          ) : (
            <b className="positive">{j.cancellation ? 'Cancelada · sem cobrança' : 'Quitado'}</b>
          )}
        </section>
      )}
      {admin&&<PaymentSchedulePanel job={j}/>}
    </>
  );
}
function JobStageTrack({job}:{job:Job}){
 const stages=['Entrada','Orçamento','Aprovação','Execução','Retirada','Entrega'];
 const active=({intake:0,waiting:1,refused:1,approved:2,working:3,ready:4,delivered:5} as Record<string,number>)[job.stage]??0;
 const track=<ol className="job-stage-track" aria-label="Etapas do atendimento">{stages.map((label,i)=><li key={label} data-state={i<active||job.stage==='delivered'?'done':i===active?'current':'future'} aria-current={i===active?'step':undefined}><span className="job-stage-dot">{i<active||job.stage==='delivered'?<CheckCircle2 aria-hidden size={14}/>:i+1}</span><span>{label}</span></li>)}</ol>;
 return <div className="job-stages no-print">{track}<details className="job-stage-compact"><summary><span>Etapa {active+1} de {stages.length}</span><b>{stages[active]}</b></summary>{track}</details></div>;
}
export function Detail({ j }: Props) {
  const { s, admin, open, mutate, close } = useFlow();
  const q = last(j),
    client = s.clients.find((c) => c.id === j.clientId)!,
    route = 'jobs/' + j.id;
  const priorVisits=vehicleHistory(s.jobs,j.vehicleId).filter(v=>v.id!==j.id&&v.created<=j.created);
  const visualAsset=resolveVisualAsset(j.visualGroupId,s.visualReference);
  const phase=allowedPhase(j);
  const report=phase&&currentInspection(j,phase);
  const hasInspection=!!(report&&isCurrent(j,report));
  const {pending,total}=executionSummary(j);
  const extraPending=pendingExtra(j);
  const openIssue=activeOperationalIssue(j);
  const sourceCandidate=j.returnVisit&&s.jobs.find(v=>v.id===j.returnVisit?.sourceJobId);
  const returnSource=sourceCandidate?.id!==j.id&&canLinkReturnVisit(sourceCandidate,j.vehicleId,j.clientId)?sourceCandidate:undefined;
  const returnVisits=s.jobs.filter(v=>v.id!==j.id&&v.returnVisit?.sourceJobId===j.id&&canLinkReturnVisit(j,v.vehicleId,v.clientId)).sort((a,b)=>b.created.localeCompare(a.created));
  const authorizedTotal=j.order||extraPending?approvedTotal(j):0;
  const nextMessage=extraPending?({approved:'Adicional pendente. Não inicie a execução até que o cliente responda ou a gestão retire o adicional.',working:'Continue apenas os itens já autorizados; não execute o adicional. Conclusão e entrega dependem da resposta do cliente ou da retirada do adicional.',ready:'Veículo pronto, mas o adicional ainda está pendente. Não entregue até a resposta do cliente ou a retirada do adicional.'} as Record<string,string>)[j.stage]??'Adicional aguarda resposta do cliente.':({
    intake:hasInspection?(admin?'Inspeção registrada. Prepare o orçamento para enviar ao cliente.':'Inspeção registrada. Aguarde a gestão preparar o orçamento.'):(admin?'Registre a inspeção de entrada e prepare o orçamento.':'Confira a entrada do veículo e registre o diagnóstico.'),
    waiting:'Confira a proposta e abra o portal simulado para testar a aprovação.',
    refused:admin?'Confira a recusa do cliente e ajuste o orçamento, se necessário.':'Aguarde a gestão revisar o orçamento recusado.',
    approved:openIssue&&j.assigned&&j.due&&!lacksParts(j,s.items)?'Conferir pendência: '+operationalIssueLabels[openIssue.category]+'. Confirme se faz sentido iniciar a execução.':'Confira as peças e defina responsável e prazo.',
    working:pending?pending+' '+(pending===1?'item pendente':'itens pendentes')+' na OS.':'Todos os itens foram conferidos.',
    ready:hasInspection?'Inspeção de saída registrada. Confira a situação do pagamento antes da entrega.':'Registre a inspeção de saída e confira a situação do pagamento antes da entrega.',
    delivered:'Veículo entregue. Consulte a garantia e o histórico do atendimento.',
    closed:'Atendimento encerrado sem serviço.',
    cancelled:'Ordem cancelada. Consulte os registros do atendimento.',
  } as Record<string,string>)[j.stage];
  return (
    <>
      <section className="job-dossier" aria-label="Identificação do atendimento">
        <div className="job-dossier-top">
          <div className="job-dossier-identity">
            <div className="job-dossier-eyebrow"><span className="job-print-shop">{s.shop}</span><span>{j.order?'OS '+key(j.order):'Ficha '+key(j.id)}</span><Badge stage={j.stage}/></div>
            <h1>{j.model}</h1>
            <div className="job-dossier-plate"><Plate value={j.plate} plateStyle={j.plateStyle}/><span>{j.year??''}{j.color?' · '+j.color:''}</span></div>
          </div>
          {(visualAsset||j.bodyType)&&<figure className="job-dossier-visual"><VehicleArt model={j.model} color={j.color} bodyType={j.bodyType} visualAsset={visualAsset} className="job-dossier-art" width={264} height={142} sizes="(max-width:360px) 90px, (max-width:600px) 120px, 264px"/><figcaption>Ilustração de referência</figcaption></figure>}
        </div>
        <dl className="job-dossier-facts">
          <div><dt><UserRound aria-hidden/>Cliente</dt><dd>{client.name}<small className="no-print">{prettyPhone(client.phone)}</small></dd></div>
          <div><dt><ClipboardList aria-hidden/>Quilometragem</dt><dd>{j.km.toLocaleString('pt-BR')} km</dd></div>
          <div><dt><Clock3 aria-hidden/>Entrada</dt><dd>{fmt(j.created)}{j.fuelLevel&&<small>Combustível na entrada: {fuelLevelLabel(j.fuelLevel)}</small>}</dd></div>
          {admin&&j.order&&<div><dt><Wallet aria-hidden/>Total da OS</dt><dd>{money(authorizedTotal)}</dd></div>}
        </dl>
        {returnSource&&j.returnVisit&&<div className="job-return-context no-print">
          <div><strong>Vínculo: {returnVisitLabel(j.returnVisit.kind)}</strong><small>Atendimento anterior{returnSource.delivered?' · Entregue em '+fmt(returnSource.delivered):''}</small></div>
          <a href={'#ficha/'+returnSource.id}>Abrir OS {key(returnSource.order!)} <ChevronRight aria-hidden size={16}/></a>
        </div>}
        {!['closed','cancelled'].includes(j.stage)&&<JobStageTrack job={j}/>}
        {nextMessage&&<div className="job-dossier-next no-print"><div><strong>{['delivered','closed','cancelled'].includes(j.stage)?'Situação atual':'Próxima ação'}</strong><p>{nextMessage}</p></div><div className="job-next-actions"><JobNextAction j={j} detail className="job-next-action"/>{admin&&extraPending&&j.stage==='working'&&total>0&&<Button variant="outline" onClick={()=>{const target=document.getElementById('execution-title');target?.scrollIntoView({block:'start'});target?.focus({preventScroll:true});}}>Conferir itens autorizados</Button>}</div></div>}
        <OperationalIssuePanel job={j}/>
      </section>
      <nav className="job-section-nav no-print" aria-label="Seções da ficha">
        {j.order&&<small className="job-section-hint" aria-hidden>Deslize para ver mais seções</small>}
        <div className="job-section-links">
          {([...(j.stage==='working'&&j.order&&total?[['execution-title','Itens']]:[]),['job-inspection','Vistoria'],...(j.stage!=='working'&&j.order&&total?[['execution-title','Itens']]:[]),['job-entry','Entrada'],['job-quote','Orçamento'],...(j.order?[['job-planning','Planejamento']]:[]),...(j.order&&admin?[['job-payment','Pagamentos']]:[]),['job-activity','Atividade']] as [string,string][]).map(([id,label])=><Button key={id} variant="outline" onClick={()=>{const target=document.getElementById(id);target?.scrollIntoView({block:'start'});target?.focus({preventScroll:true});}}>{label}</Button>)}
        </div>
      </nav>
      <div className="split job-detail-split">
        <div className="stack">
          {j.stage==='working'&&<ExecutionChecklist job={j}/>}
          <div id="job-inspection" tabIndex={-1}><InspectionPanel j={j} /></div>
          {j.stage!=='working'&&j.order&&<ExecutionChecklist job={j}/>}
          <RecommendationPanel job={j}/>
          {returnVisits.length>0&&<section className="card stack job-return-visits no-print" aria-labelledby="job-return-title">
            <h2 id="job-return-title">Atendimentos de retorno</h2>
            <ul>{returnVisits.map(v=><li key={v.id}><a href={'#ficha/'+v.id}><span><strong>{returnVisitLabel(v.returnVisit!.kind)}</strong><small>{fmt(v.created)} · {v.order?'OS '+key(v.order):'Ficha '+key(v.id)}</small></span><Badge stage={v.stage}/><ChevronRight aria-hidden size={17}/></a></li>)}</ul>
          </section>}
          <section id="job-entry" tabIndex={-1} className="card stack no-print">
            <h2>Entrada</h2>
            <p>{j.reason}</p>
            <CustodyPanel job={j}/>
            {priorVisits[0]&&<div className="crm-summary"><small>Leitura registrada na visita anterior</small><b>{priorVisits[0].km.toLocaleString('pt-BR')} km · {fmt(priorVisits[0].created)}</b><details><summary>Atendimentos anteriores ({priorVisits.length})</summary><HistoryList jobs={priorVisits}/></details></div>}
            <details open={!!j.issue || !!j.photos.length}>
              <summary>Checklist · {j.photos.length} foto(s)</summary>
              {j.checks.map((v, i) => (
                <div className="between sub" key={i}>
                  {checkLabels[i]}
                  <b className={v === 2 ? 'late' : ''}>{conditions[v]}</b>
                </div>
              ))}
              {j.issue && <p className="warn">{j.issue}</p>}
              <div className="row">
                {j.photos.map(id=>{const source=demoPhotoUrl(id);return source?<img key={id} width="92" height="78" alt="Inspeção de entrada" src={source}/>:<small key={id}>Foto não disponível nesta demonstração.</small>;})}
              </div>
            </details>
          </section>
          <section id="job-quote" tabIndex={-1} className="card stack">
            <div className="between">
              <h2 className="quote-only">
                {q?.additional ? 'Adicional' : 'Orçamento'} {q && 'v' + q.version}
              </h2>
              {q &&
                (j.order ? (
                  <div className="row no-print">
                    <Print mode="quote" />
                    <Print mode="order" />
                  </div>
                ) : (
                  <Print />
                ))}
            </div>
            {q ? (
              <>
                <div className="quote-only">
                  <small>
                    {fmt(q.created)}
                    {q.withdrawn && ' · Retirado em ' + fmt(q.withdrawn)}
                    {q.decision &&
                      ' · ' +
                        quoteDecisionLabel(q) +
                        ' em ' +
                        fmt(q.decided!)}
                  </small>
                  <Receipt quote={q} />
                </div>
                <RecordedQuoteDecision quote={q}/>
                {j.order && (
                  <div className="between sub">
                    <b>
                      {j.cancellation
                        ? 'Total autorizado antes do cancelamento'
                        : 'Total autorizado na OS'}
                    </b>
                    <strong>{money(authorizedTotal)}</strong>
                  </div>
                )}
                {extraPending && (
                  <p className="warn">
                    Adicional pendente. Com aceite, a OS passará para {money(authorizedTotal + q.total)}
                    .
                  </p>
                )}
                {j.order && (
                  <div className="print-only">
                    <h2>Ordem de serviço {key(j.order)}</h2>
                    <Badge stage={j.stage} />
                    {approved(j).map((v) => (
                      <div key={v.version}>
                        <h3>
                          {v.additional ? 'Adicional' : 'Orçamento'} v{v.version} · {quoteDecisionLabel(v).toLocaleLowerCase('pt-BR')} em{' '}
                          {fmt(v.decided!)}
                        </h3>
                        <Receipt quote={v} />
                      </div>
                    ))}
                    <p>
                      {j.due && 'Previsão ' + fmt(j.due)}{' '}
                      {j.delivered && ' · Entregue em ' + fmt(j.delivered)}{' '}
                      {j.warranty && ' · Garantia até ' + day(j.warranty)}
                    </p>
                    <Timeline
                      events={j.history.filter((h) => h.visible).map(({ at, label }) => ({ at, label }))}
                    />
                  </div>
                )}
              </>
            ) : (
              <p>Inclua os serviços e peças para preparar a proposta.</p>
            )}
            <div className="authorized-print">
              {published(j).map((r) => (
                <SummaryView key={r.phase} report={r} />
              ))}
            </div>
            {admin && !['closed', 'cancelled'].includes(j.stage) && (
              <div className="row no-print">
                {activeOrder(j) &&
                  j.stage !== 'delivered' &&
                  (extraPending ? (
                    <Button variant="outline"
                      onClick={() =>
                        open(
                          <Form
                            title="Retirar adicional"
                            submit="Confirmar retirada"
                            run={async () => {
                              await mutate(route, { action: 'withdraw', version: j.quotes.length });
                              close();
                            }}
                          >
                            <p>
                              Apenas a proposta pendente será retirada. O link anterior perderá a
                              validade.
                            </p>
                          </Form>,
                        )
                      }
                    >
                      Retirar adicional
                    </Button>
                  ) : (
                    <Button variant="outline" onClick={() => open(<Estimate j={j} />)}>Propor adicional</Button>
                  ))}
                {!j.order && (
                  <Button variant={q ? 'outline' : 'default'} onClick={() => open(<Estimate j={j} />)}>
                    <Plus />
                    {q ? 'Nova versão' : 'Criar orçamento'}
                  </Button>
                )}
                {q && (
                  <Button
                    variant={j.order ? 'outline' : 'default'}
                    onClick={() => open(<Share j={j} q={q} />)}
                  >
                    <Link2 />
                    Portal simulado
                  </Button>
                )}
                {q&&canRecordQuoteDecision(j,q)&&<Button variant="outline" onClick={()=>open(<QuoteDecisionDialog job={j} quote={q}/>)}>Registrar resposta do cliente</Button>}
                {!!j.expires && j.expires > Date.now() && (
                  <Button variant="outline"
                    onClick={() =>
                      open(
                        <Form
                          title="Revogar portal simulado"
                          destructive
                          submit="Confirmar revogação"
                          run={async () => {
                            await mutate(route, { action: 'revoke' });
                            close();
                          }}
                        >
                          <p>O portal simulado ficará indisponível nesta janela.</p>
                        </Form>,
                      )
                    }
                  >
                    Revogar portal simulado
                  </Button>
                )}
              </div>
            )}
            {j.quotes
              .slice(0, -1)
              .reverse()
              .map((v) => (
                <details className="no-print" key={v.version}>
                  <summary>
                    {v.additional ? 'Adicional' : 'Orçamento'} v{v.version} ·{' '}
                    {fmt(v.decided ?? v.created)} ·{' '}
                    {v.withdrawn
                      ? 'Retirado'
                      : v.decision
                        ? quoteDecisionLabel(v)
                        : 'Substituído'}
                  </summary>
                  <Receipt quote={v} />
                  <RecordedQuoteDecision quote={v}/>
                </details>
              ))}
          </section>
          {admin && !j.order && j.stage !== 'closed' && (
            <Button variant="outline"
              className="no-print"
              onClick={() =>
                open(
                  <Form
                    title="Encerrar sem serviço"
                    submit="Confirmar encerramento"
                    run={async () => {
                      await mutate(route, { action: 'close' });
                      close();
                    }}
                  >
                    <p>O link será invalidado e o veículo sairá do pátio.</p>
                    <OperationalIssueClosingNotice job={j}/>
                  </Form>,
                )
              }
            >
              Encerrar sem serviço
            </Button>
          )}
        </div>
        <aside className="stack no-print">
          {j.order && <Execution j={j} />}
          <div id="job-activity" tabIndex={-1}><JobActivity job={j}/></div>
        </aside>
      </div>
    </>
  );
}

