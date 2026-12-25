import {useMemo} from 'react';
import {SearchSelect} from './components/ui/search-select.tsx';
import {ChoiceSelect} from './components/ui/choice-select.tsx';
import {displayFamily,fitmentPeriod,type CatalogEvidence,type CatalogProduct,type ItemIdentity,type SupplierQuote} from '../shared/catalog.ts';
import {money} from '../shared/domain.ts';
import {fitmentLookupOptions,type FitmentQuery,type FitmentResult} from '../shared/catalog-fitment.ts';

export function referenceIdentity(product:CatalogProduct):ItemIdentity{
 return {referenceId:product.id,family:product.family,brand:product.brand,manufacturerCode:product.manufacturerCode,
   catalogSku:product.catalogSku,manufacturerEvidence:product.manufacturerEvidence,fitments:product.fitments,image:product.image,crossReferences:product.crossReferences};
}
export function SourceEvidence({source}:{source:CatalogEvidence}){
 return <small className="catalog-source"><a href={source.sourceUrl} target="_blank" rel="noopener noreferrer">{source.title}</a> · consultado em {source.checkedAt.split('-').reverse().join('/')}</small>;
}
export function IdentityText({identity,part=true,compact=false}:{identity?:ItemIdentity;part?:boolean;compact?:boolean}){
 if(!part)return null;
 const verified=!!identity?.referenceId&&!!identity.manufacturerEvidence;
 return <div className="catalog-identity">
   {(identity?.brand||identity?.manufacturerCode)&&<small>{identity.brand||'Marca não informada'}{identity.manufacturerCode&&' · Código fabricante: '+identity.manufacturerCode}</small>}
   {identity?.localSku&&<small>SKU interno: {identity.localSku}</small>}
   {identity?.catalogSku&&<small>SKU do catálogo: {identity.catalogSku}</small>}
   {!compact&&<small>{displayFamily(identity?.family)}</small>}
   <small className={verified?'catalog-verified':'muted'}>{verified?'Identidade documentada no catálogo':identity?.brand||identity?.manufacturerCode?'Identidade informada pela oficina · não verificada':'Peça genérica · código do fabricante não confirmado'}</small>
   {!compact&&identity?.manufacturerEvidence&&<SourceEvidence source={identity.manufacturerEvidence}/>}
   {!compact&&!!identity?.crossReferences?.length&&<details>
     <summary>Referências cruzadas ({identity.crossReferences.length})</summary>
     <p className="muted">A pesquisa por outro código não altera a identidade, preço ou estoque desta peça.</p>
     {identity.crossReferences.map(r=><div key={r.kind+r.brand+r.code}>
       <small>{r.kind==='predecessor'?'Código anterior indicado pelo fabricante':'Referência original (OE)'}: {r.brand} · {r.code}</small>
       <SourceEvidence source={r.evidence}/>
     </div>)}
   </details>}
 </div>;
}
export function ApplicationDetails({identity}:{identity?:ItemIdentity}){
 const entries=identity?.fitments??[];
 return <div className="catalog-applications">
   {identity?.applicationNote&&<small>Aplicação informada pela oficina (não verificada): {identity.applicationNote}</small>}
   {entries.length?<details>
     <summary>Aplicações documentadas ({entries.length}) · aplicação não confirmada</summary>
     <p className="muted">Confirme motor, versão e período de produção antes de instalar.</p>
     <ul className="fitment-list">{entries.map((f,i)=><li key={i}>
       <strong>{f.make} {f.model}</strong>
       <small>{fitmentPeriod(f)}{f.engine?' · '+f.engine:''}{f.variant?' · '+f.variant:''}</small>
       <SourceEvidence source={f.evidence}/>
     </li>)}</ul>
   </details>:<small>Sem aplicação documentada. Compatibilidade não confirmada.</small>}
 </div>;
}
export function SupplierQuotesView({offers}:{offers?:SupplierQuote[]}){
 if(!offers?.length)return null;
 return <details className="catalog-suppliers">
   <summary>Fornecedores/cotações ({offers.length}) · Gestão</summary>
   {offers.map((q,i)=><div className="catalog-offer" key={i}>
    <strong>{q.supplier}</strong>
    <small>{q.supplierSku?'SKU fornecedor: '+q.supplierSku:'Sem código de fornecedor'}</small>
    <small>{q.priceCents!==undefined?money(q.priceCents):'Preço de compra não cotado'}{q.quotedAt?' · '+q.quotedAt.split('-').reverse().join('/'):''}</small>
    {q.reference&&<small>Referência: {q.reference}</small>}
   </div>)}
 </details>;
}


