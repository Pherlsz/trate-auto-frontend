import {identityKey} from '../../shared/catalog.ts';
import {terminalVehicleStages,type Client,type Vehicle,type Job} from '../../shared/domain.ts';
import {matchSearchText as match,searchWords as words} from './search-text.ts';
export const normalizedPhone=(value:string)=>{
  const digits=value.replace(/\D/g,'');
  return digits.startsWith('55')&&[12,13].includes(digits.length)?digits.slice(2):digits;
};
export function prettyPhone(value:string){
  const digits=normalizedPhone(value);
  return /^\d{10,11}$/.test(digits)?'('+digits.slice(0,2)+') '+digits.slice(2,-4)+'-'+digits.slice(-4):value;
}
export const plainPlate=(value:string)=>value.toUpperCase().replace(/[\s-]/g,'');
export const sameName=(a:string,b:string)=>identityKey(a)===identityKey(b);
export const isCompletePlate=(value:string)=>/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plainPlate(value));
export const phoneQuery=(value:string)=>/^[+\-()\d\s]+$/.test(value.trim())?normalizedPhone(value):'';
export function contactMatches(query:string,c:Client){
  const digits=phoneQuery(query);
  return !query.trim()||words(query).every(word=>match(word,c.name,c.phone))||!!digits&&c.phone.includes(digits);
}
/** Existing records rank ahead of loose model/name matches. No external plate lookup. */
export function vehicleRank(query:string,v:Vehicle,client?:Client){
  const trimmed=query.trim();if(!trimmed)return 0;
  const compact=plainPlate(trimmed),digits=phoneQuery(trimmed),text=identityKey(trimmed);
  if(v.plate===compact)return 100;
  if(compact&&v.plate.startsWith(compact))return 85;
  if(digits&&client?.phone===digits)return 80;
  if(compact&&v.plate.includes(compact))return 75;
  if(client&&identityKey(client.name)===text)return 70;
  if(identityKey(v.model)===text)return 65;
  if(digits&&client?.phone.includes(digits))return 60;
  if(words(trimmed).every(word=>match(word,v.plate,v.model,client?.name??'',client?.phone??'')))return 50;
  return -1;
}
export function vehicleMatches(query:string,v:Vehicle,client?:Client){return vehicleRank(query,v,client)>=0;}
// Reuse one ordered history per vehicle for both recent entries and active OS.
export type Visits={jobs:Job[];active?:Job};
export function groupVisits(jobs:Job[]){
  const grouped=new Map<string,Visits>();
  for(const job of jobs){
    const visit:Visits=grouped.get(job.vehicleId)??{jobs:[]};
    visit.jobs.push(job);
    if(!terminalVehicleStages.includes(job.stage)&&(!visit.active||visit.active.created<job.created))visit.active=job;
    grouped.set(job.vehicleId,visit);
  }
  for(const visit of grouped.values())visit.jobs.sort((a,b)=>b.created.localeCompare(a.created));
  return grouped;
}
/** Intake defaults to available-first; the directory chooses a secondary sort after search rank. */
export function rankVehicles(vehicles:Vehicle[],clients:Map<string,Client>,visits:Map<string,Visits>,query:string,sort?:'recent'|'plate'|'model'){
  const availableFirst=!query.trim();
  const ranked=vehicles.map(v=>({v,rank:vehicleRank(query,v,clients.get(v.clientId)),visit:visits.get(v.id)}))
    .filter(x=>x.rank>=0)
    .sort((a,b)=>b.rank-a.rank||(availableFirst?Number(!!a.visit?.active)-Number(!!b.visit?.active):0)||(b.visit?.jobs[0]?.created??'').localeCompare(a.visit?.jobs[0]?.created??'')||a.v.plate.localeCompare(b.v.plate));
  // Stable secondary sort retains the default tie-breakers without re-evaluating the search rank.
  if(sort)ranked.sort((a,b)=>b.rank-a.rank||(sort==='plate'?a.v.plate.localeCompare(b.v.plate):sort==='model'?a.v.model.localeCompare(b.v.model,'pt-BR'):(b.visit?.jobs[0]?.created??'').localeCompare(a.visit?.jobs[0]?.created??'')));
  return ranked.map(x=>x.v);
}
