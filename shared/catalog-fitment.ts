import type {CatalogFitment,CatalogProduct} from './catalog.ts';

/** Exact documentary lookup is deliberately limited to structured, reviewed manufacturer rows.
 * The user supplies production (not model) year, engine and published trim/variant. A generic
 * illustration, vehicle name, OEM cross-reference or predecessor code is never fitment evidence. */
export type FitmentQuery = {
 make:string;model:string;productionYear?:number;productionMonth?:number;engine?:string;variant?:string;
};
export type FitmentResult = {status:'documented'|'needs-details'|'not-documented';matches:CatalogFitment[]};
const key=(s:string)=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().replace(/\s+/g,' ').toLowerCase();
const makeKey=(s:string)=>{
 const v=key(s);
 if(['gm','general motors','chevrolet'].includes(v))return 'chevrolet';
 if(['vw','volkswagen','vw (volkswagen)'].includes(v))return 'volkswagen';
 return v;
};
const sameVehicle=(f:CatalogFitment,q:FitmentQuery)=>makeKey(f.make)===makeKey(q.make)&&key(f.model)===key(q.model);
const startMonth=(value:string)=>value.length===4?value+'-01':value;
const endMonth=(value:string)=>value.length===4?value+'-12':value;
const checkedMonth=(f:CatalogFitment)=>f.evidence.checkedAt.slice(0,7);
function rowStatus(f:CatalogFitment,q:FitmentQuery):FitmentResult['status']{
 const v=f.verification;
 if(!v||!sameVehicle(f,q))return 'not-documented';
 if(q.engine&&key(q.engine)!==key(v.engine))return 'not-documented';
 if(q.variant&&v.variants?.length&&!v.variants.some(x=>key(x)===key(q.variant!)))return 'not-documented';
 const year=q.productionYear;
 const month=q.productionMonth;
 const start=startMonth(v.productionFrom);
 const declaredEnd=v.productionTo?endMonth(v.productionTo):checkedMonth(f);
 // Open-ended source intervals do not document production after their consultation.
 const end=declaredEnd<checkedMonth(f)?declaredEnd:checkedMonth(f);
 let fullPeriod=false;
 if(year!==undefined){
  if(!Number.isInteger(year)||year<1886||year>2100||month!==undefined&&(!Number.isInteger(month)||month<1||month>12))return 'not-documented';
  const first=String(year)+(month===undefined?'-01':'-'+String(month).padStart(2,'0'));
  const last=String(year)+(month===undefined?'-12':'-'+String(month).padStart(2,'0'));
  if(last<start||first>end)return 'not-documented';
  fullPeriod=first>=start&&last<=end;
 }
 if(!year||!q.engine||!fullPeriod||v.variants?.length&&!q.variant)return 'needs-details';
 return 'documented';
}
export function checkCatalogFitment(product:CatalogProduct,q:FitmentQuery):FitmentResult{
 const rows=product.fitments.map(f=>({f,status:rowStatus(f,q)}));
 const exact=rows.filter(r=>r.status==='documented').map(r=>r.f);
 if(exact.length)return {status:'documented',matches:exact};
 const pending=rows.filter(r=>r.status==='needs-details').map(r=>r.f);
 return pending.length?{status:'needs-details',matches:pending}:{status:'not-documented',matches:[]};
}
/** Expose only reviewed lookup profiles; other documentary rows stay accessible in the main catalog. */
export function fitmentLookupOptions(products:CatalogProduct[]){
 const options=new Map<string,{make:string;model:string;engines:Record<string,string[]>}>();
 for(const p of products)for(const f of p.fitments){
  const v=f.verification;
  if(!v)continue;
  const make=makeKey(f.make)==='chevrolet'?'Chevrolet':makeKey(f.make)==='volkswagen'?'Volkswagen':f.make;
  const id=make+'|'+f.model;
  let option=options.get(id);
  if(!option){option={make,model:f.model,engines:{}};options.set(id,option);}
  option.engines[v.engine]=[...new Set([...(option.engines[v.engine]??[]),...(v.variants??[])])];
 }
 return [...options.values()];
}
