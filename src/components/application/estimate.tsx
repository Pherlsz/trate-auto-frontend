import './estimate.css';
import {useEffect,useState,useRef} from 'react';
import {Plus,Trash2,Clock3,Package,ClipboardList,Search,AlertTriangle} from 'lucide-react';
import {type Job,type Item,type Line,type State,activeOrder,approvedTotal,pendingExtra,last,money,total,cents} from '../../../shared/domain.ts';
import {laborPrice,laborDurationLabel} from '../../../shared/shop-settings.ts';
import {isPendingRecommendation} from '../../../shared/recommendations.ts';
import {templateAdditions,type QuoteTemplateLine} from '../../../shared/quote-templates.ts';
import {QuoteTemplates} from './quote-templates';
import {QuickService} from './quick-service';
import {ItemArt as ItemIcon} from '@/illustrations';
import {matchesLocalItem} from '@/lib/item-search';
import {IdentityText} from '@/catalog-ui';
import {Form,ApiProblem,go,useFlow,readCash,key,price,SearchBox} from '@/ui';
import {FilterTabs} from '@/components/ui/filter-tabs';
import {Button} from '@/components/ui/button';
import {Checkbox} from '@/components/ui/checkbox';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';

type Labor=NonNullable<Line['labor']>;
type DraftLine={id:string;qty:string;price:string;labor?:Labor;customerSupplied?:true;externalName?:string;restorePrice?:string};
type CatalogFilter='all'|'part'|'service';

function ItemIdentity({item}:{item:Item}){
  if(item.kind==='service')return <small>{item.serviceReference?.categoryLabel??'Serviço'}</small>;
  const identity=item.catalog;
  const code=[identity?.brand,identity?.manufacturerCode??identity?.localSku??identity?.catalogSku].filter(Boolean).join(' · ');
  return <><small>{code||'Código do fabricante não confirmado'}</small>
    <small>{identity?.fitments?.length?identity.fitments.length+' aplicações registradas · confirmar no veículo':'Compatibilidade não confirmada'}</small></>;
}

