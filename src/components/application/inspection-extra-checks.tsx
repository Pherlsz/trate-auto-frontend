import {InspectionCheckRow} from './inspection-check-row';
import {results,type Inspection} from '../../../shared/inspection.ts';
import type {ExtraInspectionCheck as ExtraCheck,ExtraInspectionResult as ExtraCheckResult} from '../../../shared/inspection-template.ts';
export type {ExtraCheck,ExtraCheckResult};
export const inspectionExtraChecks=(inspection:Inspection|undefined):readonly ExtraCheck[]=>inspection?.schema===2?inspection.extraChecks:[];
export const extraEvaluated=(checks:readonly ExtraCheck[])=>checks.filter(c=>c.result!==0).length;
export function ExtraCheckRows({checks,onChange}:{checks:readonly ExtraCheck[];onChange:(id:string,result:ExtraCheckResult)=>void}){
 return <>{checks.map(check=><InspectionCheckRow key={check.id} id={'extra-check-'+check.id} label={check.label} result={check.result} onChange={result=>onChange(check.id,result)}/>)}</>;
}
export function ExtraCheckDetails({checks,title='Itens adicionais da oficina'}:{checks:readonly ExtraCheck[];title?:string}){
 if(!checks.length)return null;
 return <section className="inspection-extra-private no-print"><h4>{title}</h4><small>{extraEvaluated(checks)}/{checks.length} avaliados · privado</small><dl>{checks.map(check=><div key={check.id}><dt>{check.label}</dt><dd><span className="inspection-compare-result" data-value={check.result}>{results[check.result]}</span></dd></div>)}</dl></section>;
}
