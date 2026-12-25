import './inspection-workflow.css';
import {InspectionCheckRow} from './components/application/inspection-check-row';
import {ChoiceSelect} from './components/ui/choice-select.tsx';
import {SearchSelect} from './components/ui/search-select';
import { useRef, useState } from 'react';
import { useNavigationDraft } from './components/ui/use-navigation-draft';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronRight,
  Check,
  ClipboardCheck,
  MapPin,
  Maximize2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { pendingExtra, type Job } from '../shared/domain.ts';
import {
  areas,
  questions,
  phases,
  damageTypes,
  regions,
  currentInspection,
  allowedPhase,
  scopeVersion,
  isCurrent,
  type Damage,
  type Region,
} from '../shared/inspection.ts';
import { go, useFlow, Plate, Badge, ApiProblem } from './ui.tsx';
import { asPhoto, validatePhoto } from './photo-input.ts';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { CarMap, mapRegionOptions } from './car-map.tsx';
import { InspectionPhoto as Photo, InspectionPhotoPreview as PhotoPreview, type InspectionPhotoSource } from './components/application/inspection-evidence';
import { InspectionComparison as Comparison } from './components/application/inspection-comparison';
import {ExtraCheckRows,extraEvaluated,inspectionExtraChecks,type ExtraCheck} from './components/application/inspection-extra-checks';

