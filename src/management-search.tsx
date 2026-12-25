import {normalizeSearchText as normalizeSearch} from '@/lib/search-text';
import {SearchBox} from './ui.tsx';

export function matchesSearch(query:string,...fields:(string|undefined)[]){
 const words=normalizeSearch(query).split(/\s+/).filter(Boolean),haystack=normalizeSearch(fields.filter(Boolean).join(' '));
 return words.every(word=>haystack.includes(word));
}
export function ManagementSearch({label,placeholder,value,onChange}:{label:string;placeholder:string;value:string;onChange:(v:string)=>void}){
 return <div className="management-search"><span>{label}</span><SearchBox q={value} set={onChange} placeholder={placeholder} ariaLabel={label}/></div>;
}
