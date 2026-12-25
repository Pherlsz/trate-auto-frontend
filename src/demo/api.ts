import {loadDemoFixture,demoScenarioLabels,type DemoScenario} from './fixtures.ts';
import {DemoProblem,demoEnsure,type DemoContext} from './model.ts';
import {demoPortal,handleDemoCore,type CoreContext} from './core.ts';
import {handleDemoExtension} from './extensions.ts';
import type {Job,State,User} from '../../shared/domain.ts';

export type {DemoScenario};
export {demoScenarioLabels};
export type DemoRole='admin'|'tech';
let scenario:DemoScenario='busy',role:DemoRole='admin',signedIn=false,revision=0;
let fixture=loadDemoFixture(scenario),state=fixture.admin,photos=new Map<string,string>();
let links:CoreContext['links']=new Map(),quickAttempts:CoreContext['quickAttempts']=new Map();
export function demoConfig(){return {scenario,role};}
export function selectDemo(next:{scenario:DemoScenario;role:DemoRole;reset?:boolean}){
 if(next.reset||next.scenario!==scenario){
  scenario=next.scenario;fixture=loadDemoFixture(scenario);state=fixture.admin;
  photos=new Map();links=new Map();quickAttempts=new Map();
 }
 role=next.role;signedIn=true;revision++;
}
export function demoPhotoUrl(id:string):string|undefined{return signedIn?photos.get(id):undefined;}
const currentActor=():User=>role==='admin'?state.users.find(u=>u.id===fixture.admin.me.id)??fixture.admin.me:state.users.find(u=>u.id===fixture.tech.me.id)??fixture.tech.me;
const now=()=>new Date().toISOString();
function technicalJob(j:Job):Job{
 const {paymentPlan,...technical}=j;
 void paymentPlan;
 return {...technical,
  ...(j.cancellation?{cancellation:{...j.cancellation,laborCost:0,partsCost:0}}:{}),
  history:j.history.filter(h=>h.kind!=='payment'&&!(!h.visible&&/^(?:Pagamento|Estorno de) /u.test(h.label))),
  quotes:j.quotes.map(({manualDecision,refusalReason,lines,...quote})=>{void refusalReason;return {...quote,...(manualDecision?{decisionRecordedByWorkshop:true as const}:{}),lines:lines.map(l=>({...l,cost:0}))};})
 };
}
function projected():State{
 const actor=currentActor();
 if(actor.role==='admin')return {...state,me:actor,stateVersion:'demo-'+revision};
 const {suppliers,payables,purchaseOrders,shopSettings,quoteTemplates,stockMovements,stockMovementCounts,...safe}=state;
 void suppliers;void payables;void purchaseOrders;void shopSettings;void quoteTemplates;void stockMovements;void stockMovementCounts;
 return {...safe,me:actor,stateVersion:'demo-'+revision,entries:[],jobs:state.jobs.map(technicalJob),items:state.items.map(({supplierQuotes,...item})=>{void supplierQuotes;return {...item,cost:0};})};
}
function context(writable:boolean):CoreContext{
 const actor=currentActor();
 const draft=writable?structuredClone(state):state;
 const ctx:DemoContext={state:draft,actor,photos:writable?new Map(photos):photos,now};
 return {...ctx,links:writable?new Map(links):links,quickAttempts:writable?new Map(quickAttempts):quickAttempts};
}
function commit(ctx:CoreContext){state=ctx.state;photos=ctx.photos;links=ctx.links;quickAttempts=ctx.quickAttempts;revision++;}
function response(body:unknown,status=200){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});}
/** Local, ephemeral demo transport. No network request or external authentication. */
export async function demoFetch(path:string,init?:RequestInit):Promise<Response>{
 if(init?.signal?.aborted)throw new DOMException('Operação cancelada','AbortError');
 const route=path.replace(/^\/api\//,'');
 try{
  const isPost=init?.method==='POST';
  let data:unknown;
  if(isPost){try{data=JSON.parse(typeof init.body==='string'?init.body:'{}');}catch{throw new DemoProblem('Dados inválidos.',400);}}
  if(route==='login'){signedIn=true;revision++;return response({});}
  if(route==='logout'){signedIn=false;revision++;return response({});}
  if(route==='portal'&&isPost){
   const decision=!!data&&typeof data==='object'&&'decision' in data;
   const ctx=context(decision),result=demoPortal(ctx,data);if(decision)commit(ctx);return response(result);
  }
  demoEnsure(signedIn,'Abra a demonstração para continuar.',401);
  if(route==='state')return response(projected());
  const ctx=context(isPost);
  const core=handleDemoCore(ctx,route,data);
  const result=core===undefined?handleDemoExtension(ctx,route,data):core;
  demoEnsure(result!==undefined,'Esta operação não está incluída na demonstração.',501);
  if(isPost)commit(ctx);
  return response(result);
 }catch(error){
  if(error instanceof DemoProblem)return response({error:error.message},error.status);
  console.error('Falha na simulação local',error);
  return response({error:'Não foi possível concluir esta operação na demonstração.'},500);
 }
}
