import './crm-v6.css';
import {Button} from '@/components/ui/button';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {asPhoto,validatePhoto} from './photo-input';
import {CustodyFields,custodyPayload} from '@/components/application/custody';
import type {CustodyPartyInput} from '../shared/custody.ts';
import {FilterTabs} from '@/components/ui/filter-tabs';
import {SearchSelect} from '@/components/ui/search-select';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {contactMatches,isCompletePlate,phoneQuery,plainPlate,prettyPhone,rankVehicles} from '@/lib/registry-search';
import {useRegistryIndex} from '@/lib/use-registry-index';
import {VehicleIdentity,HistoryList} from '@/components/application/vehicle-identity';
import {Contact,VehicleFields,contactData,vehicleData} from '@/components/application/registry-fields';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Plus,Camera,ChevronRight,X,Search,CarFront,Link2} from 'lucide-react';
import {type Job,checkLabels,conditions,approvedServiceNames} from '../shared/domain.ts';
import {canLinkReturnVisit,returnVisitKinds,returnVisitLabel,type ReturnVisitKind} from '../shared/return-visit.ts';
import {businessToday} from '../shared/business-date.ts';
import {fuelLevels,fuelLevelLabel,type FuelLevel} from '../shared/fuel-level.ts';
import {key,Form,go,useFlow,fmt} from './ui.tsx';

