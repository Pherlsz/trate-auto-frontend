import {useMemo,useRef,useState} from 'react';
import {Plus,ChevronRight,Undo2,Wallet} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Checkbox} from '@/components/ui/checkbox';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {DateTimeField} from '@/components/ui/date-time-field';
import {FilterTabs} from '@/components/ui/filter-tabs';
import {EmptyState} from '@/components/ui/empty-state';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {safeSessionGet,safeSessionSet,safeSessionRemove} from '@/lib/browser-storage';
import {isAmbiguousMutationFailure} from '@/lib/mutation-failure';
import {ApiProblem,Form,useFlow,fmt,key,price} from '@/ui';
import {ManagementSearch,matchesSearch} from '@/management-search';
import {cents,money,type Entry} from '../../../shared/domain.ts';
import {expenseCategories,expenseCategoryLabel,normalizeExpenseCategory,type ExpenseCategory} from '../../../shared/expense-category.ts';
import {financeToday,prettyDay,shiftFinanceDay,validFinanceDay} from '../../../shared/finance-v6.ts';
import {projectPayable,projectPayables,type Payable,type PayableProjection} from '../../../shared/payables.ts';
import {SupplierField,validSupplierChoice,supplierChoicePayload,type SupplierChoice} from './supplier-field';
import './payables.css';

type PayableAction={kind:'create'}|{kind:'settle'|'cancel';payable:Payable}|{kind:'correct';payable:Payable;entry:Entry};
type PayableFilter='open'|'overdue'|'partial'|'paid'|'cancelled'|'all';
const validText=(value:string,max:number)=>value.trim().length>=2&&value.trim().length<=max;
const validDue=(value:unknown):value is string=>typeof value==='string'&&value>='1900-01-01'&&validFinanceDay(value);
const validRecordedAt=(value:unknown):value is string=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const dueLabel=(value:unknown)=>validDue(value)?prettyDay(value):'Data inválida';
const recordedAtLabel=(value:unknown)=>validRecordedAt(value)?fmt(value):'Data inválida';
const dueSort=(value:unknown)=>validDue(value)?value:'\uFFFF';
const createdSort=(value:unknown)=>validRecordedAt(value)?value:'\uFFFF';
const validAmount=(amount:number)=>Number.isSafeInteger(amount)&&amount>0&&amount<=999999999;
const canSettle=(p:PayableProjection)=>!p.invalid&&p.outstanding>0&&(p.status==='open'||p.status==='partial');
const canCancel=(p:PayableProjection)=>canSettle(p)&&p.paid===0;
function canCorrect(payable:Payable,projection:PayableProjection,entry:Entry){
 return !projection.invalid&&projection.status!=='cancelled'&&entry.payableId===payable.id&&entry.amount>0&&!entry.reversalOf&&
  projection.movements.some(e=>e.id===entry.id&&e.amount===entry.amount&&!e.reversalOf)&&!projection.movements.some(e=>e.reversalOf===entry.id);
}
const titleFor:Record<PayableAction['kind'],string>={create:'Nova conta a pagar',settle:'Registrar baixa',correct:'Corrigir baixa',cancel:'Cancelar conta'};
const submitFor:Record<PayableAction['kind'],string>={create:'Salvar conta a pagar',settle:'Confirmar baixa',correct:'Confirmar correção',cancel:'Cancelar conta'};

/** All four operations have the same confirmed/uncertain/conflict lifecycle.
 * Only create and settle need a browser UUID recovery slot; no financial data is persisted there. */
