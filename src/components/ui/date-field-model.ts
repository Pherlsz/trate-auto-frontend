export function daysInMonth(year:number,month:number){return new Date(Date.UTC(year,month,0)).getUTCDate();}
export function isoDate(year:number,month:number,day:number){return String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');}
export function validDate(year:number,month:number,day:number){return year>=1900&&year<=9999&&month>=1&&month<=12&&day>=1&&day<=daysInMonth(year,month);}
/** Local civil date/time. Deliberately no UTC conversion: callers specify their own business timezone. */
export function parseDateText(raw:string,withTime:boolean):string|null{
 const text=raw.trim();
 if(!text)return '';
 const iso=/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(text);
 const br=/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?$/.exec(text);
 if(!iso&&!br)return null;
 const [year,month,day,hour,minute]=iso?[+iso[1],+iso[2],+iso[3],iso[4],iso[5]]:[+br![3],+br![2],+br![1],br![4],br![5]];
 if(!validDate(year,month,day))return null;
 if(withTime&&(!hour||!minute||+hour>23||+minute>59)||!withTime&&hour!==undefined)return null;
 return isoDate(year,month,day)+(withTime?'T'+hour+':'+minute:'');
}
export function formatDateText(value:string){
 if(!value)return '';
 const [date,time]=value.split('T');
 return date.split('-').reverse().join('/')+(time?' '+time:'');
}
export function dateInRange(value:string,min?:string,max?:string){return !value||(!min||value.slice(0,min.length)>=min)&&(!max||value.slice(0,max.length)<=max);}
export {businessToday as localBusinessToday} from '../../../shared/business-date.ts';
