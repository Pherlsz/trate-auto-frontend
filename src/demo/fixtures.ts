import raw from './demo-fixtures.json';
import type {State} from '../../shared/domain.ts';
import {businessToday} from '../../shared/business-date.ts';

export type DemoScenario='busy'|'empty'|'finance'|'complete';
type References=Pick<State,'referenceVersion'|'catalogReference'|'visualReference'|'servicesReference'>;
type FixtureState=Omit<State,keyof References>;
type FixtureFile={schemaVersion:1;generatedAt:string;generatedDay:string;references:References;scenarios:Record<DemoScenario,{admin:FixtureState;tech:FixtureState}>};
const fixture=raw as unknown as FixtureFile;
export const demoScenarioLabels:Record<DemoScenario,string>={busy:'Oficina em movimento',empty:'Oficina vazia',finance:'Financeiro e compras',complete:'Atendimento completo'};

// Static source provenance is not simulated or redated. Operational timestamps
// shift by civil days so dates retain their relationship in the demo scenario.
const dayPattern=/^\d{4}-\d{2}-\d{2}$/;
const timePattern=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const provenance=new Set(['manufacturerEvidence','fitments','crossReferences','image','serviceReference','evidence','checkedAt','reviewedAt','productionFrom','productionTo']);
const DAY=86_400_000;
function shifted(value:unknown,offset:number):unknown{
 if(typeof value==='string'){
  if(dayPattern.test(value)){const stamp=Date.parse(value+'T12:00:00Z');if(Number.isFinite(stamp))return new Date(stamp+offset).toISOString().slice(0,10);}
  else if(timePattern.test(value)){const stamp=Date.parse(value);if(Number.isFinite(stamp))return new Date(stamp+offset).toISOString();}
  return value;
 }
 if(Array.isArray(value))return value.map(entry=>shifted(entry,offset));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,entry])=>[key,provenance.has(key)?entry:shifted(entry,offset)]));
 return value;
}

/** Each scenario starts from an independent mutable copy. The adapter owns
 * subsequent changes; references retain documentary dates, not simulated ones. */
export function loadDemoFixture(scenario:DemoScenario):{admin:State;tech:State}{
 const current=businessToday();
 const offset=Math.round((Date.parse(current+'T12:00:00Z')-Date.parse(fixture.generatedDay+'T12:00:00Z'))/DAY)*DAY;
 const pair=fixture.scenarios[scenario];
 const hydrate=(state:FixtureState)=>({...shifted(structuredClone(state),offset) as FixtureState,...structuredClone(fixture.references)});
 return {admin:hydrate(pair.admin),tech:hydrate(pair.tech)};
}
