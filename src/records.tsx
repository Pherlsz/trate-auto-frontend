import {isPendingRecommendation} from '../shared/recommendations.ts';
import './crm-v6.css';
import {Button} from '@/components/ui/button';
import {Badge as StatusBadge} from '@/components/ui/badge';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {confirmLeaveDraft} from './navigation-draft';
import {FilterTabs} from '@/components/ui/filter-tabs';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {EmptyState} from '@/components/ui/empty-state';
import {SearchSelect} from '@/components/ui/search-select';
import {Dropdown,DropdownTrigger,DropdownPopover,DropdownGroup,DropdownItem} from '@/components/base/dropdown/dropdown';
import {clientCsvRows,vehicleCsvRows,vehicleHistoryCsvRows} from '@/lib/registry-csv';
import {businessToday} from '../shared/business-date.ts';
import {vehicleHistory,type Vehicle,type Client} from '../shared/domain.ts';
import type {Appointment} from '../shared/agenda.ts';
import {normalizedPhone,prettyPhone,contactMatches,vehicleMatches,rankVehicles,type Visits} from '@/lib/registry-search';
import {useRegistryIndex} from '@/lib/use-registry-index';
import {ClientFinancialAction} from '@/components/application/client-financial-overview';
import {RegisteredVehicleArt,HistoryList,RegistryEdits} from '@/components/application/vehicle-identity';
import {Contact,VehicleFields,contactData,vehicleData} from '@/components/application/registry-fields';
import {useMemo,useRef,useState} from 'react';
import {Pencil,Plus,ChevronRight,X,CarFront,Users,Clock3,CalendarDays,Download,ChevronDown} from 'lucide-react';
import {Form,go,useFlow,SearchBox,Plate,fmt,Badge,csv} from './ui.tsx';

