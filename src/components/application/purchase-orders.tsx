import {useMemo,useRef,useState} from 'react';
import {Truck,Plus,PackageCheck,ClipboardList,CalendarClock,Search,Building2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {SearchSelect} from '@/components/ui/search-select';
import {DateTimeField} from '@/components/ui/date-time-field';
import {FilterTabs} from '@/components/ui/filter-tabs';
import {EmptyState} from '@/components/ui/empty-state';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {isAmbiguousMutationFailure} from '@/lib/mutation-failure';
import {ApiProblem,Form,SearchBox,day,fmt,key,today,useFlow} from '@/ui';
import {matchSearchText as match} from '@/lib/search-text';
import type {Item} from '../../../shared/domain.ts';
import {validSupplierSnapshot} from '../../../shared/suppliers.ts';
import {isOpenPurchaseOrder as isPending,purchaseOrderRemaining as remaining,purchaseOrderStatusLabels as labels,purchaseOrderIncomingByItem,type PurchaseOrder} from '../../../shared/purchase-orders.ts';
import {SupplierDirectory} from './supplier-directory';
import {SupplierField,manualSupplier,validSupplierChoice,supplierChoicePayload,type SupplierChoice} from './supplier-field';
import './purchase-orders.css';

const lastEvent=(order:PurchaseOrder)=>order.history.at(-1);
const partsLabel=(item:Item)=>[item.name,item.catalog?.brand,item.catalog?.manufacturerCode??item.catalog?.localSku].filter(Boolean).join(' · ');
export function PurchaseOrderCreate({item,quantity=1}:{item?:Item;quantity?:number}={}){
 const {s,admin,mutate,close}=useFlow(),[id]=useState(()=>crypto.randomUUID());
 const initialQty=String(Math.max(1,Math.min(999999,quantity)));
 const [itemId,setItem]=useState(item?.id??''),[supplier,setSupplier]=useState<SupplierChoice>(manualSupplier),[qty,setQty]=useState(initialQty),[expectedDate,setExpected]=useState(''),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[conflict,setConflict]=useState(false);
 const parts=s.items.filter(i=>i.kind==='part'),selected=parts.find(i=>i.id===itemId);
 const suggestions=[...new Set([...(selected?.supplierQuotes??[]).map(q=>q.supplier),...(s.purchaseOrders??[]).filter(o=>o.itemId===itemId&&validSupplierSnapshot(o)).map(o=>o.supplier)])].filter(Boolean);
 const suppliers=s.suppliers??[];
 const dirty=itemId!==(item?.id??'')||supplier.mode!=='manual'||!!supplier.name||qty!==initialQty||!!expectedDate;
 const guard=useNavigationDraft({dirty:dirty||uncertain,saving,scope:'dialog'});
 const lock=useRef(false),attempt=useRef<unknown>(undefined);
 const units=Number(qty),valid=admin&&(uncertain?!!attempt.current:!conflict&&!!selected&&validSupplierChoice(supplier,suppliers,true)&&Number.isInteger(units)&&units>=1&&units<=999999&&(!expectedDate||expectedDate>='1900-01-01'));
 const incomingByItem=useMemo(()=>purchaseOrderIncomingByItem(s.purchaseOrders??[]),[s.purchaseOrders]);
 const incoming=selected?incomingByItem.get(selected.id)??0:0;
 return <Form title="Registrar pedido de compra" dialogSize="wide" submit={uncertain?"Repetir o mesmo registro":"Registrar pedido"} className="purchase-form" disabled={!valid||saving}
  run={async()=>{
   if(!valid||lock.current)return;
   lock.current=true;guard.markSaving();setSaving(true);
   try{if(!uncertain)attempt.current={action:'create',id,itemId,...supplierChoicePayload(supplier),quantity:units,...(expectedDate?{expectedDate}:{})};await mutate('purchase-orders',attempt.current);guard.markClean();close();}
   catch(e){const ambiguous=isAmbiguousMutationFailure(e);setUncertain(ambiguous);if(e instanceof ApiProblem&&e.status===409)setConflict(true);if(!ambiguous)attempt.current=undefined;guard.markDirty();throw e;}finally{lock.current=false;setSaving(false);}
  }}>
  <p className="purchase-help">Registre uma encomenda feita fora do sistema. O pedido não é enviado ao fornecedor e não gera despesa.</p>
  {uncertain&&<p className="warn" role="alert">Não recebemos a confirmação do servidor. Repita somente este mesmo registro; os dados foram preservados para evitar duplicidade.</p>}
  {conflict&&!uncertain&&<p className="warn" role="alert">Não foi possível confirmar este pedido. Feche e confira a lista antes de registrar novamente.</p>}
  <SearchSelect disabled={saving||uncertain||conflict||!!item} label="Peça cadastrada" required value={itemId} onValueChange={setItem} options={parts.map(i=>({value:i.id,label:partsLabel(i),keywords:[i.catalog?.manufacturerCode,i.catalog?.localSku,i.catalog?.brand].filter(Boolean).join(' ')}))}/>
  {selected&&<dl className="purchase-form-facts"><div><dt>Saldo físico</dt><dd>{selected.stock} un.</dd></div><div><dt>A caminho</dt><dd>{incoming} un.</dd></div></dl>}
  <SupplierField value={supplier} onChange={setSupplier} suppliers={suppliers} required disabled={saving||uncertain||conflict} suggestions={suggestions}/>
  <label>Quantidade encomendada<input disabled={saving||uncertain||conflict} required type="number" min={1} max={999999} value={qty} onChange={e=>setQty(e.target.value)}/></label>
  <DateTimeField disabled={saving||uncertain||conflict} label="Previsão de chegada (opcional)" value={expectedDate} onValueChange={setExpected} min="1900-01-01"/>
 </Form>;
}

function PurchaseReceive({order}:{order:PurchaseOrder}){
 const {s,admin,mutate,close}=useFlow();
 const [receiptId]=useState(()=>crypto.randomUUID()),[qty,setQty]=useState(String(remaining(order))),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[conflict,setConflict]=useState(false);
 const current=s.purchaseOrders?.find(o=>o.id===order.id),item=s.items.find(i=>i.id===order.itemId),stale=conflict||!current||current.revision!==order.revision||!isPending(current)||!validSupplierSnapshot(current);
 const lock=useRef(false),attempt=useRef<unknown>(undefined);
 const units=Number(qty),valid=admin&&(uncertain?!!attempt.current:!stale&&!!item&&Number.isInteger(units)&&units>=1&&units<=remaining(order)&&item.stock+units<=999999);
 const guard=useNavigationDraft({dirty:uncertain||qty!==String(remaining(order)),saving,scope:'dialog'});
 return <Form title="Registrar recebimento" submit={uncertain?"Repetir o mesmo recebimento":"Confirmar recebimento"} className="purchase-form" disabled={!valid||saving}
  run={async()=>{
   if(!valid||lock.current)return;lock.current=true;guard.markSaving();setSaving(true);
   try{if(!uncertain)attempt.current={action:'receive',id:order.id,expectedRevision:order.revision,receiptId,quantity:units};await mutate('purchase-orders',attempt.current);guard.markClean();close();}
   catch(e){const ambiguous=isAmbiguousMutationFailure(e);setUncertain(ambiguous);if(e instanceof ApiProblem&&e.status===409)setConflict(true);if(!ambiguous)attempt.current=undefined;guard.markDirty();throw e;}finally{lock.current=false;setSaving(false);}
  }}>
  <div className="purchase-form-identity"><strong>{order.itemName??item?.name??'Peça não localizada'}</strong><small>{order.supplier} · Pedido {key(order.id)}</small></div>
  <dl className="purchase-form-facts"><div><dt>Encomendado</dt><dd>{order.quantity} un.</dd></div><div><dt>Já recebido</dt><dd>{order.received} un.</dd></div><div><dt>Restante</dt><dd>{remaining(order)} un.</dd></div></dl>
  {stale&&!uncertain&&<p className="warn" role="alert">O pedido mudou. Feche e confira a situação atual antes de receber.</p>}
  {uncertain&&<p className="warn" role="alert">Não recebemos a confirmação do servidor. Repita somente este mesmo registro; os dados foram preservados para evitar duplicidade.</p>}
  <label>Quantidade que chegou<input disabled={saving||uncertain||stale} required type="number" min={1} max={remaining(order)} value={qty} onChange={e=>setQty(e.target.value)}/></label>
  {valid&&!uncertain&&item&&<p className="purchase-stock-preview" role="status">Saldo físico: <strong>{item.stock} → {item.stock+units} un.</strong>{remaining(order)-units>0?' · Restarão '+(remaining(order)-units)+' un. a caminho.':' · Pedido completo.'}</p>}
  <p className="purchase-help">Confirme apenas peças recebidas fisicamente. O registro acrescenta o saldo ao estoque e mantém o recebimento no histórico; não gera pagamento.</p>
 </Form>;
}
function PurchaseCancel({order}:{order:PurchaseOrder}){
 const {s,admin,mutate,close}=useFlow();
 const [reason,setReason]=useState(''),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false),[conflict,setConflict]=useState(false),lock=useRef(false),attempt=useRef<unknown>(undefined);
 const current=s.purchaseOrders?.find(o=>o.id===order.id),stale=conflict||!current||current.revision!==order.revision||!isPending(current)||!validSupplierSnapshot(current);
 const guard=useNavigationDraft({dirty:!!reason||uncertain,saving,scope:'dialog'});
 const valid=admin&&(uncertain?!!attempt.current:!stale&&reason.trim().length>=2&&reason.trim().length<=300);
 return <Form title="Cancelar restante do pedido" submit={uncertain?"Repetir o mesmo cancelamento":"Confirmar cancelamento"} destructive className="purchase-form" disabled={!valid||saving}
  run={async()=>{
   if(!valid||lock.current)return;lock.current=true;guard.markSaving();setSaving(true);
   try{if(!uncertain)attempt.current={action:'cancel',id:order.id,expectedRevision:order.revision,reason:reason.trim()};await mutate('purchase-orders',attempt.current);guard.markClean();close();}
   catch(e){const ambiguous=isAmbiguousMutationFailure(e);setUncertain(ambiguous);if(e instanceof ApiProblem&&e.status===409)setConflict(true);if(!ambiguous)attempt.current=undefined;guard.markDirty();throw e;}finally{lock.current=false;setSaving(false);}
  }}>
  <p>Cancelar as <strong>{remaining(order)} un. restantes</strong> do pedido {key(order.id)} de {order.supplier}. As {order.received} un. já recebidas continuam registradas no estoque. O fornecedor não será avisado pelo sistema.</p>
  {stale&&!uncertain&&<p className="warn" role="alert">O pedido mudou. Feche e confira a situação atual.</p>}
  {uncertain&&<p className="warn" role="alert">Não recebemos a confirmação do servidor. Repita somente este mesmo registro; os dados foram preservados para evitar duplicidade.</p>}
  <label>Motivo do cancelamento<textarea disabled={saving||uncertain||stale} required minLength={2} maxLength={300} rows={3} value={reason} onChange={e=>setReason(e.target.value)}/></label>
 </Form>;
}

