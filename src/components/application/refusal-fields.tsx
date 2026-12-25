import {useId} from 'react';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {quoteRefusalCategories,quoteRefusalLabels,type QuoteRefusalCategory,type QuoteRefusalReason} from '../../../shared/quote-decision.ts';

export function validRefusalDraft(category:QuoteRefusalCategory|'',note:string){
 const length=note.trim().length;
 return category===''?length===0:length===0||(length>=2&&length<=240);
}
export function refusalDraftValue(category:QuoteRefusalCategory|'',note:string):QuoteRefusalReason|undefined{
 if(!category||!validRefusalDraft(category,note))return undefined;
 const cleaned=note.trim();
 return {category,...(cleaned?{note:cleaned}:{})};
}

type Props={category:QuoteRefusalCategory|'';note:string;onCategoryChange:(value:QuoteRefusalCategory|'')=>void;onNoteChange:(value:string)=>void;disabled?:boolean;label?:string;emptyLabel?:string};
/** Optional customer-reported context, separate from consent evidence. */
export function RefusalFields({category,note,onCategoryChange,onNoteChange,disabled=false,label='Motivo da recusa (opcional)',emptyLabel='Não informado'}:Props){
 const hintId=useId();
 const invalid=!validRefusalDraft(category,note);
 return <div className="refusal-fields stack">
  <ChoiceSelect label={label} value={category} disabled={disabled}
   options={[{value:'',label:emptyLabel},...quoteRefusalCategories.map(value=>({value,label:quoteRefusalLabels[value]}))]}
   onValueChange={value=>{
    const next=quoteRefusalCategories.find(category=>category===value)??'';
    onCategoryChange(next);
    if(!next)onNoteChange('');
   }}/>
  {category&&<div><label>Observação (opcional)<textarea value={note} onChange={e=>onNoteChange(e.target.value)} disabled={disabled} minLength={2} maxLength={240} rows={2} aria-invalid={invalid} aria-describedby={invalid?hintId:undefined}/></label>{invalid&&<small id={hintId}>Informe de 2 a 240 caracteres ou deixe em branco.</small>}</div>}
 </div>;
}