function LaborCalculator({labor,defaultRate,onApply,onCancel}:{labor?:Labor;defaultRate?:number;onApply:(labor:Labor)=>void;onCancel:()=>void}){
  const [hours,setHours]=useState(String(Math.floor((labor?.minutes??60)/60)));
  const [minutes,setMinutes]=useState(String((labor?.minutes??60)%60));
  const [rate,setRate]=useState(()=>labor?price(labor.rateCents):defaultRate?price(defaultRate):'');
  const validDuration=/^\d+$/.test(hours)&&/^\d+$/.test(minutes)&&+hours<=240&&+minutes<=59;
  const duration=validDuration?+hours*60+(+minutes):NaN;
  const rateCents=cents(rate),calc=laborPrice(duration,rateCents),valid=Number.isFinite(calc);
  function apply(){if(valid)onApply({minutes:duration,rateCents});}
  return <div className="estimate-time-calculator" onKeyDown={e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement){e.preventDefault();apply();}}}>
    <div className="estimate-calculator-head"><Clock3 size={15} aria-hidden/><strong>Calcular mão de obra</strong></div>
    <small>Tempo por unidade de serviço. O preço só muda ao aplicar.</small>
    <div className="estimate-time-fields">
      <label>Horas<input inputMode="numeric" maxLength={3} value={hours} onChange={e=>setHours(e.target.value)}/></label>
      <label>Minutos<input inputMode="numeric" maxLength={2} value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>
      <label>Valor-hora (R$)<input inputMode="decimal" maxLength={10} value={rate} onChange={e=>setRate(e.target.value)} placeholder="0,00"/></label>
    </div>
    <div className="estimate-calculator-result"><span>Unitário calculado</span><strong aria-live="polite">{valid?money(calc):'—'}</strong></div>
    {!valid&&<small>Informe de 1 minuto a 240 horas e um valor-hora positivo.</small>}
    <div className="estimate-calculator-actions"><Button variant="outline" onClick={onCancel}>Cancelar</Button><Button disabled={!valid} onClick={apply}>Aplicar preço</Button></div>
  </div>;
}
export function Estimate({j,standalone}:{j:Job;standalone?:boolean}){
  const {s,admin,mutate,close,refresh}=useFlow();
  // A background refresh cannot promote a stale draft to the newest base.
  const [base]=useState(()=>j.quotes.length);
  const [additional]=useState(()=>!standalone&&!!j.order);
  const [current]=useState(()=>j.order?undefined:last(j));
  const [initialLines]=useState<DraftLine[]>(()=> (current?.lines??[]).map(l=>({id:l.id,qty:String(l.qty),price:price(l.price),...(l.labor?{labor:{...l.labor}}:{}),...(l.customerSupplied?{customerSupplied:true as const}:{}),...(l.external?{externalName:l.name}:{})})));
  const [lines,set]=useState(initialLines);
  const [query,search]=useState('');
  const [filter,setFilter]=useState<CatalogFilter>('all');
  const [limit,setLimit]=useState(6);
  const [recommendationLimit,setRecommendationLimit]=useState(6);
  const [calculator,setCalculator]=useState<string|null>(null);
  const [templateBusy,setTemplateBusy]=useState(false);
  const [serviceOpen,setServiceOpen]=useState(false),[serviceBusy,setServiceBusy]=useState(false),[serviceNotice,setServiceNotice]=useState('');
  const [servicePending,setServicePending]=useState<{item:Item;stateAtStart:State}>();
  const initialDiscount=price(current?.discount??0);
  const [discount,change]=useState(initialDiscount);
  const [saving,setSaving]=useState(false);
  const [conflict,setConflict]=useState(false);
  const live=s.jobs.find(job=>job.id===j.id);
  const stale=conflict||!live||live.quotes.length!==base||
    (additional?(!activeOrder(live)||!['approved','working','ready'].includes(live.stage)||pendingExtra(live)):
      (!!live.order||!['intake','waiting','refused'].includes(live.stage)));
  const dirty=discount!==initialDiscount||JSON.stringify(lines)!==JSON.stringify(initialLines);
  const completed=useRef(false);
  const draft=useNavigationDraft({dirty:!completed.current&&(dirty||calculator!==null||serviceOpen),saving:!completed.current&&(saving||templateBusy||serviceBusy),scope:standalone?'page':'dialog'});
  const reviewRef=useRef<HTMLElement>(null);
  const items=new Map(s.items.map(item=>[item.id,item]));
  const selected=new Set(lines.map(l=>l.id));
  const remainingCatalog=s.items.filter(item=>!selected.has(item.id));
  const available=remainingCatalog.filter(item=>matchesLocalItem(query,item));
  const visible=available.filter(item=>filter==='all'||item.kind===filter).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  const recommendations=(s.recommendations??[]).filter(r=>r.vehicleId===j.vehicleId&&isPendingRecommendation(r)).sort((a,b)=>Number(b.priority==='attention')-Number(a.priority==='attention'));
  // The returned Item alone does not establish the current quote base. Wait
  // until a subsequent state render contains the saved item and current job.
  useEffect(()=>{
    if(!servicePending)return;
    const finish=(notice:string)=>{setServicePending(undefined);setServiceOpen(false);setServiceNotice(notice);};
    if(stale){finish('Serviço cadastrado no catálogo. O orçamento mudou; nenhum item foi incluído.');return;}
    if(s===servicePending.stateAtStart)return;
    const {item:saved}=servicePending,item=s.items.find(item=>item.id===saved.id);
    if(!item)return;
    if(item.kind!=='service'||item.stock!==0||item.revision!==saved.revision||item.price!==saved.price||item.name!==saved.name||item.cost!==saved.cost){finish('Serviço cadastrado, mas seus dados mudaram. Confira no catálogo antes de incluir.');return;}
    if(lines.length>=50){finish('Serviço cadastrado. O orçamento atingiu 50 itens; nenhum item foi incluído.');return;}
    set(previous=>previous.some(line=>line.id===item.id)?previous:[...previous,{id:item.id,qty:'1',price:price(item.price)}]);
    finish('Serviço cadastrado e incluído no rascunho. Confira o orçamento antes de salvar.');
    requestAnimationFrame(()=>{reviewRef.current?.focus({preventScroll:true});reviewRef.current?.scrollIntoView({block:'start'});});
  },[servicePending,stale,s,lines.length]);
  function closeService(){setServicePending(undefined);setServiceOpen(false);if(dirty||calculator!==null)draft.markDirty();else draft.markClean();}
  function add(item:Item,qty=1){set(previous=>previous.length>=50||previous.some(l=>l.id===item.id)?previous:[...previous,{id:item.id,qty:String(qty),price:price(item.price)}]);}
  function addExternal(){
    if(lines.length>=50)return;
    const id=crypto.randomUUID();
    set(previous=>previous.length>=50?previous:[...previous,{id,qty:'1',price:'0,00',customerSupplied:true,externalName:''}]);
    requestAnimationFrame(()=>{
      reviewRef.current?.querySelector<HTMLInputElement>('[data-external-id="'+id+'"]')?.focus();
    });
  }
  function toggleCustomerPart(id:string,checked:boolean,item:Item){
    update(id,line=>{
      if(checked)return {...line,customerSupplied:true,restorePrice:line.price,price:'0,00'};
      const {customerSupplied,restorePrice,...rest}=line;
      return {...rest,price:restorePrice??price(item.price)};
    });
  }
  function update(id:string,fn:(line:DraftLine)=>DraftLine){set(previous=>previous.map(l=>l.id===id?fn(l):l));}
  function remove(id:string){set(previous=>previous.filter(l=>l.id!==id));if(calculator===id)setCalculator(null);}
  const values=lines.map(l=>({id:l.id,qty:+l.qty,price:cents(l.price)}));
  const subtotal=total(values),amount=total(values,cents(discount));
  const validValues=values.every((v,i)=>Number.isInteger(v.qty)&&v.qty>=1&&v.qty<=999&&Number.isInteger(v.price)&&(lines[i].customerSupplied?v.price===0:v.price>0));
  const validExternal=lines.every(l=>l.externalName===undefined||l.externalName.trim().length>=2&&l.externalName.trim().length<=180);
  const onlyCustomerParts=lines.length>0&&lines.every(l=>l.customerSupplied);
  const validTotal=validValues&&Number.isFinite(amount)&&amount>=0&&amount+(additional?approvedTotal(j):0)<=999999999;
  const missing=lines.some(l=>l.externalName===undefined&&!items.has(l.id));
  const validQuantities=values.every(v=>Number.isInteger(v.qty)&&v.qty>=1&&v.qty<=999);
  function applyTemplate(source:readonly QuoteTemplateLine[]){
    if(stale||saving||serviceOpen||serviceBusy||calculator!==null)throw new Error('Conclua o cálculo ou reabra o orçamento antes de aplicar um modelo.');
    if(!validQuantities)throw new Error('Confira as quantidades do rascunho antes de aplicar o modelo.');
    const result=templateAdditions([...source],selected,new Set(items.keys()),lines.length);
    if(result.limitExceeded)throw new Error('O modelo ultrapassa 50 itens. Nenhum item foi adicionado.');
    if(result.add.some(l=>!Number.isInteger(l.qty)||l.qty<1||l.qty>999))throw new Error('O modelo contém quantidade inválida. Nenhum item foi adicionado.');
    if(result.add.length){
      set(previous=>[...previous,...result.add.map(l=>({id:l.itemId,qty:String(l.qty),price:price(items.get(l.itemId)!.price)}))]);
    }
    return [result.add.length+' '+(result.add.length===1?'item adicionado':'itens adicionados'),result.duplicate.length?result.duplicate.length+' já no orçamento':'',result.missing.length?result.missing.length+' indisponíveis':''].filter(Boolean).join(' · ')+'. Confira preços e aplicação.';
  }
  const submitIssue=stale?'Reabra a ficha para salvar um orçamento atualizado.':serviceOpen?'Conclua ou feche o cadastro do serviço antes de salvar.':calculator!==null?'Aplique ou cancele o cálculo de mão de obra antes de salvar.':!lines.length?'Inclua uma peça ou serviço.':missing?'Remova o item indisponível antes de salvar.':onlyCustomerParts?'Inclua um serviço cobrado para salvar o orçamento.':!validValues||lines.length>50?'Confira quantidade e preço dos itens.':!validExternal?'Informe a descrição das peças do cliente (2 a 180 caracteres).':!validTotal||amount<=0?'Confira o desconto e o total positivo do orçamento.':'';
  const quickServiceAction=admin&&!serviceOpen?<Button variant={s.items.length?'outline':'default'} disabled={stale||calculator!==null||lines.length>=50} onClick={()=>{draft.markDirty();setServiceNotice('');setServiceOpen(true);}}><Plus size={16} aria-hidden/>Cadastrar serviço</Button>:null;
  const customerPartAction=<Button variant="outline" className="estimate-external-add" disabled={stale||serviceOpen||lines.length>=50} onClick={addExternal}><Plus size={16} aria-hidden/>Peça do cliente</Button>;
  return <Form className="estimate-form estimate-editor" dialogSize="expanded" titleTag={standalone?'h1':'h2'} title={(additional?'Adicional v':'Orçamento v')+(base+1)}
    submit={additional?'Salvar adicional':'Salvar orçamento'} disabled={!!submitIssue||saving||templateBusy||serviceBusy}
    run={async()=>{
      if(stale)throw new Error('O atendimento mudou. Reabra a ficha para elaborar outro orçamento.');
      if(serviceOpen||serviceBusy)throw new Error('Conclua ou feche o cadastro do serviço antes de salvar.');
      if(!lines.length)throw new Error('Inclua uma peça ou serviço.');
      if(lines.length>50||!validValues)throw new Error('Confira quantidade e preço dos itens.');
      if(!validExternal)throw new Error('Informe a descrição das peças do cliente (2 a 180 caracteres).');
      if(onlyCustomerParts)throw new Error('Inclua um serviço cobrado para salvar o orçamento.');
      if(!validTotal||amount<=0)throw new Error('Confira o desconto e o total do orçamento.');
      draft.markSaving();setSaving(true);
      try{
        await mutate('estimate',{jobId:j.id,base,additional,
          lines:lines.map(l=>({id:l.id,qty:+l.qty,price:readCash(l.price),...(l.customerSupplied?{customerSupplied:true}:{}),...(l.externalName!==undefined?{externalName:l.externalName.trim()}:{}),...(l.labor?{labor:l.labor}:{})})),discount:readCash(discount)});
        completed.current=true;draft.markClean();
        if(standalone)go('ficha/'+j.id);else close();
      }catch(error){
        if(error instanceof ApiProblem&&error.status===409)setConflict(true);
        if(dirty)draft.markDirty();else draft.markClean();throw error;
      }finally{setSaving(false);}
    }}>
    {stale&&<p className="warn" role="alert">O atendimento ou orçamento foi atualizado. Seu rascunho não pode substituir uma versão mais recente. Volte à ficha e confira a proposta atual.</p>}
    {additional?<p className="estimate-context">Adicione apenas o que será somado aos <strong>{money(approvedTotal(j))} já aprovados</strong>. O link anterior será invalidado; a OS aguarda nova decisão.</p>:current&&<p className="estimate-context">A versão anterior ficará no histórico. Seu link deixará de funcionar.</p>}
    <div className={"estimate-summary-band"+(lines.length?" has-items":"")}>
      <div aria-live="polite"><small>{lines.length===1?'1 item':lines.length+' itens'}<span> no orçamento</span></small><b>{additional?'Total adicional':'Total previsto'}</b></div>
      <strong aria-live="polite">{validTotal?money(amount):'Confira valores'}</strong>
      {!!lines.length&&<Button variant="secondary" className="estimate-review-jump" aria-label={'Revisar '+lines.length+(lines.length===1?' item':' itens')} onClick={()=>{reviewRef.current?.focus({preventScroll:true});reviewRef.current?.scrollIntoView({block:'start'});}}>Revisar</Button>}
    </div>
    {!!(s.quoteTemplates?.length||lines.some(line=>!line.customerSupplied))&&<QuoteTemplates selectedLines={values.filter((_,i)=>!lines[i].customerSupplied).map(v=>({id:v.id,qty:v.qty}))} existingIds={lines.map(l=>l.id)} currentCount={lines.length} disabled={saving||stale||serviceOpen||serviceBusy||calculator!==null}
      onApply={applyTemplate} onBusyChange={busy=>{if(busy)draft.markSaving();else if(dirty||calculator!==null||serviceOpen)draft.markDirty();else draft.markClean();setTemplateBusy(busy);}}/>}
    {!!recommendations.length&&<section className="estimate-recommendations" aria-label="Recomendações deste veículo">
      <div className="estimate-recommendations-head"><h3><ClipboardList aria-hidden/> Recomendações deste veículo</h3><small>{recommendations.length} pendentes</small></div>
      <p>Inclua apenas o que for pertinente agora. O preço é o do catálogo atual e a situação da recomendação não muda.</p>
      <ul>{recommendations.slice(0,recommendationLimit).map(r=>{
        const item=r.catalogItemId?items.get(r.catalogItemId):undefined,qty=r.qty,linked=!!item&&Number.isInteger(qty)&&qty!>=1&&qty!<=999;
        return <li key={r.id}><div><strong>{r.description}</strong><small>{r.status==='deferred'?'Adiada':'Em aberto'}{r.priority==='attention'?' · Atenção':''}{linked?' · '+item!.name+' · '+qty+' un. · '+money(item!.price)+'/un.':''}</small></div>
          {linked?selected.has(item!.id)?<small className="estimate-recommendation-selected">Já no orçamento</small>:<Button variant="outline" disabled={stale||saving||templateBusy||serviceBusy||serviceOpen||calculator!==null||lines.length>=50} onClick={()=>add(item!,qty!)}><Plus aria-hidden/> Incluir</Button>:<small className="estimate-recommendation-selected">Sem item aplicável</small>}
        </li>;
      })}</ul>
      {recommendations.length>recommendationLimit&&<Button variant="ghost" onClick={()=>setRecommendationLimit(v=>v+6)}>Mostrar mais recomendações</Button>}
    </section>}
    <div className="estimate-workspace" inert={saving||templateBusy}>
      <section className="estimate-pane estimate-library" aria-label="Catálogo local">
        <div className="estimate-pane-title"><h3><Package size={18} aria-hidden/>Catálogo local</h3><small>{s.items.length} cadastrados</small></div>
        {!!remainingCatalog.length&&<><SearchBox q={query} set={q=>{search(q);setLimit(6);}} placeholder="Nome, marca ou código" ariaLabel="Buscar no catálogo por nome, descrição, marca, código ou SKU"/>
        <FilterTabs label="Tipo de item" items={[{value:'all',label:'Todos',count:available.length},{value:'part',label:'Peças',count:available.filter(i=>i.kind==='part').length},{value:'service',label:'Serviços',count:available.filter(i=>i.kind==='service').length}] as const} value={filter} onValueChange={v=>{setFilter(v);setLimit(6);}}/></>}
        <div className="estimate-library-actions">{s.items.length?<>{customerPartAction}{quickServiceAction}</>:<>{quickServiceAction}{customerPartAction}</>}</div>
        {serviceNotice&&<p className="estimate-context" role="status">{serviceNotice}</p>}
        {serviceOpen&&(!servicePending?<QuickService disabled={stale||saving||templateBusy||calculator!==null} onBusyChange={busy=>{setServiceBusy(busy);if(busy)draft.markSaving();else draft.markDirty();}} onSaved={(item,stateAtStart)=>setServicePending({item,stateAtStart})} onClose={closeService}/>:<div className="estimate-service-pending" aria-busy={serviceBusy}><p role="status">Serviço cadastrado. Aguarde a atualização do catálogo para incluí-lo sem alterar um orçamento desatualizado.</p><Button variant="outline" disabled={serviceBusy} onClick={async()=>{draft.markSaving();setServiceBusy(true);try{await refresh();}finally{setServiceBusy(false);draft.markDirty();}}}>Atualizar catálogo</Button><Button variant="ghost" disabled={serviceBusy} onClick={()=>{closeService();setServiceNotice('Serviço cadastrado no catálogo, sem inclusão no orçamento.');}}>Continuar sem incluir</Button></div>)}
        {lines.length>=50&&<p className="warn">Limite de 50 itens por orçamento atingido.</p>}
        <div className="estimate-catalog-rows">
          {visible.slice(0,limit).map(item=><button type="button" className="estimate-catalog-row" key={item.id} disabled={stale||serviceOpen||lines.length>=50}
            onClick={()=>add(item)} aria-label={'Incluir '+item.name+(item.catalog?.brand?' '+item.catalog.brand+' '+(item.catalog.manufacturerCode??''):'')}>
            <ItemIcon kind={item.kind} name={item.name} identity={item.catalog} serviceIllustration={item.serviceReference?.illustrationKey}/>
            <span className="estimate-item-info"><b>{item.name}</b><ItemIdentity item={item}/><small>ID {key(item.id)}</small>
              <span className="estimate-item-meta"><strong>{money(item.price)}</strong>{item.kind==='part'&&<small data-stock={item.stock===0?'zero':item.stock<=2?'low':'ok'}>{item.stock===0?'Sem saldo':item.stock+' un. no estoque'}</small>}</span>
            </span><span className="estimate-add"><Plus aria-hidden size={18}/></span>
          </button>)}
          {!serviceOpen&&!visible.length&&<div className="estimate-no-results"><Search aria-hidden size={22}/><b>{!s.items.length?'Catálogo local vazio':!remainingCatalog.length?'Todos os itens do catálogo já incluídos':'Nenhum item encontrado'}</b><small>{!s.items.length?'Cadastre um serviço aqui ou acesse Peças e serviços para preparar o catálogo.':!remainingCatalog.length?'Você pode cadastrar outro serviço ou revisar as quantidades do orçamento.':'Altere a busca ou o tipo.'}</small>{remainingCatalog.length>0&&(query||filter!=='all')&&<Button variant="outline" onClick={()=>{search('');setFilter('all');setLimit(6);}}>Limpar filtros</Button>}</div>}
        </div>
        {visible.length>limit&&<Button variant="outline" className="estimate-more" onClick={()=>setLimit(n=>n+6)}>Mostrar mais ({visible.length-limit})</Button>}
      </section>
      <section className="estimate-pane estimate-selected" aria-label="Itens do orçamento" inert={serviceBusy} ref={reviewRef} tabIndex={-1}>
        <div className="estimate-pane-title"><h3><ClipboardList size={18} aria-hidden/>Itens selecionados</h3><small>{lines.length}/50</small></div>
        {!lines.length&&<div className="estimate-no-results"><ClipboardList size={26} aria-hidden/><b>Orçamento sem itens</b><small>Selecione peças e serviços no catálogo.</small></div>}
        <div className="estimate-line-list">
          {lines.map((line,i)=>{
            const item=items.get(line.id),value=values[i],external=line.externalName!==undefined,fromCustomer=!!line.customerSupplied,unitValid=Number.isInteger(value.price)&&(fromCustomer?value.price===0:value.price>0)&&Number.isInteger(value.qty)&&value.qty>0&&value.qty<=999;
            return <article className="estimate-line" key={line.id}>
              <div className="estimate-line-head"><div><b>{external?'Peça do cliente':item?.name??'Item não disponível'}</b>
                {external?<small>Não cadastrada no estoque da oficina</small>:item?<ItemIdentity item={item}/>:<small>Remova este item antes de salvar.</small>}</div>
                <Button variant="ghost" size="icon" aria-label={'Remover '+(external?(line.externalName||'peça do cliente'):item?.name??'item indisponível')} className="estimate-remove" onClick={()=>remove(line.id)}><Trash2 size={17}/></Button>
              </div>
              {external&&<label>Descrição da peça do cliente<input required minLength={2} maxLength={180} value={line.externalName} data-external-id={line.id} placeholder="Ex.: Pastilhas trazidas pelo cliente" onChange={e=>update(line.id,l=>({...l,externalName:e.target.value}))}/></label>}
              {item?.kind==='part'&&!external&&<Checkbox className="estimate-customer-toggle" isSelected={fromCustomer} onChange={checked=>toggleCustomerPart(line.id,checked,item)}>Peça fornecida pelo cliente</Checkbox>}
              {fromCustomer&&<div className="estimate-customer-note"><Package size={16} aria-hidden/><span><b>Fornecida pelo cliente</b><small>Sem cobrança da peça e sem baixa no estoque.</small></span></div>}
              {item?.kind==='part'&&item.catalog&&<details className="estimate-item-detail"><summary>Identificação da peça</summary><IdentityText identity={item.catalog} compact/></details>}
              <div className="estimate-line-fields">
                <label>Qtd.<input type="number" required min="1" max="999" value={line.qty} onChange={e=>update(line.id,l=>({...l,qty:e.target.value}))}/></label>
                {fromCustomer?<div className="estimate-customer-unit"><small>Unitário</small><strong>R$ 0,00</strong></div>:<label>Unitário (R$)<input inputMode="decimal" maxLength={10} required value={line.price} onChange={e=>update(line.id,l=>({id:l.id,qty:l.qty,price:e.target.value}))}/></label>}
                <div className="estimate-line-total"><small>Subtotal</small><strong>{unitValid?money(value.qty*value.price):'—'}</strong></div>
              </div>
              {item?.kind==='part'&&!fromCustomer&&item.stock<value.qty&&<div className="estimate-stock-warning"><AlertTriangle size={15} aria-hidden/><span>Só há {item.stock} un. Reponha antes da execução.</span></div>}
              {item?.kind==='service'&&!fromCustomer&&<div className="estimate-labor">
                {line.labor&&<small className="estimate-labor-applied"><Clock3 size={14} aria-hidden/>{laborDurationLabel(line.labor.minutes)} × {money(line.labor.rateCents)}/h por unidade</small>}
                {calculator===line.id?<LaborCalculator key={line.id} labor={line.labor} defaultRate={s.shopSettings?.hourlyRateCents} onApply={labor=>{update(line.id,l=>({...l,labor,price:price(laborPrice(labor.minutes,labor.rateCents))}));setCalculator(null);}} onCancel={()=>setCalculator(null)}/>:<Button variant="outline" className="estimate-labor-toggle" disabled={calculator!==null} onClick={()=>setCalculator(line.id)}><Clock3 size={15} aria-hidden/>{line.labor?'Recalcular por tempo':'Calcular por tempo'}</Button>}
              </div>}
            </article>;
          })}
        </div>
        <div className="estimate-totals">
          <div className="estimate-total-row"><span>Subtotal dos itens</span><b>{validValues?money(subtotal):'—'}</b></div>
          <label className="estimate-discount">Desconto (R$)<input required inputMode="decimal" maxLength={10} value={discount} onChange={e=>change(e.target.value)}/></label>
          <div className="estimate-final-total"><span>{additional?'Total adicional':'Total do orçamento'}</span><strong aria-live="polite">{validTotal?money(amount):'Confira valores'}</strong></div>
          {additional&&validTotal&&<small>Total com os já aprovados: {money(amount+approvedTotal(j))}</small>}

        </div>
      </section>
    </div>
    {submitIssue&&<small className="estimate-submit-note" role="status">{submitIssue}</small>}
  </Form>;
}
