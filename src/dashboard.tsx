import {BUSINESS_TIME_ZONE,businessToday} from '../shared/business-date.ts';
import {resolveVisualAsset} from '../shared/visual-reference.ts';
import {vehicleIllustrationCandidates} from '../shared/illustration-selection.ts';
import {VehicleArt,hasIllustration} from './illustrations.tsx';
import './dashboard.css';
import {YardDndProvider,YardDropZone,YardGrip,MoveMenu,type YardMove} from './components/yard-dnd.tsx';
import {getMoveIntent,getYardMoves} from '../shared/yard-move.ts';
import {ProgressDialog,JobNextAction} from '@/components/application/job-actions';
import {lacksParts} from '../shared/execution.ts';
import {allowedPhase,currentInspection,isCurrent} from '../shared/inspection.ts';
import {activeOperationalIssue,isOperationalIssueOverdue,operationalIssueLabels} from '../shared/operational-issue.ts';
import {maintenanceReturnRows} from '../shared/maintenance-return.ts';
import {SegmentedControl,SegmentedControlItem} from '@/components/base/segmented-control/segmented-control';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {safeSessionGet,safeSessionSet} from '@/lib/browser-storage';
import {searchWords} from '@/lib/search-text';
import {defaultYardContext,noRefinements,type YardContext,type Scope} from '@/lib/yard-context';
import {Button} from '@/components/ui/button';
import {EmptyState} from '@/components/ui/empty-state';
import {currentOpenReceivables} from '../shared/finance.ts';
import {ArrowRight,Columns3,List,ChevronLeft,ChevronRight,GripVertical,Clock3,Download,Inbox,CalendarDays,CarFront,AlertTriangle,UserRound,Wallet,CheckCircle2,Hourglass,History,X,PackageX,SlidersHorizontal} from 'lucide-react';
import {useState,useEffect,useRef,useMemo,useSyncExternalStore, type ReactNode} from 'react';
import {money,type Job,type Stage,last,stages,balance,displayedTotal,pendingExtra} from '../shared/domain.ts';
import {useFlow,go,Plate,Badge,day,fmt,match,SearchBox,key,csv,price} from './ui.tsx';

