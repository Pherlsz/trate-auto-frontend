import type {Phase} from './inspection.ts';
export const maxInspectionTemplateItems=12;
export const minInspectionTemplateLabelLength=2;
export const maxInspectionTemplateLabelLength=80;
export const cleanInspectionTemplateLabel=(label:string)=>label.normalize('NFC').trim();
export const inspectionTemplateLabelKey=(label:string)=>cleanInspectionTemplateLabel(label).replace(/\s+/gu,' ').toLocaleLowerCase('pt-BR');
export type InspectionTemplateItem={id:string;label:string};
export type PhaseInspectionTemplate={revision:number;items:InspectionTemplateItem[]};
/** Private, tenant-local optional checklist additions, independently revisioned by phase. */
export type InspectionTemplates=Record<Phase,PhaseInspectionTemplate>;
export type InspectionTemplatesRecord=InspectionTemplates&{id:string};
export const defaultInspectionTemplates=():InspectionTemplates=>({
 entry:{revision:0,items:[]},exit:{revision:0,items:[]}
});
export type ExtraInspectionResult=0|1|2|3;
export type ExtraInspectionCheck=InspectionTemplateItem&{result:ExtraInspectionResult};
export type InspectionCustomPayload={templateRevision:number;results:{id:string;result:ExtraInspectionResult}[]};
