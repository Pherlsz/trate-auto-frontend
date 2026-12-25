import {useEffect,useRef,useState} from 'react';
import {Plus} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {ApiProblem,useFlow} from '@/ui';
import {safeSessionGet,safeSessionSet,safeSessionRemove} from '@/lib/browser-storage';
import {isAmbiguousMutationFailure} from '@/lib/mutation-failure';
import {cents,type Item,type State} from '../../../shared/domain.ts';

type QuickPayload={id:string;name:string;price:number;cost:number};
/** Inline editor inside the quote form. Every action is type=button and Enter
 * cannot accidentally submit the surrounding quote. Only a request UUID is
 * retained across an uncertain close; no service or financial values stored. */
export function QuickService({disabled,onBusyChange,onSaved,onClose}:{disabled:boolean;onBusyChange:(busy:boolean)=>void;onSaved:(item:Item,stateAtStart:State)=>void;onClose:()=>void}){
 const {s,admin,mutate}=useFlow(),slot='flow:quick-service:'+s.me.id;
 const [recovering,setRecovering]=useState(()=>!!safeSessionGet(slot));
 const [id,setId]=useState(()=>safeSessionGet(slot)||crypto.randomUUID());
 const [name,setName]=useState(''),[priceText,setPrice]=useState(''),[costText,setCost]=useState(''),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[conflict,setConflict]=useState(false),[error,setError]=useState('');
 const lock=useRef(false),attempt=useRef<QuickPayload|undefined>(undefined),nameRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{nameRef.current?.focus();},[]);
 const price=cents(priceText),cost=cents(costText),clean=name.normalize('NFC').trim();
 const fieldsValid=clean.length>=2&&clean.length<=100&&Number.isSafeInteger(price)&&price>0&&price<=999999999&&costText.trim()!==''&&Number.isSafeInteger(cost)&&cost>=0&&cost<=999999999;
 const valid=admin&&!busy&&(uncertain?!!attempt.current:!disabled&&!conflict&&fieldsValid);
 const locked=busy||uncertain||conflict||disabled||!admin;
 function startNew(){safeSessionRemove(slot);setId(crypto.randomUUID());setRecovering(false);setUncertain(false);setConflict(false);setName('');setPrice('');setCost('');setError('');attempt.current=undefined;}
 async function submit(){
  if(!valid||lock.current)return;
  lock.current=true;setBusy(true);onBusyChange(true);setError('');
  const stateAtStart=s;
  try{
   if(!uncertain)attempt.current={id,name:clean,price,cost};
   const payload=attempt.current!;
   safeSessionSet(slot,payload.id);
   const item=await mutate<Item>('quick-service',payload);
   if(!item||typeof item.id!=='string'||item.kind!=='service'||item.stock!==0||item.revision!==0||item.name!==payload.name||item.price!==payload.price||item.cost!==payload.cost)throw new ApiProblem('O cadastro retornou dados diferentes. Confira antes de repetir.',502);
   safeSessionRemove(slot);onSaved(item,stateAtStart);
  }catch(e){
   const ambiguous=isAmbiguousMutationFailure(e);setUncertain(ambiguous);
   if(e instanceof ApiProblem&&e.status===409)setConflict(true);
   if(!ambiguous){
    attempt.current=undefined;
    // A first definitively rejected request never created an item. Keep the
    // UUID if any earlier attempt might already have committed.
    if(!recovering&&!uncertain&&e instanceof ApiProblem&&e.status>=400&&e.status<500&&e.status!==409&&e.status!==408&&e.status!==429)safeSessionRemove(slot);
    else if(uncertain)setRecovering(true);
   }
   setError(e instanceof Error?e.message:'Não foi possível cadastrar o serviço.');
  }finally{lock.current=false;setBusy(false);onBusyChange(false);}
 }
 return <section className="estimate-quick-service" aria-labelledby="quick-service-title" aria-busy={busy} onKeyDown={e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement){e.preventDefault();e.stopPropagation();}}}>
  <h4 id="quick-service-title">Cadastrar serviço</h4><p>Salva o serviço no catálogo e o inclui no rascunho. O orçamento ainda não será enviado.</p>
  {recovering&&!uncertain&&<p className="warn" role="status">Há uma tentativa sem confirmação. Confira o catálogo antes de iniciar outra. Para repetir, informe exatamente os mesmos dados.</p>}
  {uncertain&&<p className="warn" role="alert">Não recebemos a confirmação. Repita somente o mesmo cadastro; os dados foram preservados para evitar duplicidade.</p>}
  {conflict&&!uncertain&&<p className="warn" role="alert">Confira se o serviço já está no catálogo antes de iniciar outro cadastro.</p>}
  {error&&<p className="error" role="alert">{error}</p>}
  <label>Nome do serviço<input ref={nameRef} value={name} maxLength={100} disabled={locked} aria-required="true" onChange={e=>setName(e.target.value)} placeholder="Ex.: Montagem de acessórios"/></label>
  <div className="estimate-quick-fields"><label>Preço de venda (R$)<input value={priceText} maxLength={10} disabled={locked} inputMode="decimal" aria-required="true" onChange={e=>setPrice(e.target.value)} placeholder="Ex.: 120,00"/></label><label>Custo interno (R$)<input value={costText} maxLength={10} disabled={locked} inputMode="decimal" aria-required="true" onChange={e=>setCost(e.target.value)} placeholder="Ex.: 0,00"/></label></div>
  <small>Informe o custo real, inclusive zero.</small>
  {(recovering||conflict)&&!busy&&!uncertain&&<Button variant="ghost" onClick={startNew}>Conferi o catálogo, iniciar outro cadastro</Button>}
  <div className="estimate-quick-actions"><Button variant="outline" disabled={busy} onClick={onClose}>{uncertain||recovering?'Fechar e conferir catálogo':'Cancelar'}</Button><Button disabled={!valid} onClick={()=>void submit()}><Plus aria-hidden size={16}/>{busy?'Cadastrando…':uncertain?'Repetir o mesmo cadastro':'Cadastrar e incluir'}</Button></div>
 </section>;
}