const activeJob=(j:Job)=>!['closed','delivered','cancelled'].includes(j.stage);
const yardStageLabel=(stage:Stage)=>stage==='ready'?'Na etapa de retirada':stages[stage];
const overdue=(j:Job,now=Date.now())=>activeJob(j)&&!!j.due&&Date.parse(j.due)<now;
const lanes=[
  {stage:'intake',name:'Avaliação'},
  {stage:'waiting',name:'Orçamento'},
  {stage:'approved',name:'Aprovados'},
  {stage:'working',name:'Em execução'},
  {stage:'ready',name:'Retirada'},
] as const;
const lane=(j:Job)=>j.stage==='refused'?'waiting':j.stage;
const awaiting=(j:Job)=>j.stage==='waiting'||pendingExtra(j);
const unassigned=(j:Job)=>!!j.order&&!j.assigned;
const noDeadline=(j:Job)=>!!j.order&&!j.due;
const attentionKinds=[
  {value:'late',label:'Em atraso'},
  {value:'parts',label:'Faltam peças'},
  {value:'extra',label:'Adicional pendente'},
  {value:'refused',label:'Orçamento recusado'},
  {value:'operational',label:'Pendência operacional'},
  {value:'unassigned',label:'Sem responsável'},
  {value:'deadline',label:'Sem previsão'},
] as const;
type AttentionKind=typeof attentionKinds[number]['value'];
function attention(j:Job,shortage:boolean,now:number):AttentionKind[] {
  const flags:Record<AttentionKind,boolean>={late:overdue(j,now),parts:shortage,extra:pendingExtra(j),refused:j.stage==='refused',
    operational:!!activeOperationalIssue(j),unassigned:unassigned(j),deadline:noDeadline(j)};
  return attentionKinds.filter(({value})=>flags[value]).map(({value})=>value);
}
function priority(j:Job,today:string,late:boolean) {
  if(late)return 0;
  if(isOperationalIssueOverdue(j,today))return 1;
  return {ready:2,approved:3,working:4,intake:5,refused:6,waiting:7,closed:8,cancelled:8,delivered:8}[j.stage];
}
function dueText(j:Job) {
  if(j.delivered)return fmt(j.delivered);
  if(!j.due)return 'Sem previsão';
  const d=new Date(j.due);
  return (businessToday(d)===businessToday()?'Hoje':d.toLocaleDateString('pt-BR',{timeZone:BUSINESS_TIME_ZONE,day:'2-digit',month:'2-digit'}))
    +' · '+d.toLocaleTimeString('pt-BR',{timeZone:BUSINESS_TIME_ZONE,hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
}
function age(j:Job) {
  const minutes=Math.max(0,Math.floor((Date.now()-Date.parse(j.created))/60000));
  return minutes<60?minutes+' min':minutes<1440?Math.floor(minutes/60)+' h '+(minutes%60)+' min':Math.floor(minutes/1440)+' d';
}
type YardEmptyState={title:string;description:string;actionLabel:string;action:()=>void};
function YardEmpty({title,description,actionLabel,action}:YardEmptyState){
  return <EmptyState className="yard-empty" icon={<Inbox aria-hidden/>} title={title} description={description}><Button variant="outline" onClick={action}>{actionLabel}</Button></EmptyState>;
}

/** Vehicle photos are evidence-backed. Unknown body types use a neutral car symbol, never a misleading model image. */
function YardVehicle({j}:{j:Job}){
  const {s}=useFlow();
  const asset=resolveVisualAsset(j.visualGroupId,s.visualReference);
  const known=vehicleIllustrationCandidates(j.model,j.color,undefined,j.bodyType,asset).some(hasIllustration);
  return <span className="yard-car-art" aria-hidden="true" data-generic={!known||undefined} title={known?'Ilustração de referência':'Veículo sem imagem disponível'}>
    {known?<VehicleArt model={j.model} color={j.color} bodyType={j.bodyType} visualAsset={asset} className="yard-vehicle-img" width={104} height={72} sizes="(min-width:1600px) 104px, 80px"/>:<CarFront/>}
  </span>;
}
function YardVehicleIdentity({j,client}:{j:Job;client:string}){
  return <a className="yard-vehicle-link" href={'#ficha/'+j.id} aria-description="Abrir ficha do veículo">
    <YardVehicle j={j}/>
    <span className="yard-identity"><strong>{j.model}</strong><Plate value={j.plate} plateStyle={j.plateStyle}/><small>{client}</small></span>
  </a>;
}
function YardDue({j,urgent}:{j:Job;urgent:boolean}){
  return <span className="yard-due" data-late={urgent||undefined}><Clock3 aria-hidden/><span><span className="sr-only">{j.delivered?'Entrega: ':'Previsão: '}</span>{urgent&&<b>Atrasada: </b>}{dueText(j)}</span></span>;
}
function YardException({j,shortage}:{j:Job;shortage:boolean}){
  const message=pendingExtra(j)?(j.stage==='ready'?'Adicional pendente · entrega bloqueada':'Adicional pendente'):shortage?'Faltam peças':j.stage==='refused'?'Orçamento recusado':activeJob(j)&&unassigned(j)?'Sem responsável':null;
  const issue=activeOperationalIssue(j);
  if(!message&&!issue)return null;
  const lateIssue=issue&&isOperationalIssueOverdue(j);
  const followUp=issue?.followUp;
  const followUpLabel=followUp?(lateIssue?'Acompanhamento vencido · '+day(followUp):followUp===businessToday()?'Acompanhar hoje':'Acompanhar · '+day(followUp)):null;
  return <div className="yard-exceptions">
    {message&&<span className="yard-exception" data-tone={j.stage==='refused'?'danger':'warning'}>{shortage?<PackageX aria-hidden/>:<AlertTriangle aria-hidden/>}{message}</span>}
    {issue&&<span className="yard-exception yard-operational-issue" data-tone={lateIssue?'danger':'operational'}><Hourglass aria-hidden/><span><span>Pendência: {operationalIssueLabels[issue.category]}</span>{followUpLabel&&<small>{followUpLabel}</small>}</span></span>}
  </div>;
}

type MetricProps={label:string;compactLabel?:string;value:string|number;icon:ReactNode;detail?:ReactNode;selected?:boolean;tone?:string;onClick:()=>void;children?:ReactNode};
function YardMetric({label,compactLabel,value,icon,detail,selected,tone,onClick,children}:MetricProps){
  return <Button variant="ghost" className="yard-metric" data-tone={tone??'default'} aria-pressed={selected} onClick={onClick}>
    <span className="yard-metric-head"><span className="yard-metric-label"><span className={compactLabel?'yard-label-full':undefined}>{label}</span>{compactLabel&&<span className="yard-label-short">{compactLabel}</span>}</span><span className="yard-metric-icon">{icon}</span></span>
    <strong className="yard-metric-value">{value}</strong>
    {children}
    {detail&&<span className="yard-metric-detail">{detail}</span>}
    {selected?<CheckCircle2 className="yard-metric-arrow" aria-hidden/>:<ArrowRight className="yard-metric-arrow" aria-hidden/>}
  </Button>;
}
function YardCockpit({groups,scope,select,attentionCount,counts,todayCount,receivables,admin}:{groups:Record<Scope,Job[]>;scope:Scope;select:(scope:Scope)=>void;attentionCount:Record<AttentionKind,number>;counts:Record<string,number>;todayCount:number;receivables:number;admin:boolean}){
  const active=groups.Pátio;
  const readyExtras=groups.Prontos.filter(pendingExtra).length;
  const indicators=attentionKinds.filter(({value})=>attentionCount[value]>0).map(({label,value})=>label+': '+attentionCount[value]);
  const attentionLabel=indicators.length?indicators.slice(0,2).join(' · ')+(indicators.length>2?' · +'+(indicators.length-2):''):'Sem atrasos ou bloqueios';
  return <div className="yard-cockpit" role="group" aria-label="Resumo operacional">
    <YardMetric label="Veículos no pátio" compactLabel="No pátio" value={active.length} icon={<CarFront aria-hidden/>} tone="primary" selected={scope==='Pátio'} onClick={()=>select('Pátio')}
      detail={todayCount+' '+(todayCount===1?'entrega prevista':'entregas previstas')+' hoje'}>
      <span className="yard-distribution" role="img" aria-label={'Distribuição por etapa: '+lanes.map(({stage,name})=>name+' '+(counts[stage]??0)).join(', ')}>
        {lanes.map(({stage,name})=>(counts[stage]??0)>0&&<span key={stage} data-lane={stage} title={name+': '+counts[stage]} style={{flexGrow:counts[stage]}}/>)}
      </span>
    </YardMetric>
    <YardMetric label="Precisam de atenção" compactLabel="Prioridades" value={groups.Prioridades.length} icon={<AlertTriangle aria-hidden/>} tone={groups.Prioridades.length?'attention':'clear'}
      selected={scope==='Prioridades'} onClick={()=>select('Prioridades')} detail={attentionLabel}/>
    <div className="yard-status-pair">
      <Button variant="ghost" className="yard-status-metric" data-tone="waiting" aria-pressed={scope==='Aguardando'} onClick={()=>select('Aguardando')}>
        <span className="yard-status-icon"><Hourglass aria-hidden/></span><span className="yard-status-name">Aguardando cliente</span><strong>{groups.Aguardando.length}</strong>
      </Button>
      <Button variant="ghost" className="yard-status-metric" data-tone="ready" data-pending={readyExtras>0||undefined} aria-pressed={scope==='Prontos'} onClick={()=>select('Prontos')}>
        <span className="yard-status-icon">{readyExtras?<Hourglass aria-hidden/>:<CheckCircle2 aria-hidden/>}</span><span className="yard-status-name">Na etapa de retirada{readyExtras>0&&<small className="yard-status-pending">{readyExtras} {readyExtras===1?'adicional pendente':'adicionais pendentes'}</small>}</span><strong>{groups.Prontos.length}</strong>
      </Button>
    </div>
    {admin?<YardMetric label="A receber agora" compactLabel="A receber" value={money(receivables)} icon={<Wallet aria-hidden/>} tone="finance" onClick={()=>go('caixa')} detail="Ver recebimentos"/>:
      <YardMetric label="Minhas OS ativas" compactLabel="Minhas OS" value={groups['Minhas OS'].length} icon={<UserRound aria-hidden/>} selected={scope==='Minhas OS'} onClick={()=>select('Minhas OS')} detail="Atendimentos atribuídos a você"/>}
  </div>;
}

/** The primary action already advances simple stages. Offer the alternate menu
 * only when inspection/planning is suggested but advancing directly is allowed. */
function hasAlternativeMove(j:Job) {
  if(j.stage==='approved')return !j.assigned||!j.due;
  if(j.stage!=='intake'&&j.stage!=='ready')return false;
  const phase=allowedPhase(j);
  const report=phase&&currentInspection(j,phase);
  return !!phase&&!(report&&isCurrent(j,report));
}
type YardLookups={owner:(j:Job)=>string;responsible:(j:Job)=>string;shortage:(j:Job)=>boolean};
function YardCard({j,lookups}:{j:Job;lookups:YardLookups}){
  const {admin}=useFlow();
  const shortage=lookups.shortage(j),extra=pendingExtra(j),urgent=overdue(j);
  const movable=getYardMoves(j.stage).length>0&&!shortage&&!extra&&!(j.stage==='intake'&&!admin);
  const moveProps={jobId:j.id,stage:j.stage,label:j.model+' · '+j.plate};
  const showMenu=movable&&hasAlternativeMove(j);
  return <article className="yard-card" aria-label={j.model+' · '+j.plate} data-job-id={j.id} data-urgent={urgent||undefined}>
    <div className="yard-card-top">
      <span className="yard-card-ref" title={j.order?'Ordem de serviço '+key(j.order):'Ficha '+key(j.id)}>{j.order?'OS':'Ficha'} #{key(j.order||j.id).slice(0,5)}</span>
      <small title="Tempo desde a entrada">há {age(j)}</small>
      {movable&&<YardGrip {...moveProps}/>}
    </div>
    <YardVehicleIdentity j={j} client={lookups.owner(j)}/>
    <div className="yard-card-info">
      <YardDue j={j} urgent={urgent}/>
      <span className="yard-assignee"><UserRound aria-hidden/><span className="sr-only">Responsável: </span>{lookups.responsible(j)}</span>
    </div>
    <YardException j={j} shortage={shortage}/>
    <div className="yard-card-footer">
      {admin&&<span className="yard-card-total"><small>{last(j)?'Total':'Orçamento'}</small><strong>{last(j)?money(displayedTotal(j)):'A preparar'}</strong></span>}
      {showMenu&&<MoveMenu {...moveProps}/>}
    </div>
    <JobNextAction j={j} partsShortage={shortage} className="yard-primary-action"/>
  </article>;
}

function Board({list,scope,queryKey,lookups}:{list:Job[];scope:Scope;queryKey:string;lookups:YardLookups}){
  const {s,admin,open:openDialog,refresh}=useFlow();
  const scrollRef=useRef<HTMLDivElement>(null);
  const [scrollInfo,setScrollInfo]=useState({left:false,right:false});
  useEffect(()=>{
    const el=scrollRef.current;if(!el)return;
    const update=()=>setScrollInfo({left:el.scrollLeft>5,right:el.scrollLeft+el.clientWidth<el.scrollWidth-5});
    const observer=new ResizeObserver(update);observer.observe(el);update();
    el.addEventListener('scroll',update,{passive:true});
    return()=>{observer.disconnect();el.removeEventListener('scroll',update);};
  },[]);
  useEffect(()=>{
    const el=scrollRef.current;if(!el||!list.length)return;
    if(scope==='Pátio'&&!queryKey){el.scrollTo({left:0,behavior:'instant'});return;}
    const first=lanes.find(({stage})=>list.some(j=>lane(j)===stage));
    const target=first&&el.querySelector('[data-yard-stage="'+first.stage+'"]');
    if(target)el.scrollTo({left:Math.max(0,el.scrollLeft+target.getBoundingClientRect().left-el.getBoundingClientRect().left-10),behavior:'instant'});
  },[scope,queryKey,list.length>0]);
  function scrollBoard(direction:number){
    const el=scrollRef.current;const column=el?.querySelector('.yard-lane');const grid=el?.querySelector('.yard-grid');
    const distance=(column?.getBoundingClientRect().width??264)+(grid?parseFloat(getComputedStyle(grid).columnGap)||12:12);
    el?.scrollBy({left:direction*distance,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  function onMove(move:YardMove){
    const j=s.jobs.find(x=>x.id===move.jobId);
    if(!j||j.stage!==move.from||getMoveIntent(j.stage,move.to)!==move.intent)
      throw new Error('A OS mudou. Atualize o pátio antes de movimentar.');
    if(pendingExtra(j))throw new Error('Aguarde a decisão do adicional.');
    if(move.intent==='estimate'){
      if(!admin||j.order)throw new Error('Somente a gestão pode preparar orçamento.');
      go('orcamento/'+j.id);return;
    }
    if(!j.order)throw new Error('A ordem ainda não foi aprovada.');
    if(move.intent==='start'&&lacksParts(j,s.items))throw new Error('Faltam peças para iniciar esta OS.');
    openDialog(<ProgressDialog key={j.id+move.to} j={j} target={move.to}/>);
  }
  return <YardDndProvider onMove={onMove} onError={refresh}>
    <div className="yard-board">
      <div className="yard-board-nav"><small><GripVertical aria-hidden/>Arraste ou use a ação</small>
        {(scrollInfo.left||scrollInfo.right)&&<div className="yard-board-arrows">
          <Button variant="outline" size="icon" aria-label="Etapas anteriores" disabled={!scrollInfo.left} onClick={()=>scrollBoard(-1)}><ChevronLeft aria-hidden/></Button>
          <Button variant="outline" size="icon" aria-label="Próximas etapas" disabled={!scrollInfo.right} onClick={()=>scrollBoard(1)}><ChevronRight aria-hidden/></Button>
        </div>}
      </div>
      <div className="yard-board-scroll" ref={scrollRef} data-yard-scroll role="region" aria-label="Quadro de atendimento" tabIndex={0}>
        <div className="yard-grid">
          {lanes.map(({stage,name})=>{
            const jobs=list.filter(j=>lane(j)===stage);
            return <section className="yard-lane" data-lane={stage} key={stage} aria-label={name}>
              <header className="yard-lane-head"><span className="yard-lane-dot" aria-hidden/><h3>{name}</h3><span className="yard-lane-count">{jobs.length}<span className="sr-only">{jobs.length===1?' veículo':' veículos'}</span></span></header>
              <YardDropZone className="yard-lane-cards" stage={stage}>
                {!jobs.length&&<div className="yard-lane-empty"><Inbox aria-hidden/><small>Nenhum veículo nesta etapa</small></div>}
                {jobs.map(j=><YardCard key={j.id} j={j} lookups={lookups}/>)}
              </YardDropZone>
              {stage==='ready'&&<YardDropZone stage="delivered" onlyWhileAllowed className="yard-delivery-zone"><CheckCircle2 aria-hidden/><small>Solte para entregar</small></YardDropZone>}
            </section>;
          })}
        </div>
      </div>
    </div>
  </YardDndProvider>;
}

function YardList({list,lookups}:{list:Job[];lookups:YardLookups}){
  const {admin}=useFlow();
  return <div className="yard-table" data-role={admin?'management':'technical'}>
    <div className="yard-table-head"><span>Veículo / cliente</span><span>Etapa</span><span>Responsável</span><span>Entrega</span>{admin&&<span>Total</span>}<span>Próximo passo</span></div>
    {list.map(j=>{const shortage=lookups.shortage(j),urgent=overdue(j);return <article className="yard-table-row" key={j.id} data-urgent={urgent||undefined}>
      <div className="yard-table-vehicle"><YardVehicleIdentity j={j} client={lookups.owner(j)}/></div>
      <div className="yard-table-stage"><Badge stage={j.stage} label={yardStageLabel(j.stage)}/><YardException j={j} shortage={shortage}/></div>
      <span className="yard-table-owner"><span className="sr-only">Responsável: </span>{lookups.responsible(j)}</span>
      <div className="yard-table-due"><YardDue j={j} urgent={urgent}/></div>
      {admin&&<strong className="yard-table-total"><span className="sr-only">Total: </span>{last(j)?money(displayedTotal(j)):'—'}</strong>}
      <JobNextAction j={j} partsShortage={shortage} className="yard-primary-action yard-table-action"/>
    </article>})}
  </div>;
}

type YardMode='board'|'list';
const mobileYard=()=>matchMedia('(max-width:767px)').matches;
function subscribeYardViewport(notify:()=>void){const query=matchMedia('(max-width:767px)');query.addEventListener('change',notify);return()=>query.removeEventListener('change',notify);}
const initialYardMode=(device:'mobile'|'desktop',fallback:YardMode):YardMode=>{const stored=safeSessionGet('yard-mode-'+device);return stored==='board'||stored==='list'?stored:fallback;};

export function Dashboard({context,onContextChange}:{context?:YardContext;onContextChange?:(next:YardContext)=>void}={}){
  const {s,admin}=useFlow();
  const [localContext,setLocalContext]=useState<YardContext>(defaultYardContext);
  const yard=context&&onContextChange?context:localContext;
  const {scope,q,stageFilter,ownerFilter,reasonFilter,filtersOpen}=yard;
  const update=(patch:Partial<YardContext>)=>(onContextChange&&context?onContextChange:setLocalContext)({...yard,...patch});
  const set=(q:string)=>update({q}),setStage=(stageFilter:string)=>update({stageFilter}),setOwner=(ownerFilter:string)=>update({ownerFilter}),setReason=(reasonFilter:string)=>update({reasonFilter});
  const mobile=useSyncExternalStore(subscribeYardViewport,mobileYard,()=>false);
  const [preferences,setPreferences]=useState(()=>({mobile:initialYardMode('mobile','list'),desktop:initialYardMode('desktop','board')}));
  const mode=preferences[mobile?'mobile':'desktop'];
  function setMode(value:string){
    if(value!=='board'&&value!=='list')return;
    const device=mobileYard()?'mobile':'desktop';setPreferences(previous=>({...previous,[device]:value}));
    safeSessionSet('yard-mode-'+device,value);
  }
  function clearRefinements(){update(noRefinements);}
  function selectScope(value:Scope){update({scope:value,...noRefinements,filtersOpen:value==='Prioridades'});}
  const stockById=useMemo(()=>new Map(s.items.map(item=>[item.id,item.stock])),[s.items]);
  const shortageByJob=useMemo(()=>new Map(s.jobs.filter(j=>j.stage==='approved').map(j=>[j.id,lacksParts(j,stockById)])),[s.jobs,stockById]);
  const clientNames=useMemo(()=>new Map(s.clients.map(c=>[c.id,c.name])),[s.clients]);
  const userNames=useMemo(()=>new Map(s.users.map(u=>[u.id,u.name])),[s.users]);
  const owner=(j:Job)=>clientNames.get(j.clientId)??'Cliente não localizado';
  const responsible=(j:Job)=>userNames.get(j.assigned??'')??'Sem responsável';
  const shortage=(j:Job)=>shortageByJob.get(j.id)??false;
  const lookups:YardLookups={owner,responsible,shortage};

  // Time-based priorities must be recalculated even when the state arrays are unchanged.
  const now=Date.now(),today=businessToday(now);
  const attentionByJob=new Map<string,AttentionKind[]>(),rankByJob=new Map<string,number>();
  const attentionCount=Object.fromEntries(attentionKinds.map(({value})=>[value,0])) as Record<AttentionKind,number>;
  const stageCounts=Object.fromEntries(lanes.map(({stage})=>[stage,0]));
  const groups:Record<Scope,Job[]>={Pátio:[],Prioridades:[],Aguardando:[],Prontos:[],'Minhas OS':[],Histórico:[]};
  let todayCount=0;
  for(const j of s.jobs){
    if(!activeJob(j)){groups.Histórico.push(j);continue;}
    groups.Pátio.push(j);
    const reasons=attention(j,shortage(j),now);
    attentionByJob.set(j.id,reasons);
    rankByJob.set(j.id,priority(j,today,reasons.includes('late')));
    if(reasons.length)groups.Prioridades.push(j);
    for(const reason of reasons)attentionCount[reason]++;
    if(awaiting(j))groups.Aguardando.push(j);
    if(j.stage==='ready')groups.Prontos.push(j);
    if(j.assigned===s.me.id&&j.order)groups['Minhas OS'].push(j);
    stageCounts[lane(j)]++;
    if(j.due&&businessToday(j.due)===today)todayCount++;
  }
  const board=mode==='board'&&scope!=='Histórico';
  const group=groups[scope];
  const stageOptions=scope==='Histórico'
    ? (['delivered','closed','cancelled'] as Stage[]).map(value=>({value,label:stages[value]}))
    : lanes.map(({stage,name})=>({value:stage,label:name}));
  const ownerCounts=new Map<string,number>();
  for(const j of group)if(j.assigned)ownerCounts.set(j.assigned,(ownerCounts.get(j.assigned)??0)+1);
  const ownerOptions=[{value:'all',label:'Responsável: todos'},{value:'none',label:'Sem responsável'},...s.users.filter(u=>u.active||ownerCounts.has(u.id)).map(u=>({value:u.id,label:(u.id===s.me.id?'Minhas OS':u.name)+' · '+(ownerCounts.get(u.id)??0)}))];
  const hasQuery=!!q.trim(),issueSearchWords=searchWords(q);
  const list=group.filter(j=>{
    if(stageFilter!=='all'&&lane(j)!==stageFilter)return false;
    if(ownerFilter!=='all'&&(ownerFilter==='none'?!!j.assigned:j.assigned!==ownerFilter))return false;
    if(reasonFilter!=='all'&&!attentionByJob.get(j.id)?.includes(reasonFilter as AttentionKind))return false;
    if(!hasQuery||match(q,j.plate,j.model,owner(j),j.reason,key(j.order||j.id),responsible(j),yardStageLabel(j.stage)))return true;
    const issue=activeOperationalIssue(j);
    return !!issue&&issueSearchWords.every(word=>match(word,operationalIssueLabels[issue.category],issue.description));
  }).sort((a,b)=>scope==='Histórico'?(b.cancellation?.at||b.delivered||b.created).localeCompare(a.cancellation?.at||a.delivered||a.created):(rankByJob.get(a.id)??8)-(rankByJob.get(b.id)??8)||Number(!a.due)-Number(!b.due)||(a.due||a.created).localeCompare(b.due||b.created));
  const appliedFilters=Number(stageFilter!=='all')+Number(ownerFilter!=='all')+Number(reasonFilter!=='all');
  const refined=hasQuery||appliedFilters>0;
  const queryKey=refined?[q,stageFilter,ownerFilter,reasonFilter].join('|'):'';
  const emptyByScope:Record<Exclude<Scope,'Pátio'>,[string,string]>={
    Prioridades:['Tudo em dia','Não há atrasos, pendências operacionais ou outras prioridades em aberto.'],
    Aguardando:['Nenhuma decisão pendente','Não há orçamentos ou adicionais aguardando resposta.'],
    Prontos:['Nenhum veículo na etapa de retirada','Os veículos aparecem aqui quando a execução estiver concluída. A entrega ainda depende das condições da ficha.'],
    'Minhas OS':['Nenhuma OS atribuída a você','As ordens com você como responsável aparecem nesta seleção.'],
    Histórico:['Nenhum atendimento finalizado','Entregas, encerramentos e cancelamentos ficam registrados aqui.'],
  };
  const emptyState:YardEmptyState=refined?{title:'Nenhum veículo nesta seleção',description:'Confira a busca ou remova os filtros para ver outros atendimentos.',actionLabel:'Limpar filtros',action:clearRefinements}:
    scope==='Pátio'?{title:'Pátio livre',description:s.jobs.length?'Não há veículos em atendimento neste momento.':'Receba o primeiro veículo para iniciar o atendimento.',actionLabel:'Registrar entrada',action:()=>go('entrada')}:
    {title:emptyByScope[scope][0],description:emptyByScope[scope][1],actionLabel:'Ver todo o pátio',action:()=>selectScope('Pátio')};
  function exportJobs(){
    csv('atendimentos',[
      ['Entrada','Placa','Modelo','Cliente','Situação','Responsável','Previsão','OS','Total (R$)','Aberto (R$)'],
      ...list.map(j=>[fmt(j.created),j.plate,j.model,owner(j),yardStageLabel(j.stage),responsible(j),j.due?fmt(j.due):'',j.order?key(j.order):'',price(displayedTotal(j)),price(balance(s.entries,j))]),
    ]);
  }
  const returns=maintenanceReturnRows(s.jobs,s.vehicles,today);

  return <>
    <section className="yard-dashboard" data-role={admin?'management':'technical'}>
      <YardCockpit groups={groups} scope={scope} select={selectScope} attentionCount={attentionCount} counts={stageCounts} todayCount={todayCount} receivables={admin?currentOpenReceivables(s).total:0} admin={admin}/>
      <section className="yard-workspace" aria-label="Fila de atendimentos">
        <header className="yard-workspace-head">
          <div className="yard-workspace-title"><h2>{scope==='Pátio'?'Atendimentos':scope==='Histórico'?'Histórico de atendimentos':scope==='Prontos'?'Na etapa de retirada':scope}</h2><span role="status">{list.length} {list.length===1?'veículo':'veículos'}{refined?' de '+group.length:''}</span></div>
          <div className="yard-workspace-actions">
            <Button variant="outline" className="yard-history-toggle" aria-pressed={scope==='Histórico'} onClick={()=>selectScope(scope==='Histórico'?'Pátio':'Histórico')}><History aria-hidden/>{scope==='Histórico'?'Voltar ao pátio':'Histórico'}</Button>
            {scope!=='Histórico'&&<SegmentedControl className="view-pick yard-view-pick" selectedKeys={[mode]} onSelectionChange={keys=>{const value=Array.from(keys)[0];if(typeof value==='string')setMode(value);}} aria-label="Visualização do pátio">
              <SegmentedControlItem id="board" aria-label="Quadro"><Columns3 aria-hidden/><span>Quadro</span></SegmentedControlItem>
              <SegmentedControlItem id="list" aria-label="Lista"><List aria-hidden/><span>Lista</span></SegmentedControlItem>
            </SegmentedControl>}
            {admin&&<Button variant="outline" size="icon" className="yard-export" title="Exportar seleção em CSV" aria-label="Exportar seleção em CSV" onClick={exportJobs}><Download aria-hidden/></Button>}
          </div>
        </header>
        <div className="yard-refinements" data-expanded={filtersOpen}>
          <SearchBox q={q} set={set} placeholder="Buscar na fila" ariaLabel={scope==='Histórico'?'Placa ou nome do cliente ou veículo':'Placa, nome do cliente ou veículo, ou pendência operacional'}/>
          <Button variant="outline" className="yard-filter-toggle" aria-expanded={filtersOpen} aria-controls="yard-refine-fields" onClick={()=>update({filtersOpen:!filtersOpen})}><SlidersHorizontal aria-hidden/>Filtros{appliedFilters>0?' ('+appliedFilters+')':''}</Button>
          <div id="yard-refine-fields" className="yard-refine-fields">
            <ChoiceSelect label="Etapa do atendimento" hideLabel value={stageFilter} onValueChange={setStage} options={[{value:'all',label:'Todas as etapas'},...stageOptions]}/>
            <ChoiceSelect label="Responsável pelo atendimento" hideLabel value={ownerFilter} onValueChange={setOwner} options={ownerOptions}/>
            {scope==='Prioridades'&&<ChoiceSelect label="Tipo de prioridade" hideLabel value={reasonFilter} onValueChange={setReason} options={[{value:'all',label:'Todas as prioridades'},...attentionKinds.map(({value,label})=>({value,label:label+' · '+attentionCount[value]}))]}/>}
          </div>
          {refined&&<Button variant="ghost" className="yard-clear" onClick={clearRefinements}><X aria-hidden/>Limpar</Button>}
        </div>
        {!list.length?<YardEmpty {...emptyState}/>:board?<Board list={list} scope={scope} queryKey={queryKey} lookups={lookups}/>:<YardList list={list} lookups={lookups}/>}
      </section>
    </section>
    {returns.length>0&&<section className="yard-returns"><div className="yard-returns-head"><h2><CalendarDays aria-hidden/>Lembretes de retorno</h2><a href="#agenda/retornos">Ver agenda <ChevronRight aria-hidden/></a></div>
      {returns.map(({job:j,reminder,info})=><a key={j.id} className="yard-return-row" href={'#ficha/'+j.id}>
        <div className="yard-return-target">
          {info.date&&<span><small>Data prevista</small><b>{day(info.date)}</b></span>}
          {info.targetKm!==undefined&&<span><small>Retorno aos</small><b>{info.targetKm.toLocaleString('pt-BR')} km</b></span>}
        </div>
        <Plate value={j.plate} plateStyle={j.plateStyle}/>
        <span>{reminder.description}<small>{owner(j)} · {j.model}</small>
          {info.targetKm!==undefined&&<small>{info.reading?<>{info.ownerChanged?'Última leitura do proprietário anterior':'Última leitura registrada'}: {info.reading.km.toLocaleString('pt-BR')} km · {day(businessToday(info.reading.created))}</>:'Sem leitura de quilometragem registrada'} · Quilometragem atual não confirmada</small>}
          {info.ownerChanged?<small className="yard-return-status">Proprietário alterado</small>:<>
            {info.dateLate?<small className="yard-return-status" data-tone="late">Data em atraso</small>:info.dateDue?<small className="yard-return-status">Previsto para hoje</small>:null}
            {info.kmReached&&<small className="yard-return-status">Meta atingida na última leitura</small>}
          </>}
        </span><ChevronRight aria-hidden/>
      </a>)}
    </section>}
  </>;
}