function EditContact({ client,forVehicle=false }: { client?: Client;forVehicle?:boolean }) {
  const { mutate, close, open, s } = useFlow();
  const [submitting,setSubmitting]=useState(false);
  const [dirty,setDirty]=useState(false);
  const completed=useRef(false);
  const draft=useNavigationDraft({dirty:!completed.current&&dirty,saving:!completed.current&&submitting,scope:'dialog'});
  function markDirty(){draft.markDirty();setDirty(true);}
  return (
    <Form
      title={client ? 'Editar cliente' : 'Novo cliente'}
      submit={forVehicle?"Salvar e continuar":"Salvar cliente"}
      run={async (d) => {
        draft.markSaving();setSubmitting(true);
        try{
          const saved=await mutate<Client>('client', { id: client?.id, expectedRevision:client?client.revision??0:undefined, ...contactData(d) });
          completed.current=true;draft.markClean();
          if(forVehicle||d.addVehicle)open(<EditVehicle clientId={saved.id}/>);else close();
        }catch(error){if(dirty)draft.markDirty();else draft.markClean();throw error;}finally{setSubmitting(false);}
      }}
    >
      <div className="stack" inert={submitting} onChangeCapture={markDirty}><Contact client={client} onExisting={!client?id=>{const found=s.clients.find(c=>c.id===id);if(found&&confirmLeaveDraft('dialog')){completed.current=true;draft.markClean();open(forVehicle?<EditVehicle key={found.id} clientId={found.id}/>:<EditContact key={found.id} client={found}/>);}}:undefined}/></div>
      {client&&<small className="field-tip">As informações de contato serão atualizadas neste cadastro. As fichas de serviços existentes serão preservadas.</small>}
      {!forVehicle&&<Button variant="outline" type="submit" name="addVehicle" value="1" disabled={submitting}><Plus/>{submitting?'Salvando…':'Salvar e adicionar veículo'}</Button>}

    </Form>
  );
}
function EditVehicle({ clientId, vehicle }: { clientId: string; vehicle?: Vehicle }) {
  const { mutate, close, s,open } = useFlow();
  const [submitting,setSubmitting]=useState(false);
  const [dirty,setDirty]=useState(false);
  const completed=useRef(false);
  const draft=useNavigationDraft({dirty:!completed.current&&dirty,saving:!completed.current&&submitting,scope:'dialog'});
  function markDirty(){draft.markDirty();setDirty(true);}
  const owner=s.clients.find(c=>c.id===clientId);
  const history=vehicle?vehicleHistory(s.jobs,vehicle.id):[];
  return (
    <Form
      title={vehicle ? 'Editar veículo' : 'Novo veículo'}
      submit="Salvar veículo"
      run={async (d) => { draft.markSaving();setSubmitting(true); try { await mutate('car', { id: vehicle?.id, expectedRevision:vehicle?vehicle.revision??0:undefined, clientId, ...vehicleData(d) }); completed.current=true;draft.markClean();close(); } catch(error){if(dirty)draft.markDirty();else draft.markClean();throw error;} finally { setSubmitting(false); } }}
    >
      <div className="crm-summary"><b>Cliente: {owner?.name}</b><small>{vehicle?'Edite os dados atuais; fichas e leituras anteriores não serão alteradas.':'O veículo será vinculado a este cliente.'}</small>{history[0]&&<small>Última entrada: {history[0].km.toLocaleString('pt-BR')} km em {fmt(history[0].created)}</small>}</div>
      <div className="stack" inert={submitting} onChangeCapture={markDirty}><VehicleFields vehicle={vehicle} onDraftChange={markDirty} onExistingVehicle={id=>{const found=s.vehicles.find(v=>v.id===id);if(found&&confirmLeaveDraft('dialog')){completed.current=true;draft.markClean();open(<EditVehicle key={found.id} clientId={found.clientId} vehicle={found}/>);}}} /></div>
    </Form>
  );
}
type DirectoryFilter='all'|'available'|'active'|'new';
function DirectoryVehicle({v,client,visit,scheduled,showOwner=true,recommendationCount=0}:{v:Vehicle;client?:Client;visit?:Visits;scheduled?:Appointment;showOwner?:boolean;recommendationCount?:number}){
  const {open}=useFlow();
  const history=visit?.jobs??[],latest=history[0],active=visit?.active;
  // Closed disclosures need only their count. Mount on first open, retaining nested edit state on close.
  const [historyViewed,setHistoryViewed]=useState(false);
  const phone=client?normalizedPhone(client.phone):'';
  const nextAction=active?'Abrir ficha atual':scheduled?'Receber agendamento':'Dar entrada';
  const scheduleAction=scheduled?'Ver agendamento':'Agendar visita';
  return <article className={"crm-directory-vehicle sub stack"+(showOwner?"":" is-grouped")}>
    <div className="crm-directory-row">
      <div className="crm-directory-identity">
        <RegisteredVehicleArt v={v}/><Plate value={v.plate} plateStyle={v.plateStyle}/>
        <div><h3>{v.model} · {v.year}</h3>{v.color&&<small>{v.color}</small>}</div>
      </div>
      {showOwner&&<div className="crm-directory-owner"><small>Cliente</small><strong>{client?.name??'Cliente não localizado'}</strong>{client&&<small>{/^\d{10,11}$/.test(phone)?<a className="crm-phone-link" href={'tel:+55'+phone} aria-label={'Ligar para '+client.name+' · '+prettyPhone(client.phone)}>{prettyPhone(client.phone)}</a>:prettyPhone(client.phone)}</small>}</div>}
      <div className="crm-directory-reading"><small>Última leitura</small>{latest?<><strong>{latest.km.toLocaleString('pt-BR')} km</strong><small>{fmt(latest.created)}</small></>:<strong>Sem histórico</strong>}</div>
      <div className="crm-directory-status">{active?<Badge stage={active.stage}/>:scheduled?<StatusBadge variant="secondary">Agendado</StatusBadge>:<span className="crm-available">Disponível</span>}{scheduled&&!active&&<small>{fmt(scheduled.startsAt)}</small>}
        {recommendationCount>0&&(active||latest?<a className="crm-recommendation-link" href={'#ficha/'+(active??latest)!.id} aria-label={'Ver '+recommendationCount+' '+(recommendationCount===1?'recomendação':'recomendações')+' · '+v.plate}>{recommendationCount} {recommendationCount===1?'recomendação':'recomendações'}</a>:<small>{recommendationCount} {recommendationCount===1?'recomendação':'recomendações'}</small>)}
      </div>
      <div className="crm-directory-actions">
        {client&&<Button variant="ghost" size="icon" type="button" className="icon" aria-label={'Editar veículo · '+v.model+' · '+v.plate} title="Editar veículo" onClick={()=>open(<EditVehicle vehicle={v} clientId={client.id}/>)}><Pencil aria-hidden size={17}/></Button>}
        <Button variant="outline" type="button" className="crm-directory-open" aria-label={nextAction+' · '+v.plate} onClick={()=>go(active?'ficha/'+active.id:scheduled?'chegada/'+scheduled.id+'/'+scheduled.version:'entrada/'+v.id)}>{nextAction}<ChevronRight aria-hidden size={16}/></Button>
      </div>
    </div>
    <div className="crm-directory-footer">
      {(history.length>0||!!v.edits?.length)&&<details className="crm-directory-history" onToggle={e=>{if(e.currentTarget.open&&!historyViewed)setHistoryViewed(true);}}>
        <summary><Clock3 aria-hidden size={15}/> Atendimentos ({history.length}){latest&&<span> · {latest.reason}</span>}</summary>
        {historyViewed&&<>{history.length>0&&<HistoryList jobs={history}/>}<RegistryEdits record={v}/></>}
      </details>}
      <Button variant="ghost" className="crm-directory-schedule" type="button" aria-label={scheduleAction+' · '+v.plate} title={scheduleAction} onClick={()=>go('agenda/veiculo/'+v.id)}><CalendarDays size={17} aria-hidden/><span className="crm-directory-schedule-label">{scheduleAction}</span></Button>
    </div>
  </article>;
}
function PickVehicleOwner(){
  const {s,open}=useFlow();
  return <Form title="Proprietário do veículo" submit="Continuar" disabled={!s.clients.length} run={async d=>{
    const found=s.clients.find(c=>c.id===d.clientId);if(!found)throw Error('Selecione um cliente existente.');
    open(<EditVehicle clientId={found.id}/>);
  }}>
    {!!s.clients.length&&<SearchSelect label="Cliente" name="clientId" required placeholder="Nome ou telefone" options={s.clients.map(c=>({value:c.id,label:c.name+' · '+prettyPhone(c.phone),keywords:c.phone}))}/>}
    <Button variant="outline" type="button" onClick={()=>open(<EditContact forVehicle/>)}><Plus/>Novo cliente</Button>
  </Form>;
}
export function Clients({initialVehicleId,initialClientId}:{initialVehicleId?:string;initialClientId?:string}={}) {
  const {s,open,admin}=useFlow();
  const [exportOpen,setExportOpen]=useState(false);
  const [q,set]=useState('');
  const [target,setTarget]=useState<{kind:'vehicle'|'client';id:string}|null>(()=>initialVehicleId!==undefined?{kind:'vehicle',id:initialVehicleId}:initialClientId!==undefined?{kind:'client',id:initialClientId}:null);
  const [view,setView]=useState<'vehicles'|'clients'>(()=>initialVehicleId===undefined&&initialClientId!==undefined?'clients':'vehicles');
  const [filter,setFilter]=useState<DirectoryFilter>('all');
  const [sort,setSort]=useState<'recent'|'plate'|'model'>('recent');
  const [expanded,setExpanded]=useState<Record<string,boolean>>({});
  const {owners,visits,scheduledByVehicle:scheduledVehicles}=useRegistryIndex(s);
  const pendingRecommendations=useMemo(()=>{const counts=new Map<string,number>();for(const r of s.recommendations??[])if(isPendingRecommendation(r))counts.set(r.vehicleId,(counts.get(r.vehicleId)??0)+1);return counts;},[s.recommendations]);
  const byClient=useMemo(()=>{
    const map=new Map<string,Vehicle[]>();
    for(const v of s.vehicles){const rows=map.get(v.clientId)??[];rows.push(v);map.set(v.clientId,rows);}
    return map;
  },[s.vehicles]);
  const matched=useMemo(()=>view==='vehicles'?rankVehicles(target?.kind==='vehicle'?s.vehicles.filter(v=>v.id===target.id):s.vehicles,owners,visits,q,sort):[],[view,s.vehicles,owners,visits,q,target,sort]);
  let activeCount=0,newCount=0;
  for(const v of matched){
    const visit=visits.get(v.id);
    if(visit?.active)activeCount++;
    if(!visit?.jobs.length)newCount++;
  }
  const availableCount=matched.length-activeCount;
  const vehicles=matched.filter(v=>filter==='all'||filter==='active'&&!!visits.get(v.id)?.active||filter==='available'&&!visits.get(v.id)?.active||filter==='new'&&!visits.get(v.id)?.jobs.length);
  const clients=useMemo(()=>view==='clients'?s.clients.flatMap(c=>{
    if(target?.kind==='client'&&c.id!==target.id)return [];
    const cars=byClient.get(c.id)??[],contact=contactMatches(q,c);
    const visible=contact?cars:cars.filter(v=>vehicleMatches(q,v,c));
    return contact||visible.length?[{...c,cars,visible}]:[];
  }).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')):[],[view,s.clients,target,q,byClient]);
  const selectionCount=view==='vehicles'?vehicles.length:clients.length;
  const historyCount=admin&&view==='vehicles'?vehicles.reduce((n,v)=>n+(visits.get(v.id)?.jobs.length??0),0):0;
  function exportSelection(kind:'clients'|'vehicles'|'history'){
    if(!admin||!selectionCount||(kind==='clients'?view!=='clients':view!=='vehicles')||(kind==='history'&&!historyCount))return;
    setExportOpen(false);
    const date=businessToday();
    if(kind==='clients')csv('clientes-selecao-'+date,clientCsvRows(clients,visits));
    else if(kind==='vehicles')csv('veiculos-selecao-'+date,vehicleCsvRows(vehicles,owners,visits,scheduledVehicles));
    else csv('atendimentos-selecao-'+date,vehicleHistoryCsvRows(vehicles,visits));
  }
  function changeQuery(value:string){set(value);setTarget(null);setExpanded({});setExportOpen(false);}
  function changeView(value:typeof view){setView(value);setTarget(null);setFilter('all');setExpanded({});setExportOpen(false);}
  return <div className="crm-directory">
    <div className="crm-directory-toolbar">
      <FilterTabs label="Tipo de cadastro" items={[{value:'vehicles',label:'Veículos',count:s.vehicles.length},{value:'clients',label:'Clientes',count:s.clients.length}] as const} value={view} onValueChange={changeView}/>
      <div className="crm-directory-cta"><Button variant="outline" type="button" onClick={()=>open(<EditContact/>)}><Users aria-hidden size={16}/>Novo cliente</Button><Button variant="default" type="button" className="primary" onClick={()=>open(<PickVehicleOwner/>)}><Plus/>Novo veículo</Button></div>
    </div>
    <div className="crm-directory-query">
      <SearchBox q={q} set={changeQuery} placeholder="Placa ou nome" ariaLabel="Buscar por placa, modelo, nome ou telefone"/>
      {q&&<Button variant="ghost" size="icon" type="button" className="crm-clear" aria-label="Limpar busca" onClick={()=>changeQuery('')}><X size={17}/></Button>}
      {view==='vehicles'&&<ChoiceSelect label="Ordenar veículos" hideLabel value={sort} onValueChange={v=>setSort(v as typeof sort)} options={[{value:'recent',label:'Recentes'},{value:'plate',label:'Placa'},{value:'model',label:'Modelo'}]}/>}
    </div>
    {target&&<div className="crm-catalog-target"><b>{target.kind==='vehicle'?(s.vehicles.some(v=>v.id===target.id)?'Veículo selecionado':'Veículo não encontrado'):(s.clients.some(c=>c.id===target.id)?'Cliente selecionado':'Cliente não encontrado')}</b><Button variant="outline" onClick={()=>{setTarget(null);setFilter('all');setExpanded({});}}>Ver todos</Button></div>}
    {view==='vehicles'&&<FilterTabs label="Estado dos veículos" className="crm-directory-filters" items={[{value:'all',label:'Todos',count:matched.length},{value:'available',label:'Fora do pátio',count:availableCount},{value:'active',label:'No pátio',count:activeCount},{value:'new',label:'Sem histórico',count:newCount}] as const} value={filter} onValueChange={value=>{setFilter(value);setExportOpen(false);}}/>}
    <div className="crm-directory-results">
      <small className="crm-count" aria-live="polite">{selectionCount} {view==='vehicles'?(selectionCount===1?'veículo':'veículos'):(selectionCount===1?'cliente':'clientes')}</small>
      {admin&&<Dropdown isOpen={exportOpen&&selectionCount>0} onOpenChange={setExportOpen}>
        <DropdownTrigger className="crm-export-trigger" isDisabled={!selectionCount}><Download size={16} aria-hidden/>Exportar seleção<ChevronDown size={16} aria-hidden/></DropdownTrigger>
        <DropdownPopover aria-label="Exportar seleção em CSV" placement="bottom end" variant="compact" className="ds-menu crm-export-popover">
          <DropdownGroup>
            {view==='clients'?<>
              <DropdownItem className="ds-menu-item" onSelect={()=>exportSelection('clients')}>Clientes CSV ({selectionCount})</DropdownItem>
              <small className="crm-export-caption">Inclui os telefones dos clientes da seleção. O arquivo é baixado neste dispositivo.</small>
            </>:<>
              <DropdownItem className="ds-menu-item" onSelect={()=>exportSelection('vehicles')}>Veículos CSV ({selectionCount})</DropdownItem>
              {historyCount?<DropdownItem className="ds-menu-item" onSelect={()=>exportSelection('history')}>Atendimentos CSV ({historyCount})</DropdownItem>:<button type="button" className="ds-menu-item crm-export-empty" disabled>Atendimentos CSV (0)</button>}
              <small className="crm-export-caption">Inclui todos os atendimentos dos veículos da seleção, sem dados de antigos proprietários.</small>
            </>}
          </DropdownGroup>
        </DropdownPopover>
      </Dropdown>}
    </div>
    {view==='vehicles'?<>
      {vehicles.length?<section className="crm-directory-list" aria-label="Veículos cadastrados">
        <div className="crm-directory-columns" aria-hidden="true"><span>Veículo</span><span>Cliente</span><span>Última leitura</span><span>Situação</span><span>Ação</span></div>
        {vehicles.map(v=><DirectoryVehicle key={v.id} v={v} client={owners.get(v.clientId)} visit={visits.get(v.id)} scheduled={scheduledVehicles.get(v.id)} recommendationCount={pendingRecommendations.get(v.id)}/>)}
      </section>:<EmptyState icon={<CarFront aria-hidden/>} title={target||s.vehicles.length?'Nenhum veículo encontrado':'Nenhum veículo cadastrado'} description={target?'Este cadastro não está disponível.':s.vehicles.length?'Altere a busca ou o filtro.':'Vincule um veículo a um cliente.'}>
        {(q||filter!=='all')&&<Button variant="outline" type="button" onClick={()=>{changeQuery('');setFilter('all');}}>Limpar filtros</Button>}<Button variant="default" type="button" className="primary" onClick={()=>open(<PickVehicleOwner/>)}><Plus/>Novo veículo</Button>
      </EmptyState>}
    </>:<>
      {clients.length?<section className="crm-directory-list crm-directory-clients" aria-label="Clientes cadastrados">
        {clients.map(c=>{const opened=expanded[c.id]??(!!q.trim()||target?.kind==='client');const occupied=c.cars.filter(v=>visits.get(v.id)?.active).length;return <article className="crm-directory-client" key={c.id}>
          <div className="crm-directory-client-row">
            <button type="button" className="crm-client-expand" aria-expanded={opened} onClick={()=>setExpanded(old=>({...old,[c.id]:!opened}))}><span className="crm-client-avatar" aria-hidden>{c.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()}</span><span><strong>{c.name}</strong><small>{prettyPhone(c.phone)}</small></span><ChevronRight aria-hidden size={17}/></button>
            <div className="crm-client-count"><strong>{c.cars.length} {c.cars.length===1?'veículo':'veículos'}</strong><small>{occupied?occupied+' no pátio':'Nenhum no pátio'}</small></div>
            <div className="crm-directory-actions"><Button variant="outline" type="button" aria-label={'Editar cliente · '+c.name} onClick={()=>open(<EditContact client={c}/>)}><Pencil aria-hidden size={16}/>Editar cliente</Button><Button variant="outline" type="button" aria-label={'Veículo · adicionar para '+c.name} onClick={()=>open(<EditVehicle clientId={c.id}/>)}><Plus aria-hidden size={16}/>Veículo</Button></div>
          </div>
          {opened&&<div className="crm-client-vehicles"><RegistryEdits record={c}/><ClientFinancialAction clientId={c.id} clientName={c.name}/>{c.visible.length?c.visible.map(v=><DirectoryVehicle key={v.id} v={v} client={c} visit={visits.get(v.id)} scheduled={scheduledVehicles.get(v.id)} recommendationCount={pendingRecommendations.get(v.id)} showOwner={false}/>):<small>Nenhum veículo vinculado.</small>}</div>}
        </article>;})}
      </section>:<EmptyState icon={<Users aria-hidden/>} title={target||q.trim()?'Nenhum cliente encontrado':'Nenhum cliente cadastrado'} description={target?'Este cadastro não está disponível.':q.trim()?'Confira o nome, telefone ou placa.':'Cadastre um cliente para vincular veículos.'}>{q&&<Button variant="outline" type="button" onClick={()=>changeQuery('')}>Limpar busca</Button>}<Button variant="default" type="button" className="primary" onClick={()=>open(<EditContact/>)}><Plus/>Novo cliente</Button></EmptyState>}
    </>}
  </div>;
}