function PurchaseRow({order,item}:{order:PurchaseOrder;item?:Item}){
 const {open}=useFlow(),pending=isPending(order),invalidLink=!validSupplierSnapshot(order),balance=order.status==='cancelled'?order.quantity-order.received:remaining(order);
 return <article className="purchase-row">
  <div className="purchase-row-main">
   <div className="purchase-row-identity"><h3>{order.itemName??item?.name??'Peça não localizada'}</h3><small>{order.supplier} · Pedido {key(order.id)}</small><span className="purchase-status" data-status={order.status}>{labels[order.status]}</span></div>
   <dl className="purchase-row-quantities"><div><dt>Encomendado</dt><dd>{order.quantity} un.</dd></div><div><dt>Recebido</dt><dd>{order.received} un.</dd></div><div><dt>{order.status==='cancelled'?'Cancelado':invalidLink?'Saldo registrado':'A caminho'}</dt><dd>{pending||order.status==='cancelled'?balance:0} un.</dd></div></dl>
   <div className="purchase-row-date"><CalendarClock aria-hidden/><span>{order.expectedDate?'Previsão: '+day(order.expectedDate):'Sem previsão'}{pending&&order.expectedDate&&order.expectedDate<today()&&<small className="purchase-overdue">Previsão vencida</small>}</span></div>
   {pending&&!invalidLink&&<div className="purchase-row-actions"><Button onClick={()=>open(<PurchaseReceive order={order}/>)}><PackageCheck aria-hidden/> Receber</Button><Button variant="ghost" onClick={()=>open(<PurchaseCancel order={order}/>)}>Cancelar restante</Button></div>}
  </div>
  {invalidLink&&<p className="warn" role="status">Vínculo histórico do fornecedor inconsistente. Pedido somente para consulta.{pending?' Saldo não incluído nas unidades a caminho.':''}</p>}
  <details className="purchase-history"><summary>Histórico ({order.history.length})</summary><ul>{order.history.slice().reverse().map((event,index)=><li key={index}><div><strong>{event.action==='created'?'Pedido registrado':event.action==='received'?'Recebimento de '+event.quantity+' un.':'Saldo cancelado'}</strong><small>{fmt(event.at)} · {event.by}</small></div>{event.reason&&<p>{event.reason}</p>}</li>)}</ul></details>
 </article>;
}
type PurchaseFilter='pending'|'received'|'cancelled'|'all';
export function PurchaseOrders({itemId,onClearItem}:{itemId?:string|null;onClearItem:()=>void}){
 const {s,admin,open}=useFlow();
 const [q,setQ]=useState(''),[filter,setFilter]=useState<PurchaseFilter>('pending'),[limit,setLimit]=useState(12),[directory,setDirectory]=useState(false);
 const directoryButton=useRef<HTMLButtonElement>(null);
 const itemsById=useMemo(()=>new Map(s.items.map(i=>[i.id,i])),[s.items]);
 if(!admin)return null;
 if(directory)return <SupplierDirectory onBack={()=>{setDirectory(false);requestAnimationFrame(()=>directoryButton.current?.focus());}}/>;
 const orders=(s.purchaseOrders??[]).filter(o=>!itemId||o.itemId===itemId);
 const pending=orders.filter(isPending),received=orders.filter(o=>o.status==='received'),cancelled=orders.filter(o=>o.status==='cancelled');
 const filtered=(filter==='pending'?pending:filter==='received'?received:filter==='cancelled'?cancelled:orders)
   .filter(o=>{const item=itemsById.get(o.itemId);return match(q,o.supplier,o.itemName??'',item?.name??'',item?.catalog?.brand??'',item?.catalog?.manufacturerCode??'',key(o.id));})
   .sort((a,b)=>Number(!isPending(a))-Number(!isPending(b))||(isPending(a)?(a.expectedDate??'9999').localeCompare(b.expectedDate??'9999'):0)||(lastEvent(b)?.at??'').localeCompare(lastEvent(a)?.at??'')||a.id.localeCompare(b.id));
 const invalidIncoming=pending.filter(o=>!validSupplierSnapshot(o)).length;
 const units=pending.reduce((sum,o)=>sum+(validSupplierSnapshot(o)?remaining(o):0),0);
 const selected=itemId?itemsById.get(itemId):undefined;
 return <section className="purchase-panel" aria-label="Pedidos internos de compra">
  <header className="purchase-head"><div><h2>Pedidos de compra</h2><p>Acompanhe o que foi encomendado, recebido ou cancelado.</p></div><div className="purchase-head-actions"><Button ref={directoryButton} variant="outline" onClick={()=>setDirectory(true)}><Building2 aria-hidden/> Fornecedores</Button><Button disabled={!s.items.some(i=>i.kind==='part')} onClick={()=>open(<PurchaseOrderCreate item={selected}/>)}><Plus aria-hidden/> Novo pedido</Button></div></header>
  <div className="purchase-summary"><div><Truck aria-hidden/><span>Pedidos em aberto</span><strong>{pending.length}</strong></div><div><ClipboardList aria-hidden/><span>Unidades a caminho</span><strong>{units.toLocaleString('pt-BR')}</strong></div></div>
  {invalidIncoming>0&&<p className="warn" role="status">{invalidIncoming} {invalidIncoming===1?'pedido com vínculo histórico inconsistente foi excluído':'pedidos com vínculo histórico inconsistente foram excluídos'} das unidades a caminho. Os registros permanecem visíveis.</p>}
  {itemId&&<div className="purchase-item-filter"><span>Peça: <strong>{selected?.name??'Indisponível'}</strong></span><Button variant="ghost" onClick={onClearItem}>Ver todos os pedidos</Button></div>}
  <div className="purchase-controls"><SearchBox q={q} set={value=>{setQ(value);setLimit(12);}} placeholder="Peça ou fornecedor" ariaLabel="Buscar pedidos por peça ou fornecedor"/>
   <FilterTabs<PurchaseFilter> label="Situação dos pedidos" value={filter} onValueChange={v=>{setFilter(v);setLimit(12);}} items={[{value:'pending',label:'Em aberto',count:pending.length},{value:'received',label:'Recebidos',count:received.length},{value:'cancelled',label:'Cancelados',count:cancelled.length},{value:'all',label:'Todos',count:orders.length}]}/></div>
  {filtered.length?<div className="purchase-list">{filtered.slice(0,limit).map(o=><PurchaseRow key={o.id} order={o} item={itemsById.get(o.itemId)}/>)}</div>:<EmptyState className="purchase-empty" icon={<Search aria-hidden/>} title={q?'Nenhum pedido encontrado':filter==='pending'?'Nenhum pedido em aberto':'Nenhum pedido nesta situação'} description={q?'Confira o termo da busca.':'Registre pedidos para acompanhar as entregas e o estoque futuro.'}>{q&&<Button variant="outline" onClick={()=>setQ('')}>Limpar busca</Button>}</EmptyState>}
  {filtered.length>limit&&<Button variant="outline" onClick={()=>setLimit(n=>n+12)}>Mostrar mais ({filtered.length-limit})</Button>}
 </section>;
}
