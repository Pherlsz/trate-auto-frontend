/** Optional, internal record of physical handover, never legal authorization. */
export type CustodyPartyInput={party:'owner'}|{party:'other';name?:string;relation?:string};
export type CustodyEvent={party:'owner'|'other';name?:string;relation?:string;at:string;by:string;byId:string};
export type Custody={received?:CustodyEvent;released?:CustodyEvent};
export function sameCustodyParty(input:CustodyPartyInput,event:CustodyEvent|undefined){
 return !!event&&input.party===event.party&&(input.party==='owner'||(input.name??undefined)===event.name&&(input.relation??undefined)===event.relation);
}
