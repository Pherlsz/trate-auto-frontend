export const vehicleBodies=['hatch','sedan','suv','pickup','van','wagon','truck','motorcycle','electric-hatch','crossover','minivan','classic-compact','coupe','convertible','fastback','single-cab-pickup','cargo-van','other'] as const;
export type VehicleBody=typeof vehicleBodies[number];
export const bodyLabels:Record<VehicleBody,string>={hatch:'Hatch',sedan:'Sedã',suv:'SUV',pickup:'Picape',van:'Van/furgão',wagon:'Perua',truck:'Caminhão',motorcycle:'Motocicleta','electric-hatch':'Hatch elétrico',crossover:'Crossover',minivan:'Minivan','classic-compact':'Compacto clássico',coupe:'Cupê',convertible:'Conversível',fastback:'Fastback/liftback','single-cab-pickup':'Picape cabine simples','cargo-van':'Furgão de carga',other:'Outro/indefinido'};
export type ApprovedVisualGroup={id:string,label:string,assetKey:string,reviewedAt:string,authorization:'owner-authorized'};
export type VehicleGenerationReference={label:string;representativeYears:number[];visualGroupId?:string;source?:string;notes?:string};
export type VehicleFamilyReference={key:string;brand:string;model:string;body?:string;generations:VehicleGenerationReference[]};
export type VisualReference={status:'available'|'missing'|'invalid';families:number;anchors:number;candidates:number;approvedGroups:ApprovedVisualGroup[];vehicleFamilies?:VehicleFamilyReference[]};
export const vehicleFamilyKey=(brand:string,model:string)=>brand+'|'+model;
export function approvedGroupsForFamily(family:VehicleFamilyReference|undefined,reference?:VisualReference){
 if(!family||reference?.status!=='available')return [];
 const ids=new Set(family.generations.map(g=>g.visualGroupId).filter(Boolean));
 return reference.approvedGroups.filter(g=>ids.has(g.id)&&g.authorization==='owner-authorized');
}
/** Only explicit group IDs previously independently reviewed and authorized resolve to an asset. */
export function resolveVisualAsset(id?:string,reference?:VisualReference):string|undefined{
 return id&&reference?.status==='available'?reference.approvedGroups.find(group=>group.id===id&&group.authorization==='owner-authorized')?.assetKey:undefined;
}

