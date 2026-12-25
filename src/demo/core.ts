import {activeVehicleJob,activeOrder,approved,approvedTotal,last,nextStage,paid,partLines,pendingExtra,terminalVehicleStages,total,type Client,type Item,type Job,type Line,type Portal,type Quote,type Vehicle} from '../../shared/domain.ts';
import {snapshotLineIdentity} from '../../shared/catalog.ts';
import {canRecordQuoteDecision,manualQuoteDecisionChannels,quoteRefusalCategories} from '../../shared/quote-decision.ts';
import {published} from '../../shared/inspection.ts';

import {laborPrice} from '../../shared/shop-settings.ts';
import {demoStockDelta} from './extensions.ts';
import {demoAdmin,demoEnsure,demoEvent,demoFind,demoId,type DemoContext} from './model.ts';

type Input=Record<string,any>;
export type CoreContext=DemoContext&{links:Map<string,{jobId:string;version:number}>;quickAttempts:Map<string,{actorId:string;itemId:string;fingerprint:string}>};

const text=(value:unknown,min=2,max=1200)=>{
 demoEnsure(typeof value==='string','Preencha os campos obrigatórios.',400);
 const v=value.trim().normalize('NFC');demoEnsure(v.length>=min&&v.length<=max&&!/[\u0000-\u0008\u000b-\u001f\u202a-\u202e]/u.test(v),'Confira o texto informado.',400);return v;
};
const integer=(v:unknown,min=0,max=999999999):number=>{demoEnsure(typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max,'Confira os valores informados.',400);return v;};
const record=(data:unknown):Input=>{demoEnsure(data&&typeof data==='object'&&!Array.isArray(data),'Dados inválidos.',400);return data as Input;};
function saveItem<T extends {id:string}>(rows:T[],value:T){const i=rows.findIndex(x=>x.id===value.id);if(i<0)rows.unshift(value);else rows[i]=value;return value;}
const normalizeName=(v:string)=>v.normalize('NFC').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g,' ');
function client(ctx:CoreContext,d:Input):Client{
 const old=d.id?demoFind(ctx.state.clients,d.id):undefined;
 const name=text(d.name,2,100),phone=text(d.phone,10,11);
 demoEnsure(/^\d{10,11}$/.test(phone),'Informe telefone com DDD.',400);
 if(old)demoEnsure(d.expectedRevision===(old.revision??0),'Cadastro atualizado. Reabra para conferir.',409);
 demoEnsure(!ctx.state.clients.some(c=>c.id!==old?.id&&normalizeName(c.name)===normalizeName(name)&&c.phone===phone),'Cliente já cadastrado. Selecione o cadastro existente.',409);
 return saveItem(ctx.state.clients,{id:old?.id??demoId(),name,phone,revision:old?(old.revision??0)+1:0});
}
function car(ctx:CoreContext,d:Input):Vehicle{
 const old=d.id?demoFind(ctx.state.vehicles,d.id):undefined;
 const owner=demoFind(ctx.state.clients,d.clientId);
 if(old)demoEnsure(old.clientId===owner.id&&d.expectedRevision===(old.revision??0),'Cadastro atualizado ou proprietário divergente.',409);
 const plate=text(d.plate,7,9).replace(/[^a-zA-Z0-9]/g,'').toUpperCase();
 demoEnsure(/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(plate),'Confira a placa.',400);
 demoEnsure(!ctx.state.vehicles.some(v=>v.id!==old?.id&&v.plate.replace(/[^A-Z0-9]/g,'')===plate),'Placa já cadastrada.',409);
 return saveItem(ctx.state.vehicles,{...old,id:old?.id??demoId(),clientId:owner.id,plate,model:text(d.model,2,100),year:integer(d.year,1900,new Date().getFullYear()+2),revision:old?(old.revision??0)+1:0,
  ...(d.color?{color:text(d.color,1,40)}:{color:undefined}),plateStyle:d.plateStyle??old?.plateStyle,bodyType:d.bodyType??old?.bodyType,vehicleFamilyKey:d.vehicleFamilyKey??undefined,visualGroupId:d.visualGroupId??undefined});
}
function photo(ctx:CoreContext,value:unknown){
 demoEnsure(typeof value==='string'&&/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(value)&&value.length<=5600000,'Foto inválida. Use até 4 MB.',400);
 const id=demoId();ctx.photos.set(id,value);return id;
}
function intake(ctx:CoreContext,d:Input):Job{
 let vehicle:Vehicle;
 if(d.newCar){const owner=d.newClient?client(ctx,record(d.newClient)):demoFind(ctx.state.clients,d.newCar.clientId);vehicle=car(ctx,{...record(d.newCar),clientId:owner.id});}
 else vehicle=demoFind(ctx.state.vehicles,d.vehicleId);
 demoEnsure(!activeVehicleJob(ctx.state.jobs,vehicle.id),'Veículo já no pátio.',409);
 const km=integer(d.km,0,9999999),prior=ctx.state.jobs.filter(j=>j.vehicleId===vehicle.id).sort((a,b)=>b.created.localeCompare(a.created))[0];
 if(prior&&km<prior.km)text(d.kmAdjustmentReason,2,600);
 const checked=Array.isArray(d.checks)?d.checks:[0,0,0,0,0];demoEnsure(checked.length===5&&checked.every((v:unknown)=>Number.isInteger(v)&&Number(v)>=0&&Number(v)<=2),'Confira o checklist.',400);
 const photos=Array.isArray(d.photos)?d.photos:[];demoEnsure(photos.length<=4,'Máximo de quatro fotos.',400);
 const at=ctx.now(),j:Job={id:demoId(),vehicleId:vehicle.id,clientId:vehicle.clientId,model:vehicle.model,plate:vehicle.plate,plateStyle:vehicle.plateStyle,year:vehicle.year,color:vehicle.color,bodyType:vehicle.bodyType,vehicleFamilyKey:vehicle.vehicleFamilyKey,visualGroupId:vehicle.visualGroupId,km,reason:text(d.reason),issue:text(d.issue??'',0),checks:checked,photos:photos.map(p=>photo(ctx,p)),created:at,stage:'intake',quotes:[],history:[]};
 if(d.fuelLevel)j.fuelLevel=d.fuelLevel;
 if(d.custody){const c=record(d.custody);j.custody={received:{party:c.party,...(c.name?{name:text(c.name,1,100)}:{}),...(c.relation?{relation:text(c.relation,1,60)}:{}),at,by:ctx.actor.name,byId:ctx.actor.id}};}
 if(d.returnVisit){const origin=demoFind(ctx.state.jobs,d.returnVisit.sourceJobId);demoEnsure(origin.vehicleId===vehicle.id&&origin.clientId===vehicle.clientId&&origin.stage==='delivered','Atendimento de origem indisponível.',409);j.returnVisit={sourceJobId:origin.id,kind:d.returnVisit.kind};}
 if(d.appointment){const a=demoFind(ctx.state.appointments,d.appointment.id);demoEnsure(a.status==='scheduled'&&a.version===d.appointment.version&&a.vehicleId===vehicle.id,'Agendamento mudou.',409);a.status='arrived';a.version++;a.jobId=j.id;a.history.push({at,byId:ctx.actor.id,byName:ctx.actor.name,action:'arrived',startsAt:a.startsAt,reason:a.reason});j.appointmentId=a.id;}
 demoEvent(j,ctx.actor,'Entrada registrada','intake',true,at);if(prior&&km<prior.km)demoEvent(j,ctx.actor,'Leitura menor registrada. Motivo: '+d.kmAdjustmentReason,'intake',false,at);
 ctx.state.jobs.unshift(j);return j;
}
function revoke(ctx:CoreContext,j:Job){for(const [token,link] of ctx.links)if(link.jobId===j.id)ctx.links.delete(token);delete j.expires;}
function estimate(ctx:CoreContext,d:Input):Job{
 demoAdmin(ctx);const j=demoFind(ctx.state.jobs,d.jobId);
 demoEnsure(j.quotes.length===d.base&&(d.additional?activeOrder(j)&&['approved','working','ready'].includes(j.stage)&&!pendingExtra(j):!j.order&&['intake','waiting','refused'].includes(j.stage)),'Orçamento alterado. Reabra a ficha.',409);
 demoEnsure(Array.isArray(d.lines)&&d.lines.length>0&&d.lines.length<=50,'Inclua de 1 a 50 itens.',400);
 const lines:Line[]=d.lines.map((raw:unknown)=>{const l=record(raw),qty=integer(l.qty,1,999),price=integer(l.price);
  if(l.externalName!==undefined){demoEnsure(l.customerSupplied&&price===0&&!ctx.state.items.some(i=>i.id===l.id),'Confira a peça do cliente.',400);return {id:text(l.id),name:text(l.externalName,2,180),qty,price:0,cost:0,kind:'part',customerSupplied:true,external:true};}
  const item=demoFind(ctx.state.items,l.id),identity=snapshotLineIdentity(item.catalog);
  if(l.customerSupplied){demoEnsure(item.kind==='part'&&price===0,'Peça do cliente sem cobrança.',400);return {id:item.id,name:item.name,kind:item.kind,price:0,cost:0,qty,customerSupplied:true,...(identity?{identity}:{})};}
  demoEnsure(price>0,'Informe preço positivo.',400);
  if(l.labor)demoEnsure(item.kind==='service'&&laborPrice(l.labor.minutes,l.labor.rateCents)===price,'Confira a mão de obra.',400);
  return {id:item.id,name:item.name,kind:item.kind,price,cost:item.cost,qty,...(identity?{identity}:{}),...(l.labor?{labor:l.labor}:{})};
 });
 demoEnsure(new Set(lines.map(l=>l.id)).size===lines.length,'Agrupe itens repetidos.',400);
 const discount=integer(d.discount),value=total(lines,discount);demoEnsure(value>0&&value+approvedTotal(j)<=999999999,'Confira o total.',400);
 revoke(ctx,j);j.quotes.push({version:j.quotes.length+1,created:ctx.now(),lines,discount,total:value,...(d.additional?{additional:true}:{})});
 if(!d.additional)j.stage='waiting';demoEvent(j,ctx.actor,(d.additional?'Adicional ':'Orçamento ')+'v'+j.quotes.length+' disponível','quote',true,ctx.now());return j;
}
function quickService(ctx:CoreContext,d:Input):Item{
 demoAdmin(ctx);const name=text(d.name,2,100),price=integer(d.price,1),cost=integer(d.cost),id=text(d.id);
 const fingerprint=JSON.stringify([name,price,cost]),prior=ctx.quickAttempts.get(id);
 if(prior){demoEnsure(prior.actorId===ctx.actor.id&&prior.fingerprint===fingerprint,'Identificador já usado.',409);const item=demoFind(ctx.state.items,prior.itemId);demoEnsure(item.revision===0&&item.name===name&&item.price===price&&item.cost===cost,'Serviço alterado. Confira o catálogo.',409);return item;}
 const item:Item={id:demoId(),name,price,cost,stock:0,kind:'service',revision:0};ctx.state.items.unshift(item);ctx.quickAttempts.set(id,{actorId:ctx.actor.id,itemId:item.id,fingerprint});return item;
}
function begin(j:Job,at:string){(j.executionPeriods??=[]).push({startedAt:at});}
function finish(j:Job,at:string){const p=j.executionPeriods?.at(-1);if(p&&!p.endedAt)p.endedAt=at;}
function deduct(ctx:CoreContext,j:Job,lines:(Line&{version?:number})[],version?:number){
 for(const l of lines.filter(l=>l.kind==='part'&&!l.customerSupplied))demoStockDelta(ctx,{kind:'consumption',itemId:l.id,delta:-l.qty,reason:version?'Adicional autorizado':'Início da execução',jobId:j.id,orderId:j.order!,quoteVersion:version??l.version});
}
function decide(ctx:CoreContext,j:Job,q:Quote,d:Input,manual:boolean){
 const decision=d.decision;demoEnsure(decision==='approved'||decision==='refused','Decisão inválida.',400);
 if(q.decision===decision)return;
 demoEnsure(canRecordQuoteDecision(j,q),'Orçamento indisponível.',409);
 if(manual){demoAdmin(ctx);demoEnsure(d.confirmed===true&&d.expectedTotal===q.total&&manualQuoteDecisionChannels.includes(d.channel),'Confira a autorização registrada.',409);q.manualDecision={channel:d.channel,reason:text(d.reason,2,240),recordedBy:ctx.actor.name,recordedById:ctx.actor.id};}
 if(d.refusalReason&&decision==='refused'){demoEnsure(quoteRefusalCategories.includes(d.refusalReason.category),'Motivo inválido.',400);q.refusalReason={category:d.refusalReason.category,...(d.refusalReason.note?{note:text(d.refusalReason.note,2,240)}:{})};}
 if(q.additional&&decision==='approved'&&j.stage!=='approved'){deduct(manual?ctx:{...ctx,actor:{id:'demo-customer',name:'Cliente via link',role:'tech',active:1}},j,q.lines,q.version);if(j.stage==='ready'){j.stage='working';begin(j,ctx.now());}}
 q.decision=decision;q.decided=ctx.now();
 if(!q.additional){j.stage=decision;if(decision==='approved')j.order=demoId();}
 demoEvent(j,manual?ctx.actor:{id:'demo-customer',name:'Cliente via link',role:'tech',active:1},(q.additional?'Adicional ':'Orçamento ')+(decision==='approved'?'aprovado':'recusado')+(manual?' · decisão registrada pela oficina':''),'quote',true,ctx.now());
}
function jobAction(ctx:CoreContext,id:string,d:Input):unknown|undefined{
 const j=demoFind(ctx.state.jobs,id),q=last(j),at=ctx.now(),event=(label:string,kind:Parameters<typeof demoEvent>[3],visible=false)=>demoEvent(j,ctx.actor,label,kind,visible,at);
 switch(d.action){
  case 'note':event(text(d.note),'note');return {};
  case 'share':demoAdmin(ctx);demoEnsure(q&&d.version===q.version&&!q.withdrawn,'Orçamento indisponível.',409);revoke(ctx,j);{const token=demoId();ctx.links.set(token,{jobId:j.id,version:q.version});j.expires=Date.now()+86400000;event('Link de demonstração gerado','link');return {token};}
  case 'revoke':demoAdmin(ctx);revoke(ctx,j);event('Link revogado','link');return {};
  case 'recordQuoteDecision':demoAdmin(ctx);demoEnsure(q&&q.version===d.version,'Orçamento alterado.',409);decide(ctx,j,q,d,true);return {};
  case 'withdraw':demoAdmin(ctx);demoEnsure(q&&q.version===d.version&&!q.decision&&!q.withdrawn,'Orçamento indisponível.',409);q.withdrawn=at;revoke(ctx,j);event('Orçamento retirado','quote',true);return {};
  case 'plan':demoEnsure(activeOrder(j)&&!terminalVehicleStages.includes(j.stage)&&d.expectedRevision===(j.planRevision??0),'Planejamento alterado.',409);demoEnsure(demoFind(ctx.state.users,d.assigned).active,'Responsável indisponível.',400);j.assigned=d.assigned;j.due=text(d.due);j.planRevision=(j.planRevision??0)+1;event('Planejamento atualizado','planning');return {};
  case 'progress':demoEnsure(activeOrder(j)&&d.version===j.quotes.length&&!pendingExtra(j),'Ordem de serviço alterada.',409);if(j.stage===d.target)return {};demoEnsure(nextStage[j.stage]===d.target,'Etapa incompatível.',409);
   if(d.target==='working'){deduct(ctx,j,partLines(j));begin(j,at);}if(d.target==='ready')finish(j,at);
   if(d.target==='delivered'){j.delivered=at;if(d.warranty)j.warranty=d.warranty;if(d.custody)j.custody={...j.custody,released:{party:d.custody.party,...(d.custody.name?{name:d.custody.name}:{}),...(d.custody.relation?{relation:d.custody.relation}:{}),at,by:ctx.actor.name,byId:ctx.actor.id}};}
   j.stage=d.target;event('Etapa atualizada: '+d.target,'status',true);return {};
  case 'close':demoAdmin(ctx);demoEnsure(!j.order&&['intake','waiting','refused'].includes(j.stage),'Atendimento indisponível.',409);j.stage='closed';revoke(ctx,j);event('Atendimento encerrado','status',true);return {};
  case 'cancel':demoAdmin(ctx);demoEnsure(activeOrder(j)&&j.stage===d.from&&d.version===j.quotes.length&&!pendingExtra(j)&&paid(ctx.state.entries,j)===0,'Confira etapa, adicionais e pagamentos.',409);
   {const lines=j.stage==='approved'?[]:partLines(j),returns=Array.isArray(d.returns)?d.returns:[];demoEnsure(returns.length===lines.length,'Confira devoluções.',400);
   lines.forEach((line,i)=>{const qty=integer(returns[i],0,line.qty);if(qty)demoStockDelta(ctx,{kind:'return',itemId:line.id,delta:qty,reason:text(d.reason),jobId:j.id,orderId:j.order!,quoteVersion:line.version});});
   j.cancellation={from:j.stage,reason:text(d.reason),byId:ctx.actor.id,at,returns,laborCost:integer(d.laborCost??0),partsCost:lines.reduce((n,l,i)=>n+(l.qty-returns[i])*l.cost,0)};finish(j,at);j.stage='cancelled';revoke(ctx,j);event('OS cancelada','status',true);return {};}
  case 'executionCheck':demoEnsure(j.stage==='working'&&d.version===j.quotes.length&&approved(j).some(v=>v.version===d.lineVersion&&v.lines.some(l=>l.id===d.itemId)),'Item não autorizado.',409);
   {const checks=j.executionChecks??[],exists=checks.some(c=>c.lineVersion===d.lineVersion&&c.itemId===d.itemId);if(exists===d.done)return {};demoEnsure(exists===d.expectedDone,'Item alterado.',409);j.executionChecks=checks.filter(c=>c.lineVersion!==d.lineVersion||c.itemId!==d.itemId);if(d.done)j.executionChecks.push({lineVersion:d.lineVersion,itemId:d.itemId,at,by:ctx.actor.name,byId:ctx.actor.id});event(d.done?'Item concluído':'Item reaberto','execution');return {};}
  case 'reminder':demoEnsure(d.expectedRevision===(j.reminder?.revision??0),'Lembrete alterado.',409);j.reminder={description:text(d.description),done:false,revision:(j.reminder?.revision??0)+1,...(d.date?{date:d.date}:{}),...(d.targetKm?{targetKm:integer(d.targetKm)}:{})};event('Retorno registrado','reminder');return {};
  case 'reminderContact':demoEnsure(j.reminder&&!j.reminder.done&&d.expectedRevision===(j.reminder.revision??0),'Lembrete alterado.',409);j.reminder.contact={at,by:ctx.actor.name,byId:ctx.actor.id,method:d.method,...(d.note?{note:text(d.note,1,240)}:{})};j.reminder.revision=(j.reminder.revision??0)+1;event('Contato de retorno registrado','reminder');return {};
  case 'completeReminder':demoEnsure(j.reminder&&!j.reminder.done&&d.expectedRevision===(j.reminder.revision??0),'Lembrete alterado.',409);j.reminder.done=true;j.reminder.revision=(j.reminder.revision??0)+1;event('Lembrete concluído','reminder');return {};
  case 'paymentPlan':demoAdmin(ctx);demoEnsure(activeOrder(j)&&d.expectedRevision===(j.paymentPlan?.revision??0)&&d.expectedTotal===approvedTotal(j),'Plano alterado.',409);demoEnsure(Array.isArray(d.installments)&&d.installments.length<=24&&d.installments.reduce((sum:number,l:Input)=>sum+integer(l.amount,1),0)===approvedTotal(j),'Confira as parcelas.',400);j.paymentPlan={revision:(j.paymentPlan?.revision??0)+1,installments:d.installments.map((l:Input)=>({due:text(l.due),amount:l.amount}))};event('Parcelamento registrado','payment');return {};
  case 'setOperationalIssue':{demoEnsure(!terminalVehicleStages.includes(j.stage)&&d.expectedRevision===(j.operationalIssue?.revision??0),'Registro alterado.',409);j.operationalIssue={category:d.category,description:text(d.description,2,240),...(d.followUp?{followUp:d.followUp}:{}),revision:(j.operationalIssue?.revision??0)+1,status:'open',openedAt:at,openedBy:ctx.actor.name,openedById:ctx.actor.id};event('Pendência registrada','operationalIssue');return {};}
  case 'resolveOperationalIssue':demoEnsure(j.operationalIssue?.status==='open'&&d.expectedRevision===j.operationalIssue.revision,'Registro alterado.',409);j.operationalIssue={...j.operationalIssue,status:'resolved',revision:j.operationalIssue.revision+1,resolvedAt:at,resolvedBy:ctx.actor.name,resolvedById:ctx.actor.id,resolutionReason:text(d.reason??d.resolutionReason,2,240)};event('Pendência resolvida','operationalIssue');return {};
  default:return undefined;
 }
}
function publicQuote(q:Quote):Portal['quote']{
 const {manualDecision,refusalReason,lines,...safe}=q;
 return {...safe,...(manualDecision?{decisionRecordedByWorkshop:true}:{}),lines:lines.map(({name,kind,qty,price,labor,customerSupplied})=>({name,kind,qty,price,...(labor?{labor}:{}),...(customerSupplied?{customerSupplied}:{})}))};
}
export function demoPortal(ctx:CoreContext,raw:unknown):Portal{
 const d=record(raw),link=ctx.links.get(d.token);demoEnsure(link,'Este link de demonstração não está disponível nesta aba.',404);
 const j=demoFind(ctx.state.jobs,link.jobId),q=last(j);demoEnsure(q&&q.version===link.version&&j.expires&&j.expires>Date.now(),'Este link expirou.',404);
 if(d.decision!==undefined){demoEnsure(d.version===q.version,'Orçamento alterado.',409);decide(ctx,j,q,d,false);}
 return {shop:ctx.state.shop,model:j.model,stage:j.stage,due:j.due,warranty:j.warranty,history:j.history.filter(h=>h.visible).map(({label,at})=>({label,at})),quote:publicQuote(q),previous:approved(j).filter(v=>v.version!==q.version).map(publicQuote),approvedTotal:approvedTotal(j),inspections:published(j)};
}
export function handleDemoCore(ctx:CoreContext,route:string,data:unknown):unknown|undefined{
 if(data===undefined)return undefined;
 const d=record(data);
 switch(route){case 'client':return client(ctx,d);case 'car':return car(ctx,d);case 'intake':return intake(ctx,d);case 'estimate':return estimate(ctx,d);case 'quick-service':return quickService(ctx,d);}
 if(route.startsWith('jobs/'))return jobAction(ctx,route.slice(5),d);
 return undefined;
}
