import {useRef,useState} from 'react';
import {ArrowDown,ArrowUp,ClipboardCheck,Plus,Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {isAmbiguousMutationFailure} from '@/lib/mutation-failure';
import {ApiProblem,Form,useFlow} from '@/ui';
import {phases,questions,type Phase} from '../../../shared/inspection.ts';
import {defaultInspectionTemplates,maxInspectionTemplateItems,minInspectionTemplateLabelLength,maxInspectionTemplateLabelLength,cleanInspectionTemplateLabel,inspectionTemplateLabelKey,type InspectionTemplateItem,type PhaseInspectionTemplate} from '../../../shared/inspection-template.ts';
import './inspection-template-settings.css';

function TemplateEditor({phase,initial}:{phase:Phase;initial:PhaseInspectionTemplate}){
 const {s,admin,mutate,close,refresh}=useFlow();
 const [items,setItems]=useState<InspectionTemplateItem[]>(()=>initial.items.map(i=>({...i}))),[saving,setSaving]=useState(false),[conflict,setConflict]=useState(false);
 const lock=useRef(false),addRef=useRef<HTMLButtonElement>(null);
 const current=(s.inspectionTemplates??defaultInspectionTemplates())[phase];
 const stale=conflict||current.revision!==initial.revision,disabled=!admin||saving||stale;
 const dirty=JSON.stringify(items)!==JSON.stringify(initial.items);
 const labels=items.map(i=>cleanInspectionTemplateLabel(i.label));
 const duplicate=new Set(labels.map(inspectionTemplateLabelKey)).size!==labels.length;
 const valid=items.length<=maxInspectionTemplateItems&&labels.every(label=>label.length>=minInspectionTemplateLabelLength&&label.length<=maxInspectionTemplateLabelLength)&&!duplicate;
 const guard=useNavigationDraft({dirty,saving,scope:'dialog'});
 function change(next:InspectionTemplateItem[]){guard.markDirty();setItems(next);}
 function add(){if(disabled||items.length>=maxInspectionTemplateItems)return;const id=crypto.randomUUID();change([...items,{id,label:''}]);requestAnimationFrame(()=>document.getElementById('template-item-'+id)?.focus());}
 function remove(index:number){if(disabled)return;const next=items.filter((_,n)=>n!==index);change(next);requestAnimationFrame(()=>{const id=next[Math.min(index,next.length-1)]?.id;if(id)document.getElementById('template-item-'+id)?.focus();else addRef.current?.focus();});}
 function move(index:number,offset:number){const target=index+offset;if(disabled||target<0||target>=items.length)return;const next=[...items];[next[index],next[target]]=[next[target],next[index]];change(next);requestAnimationFrame(()=>document.getElementById('template-item-'+next[target].id)?.focus());}
 return <Form title={'Itens adicionais · '+phases[phase]} submit="Salvar checklist adicional" dialogSize="wide" className="inspection-template-form" disabled={disabled||!dirty||!valid}
  run={async()=>{if(disabled||!dirty||!valid||lock.current)return;lock.current=true;guard.markSaving();setSaving(true);try{
   await mutate<PhaseInspectionTemplate>('inspection-template',{phase,expectedRevision:initial.revision,items:items.map((i,n)=>({id:i.id,label:labels[n]}))});guard.markClean();close();
  }catch(error){if(error instanceof ApiProblem&&error.status===409||isAmbiguousMutationFailure(error)){setConflict(true);if(isAmbiguousMutationFailure(error))try{await refresh()}catch{};}guard.markDirty();throw error;}finally{lock.current=false;setSaving(false);}}}>
  <p>Adicione até {maxInspectionTemplateItems} itens próprios da oficina. Os {questions.length} pontos padrão permanecem intactos. Essas alterações valem para novas vistorias desta etapa; versões salvas mantêm seu conteúdo original.</p>
  {stale&&<p className="warn" role="alert">O checklist mudou ou não foi possível confirmar o último registro. Feche e confira a configuração atual antes de tentar novamente.</p>}
  <div className="inspection-template-list" role="group" aria-label="Itens personalizados">{items.map((item,index)=><div key={item.id} className="inspection-template-row">
   <label htmlFor={'template-item-'+item.id}>Item {index+1}<input id={'template-item-'+item.id} value={item.label} required minLength={minInspectionTemplateLabelLength} maxLength={maxInspectionTemplateLabelLength} disabled={disabled} onChange={e=>change(items.map(i=>i.id===item.id?{...i,label:e.target.value}:i))} placeholder="Ex.: Lacre do estepe"/></label>
   <div className="inspection-template-actions"><Button variant="outline" size="icon" disabled={disabled||index===0} aria-label={'Subir item '+(index+1)} onClick={()=>move(index,-1)}><ArrowUp aria-hidden/></Button><Button variant="outline" size="icon" disabled={disabled||index===items.length-1} aria-label={'Descer item '+(index+1)} onClick={()=>move(index,1)}><ArrowDown aria-hidden/></Button><Button variant="ghost" size="icon" disabled={disabled} aria-label={'Remover item '+(index+1)} onClick={()=>remove(index)}><Trash2 aria-hidden/></Button></div>
  </div>)}</div>
  {duplicate&&<p className="warn" role="status">Use nomes distintos para os itens adicionais.</p>}
  <div className="inspection-template-add"><small role="status">{items.length} de {maxInspectionTemplateItems} itens personalizados</small><Button ref={addRef} variant="outline" disabled={disabled||items.length>=maxInspectionTemplateItems} onClick={add}><Plus aria-hidden size={16}/>Adicionar item</Button></div>
 </Form>;
}
export function InspectionTemplateSettings(){
 const {s,admin,open}=useFlow(),templates=s.inspectionTemplates??defaultInspectionTemplates();if(!admin)return null;
 return <section className="card settings-panel inspection-template-settings" aria-labelledby="inspection-template-settings-title"><div className="settings-card-heading"><ClipboardCheck aria-hidden size={22}/><div><h3 id="inspection-template-settings-title">Checklist da oficina</h3><p>Acrescente itens à vistoria sem alterar os pontos padrão. Os adicionais são privados e opcionais.</p></div></div><div className="inspection-template-phases">{(['entry','exit'] as const).map(phase=><div key={phase} className="inspection-template-phase"><div><strong>{phases[phase]}</strong><small>{templates[phase].items.length} {templates[phase].items.length===1?'item adicional':'itens adicionais'}</small></div><Button variant="outline" onClick={()=>open(<TemplateEditor phase={phase} initial={templates[phase]}/>)} aria-label={'Configurar itens adicionais de '+phases[phase].toLowerCase()}>Configurar</Button></div>)}</div></section>;
}