export const invalidProductionYear=(value:FitmentQuery)=>value.productionYear!==undefined&&(!Number.isInteger(value.productionYear)||value.productionYear<1886||value.productionYear>new Date().getFullYear());

export function FitmentLookup({products,value,onChange}:{products:CatalogProduct[];value:FitmentQuery;onChange:(value:FitmentQuery)=>void}){
 const options=useMemo(()=>fitmentLookupOptions(products),[products]);
 if(!options.length)return null;
 const selected=options.find(o=>o.make===value.make&&o.model===value.model);
 const engines=selected?Object.keys(selected.engines):[];
 const variants=selected&&value.engine?selected.engines[value.engine]??[]:[];
 return <details className="catalog-fitment-lookup" open={!!selected||undefined}>
   <summary>Conferir aplicação por veículo</summary>
   <p className="muted">Informe o ano de <strong>fabricação</strong>, não o ano-modelo. A busca documental é limitada; confirme chassi e código original antes de instalar.</p>
   <div className="grid">
        <SearchSelect label="Veículo na consulta" value={selected?selected.make+'|'+selected.model:''} onValueChange={key=>{
     const option=options.find(o=>o.make+'|'+o.model===key);
     onChange(option?{make:option.make,model:option.model}:{make:'',model:''});
    }} options={[{value:'',label:'Todos os produtos (sem consulta)'},...options.map(o=>({value:o.make+'|'+o.model,label:o.make+' '+o.model,group:o.make}))]}/>
    <label>Ano de fabricação<input type="number" inputMode="numeric" step="1" min="1886" max={new Date().getFullYear()} disabled={!selected} aria-invalid={invalidProductionYear(value)} value={value.productionYear??''} onChange={e=>onChange({...value,productionYear:e.target.value?Number(e.target.value):undefined,productionMonth:e.target.value?value.productionMonth:undefined})}/>{invalidProductionYear(value)&&<small className="late" role="status">Informe um ano inteiro de 1886 a {new Date().getFullYear()}.</small>}</label>
        <ChoiceSelect label="Mês de fabricação (quando necessário)" disabled={!selected||!value.productionYear||invalidProductionYear(value)} value={String(value.productionMonth??'')} onValueChange={key=>onChange({...value,productionMonth:key?Number(key):undefined})} options={[{value:'',label:'Não informado'},...Array.from({length:12},(_,i)=>({value:String(i+1),label:String(i+1).padStart(2,'0')}))]}/>
        <ChoiceSelect label="Motor" disabled={!selected} value={value.engine??''} onValueChange={key=>onChange({...value,engine:key||undefined,variant:undefined})} options={[{value:'',label:'Não informado'},...engines.map(engine=>({value:engine,label:engine}))]}/>
    {!!variants.length&&    <ChoiceSelect label="Versão/câmbio documentados" value={value.variant??''} onValueChange={key=>onChange({...value,variant:key||undefined})} options={[{value:'',label:'Não informado'},...variants.map(variant=>({value:variant,label:variant}))]}/>}
   </div>
   {!!selected&&<button type="button" onClick={()=>onChange({make:'',model:''})}>Limpar consulta</button>}
 </details>;
}

export function FitmentCheck({result}:{result:FitmentResult}){
 if(result.status==='not-documented')return null;
 return <div className="catalog-fitment-check">
  <small className={result.status==='documented'?'catalog-verified':'muted'}>
   {result.status==='documented'?'Correspondência documental para os dados informados':'Dados insuficientes para confirmar correspondência documental'}
  </small>
  {result.status==='documented'&&result.matches.map((f,i)=><small key={i}>{f.engine} · {fitmentPeriod(f)} <SourceEvidence source={f.evidence}/></small>)}
  <small>Confira a peça, a versão, o código original e o veículo antes da instalação.</small>
 </div>;
}

