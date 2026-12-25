import {useEffect,useRef,useState} from 'react';
import {CalendarDays} from 'lucide-react';
import {Button as BoardButton} from '@/components/base/buttons/button';
import {Dialog,Popover,I18nProvider} from 'react-aria-components';
import {parseDate,parseTime,type CalendarDate,type Time} from '@internationalized/date';
import {Input} from '@/components/base/input/input';
import {DateCalendar} from '@/components/base/date-picker/date-calendar';
import {boardOverlayHost} from './board-overlay-host';
import {TimeField} from '@/components/base/time-field/time-field';
import {dateInRange,formatDateText,localBusinessToday,parseDateText} from './date-field-model';
import './form-controls.css';

type Props={label:string;name?:string;value?:string;defaultValue?:string;onValueChange?:(value:string)=>void;withTime?:boolean;required?:boolean;disabled?:boolean;min?:string;max?:string};

/** BoardUI Input + DateCalendar + TimeField, in the same React Aria Popover used by BoardUI DatePicker.
 * Local civil dates validate and serialize ISO explicitly, without changing timezone or time by inference. */
export function DateTimeField({label,name,value,defaultValue='',onValueChange,withTime=false,required=false,disabled=false,min,max}:Props){
 const field=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const [raw,setRaw]=useState(()=>formatDateText(value??defaultValue));
 const parsed=parseDateText(raw,withTime),valid=parsed!==null&&dateInRange(parsed,min,max);
 const canonical=valid?parsed??'':'';
 const sent=useRef(value);
 const [open,setOpen]=useState(false),[day,setDay]=useState<CalendarDate|null>(null),[hour,setHour]=useState<Time|null>(null);
 const errorFor=(text:string)=>{const result=parseDateText(text,withTime);if(text.trim()&&result===null)return withTime?'Use dd/mm/aaaa hh:mm (24h).':'Use dd/mm/aaaa.';if(result&&!dateInRange(result,min,max))return 'Data fora do período permitido.';if(required&&!result)return 'Informe a data'+(withTime?' e o horário.':'.');return null;};
 useEffect(()=>{if(value!==undefined&&value!==sent.current){sent.current=value;setRaw(formatDateText(value));}},[value]);
 useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
 function change(text:string,normalize=false){
  const p=parseDateText(text,withTime),ok=p!==null&&dateInRange(p,min,max),next=ok?p??'':'';
  setRaw(normalize&&ok&&p?formatDateText(p):text);sent.current=next;onValueChange?.(next);
 }
 function toggle(){
  if(disabled)return;
  if(open){setOpen(false);return;}
  setDay(canonical?parseDate(canonical.slice(0,10)):null);
  setHour(withTime&&canonical?parseTime(canonical.slice(11)):null);setOpen(true);
 }
 function close(){setOpen(false);requestAnimationFrame(()=>trigger.current?.focus());}
 const draft=day&&hour?day.toString()+'T'+hour.toString().slice(0,5):'';
 const panel=boardOverlayHost(field.current);
 const earliest=min?parseDate(min.slice(0,10)):undefined,latest=max?parseDate(max.slice(0,10)):undefined;
 const businessToday=parseDate(localBusinessToday());
 return <I18nProvider locale="pt-BR">
  <div className="ds-form-field" data-ds="date-field">
   <Input label={label} value={raw} onChange={change} onBlur={()=>{if(valid&&canonical)setRaw(formatDateText(canonical));}}
    placeholder={withTime?'dd/mm/aaaa hh:mm':'dd/mm/aaaa'} isRequired={required} isDisabled={disabled}
    validationBehavior="native" validate={errorFor} errorMessage={({validationErrors})=>validationErrors.join(' ')}
    groupRef={field} fieldClassName="ds-board-field" className="ds-board-date"
    trailingAddon={<BoardButton type="button" variant="ghost" iconOnly leadingIcon={CalendarDays}
      ref={trigger} aria-label={'Calendário — '+label} aria-haspopup="dialog" aria-expanded={open}
      disabled={disabled} className="ds-date-trigger" onClick={toggle}/>}/>
   {name&&<input type="hidden" name={name} value={canonical} disabled={disabled}/>}
   <Popover isOpen={open} onOpenChange={setOpen} triggerRef={field} UNSTABLE_portalContainer={panel}
    placement="bottom start" offset={6} containerPadding={10} className="ds-board-calendar-popover">
    <Dialog aria-label={'Calendário para '+label} className="ds-calendar-dialog">
     <DateCalendar aria-label="Escolher data" className="ds-date-calendar" fullWidth value={day} minValue={earliest} maxValue={latest} onChange={(date)=>{setDay(date);if(!withTime){change(date.toString(),true);close();}}} autoFocus/>
     {withTime&&<div className="ds-time-row"><TimeField label="Horário (24h)" hourCycle={24} granularity="minute" value={hour} onChange={setHour} fieldClassName="ds-board-field ds-board-time"/>
       <BoardButton type="button" className="ds-calendar-apply" disabled={!draft||!dateInRange(draft,min,max)} onClick={()=>{change(draft,true);close();}}>Aplicar</BoardButton></div>}
     <div className="ds-calendar-footer">
      <BoardButton type="button" variant="ghost" disabled={!dateInRange(businessToday.toString(),min?.slice(0,10),max?.slice(0,10))} onClick={()=>{setDay(businessToday);if(!withTime){change(businessToday.toString(),true);close();}}}>Hoje</BoardButton>
      {!required&&<BoardButton type="button" variant="ghost" onClick={()=>{change('');close();}}>Limpar</BoardButton>}
      <BoardButton type="button" variant="ghost" onClick={close}>Fechar</BoardButton>
     </div>
    </Dialog>
   </Popover>
  </div>
 </I18nProvider>;
}
