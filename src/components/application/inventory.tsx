import '@/crm.css';
import {useMemo,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {Pencil,Plus,Package,Info,X,Search,ClipboardList,ArrowUpRight,Download,ChevronDown} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {DateTimeField} from '@/components/ui/date-time-field';
import {FilterTabs} from '@/components/ui/filter-tabs';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {EmptyState} from '@/components/ui/empty-state';
import {ItemArt as ItemIcon} from '@/illustrations';
import {matchesLocalItem,codeRank,matchesReference} from '@/lib/item-search';
import {searchWords as words,matchSearchText as match} from '@/lib/search-text';
import {ApplicationDetails,IdentityText,SupplierQuotesView,referenceIdentity,FitmentLookup,FitmentCheck,invalidProductionYear} from '@/catalog-ui';
import {key,Form,useFlow,price,readCash,SearchBox,csv} from '@/ui';
import {businessToday} from '../../../shared/business-date.ts';
import {type StockMovement} from '../../../shared/stock.ts';
import {inventoryNeeds,type InventoryNeed} from '../../../shared/inventory.ts';
import {registeredService,type RegisteredServiceReference} from '../../../shared/services-reference.ts';
import {catalogFamilies,displayFamily,identityKey,type CatalogProduct,type ItemIdentity,type SupplierQuote} from '../../../shared/catalog.ts';
import {checkCatalogFitment,type FitmentQuery} from '../../../shared/catalog-fitment.ts';
import {type Item,money} from '../../../shared/domain.ts';
import {PurchaseOrders,PurchaseOrderCreate} from './purchase-orders';
import {isOpenPurchaseOrder,purchaseOrderIncomingByItem} from '../../../shared/purchase-orders.ts';
import {validSupplierSnapshot} from '../../../shared/suppliers.ts';
import {StockHistory} from './stock-history';
import {StockAnalytics} from './stock-analytics';


type OfferDraft={supplier:string;supplierSku:string;purchase:string;quotedAt:string;reference:string};
const newOffer=():OfferDraft=>({supplier:'',supplierSku:'',purchase:'',quotedAt:'',reference:''});
const offerDraft=(q:SupplierQuote):OfferDraft=>({supplier:q.supplier,supplierSku:q.supplierSku??'',purchase:q.priceCents===undefined?'':price(q.priceCents),quotedAt:q.quotedAt??'',reference:q.reference??''});
const field=(v:string|undefined)=>v?.trim()||undefined;
function itemMoney(value:string,label:string,positive=false){
  let amount:number;
  try{amount=readCash(value);}catch{throw new Error(label+': use reais e centavos, por exemplo 125,90.');}
  if(amount>999999999)throw new Error(label+': valor máximo R$ 9.999.999,99.');
  if(amount<(positive?1:0))throw new Error(label+(positive?': informe um valor maior que zero.':': informe um valor igual ou maior que zero.'));
  return amount;
}

function EditItem({ item, reference, service }: { item?: Item; reference?:CatalogProduct; service?:RegisteredServiceReference }) {
  const { mutate, close } = useFlow();
  const [submitting,setSubmitting]=useState(false);
  const [dirty,setDirty]=useState(false);
  const completed=useRef(false);
  const draft=useNavigationDraft({dirty:!completed.current&&dirty,saving:!completed.current&&submitting,scope:'dialog'});
  function markDirty(){draft.markDirty();setDirty(true);}
  const [kind, set] = useState<Item['kind']>(item?.kind ?? (service?'service':'part'));
  const [stockDraft,setStockDraft]=useState(item?String(item.stock):reference?'':'0');
  const stockChange=!!item&&kind==='part'&&stockDraft.trim()!==''&&Number.isInteger(Number(stockDraft))&&Number(stockDraft)>=0&&Number(stockDraft)<=999999&&Number(stockDraft)!==item.stock;
  const initial=reference?{...referenceIdentity(reference),localSku:item?.catalog?.localSku,applicationNote:item?.catalog?.applicationNote}:item?.catalog;
  const initialService=service??item?.serviceReference;
  const locked=!!initial?.referenceId||!!initialService;
  const [quotes,setQuotes]=useState<OfferDraft[]>(()=>item?.supplierQuotes?.map(offerDraft)??[]);
  const [quotesOpen,setQuotesOpen]=useState(false);
  function patchQuote(index:number,patch:Partial<OfferDraft>){markDirty();setQuotes(current=>current.map((q,i)=>i===index?{...q,...patch}:q));}
  return (
    <Form
      title={item&&reference?'Confirmar vínculo à referência':item&&service?'Confirmar vínculo ao serviço':item ? 'Editar item' : reference ? 'Cadastrar referência no estoque' : service?'Cadastrar serviço de referência':'Novo item'}
      submit="Salvar item"
      dialogSize="wide"
      dialogDescription={kind==='part'?'Cadastre a peça e os valores praticados pela oficina.':'Cadastre o serviço e os valores praticados pela oficina.'}
      run={async (d) => {
        const selling=itemMoney(d.price,'Venda',true),cost=itemMoney(d.cost,'Custo');
        const stock=kind==='part'?Number(d.stock):0;
        if(kind==='part'&&(!d.stock?.trim()||!Number.isInteger(stock)||stock<0||stock>999999))throw new Error('Saldo físico: informe um número inteiro de 0 a 999.999.');
        const minStock=kind==='part'&&d.minStock?.trim()?Number(d.minStock):null;
        if(minStock!==null&&(!Number.isInteger(minStock)||minStock<0||minStock>999999))throw new Error('Estoque mínimo: informe um número inteiro de 0 a 999.999 ou deixe em branco.');
        const adjusted=!!item&&kind==='part'&&stock!==item.stock;
        const stockReason=adjusted?d.stockReason?.trim():undefined;
        if(adjusted&&(!stockReason||stockReason.length<2||stockReason.length>1200))throw new Error('Informe o motivo do ajuste de estoque (2 a 1200 caracteres).');
        const supplierQuotes=kind==='part'?quotes.map((q,i)=>{
          const label='Cotação '+(i+1);
          if(!q.supplier.trim())throw new Error(label+': informe o fornecedor.');
          const priceCents=field(q.purchase)===undefined?undefined:itemMoney(q.purchase,label);
          if(priceCents!==undefined&&!q.quotedAt)throw new Error(label+': informe a data do preço cotado.');
          if(q.quotedAt&&q.quotedAt>businessToday())throw new Error(label+': a data não pode ser futura.');
          return {supplier:q.supplier.trim(),supplierSku:field(q.supplierSku),priceCents,quotedAt:field(q.quotedAt),reference:field(q.reference)};
        }):undefined;
        if(supplierQuotes){const keys=supplierQuotes.map(q=>[identityKey(q.supplier),identityKey(q.supplierSku),q.quotedAt??''].join('|'));if(new Set(keys).size!==keys.length)throw new Error('Há cotações repetidas para o mesmo fornecedor, código e data. Revise ou remova uma delas.');}
        draft.markSaving();setSubmitting(true);
        try{
          await mutate('item', {
            id: item?.id,name: d.name,kind,price:selling,cost,stock,previousStock: item?.stock,...(item?{expectedRevision:item.revision??0}:{}),...(adjusted?{stockReason}:{}),...(kind==='part'?{minStock,storageLocation:field(d.storageLocation)??null}:{}),
            ...(initialService?{serviceReferenceId:initialService.id}:{}),
            ...(kind==='part'?{catalog:{referenceId:initial?.referenceId,family:field(d.family),brand:field(d.brand),manufacturerCode:field(d.manufacturerCode),localSku:field(d.localSku),applicationNote:field(d.applicationNote)},supplierQuotes}:{}),
          });
          completed.current=true;draft.markClean();close();
        }catch(error){if(dirty)draft.markDirty();else draft.markClean();throw error;}finally{setSubmitting(false);}
      }}
    >
      <div className="stack crm-item-form" inert={submitting} onChangeCapture={markDirty}>
        {reference&&<p className="warn">{item?'Confirme a marca e o código do produto físico. O vínculo não altera o saldo, o custo ou a venda automaticamente.':'A identidade vem do catálogo do fabricante. Informe a venda, o custo de referência da oficina e o saldo físico. Nada será importado automaticamente.'}</p>}
        {service&&<p className="warn">Serviço de referência. Informe preço de venda e custo da oficina; não há cobrança ou cadastro automático.</p>}
        <section className="crm-item-section" aria-labelledby="item-basic-title">
          <h3 id="item-basic-title">Dados do item</h3>
          <div className="crm-item-grid crm-item-main-fields">
            <ChoiceSelect label="Tipo" disabled={!!item||!!reference||!!service} value={kind} onValueChange={value=>{set(value as Item['kind']);markDirty();}} options={[{value:'part',label:'Peça'},{value:'service',label:'Serviço'}]}/>
            <label>Descrição<input required minLength={2} maxLength={locked?300:100} name="name" readOnly={locked} defaultValue={reference?.name??initialService?.name??item?.name} /></label>
          </div>
          {initialService&&<div className="crm-item-reference"><h4>{initialService.categoryLabel}</h4><p>{initialService.description}</p>{initialService.sources.map(source=><small key={source.id}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a></small>)}</div>}
        </section>
        <section className="crm-item-section" aria-labelledby="item-price-title">
          <h3 id="item-price-title">Preços da oficina</h3>
          <div className="crm-item-grid">
            <label>Venda (R$)<input required name="price" inputMode="decimal" placeholder="0,00" defaultValue={item?price(item.price):''}/></label>
            <label>Custo (R$)<input required name="cost" inputMode="decimal" placeholder="0,00" defaultValue={item?price(item.cost):reference||service?'':'0,00'}/></label>
          </div>
        </section>
        {kind==='part'&&<section className="crm-item-section" aria-labelledby="item-stock-title">
          <h3 id="item-stock-title">Estoque físico</h3>
          <div className="crm-item-grid crm-item-stock-fields">
            <label>Saldo físico (un.)<input required name="stock" type="number" inputMode="numeric" step="1" min="0" max="999999" value={stockDraft} onChange={e=>setStockDraft(e.target.value)} /></label>
            <label>Estoque mínimo (opcional)<input name="minStock" type="number" inputMode="numeric" min="0" max="999999" step="1" defaultValue={item?.minStock??''} placeholder="Sem mínimo definido"/><small>Quantidade que deseja manter após atender às ordens aprovadas.</small></label>
            <label className="crm-item-storage">Localização no estoque (opcional)<input name="storageLocation" maxLength={80} defaultValue={item?.storageLocation??''} placeholder="Ex.: Estante B · Prateleira 2"/></label>
          </div>
          {stockChange&&item&&<div className="crm-stock-adjust"><div><b>Ajuste de saldo físico</b><span>{item.stock} → {Number(stockDraft)} un. <strong className={Number(stockDraft)>item.stock?'crm-movement-positive':'crm-movement-negative'}>({Number(stockDraft)>item.stock?'+':''}{Number(stockDraft)-item.stock} un.)</strong></span></div><label>Motivo do ajuste<textarea name="stockReason" required minLength={2} maxLength={1200} placeholder="Ex.: contagem física ou entrada de fornecedor"/></label><small>O motivo será registrado junto à movimentação.</small></div>}
        </section>}
        {kind==='part'&&<details className="crm-item-disclosure" open={locked||undefined}>
          <summary><span><b>Identificação da peça</b><small>{locked?'Referência documentada pelo fabricante':'Opcional · família, marca, código, SKU e aplicação'}</small></span><ChevronDown size={18} aria-hidden/></summary>
          <div className="crm-item-disclosure-content">
            <small>Preencha só o que conhece. Marca e código ajudam a encontrar a peça certa depois.</small>
            <div className="crm-item-grid">
              {locked?<label>Família<input value={displayFamily(initial?.family)} readOnly/></label>:<ChoiceSelect label="Família" name="family" onValueChange={markDirty} defaultValue={initial?.family??''} options={[
                {value:'',label:'Sem família informada'},
                ...(initial?.family&&!Object.hasOwn(catalogFamilies,initial.family)?[{value:initial.family,label:displayFamily(initial.family)}]:[]),
                ...Object.entries(catalogFamilies).map(([value,label])=>({value,label}))
              ]}/>}
              <label>SKU interno da oficina (opcional)<input name="localSku" maxLength={120} defaultValue={initial?.localSku}/></label>
              <label>Marca<input name="brand" maxLength={120} defaultValue={initial?.brand} readOnly={locked}/></label>
              <label>Código do fabricante (MPN)<input name="manufacturerCode" maxLength={120} defaultValue={initial?.manufacturerCode} readOnly={locked}/></label>
              <label className="crm-item-grid-full">Aplicação informada (não verificada)<textarea name="applicationNote" maxLength={600} defaultValue={initial?.applicationNote} /></label>
            </div>
            {locked?<><IdentityText identity={initial}/><ApplicationDetails identity={initial}/></>:<small>Marca e código informados manualmente não recebem verificação automática.</small>}
          </div>
        </details>}
        {kind==='part'&&<section className="crm-item-suppliers" aria-labelledby="item-supplier-title">
          <div className="crm-item-suppliers-head">
            <div><h3 id="item-supplier-title">Fornecedores e cotações</h3><small>Opcional · preços de compra cotados, separados do custo e da venda.</small></div>
            <Button variant="outline" type="button" data-press-stable disabled={quotes.length>=30} onClick={()=>{markDirty();setQuotes(current=>[...current,newOffer()]);setQuotesOpen(true);}}><Plus/>Adicionar fornecedor/cotação</Button>
          </div>
          {!!quotes.length&&<details className="crm-item-disclosure crm-item-quotes" open={quotesOpen} onToggle={e=>setQuotesOpen(e.currentTarget.open)}>
            <summary><span><b>{quotes.length} {quotes.length===1?'cotação':'cotações'}</b><small>Histórico de preços registrados pela oficina</small></span><ChevronDown size={18} aria-hidden/></summary>
            <div className="crm-item-disclosure-content">
              {quotes.map((q,i)=><div key={i} className="catalog-quote-form">
                <div className="between"><b>Fornecedor {i+1}</b><Button variant="outline" type="button" onClick={()=>{markDirty();setQuotes(current=>current.filter((_,n)=>n!==i));}}>Remover cotação {i+1}</Button></div>
                <div className="crm-item-grid">
                  <label>Fornecedor {i+1}<input required maxLength={120} value={q.supplier} onChange={e=>patchQuote(i,{supplier:e.target.value})}/></label>
                  <label>SKU do fornecedor {i+1}<input maxLength={120} value={q.supplierSku} onChange={e=>patchQuote(i,{supplierSku:e.target.value})}/></label>
                  <label>Preço de compra cotado (R$) {i+1}<input inputMode="decimal" value={q.purchase} onChange={e=>patchQuote(i,{purchase:e.target.value})}/></label>
                  <DateTimeField label={"Data da cotação "+(i+1)} required={!!q.purchase.trim()} value={q.quotedAt} max={businessToday()} onValueChange={value=>patchQuote(i,{quotedAt:value})}/>
                  <label className="crm-item-grid-full">Referência da cotação {i+1}<input maxLength={500} value={q.reference} onChange={e=>patchQuote(i,{reference:e.target.value})}/></label>
                </div>
              </div>)}
            </div>
          </details>}
        </section>}
      </div>
    </Form>
  );
}
type StockFilter='all'|'part'|'service'|'zero'|'low'|'replenish';
function StockIdentitySummary({identity}:{identity?:ItemIdentity}){
  const documented=!!identity?.referenceId&&!!identity.manufacturerEvidence;
  return <div className="catalog-identity">
    {(identity?.brand||identity?.manufacturerCode)&&<small>{[identity.brand,identity.manufacturerCode].filter(Boolean).join(' · ')}</small>}
    {identity?.localSku&&<small>SKU: {identity.localSku}</small>}
    {identity?.catalogSku&&<small>Catálogo: {identity.catalogSku}</small>}
    <small className={documented?'catalog-verified':'muted'}>{documented?'Identidade documentada':identity?.manufacturerCode?'Código não verificado':'Código não confirmado'}</small>
    <small>Aplicação a confirmar</small>
  </div>;
}
function ItemTechnical({identity,offers,children,stock=false}:{identity?:ItemIdentity;offers?:SupplierQuote[];children?:ReactNode;stock?:boolean}){
  return <div className="crm-technical">
    {stock?<details className="crm-evidence"><summary>Identidade e aplicação</summary><IdentityText identity={identity}/><ApplicationDetails identity={identity}/></details>:<>
      {(identity?.manufacturerEvidence||identity?.crossReferences?.length||identity?.family)&&<details className="crm-evidence"><summary>Identidade e fontes</summary><IdentityText identity={identity}/></details>}
      <ApplicationDetails identity={identity}/>
    </>}
    <SupplierQuotesView offers={offers}/>{children}
  </div>;
}
function ReplenishmentRow({need,incoming,onPurchase,onOrders}:{need:InventoryNeed;incoming:number;onPurchase:()=>void;onOrders:()=>void}){
  const {item,approvedDemand,shortage,minimum,recommended}=need;
  const net=Math.max(0,recommended-incoming);
  return <article className="crm-replenishment-row">
    <div className="crm-replenishment-item"><ItemIcon kind="part" name={item.name} identity={item.catalog}/><div><h3>{item.name}</h3><small>{[item.catalog?.brand,item.catalog?.manufacturerCode??item.catalog?.localSku].filter(Boolean).join(' · ')||'ID '+key(item.id)}</small></div></div>
    <div><small>Saldo físico</small><strong>{item.stock} un.</strong></div>
    <div><small>Demanda aprovada</small><strong>{approvedDemand} un.</strong></div>
    <div><small>Faltam para OS</small><strong className={shortage?'crm-movement-negative':''}>{shortage} un.</strong></div>
    <div><small>Mínimo</small><strong>{minimum===undefined?'Não definido':minimum+' un.'}</strong></div>
    <div className="crm-replenishment-recommended"><small>Reposição sugerida</small><strong>{recommended} un.</strong><span className="crm-replenishment-incoming">A caminho: {incoming} un.<br/>Ainda pedir: <b>{net} un.</b></span></div>
    <Button variant={net>0?'default':'outline'} onClick={net>0?onPurchase:onOrders} className="crm-replenishment-purchase" aria-label={(net>0?'Registrar pedido de ':'Ver pedidos de ')+item.name}>{net>0?'Registrar pedido':'Ver pedidos'}</Button>
  </article>;
}
export function Catalog({initialItemId}:{initialItemId?:string}={}) {
  const {s,open,admin}=useFlow();
  const [q,set]=useState('');
  const catalogViewport=useMemo(()=>{
    const query=matchMedia(admin?'(max-width:900px)':'(max-width:767px)');
    return {subscribe:(notify:()=>void)=>{query.addEventListener('change',notify);return()=>query.removeEventListener('change',notify);},snapshot:()=>query.matches};
  },[admin]);
  const compactNav=useSyncExternalStore(catalogViewport.subscribe,catalogViewport.snapshot,()=>false);
  const [view,setView]=useState<'stock'|'reference'|'services'|'orders'|'analytics'>('stock');
  const [ordersTarget,setOrdersTarget]=useState<string|null>(null);
  const [stockFilter,setStockFilter]=useState<StockFilter>('all');
  const [stockSort,setStockSort]=useState<'name'|'stock'|'price'>('name');
  const [referenceFamily,setReferenceFamily]=useState('');
  const [serviceCategory,setServiceCategory]=useState('');
  const [localTarget,setLocalTarget]=useState<string|null>(initialItemId===undefined?null:initialItemId);
  const [limit,setLimit]=useState(12);
  const [fitment,setFitment]=useState<FitmentQuery>({make:'',model:''});
  const fitmentActive=!!fitment.make&&!!fitment.model;
  const invalidYear=fitmentActive&&invalidProductionYear(fitment);
  const refs=s.catalogReference?.products??[];
  const serviceLibrary=s.servicesReference,services=serviceLibrary?.services??[];
  const searchTerms=words(q);
  const serviceList=view==='services'?services.filter(service=>(!serviceCategory||service.categoryId===serviceCategory)&&searchTerms.every(word=>match(word,service.name,service.description,serviceLibrary?.categories.find(c=>c.id===service.categoryId)?.label??''))):[];
  const stockMovements=useMemo(()=>{
    if(!s.stockMovements)return undefined;
    const grouped=new Map<string,StockMovement[]>();
    // Store already supplies newest-first order, including same-timestamp rows.
    for(const movement of s.stockMovements){const rows=grouped.get(movement.itemId)??[];rows.push(movement);grouped.set(movement.itemId,rows);}
    return grouped;
  },[s.stockMovements]);
  const purchaseOrders=admin?s.purchaseOrders??[]:[];
  const openOrderCount=purchaseOrders.filter(isOpenPurchaseOrder).length;
  const invalidIncomingCount=purchaseOrders.filter(o=>isOpenPurchaseOrder(o)&&!validSupplierSnapshot(o)).length;
  const incomingByItem=useMemo(()=>purchaseOrderIncomingByItem(admin?s.purchaseOrders??[]:[]),[admin,s.purchaseOrders]);
  const incoming=(itemId:string)=>incomingByItem.get(itemId)??0;
  const parts=s.items.filter(i=>i.kind==='part'),out=parts.filter(i=>i.stock===0),low=parts.filter(i=>i.stock>0&&i.stock<=2);
  const needs=useMemo(()=>admin?inventoryNeeds(s.items,s.jobs):[],[admin,s.items,s.jobs]);

  const toReplenish=needs.filter(n=>n.recommended>0);
  const replenishment=admin&&stockFilter==='replenish';
  const localRank=(i:Item)=>codeRank(q,[i.catalog?.manufacturerCode,i.catalog?.catalogSku,i.catalog?.localSku,key(i.id)],(i.catalog?.crossReferences??[]).map(r=>r.code));
  const stockMatches=(i:Item)=>stockFilter==='all'||stockFilter==='zero'&&i.kind==='part'&&i.stock===0||stockFilter==='low'&&i.kind==='part'&&i.stock>0&&i.stock<=2||i.kind===stockFilter;
  const list=view!=='stock'||replenishment?[]:s.items.filter(i=>(localTarget===null||i.id===localTarget)&&matchesLocalItem(q,i)&&stockMatches(i))
    .map(item=>({item,rank:localRank(item)}))
    .sort((a,b)=>b.rank-a.rank||(stockSort==='stock'?(a.item.kind==='part'?a.item.stock:Infinity)-(b.item.kind==='part'?b.item.stock:Infinity):stockSort==='price'?b.item.price-a.item.price:0)||a.item.name.localeCompare(b.item.name,'pt-BR'))
    .map(({item})=>item);
  const replenishmentRows=replenishment?toReplenish.filter(n=>(localTarget===null||n.item.id===localTarget)&&matchesLocalItem(q,n.item)):[];
  function exportReplenishment(){
    csv('reposicao-'+businessToday(),[
      ['Item','ID','Marca','Código fabricante','SKU interno','Saldo físico (un.)','Demanda aprovada (un.)','Faltam para OS (un.)','Estoque mínimo (un.)','Reposição sugerida (un.)','A caminho (un.)','Ainda pedir (un.)','Localização no estoque'],
      ...replenishmentRows.map(n=>[n.item.name,key(n.item.id),n.item.catalog?.brand??'',n.item.catalog?.manufacturerCode??'',n.item.catalog?.localSku??'',n.item.stock,n.approvedDemand,n.shortage,n.minimum??'',n.recommended,incoming(n.item.id),Math.max(0,n.recommended-incoming(n.item.id)),n.item.storageLocation??''])
    ]);
  }
  const referenceRank=(r:CatalogProduct)=>codeRank(q,[r.manufacturerCode,r.catalogSku],(r.crossReferences??[]).map(x=>x.code));
  const referenceList=view!=='reference'||invalidYear?[]:refs.filter(r=>(!referenceFamily||r.family===referenceFamily)&&matchesReference(q,r)&&(!fitmentActive||checkCatalogFitment(r,fitment).status!=='not-documented'))
    .map(product=>({product,rank:referenceRank(product)})).sort((a,b)=>b.rank-a.rank).map(({product})=>product);
  const families=view==='reference'?[...new Set(refs.map(r=>r.family))].map(value=>({value,label:displayFamily(value)})).sort((a,b)=>a.label.localeCompare(b.label,'pt-BR')):[];
  const count=view==='stock'?(replenishment?replenishmentRows.length:list.length):view==='reference'?referenceList.length:serviceList.length;
  const existingFor=(r:CatalogProduct)=>s.items.find(i=>i.catalog?.referenceId===r.id||(identityKey(i.catalog?.brand)===identityKey(r.brand)&&identityKey(i.catalog?.manufacturerCode)===identityKey(r.manufacturerCode)));
  function search(value:string){set(value);setLocalTarget(null);setLimit(12);}
  function switchView(next:typeof view){if(next===view||(next==='orders'||next==='analytics')&&!admin)return;setView(next);setOrdersTarget(null);search('');setStockFilter('all');setReferenceFamily('');setServiceCategory('');}
  function showOrders(item:Item){if(!admin)return;switchView('orders');setOrdersTarget(item.id);}
  function showLocal(item:Item){setView('stock');setStockFilter('all');setLocalTarget(item.id);set('');setLimit(12);}
  function changeStockFilter(value:StockFilter){setStockFilter(value);setLocalTarget(null);setLimit(12);}
  function changeFitment(value:FitmentQuery){setFitment(value);setLimit(12);}
  const catalogSections:{value:typeof view;label:string;count?:number}[]=[
    {value:'stock',label:'Estoque local',count:s.items.length},
    {value:'reference',label:'Catálogo de fabricantes',count:refs.length},
    {value:'services',label:'Serviços de referência',count:services.length},
    ...(admin?[{value:'orders' as const,label:'Pedidos de compra',count:openOrderCount},{value:'analytics' as const,label:'Movimentações'}]:[])
  ];
  return <div className="stack catalog-view crm-inventory" data-admin={admin||undefined}>
      <div className="crm-catalog-toolbar">
        {!compactNav&&<FilterTabs<typeof view> label="Tipo de catálogo" items={catalogSections} value={view} onValueChange={switchView}/>}
        {compactNav&&<div className="crm-catalog-mobile-nav"><ChoiceSelect label="Seção do catálogo" hideLabel value={view} onValueChange={value=>{const section=catalogSections.find(item=>item.value===value);if(section)switchView(section.value);}} options={catalogSections.map(({value,label,count})=>({value,label:count===undefined?label:label+' ('+count.toLocaleString('pt-BR')+')'}))}/></div>}
        {admin&&view==='stock'&&<div className="crm-catalog-actions">
          {replenishment?<Button variant="outline" onClick={()=>changeStockFilter('all')}><Package size={16} aria-hidden/>Ver estoque</Button>:<>
            <Button variant="outline" onClick={()=>changeStockFilter('replenish')}><ClipboardList size={16} aria-hidden/>Reposição ({toReplenish.length})</Button>
            <Button variant="default" className="primary" onClick={()=>open(<EditItem/>)}><Plus/>Novo item</Button>
          </>}
        </div>}
      </div>
      {view==='analytics'&&admin?<StockAnalytics onItem={id=>{const item=s.items.find(i=>i.id===id);if(item)showLocal(item);}}/>:view==='orders'&&admin?<PurchaseOrders key={ordersTarget??'all'} itemId={ordersTarget} onClearItem={()=>setOrdersTarget(null)}/>:<>
      {view==='stock'&&invalidIncomingCount>0&&<p className="warn" role="status">{invalidIncomingCount} {invalidIncomingCount===1?'pedido com vínculo histórico inconsistente foi excluído':'pedidos com vínculo histórico inconsistente foram excluídos'} das unidades a caminho. Confira em Pedidos de compra.</p>}
      {view==='stock'&&!replenishment&&<FilterTabs label="Mostrar estoque" className="crm-stock-filters" items={[
        {value:'all',label:'Todos'},{value:'part',label:'Peças',count:parts.length},{value:'service',label:'Serviços',count:s.items.length-parts.length},
        {value:'zero',label:'Sem saldo',count:out.length},{value:'low',label:'Saldo 1–2 un.',count:low.length}
      ] as const} value={stockFilter} onValueChange={changeStockFilter}/>}
      <div className="crm-catalog-search">
        <div className="crm-catalog-query"><SearchBox q={q} set={search} placeholder={view==='services'?'Serviço ou categoria':view==='stock'?'Descrição, marca, código ou local':'Descrição, marca ou código'} ariaLabel={view==='stock'?'Buscar estoque por descrição, marca, código ou localização':undefined}/>
        {q&&<Button variant="outline" type="button" className="crm-clear" onClick={()=>search('')}><X size={16}/>Limpar</Button>}</div>
        {view==='stock'&&!replenishment&&<>
          <ChoiceSelect label="Ordenar" value={stockSort} onValueChange={value=>setStockSort(value as typeof stockSort)} options={[{value:'name',label:'Nome'},{value:'stock',label:'Menor saldo'},{value:'price',label:'Maior venda'}]}/>
        </>}
        {view==='reference'&&<ChoiceSelect label="Família da peça" value={referenceFamily} onValueChange={value=>{setReferenceFamily(value);setLimit(12);}} options={[{value:'',label:'Todas as famílias'},...families]}/>}
        {view==='services'&&<ChoiceSelect label="Categoria" value={serviceCategory} onValueChange={value=>{setServiceCategory(value);setLimit(12);}} options={[{value:'',label:'Todas as categorias'},...(serviceLibrary?.categories??[]).map(c=>({value:c.id,label:c.label}))]}/>}
      </div>
      {localTarget!==null&&<div className="crm-catalog-target"><b>{s.items.some(i=>i.id===localTarget)?'Item local selecionado':'Item local não encontrado'}</b><Button variant="outline" type="button" onClick={()=>search('')}>Ver todos</Button></div>}
      {!invalidYear&&(view!=='stock'||replenishment||!!q.trim()||stockFilter!=='all'||localTarget!==null||count>limit)&&<small className="crm-count" aria-live="polite">{count} {view==='stock'?(count===1?'item':'itens'):view==='services'?(count===1?'serviço':'serviços'):(count===1?'referência':'referências')}{count>limit?' · mostrando '+limit:''}</small>}
      {view==='reference'?<>
        <div className="catalog-context"><Info aria-hidden/><p>Referências documentais, sem preço ou saldo local. Confirme a aplicação e o código original no veículo.</p></div>
        <FitmentLookup products={refs} value={fitment} onChange={changeFitment}/>
        {s.catalogReference?.status==='invalid'&&<p className="warn">Catálogo de referência indisponível. O estoque local continua disponível.</p>}
        <section className="crm-catalog-list crm-reference-list" aria-label="Referências de fabricantes">
          {referenceList.slice(0,limit).map(product=>{
            const identity=referenceIdentity(product),stocked=existingFor(product);
            return <article key={product.id} className="catalog-item crm-reference-row">
              <div className="crm-reference-main">
                <div className="crm-item-identity"><ItemIcon kind="part" name={product.name} identity={identity} showLabel compactLabel/><div><h3>{product.name}</h3><IdentityText identity={identity} compact/></div></div>
                <div className="crm-reference-status"><small>{stocked?(stocked.catalog?.referenceId?'Cadastrada no estoque local':'Marca/código local · vínculo não confirmado'):'Sem preço ou saldo local'}</small><span className={stocked?'crm-available':'crm-reference-label'}>{stocked?'Cadastro local':'Referência'}</span></div>
                <div className="crm-reference-actions">{admin&&!stocked&&<Button variant="default" onClick={()=>open(<EditItem reference={product}/>)} className="primary" aria-label={'Cadastrar no estoque '+product.brand+' '+product.manufacturerCode}>Cadastrar <Plus/></Button>}{admin&&stocked&&!stocked.catalog?.referenceId&&<Button variant="outline" onClick={()=>open(<EditItem item={stocked} reference={product}/>)}>Confirmar vínculo</Button>}{stocked&&<Button variant="outline" onClick={()=>showLocal(stocked)}>Ver item no estoque<ArrowUpRight aria-hidden size={15}/></Button>}</div>
              </div>
              {fitmentActive&&<FitmentCheck result={checkCatalogFitment(product,fitment)}/>}
              <ItemTechnical identity={identity}/>
            </article>;
          })}
          {!referenceList.length&&<EmptyState className="crm-catalog-empty" icon={<Search aria-hidden/>} title={invalidYear?'Confira o ano de fabricação':'Nenhuma referência encontrada'} description={invalidYear?'Informe um ano válido.':fitmentActive?'Sem correspondência documental para os dados informados. Isso não prova incompatibilidade.':refs.length?'Ajuste a busca ou a família.':'Nenhuma referência disponível.'}>{(q||referenceFamily)&&<Button variant="outline" type="button" onClick={()=>{search('');setReferenceFamily('');}}>Limpar busca</Button>}{fitmentActive&&<Button variant="outline" type="button" onClick={()=>changeFitment({make:'',model:''})}>Limpar consulta</Button>}</EmptyState>}
        </section>
      </>:view==='services'?<>
        <div className="catalog-context"><Info aria-hidden/><p>Serviços de referência. Cadastre os que sua oficina oferece e defina seus preços.</p></div>
        {serviceLibrary?.status==='invalid'&&<p className="warn">Biblioteca de serviços indisponível.</p>}
        <section className="crm-catalog-list crm-reference-list" aria-label="Serviços de referência">
          {serviceList.slice(0,limit).map(raw=>{
            const ref=registeredService(raw,serviceLibrary!),existing=s.items.find(i=>i.kind==='service'&&(i.serviceReference?.id===ref.id||identityKey(i.name)===identityKey(ref.name)));
            return <article key={ref.id} className="catalog-item crm-reference-row">
              <div className="crm-reference-main">
                <div className="crm-item-identity"><ItemIcon kind="service" name={ref.name} serviceIllustration={ref.illustrationKey}/><div><small>{ref.categoryLabel}</small><h3>{ref.name}</h3><p>{ref.description}</p></div></div>
                <div className="crm-reference-status"><span className={existing?'crm-available':'crm-reference-label'}>{existing?'Cadastro local':'Sem preço cadastrado'}</span></div>
                <div className="crm-reference-actions">{admin&&!existing&&<Button variant="default" className="primary" onClick={()=>open(<EditItem service={ref}/>)} aria-label={'Cadastrar serviço '+ref.name}>Cadastrar serviço <Plus/></Button>}{admin&&existing&&!existing.serviceReference&&<Button variant="outline" onClick={()=>open(<EditItem item={existing} service={ref}/>)}>Confirmar vínculo</Button>}{existing&&<Button variant="outline" onClick={()=>showLocal(existing)}>Ver serviço local<ArrowUpRight aria-hidden size={15}/></Button>}</div>
              </div>
              {ref.sources.length>0&&<details className="crm-evidence"><summary>Fontes de referência</summary>{ref.sources.map(source=><small key={source.id}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a></small>)}</details>}
            </article>;
          })}
          {!serviceList.length&&<EmptyState className="crm-catalog-empty" icon={<Search aria-hidden/>} title={services.length?'Nenhum serviço encontrado':'Nenhuma referência de serviço disponível'}>{(q||serviceCategory)&&<Button variant="outline" type="button" onClick={()=>{search('');setServiceCategory('');}}>Limpar filtros</Button>}</EmptyState>}
        </section>
      </>:replenishment?<section className="crm-replenishment" aria-label="Reposição de estoque">
        <div className="crm-replenishment-heading"><h3>Reposição sugerida</h3><Button variant="outline" disabled={!replenishmentRows.length} onClick={exportReplenishment}><Download size={16} aria-hidden/>Exportar CSV</Button><p>Demanda aprovada ainda não baixada + mínimo − saldo físico. O que está a caminho reduz apenas a nova sugestão de pedido; não está disponível para execução.</p></div>
        {replenishmentRows.length>0?<div className="crm-replenishment-list">
          <div className="crm-replenishment-columns" aria-hidden="true"><span>Peça</span><span>Saldo físico</span><span>Demanda aprovada</span><span>Faltam para OS</span><span>Mínimo</span><span>Repor</span><span>Ação</span></div>
          {replenishmentRows.slice(0,limit).map(n=><ReplenishmentRow key={n.item.id} need={n} incoming={incoming(n.item.id)} onPurchase={()=>open(<PurchaseOrderCreate item={n.item} quantity={Math.max(1,n.recommended-incoming(n.item.id))}/>)} onOrders={()=>showOrders(n.item)}/>)}
        </div>:<EmptyState className="crm-catalog-empty" icon={<Package aria-hidden/>} title={q?'Nenhuma peça encontrada para reposição':'Nenhuma reposição sugerida'} description={q?'Altere a busca para conferir outras peças.':'O saldo cobre a demanda aprovada conhecida e os mínimos informados.'}>{q&&<Button variant="outline" onClick={()=>search('')}>Limpar busca</Button>}</EmptyState>}
      </section>:<section className={'crm-catalog-list crm-stock-list'+(admin?' is-admin':'')} aria-label="Estoque local">
        {list.length>0&&<div className="crm-stock-columns" aria-hidden="true"><span>Item</span><span>Venda</span>{admin&&<span>Custo</span>}<span>Saldo</span>{admin&&<span>Ação</span>}</div>}
        {list.slice(0,limit).map(i=><article key={i.id} className="catalog-item crm-stock-row">
          <div className="crm-stock-main">
            <div className="crm-item-identity"><ItemIcon kind={i.kind} name={i.name} identity={i.catalog} showLabel compactLabel serviceIllustration={i.serviceReference?.illustrationKey}/><div><h3>{i.name}</h3><small>{i.kind==='part'?'Peça':'Serviço'} · ID {key(i.id)}</small>{i.kind==='part'&&<><StockIdentitySummary identity={i.catalog}/>{i.storageLocation&&<small>Localização: {i.storageLocation}</small>}</>}{i.serviceReference&&<small>{i.serviceReference.categoryLabel}</small>}</div></div>
            <div className="crm-stock-price"><small>Venda da oficina</small><strong>{money(i.price)}</strong></div>
            {admin&&<div className="crm-stock-cost"><small>Custo adotado</small><strong>{money(i.cost)}</strong></div>}
            <div className="crm-stock-quantity">{i.kind==='part'?<><small>Saldo físico</small><strong>{i.stock} un. no estoque</strong><span className={'crm-stock-badge '+(i.stock===0?'critical':i.stock<=2?'low':'available')}>{i.stock===0?'Sem saldo':i.stock<=2?'Saldo 1–2 un.':'Disponível'}</span>{admin&&i.minStock!==undefined&&<small className="crm-minimum-note">Mínimo: {i.minStock} un.{i.stock<i.minStock?' · abaixo do mínimo':''}</small>}{admin&&incoming(i.id)>0&&<Button variant="ghost" className="crm-stock-incoming" onClick={()=>showOrders(i)}>A caminho: {incoming(i.id)} un.</Button>}</>:<><small>Saldo físico</small><strong aria-label="Não se aplica">—</strong></>}</div>
            {admin&&<Button variant="outline" type="button" aria-label={'Editar '+i.name+(i.catalog?.manufacturerCode?' '+i.catalog.manufacturerCode:'')} className="crm-stock-edit" title={'Editar '+i.name} onClick={()=>open(<EditItem item={i}/>)}><Pencil aria-hidden size={16}/>Editar</Button>}
          </div>
          {i.kind==='part'&&<ItemTechnical stock identity={i.catalog} offers={admin?i.supplierQuotes:undefined}>{admin&&<StockHistory item={i} movements={stockMovements?stockMovements.get(i.id)??[]:undefined} count={s.stockMovementCounts===undefined?undefined:s.stockMovementCounts[i.id]??0}/>}</ItemTechnical>}
        </article>)}
        {!list.length&&<EmptyState className="crm-catalog-empty" icon={<Package aria-hidden/>} title={localTarget!==null||s.items.length?'Nenhum item encontrado.':'Nenhum item cadastrado.'} description={localTarget!==null?'Este item não está disponível.':s.items.length?'Ajuste a busca ou o filtro.':'Cadastre peças ou serviços para incluí-los em orçamentos.'}>{(q||stockFilter!=='all'||localTarget)&&<Button variant="outline" type="button" onClick={()=>{search('');setStockFilter('all');}}>Limpar filtros</Button>}{admin&&<Button variant="default" className="primary" onClick={()=>open(<EditItem/>)}><Plus/>Novo item</Button>}</EmptyState>}
      </section>}
      {count>limit&&<Button variant="outline" type="button" className="crm-show-more" onClick={()=>setLimit(n=>n+12)}>Mostrar mais {view==='stock'?'itens':view==='services'?'serviços':'referências'} ({count-limit} restantes)</Button>}
      </>}
    </div>;
}
