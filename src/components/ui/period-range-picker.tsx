import {useEffect,useRef,useState} from 'react';
import {CalendarDays,ChevronDown} from 'lucide-react';
import {parseDate,type CalendarDate} from '@internationalized/date';
import {Dialog,I18nProvider,Modal,ModalOverlay,Popover} from 'react-aria-components';
import {DateRangeCalendar} from '@/components/base/date-picker/date-calendar';
import {Input} from '@/components/base/input/input';
import {Button} from '@/components/ui/button';
import {boardOverlayHost} from './board-overlay-host';
import {parseDateText,formatDateText} from './date-field-model';
import {calendarRangeFor,validCivilRange,type CivilPreset,type CivilRange} from '../../../shared/civil-range.ts';
import './period-range-picker.css';

const labels:Record<CivilPreset,string>={
  today:'Hoje',yesterday:'Ontem','7days':'Últimos 7 dias','30days':'Últimos 30 dias',month:'Mês atual',previousMonth:'Mês anterior',year:'Ano atual',previousYear:'Ano anterior',all:'Todo período',custom:'Personalizado',
};
const presets=Object.keys(labels) as CivilPreset[];
const earliest='1900-01-01';
type Props={preset:CivilPreset;range:CivilRange;today:string;onChange:(preset:CivilPreset,range:CivilRange)=>void}&{allFrom?:string};

/** BoardUI DateRangeCalendar + React Aria Popover. Reports only change on explicit apply. */
export function PeriodRangePicker({preset,range,allFrom,today,onChange}:Props){
 const trigger=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false);
 const [draftPreset,setDraftPreset]=useState(preset);
 const [start,setStart]=useState(formatDateText(range.from)),[end,setEnd]=useState(formatDateText(range.to));
 const [focused,setFocused]=useState<CalendarDate>(()=>parseDate(range.to));
 const [narrow,setNarrow]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(max-width: 760px)').matches);
 useEffect(()=>{const media=window.matchMedia('(max-width: 760px)');const changed=()=>setNarrow(media.matches);media.addEventListener('change',changed);return()=>media.removeEventListener('change',changed)},[]);
 const draft={from:parseDateText(start,false)??'',to:parseDateText(end,false)??''};
 const valid=validCivilRange(draft,today)&&draft.from>=earliest;
 const calendarValue=valid?{start:parseDate(draft.from),end:parseDate(draft.to)}:null;
 const setRange=(r:CivilRange)=>{setStart(formatDateText(r.from));setEnd(formatDateText(r.to));setFocused(parseDate(r.to));};
 const launch=()=>{if(open){setOpen(false);return;}setDraftPreset(preset);setRange(range);setOpen(true);};
 const choose=(next:CivilPreset)=>{setDraftPreset(next);if(next!=='custom')setRange(calendarRangeFor(next,today,allFrom));};
 const changeText=(which:'start'|'end',raw:string)=>{setDraftPreset('custom');(which==='start'?setStart:setEnd)(raw);};
 const dateError=(raw:string)=>{const day=parseDateText(raw,false);return !day?'Informe uma data válida.':day<earliest||day>today?'Data fora do período permitido.':undefined;};
 const content=<Dialog aria-label="Selecionar período" className="period-dialog">
     <div className="period-panel">
      <div className="period-presets" role="group" aria-label="Períodos rápidos">{presets.map(p=><Button key={p} variant={draftPreset===p?'secondary':'ghost'} aria-pressed={draftPreset===p} onClick={()=>choose(p)}>{labels[p]}</Button>)}</div>
      <div className="period-main">
       <div className="period-inputs">
        <Input label="Data inicial" value={start} onChange={raw=>changeText('start',raw)} placeholder="dd/mm/aaaa" isInvalid={!!dateError(start)} fieldClassName="ds-board-field" />
        <Input label="Data final" value={end} onChange={raw=>changeText('end',raw)} placeholder="dd/mm/aaaa" isInvalid={!!dateError(end)} fieldClassName="ds-board-field" />
       </div>
       <DateRangeCalendar aria-label="Calendário do período" visibleMonths={narrow?1:2} fullWidth value={calendarValue} focusedValue={focused} onFocusChange={setFocused} minValue={parseDate(earliest)} maxValue={parseDate(today)} onChange={v=>{setDraftPreset('custom');setStart(formatDateText(v.start.toString()));setEnd(formatDateText(v.end.toString()));}}/>
       {!valid&&<p role="status" className="period-error">Use datas válidas, da mais antiga à mais recente, até hoje.</p>}
      </div>
     </div>
     <footer className="period-actions"><small>Horário de Brasília · datas inclusivas</small><Button variant="outline" onClick={()=>setOpen(false)}>Cancelar</Button><Button disabled={!valid} onClick={()=>{if(valid){onChange(draftPreset,draft);setOpen(false);}}}>Aplicar período</Button></footer>
    </Dialog>;
 return <I18nProvider locale="pt-BR"><div className="period-picker">
   <span className="period-label">Período</span>
   <Button ref={trigger} type="button" variant="outline" className="period-trigger" aria-label={'Período: '+labels[preset]+' '+formatDateText(range.from)+' – '+formatDateText(range.to)} aria-haspopup="dialog" aria-expanded={open} onClick={launch}><CalendarDays aria-hidden/><span><strong>{labels[preset]}</strong>{' '}<small>{formatDateText(range.from)} – {formatDateText(range.to)}</small></span><ChevronDown aria-hidden/></Button>
   {narrow?<ModalOverlay isOpen={open} onOpenChange={setOpen} isDismissable className="period-overlay"><Modal className="period-popover period-sheet">{content}</Modal></ModalOverlay>:<Popover triggerRef={trigger} isOpen={open} onOpenChange={setOpen} UNSTABLE_portalContainer={boardOverlayHost(trigger.current)} placement="bottom start" offset={6} containerPadding={8} className="period-popover">{content}</Popover>} 
 </div></I18nProvider>
}