import type { Appointment } from '../shared/agenda.ts';
export function Intake({ vehicleId, appointment }: { vehicleId?: string; appointment?: Appointment }) {
  const { s, mutate } = useFlow();
  const [vehicle, select] = useState(vehicleId || ''),
    [owner, setOwner] = useState(''),
    [checks, mark] = useState(checkLabels.map(() => 0)),
    [q, set] = useState('');
  const [submitting,setSubmitting]=useState(false);
  const [newDraftTouched,setNewDraftTouched]=useState(false);
  const [images, attach] = useState<File[]>([]);
  const [photoError,setPhotoError]=useState('');
  const [validatingPhotos,setValidatingPhotos]=useState(false);
  const photoGeneration=useRef(0),photoInFlight=useRef(false);
  useEffect(()=>()=>{photoGeneration.current++;photoInFlight.current=false;},[]);
  const [km,setKm]=useState('');
  const [fuelLevel,setFuelLevel]=useState<FuelLevel|''>('');
  const [adjustment,setAdjustment]=useState('');
  const [reason,setReason]=useState(appointment?.reason??'');
  const [issue,setIssue]=useState('');
  const [custody,setCustody]=useState<CustodyPartyInput>();
  const [returnSourceId,setReturnSourceId]=useState('');
  const [returnKind,setReturnKind]=useState<ReturnVisitKind|''>('');
  const [switchTarget,setSwitchTarget]=useState<string|null>(null);
  const confirmSwitch=switchTarget!==null;
  const [visibleLimit,setVisibleLimit]=useState(6);
  const [includeOccupied,setIncludeOccupied]=useState(false);
  const {owners,vehiclesById,visits,scheduledByVehicle:scheduledVehicles}=useRegistryIndex(s);
  const car=vehiclesById.get(vehicle);
  const ownerOf = (id: string) => owners.get(id)!;
  const matchingCars=useMemo(()=>rankVehicles(s.vehicles,owners,visits,q),[s.vehicles,owners,visits,q]);
  const visit=car?visits.get(car.id):undefined;
  const active=visit?.active,history=visit?.jobs??[];
  const scheduled=car&&!appointment?scheduledVehicles.get(car.id):undefined;
  const prior=history[0];
  const regression=!!prior&&km!==''&&Number(km)<prior.km;
  const ready=vehicle==='new'||!!car;
  const receptionReady=ready&&!active&&!scheduled;
  const returnSources=useMemo(()=>car?(visit?.jobs??[]).filter(j=>canLinkReturnVisit(j,car.id,car.clientId)).map(job=>{
    const date=fmt(job.delivered??job.created);
    const services=approvedServiceNames(job);
    const option={value:job.id,label:'OS '+key(job.order!)+' · '+date+' · '+(job.reason.length>64?job.reason.slice(0,61)+'…':job.reason),
      keywords:[job.order,job.reason,...services].join(' ')};
    return {job,date,services,option};
  }):[],[car,visit?.jobs]);
  const returnSelection=returnSources.find(source=>source.job.id===returnSourceId);
  const returnSource=returnSelection?.job;
  const invalidReturnSource=!!returnSourceId&&!returnSource;
  const incompleteReturn=!!returnSourceId&&!returnKind;
  function changeReturnSource(id:string){setReturnSourceId(id);setReturnKind('');}
  const searchedPlate=isCompletePlate(q)?plainPlate(q):'';
  const exact=searchedPlate?matchingCars.find(v=>v.plate===searchedPlate):undefined;
  const plateSuggestion=exact?'':searchedPlate;
  const clientSuggestions=useMemo(()=>q.trim()?s.clients.filter(c=>contactMatches(q,c)):[],[q,s.clients]); // explicit choice; never link by phone alone
  const outside=matchingCars.filter(v=>!visits.get(v.id)?.active);
  const occupiedCount=matchingCars.length-outside.length;
  const availableCars=!q.trim()&&!includeOccupied?outside:matchingCars;
  const cars=availableCars.slice(0,visibleLimit);
  const previousVehicle=useRef(vehicle);
  const selectionSection=useRef<HTMLElement>(null);
  const mileageInput=useRef<HTMLInputElement>(null);
  const photoInput=useRef<HTMLInputElement>(null);
  const dirtyReception=!!km||!!fuelLevel||!!adjustment||reason.trim()!==(appointment?.reason??'').trim()||!!issue.trim()||checks.some(Boolean)||images.length>0||!!custody||!!returnSourceId||!!returnKind;
  const dirtyNew=vehicle==='new'&&(newDraftTouched||!!owner||!!plateSuggestion);
  const dirty=dirtyReception||dirtyNew;
  const completed=useRef(false);
  const draft=useNavigationDraft({dirty:!completed.current&&(dirty||validatingPhotos),saving:!completed.current&&submitting,scope:'page'});
  function resetReception(){
    setKm('');setFuelLevel('');setAdjustment('');setReason(appointment?.reason??'');setIssue('');setCustody(undefined);changeReturnSource('');mark(checkLabels.map(()=>0));attach([]);setPhotoError('');
  }
  function changeCar(next=''){
    resetReception();setNewDraftTouched(false);setSwitchTarget(null);setOwner('');select(next);
  }
  function requestChange(next=''){if(photoInFlight.current)return;if(dirty)setSwitchTarget(next);else changeCar(next);}
  function newCar(clientId=''){setNewDraftTouched(false);setOwner(clientId);setSwitchTarget(null);select('new');}
  function changeQuery(value:string){set(value);setVisibleLimit(6);setIncludeOccupied(false);}
  async function addPhotos(files:File[]){
    if(photoInFlight.current||!files.length)return;
    const token=++photoGeneration.current;
    photoInFlight.current=true;setValidatingPhotos(true);setPhotoError('');draft.markDirty();
    const accepted:File[]=[],warnings:string[]=[];
    try{
      for(const file of files){
        if(token!==photoGeneration.current)return;
        if([...images,...accepted].some(f=>f.name===file.name&&f.size===file.size&&f.lastModified===file.lastModified)){warnings.push(file.name+': já adicionada.');continue;}
        if(images.length+accepted.length>=4){warnings.push('Limite de quatro fotos atingido. Remova uma antes de adicionar outra.');break;}
        try{await validatePhoto(file);if(token!==photoGeneration.current)return;accepted.push(file);}
        catch(error){warnings.push(file.name+': '+(error instanceof Error?error.message:'Foto inválida.'));}
      }
      if(token===photoGeneration.current){attach([...images,...accepted]);setPhotoError(warnings.join(' '));}
    }finally{
      if(token===photoGeneration.current){
        photoInFlight.current=false;setValidatingPhotos(false);
        if(dirty||accepted.length)draft.markDirty();else draft.markClean();
      }
    }
  }
  useEffect(()=>{
    if(previousVehicle.current===vehicle)return;
    previousVehicle.current=vehicle;
    // Never reuse a previous odometer reading; duplicate-plate handoff still
    // requires entering the actual reading for the confirmed vehicle.
    setKm('');setFuelLevel('');setAdjustment('');setCustody(undefined);changeReturnSource('');
    if(vehicle==='new') selectionSection.current?.querySelector<HTMLElement>('[role=combobox]')?.focus({preventScroll:true});
    else if(!vehicle) selectionSection.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus({preventScroll:true});
    else if(active||scheduled)selectionSection.current?.querySelector<HTMLButtonElement>('[data-open-active]')?.focus({preventScroll:true});
    else mileageInput.current?.focus();
  },[vehicle,active?.id,scheduled?.id]);
  return (
    <Form
      submit="Registrar entrada"
      className="crm-intake"
      disabled={!receptionReady||confirmSwitch||validatingPhotos||invalidReturnSource||incompleteReturn}
      run={async (d) => {
        if(photoInFlight.current)throw new Error('Aguarde a validação das fotos.');
        if (!vehicle) throw new Error('Selecione ou cadastre um veículo.');
        if(active)throw new Error('Veículo já no pátio. Abra a ficha atual.');
        if(scheduled)throw new Error('Receba este veículo pelo agendamento existente.');
        if(regression&&adjustment.trim().length<2)throw new Error('Informe o motivo da quilometragem menor que a última leitura.');
        if(invalidReturnSource)throw new Error('O atendimento anterior não está mais disponível para este veículo e cliente. Remova o vínculo e confira novamente.');
        if(incompleteReturn)throw new Error('Selecione o tipo de retorno ou remova o vínculo.');
        if (images.length > 4) throw new Error('Selecione até quatro fotos.');
        draft.markSaving();setSubmitting(true);
        try{
        const record = await mutate<Job>('intake', {
          vehicleId: car?.id,
          appointment: appointment ? { id: appointment.id, version: appointment.version } : undefined,
          newCar: car ? undefined : { ...vehicleData(d), clientId: owner },
          newClient: car || owner ? undefined : contactData(d),
          km: +d.km,
          ...(fuelLevel?{fuelLevel}:{}),
          kmAdjustmentReason:regression?adjustment.trim():undefined,
          reason: d.reason,
          custody:custodyPayload(custody),
          ...(returnSource&&returnKind?{returnVisit:{sourceJobId:returnSource.id,kind:returnKind}}:{}),
          issue: d.issue,
          checks,
          photos: await Promise.all(images.map(asPhoto)),
        });
        completed.current=true;draft.markClean();go((d.visual ? 'inspecao/' : 'ficha/') + record.id);
        }catch(error){if(dirty)draft.markDirty();else draft.markClean();throw error;}finally{setSubmitting(false);}
      }}
    >
      <div className="crm-arrival-progress" aria-label="Progresso da entrada">
        <div data-state={car?'ready':'current'}><span>1</span><div><b>Veículo</b><small>{car?'Definido':vehicle==='new'?'Novo cadastro':'Escolher'}</small></div></div>
        <div data-state={receptionReady&&km!==''&&Number.isInteger(Number(km))&&Number(km)>=0&&reason.trim().length>=2&&(!regression||adjustment.trim().length>=2)?'ready':receptionReady?'current':'later'}><span>2</span><div><b>Recepção</b><small>Km e motivo</small></div></div>
        <div data-state={checks.every(Boolean)?'ready':receptionReady?'current':'later'}><span>3</span><div><b>Checklist</b><small>{checks.filter(Boolean).length}/{checks.length} verificados</small></div></div>
      </div>
      <div className="crm-intake-sections" inert={submitting}>
          <section className="card stack crm-selection" ref={selectionSection} onChangeCapture={e=>{if(vehicle==='new'&&e.target instanceof HTMLInputElement&&e.target.name&&e.target.type!=='hidden')setNewDraftTouched(true);}}>
            <h2><span className="step-index" aria-hidden>1</span>Veículo e cliente</h2>
            {car ? (
              <div className="crm-selected-car">
                <VehicleIdentity v={car} client={ownerOf(car.clientId)} art/>
                <small>{car.year}{car.color?' · '+car.color:''}</small>
                {!appointment&&<Button variant="outline" type="button" disabled={validatingPhotos} onClick={()=>requestChange()}>Trocar veículo</Button>}
              </div>
            ) : vehicle === 'new' ? (
              <>
                <div className="crm-new-car-head"><div><b>Novo veículo</b><small>Confirme o proprietário e os dados do carro.</small></div><Button variant="outline" type="button" disabled={validatingPhotos} onClick={()=>requestChange()}>Buscar veículo cadastrado</Button></div>
                <SearchSelect label="Proprietário" value={owner} onValueChange={value=>{setOwner(value);setNewDraftTouched(true);setCustody(previous=>previous?.party==='owner'?undefined:previous);}} placeholder="Nome ou telefone"
                  options={[{value:'',label:'Novo cliente'},...s.clients.map(c=>({value:c.id,label:c.name+' · '+prettyPhone(c.phone),keywords:c.phone}))]}/>
                {!owner&&<Contact onExisting={id=>{setOwner(id);setNewDraftTouched(true);setCustody(previous=>previous?.party==='owner'?undefined:previous);}}/>}
                {owner&&<small className="field-tip">O novo veículo será vinculado ao cadastro existente.</small>}
                <VehicleFields initialPlate={plateSuggestion} onExistingVehicle={id=>requestChange(id)} onDraftChange={()=>setNewDraftTouched(true)}/>
              </>
            ) : (
              <>
                <p className="field-tip" id="crm-intake-search-help">Busque pela placa, nome, modelo ou telefone.</p>
                <label className="crm-search-label" htmlFor="crm-intake-query">Placa, modelo ou cliente</label>
                <div className="crm-intake-search">
                  <div className="search"><Search size={17} aria-hidden/><input id="crm-intake-query" type="search" value={q} onChange={e=>changeQuery(e.target.value)} placeholder="Digite a placa ou nome" aria-label="Buscar por placa, modelo, cliente ou telefone" aria-describedby="crm-intake-search-help"/></div>
                  {q&&<Button variant="ghost" size="icon" type="button" className="crm-clear" onClick={()=>changeQuery('')} aria-label="Limpar busca"><X size={17}/></Button>}
                  {!exact&&matchingCars.length>0&&<Button variant="outline" type="button" onClick={()=>newCar()}><Plus/>Cadastrar veículo</Button>}
                </div>
                {exact&&<small role="status" className="crm-found">Placa encontrada no cadastro. Confirme o veículo abaixo.</small>}
                {matchingCars.length>0&&<small className="crm-count" aria-live="polite">{q.trim()?matchingCars.length+' '+(matchingCars.length===1?'veículo encontrado':'veículos encontrados'):includeOccupied?'Fora do pátio primeiro · todos os veículos':availableCars.length+' '+(availableCars.length===1?'veículo':'veículos')+' fora do pátio'}</small>}
                {!matchingCars.length&&<div className="empty-state crm-empty-intake" role="status"><CarFront aria-hidden/><div><b>{s.vehicles.length?'Nenhum veículo encontrado':'Nenhum veículo cadastrado'}</b><p>{plateSuggestion?'A placa '+plateSuggestion+' pode ser reaproveitada no cadastro. Confira antes de cadastrar.':s.vehicles.length?'Tente outra placa, nome ou telefone, ou cadastre o veículo.':'Cadastre o primeiro veículo e seu proprietário para registrar a entrada.'}</p></div><Button variant="default" type="button" className="primary" onClick={()=>newCar()}><Plus/>{plateSuggestion?'Cadastrar esta placa':'Cadastrar veículo'}</Button></div>}
                {!!cars.length&&<div className="intake-results crm-intake-results">
                  {cars.map(v=>{
                    const occupied=visits.get(v.id)?.active,booking=scheduledVehicles.get(v.id);
                    return <button className="plain crm-intake-result" key={v.id} type="button" onClick={()=>occupied?go('ficha/'+occupied.id):booking?go('chegada/'+booking.id+'/'+booking.version):select(v.id)}>
                      <VehicleIdentity v={v} client={ownerOf(v.clientId)} art showPhone={!!phoneQuery(q)}/>
                      <span className="crm-result-action">{occupied?<small className="late">Já no pátio · abrir ficha</small>:<small>{booking?"Receber agendamento":"Selecionar veículo"}</small>}<ChevronRight aria-hidden/></span>
                    </button>;
                  })}
                </div>}
                {availableCars.length>cars.length&&<Button variant="outline" type="button" className="crm-show-vehicles" onClick={()=>setVisibleLimit(n=>n+12)}>Mostrar mais veículos ({availableCars.length-cars.length})</Button>}
                {!q.trim()&&occupiedCount>0&&<Button variant="outline" type="button" className="crm-show-vehicles" onClick={()=>{setIncludeOccupied(v=>!v);setVisibleLimit(6);}}>{includeOccupied?'Mostrar apenas disponíveis':'Ver veículos já no pátio ('+occupiedCount+')'}</Button>}
                {!q.trim()&&!includeOccupied&&matchingCars.length>0&&!cars.length&&<p className="field-tip">Todos os veículos cadastrados já estão no pátio. Busque pela placa para abrir a ficha atual ou veja os veículos acima.</p>}
                {q.trim()&&clientSuggestions.length>0&&!exact&&<div className="crm-owner-suggestions"><b>Cliente já cadastrado?</b><small>Adicione um novo veículo ao cadastro correto, sem repetir nome e telefone.</small>
                  {clientSuggestions.slice(0,4).map(c=><div className="between" key={c.id}><span>{c.name}<small>{prettyPhone(c.phone)}</small></span><Button variant="outline" type="button" onClick={()=>newCar(c.id)}><Plus/>Novo veículo</Button></div>)}
                  {clientSuggestions.length>4&&<small>Refine a busca pelo telefone ou nome completo para localizar o cliente.</small>}
                </div>}
              </>
            )}
            {confirmSwitch&&<div className="crm-alert" role="alert"><b>Trocar o veículo desta entrada?</b><span>Dados do cadastro, quilometragem, combustível, motivo, vínculo de atendimento anterior, checklist, observações e fotos ainda não salvos serão limpos para evitar gravar informações no carro errado.</span><div className="row"><Button variant="default" type="button" className="primary" onClick={()=>changeCar(switchTarget??'')}>Confirmar troca</Button><Button variant="outline" type="button" onClick={()=>setSwitchTarget(null)}>Continuar nesta entrada</Button></div></div>}
            {active&&<div className="crm-alert" role="status"><b>Veículo já está no pátio</b><span>Uma nova ficha duplicaria o atendimento.</span><Button variant="outline" type="button" data-open-active onClick={()=>go('ficha/'+active.id)}>Abrir ficha atual</Button></div>}
            {scheduled&&!active&&<div className="crm-alert" role="status"><b>Agendamento pendente</b><span>{fmt(scheduled.startsAt)} · {scheduled.reason}</span><Button variant="outline" type="button" data-open-active onClick={()=>go('chegada/'+scheduled.id+'/'+scheduled.version)}>Receber pelo agendamento</Button></div>}
            {history.length>0&&<details><summary>Atendimentos ({history.length})</summary><HistoryList jobs={history}/></details>}
          </section>
          {receptionReady&&<div className="crm-reception-grid">
          <section className="card stack crm-reception">
            <h2><span className="step-index" aria-hidden>2</span>Recepção</h2>
            <p className="field-tip">Confira a leitura atual do painel e o relato do cliente.</p>
            {prior&&<div className="crm-summary" role="note">
              <small>Última leitura registrada</small><b>{prior.km.toLocaleString('pt-BR')} km</b>
              <small>{fmt(prior.created)} · {prior.order?'OS '+key(prior.order):'Ficha '+key(prior.id)}</small>
              <span>Digite a leitura atual; a anterior fica no histórico.</span>
            </div>}
            <label>
              Quilometragem
              <input ref={mileageInput} name="km" type="number" inputMode="numeric" required min="0" max="9999999" step="1" value={km} placeholder="Leitura atual do painel" onChange={e=>{setKm(e.target.value);setAdjustment('');}} />
            </label>
            {prior&&km!==''&&!regression&&Number.isInteger(Number(km))&&<small className="crm-reading-delta" role="status">{Number(km)===prior.km?'Mesma leitura da última entrada. Confira o painel antes de continuar.':(Number(km)-prior.km).toLocaleString('pt-BR')+' km desde a última entrada registrada.'}</small>}
            {regression&&<div className="crm-alert" role="status"><b>Leitura menor que a anterior</b><span>Confira a leitura. Em caso de troca do painel ou correção, explique a diferença.</span>
              <label>Motivo da diferença de quilometragem<textarea name="kmAdjustmentReason" required minLength={2} maxLength={1200} value={adjustment} onChange={e=>setAdjustment(e.target.value)}/></label>
            </div>}
            <ChoiceSelect label="Nível de combustível (opcional)" value={fuelLevel} onValueChange={value=>setFuelLevel(fuelLevels.includes(value as FuelLevel)?value as FuelLevel:'')}
              options={[{value:'',label:'Não informado'},...fuelLevels.map(level=>({value:level,label:fuelLevelLabel(level)}))]}/>
            <label>
              Motivo da visita
              <textarea
                name="reason"
                placeholder="O que o cliente relatou?"
                value={reason}
                onChange={e=>setReason(e.target.value)}
                required
                minLength={2}
                maxLength={1200}
              />
            </label>
            {car&&(returnSources.length>0||invalidReturnSource)&&<div className="crm-return-link">
              {invalidReturnSource?<div className="crm-alert" role="alert">
                <b>Atendimento anterior indisponível</b>
                <span>O vínculo não pode mais ser usado para este veículo e cliente. Remova-o antes de registrar a entrada.</span>
                <Button variant="outline" type="button" onClick={()=>changeReturnSource('')}>Remover vínculo</Button>
              </div>:<details>
                <summary><Link2 size={17} aria-hidden/><span>{returnSource?'OS '+key(returnSource.order!)+' · '+(returnKind?returnVisitLabel(returnKind):'Escolha o tipo de retorno'):'Vincular atendimento anterior (opcional)'}</span><ChevronRight className="crm-return-chevron" size={16} aria-hidden/></summary>
                <div className="crm-return-fields">
                  <small className="field-tip">Vincule somente quando esta visita estiver relacionada a uma OS entregue deste mesmo cliente e veículo.</small>
                  <SearchSelect label="Atendimento anterior" value={returnSourceId} onValueChange={changeReturnSource} placeholder="Buscar por OS, data ou serviço"
                    options={[{value:'',label:'Não vincular'},...returnSources.map(source=>source.option)]}/>
                  {returnSelection&&<>
                    <ChoiceSelect label="Tipo de retorno" value={returnKind} required onValueChange={value=>setReturnKind(returnVisitKinds.includes(value as ReturnVisitKind)?value as ReturnVisitKind:'')}
                      options={returnVisitKinds.map(kind=>({value:kind,label:returnVisitLabel(kind)}))}/>
                    <div className="crm-summary crm-return-source" role="note">
                      <b>OS {key(returnSelection.job.order!)} · {returnSelection.date}</b>
                      <span>{returnSelection.job.reason}</span>
                      {returnSelection.services.length>0&&<small>Serviços autorizados: {returnSelection.services.slice(0,3).join(', ')}{returnSelection.services.length>3?' +'+(returnSelection.services.length-3):''}</small>}
                      <small>{returnSelection.job.warranty?'Garantia registrada até '+returnSelection.job.warranty.split('-').reverse().join('/')+' · '+(returnSelection.job.warranty>=businessToday()?'Prazo vigente hoje':'Prazo encerrado'):'Sem prazo de garantia registrado.'}</small>
                    </div>
                    <small className="field-tip">O vínculo não confirma cobertura de garantia nem gratuidade. A oficina deve avaliar a visita.</small>
                    <Button variant="ghost" type="button" className="crm-return-clear" onClick={()=>changeReturnSource('')}><X size={16} aria-hidden/>Remover vínculo</Button>
                  </>}
                </div>
              </details>}
            </div>}
            <CustodyFields direction="received" value={custody} onChange={setCustody} disabled={submitting||validatingPhotos}/>
          </section>
        <section className="card stack intake-checklist">
          <div className="between">
            <h2><span className="step-index" aria-hidden>3</span>Checklist</h2>
            <small>
              {checks.filter(Boolean).length} de {checks.length} verificados
            </small>
          </div>
          <div className="crm-checklist-list" aria-label="Condições na chegada">{checkLabels.map((label,i)=><div className="crm-checklist-row" key={label}>
            <strong>{label}</strong><FilterTabs className="crm-check-options" label={label} items={conditions.map((name,k)=>({value:String(k),label:name}))} value={String(checks[i])} onValueChange={value=>mark(values=>values.map((c,k)=>k===i?Number(value):c))}/>
          </div>)}</div>
          {checks.includes(2)&&<small className="late" role="status">Descreva as ocorrências antes de registrar.</small>}
          <label>
            Ocorrências
            <textarea
              name="issue"
              required={checks.includes(2)}
              minLength={2}
              maxLength={1200}
              value={issue} onChange={e=>setIssue(e.target.value)}
              placeholder="Avarias ou observações"
            />
          </label>
          <div className="crm-photo-block">
            <div className="between"><b><Camera size={17} aria-hidden/> Fotos de entrada</b><small>{images.length} de 4</small></div>
            <small>JPEG, PNG ou WebP · até 4 MB e 24 MP por foto.</small>
            <input ref={photoInput} type="file" aria-label="Fotos de entrada" accept="image/jpeg,image/png,image/webp" multiple className="crm-photo-input" tabIndex={-1} disabled={validatingPhotos}
              onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';void addPhotos(files);}} />
            <Button variant="outline" type="button" className="crm-photo-action" onClick={()=>photoInput.current?.click()} disabled={images.length>=4||validatingPhotos}><Camera size={17}/>{validatingPhotos?'Validando fotos…':'Adicionar fotos'}</Button>
            {validatingPhotos&&<small role="status">Conferindo tamanho e resolução das fotos…</small>}{photoError&&<p className="crm-photo-error" role="alert">{photoError}</p>}
            {images.length>0&&<ul className="crm-photo-list">{images.map((f,i)=><li key={f.name+i}><span>{f.name}<small>{Math.ceil(f.size/1024).toLocaleString('pt-BR')} KB</small></span><Button variant="ghost" size="icon" type="button" aria-label={'Remover '+f.name} disabled={validatingPhotos} onClick={()=>{attach(images.filter((_,k)=>k!==i));setPhotoError('');}}><X size={17}/></Button></li>)}</ul>}
          </div>
        </section>
      </div>}

      </div>
      {!receptionReady&&<p className="intake-next-note" role="status">{active?'Este veículo já tem uma ficha aberta. Abra a ficha atual para continuar.':scheduled?'Use o agendamento existente para vincular esta chegada.':'Selecione ou cadastre um veículo para liberar o registro de entrada.'}</p>}
      {confirmSwitch&&<p className="intake-next-note" role="status">Confirme ou cancele a troca do veículo para continuar.</p>}
      {receptionReady&&<p className="intake-next-note">Próximo passo: ficha do veículo ou inspeção visual.</p>}
      {receptionReady&&<Button variant="outline" type="submit" name="visual" value="1" disabled={confirmSwitch||submitting||validatingPhotos}>
        {submitting?'Registrando entrada…':'Registrar e abrir inspeção visual'}
      </Button>}
    </Form>
  );
}
