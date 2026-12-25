import {Button} from '@/components/ui/button';
import {FilterTabs} from '@/components/ui/filter-tabs';
import {SearchSelect} from '@/components/ui/search-select';
import type {Supplier} from '../../../shared/suppliers.ts';
import './supplier-directory.css';

export type SupplierChoice={mode:'manual';name:string}|{mode:'registered';id:string;revision?:number};
export const manualSupplier=():SupplierChoice=>({mode:'manual',name:''});
export function validSupplierChoice(choice:SupplierChoice,suppliers:readonly Supplier[],required=false){
 if(choice.mode==='manual'){const length=choice.name.trim().length;return (!required&&length===0)||(length>=2&&length<=150);}
 return !!choice.id&&suppliers.some(s=>s.active&&s.id===choice.id&&s.revision===choice.revision);
}
export function supplierChoicePayload(choice:SupplierChoice){
 return choice.mode==='manual'?{...(choice.name.trim()?{supplier:choice.name.trim()}: {})}:{supplierId:choice.id,expectedSupplierRevision:choice.revision};
}
/** A name typed or suggested is never silently linked to a directory record. */
export function SupplierField({value,onChange,suppliers,required=false,disabled=false,suggestions=[]}:{value:SupplierChoice;onChange:(value:SupplierChoice)=>void;suppliers:readonly Supplier[];required?:boolean;disabled?:boolean;suggestions?:readonly string[]}){
 const active=suppliers.filter(s=>s.active),stale=value.mode==='registered'&&!!value.id&&!validSupplierChoice(value,suppliers,required);
 const options=active.map(s=>({value:s.id,label:s.name,keywords:[s.contactName,s.phone,s.email].filter(Boolean).join(' ')}));
 return <div className="supplier-choice">
  {(active.length>0||value.mode==='registered')&&<FilterTabs label="Origem do fornecedor" value={value.mode} onValueChange={mode=>{if(!disabled&&mode!==value.mode)onChange(mode==='manual'?manualSupplier():{mode:'registered',id:''});}} items={[{value:'manual',label:'Nome manual',disabled},{value:'registered',label:'Cadastrado',disabled:disabled||!active.length}]}/>}
  {value.mode==='manual'?<>
    <label>Fornecedor{required?'':' (opcional)'}<input disabled={disabled} required={required} minLength={2} maxLength={150} value={value.name} onChange={e=>onChange({mode:'manual',name:e.target.value})} placeholder="Nome do fornecedor"/></label>
    {suggestions.length>0&&<div className="purchase-supplier-suggestions"><small>Sugestões de nomes usados para esta peça</small><div>{suggestions.slice(0,4).map(name=><Button key={name} disabled={disabled} variant="outline" onClick={()=>onChange({mode:'manual',name})}>{name}</Button>)}</div></div>}
  </>:<>
    <SearchSelect disabled={disabled} label="Fornecedor cadastrado" required value={value.id} onValueChange={id=>{const supplier=active.find(s=>s.id===id);onChange(supplier?{mode:'registered',id:supplier.id,revision:supplier.revision}:{mode:'registered',id:''});}} options={options}/>
    {stale&&<div className="warn supplier-choice-stale" role="alert"><span>O cadastro do fornecedor mudou. Selecione novamente ou use um nome manual.</span><Button variant="outline" disabled={disabled} onClick={()=>onChange({mode:'registered',id:''})}>Selecionar novamente</Button></div>}
  </>}
 </div>;
}
