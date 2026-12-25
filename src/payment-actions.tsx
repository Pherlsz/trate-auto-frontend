import {useRef,useState} from 'react';
import {methods,balance,money,similarPayment,cents,type Job,type Entry} from '../shared/domain.ts';
import {prettyDay} from '../shared/finance-v6.ts';
import {paymentSchedule} from '../shared/payments.ts';
import {isCorrectableExpense} from '../shared/expense-correction.ts';
import {expenseCategories,expenseCategoryLabel,normalizeExpenseCategory,type ExpenseCategory} from '../shared/expense-category.ts';
import {safeSessionGet,safeSessionSet,safeSessionRemove} from '@/lib/browser-storage';
import {ChoiceSelect} from './components/ui/choice-select';
import {Button} from './components/ui/button';
import {Checkbox} from './components/ui/checkbox';
import {useNavigationDraft} from './components/ui/use-navigation-draft';
import {isAmbiguousMutationFailure} from '@/lib/mutation-failure';
import {ApiProblem,Form,useFlow,fmt,key,price,readCash} from './ui.tsx';
import './finance-v6.css';

export function Reverse({ entry }: { entry: Entry }) {
  const { mutate, close } = useFlow();
  return (
    <Form
      title="Estornar pagamento"
      submit="Confirmar estorno"
      destructive
      run={async (d) => {
        await mutate('jobs/' + entry.jobId, { action: 'reverse', entryId: entry.id, reason: d.reason });
        close();
      }}
    >
      <p>
        {money(entry.amount)} · {entry.description} · {fmt(entry.created)} · {key(entry.id)}
      </p>
      <p>
        O valor integral voltará ao saldo em aberto. Para corrigir um valor, lance o pagamento correto em
        seguida.
      </p>
      <label>
        Motivo do estorno
        <textarea required minLength={2} maxLength={1200} name="reason" />
      </label>
      <label>
        <span>
          <input className="tick" required type="checkbox" /> Conferi o caixa e a devolução, se
          aplicável. Este registro não movimenta dinheiro no banco.
        </span>
      </label>
    </Form>
  );
}
/** Internal ledger correction; the original expense remains unchanged. */
export function ExpenseCorrection({entry}:{entry:Entry}){
 const {s,admin,mutate,close}=useFlow(),[id]=useState(()=>crypto.randomUUID());
 const [reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[conflict,setConflict]=useState(false);
 const lock=useRef(false),attempt=useRef<unknown>(undefined),current=s.entries.find(e=>e.id===entry.id);
 const stale=conflict||!isCorrectableExpense(current)||current.amount!==entry.amount||current.description!==entry.description||current.created!==entry.created||normalizeExpenseCategory(current.expenseCategory)!==normalizeExpenseCategory(entry.expenseCategory)||s.entries.some(e=>e.reversalOf===entry.id);
 const fieldsDisabled=saving||uncertain||stale||!admin;
 const valid=admin&&(uncertain?!!attempt.current:!stale&&reason.trim().length>=2&&reason.trim().length<=240&&confirmed);
 const guard=useNavigationDraft({dirty:!!reason||confirmed||uncertain,saving,scope:'dialog'});
 return <Form title="Corrigir despesa" submit={uncertain?'Repetir o mesmo registro':'Confirmar correção'} disabled={!valid||saving}
   run={async()=>{
     if(!valid||lock.current)return;
     lock.current=true;guard.markSaving();setSaving(true);
     try{
       if(!uncertain)attempt.current={entryId:entry.id,id,reason:reason.trim()};
       await mutate('expense-reversals',attempt.current);
       guard.markClean();close();
     }catch(e){
       const ambiguous=isAmbiguousMutationFailure(e);setUncertain(ambiguous);
       if(e instanceof ApiProblem&&e.status===409)setConflict(true);
       if(!ambiguous)attempt.current=undefined;
       guard.markDirty();throw e;
     }finally{lock.current=false;setSaving(false);}
   }}>
   <div className="finance6-correction-original"><div><small>Despesa original</small><strong>{entry.description}</strong><small>{expenseCategoryLabel(entry.expenseCategory)}</small><small>{fmt(entry.created)} · {key(entry.id)}</small></div><strong>{money(entry.amount)}</strong></div>
   <p>O valor integral será lançado como uma correção na data deste registro. A despesa original permanece no histórico.</p>
   <p className="field-tip">Corrige o registro do caixa; não transfere dinheiro nem solicita devolução. Para ajustar um valor, registre a despesa correta em seguida.</p>
   {stale&&!uncertain&&<p className="warn" role="alert">A despesa mudou ou já foi corrigida. Feche e confira a lista atualizada.</p>}
   {uncertain&&<p className="warn" role="alert">Não recebemos a confirmação do servidor. Repita somente este mesmo registro; os dados foram preservados para evitar duplicidade.</p>}
   <label>Motivo da correção<textarea disabled={fieldsDisabled} required minLength={2} maxLength={240} rows={3} value={reason} onChange={e=>{setReason(e.target.value);setConfirmed(false);}} placeholder="Ex.: Despesa lançada em duplicidade"/></label>
   <div className="finance6-correction-confirm"><Checkbox isSelected={confirmed} isDisabled={fieldsDisabled||reason.trim().length<2} onChange={setConfirmed} isRequired>Confirmo que a despesa original deve ser corrigida.</Checkbox></div>
 </Form>;
}

export function Transaction({j}:{j?:Job}){
 return j?<PaymentTransaction j={j}/>:<ExpenseEntry/>;
}

/** Preserve only the operation UUID across an ambiguous response/modal close;
 * do not persist expense description or value in browser storage. */
function ExpenseEntry(){
 const {s,admin,mutate,close}=useFlow(),slot='flow:expense:'+s.me.id;
 const [id,setId]=useState(()=>safeSessionGet(slot)||crypto.randomUUID());
 const [category,setCategory]=useState<ExpenseCategory|'uncategorized'>('uncategorized');
 const [description,setDescription]=useState(''),[value,setValue]=useState(''),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[conflict,setConflict]=useState(false);
 const lock=useRef(false),attempt=useRef<unknown>(undefined),prior=s.entries.find(e=>e.id===id&&isCorrectableExpense(e));
 const dirty=!!description||!!value||category!=='uncategorized',guard=useNavigationDraft({dirty:dirty||uncertain,saving,scope:'dialog',enabled:!prior||uncertain});
 const amount=cents(value),valid=admin&&(uncertain?!!attempt.current:!conflict&&description.trim().length>=2&&description.trim().length<=100&&Number.isSafeInteger(amount)&&amount>0&&amount<=999999999);
 const disabled=saving||uncertain||conflict||!admin;
 if(prior&&!uncertain)return <div className="stack"><h2 id="dialog-title">Despesa já registrada</h2><p>{fmt(prior.created)} · {prior.description} · {expenseCategoryLabel(prior.expenseCategory)} · {money(prior.amount)}. Confira o histórico antes de lançar outra despesa.</p><Button variant="outline" onClick={()=>{safeSessionRemove(slot);setId(crypto.randomUUID());setDescription('');setValue('');setCategory('uncategorized');setConflict(false);attempt.current=undefined;guard.markClean();}}>Registrar outra despesa</Button></div>;
 return <Form title="Registrar despesa" submit={uncertain?'Repetir o mesmo registro':'Salvar despesa'} disabled={!valid||saving}
  run={async()=>{
   if(!valid||lock.current)return;
   lock.current=true;guard.markSaving();setSaving(true);
   try{
    if(!uncertain)attempt.current={id,description:description.trim(),amount,...(category!=='uncategorized'?{expenseCategory:category}:{})};
    safeSessionSet(slot,id);await mutate('post',attempt.current);
    safeSessionRemove(slot);guard.markClean();close();
   }catch(e){
    const ambiguous=isAmbiguousMutationFailure(e);setUncertain(ambiguous);
    if(e instanceof ApiProblem&&e.status===409)setConflict(true);
    if(!ambiguous)attempt.current=undefined;
    guard.markDirty();throw e;
   }finally{lock.current=false;setSaving(false);}
  }}>
   {conflict&&!uncertain&&<p className="warn" role="alert">Não foi possível confirmar este registro. Confira a lista de despesas antes de tentar novamente.</p>}
   {uncertain&&<p className="warn" role="alert">Não recebemos a confirmação do servidor. Repita somente este mesmo registro; os dados foram preservados para evitar duplicidade.</p>}
   <label>Descrição<input value={description} onChange={e=>setDescription(e.target.value)} required minLength={2} maxLength={100} disabled={disabled}/></label>
   <ChoiceSelect label="Categoria da despesa (opcional)" value={category} onValueChange={v=>setCategory(normalizeExpenseCategory(v)??'uncategorized')} disabled={disabled} options={[{value:'uncategorized',label:'Sem categoria'},...expenseCategories.map(value=>({value,label:expenseCategoryLabel(value)}))]}/>
   <label>Valor (R$)<input required inputMode="decimal" maxLength={10} value={value} onChange={e=>setValue(e.target.value)} disabled={disabled}/></label>
   <p className="management-form-note">Registre uma saída efetivamente realizada, não um gasto apenas previsto.{category==='parts-purchase'&&' Este lançamento não altera o estoque nem as compras de peças.'}</p>
 </Form>;
}

function PaymentTransaction({ j }: { j: Job }) {
  const { s, mutate, close } = useFlow();
  const current=s.jobs.find(x=>x.id===j.id)??j;
  const due = balance(s.entries, current);
  const outstanding=current.paymentPlan?paymentSchedule(current,s.entries).rows.find(row=>row.remaining>0):undefined;
  const suggested=outstanding?Math.min(Math.max(0,due),outstanding.remaining):Math.max(0,due);
  const slot = 'flow:payment:' + s.me.id + ':' + j.id;
  const [id, setId] = useState(() => safeSessionGet(slot) || crypto.randomUUID());
  const [value, setValue] = useState(price(suggested));
  const prior = s.entries.find((e) => e.id === id);
  const similar = similarPayment(s.entries, j.id, cents(value));
  if (prior)
    return (
      <div className="stack">
        <h2 id="dialog-title">Pagamento já registrado</h2>
        <p>
          {fmt(prior.created)} · {prior.description} · {money(prior.amount)}. Confira o histórico antes
          de lançar outra parcela.
        </p>
        <Button variant="outline"
          onClick={() => {
            safeSessionRemove(slot);
            setId(crypto.randomUUID());
            setValue(price(suggested));
          }}
        >
          Iniciar outra parcela
        </Button>
      </div>
    );
  return (
    <Form
      title="Receber pagamento"
      submit="Confirmar pagamento"
      run={async (d) => {
        safeSessionSet(slot, id);
        await mutate('post', {
          duplicateOf: d.duplicateOf || undefined,
          id,
          jobId: j.id,
          amount: readCash(d.amount),
          description: d.description,
        });
        safeSessionRemove(slot);
        close();
      }}
    >
      <p>OS {key(j.order!)} · Em aberto {money(due)}</p>
      {outstanding&&<small className="management-form-note">Parcela {outstanding.index} · {prettyDay(outstanding.due)} · saldo {money(outstanding.remaining)}. O valor é sugerido; ajuste ao recebimento real.</small>}
      <ChoiceSelect label="Forma de pagamento" name="description" defaultValue={methods[0]} options={methods.map(m=>({value:m,label:m}))} required/>
      <label>
        Valor (R$)
        <input
          required
          inputMode="decimal"
          maxLength={10}
          name="amount"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <p className="management-form-note">Registre somente dinheiro já recebido. O sistema não realiza cobranças nem movimenta sua conta.</p>
      {similar && (
        <label className="warn" key={similar.id}>
          Possível duplicidade. Já consta {money(similar.amount)} em {fmt(similar.created)} por{' '}
          {similar.description} ({key(similar.id)}).
          <span>
            <input className="tick" type="checkbox" required name="duplicateOf" value={similar.id} />{' '}
            Conferi o caixa e esta é outra parcela.
          </span>
        </label>
      )}
    </Form>
  );
}

