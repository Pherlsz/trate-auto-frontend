import {useState} from 'react';
import {ArrowLeft,RotateCcw,SlidersHorizontal} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {FilterTabs} from '@/components/ui/filter-tabs';
import {Form} from '@/ui';
import type {DemoScenario,DemoRole} from './api';
import './demo-controls.css';

export type DemoConfig={scenario:DemoScenario;role:DemoRole};
const scenarios:{value:DemoScenario;label:string;description:string}[]=[
 {value:'busy',label:'Oficina em movimento',description:'Pátio com veículos em várias etapas, orçamento e agenda.'},
 {value:'empty',label:'Primeiro dia',description:'Oficina sem cadastros operacionais, pronta para a primeira entrada.'},
 {value:'complete',label:'Atendimento completo',description:'Acompanhe um atendimento, da entrada à entrega do veículo.'},
 {value:'finance',label:'Gestão e compras',description:'Explore caixa, parcelas, estoque, pedidos e contas a pagar.'},
];
const scenarioLabel=(value:DemoScenario)=>scenarios.find(item=>item.value===value)?.label??'Oficina em movimento';
const roleLabel=(value:DemoRole)=>value==='admin'?'Gestão':'Técnico';

export function DemoChoiceFields({value,onChange,disabled=false}:{value:DemoConfig;onChange:(next:DemoConfig)=>void;disabled?:boolean}){
 return <div className="demo-choice-fields">
  <div className="demo-choice-group">
   <ChoiceSelect label="Cenário da oficina" value={value.scenario} disabled={disabled} onValueChange={next=>{const choice=scenarios.find(item=>item.value===next);if(choice)onChange({...value,scenario:choice.value});}} options={scenarios}/>
   <p className="demo-field-note">{scenarios.find(item=>item.value===value.scenario)?.description}</p>
  </div>
  <div className="demo-choice-group">
   <div className="demo-role-choice"><span className="demo-control-label">Perfil de acesso</span><FilterTabs<DemoRole> label="Perfil de acesso" value={value.role} onValueChange={role=>{if(!disabled)onChange({...value,role})}} items={[{value:'admin',label:'Gestão',disabled},{value:'tech',label:'Técnico',disabled}]}/></div>
   <p className="demo-field-note">{value.role==='admin'?'Acesso às telas de gestão e operação.':'Acesso à operação, sem financeiro ou controles de gestão.'}</p>
  </div>
 </div>;
}
export function DemoToolbar({config,onOpen}:{config:DemoConfig;onOpen:()=>void}){
 return <aside className="demo-toolbar no-print" aria-label="Ambiente de demonstração">
  <div className="demo-toolbar-copy"><span className="demo-indicator">Demonstração</span><small>Dados fictícios · {scenarioLabel(config.scenario)} · {roleLabel(config.role)}</small></div>
  <Button variant="outline" className="demo-config-button" onClick={onOpen} aria-label="Trocar cenário e perfil da demonstração"><SlidersHorizontal size={17} aria-hidden/><span>Trocar cenário</span></Button>
 </aside>;
}
export function DemoSettings({initial,onApply}:{initial:DemoConfig;onApply:(config:DemoConfig,reset:boolean)=>void}){
 const [draft,setDraft]=useState(initial);
 const changed=draft.scenario!==initial.scenario||draft.role!==initial.role;
 return <Form className="demo-settings" dialogSize="standard" title="Cenário e perfil"
  dialogDescription="Experimente outro cenário de oficina ou troque o perfil de acesso."
  submit="Aplicar" disabled={!changed} run={async()=>onApply(draft,false)}>
  <DemoChoiceFields value={draft} onChange={setDraft}/>
  <p className="demo-settings-note">Trocar o cenário ou recarregar a página substitui os dados simulados. Trocar apenas o perfil mantém as alterações.</p>
  <div className="demo-settings-reset"><Button type="button" variant="outline" data-press-stable onClick={()=>onApply(initial,true)}><RotateCcw size={16} aria-hidden/>Reiniciar demonstração</Button></div>
 </Form>;
}
export function DemoPortalBanner(){
 return <aside className="demo-portal-banner no-print" aria-label="Portal de demonstração"><div><strong>Demonstração</strong><small>Portal com dados fictícios</small></div><a href="/app/#patio" className="ds-button" aria-label="Voltar à demonstração da oficina"><ArrowLeft size={16} aria-hidden/>Voltar à oficina</a></aside>;
}