import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Building2,Calculator,MapPin,Phone,Save,ShieldCheck,Info} from 'lucide-react';
import {Input} from '@/components/base/input/input';
import {Checkbox} from '@/components/ui/checkbox';
import {Button} from '@/components/ui/button';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {money,cents} from '../shared/domain.ts';
import {calculateHourlyRate,brazilStates,defaultShopSettings,type ShopSettings} from '../shared/shop-settings.ts';
import {price,useFlow,go} from './ui.tsx';
import {InspectionTemplateSettings} from './components/application/inspection-template-settings';
import './settings.css';

type AddressDraft={postalCode:string;street:string;number:string;neighborhood:string;city:string;uf:string;complement:string};
type Draft={name:string;specialty:string;phone:string;showPhone:boolean;hasAddress:boolean;address:AddressDraft;hourlyRate:string};
const emptyAddress:AddressDraft={postalCode:'',street:'',number:'',neighborhood:'',city:'',uf:'',complement:''};
const states=brazilStates.map(value=>({value,label:value}));
const fromSettings=(settings:ShopSettings):Draft=>({name:settings.name,specialty:settings.specialty??'',phone:settings.phone??'',showPhone:settings.showPhone,hasAddress:!!settings.address,address:{...emptyAddress,...settings.address},hourlyRate:settings.hourlyRateCents===undefined?'':price(settings.hourlyRateCents)});
const nullable=(value:string)=>value.trim()||null;
const digits=(value:string)=>value.replace(/\D/g,'');
const numberInput=(value:string)=>/^\d+(?:[,.]\d+)?$/.test(value.trim())?Number(value.trim().replace(',','.')):NaN;
const decimal=(value:number)=>value.toLocaleString('pt-BR',{maximumFractionDigits:2});

type TextFieldProps={label:string;value:string;onChange:(value:string)=>void;type?:'text'|'tel';inputMode?:'text'|'numeric'|'decimal'|'tel';autoComplete?:string;placeholder?:string;required?:boolean;maxLength?:number;hint?:string};
function Field({required,...props}:TextFieldProps){return <Input {...props} isRequired={required} validationBehavior="native" className="ds-form-field" fieldClassName="ds-board-field"/>;}

function HourlyCalculator({onUse}:{onUse:(rate:number)=>void}){
 const [values,setValues]=useState({monthlyCosts:'',workDays:'',hours:'',technicians:'',billable:'',margin:''});
 const [applied,setApplied]=useState(false);
 const update=(key:keyof typeof values)=>(value:string)=>{setValues(v=>({...v,[key]:value}));setApplied(false);};
 const inputs={monthlyCostsCents:cents(values.monthlyCosts),workDays:numberInput(values.workDays),hoursPerDay:numberInput(values.hours),technicians:numberInput(values.technicians),billablePercent:numberInput(values.billable),marginPercent:numberInput(values.margin)};
 const result=calculateHourlyRate(inputs);
 const allFilled=Object.values(values).every(v=>v.trim());
 const issue=values.monthlyCosts&&!(Number.isSafeInteger(inputs.monthlyCostsCents)&&inputs.monthlyCostsCents>0)?'Informe os custos mensais em reais.':values.workDays&&!(Number.isInteger(inputs.workDays)&&inputs.workDays>=1&&inputs.workDays<=31)?'Dias úteis: informe de 1 a 31.':values.hours&&!(inputs.hoursPerDay>0&&inputs.hoursPerDay<=24)?'Horas por dia: informe um valor até 24.':values.technicians&&!(Number.isInteger(inputs.technicians)&&inputs.technicians>=1&&inputs.technicians<=100)?'Técnicos: informe de 1 a 100.':values.billable&&!(inputs.billablePercent>0&&inputs.billablePercent<=100)?'Horas faturáveis: informe acima de 0% até 100%.':values.margin&&!(inputs.marginPercent>=0&&inputs.marginPercent<100)?'Margem: informe de 0% a menos de 100%.':allFilled&&!result?'Estimativa fora do intervalo permitido. Confira os valores.':'';
 return <details className="settings-calculator">
   <summary><Calculator aria-hidden size={19}/><span>Calcular valor-hora</span>{result&&<strong>{money(result.targetRateCents)}</strong>}</summary>
   <div className="settings-calculator-body">
   <div className="settings-fields calculator-fields">
     <div className="settings-span"><Field label="Custos fixos mensais (R$)" inputMode="decimal" value={values.monthlyCosts} onChange={update('monthlyCosts')} placeholder="Ex.: 12000,00" maxLength={10} hint="Aluguel, salários, contas e demais custos fixos."/></div>
     <Field label="Dias úteis no mês" inputMode="numeric" value={values.workDays} onChange={update('workDays')} placeholder="Ex.: 22" maxLength={2} hint="1 a 31 dias"/>
     <Field label="Horas por dia" inputMode="decimal" value={values.hours} onChange={update('hours')} placeholder="Ex.: 8" maxLength={5} hint="Até 24 h"/>
     <Field label="Técnicos" inputMode="numeric" value={values.technicians} onChange={update('technicians')} placeholder="Ex.: 2" maxLength={3} hint="1 a 100"/>
     <Field label="Horas faturáveis (%)" inputMode="decimal" value={values.billable} onChange={update('billable')} placeholder="Ex.: 70" maxLength={6} hint="Percentual das horas que viram serviço cobrado."/>
     <div className="settings-span"><Field label="Margem desejada (%)" inputMode="decimal" value={values.margin} onChange={update('margin')} placeholder="Ex.: 20" maxLength={6} hint="Menor que 100%"/></div>
   </div>
   {result?<div className="settings-calculation-result" aria-live="polite">
      <div><small>Horas faturáveis no mês</small><strong>{decimal(result.billableHours)} h</strong></div><div><small>Hora de equilíbrio</small><strong>{money(result.breakEvenRateCents)}</strong></div>
      <div className="settings-rate-suggestion"><div><small>Valor-hora sugerido</small><strong>{money(result.targetRateCents)}</strong></div><Button type="button" onClick={()=>{onUse(result.targetRateCents);setApplied(true)}}>Usar valor sugerido</Button></div>
      {applied&&<p role="status">Valor copiado para o campo de referência. Salve as configurações para confirmar.</p>}
    </div>:<p className="settings-calculation-empty" role="status">{issue||'Preencha os campos para calcular.'}</p>}
    <details className="settings-formula"><summary>Como é calculado</summary><p>Horas faturáveis = dias úteis × horas por dia × técnicos × percentual faturável.</p><p>Hora de equilíbrio = custos fixos ÷ horas faturáveis.</p><p>Valor sugerido = (custos fixos ÷ horas faturáveis) ÷ (1 − margem desejada). Valores arredondados para cima em centavos.</p><p>Estimativa de referência, não inclui peças, impostos ou custos variáveis que não estiverem nos custos informados.</p></details>
 </div>
 </details>;
}

