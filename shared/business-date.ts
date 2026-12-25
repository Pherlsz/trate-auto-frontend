
/** Workshop uses Brazilian civil time regardless of the browser/device timezone. */
export const BUSINESS_TIME_ZONE = 'America/Sao_Paulo';
const localParts=new Intl.DateTimeFormat('sv-SE',{
 timeZone:BUSINESS_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
});
const ptLabel=new Intl.DateTimeFormat('pt-BR',{
 timeZone:BUSINESS_TIME_ZONE,dateStyle:'short',timeStyle:'short',
});
export const businessLocalDateTime=(value:Date|string|number)=>localParts.format(new Date(value)).replace(' ','T');
export const businessToday=(value:Date|string|number=new Date())=>businessLocalDateTime(value).slice(0,10);
export const businessDateTimeLabel=(value:Date|string|number)=>ptLabel.format(new Date(value));
export function businessDateTimeToISO(value:string){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw new Error('Informe uma data e hora válidas.');
 const desired=Date.parse(value+':00Z');
 if(!Number.isFinite(desired))throw new Error('Informe uma data e hora válidas.');
 let candidate=desired;
 // Adjust according to the actual offset of America/Sao_Paulo on this date.
 for(let i=0;i<3;i++){
   const local=businessLocalDateTime(candidate);
   if(local===value)return new Date(candidate).toISOString();
   candidate+=desired-Date.parse(local+':00Z');
 }
 throw new Error('Horário inválido no fuso de Brasília. Confira a data e a hora.');
}

