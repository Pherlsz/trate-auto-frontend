import './vehicle-identity.css';
import {ChevronRight} from 'lucide-react';
import {type Vehicle,type Client,type Job,approvedServiceNames} from '../../../shared/domain.ts';
import {resolveVisualAsset} from '../../../shared/visual-reference.ts';
import {VehicleArt} from '@/illustrations';
import {Plate,go,key,fmt,Badge,useFlow} from '@/ui';
import {prettyPhone} from '@/lib/registry-search';
export function RegisteredVehicleArt({v}:{v:Vehicle}){
  const {s}=useFlow();
  return <VehicleArt model={v.model} bodyType={v.bodyType} color={v.color} visualAsset={resolveVisualAsset(v.visualGroupId,s.visualReference)} className="client-vehicle-art" width={56} height={40} sizes="(max-width: 767px) 44px, 56px"/>;
}
export function VehicleIdentity({v,client,art=false,showPhone=true}:{v:Vehicle;client?:Client;art?:boolean;showPhone?:boolean}){
  return <>{art&&<RegisteredVehicleArt v={v}/>}
    <Plate value={v.plate} plateStyle={v.plateStyle}/>
    <div className="grow crm-identity-copy">{v.model}<small>{client?.name}{client&&showPhone?' · '+prettyPhone(client.phone):''}</small></div>
  </>;
}
export function HistoryList({jobs}:{jobs:Job[]}) {
  return <div className="crm-history-list">{jobs.map(j=>{
    const names=approvedServiceNames(j);
    return <button type="button" key={j.id} className="plain crm-history-row" onClick={()=>go('ficha/'+j.id)}>
    <span><b>{j.reason}</b><small>{fmt(j.created)} · {j.order?'OS '+key(j.order):'Ficha '+key(j.id)}</small><small>{j.model} · {j.plate}</small>{names.length>0&&<small>{j.stage==='delivered'?'Serviços na OS entregue: ':'Serviços autorizados: '}{names.slice(0,3).join(', ')}{names.length>3?' +'+(names.length-3):''}</small>}</span>
    <span><b>{j.km.toLocaleString('pt-BR')} km</b><Badge stage={j.stage}/></span>
    <ChevronRight aria-hidden/>
  </button>})}</div>;
}
export function RegistryEdits({record}:{record:Client|Vehicle}) {
  return !!record.edits?.length&&<details className="crm-edits"><summary>Alterações de cadastro ({record.edits.length})</summary>
    {record.edits.slice().reverse().map((e,i)=><small key={i}>{fmt(e.at)} · {e.by} · {e.fields.join(', ')}</small>)}
  </details>;
}
