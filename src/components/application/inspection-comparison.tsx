import {useState} from 'react';
import {ChevronRight} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useFlow} from '@/ui';
import {questions,regions,results,type Damage,type Inspection} from '../../../shared/inspection.ts';
import {InspectionPhoto as Photo,InspectionPhotoPreview as PhotoPreview,type InspectionPhotoSource} from './inspection-evidence';
import {ExtraCheckDetails,inspectionExtraChecks,type ExtraCheck} from './inspection-extra-checks';

type ComparisonVersion = { checks: readonly number[]; damages: readonly (Omit<Damage,'photos'>&{photos:readonly InspectionPhotoSource[]})[]; label: string; stale?: boolean; extraChecks?:readonly ExtraCheck[] };
export function InspectionComparison({ entry, exit }: { entry: Inspection; exit: ComparisonVersion }) {
  const [all, setAll] = useState(false);
  const {open} = useFlow();
  const rows = questions.map((q, index) => ({ ...q, index, before: entry.checks[index] ?? 0, after: exit.checks[index] ?? 0 }));
  const different = rows.filter(row => row.before !== row.after);
  const incomplete = rows.filter(row => !row.before || !row.after).length;
  const show = all ? rows : different;
  const entryExtras=inspectionExtraChecks(entry),exitExtras=exit.extraChecks??[];
  return <details className="inspection-comparison no-print">
    <summary><span><b>Comparar entrada e saída</b><small>Entrada v{entry.version} · {exit.label}</small></span>
      <span className="inspection-compare-count">{different.length} {different.length === 1 ? 'resposta distinta' : 'respostas distintas'}</span>
      <ChevronRight size={18} aria-hidden="true"/></summary>
    <div className="inspection-compare-body">
      {exit.stale && <p className="warn">Esta saída é anterior à atualização da OS. Use somente como referência histórica.</p>}
      <p className="inspection-compare-explanation">Comparação dos registros de cada etapa, não um laudo de reparo. A falta de uma avaria na saída não indica que ela foi reparada. Fotos e notas são privadas da oficina.</p>
      <h3>Avarias por etapa</h3>
      <div className="inspection-compare-damages">
        {([{ label: 'Entrada v' + entry.version, damages: entry.damages }, exit] as const).map((version, index) =>
          <section key={index} aria-label={version.label}>
            <div className="inspection-compare-phase"><b>{version.label}</b><strong>{version.damages.length}</strong></div>
            {version.damages.length ? <ul>{version.damages.map((damage, n) => <li key={n}>
              <b>{regions[damage.region]}</b><small>{damage.type} · {damage.photos.length ? damage.photos.length + (damage.photos.length === 1 ? ' foto' : ' fotos') : 'Sem foto'}</small>
              {damage.note && <small>{damage.note}</small>}
              {!!damage.photos.length && <div className="inspection-compare-photos">{damage.photos.map((photo, k) =>
                <Button key={k} variant="ghost" className="inspection-photo-thumb-button" aria-label={'Ampliar foto '+(k+1)+' de '+regions[damage.region]} onClick={()=>open(<PhotoPreview photos={damage.photos} index={k} label={regions[damage.region]}/>)}><Photo photo={photo} alt=""/></Button>)}</div>}
            </li>)}</ul> : <p>Nenhuma avaria registrada nesta etapa.</p>}
          </section>)}
      </div>
      {(entryExtras.length>0||exitExtras.length>0)&&<div className="inspection-extra-compare no-print"><h3>Itens adicionais por etapa</h3><p>As etapas podem ter checklists próprios. Não comparamos nem inferimos diferenças entre itens adicionais.</p><div className="inspection-extra-compare-grid">{entryExtras.length?<ExtraCheckDetails checks={entryExtras} title={'Entrada v'+entry.version}/>:<p>Entrada: sem itens adicionais registrados.</p>}{exitExtras.length?<ExtraCheckDetails checks={exitExtras} title={exit.label}/>:<p>Saída: sem itens adicionais registrados.</p>}</div></div>}
      <div className="inspection-compare-check-heading"><div><h3>Respostas da vistoria</h3><p>{incomplete} de {rows.length} pontos sem avaliação em pelo menos uma etapa.</p></div>
        <Button variant="outline" aria-pressed={all} onClick={() => setAll(value => !value)}>{all ? 'Mostrar diferenças' : 'Ver todas as respostas'}</Button>
      </div>
      {show.length ? <table className="inspection-compare-table"><thead><tr><th scope="col">Item</th><th scope="col">Entrada</th><th scope="col">Saída</th></tr></thead>
        <tbody>{show.map(row => <tr key={row.index}><th scope="row"><small>{row.area}</small>{row.item}</th>
          {[row.before, row.after].map((value, idx) => <td key={idx}><span className="inspection-compare-result" data-value={value}>{results[value] ?? 'Não avaliado'}</span></td>)}</tr>)}</tbody></table>
        : <p className="inspection-compare-explanation">Não há diferenças nas respostas registradas.</p>}
    </div>
  </details>;
}