function PayableActionForm(props:PayableAction){
 const {s,admin,mutate,close}=useFlow(),kind=props.kind;
 const initial=kind==='create'?undefined:props.payable;
 const original=kind==='correct'?props.entry:undefined;
 const current=initial?s.payables?.find(p=>p.id===initial.id):undefined;
 const projection=current?projectPayable(current,s.entries):undefined;
 const [supplier,setSupplier]=useState<SupplierChoice>({mode:'manual',name:''}),[description,setDescription]=useState(''),[category,setCategory]=useState<ExpenseCategory|''>(''),[due,setDue]=useState('');
 const startingAmount=useRef(kind==='settle'&&projection&&!projection.invalid?price(projection.outstanding):'');
 const [amountText,setAmountText]=useState(startingAmount.current),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false);
 const [saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[conflict,setConflict]=useState(false);
 const slot=kind==='create'?'flow:payable:create:'+s.me.id:kind==='settle'&&initial?'flow:payable:settle:'+s.me.id+':'+initial.id:undefined;
 const [id]=useState(()=>slot?safeSessionGet(slot)||crypto.randomUUID():crypto.randomUUID());
 const attempt=useRef<unknown>(undefined),lock=useRef(false);
 const priorPayable=kind==='create'?s.payables?.find(p=>p.id===id&&p.byId===s.me.id):undefined;
 const priorEntry=kind==='settle'?s.entries.find(e=>e.id===id&&e.payableId===initial?.id&&e.amount>0&&!e.reversalOf&&e.byId===s.me.id):undefined;
 const recognized=!!priorPayable||!!priorEntry;
 const amount=cents(amountText);
 const eligible=kind==='create'||!!current&&!!projection&&(kind==='settle'?canSettle(projection):kind==='cancel'?canCancel(projection):!!original&&canCorrect(current,projection,original));
 const stale=conflict||!admin||!eligible||!!initial&&current?.revision!==initial.revision;
 const validCreate=validText(description,100)&&validSupplierChoice(supplier,s.suppliers??[],false)&&validAmount(amount)&&validFinanceDay(due)&&due>='1900-01-01';
 const validData=kind==='create'?validCreate:kind==='settle'?validAmount(amount)&&amount<=(projection?.outstanding??0)&&confirmed:kind==='correct'?validText(reason,240)&&confirmed:validText(reason,240);
 const valid=admin&&!saving&&(uncertain?!!attempt.current:!stale&&validData);
 const fieldsDisabled=saving||uncertain||stale;
 const dirty=supplier.mode!=='manual'||!!supplier.name||!!description||!!category||!!due||amountText!==startingAmount.current||!!reason||confirmed;
 const guard=useNavigationDraft({dirty:dirty||uncertain,saving,scope:'dialog',enabled:!recognized||uncertain});
 // A known committed UUID is never silently replaced. The user acknowledges it, then may explicitly initiate a new operation.
 if(recognized&&!uncertain)return <div className="stack">
  <h2 id="dialog-title">{priorPayable?'Conta já registrada':'Baixa já registrada'}</h2>
  <p>{priorPayable?priorPayable.description+' · '+money(priorPayable.amount)+' · '+dueLabel(priorPayable.due):priorEntry?.description+' · '+money(priorEntry!.amount)+' · '+recordedAtLabel(priorEntry!.created)}</p>
  <p className="field-tip">Confira o registro antes de iniciar outro. Nenhuma nova saída será registrada por este botão.</p>
  <Button variant="outline" onClick={()=>{if(slot)safeSessionRemove(slot);guard.markClean();close();}}>Conferi o registro, fechar</Button>
 </div>;
 function payload(){
  if(kind==='create')return {action:'create',id,...supplierChoicePayload(supplier),description:description.trim(),...(category?{expenseCategory:category}:{}),amount,due};
  const context={payableId:initial!.id,expectedRevision:initial!.revision};
  if(kind==='settle')return {action:'settle',id,...context,amount};
  if(kind==='correct')return {action:'correct',id,...context,entryId:original!.id,reason:reason.trim()};
  return {action:'cancel',...context,reason:reason.trim()};
 }
 return <Form title={titleFor[kind]} submit={uncertain?'Repetir o mesmo registro':submitFor[kind]} destructive={kind==='cancel'} disabled={!valid}
  run={async()=>{
   if(lock.current||!valid)return;
   lock.current=true;guard.markSaving();setSaving(true);
   try{
    if(!uncertain)attempt.current=payload();
    if(slot)safeSessionSet(slot,id);
    await mutate('payables',attempt.current);
    if(slot)safeSessionRemove(slot);
    guard.markClean();close();
   }catch(e){
    const ambiguous=isAmbiguousMutationFailure(e);setUncertain(ambiguous);
    if(e instanceof ApiProblem&&e.status===409)setConflict(true);
    if(!ambiguous)attempt.current=undefined;
    guard.markDirty();throw e;
   }finally{lock.current=false;setSaving(false);}
  }}>
  {stale&&!uncertain&&<p className="warn" role="alert">A conta ou a baixa mudou, ou há registros a conferir. Feche e revise a posição atualizada antes de continuar.</p>}
  {uncertain&&<p className="warn" role="alert">Não recebemos a confirmação do servidor. Repita somente este mesmo registro; os dados foram preservados para evitar duplicidade.</p>}
  {kind==='create'?<>
    <p className="field-tip">Registre um compromisso a pagar. O valor entra na previsão, não no caixa, até você registrar uma baixa.</p>
    <SupplierField value={supplier} onChange={setSupplier} suppliers={s.suppliers??[]} disabled={fieldsDisabled}/>
    <label>Descrição<input value={description} onChange={e=>setDescription(e.target.value)} required minLength={2} maxLength={100} disabled={fieldsDisabled} placeholder="Ex.: Aluguel da oficina"/></label>
    <ChoiceSelect label="Categoria (opcional)" value={category} onValueChange={value=>setCategory(normalizeExpenseCategory(value)??'')} disabled={fieldsDisabled} options={[{value:'',label:'Sem categoria'},...expenseCategories.map(value=>({value,label:expenseCategoryLabel(value)}))]}/>
    <label>Valor (R$)<input value={amountText} onChange={e=>setAmountText(e.target.value)} inputMode="decimal" maxLength={10} required disabled={fieldsDisabled}/></label>
    <DateTimeField label="Vencimento" value={due} onValueChange={setDue} required min="1900-01-01" disabled={fieldsDisabled}/>
    <small className="field-tip">O compromisso não gera pedido, recebimento de estoque nem pagamento automático.</small>
  </>:initial&&<>
    <div className="payable-dialog-summary"><div><small>Conta {key(initial.id)}</small><strong>{initial.description}</strong>{initial.supplier&&<small>{initial.supplier}</small>}<small>{expenseCategoryLabel(initial.expenseCategory)} · vence {dueLabel(initial.due)}</small></div><div><small>{kind==='correct'?'Baixa original':'Saldo em aberto'}</small><strong>{projection?.invalid?'Confira registros':money(kind==='correct'?original!.amount:projection?.outstanding??initial.amount)}</strong></div></div>
    {kind==='settle'?<>
      <p>Registre somente dinheiro já pago. O valor será lançado como saída do caixa de hoje e reduzirá o saldo desta conta.</p>
      <label>Valor pago (R$)<input value={amountText} onChange={e=>{setAmountText(e.target.value);setConfirmed(false);}} inputMode="decimal" maxLength={10} required disabled={fieldsDisabled}/></label>
      <p className="field-tip">Se esta mesma saída já foi lançada no caixa, não a registre novamente. O sistema não realiza pagamentos.</p>
      <Checkbox isSelected={confirmed} isDisabled={fieldsDisabled||!validAmount(amount)} onChange={setConfirmed} isRequired>Confirmo que esse valor já foi pago e ainda não está registrado no caixa.</Checkbox>
    </>:kind==='correct'?<>
      <small>Baixa {key(original!.id)} · {recordedAtLabel(original!.created)} · {original!.by}</small>
      <p>Corrige integralmente a baixa original na data de hoje, reduzindo o valor pago e reabrindo o saldo. Não transfere dinheiro nem solicita devolução.</p>
      <label>Motivo da correção<textarea value={reason} onChange={e=>{setReason(e.target.value);setConfirmed(false);}} required minLength={2} maxLength={240} rows={3} disabled={fieldsDisabled}/></label>
      <Checkbox isSelected={confirmed} isDisabled={fieldsDisabled||!validText(reason,240)} onChange={setConfirmed} isRequired>Confirmo que a baixa original estava incorreta e deve ser corrigida.</Checkbox>
    </>:<>
      <p>Esta conta ficará cancelada no histórico. Nenhum valor será movimentado no caixa. Só é possível cancelar uma conta sem valor líquido pago.</p>
      <label>Motivo do cancelamento<textarea value={reason} onChange={e=>setReason(e.target.value)} required minLength={2} maxLength={240} rows={3} disabled={fieldsDisabled}/></label>
    </>}
  </>}
 </Form>;
}
export function PayableCorrection({payable,entry}:{payable:Payable;entry:Entry}){
 return <PayableActionForm kind="correct" payable={payable} entry={entry}/>;
}
function PayableStatus({payable,projection,today}:{payable:Payable;projection:PayableProjection;today:string}){
 const late=canSettle(projection)&&payable.due<today;
 const label=projection.status==='invalid'?'Conferir registro':projection.status==='cancelled'?'Cancelada':projection.status==='paid'?'Paga':projection.status==='partial'?(late?'Parcial · vencida':'Parcial'):late?'Vencida':'Em aberto';
 return <Badge variant={late||projection.invalid?'destructive':'secondary'}>{label}</Badge>;
}
export function PayableDetails({payableId}:{payableId:string}){
 const {s,admin,open}=useFlow(),payable=admin?s.payables?.find(p=>p.id===payableId):undefined;
 if(!payable)return <div className="stack"><h2 id="dialog-title">Conta indisponível</h2><p>Confira a relação atualizada de contas a pagar.</p></div>;
 const projection=projectPayable(payable,s.entries),movements=[...projection.movements].sort((a,b)=>Date.parse(b.created)-Date.parse(a.created));
 return <div className="stack payable-details">
  <div className="between"><h2 id="dialog-title">Conta a pagar</h2><PayableStatus payable={payable} projection={projection} today={financeToday()}/></div>
  <strong>{payable.description}</strong>
  <small>{payable.supplier||'Fornecedor não informado'} · {expenseCategoryLabel(payable.expenseCategory)} · Vence {dueLabel(payable.due)}</small>
  <small>Registrada em {recordedAtLabel(payable.created)} · {payable.by} · {key(payable.id)}</small>
  {!projection.invalid&&<dl className="payable-detail-totals"><div><dt>Valor da conta</dt><dd>{money(payable.amount)}</dd></div><div><dt>Pago líquido</dt><dd>{money(projection.paid)}</dd></div><div><dt>Saldo em aberto</dt><dd>{money(projection.outstanding)}</dd></div></dl>}
  {projection.invalid>0&&<p className="warn" role="alert">Há registros inconsistentes nesta conta. Nenhuma baixa ou correção será permitida até conferência.</p>}
  {payable.cancellation&&<div className="payable-cancellation"><strong>{projection.invalid?'Cancelamento a conferir':'Conta cancelada'}</strong><small>{recordedAtLabel(payable.cancellation.at)} · {payable.cancellation.by}</small><p>{payable.cancellation.reason}</p></div>}
  <h3>Baixas e correções</h3>
  {movements.length?<ul className="payable-movements">{movements.map(e=><li key={e.id}><div><strong>{e.reversalOf?'Correção de baixa':'Baixa registrada'}</strong><small>{recordedAtLabel(e.created)} · {e.by} · {key(e.id)}</small>{e.reversalOf&&<small>Ref. {key(e.reversalOf)} · {e.reason}</small>}</div><div className="payable-movement-amount"><strong>{e.amount<0?'− ':''}{money(Math.abs(e.amount))}</strong>{canCorrect(payable,projection,e)&&<Button variant="outline" size="sm" aria-label={'Corrigir baixa '+key(e.id)} onClick={()=>open(<PayableCorrection payable={payable} entry={e}/>)}><Undo2 size={15} aria-hidden/>Corrigir baixa</Button>}</div></li>)}</ul>:<p className="field-tip">Nenhuma baixa registrada.</p>}
  <div className="payable-detail-actions">{canCancel(projection)&&<Button variant="outline" onClick={()=>open(<PayableActionForm kind="cancel" payable={payable}/>)}>Cancelar conta</Button>}{canSettle(projection)&&<Button onClick={()=>open(<PayableActionForm kind="settle" payable={payable}/>)}>Registrar baixa</Button>}</div>
 </div>;
}
export function PayablesPanel(){
 const {s,admin,open}=useFlow(),today=financeToday(),next7=shiftFinanceDay(today,7);
 const [query,setQuery]=useState(''),[filter,setFilter]=useState<PayableFilter>('open');
 const rows=useMemo(()=>{
  const payables=s.payables??[],projections=projectPayables(payables,s.entries);
  return payables.map(payable=>({payable,projection:projections.get(payable.id)!})).sort((a,b)=>dueSort(a.payable.due).localeCompare(dueSort(b.payable.due))||createdSort(a.payable.created).localeCompare(createdSort(b.payable.created)));
 },[s.payables,s.entries]);
 if(!admin)return null;
 const openRows=rows.filter(r=>canSettle(r.projection)),overdue=openRows.filter(r=>r.payable.due<today),upcoming=openRows.filter(r=>r.payable.due>=today&&r.payable.due<=next7);
 const sum=(items:typeof rows)=>items.reduce((n,r)=>n+r.projection.outstanding,0);
 const invalid=rows.filter(r=>r.projection.invalid>0).length;
 const statuses=[{value:'open',label:'Em aberto',count:openRows.length+invalid},{value:'overdue',label:'Vencidas',count:overdue.length},{value:'partial',label:'Parciais',count:rows.filter(r=>r.projection.status==='partial').length},{value:'paid',label:'Pagas',count:rows.filter(r=>r.projection.status==='paid').length},{value:'cancelled',label:'Canceladas',count:rows.filter(r=>r.projection.status==='cancelled').length},{value:'all',label:'Todas',count:rows.length}] as const;
 const filtered=rows.filter(({payable:p,projection:r})=>(filter==='all'||filter==='open'&&(canSettle(r)||!!r.invalid)||filter==='overdue'&&canSettle(r)&&p.due<today||r.status===filter)&&matchesSearch(query,p.description,p.supplier,expenseCategoryLabel(p.expenseCategory),p.id));
 return <section className="card finance6-panel payables-panel" aria-labelledby="finance6-payables">
  <div className="payables-heading"><div className="finance6-section-heading"><h2 id="finance6-payables" tabIndex={-1}>Contas a pagar</h2><small>Posição atual · {prettyDay(today)} · não depende do período do caixa</small></div><Button onClick={()=>open(<PayableActionForm kind="create"/>)}><Plus size={18} aria-hidden/>Nova conta</Button></div>
  <div className="payables-totals" aria-label="Resumo dos compromissos atuais">
   <div><small>Saldo em aberto</small><strong>{money(sum(openRows))}</strong></div><div><small>Vencidas</small><strong className={overdue.length?'finance6-negative':undefined}>{money(sum(overdue))}</strong></div><div><small>Vence até 7 dias</small><strong>{money(sum(upcoming))}</strong></div>
  </div>
  <small>Compromissos previstos não movimentam o caixa. Registre a baixa somente após pagar.</small>
  {invalid>0&&<p className="warn" role="status">{invalid} {invalid===1?'conta exige':'contas exigem'} conferência e não {invalid===1?'foi incluída':'foram incluídas'} nos totais. Nenhuma correção automática foi realizada.</p>}
  <FilterTabs<PayableFilter> className="payables-filters" label="Estado das contas a pagar" items={statuses} value={filter} onValueChange={setFilter}/>
  <ManagementSearch label="Buscar contas a pagar" placeholder="Fornecedor ou descrição" value={query} onChange={setQuery}/>
  <small aria-live="polite">{filtered.length} {filtered.length===1?'conta':'contas'}</small>
  {filtered.length?<div className="payables-list">{filtered.map(({payable:p,projection:r})=><article className="payable-row" key={p.id}>
   <div className="payable-row-identity"><PayableStatus payable={p} projection={r} today={today}/><strong>{p.description}</strong><small>{p.supplier||'Fornecedor não informado'} · {expenseCategoryLabel(p.expenseCategory)}</small><small>Vence {dueLabel(p.due)} · {key(p.id)}</small></div>
   <div className="payable-row-values">{r.invalid?<strong>Confira registros</strong>:<><small>Saldo em aberto</small><strong>{money(r.outstanding)}</strong><small>Total {money(p.amount)} · Pago {money(r.paid)}</small></>}</div>
   <div className="payable-row-actions"><Button variant="outline" aria-label={'Ver detalhes da conta '+p.description} onClick={()=>open(<PayableDetails payableId={p.id}/>)}>Ver detalhes <ChevronRight size={16} aria-hidden/></Button>{canSettle(r)&&<Button aria-label={'Registrar baixa da conta '+p.description} onClick={()=>open(<PayableActionForm kind="settle" payable={p}/>)}>Registrar baixa</Button>}</div>
  </article>)}</div>:<EmptyState icon={<Wallet aria-hidden/>} heading="h3" title={rows.length?'Nenhuma conta nesta seleção':'Nenhuma conta a pagar registrada'} description={rows.length?'Ajuste a busca ou os filtros.':'Cadastre uma obrigação para acompanhar o vencimento, sem lançar despesa no caixa.'}>{rows.length?<Button variant="outline" onClick={()=>{setFilter('open');setQuery('')}}>Limpar filtros</Button>:<Button onClick={()=>open(<PayableActionForm kind="create"/>)}>Nova conta</Button>}</EmptyState>}
 </section>;
}
