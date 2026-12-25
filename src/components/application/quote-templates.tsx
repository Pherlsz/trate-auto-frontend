import {useId,useRef,useState} from 'react';
import {Archive,ChevronDown,ClipboardList,Plus,RotateCcw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {SearchSelect} from '@/components/ui/search-select';
import {Input} from '@/components/base/input/input';
import {ApiProblem,useFlow} from '@/ui';
import {templateAdditions,type QuoteTemplate,type QuoteTemplateLine} from '../../../shared/quote-templates.ts';
import './quote-templates.css';

type Props={
 selectedLines:readonly {id:string;qty:number}[];
 existingIds?:readonly string[];
 currentCount?:number;
 onApply:(lines:readonly QuoteTemplateLine[])=>void|string|Promise<void|string>;
 disabled?:boolean;
 onBusyChange?:(busy:boolean)=>void;
};
type Panel='use'|'save'|'manage';
type Confirm={id:string;revision:number;active:boolean};

export function QuoteTemplates({selectedLines,existingIds,currentCount,onApply,disabled=false,onBusyChange}:Props){
 const {s,admin,mutate,refresh}=useFlow();
 const templates=(s.quoteTemplates??[]).slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
 const active=templates.filter(t=>t.active);
 const itemById=new Map(s.items.map(item=>[item.id,item]));
 const canSave=selectedLines.length>0&&selectedLines.length<=50&&new Set(selectedLines.map(l=>l.id)).size===selectedLines.length&&selectedLines.every(l=>itemById.has(l.id)&&Number.isInteger(l.qty)&&l.qty>=1&&l.qty<=999);
 const [panel,setPanel]=useState<Panel>();
 const [useIdValue,setUseId]=useState('');
 const [manageId,setManageId]=useState('');
 const [name,setName]=useState('');
 const [confirm,setConfirm]=useState<Confirm>();
 const [feedback,setFeedback]=useState('');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const id=useId();
 const selected=active.find(t=>t.id===useIdValue);
 const managed=templates.find(t=>t.id===manageId);
 const additions=selected?templateAdditions(selected.lines,new Set(existingIds??selectedLines.map(l=>l.id)),new Set(itemById.keys()),currentCount??selectedLines.length):undefined;
 const availableName=name.trim().length>=2&&name.trim().length<=80;
 if(!admin)return null;
 const blocked=disabled||busy;
 function toggle(next:Panel){if(blocked)return;setPanel(old=>old===next?undefined:next);setConfirm(undefined);setFeedback('');setError('');}
 function finish(message:string){setFeedback(message);setError('');setPanel(undefined);setConfirm(undefined);}
 async function run(action:()=>void|Promise<void>){
   if(lock.current||disabled)return;
   lock.current=true;setBusy(true);onBusyChange?.(true);setError('');setFeedback('');
   try{await action();}
   catch(e){
     setError(e instanceof Error?e.message:'Não foi possível concluir a ação.');
     if(e instanceof ApiProblem&&e.status===409){setConfirm(undefined);await refresh().catch(()=>undefined);}
   }finally{lock.current=false;setBusy(false);onBusyChange?.(false);}
 }
 function apply(){if(!selected||!additions?.add.length||additions.limitExceeded)return;
   void run(async()=>{const result=await onApply(selected.lines.map(l=>({...l})));finish(typeof result==='string'&&result?result:'Modelo aplicado. Confira itens, quantidades e valores antes de salvar.');});
 }
 function save(){
   if(!canSave||!availableName)return;
   void run(async()=>{
     await mutate('templates',{action:'save',name:name.trim(),lines:selectedLines.map(l=>({itemId:l.id,qty:l.qty}))});
     setName('');finish('Modelo salvo para reutilização em outros orçamentos.');
   });
 }
 function setActive(){
   if(!confirm||!managed||confirm.id!==managed.id||confirm.revision!==managed.revision||confirm.active===managed.active)return;
   void run(async()=>{
     await mutate('templates',{action:'active',id:confirm.id,expectedRevision:confirm.revision,active:confirm.active});
     finish(confirm.active?'Modelo restaurado. Ele voltou à lista de modelos ativos.':'Modelo arquivado. Orçamentos anteriores não foram alterados.');
   });
 }
 const modelOptions=(list:QuoteTemplate[])=>list.map(t=>({value:t.id,label:t.name,group:t.active?'Ativos':'Arquivados'}));
 const preview=(t:QuoteTemplate)=><div className="quote-template-preview">
   <div><strong>{t.name}</strong><small>{t.lines.length} {t.lines.length===1?'item':'itens'}</small></div>
   <ul>{t.lines.map(l=><li key={l.itemId}><span>{itemById.get(l.itemId)?.name??'Item indisponível no catálogo'}</span><b>{l.qty} ×</b></li>)}</ul>
 </div>;
 return <section className="quote-templates no-print" aria-labelledby={id+'-title'} aria-busy={busy}>
   <header className="quote-template-head">
     <div className="quote-template-title"><ClipboardList size={20} aria-hidden/><div><h3 id={id+'-title'}>Modelos de orçamento</h3><small>{active.length} {active.length===1?'modelo ativo':'modelos ativos'}</small></div></div>
     <div className="quote-template-actions">
       {active.length>0&&<Button variant="outline" disabled={blocked} aria-expanded={panel==='use'} aria-controls={panel==='use'?id+'-use':undefined} onClick={()=>toggle('use')}>Usar modelo <ChevronDown size={15} aria-hidden/></Button>}
       <Button variant="outline" disabled={blocked||!canSave} aria-expanded={panel==='save'} aria-controls={panel==='save'?id+'-save':undefined} onClick={()=>toggle('save')}><Plus size={16} aria-hidden/> Salvar modelo</Button>
       {!!templates.length&&<Button variant="ghost" disabled={blocked} aria-expanded={panel==='manage'} aria-controls={panel==='manage'?id+'-manage':undefined} onClick={()=>toggle('manage')}>Gerenciar</Button>}
     </div>
   </header>
   {feedback&&<p className="quote-template-feedback" role="status">{feedback}</p>}
   {error&&<p className="error quote-template-error" role="alert">{error}</p>}
   {panel==='use'&&<div className="quote-template-panel" id={id+'-use'}>
     {!active.length?<p>Nenhum modelo ativo. Monte um orçamento com itens e use “Salvar modelo” para reutilizar depois.</p>:<>
       <SearchSelect label="Buscar modelo" options={[{value:'',label:'Escolher modelo'},...modelOptions(active)]} value={selected?.id??''} disabled={blocked} onValueChange={value=>{setUseId(value);setError('');setFeedback('');}} placeholder="Digite o nome do modelo"/>
       {selected&&<>{preview(selected)}<p>Novos itens usam o preço atual do catálogo. Os já selecionados mantêm quantidade e preço unitário, sem duplicação. Confira a aplicação das peças no veículo.</p>
         {additions&&<div className="quote-template-apply-impact"><strong>{additions.add.length} {additions.add.length===1?'item será adicionado':'itens serão adicionados'}</strong>{!!additions.duplicate.length&&<small>{additions.duplicate.length} já {additions.duplicate.length===1?'presente permanece inalterado':'presentes permanecem inalterados'}.</small>}{!!additions.missing.length&&<p className="warn">{additions.missing.length} {additions.missing.length===1?'item indisponível ficará de fora':'itens indisponíveis ficarão de fora'}.</p>}{additions.limitExceeded&&<p className="warn">A aplicação excederia 50 itens. Remova itens do orçamento ou escolha outro modelo.</p>}</div>}
         <div className="quote-template-footer"><Button variant="outline" disabled={busy} onClick={()=>toggle('use')}>Cancelar</Button><Button disabled={blocked||!additions?.add.length||additions.limitExceeded} onClick={apply}>{busy?'Aplicando…':'Aplicar modelo'}</Button></div>
       </>}
     </>}
   </div>}
   {panel==='save'&&<div className="quote-template-panel" id={id+'-save'}>
     <p>Salva os itens e quantidades atuais, sem preço, desconto, cliente ou veículo. Os preços atuais serão usados ao aplicar em outro orçamento.</p>
     <div onKeyDown={e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement){e.preventDefault();e.stopPropagation();save();}}}>
       <Input label="Nome do novo modelo" value={name} onChange={setName} maxLength={80} placeholder="Ex.: Revisão básica" isDisabled={blocked}/>
     </div>
     <small>{selectedLines.length} {selectedLines.length===1?'item selecionado':'itens selecionados'}</small>
     {!canSave&&<p className="warn">Confira as quantidades dos itens antes de salvar o modelo.</p>}
     <div className="quote-template-footer"><Button variant="outline" disabled={busy} onClick={()=>toggle('save')}>Cancelar</Button><Button disabled={blocked||!canSave||!availableName} onClick={save}>{busy?'Salvando…':'Salvar novo modelo'}</Button></div>
   </div>}
   {panel==='manage'&&<div className="quote-template-panel" id={id+'-manage'}>
     <SearchSelect label="Buscar modelo para gerenciar" value={managed?.id??''} options={[{value:'',label:'Escolher modelo'},...modelOptions(templates)]} disabled={blocked} onValueChange={value=>{setManageId(value);setConfirm(undefined);setError('');}} placeholder="Digite o nome do modelo"/>
     {managed&&<>{preview(managed)}<p>{managed.active?'Ativo · disponível nos orçamentos.':'Arquivado · não aparece ao aplicar um modelo.'}</p>
       {confirm?<div className="quote-template-confirm">
         <strong>{confirm.active?'Restaurar':'Arquivar'} “{managed.name}”?</strong>
         <p>{confirm.active?'O modelo voltará à seleção de modelos ativos.':'O modelo ficará indisponível para novas aplicações; poderá ser restaurado. Orçamentos existentes não mudam.'}</p>
         {confirm.revision!==managed.revision&&<p className="warn">O modelo foi atualizado. Cancele para conferir a nova versão.</p>}
         <div className="quote-template-footer"><Button variant="outline" disabled={busy} onClick={()=>setConfirm(undefined)}>Voltar</Button><Button variant={confirm.active?'default':'destructive'} disabled={blocked||confirm.revision!==managed.revision} onClick={setActive}>{busy?'Salvando…':confirm.active?'Confirmar restauração':'Confirmar arquivamento'}</Button></div>
       </div>:<Button variant="outline" disabled={blocked} onClick={()=>setConfirm({id:managed.id,revision:managed.revision,active:!managed.active})}>{managed.active?<Archive size={16} aria-hidden/>:<RotateCcw size={16} aria-hidden/>}{managed.active?'Arquivar modelo':'Restaurar modelo'}</Button>}
     </>}
   </div>}
 </section>;
}