export function Settings({mode='settings'}:{mode?:'settings'|'onboarding'}={}){
 const {s,admin,mutate}=useFlow();
 const onboarding=mode==='onboarding';
 const [step,setStep]=useState<1|2|3>(1);
 const source:ShopSettings=s.shopSettings??defaultShopSettings(s.shop);
 const [baseline,setBaseline]=useState<ShopSettings>(source),[draft,setDraft]=useState(()=>fromSettings(source));
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 const lock=useRef(false),errorRef=useRef<HTMLParagraphElement>(null);
 const dirty=JSON.stringify(draft)!==JSON.stringify(fromSettings(baseline)),stale=source.revision!==baseline.revision;
 const guard=useNavigationDraft({dirty,saving:busy,scope:'page',enabled:admin});
 const phoneDigits=digits(draft.phone),phoneValid=/^\d{10,11}$/.test(phoneDigits);
 function reset(settings:ShopSettings){guard.markClean();setBaseline(settings);setDraft(fromSettings(settings));setError('');}
 useEffect(()=>{if(!dirty&&stale)reset(source);},[source.revision,dirty,stale]);
 useEffect(()=>{if(error)errorRef.current?.focus();},[error]);
 const change=<K extends keyof Draft>(key:K,value:Draft[K])=>{guard.markDirty();setDraft(d=>({...d,[key]:value}));setSaved(false);};
 const addressChange=(key:keyof AddressDraft,value:string)=>{guard.markDirty();setDraft(d=>({...d,address:{...d.address,[key]:value}}));setSaved(false);};
 function validateIdentity(){
   if(draft.name.trim().length<2)throw new Error('Informe o nome da oficina.');
   if(draft.specialty.trim()&&draft.specialty.trim().length<2)throw new Error('Informe a especialidade com pelo menos dois caracteres ou deixe vazio.');
   if(draft.phone.trim()&&!phoneValid)throw new Error('Informe o telefone com DDD e 10 ou 11 dígitos.');
   if(draft.showPhone&&!phoneValid)throw new Error('Cadastre um telefone válido antes de exibi-lo ao cliente.');
 }
 function validateAddress(){
   const a=draft.address,postalCode=digits(a.postalCode);
   if(draft.hasAddress&&(a.street.trim().length<2||!a.number.trim()||a.city.trim().length<2||!states.some(u=>u.value===a.uf)))throw new Error('Preencha logradouro, número, cidade e UF do endereço.');
   if(draft.hasAddress&&a.postalCode.trim()&&postalCode.length!==8)throw new Error('O CEP deve ter 8 dígitos.');
 }
 function moveStep(next:1|2|3){setError('');setStep(next);requestAnimationFrame(()=>document.getElementById('settings-step-heading')?.focus());}
 function continueStep(){try{if(step===1)validateIdentity();else if(step===2)validateAddress();moveStep(step===1?2:3);}catch(e){setError(e instanceof Error?e.message:'Confira os dados.');}}
 async function save(event:FormEvent<HTMLFormElement>){
   event.preventDefault();if(lock.current||stale)return;if(onboarding&&step<3){continueStep();return;}if(!onboarding&&!dirty)return;
   setError('');setSaved(false);
   try{
     validateIdentity();validateAddress();
     const name=draft.name.trim(),a=draft.address,postalCode=digits(a.postalCode);
     const hourlyRateCents=draft.hourlyRate.trim()?cents(draft.hourlyRate):null;
     if(hourlyRateCents!==null&&(!Number.isSafeInteger(hourlyRateCents)||hourlyRateCents<=0))throw new Error('Digite um valor-hora positivo em reais, ou deixe vazio.');
     const address=draft.hasAddress?{street:a.street.trim(),number:a.number.trim(),city:a.city.trim(),uf:a.uf,...(postalCode?{postalCode}:{}),...(nullable(a.neighborhood)?{neighborhood:a.neighborhood.trim()}:{}),...(nullable(a.complement)?{complement:a.complement.trim()}:{})}:null;
     lock.current=true;guard.markSaving();setBusy(true);
     const result=await mutate<ShopSettings>('settings',{expectedRevision:baseline.revision,name,specialty:nullable(draft.specialty),phone:draft.phone.trim()?phoneDigits:null,showPhone:draft.showPhone,address,hourlyRateCents});
     reset(result);
     setSaved(true);
     if(onboarding)go('patio');
   }catch(e){guard.markDirty();setError(e instanceof Error?e.message:'Não foi possível salvar as configurações.');}
   finally{lock.current=false;setBusy(false);}
 }
 if(!admin)return <p role="alert">Configurações disponíveis apenas para gestão.</p>;
 return <><form className={'shop-settings'+(onboarding?' settings-onboarding':'')} onSubmit={save} aria-busy={busy}>
   {onboarding?<header className="settings-guide"><div><small>Primeiros passos · Etapa {step} de 3</small><h2 id="settings-step-heading" tabIndex={-1}>{['Identificação da oficina','Endereço da oficina','Valor-hora de referência'][step-1]}</h2><p>{step===1?'Confira o nome e, se quiser, adicione contato.':step===2?'Opcional. O endereço permanece interno.':'Opcional. Informe ou calcule uma referência de mão de obra.'}</p></div><ol className="settings-steps" aria-label="Etapas da configuração">{['Oficina','Endereço','Valor-hora'].map((title,i)=><li key={title} aria-current={step===i+1?'step':undefined} data-complete={step>i+1||undefined}><span>{i+1}</span>{title}</li>)}</ol></header>:<div className="settings-top"><div><h2>Dados da oficina</h2><p>Organize as informações de atendimento e sua referência de mão de obra.</p></div>{!dirty&&saved?<span className="settings-saved" role="status">Configurações salvas</span>:null}</div>}
   {stale&&<div className="settings-warning" role="alert"><span>As configurações foram alteradas em outra sessão. Recarregue para conferir a versão atual.</span><Button variant="outline" onClick={()=>{reset(source);setSaved(false)}}>Recarregar dados</Button></div>}
   {error&&<p className="settings-error" role="alert" ref={errorRef} tabIndex={-1}>{error}</p>}
   <fieldset className="settings-grid" disabled={busy||stale}>
    <section className="card settings-panel" aria-labelledby="settings-identity" hidden={onboarding&&step!==1}>
      <div className="settings-card-heading"><Building2 size={22} aria-hidden/><div><h3 id="settings-identity">Identificação</h3><p>Nome e telefone que o cliente verá.</p></div></div>
      <Field label="Nome da oficina" value={draft.name} onChange={v=>change('name',v)} required maxLength={100} autoComplete="organization"/>
      <Field label="Especialidade (opcional)" value={draft.specialty} onChange={v=>change('specialty',v)} placeholder="Ex.: mecânica geral e elétrica" maxLength={100}/>
      <Field label="Telefone (opcional)" type="tel" value={draft.phone} onChange={v=>{guard.markDirty();setDraft(d=>({...d,phone:v,showPhone:false}));setSaved(false)}} inputMode="tel" autoComplete="tel-national" placeholder="(51) 99999-9999" maxLength={20} hint="DDD e número, sem código do país."/>
      <Checkbox isSelected={draft.showPhone} isDisabled={!phoneValid||busy||stale} onChange={v=>change('showPhone',v)} className="settings-checkbox">Exibir telefone no portal do cliente</Checkbox>
      <div className="settings-public-preview"><small><ShieldCheck size={15} aria-hidden/> No link do cliente</small><strong>{draft.name.trim()||'Nome da oficina'}</strong>{draft.showPhone&&phoneValid?<span><Phone size={15} aria-hidden/>{draft.phone}</span>:<small>Telefone não exibido</small>}</div>
    </section>
    <section className="card settings-panel" aria-labelledby="settings-address" hidden={onboarding&&step!==2}>
      <div className="settings-card-heading"><MapPin size={22} aria-hidden/><div><h3 id="settings-address">Endereço interno</h3><p>Não é publicado no portal do cliente.</p></div></div>
      <Checkbox isSelected={draft.hasAddress} onChange={v=>change('hasAddress',v)} className="settings-checkbox">Registrar endereço da oficina</Checkbox>
      {draft.hasAddress?<div className="settings-fields">
       <Field label="CEP (opcional)" inputMode="numeric" value={draft.address.postalCode} onChange={v=>addressChange('postalCode',v)} placeholder="00000-000" maxLength={9} autoComplete="postal-code"/>
       <Field label="Número" value={draft.address.number} onChange={v=>addressChange('number',v)} required maxLength={20} placeholder="Ex.: 123 ou s/n"/>
       <div className="settings-span"><Field label="Logradouro" value={draft.address.street} onChange={v=>addressChange('street',v)} required maxLength={150} autoComplete="address-line1"/></div>
       <Field label="Bairro (opcional)" value={draft.address.neighborhood} onChange={v=>addressChange('neighborhood',v)} maxLength={100}/>
       <Field label="Complemento (opcional)" value={draft.address.complement} onChange={v=>addressChange('complement',v)} maxLength={100} autoComplete="address-line2"/>
       <Field label="Cidade" value={draft.address.city} onChange={v=>addressChange('city',v)} required maxLength={100} autoComplete="address-level2"/>
       <ChoiceSelect label="UF" value={draft.address.uf} onValueChange={v=>addressChange('uf',v)} required options={states}/>
      </div>:<small className="settings-address-empty">{baseline.address?'O endereço será removido ao salvar.':'Endereço não cadastrado.'}</small>}
    </section>
    <section className="card settings-panel settings-rate-panel" aria-labelledby="settings-rate" hidden={onboarding&&step!==3}>
      <div className="settings-rate-manual"><div className="settings-card-heading"><Calculator size={22} aria-hidden/><div><h3 id="settings-rate">Valor-hora de referência</h3><p>Defina o valor usado como referência interna da mão de obra.</p></div></div>
       <Field label="Valor-hora (R$)" value={draft.hourlyRate} onChange={v=>change('hourlyRate',v)} inputMode="decimal" placeholder="Ex.: 120,00" maxLength={10} hint="Opcional; você pode calcular ou informar um valor."/>
       <p className="settings-information"><Info size={17} aria-hidden/>O valor não altera automaticamente os preços dos serviços nem os orçamentos existentes.</p>
      </div>
      <HourlyCalculator onUse={rate=>change('hourlyRate',price(rate))}/>
    </section>
   </fieldset>
   {onboarding?<footer className={'settings-actions settings-guide-actions'+(dirty?' settings-actions-dirty':'')}><small>{step===3?'Salve para concluir a configuração.':'Nenhum dado será salvo até a última etapa.'}</small>{step>1&&<Button variant="outline" disabled={busy} onClick={()=>moveStep(step===3?2:1)}>Voltar</Button>}{step<3?<Button key="next-step" type="button" disabled={busy||stale} onClick={e=>{e.preventDefault();continueStep()}}>{step===2&&!draft.hasAddress?'Pular endereço':'Continuar'}</Button>:<Button key="finish-setup" type="submit" disabled={busy||stale}><Save size={17} aria-hidden/>{busy?'Salvando…':'Concluir configuração'}</Button>}</footer>:dirty&&<footer className="settings-actions settings-actions-dirty"><small role="status">{busy?'Salvando…':'Alterações não salvas'}</small><Button variant="outline" disabled={busy} onClick={()=>{reset(source);setSaved(false)}} aria-label="Descartar alterações"><span className="settings-action-full">Descartar alterações</span><span className="settings-action-short" aria-hidden="true">Descartar</span></Button><Button type="submit" aria-label={busy?'Salvando…':'Salvar configurações'} disabled={busy||stale}><Save size={17} aria-hidden/><span className="settings-action-full">{busy?'Salvando…':'Salvar configurações'}</span><span className="settings-action-short" aria-hidden="true">{busy?'Salvando…':'Salvar'}</span></Button></footer>}
 </form>{!onboarding&&<InspectionTemplateSettings/>}</>;
}
