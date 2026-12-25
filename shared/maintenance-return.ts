import type {Job,Vehicle} from './domain.ts';

type Reading=Pick<Job,'km'|'created'>;
export type MaintenanceReturnInfo={
 date?:string;targetKm?:number;reading?:Reading;
 dateLate:boolean;dateDue:boolean;kmReached:boolean;due:boolean;ownerChanged:boolean;
};
type Reminder=NonNullable<Job['reminder']>;
export type MaintenanceReturnRow={job:Job;reminder:Reminder;info:MaintenanceReturnInfo};

const validReading=(job:Reading)=>Number.isSafeInteger(job.km)&&job.km>=0&&job.km<=9999999&&Number.isFinite(Date.parse(job.created));
export function latestMaintenanceReading(jobs:readonly Job[],vehicleId:string,clientId:string):Reading|undefined{
 let latest:Job|undefined;
 for(const job of jobs)if(job.vehicleId===vehicleId&&job.clientId===clientId&&validReading(job)&&(!latest||Date.parse(job.created)>Date.parse(latest.created)))latest=job;
 return latest?{km:latest.km,created:latest.created}:undefined;
}

/** Maintenance targets are workshop-entered thresholds, evaluated only against
 * the civil date and a recorded odometer reading; never estimated mileage. */
export function maintenanceReturnInfo(job:Job,reading:Reading|undefined,currentOwnerId:string|undefined,today:string):MaintenanceReturnInfo{
 const {date,targetKm}=job.reminder??{};
 const ownerChanged=currentOwnerId!==job.clientId;
 const recorded=reading&&validReading(reading)?reading:undefined;
 const dateLate=!!date&&date<today;
 const dateDue=!!date&&date<=today;
 const kmReached=targetKm!==undefined&&!!recorded&&recorded.km>=targetKm;
 return {date,targetKm,reading:recorded,dateLate,dateDue,kmReached,due:dateDue||kmReached,ownerChanged};
}

/** Build the pending queue once per view using the most recent recorded reading
 * with the historical owner, never a subsequent owner's visit or the maximum KM. */
export function maintenanceReturnRows(jobs:readonly Job[],vehicles:readonly Vehicle[],today:string):MaintenanceReturnRow[]{
 const owners=new Map(vehicles.map(vehicle=>[vehicle.id,vehicle.clientId]));
 const readings=new Map<string,Job>();
 const key=(job:Job)=>job.vehicleId+'\0'+job.clientId;
 for(const job of jobs){
  if(!validReading(job))continue;
  const id=key(job),previous=readings.get(id);
  if(!previous||Date.parse(job.created)>Date.parse(previous.created))readings.set(id,job);
 }
 const rows:MaintenanceReturnRow[]=[];
 for(const job of jobs){
  if(!job.reminder||job.reminder.done)continue;
  const observed=readings.get(key(job));
  const reading=observed?{km:observed.km,created:observed.created}:undefined;
  rows.push({job,reminder:job.reminder,info:maintenanceReturnInfo(job,reading,owners.get(job.vehicleId),today)});
 }
 return rows.sort((a,b)=>Number(a.info.ownerChanged)-Number(b.info.ownerChanged)||Number(b.info.due)-Number(a.info.due)||
  (a.info.date??'9999-12-31').localeCompare(b.info.date??'9999-12-31')||
  (a.info.targetKm??Infinity)-(b.info.targetKm??Infinity)||
  a.job.created.localeCompare(b.job.created));
}
