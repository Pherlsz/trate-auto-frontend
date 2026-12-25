import {useEffect,useRef,useState} from 'react';
import {Archive,ArrowLeft,Building2,Mail,Phone,Plus,RotateCcw,Search,UserRound} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {FilterTabs} from '@/components/ui/filter-tabs';
import {EmptyState} from '@/components/ui/empty-state';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {isAmbiguousMutationFailure} from '@/lib/mutation-failure';
import {ApiProblem,Form,SearchBox,useFlow} from '@/ui';
import {matchSearchText,searchWords} from '@/lib/search-text';
import {prettyPhone} from '@/lib/registry-search';
import {supplierNameKey,type Supplier} from '../../../shared/suppliers.ts';
import './supplier-directory.css';

const clean=(value:string)=>value.trim();
const digits=(value:string)=>value.replace(/\D/g,'');
const phoneValid=(value:string)=>!value.trim()||/^[\d ()-]+$/.test(value)&&/^\d{10,11}$/.test(digits(value));
const labelValid=(value:string,min:number,max:number)=>clean(value).length>=min&&clean(value).length<=max;
function SupplierEditor({initial}:{initial?:Supplier}){
 const {s,admin,mutate,close}=useFlow(),[id]=useState(()=>initial?.id??crypto.randomUUID());
 const [name,setName]=useState(initial?.name??''),[contactName,setContact]=useState(initial?.contactName??''),[phone,setPhone]=useState(initial?.phone?prettyPhone(initial.phone):''),[email,setEmail]=useState(initial?.email??'');
 const [saving,setSaving]=useState(false),[conflict,setConflict]=useState(false),[uncertain,setUncertain]=useState(false),attempt=useRef<unknown>(undefined),lock=useRef(false);
 const current=s.suppliers?.find(supplier=>supplier.id===id),stale=conflict||!!initial&&current?.revision!==initial.revision;
 const dirty=name!==(initial?.name??'')||contactName!==(initial?.contactName??'')||digits(phone)!==(initial?.phone??'')||email!==(initial?.email??'');
 const duplicate=labelValid(name,2,150)?s.suppliers?.find(supplier=>supplier.id!==id&&supplierNameKey(supplier.name)===supplierNameKey(name)):undefined;
 const validFields=!duplicate&&labelValid(name,2,150)&&(!clean(contactName)||labelValid(contactName,2,100))&&phoneValid(phone)&&(!clean(email)||clean(email).length<=150&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(email)));
 const valid=admin&&(uncertain?!!attempt.current:!stale&&dirty&&validFields),disabled=saving||uncertain||stale||!admin;
 const guard=useNavigationDraft({dirty:dirty||uncertain,saving,scope:'dialog'});
 return <Form title={initial?'Editar fornecedor':'Novo fornecedor'} submit={uncertain?'Repetir o mesmo registro':'Salvar fornecedor'} disabled={!valid||saving} className="supplier-form"
  run={async()=>{if(!valid||lock.current)return;lock.current=true;guard.markSaving();setSaving(true);try{
    if(!uncertain)attempt.current={action:'save',id,...(initial?{expectedRevision:initial.revision}:{}),name:clean(name),...(clean(contactName)?{contactName:clean(contactName)}:{}),...(digits(phone)?{phone:digits(phone)}:{}),...(clean(email)?{email:clean(email).toLowerCase()}: {})};
    await mutate('suppliers',attempt.current);guard.markClean();close();
  }catch(e){const ambiguous=isAmbiguousMutationFailure(e);setUncertain(ambiguous);if(e instanceof ApiProblem&&e.status===409)setConflict(true);if(!ambiguous)attempt.current=undefined;guard.markDirty();throw e;}finally{lock.current=false;setSaving(false);}}}>
  <p className="field-tip">Cadastro interno. Nenhum contato é enviado ao fornecedor. Alterações no nome não reescrevem pedidos nem contas já registrados.</p>
  {stale&&!uncertain&&<p className="warn" role="alert">O cadastro mudou ou há outro fornecedor com esse nome. Feche e confira a lista antes de editar novamente.</p>}
  {uncertain&&<p className="warn" role="alert">Não recebemos a confirmação. Repita somente o mesmo registro ou confira a lista atualizada.</p>}
  <label>Nome<input required minLength={2} maxLength={150} value={name} disabled={disabled} onChange={e=>setName(e.target.value)} placeholder="Ex.: Distribuidora de peças" aria-invalid={!!duplicate} aria-describedby={duplicate?'supplier-name-duplicate':undefined}/></label>{duplicate&&<p id="supplier-name-duplicate" className="warn" role="status">Já existe um fornecedor com este nome.{duplicate.active?' Confira o cadastro existente.':' Ele está arquivado; reative-o na lista de fornecedores.'}</p>}
  <label>Pessoa de contato (opcional)<input maxLength={100} value={contactName} disabled={disabled} onChange={e=>setContact(e.target.value)}/></label>
  <label>Telefone com DDD (opcional)<input type="tel" inputMode="tel" maxLength={18} value={phone} disabled={disabled} onChange={e=>setPhone(e.target.value)} placeholder="(51) 99999-9999"/></label>
  <label>E-mail (opcional)<input type="email" maxLength={150} value={email} disabled={disabled} onChange={e=>setEmail(e.target.value)} placeholder="contato@fornecedor.com"/></label>
 </Form>;
}
function SupplierActivation({supplier}:{supplier:Supplier}){
 const {s,admin,mutate,close}=useFlow(),[saving,setSaving]=useState(false),[conflict,setConflict]=useState(false),[uncertain,setUncertain]=useState(false),lock=useRef(false);
 const current=s.suppliers?.find(x=>x.id===supplier.id),stale=conflict||current?.revision!==supplier.revision;
 const valid=admin&&(uncertain||!stale);
 const guard=useNavigationDraft({dirty:uncertain,saving,scope:'dialog'});
 return <Form title={supplier.active?'Arquivar fornecedor':'Reativar fornecedor'} submit={uncertain?'Repetir o mesmo registro':supplier.active?'Confirmar arquivamento':'Confirmar reativação'} destructive={supplier.active} disabled={!valid||saving} run={async()=>{if(!valid||lock.current)return;lock.current=true;guard.markSaving();setSaving(true);try{await mutate('suppliers',{action:'active',id:supplier.id,expectedRevision:supplier.revision,active:!supplier.active});guard.markClean();close();}catch(e){setUncertain(isAmbiguousMutationFailure(e));if(e instanceof ApiProblem&&e.status===409)setConflict(true);throw e;}finally{lock.current=false;setSaving(false);}}}>
  <p><strong>{supplier.name}</strong></p><p>{supplier.active?'Este fornecedor deixará de aparecer nas novas compras e contas a pagar. Os registros existentes permanecem intactos. Você pode reativá-lo depois.':'Este fornecedor voltará a aparecer nas seleções de novos registros. Nenhum pedido ou conta será criado.'}</p>
  {stale&&!uncertain&&<p className="warn" role="alert">O cadastro mudou. Feche e confira a lista antes de continuar.</p>}{uncertain&&<p className="warn" role="alert">Não recebemos a confirmação. Repita somente este mesmo registro.</p>}
 </Form>;
}
export function SupplierDirectory({onBack}:{onBack:()=>void}){
 const {s,admin,open}=useFlow(),[query,setQuery]=useState(''),[filter,setFilter]=useState<'active'|'archived'>('active'),[limit,setLimit]=useState(12);
 useEffect(()=>{document.getElementById('supplier-directory-title')?.focus();},[]);
 if(!admin)return null;
 const suppliers=s.suppliers??[],active=suppliers.filter(s=>s.active),archived=suppliers.filter(s=>!s.active),words=searchWords(query);
 const filtered=(filter==='active'?active:archived).filter(supplier=>words.every(word=>matchSearchText(word,supplier.name,supplier.contactName??'',supplier.phone??'',supplier.phone?prettyPhone(supplier.phone):'',supplier.email??''))).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')||a.id.localeCompare(b.id));
 return <section className="supplier-directory" aria-labelledby="supplier-directory-title">
  <Button variant="ghost" className="supplier-back" onClick={onBack}><ArrowLeft aria-hidden size={16}/>Voltar aos pedidos</Button>
  <header className="purchase-head"><div><h2 id="supplier-directory-title" tabIndex={-1}>Fornecedores</h2><p>Cadastro de fornecedores para compras e contas a pagar.</p></div><Button onClick={()=>open(<SupplierEditor/>)}><Plus aria-hidden/>Novo fornecedor</Button></header>
  <div className="supplier-controls"><SearchBox q={query} set={value=>{setQuery(value);setLimit(12);}} placeholder="Buscar fornecedor" ariaLabel="Buscar fornecedores"/><FilterTabs label="Situação dos fornecedores" value={filter} onValueChange={value=>{setFilter(value);setLimit(12)}} items={[{value:'active',label:'Ativos',count:active.length},{value:'archived',label:'Arquivados',count:archived.length}]}/></div>
  <small role="status">{filtered.length} {filtered.length===1?'fornecedor':'fornecedores'}{filtered.length>limit?' · mostrando '+limit:''}</small>
  {filtered.length?<div className="supplier-list">{filtered.slice(0,limit).map(supplier=><article className="supplier-row" key={supplier.id}><div className="supplier-main"><Building2 size={20} aria-hidden/><div><strong>{supplier.name}</strong><small>{supplier.active?'Ativo':'Arquivado'}</small></div></div><div className="supplier-contact">{supplier.contactName&&<span><UserRound aria-hidden size={15}/>{supplier.contactName}</span>}{supplier.phone&&<span><Phone aria-hidden size={15}/>{prettyPhone(supplier.phone)}</span>}{supplier.email&&<span><Mail aria-hidden size={15}/>{supplier.email}</span>}{!supplier.contactName&&!supplier.phone&&!supplier.email&&<small>Sem contato informado</small>}</div><div className="supplier-row-actions"><Button variant="outline" aria-label={'Editar '+supplier.name} onClick={()=>open(<SupplierEditor initial={supplier}/>)}>Editar</Button><Button variant="ghost" aria-label={(supplier.active?'Arquivar ':'Reativar ')+supplier.name} onClick={()=>open(<SupplierActivation supplier={supplier}/>)}>{supplier.active?<Archive aria-hidden size={16}/>:<RotateCcw aria-hidden size={16}/>} {supplier.active?'Arquivar':'Reativar'}</Button></div></article>)}</div>:<EmptyState icon={<Search aria-hidden/>} title={query?'Nenhum fornecedor encontrado':filter==='active'?'Nenhum fornecedor ativo':'Nenhum fornecedor arquivado'} description={query?'Confira o termo da busca.':'Pedidos e contas já registrados não dependem do cadastro atual.'}>{query&&<Button variant="outline" onClick={()=>setQuery('')}>Limpar busca</Button>}</EmptyState>}
  {filtered.length>limit&&<Button variant="outline" onClick={()=>setLimit(x=>x+12)}>Mostrar mais ({filtered.length-limit})</Button>}
 </section>;
}
