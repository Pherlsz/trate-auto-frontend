import type {Job} from './domain.ts';

/** A related service visit, not a guarantee of coverage or a price adjustment. */
export const returnVisitKinds=['recheck','warranty-review'] as const;
export type ReturnVisitKind=(typeof returnVisitKinds)[number];
export type ReturnVisit={sourceJobId:string;kind:ReturnVisitKind};

export function returnVisitLabel(kind:ReturnVisitKind){
 return kind==='recheck'?'Reavaliação':'Avaliação de garantia';
}

export function canLinkReturnVisit(source:Job|undefined,vehicleId:string,clientId:string):source is Job{
 return !!source&&source.stage==='delivered'&&!!source.order&&source.vehicleId===vehicleId&&source.clientId===clientId;
}