type Draft = Omit<Damage, 'photos'> & { photos: InspectionPhotoSource[] };
type Editor = {
  idx: number;
  region: Region | '';
  type: Damage['type'] | '';
  photos: Draft['photos'];
  note: string;
};
const empty = (): Editor => ({ idx: -1, region: '', type: '', photos: [], note: '' });
export function InspectionPage({ j }: { j: Job }) {
  const { s, admin, mutate, open } = useFlow();
  const [phase] = useState(() => allowedPhase(j));
  const [previous] = useState(() => phase && currentInspection(j, phase));
  const [scope] = useState(() => scopeVersion(j));
  const [baseline] = useState(() => (previous && isCurrent(j, previous) ? previous : undefined));
  const [checks, mark] = useState(() => baseline?.checks ?? questions.map(() => 0));
  // A saved phase retains its own snapshot, even when the OS scope requires a fresh evaluation.
  const [template]=useState(()=>!previous&&phase?s.inspectionTemplates?.[phase]:undefined);
  const [extraChecks,markExtra]=useState<ExtraCheck[]>(()=>previous
    ? inspectionExtraChecks(previous).map(check=>({...check,result:baseline?check.result:0}))
    : (template?.items??[]).map(item=>({...item,result:0})));
  const templateRevision=previous?.schema===2?previous.templateRevision:previous?undefined:template?.revision;
  const [damages, change] = useState<Draft[]>(() => baseline?.damages ?? []);
  const [note, annotate] = useState(baseline?.note ?? '');
  const [draft, set] = useState<Editor>(empty);
  const [area, selectArea] = useState(0);
  const [allDamageRows, setAllDamageRows] = useState(false);
  const checkHeading = useRef<HTMLHeadingElement>(null);
  const [tab, switchTo] = useState<'damages' | 'checks'>('damages');
  const [notice, setNotice] = useState('');
  const [error, fail] = useState(''),
    [errorTarget, setErrorTarget] = useState<'editor'|'footer'>('editor'),
    [busy, lock] = useState(false);
  const [checkingPhotos,setCheckingPhotos]=useState(false);
  const photoFlight=useRef(false);
  const [dirty, modify] = useState(false);
  const [conflict,setConflict]=useState(false);
  const editorHeading=useRef<HTMLHeadingElement>(null);
  const mapHeading=useRef<HTMLHeadingElement>(null);
  const mapReturn=useRef<HTMLButtonElement>(null);
  const photoPicker=useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const status = useRef<HTMLDivElement>(null);
  const editorStatus = useRef<HTMLDivElement>(null);
  const count = checks.filter(Boolean).length;
  const extraCount=extraEvaluated(extraChecks),extraArea=area===areas.length&&extraChecks.length>0;
  const finalArea=areas.length-1+(extraChecks.length?1:0);
  const areaCounts = areas.map(([label]) => questions.filter((q,n) => q.area === label && !!checks[n]).length);
  const nextPendingArea = Array.from({length:extraArea?areas.length:areas.length-1},(_,n)=>extraArea?n:(area+n+1)%areas.length)
    .find(index=>areaCounts[index]<areas[index][1].length);
  function goArea(index:number, focus = false) {
    selectArea(index);
    if(focus) requestAnimationFrame(()=>{checkHeading.current?.focus({preventScroll:true});checkHeading.current?.scrollIntoView({block:'nearest'});});
  }
  const hasDamageDetails = draft.idx >= 0 || !!(draft.type || draft.note || draft.photos.length);
  const uncommitted = !!(draft.region || hasDamageDetails);
  const used =
    damages.reduce((n, d, i) => (i === draft.idx ? n : n + d.photos.length), 0) + draft.photos.length;
  const historicalPhotos=new Set(j.inspections?.filter(i=>i.phase===phase).flatMap(i=>i.damages.flatMap(d=>d.photos)));
  const freshPhotos=damages.reduce((n,d,i)=>i===draft.idx?n:n+d.photos.filter(p=>typeof p!=='string').length,0)+draft.photos.filter(p=>typeof p!=='string').length;
  const availablePhotoSlots=Math.max(0, Math.min(4-used,8-historicalPhotos.size-freshPhotos));
  const staleTemplate=!!phase&&!previous&&(s.inspectionTemplates?.[phase]?.revision??0)!==(template?.revision??0);
  const stale=conflict||staleTemplate||!!phase&&((currentInspection(j,phase)?.version??0)!==(previous?.version??0)||scopeVersion(j)!==scope);
  const vehicle = s.vehicles.find((v) => v.id === j.vehicleId);
  const source = 'ficha/' + j.id;
  const changed = dirty || uncommitted;
  const guard = useNavigationDraft({dirty:changed||checkingPhotos,saving:busy});
  const saveInFlight = useRef(false);
  function message(text: string,target:'editor'|'footer'='editor') {
    setErrorTarget(target);
    fail(text);
    requestAnimationFrame(() => (target==='editor'?editorStatus:status).current?.focus());
  }
  function patch(data: Partial<Editor>) {
    fail('');
    setNotice('');
    set(previous => ({ ...previous, ...data }));
  }
  async function addPhotos(files:File[]){
    if(!files.length||photoFlight.current||saveInFlight.current)return;
    if(files.length+used>4)return message('Use até quatro fotos nesta versão da inspeção.');
    if(historicalPhotos.size+freshPhotos+files.length>8)return message('Limite de oito fotos distintas nesta etapa, incluindo revisões anteriores.');
    photoFlight.current=true;guard.markDirty();setCheckingPhotos(true);fail('');setNotice('');
    let attached=false;
    try{
      // Sequentially decode a bounded batch, then keep only the original File
      // objects in the draft. A failed photo does not partially attach a lot.
      for(const file of files){try{await validatePhoto(file);}catch(e){throw new Error(file.name+': '+(e instanceof Error?e.message:'Foto inválida.'));}}
      patch({photos:[...draft.photos,...files]});
      attached=true;setNotice(files.length+(files.length===1?' foto conferida.':' fotos conferidas.')+' Conclua a avaria para incluí-la na vistoria.');
    }catch(e){message(e instanceof Error?e.message:'Não foi possível conferir as fotos.');}
    finally{
      photoFlight.current=false;setCheckingPhotos(false);
      if(changed||attached)guard.markDirty();else guard.markClean();
      if(attached)requestAnimationFrame(()=>{const input=photoPicker.current;if(input&&!input.disabled)input.focus({preventScroll:true});else panel.current?.querySelector<HTMLButtonElement>('.inspection-photo-open')?.focus({preventScroll:true});});
    }
  }
  function focusEditor(){
    requestAnimationFrame(()=>{
      editorHeading.current?.focus({preventScroll:true});
      if(matchMedia('(max-width: 860px)').matches)panel.current?.scrollIntoView({block:'start'});
      else editorHeading.current?.scrollIntoView({block:'nearest'});
    });
  }
  function focusMap(){
    mapHeading.current?.focus({preventScroll:true});
    mapHeading.current?.scrollIntoView({block:'start'});
  }
  function selectRegion(region: Region) {
    if(photoFlight.current)return;
    if(draft.region && draft.region !== region && hasDamageDetails){
      switchTo('damages');
      message('Conclua ou descarte a avaria em edição antes de marcar outra peça. Para alterar a região desta avaria, use o campo Alterar peça ou região.');
      return;
    }
    patch({ region });
    switchTo('damages');
    focusEditor();
  }
  function commit() {
    if(photoFlight.current)return;
    if (!draft.region || !draft.type) return message('Selecione a região e o tipo de dano.');
    if (draft.type === 'Outro' && draft.note.trim().length < 2)
      return message('Descreva o dano em Observação.');
    if (draft.idx < 0 && damages.length >= 30) return message('Limite de 30 danos por versão.');
    const damage: Draft = {
      region: draft.region,
      type: draft.type,
      photos: draft.photos,
      note: draft.note,
    };
    setNotice((draft.idx === -1 ? 'Dano registrado' : 'Dano atualizado') + ': ' + regions[draft.region] + '. Salve a inspeção ao concluir.');
    change(
      draft.idx === -1 ? [...damages, damage] : damages.map((d, k) => (draft.idx === k ? damage : d)),
    );
    modify(true);
    set(empty());
    fail('');
    requestAnimationFrame(()=>mapReturn.current?.focus());
  }
  function edit(index: number) {
    if(photoFlight.current)return;
    if (uncommitted) return message('Conclua ou descarte o dano em edição primeiro.');
    switchTo('damages');
    set({ ...damages[index], idx: index });
    setNotice('');
    fail('');
    focusEditor();
  }
  async function save(next: boolean) {
    if (saveInFlight.current||photoFlight.current) return;
    if (stale) return message(staleTemplate?'O checklist adicional mudou. Volte à ficha e reabra a vistoria.':'A vistoria ou a OS mudou. Confira a ficha antes de revisar novamente.','footer');
    if (uncommitted) {
      switchTo('damages');
      return message('Conclua o dano em edição ou descarte o rascunho antes de salvar.');
    }
    if (!damages.length && !count && !extraCount)
      return message('Registre um dano ou avalie pelo menos um ponto do checklist.','footer');
    if (!phase) return;
    saveInFlight.current=true;
    guard.markSaving();
    lock(true);
    fail('');
    try {
      if (!baseline || dirty) {
        const files: File[] = [];
        const records = damages.map((d) => ({
          ...d,
          photos: d.photos.map((photo) => (typeof photo === 'string' ? photo : files.push(photo) - 1)),
        }));
        await mutate('inspection', {
          jobId: j.id,
          phase,
          scope,
          base: previous?.version ?? 0,
          checks,
          note,
          damages: records,
          photos: await Promise.all(files.map(asPhoto)),
          ...(templateRevision!==undefined&&(templateRevision>0||extraChecks.length)?{custom:{templateRevision,results:extraChecks.map(({id,result})=>({id,result}))}}:{}),
        });
      }
      guard.markClean();
      modify(false);
      go(next ? 'orcamento/' + j.id : source);
    } catch (err) {
      if(err instanceof ApiProblem&&err.status===409)setConflict(true);
      if(changed) guard.markDirty(); else guard.markClean();
      message(
        err instanceof TypeError
          ? 'Falha na conexão. Confira as versões salvas antes de tentar de novo.'
          : (err as Error).message,
        'footer',
      );
    } finally {
      saveInFlight.current=false;
      lock(false);
    }
  }
  const canQuote = admin && !j.order && !j.quotes.length;
  const entryInspection = phase === 'exit' ? currentInspection(j, 'entry') : undefined;
  if (!phase || allowedPhase(j) !== phase || pendingExtra(j))
    return (
      <div className="card stack">
        <p>Inspeção indisponível nesta etapa. Confira a situação da OS.</p>
        {changed&&<p className="warn">A situação da OS mudou. As alterações que ainda não foram salvas não serão publicadas nem sobrescreverão a nova versão.</p>}
        <Button variant="outline" onClick={() => go(source)}>Voltar à ficha</Button>
      </div>
    );
  return (
    <div className="inspection stack" aria-busy={busy||checkingPhotos}>
      <p className="inspection-print-note">Vistoria em edição: para imprimir apenas o resumo autorizado, use a ficha do atendimento.</p>
      <div className="between breadcrumb">
        <a href={'#' + source}>
          Ficha
        </a>
        <span>/</span>
        <b>Vistoria de {phases[phase].toLowerCase()}</b>
        <small className="grow">{previous ? 'Base salva · v'+previous.version : 'Nova vistoria'}</small>
        <Badge stage={j.stage} />
      </div>
      <header className="vehicle-bar inspection-overview">
        <div className="inspection-identity">
          <Plate value={j.plate} plateStyle={j.plateStyle}/>
          <div className="inspection-identity-copy">
            <h1>{j.model}</h1>
            <small>{j.year ?? vehicle?.year} · {j.color || vehicle?.color || 'Cor não informada'} · {j.km.toLocaleString('pt-BR')} km na entrada</small>
          </div>
        </div>
        <div className="inspection-counts" aria-label="Resumo da vistoria">
          <div className="inspection-counter"><strong>{damages.length}</strong><span>{damages.length === 1?'avaria':'avarias'}</span></div>
          <div className="inspection-counter"><strong>{used}/4</strong><span>fotos nesta versão</span></div>
          <div className="inspection-progress"><div><strong>{count}/{checks.length}</strong><span> pontos padrão avaliados</span></div>
            <Progress value={Math.round((count*100)/checks.length)} aria-label="Pontos respondidos" aria-valuetext={count+' de '+checks.length}/>{extraChecks.length>0&&<small className="inspection-extra-count">{extraCount}/{extraChecks.length} adicionais avaliados</small>}
          </div>
        </div>
      </header>
      {stale&&!busy&&<p className="warn" role="alert">{staleTemplate?'O checklist adicional mudou.':'A vistoria ou a OS mudou em outro atendimento.'} Seu rascunho não será sobrescrito, mas não pode ser salvo sobre uma versão mais recente. Volte à ficha para conferir a atualização.</p>}
      {previous && !baseline && (
        <p className="warn">
          A OS mudou após a inspeção de saída. Faça uma nova avaliação para esta versão.
        </p>
      )}
      {phase === 'exit' && (entryInspection ? <Comparison entry={entryInspection} exit={{ checks, damages, extraChecks, label: 'Saída em edição' }}/>
        : <p className="inspection-compare-explanation">Não há vistoria de entrada salva para comparar.</p>)}
      <div className="inspection-editor-shell" inert={busy||checkingPhotos}>
      <Tabs className={'inspection-work min-w-0 mode-'+tab} value={tab} onValueChange={(v) => switchTo(v as typeof tab)}>
        <TabsList className="inspect-tabs inspection-mode-tabs" aria-label="Etapas da vistoria">
          <TabsTrigger value="damages"><MapPin aria-hidden="true"/> Avarias <span className="inspection-tab-count">{damages.length}</span>{uncommitted&&<span className="sr-only">, rascunho em edição</span>}</TabsTrigger>
          <TabsTrigger value="checks"><ClipboardCheck aria-hidden="true"/> Checklist <span className="inspection-tab-count">{count}/{checks.length}</span></TabsTrigger>
        </TabsList>
        {uncommitted&&tab==='checks'&&<p className="inspection-draft-warning" role="status">Há uma avaria em edição. Conclua ou descarte o rascunho antes de salvar.</p>}
        <TabsContent value="damages" className="inspection-content inspection-damages">
        <section className="map-panel" aria-labelledby="inspection-map-title">
          <div className="map-head inspection-section-heading">
            <div><h2 id="inspection-map-title" tabIndex={-1} ref={mapHeading}>Mapa do veículo</h2><p>{draft.region&&hasDamageDetails?'Conclua ou descarte a avaria em edição antes de marcar outra peça.':'Escolha uma vista e toque na peça para registrar uma avaria.'}</p></div>
            <span className="inspection-map-key"><i aria-hidden="true"/> Avaria registrada</span>
          </div>
          <div className="map-surface">
            <CarMap selection={draft.region || undefined} pins={damages.map(d=>d.region)} choose={selectRegion} regionPicker={false} showViewCounts/>
          </div>
          <div className="inspection-damage-ledger">
            <div className="inspection-ledger-heading"><h3>Avarias registradas</h3><b>{damages.length}</b></div>
            {damages.length === 0 ? <p className="inspection-damage-empty">Nenhuma avaria registrada. Se houver dano, selecione uma peça no mapa.</p> : <>
              <ol className="damage-list">
                {(allDamageRows?damages:damages.slice(0,6)).map((d,i)=><li key={i}>
                  <Button variant="ghost" className={'inspection-damage-entry'+(draft.idx===i?' editing':'')} onClick={()=>edit(i)}>
                    <span className="inspection-damage-index"><span className="sr-only">Editar avaria </span>{i+1}</span>
                    <span className="inspection-damage-detail"><strong>{regions[d.region]}</strong><small>{d.type} · {d.photos.length===0?'Sem foto':d.photos.length+(d.photos.length===1?' foto':' fotos')}</small>{d.note&&<small className="inspection-damage-note">{d.note}</small>}</span>
                    {d.photos[0]&&<span className="inspection-damage-thumb"><Photo photo={d.photos[0]} alt=""/></span>}
                    <Pencil size={16} aria-hidden="true"/>
                  </Button>
                </li>)}
              </ol>
              {damages.length>6&&<Button variant="ghost" className="inspection-expand-damages" aria-expanded={allDamageRows} onClick={()=>setAllDamageRows(value=>!value)}>{allDamageRows?'Mostrar menos':'Ver todas as '+damages.length+' avarias'} <ChevronRight size={16} aria-hidden="true"/></Button>}
            </>}
          </div>
        </section>
        <section className="inspect-panel inspection-damage-editor" ref={panel} aria-labelledby="inspection-editor-title">
            <div className="editor stack">
              <div className="inspection-section-heading">
                <div><h2 id="inspection-editor-title" tabIndex={-1} ref={editorHeading}>{draft.idx === -1 ? 'Registrar avaria' : 'Editar avaria ' + (draft.idx + 1)}</h2><p>{draft.region?regions[draft.region]:'Selecione a peça no mapa ou na lista.'}</p></div>
                {uncommitted&&<span className="inspection-draft-label">Em edição</span>}
              </div>
              <SearchSelect
                label={hasDamageDetails?"Alterar peça ou região":"Peça ou região"}
                value={draft.region}
                onValueChange={key => patch({ region: Object.hasOwn(regions,key)?key as Region:'' })}
                options={mapRegionOptions}
                placeholder="Buscar peça ou região"
              />
              <fieldset className="damage-types">
                <legend>Tipo de avaria</legend>
                {damageTypes.map((type) => (
                  <Button key={type} variant="outline" className="inspection-damage-type" aria-pressed={draft.type === type} onClick={() => patch({ type })}>
                    {type}
                  </Button>
                ))}
              </fieldset>
              <div className="stack photos">
                <label className="file-pick">
                  <Camera size={20} />
                  <span>{checkingPhotos?'Conferindo fotos…':availablePhotoSlots?'Adicionar fotos':'Limite de fotos atingido'}<small>{used}/4 nesta versão</small></span>
                  <input
                    ref={photoPicker}
                    type="file"
                    multiple disabled={!availablePhotoSlots||checkingPhotos}
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="Fotos do dano"
                    onChange={e=>{
                      const files=Array.from(e.target.files??[]);
                      e.target.value='';
                      void addPhotos(files);
                    }}
                  />
                </label>
                <small>JPEG, PNG ou WebP sem animação · até 4 MB e 24 MP cada. {availablePhotoSlots?availablePhotoSlots+' disponíveis.':'Limite de fotos atingido nesta versão ou etapa.'} Fotos ficam na oficina.</small>
                {draft.photos.length > 0 && (
                  <div className="inspection-photo-grid">
                    {draft.photos.map((photo,i)=><div className="inspection-evidence" key={i}>
                      <Button variant="ghost" className="inspection-photo-open" aria-label={'Ampliar foto '+(i+1)} onClick={()=>open(<PhotoPreview photos={[...draft.photos]} index={i} label={draft.region?regions[draft.region]:'Avaria em edição'}/>)}><Photo photo={photo} alt=""/><span className="inspection-photo-zoom"><Maximize2 size={14} aria-hidden/> Ampliar</span></Button>
                      <Button variant="outline" size="icon" className="inspection-photo-remove" aria-label={'Remover foto '+(i+1)} onClick={()=>patch({photos:draft.photos.filter((_,k)=>k!==i)})}><X size={16} aria-hidden="true"/></Button>
                    </div>)}
                  </div>
                )}
              </div>
              <label>
                Observação interna
                <textarea
                  value={draft.note}
                  maxLength={600}
                  placeholder="Ex. Risco próximo à maçaneta"
                  onChange={(e) => patch({ note: e.target.value })}
                />
              </label>
              {error&&errorTarget==='editor'&&<div className="error" role="alert" ref={editorStatus} tabIndex={-1}>{error}</div>}
              <Button size="lg" onClick={commit}>
                <Check />
                {draft.idx === -1 ? 'Adicionar avaria' : 'Atualizar avaria'}
              </Button>
              <p className={notice?'inspection-notice':'sr-only'} role="status">{notice}</p>
              {uncommitted && (
                <div className="between">
                  <Button variant="outline" onClick={()=>{set(empty());setNotice('Rascunho descartado.');fail('');}}>Descartar rascunho</Button>
                  {draft.idx !== -1 && (
                    <Button variant="destructive" onClick={()=>{change(damages.filter((_,k)=>k!==draft.idx));modify(true);set(empty());setNotice('Avaria removida. Salve a vistoria para confirmar.');fail('');}}><Trash2 size={17} aria-hidden="true"/> Remover avaria</Button>
                  )}
                </div>
              )}
              <small className="inspection-editor-note">As avarias registradas permanecem em rascunho até salvar a vistoria.</small>
                            <div className="inspection-editor-links">
                <Button ref={mapReturn} variant="outline" onClick={focusMap}><MapPin size={17} aria-hidden="true"/> Voltar ao mapa</Button>
                <Button variant="outline" onClick={()=>switchTo('checks')}><ClipboardCheck size={17} aria-hidden="true"/> Ir para checklist</Button>
              </div>
            </div>
        </section>
        </TabsContent>
        <TabsContent value="checks" className="inspection-content inspection-checks">
          <nav className="checklist-area-menu" aria-label="Áreas do checklist">
            <div className="checklist-nav-heading"><h2>Áreas da vistoria</h2><small>{areaCounts.filter((n,i)=>n===areas[i][1].length).length} de {areas.length} concluídas</small></div>
            {areas.map(([label,items],i)=><Button key={label} variant="ghost" className="checklist-area-button" aria-pressed={area===i} onClick={()=>goArea(i)}>
              <span>{label}</span><small>{areaCounts[i]}/{items.length}</small>
            </Button>)}
            {extraChecks.length>0&&<Button variant="ghost" className="checklist-area-button" aria-pressed={extraArea} onClick={()=>goArea(areas.length)}><span>Itens adicionais</span><small>{extraCount}/{extraChecks.length}</small></Button>}
            {nextPendingArea!==undefined&&<Button variant="outline" className="checklist-next-pending" onClick={()=>goArea(nextPendingArea,true)}>Próxima área pendente <ArrowRight size={16} aria-hidden="true"/></Button>}
          </nav>
          <section className="inspect-panel checklist-work-area" aria-labelledby="checklist-area-title">
            <div className="editor stack">
              <div className="checklist-area-mobile"><ChoiceSelect label="Área do checklist" value={String(area)} onValueChange={key=>goArea(+key)}
                options={[...areas.map(([label,items],i)=>({value:String(i),label:label+' · '+areaCounts[i]+'/'+items.length})),...(extraChecks.length?[{value:String(areas.length),label:'Itens adicionais · '+extraCount+'/'+extraChecks.length}]:[])]}/></div>
              <div className="inspection-section-heading checklist-heading">
                <div><small>{extraArea?'Checklist privado da oficina':'Área '+(area+1)+' de '+areas.length}</small><h2 id="checklist-area-title" ref={checkHeading} tabIndex={-1}>{extraArea?'Itens adicionais':areas[area][0]}</h2><p>{extraArea?'Avaliação opcional. Estes itens não aparecem no resumo do cliente nem na impressão.':'Selecione o estado de cada item. Sem resposta fica como não avaliado.'}</p></div>
                <strong className="checklist-area-progress">{extraArea?extraCount+'/'+extraChecks.length:areaCounts[area]+'/'+areas[area][1].length}</strong>
              </div>
              <div className="checklist-rows">
                {extraArea?<ExtraCheckRows checks={extraChecks} onChange={(id,result)=>{modify(true);fail('');markExtra(previous=>previous.map(check=>check.id===id?{...check,result}:check));}}/>:questions.map((q, i) =>
                  q.area === areas[area][0] && (
                    <InspectionCheckRow key={i} id={'check-question-'+i} label={q.item} result={checks[i]} onChange={value=>{modify(true);fail('');mark(previous=>previous.map((v,n)=>n===i?value:v));}}/>
                  ),
                )}
              </div>
              <div className="between checklist-pagination">
                <Button variant="outline" disabled={!area} onClick={()=>goArea(area-1,true)}><ArrowLeft size={16} aria-hidden="true"/> Área anterior</Button>
                {nextPendingArea!==undefined&&<Button variant="outline" className="checklist-pending-mobile" onClick={()=>goArea(nextPendingArea,true)}>Próxima pendente</Button>}
                <Button disabled={area===finalArea} onClick={()=>goArea(area+1,true)}>Próxima área <ArrowRight size={16} aria-hidden="true"/></Button>
              </div>
              <label className="checklist-notes">
                Notas internas da vistoria
                <textarea
                  value={note}
                  maxLength={600}
                  onChange={(e) => {
                    modify(true);
                    annotate(e.target.value);
                  }}
                />
              </label>
            </div>
        </section>
        </TabsContent>
      </Tabs>
      </div>
      <footer className="inspection-footer">
        {error && errorTarget==='footer' && (
          <div className="error" role="alert" ref={status} tabIndex={-1}>
            {error}
          </div>
        )}
        <div className="inspection-footer-status" role="status">
          <strong>{busy?'Salvando vistoria…':checkingPhotos?'Conferindo fotos…':changed?'Alterações não salvas':'Vistoria privada'}</strong>
          <small>{uncommitted?'Conclua a avaria em edição antes de salvar.':count+' pontos padrão avaliados'+(extraChecks.length?' · '+extraCount+'/'+extraChecks.length+' adicionais':'')+' · '+damages.length+' avarias'}</small>
        </div>
        <div className="inspection-footer-actions">
          <Button variant="outline" disabled={busy||checkingPhotos} onClick={()=>go(source)}><ArrowLeft size={17} aria-hidden="true"/> Voltar à ficha</Button>
          <Button variant={canQuote?'outline':'default'} disabled={busy||checkingPhotos||stale} onClick={()=>save(false)}>{busy?'Salvando…':'Salvar na ficha'}</Button>
          {canQuote&&<Button disabled={busy||checkingPhotos||stale} onClick={()=>save(true)}>Salvar e ir ao orçamento <ArrowRight size={17} aria-hidden="true"/></Button>}
        </div>
      </footer>
    </div>
  );
}
