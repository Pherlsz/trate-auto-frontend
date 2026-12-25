import {normalizeSearchText as normalized} from '@/lib/search-text';
import {useMemo,useRef,useState,type FormEvent,type MouseEvent,type KeyboardEvent} from 'react';
import {CarFront,ChevronRight,ClipboardList,History,Package,Search,UserRound,Wrench,type LucideIcon} from 'lucide-react';
import {ButtonLink} from '@/components/base/buttons/button';
import {SearchBox,go,key,useFlow} from '@/ui';
import {matchesLocalItem} from '@/lib/item-search';
import {vehicleMatches,normalizedPhone as digits} from '@/lib/registry-search';
import {stages,terminalVehicleStages,type Item,type Stage,type State} from '../../../shared/domain.ts';
import './global-search.css';

type Result={route:string;title:string;description:string;icon:LucideIcon;score:number;stage?:Stage};
type Group={title:string;results:Result[]};
const limit=6;
const compact=(text:string)=>normalized(text).replace(/[^a-z0-9]/g,'');
function rankText(query:string,fields:string[]){
  const q=normalized(query),values=fields.filter(Boolean).map(normalized);
  if(!q||!values.length)return -1;
  if(values.some(value=>value===q))return 100;
  if(values.some(value=>value.startsWith(q)))return 85;
  if(values.some(value=>value.includes(q)))return 70;
  return q.split(/\s+/).every(word=>values.some(value=>value.includes(word)))?55:-1;
}
function rankCode(query:string,fields:string[]){
  const q=compact(query);
  if(q.length<2)return -1;
  const values=fields.filter(Boolean).map(compact);
  if(values.some(value=>value===q))return 145;
  if(values.some(value=>value.startsWith(q)))return 110;
  if(values.some(value=>value.includes(q)))return 85;
  return -1;
}
function rankReference(query:string,id:string,order?:string){
  const ref=query.trim().replace(/^(?:os|ficha)(?:\s+|\s*#)\s*/i,'').replace(/^#/,'');
  // References are hexadecimal IDs; ordinary model/name fragments should not
  // accidentally match random UUID substrings in every atendimento.
  if(!/^[\da-f-]{3,}$/i.test(ref))return -1;
  return rankCode(ref,[id,key(id),...(order?[order,key(order)]:[])]);
}
function rankPhone(query:string,phone:string){
  if(!/^[+\-()\d\s]+$/.test(query.trim()))return -1;
  const q=digits(query),value=digits(phone);
  if(q.length<2)return -1;
  if(value===q)return 130;
  if(value.startsWith(q))return 100;
  return value.includes(q)?75:-1;
}
const join=(values:(string|undefined)[])=>values.filter(Boolean).join(' · ');
const ordered=(results:Result[])=>results.filter(item=>item.score>=0).sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title,'pt-BR')||a.description.localeCompare(b.description,'pt-BR'));
function itemCodes(item:Item){
  const c=item.catalog;
  return [c?.manufacturerCode,c?.localSku,c?.catalogSku,...(c?.crossReferences??[]).map(ref=>ref.code)].filter((value):value is string=>!!value);
}

/** All results are from the current authorized state. No external search,
 * persisted query history, price, cost, private notes or full phone display. */
function searchGroups(s:State,q:string):Group[]{
  const clients=new Map(s.clients.map(client=>[client.id,client]));
  const visits:Result[]=s.jobs.map(job=>{
    const client=clients.get(job.clientId);
    return {route:'ficha/'+job.id,title:job.model,description:join([job.plate,client?.name,job.order?'OS #'+key(job.order):'Ficha #'+key(job.id)]),
      icon:terminalVehicleStages.includes(job.stage)?History:ClipboardList,stage:job.stage,
      score:Math.max(rankCode(q,[job.plate]),rankText(q,[job.model,client?.name??'']),rankReference(q,job.id,job.order))};
  });
  const byClient=new Map<string,typeof s.vehicles>();
  for(const vehicle of s.vehicles){const group=byClient.get(vehicle.clientId)??[];group.push(vehicle);byClient.set(vehicle.clientId,group);}
  const vehicles:Result[]=s.vehicles.map(vehicle=>{
    const client=clients.get(vehicle.clientId);
    const score=Math.max(rankCode(q,[vehicle.plate]),rankText(q,[vehicle.model,client?.name??'']),rankPhone(q,client?.phone??''),vehicleMatches(q,vehicle,client)?45:-1);
    return {route:'clientes/veiculo/'+vehicle.id,title:vehicle.model,description:join([vehicle.plate,client?.name]),icon:CarFront,score};
  });
  const contacts:Result[]=s.clients.map(client=>{
    const cars=byClient.get(client.id)??[];
    const bestPlate=cars.map(vehicle=>({vehicle,score:rankCode(q,[vehicle.plate])})).sort((a,b)=>b.score-a.score)[0];
    const phoneScore=rankPhone(q,client.phone);
    const description=phoneScore>=0?'Telefone final '+digits(client.phone).slice(-4)
      :bestPlate&&bestPlate.score>=0?join([bestPlate.vehicle.plate,bestPlate.vehicle.model])
      :cars.length?cars.length+' '+(cars.length===1?'veículo cadastrado':'veículos cadastrados'):'Sem veículo cadastrado';
    return {route:'clientes/cliente/'+client.id,title:client.name,description,icon:UserRound,
      score:Math.max(rankText(q,[client.name]),phoneScore,bestPlate?.score??-1)};
  });
  const catalog:Result[]=s.items.map(item=>{
    const c=item.catalog,kind=item.kind==='part'?'Peça':'Serviço';
    const related=c?.crossReferences?.find(ref=>rankCode(q,[ref.code])>=85);
    const codes=[c?.manufacturerCode?'MPN '+c.manufacturerCode:undefined,c?.localSku?'SKU '+c.localSku:undefined, c?.catalogSku&&c.catalogSku!==c.localSku?'SKU ref. '+c.catalogSku:undefined,related?'Ref. '+related.code:undefined];
    return {route:'catalogo/item/'+item.id,title:item.name,description:join([kind,c?.brand,...codes]),icon:item.kind==='part'?Package:Wrench,
      score:Math.max(rankText(q,[item.name,c?.brand??'']),rankCode(q,itemCodes(item)),matchesLocalItem(q,item)?45:-1)};
  });
  return [
    {title:'Atendimentos ativos',results:ordered(visits.filter(result=>result.stage!==undefined&&!terminalVehicleStages.includes(result.stage)))},
    {title:'Histórico de atendimentos',results:ordered(visits.filter(result=>result.stage!==undefined&&terminalVehicleStages.includes(result.stage)))},
    {title:'Veículos',results:ordered(vehicles)},
    {title:'Clientes',results:ordered(contacts)},
    {title:'Peças e serviços',results:ordered(catalog)},
  ].filter(group=>group.results.length>0);
}

