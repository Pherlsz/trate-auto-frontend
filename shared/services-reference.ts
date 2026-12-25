export type ServiceSource={id:string;title:string;url:string};
export type ServiceCategory={id:string;label:string};
export type ServiceReference={id:string;categoryId:string;name:string;description:string;illustrationKey?:string;sourceIds:string[]};
export type ServiceReferenceLibrary={status:'available'|'missing'|'invalid';categories:ServiceCategory[];services:ServiceReference[];sources:ServiceSource[]};
export type RegisteredServiceReference=ServiceReference&{categoryLabel:string;sources:ServiceSource[]};
export const serviceArtKeys=new Set(['oil-change','alignment','brakes','diagnostics','air-conditioning','electrical','maintenance','service-generic','ac-compressor','ac-condenser','air-filter','brake-drum','brake-pads','brake-shoes','catalytic-converter','coolant-hose','engine-oil','inspection','muffler','wheel','cabin-filter','fuel-filter','spark-plugs','injection-diagnostics','fuel-pump-module','brake-rotor','wheel-balancing','tire-change','suspension-service','cooling-service','battery','accessory-belt','bodywork','polishing','ev-service']);
export function registeredService(ref:ServiceReference,library:ServiceReferenceLibrary):RegisteredServiceReference{
 return {...ref,categoryLabel:library.categories.find(c=>c.id===ref.categoryId)?.label??ref.categoryId,sources:library.sources.filter(source=>ref.sourceIds.includes(source.id))};
}

