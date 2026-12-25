import {SegmentedControl,SegmentedControlItem} from '@/components/base/segmented-control/segmented-control';
import {results} from '../../../shared/inspection.ts';
import type {ExtraInspectionResult} from '../../../shared/inspection-template.ts';

/** Same four states and keyboard semantics for standard and private checklist rows. */
export function InspectionCheckRow({id,label,result,onChange}:{id:string;label:string;result:number;onChange:(value:ExtraInspectionResult)=>void}){
 return <div className="checklist-item" data-result={result}>
  <span id={id}>{label}</span>
  <SegmentedControl className="checklist-result" aria-labelledby={id} selectedKeys={[String(result)]} onSelectionChange={keys=>{
   const value=Number(Array.from(keys)[0]);
   if(value===0||value===1||value===2||value===3)onChange(value);
  }}>
   {results.map((r,k)=><SegmentedControlItem key={k} id={String(k)} aria-label={k===0?'Pendente, não avaliado':k===3?'N/A, não se aplica':r}>{k===0?'Pendente':k===3?'N/A':r}</SegmentedControlItem>)}
  </SegmentedControl>
 </div>;
}
