import {ChoiceSelect} from '@/components/ui/choice-select';
import {Input} from '@/components/base/input/input';
import {fmt} from '@/ui';
import type {Job} from '../../../shared/domain.ts';
import type {CustodyEvent,CustodyPartyInput} from '../../../shared/custody.ts';
import './custody.css';

type Props={direction:'received'|'released';value?:CustodyPartyInput;onChange:(value:CustodyPartyInput|undefined)=>void;disabled?:boolean};
export function custodyPayload(value?:CustodyPartyInput):CustodyPartyInput|undefined{
 if(!value)return undefined;
 if(value.party==='owner')return {party:'owner'};
 const name=value.name?.trim(),relation=value.relation?.trim();
 return {party:'other',...(name?{name}:{}),...(relation?{relation}:{})};
}
/** Optional record of who physically brought/collected the vehicle, never a
 * change of its registered owner or a verification of legal authorization. */
export function CustodyFields({direction,value,onChange,disabled=false}:Props){
 return <div className="custody-fields">
   <ChoiceSelect label={direction==='received'?'Quem trouxe o veículo?':'Quem retirou o veículo?'} value={value?.party??''} disabled={disabled}
     options={[{value:'',label:'Não informado'},{value:'owner',label:'Cliente cadastrado'},{value:'other',label:'Outra pessoa'}]}
     onValueChange={party=>onChange(party==='owner'?{party:'owner'}:party==='other'?{party:'other'}:undefined)}/>
   {value?.party==='other'&&<div className="custody-extra">
     <Input label="Nome (opcional)" value={value.name??''} onChange={name=>onChange({...value,name})} maxLength={100} isDisabled={disabled} placeholder="Nome da pessoa"/>
     <Input label="Relação (opcional)" value={value.relation??''} onChange={relation=>onChange({...value,relation})} maxLength={60} isDisabled={disabled} placeholder="Ex.: familiar, colega"/>
   </div>}
   <small>Registro interno da oficina. Não altera o cadastro do cliente nem aparece no link ou PDF.</small>
 </div>;
}
function CustodyRow({label,event,empty}:{label:string;event?:CustodyEvent;empty:string}){
 return <div className="custody-row"><dt>{label}</dt><dd>
   {event?<><strong>{event.name||(event.party==='owner'?'Cliente cadastrado':'Outra pessoa · nome não informado')}</strong>
   <small>{event.party==='owner'?'Cliente cadastrado':event.relation||'Outra pessoa'}</small>
   <small>{fmt(event.at)} · {event.by}</small></>:<span className="custody-empty">{empty}</span>}
 </dd></div>;
}
export function CustodyPanel({job}:{job:Job}){
 return <section className="custody-panel no-print" aria-label="Recepção e retirada">
   <h3>Recepção e retirada</h3>
   <dl>
     <CustodyRow label="Trouxe o veículo" event={job.custody?.received} empty="Não informado"/>
     <CustodyRow label="Retirou o veículo" event={job.custody?.released} empty={job.stage==='delivered'?'Não informado':'Sem retirada registrada'}/>
   </dl>
 </section>;
}
