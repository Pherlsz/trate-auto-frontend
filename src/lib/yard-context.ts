export type Scope='Pátio'|'Prioridades'|'Aguardando'|'Prontos'|'Minhas OS'|'Histórico';
export type YardContext={scope:Scope;q:string;stageFilter:string;ownerFilter:string;reasonFilter:string;filtersOpen:boolean};
export const noRefinements={q:'',stageFilter:'all',ownerFilter:'all',reasonFilter:'all'} as const;
export const defaultYardContext:YardContext={scope:'Pátio',...noRefinements,filtersOpen:false};