function ResultLink({result,onSelect}:{result:Result;onSelect:(route:string)=>void}){
  const Icon=result.icon;
  function activate(event:MouseEvent<HTMLAnchorElement>){
    // Modified link clicks retain ordinary browser behavior without
    // changing the current page or dismissing its draft.
    if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.defaultPrevented)return;
    event.preventDefault();onSelect(result.route);
  }
  return <ButtonLink variant="ghost" className="global-search-result" href={'#'+result.route} onClick={activate}>
    <span className="global-search-result-icon"><Icon aria-hidden/></span>
    <span className="global-search-result-copy"><strong>{result.title}</strong><small>{result.description}</small></span>
    {result.stage&&<span className="global-search-result-stage" data-stage={result.stage}>{stages[result.stage]}</span>}
    <ChevronRight className="global-search-chevron" aria-hidden/>
  </ButtonLink>;
}

/** Render as the existing Office Dialog's child. Dialog supplies focus and Esc;
 * hash router supplies the existing unsaved-draft confirmation exactly once. */
export function GlobalSearch(){
  const {s,close}=useFlow();
  const [q,set]=useState('');
  const resultsRef=useRef<HTMLDivElement>(null),searchRef=useRef<HTMLFormElement>(null);
  const enough=q.trim().length>=2;
  const groups=useMemo(()=>enough?searchGroups(s,q):[],[s,q,enough]);
  const total=groups.reduce((sum,group)=>sum+group.results.length,0);
  const choose=(route:string)=>{close();go(route);};
  const resultLinks=()=>Array.from(resultsRef.current?.querySelectorAll<HTMLAnchorElement>('a[href]')??[]);
  const focusSearch=()=>searchRef.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus({preventScroll:true});
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(total===1){const only=groups[0]?.results[0];if(only)choose(only.route);return;}
    resultLinks()[0]?.focus();
  }
  function navigateResults(event:KeyboardEvent<HTMLDivElement>){
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    const links=resultLinks(),at=links.indexOf(document.activeElement as HTMLAnchorElement);
    if(at<0||!links.length)return;
    event.preventDefault();
    if(event.key==='Home'){links[0].focus();return;}
    if(event.key==='End'){links.at(-1)?.focus();return;}
    if(event.key==='ArrowUp'&&at===0){focusSearch();return;}
    links[Math.min(links.length-1,Math.max(0,at+(event.key==='ArrowDown'?1:-1)))]?.focus();
  }
  return <section className="global-search" aria-labelledby="dialog-title">
    <header className="global-search-header">
      <h2 id="dialog-title">Buscar na oficina</h2>
      <form ref={searchRef} onSubmit={submit} className="global-search-input" onKeyDownCapture={event=>{
        // Native search fields consume the first Escape to clear their value.
        // The command palette promises Escape closes, even with a filled query.
        if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
        if(event.key==='ArrowDown'||event.key==='ArrowUp'){
          const links=resultLinks();if(!links.length)return;
          event.preventDefault();(event.key==='ArrowDown'?links[0]:links.at(-1))?.focus();
        }
      }}>
        <SearchBox q={q} set={set} placeholder="Placa, cliente, OS ou peça" ariaLabel="Placa, cliente, OS ou peça"/>
      </form>
    </header>
    <div ref={resultsRef} className="global-search-results" onKeyDown={navigateResults}>
      <p className="sr-only" role="status">{enough?total?total+' '+(total===1?'resultado encontrado':'resultados encontrados'):'Nenhum resultado encontrado':''}</p>
      {!enough?<div className="global-search-empty"><Search aria-hidden/><p>{q.trim()?'Digite pelo menos dois caracteres.':'Encontre um atendimento, veículo, cliente ou item do catálogo.'}</p></div>
      :!total?<div className="global-search-empty"><Search aria-hidden/><h3>Nenhum resultado</h3><p>Confira o texto ou tente a placa, o nome ou o código da peça.</p></div>
      :<>
        {groups.map(group=><section className="global-search-group" key={group.title}>
          <h3>{group.title}<span>{group.results.length}</span></h3>
          <ul>{group.results.slice(0,limit).map(result=><li key={result.route}><ResultLink result={result} onSelect={choose}/></li>)}</ul>
          {group.results.length>limit&&<small className="global-search-more">+{group.results.length-limit} {group.results.length-limit===1?'resultado':'resultados'}. Refine a busca.</small>}
        </section>)}
      </>}
    </div>
    <footer className="global-search-footer"><span><kbd>↑</kbd><kbd>↓</kbd><kbd>Tab</kbd> navegar <kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> fechar</span></footer>
  </section>;
}
