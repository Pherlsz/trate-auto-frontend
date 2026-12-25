export const brazilStates=['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'] as const;
export type ShopAddress={postalCode?:string;street:string;number:string;neighborhood?:string;city:string;uf:string;complement?:string};
export type ShopSettings={revision:number;name:string;specialty?:string;phone?:string;showPhone:boolean;address?:ShopAddress;hourlyRateCents?:number};
export type ShopSettingsRecord=Omit<ShopSettings,'name'>&{id:string};
export const defaultShopSettings=(name:string):ShopSettings=>({name,revision:0,showPhone:false});

export type HourlyRateInputs={monthlyCostsCents:number;workDays:number;hoursPerDay:number;technicians:number;billablePercent:number;marginPercent:number};
/** Estimates the break-even cost and target price per billable hour, not actual profit.
 * Margin is a percentage of revenue (not markup on cost). Integer cents round upwards.
 */
export function calculateHourlyRate(input:HourlyRateInputs){
 const {monthlyCostsCents,workDays,hoursPerDay,technicians,billablePercent,marginPercent}=input;
 if(!Number.isSafeInteger(monthlyCostsCents)||monthlyCostsCents<=0||monthlyCostsCents>999999999||
    !Number.isInteger(workDays)||workDays<1||workDays>31||
    !Number.isFinite(hoursPerDay)||hoursPerDay<=0||hoursPerDay>24||
    !Number.isInteger(technicians)||technicians<1||technicians>100||
    !Number.isFinite(billablePercent)||billablePercent<=0||billablePercent>100||
    !Number.isFinite(marginPercent)||marginPercent<0||marginPercent>=100)return;
 const billableHours=workDays*hoursPerDay*technicians*billablePercent/100;
 const breakEvenRateCents=Math.ceil(monthlyCostsCents/billableHours);
 const targetRateCents=Math.ceil(monthlyCostsCents/billableHours/(1-marginPercent/100));
 if(!Number.isSafeInteger(targetRateCents)||targetRateCents>999999999)return;
 return {billableHours,breakEvenRateCents,targetRateCents};
}

export type LaborPricing={minutes:number;rateCents:number};
/** Only the selected line uses this customer-facing rate; the price is rounded to integer cents. */
export function laborPrice(minutes:number,rateCents:number){
 if(!Number.isInteger(minutes)||minutes<1||minutes>14400||!Number.isSafeInteger(rateCents)||rateCents<1||rateCents>999999999)return NaN;
 const value=Math.round(minutes*rateCents/60);
 return value>0&&value<=999999999?value:NaN;
}
export function laborDurationLabel(minutes:number){
 const hours=Math.floor(minutes/60),remainder=minutes%60;
 return [hours?hours+'h':'',remainder?remainder+'min':''].filter(Boolean).join(' ');
}
