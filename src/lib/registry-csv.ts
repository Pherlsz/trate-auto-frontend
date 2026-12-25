import type {CsvCell} from '../../shared/csv.ts';
import {approvedServiceNames,stages,type Client,type Vehicle} from '../../shared/domain.ts';
import type {Appointment} from '../../shared/agenda.ts';
import {businessDateTimeLabel as fmt} from '../../shared/business-date.ts';
import {prettyPhone,type Visits} from './registry-search.ts';

type ClientSelection=Client&{cars:readonly Vehicle[]};

/** Accept the current UI selection, never query or re-filter the tenant's full registry. */
export function clientCsvRows(clients:readonly ClientSelection[],visits:ReadonlyMap<string,Visits>):CsvCell[][]{
 return [
  ['ID do cliente','Nome','Telefone','Veículos vinculados','Veículos no pátio'],
  ...clients.map(c=>[c.id,c.name,prettyPhone(c.phone),c.cars.length,c.cars.filter(v=>visits.get(v.id)?.active).length]),
 ];
}

export function vehicleCsvRows(vehicles:readonly Vehicle[],owners:ReadonlyMap<string,Client>,visits:ReadonlyMap<string,Visits>,scheduled:ReadonlyMap<string,Appointment>):CsvCell[][]{
 return [
  ['ID do veículo','Placa','Marca/modelo','Ano','Cor','ID do cliente atual','Cliente atual','Última leitura (km)','Data da última entrada','Situação'],
  ...vehicles.map(v=>{
   const visit=visits.get(v.id),latest=visit?.jobs[0];
   return [v.id,v.plate,v.model,v.year,v.color??'',v.clientId,owners.get(v.clientId)?.name??'',
    latest?.km??'',latest?fmt(latest.created):'',visit?.active?stages[visit.active.stage]:scheduled.has(v.id)?'Agendado':'Disponível'];
  }),
 ];
}

/** Snapshot vehicle values only; prior ownership/contact and private work notes are never exported. */
export function vehicleHistoryCsvRows(vehicles:readonly Vehicle[],visits:ReadonlyMap<string,Visits>):CsvCell[][]{
 return [
  ['ID do veículo','ID da ficha','ID da OS','Placa na entrada','Marca/modelo na entrada','Data da entrada','Quilometragem (km)','Situação','Data da entrega','Serviços autorizados'],
  ...vehicles.flatMap(v=>(visits.get(v.id)?.jobs??[]).map(j=>{
   const services=approvedServiceNames(j);
   return [v.id,j.id,j.order??'',j.plate,j.model,fmt(j.created),j.km,stages[j.stage],j.delivered?fmt(j.delivered):'',services.join(' · ')];
  })),
 ];
}
