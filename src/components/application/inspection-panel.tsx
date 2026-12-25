import '../../inspection-workflow.css';
import {ClipboardCheck,Eye,EyeOff} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {go,useFlow,fmt,Form} from '@/ui';
import {pendingExtra,type Job} from '../../../shared/domain.ts';
import {phases,questions,regions,results,currentInspection,allowedPhase,isCurrent,published,summarize,type Phase} from '../../../shared/inspection.ts';
import {InspectionPhoto as Photo,InspectionPhotoPreview as PhotoPreview} from './inspection-evidence';
import {InspectionComparison as Comparison} from './inspection-comparison';
import {SummaryView} from './inspection-summary';
import {ExtraCheckDetails,extraEvaluated,inspectionExtraChecks} from './inspection-extra-checks';

export function InspectionPanel({ j }: { j: Job }) {
  const { admin, open, close, mutate } = useFlow();
  const phase = allowedPhase(j);
  const entry = currentInspection(j, 'entry'), exit = currentInspection(j, 'exit');
  return (
    <section className="card stack no-print">
      <h2>Inspeções</h2>
      {(['entry', 'exit'] as Phase[]).map((p) => {
        const versions = (j.inspections ?? []).filter((i) => i.phase === p).reverse();
        const latest = versions[0];
        const visible = published(j).some((r) => r.phase === p);
        return (
          <div key={p} className="stack sub">
            <div className="between">
              <div>
                <b>{phases[p]}</b>
                <small>
                  {latest
                    ? 'v' +
                      latest.version +
                      ' · ' +
                      (isCurrent(j, latest)
                        ? visible
                          ? 'Resumo autorizado'
                          : 'Privada'
                        : 'Anterior ao adicional')
                    : 'Sem inspeção visual'}
                </small>
                {latest&&<small>{latest.damages.length} {latest.damages.length===1?'dano':'danos'} · {latest.checks.filter(Boolean).length}/{questions.length} padrão avaliados</small>}
                {latest?.schema===2&&<small>{extraEvaluated(latest.extraChecks)}/{latest.extraChecks.length} adicionais avaliados · privados</small>}
              </div>
              {p === phase && !pendingExtra(j) && (
                <Button variant="outline" onClick={() => go('inspecao/' + j.id)}>
                  <ClipboardCheck />
                  {latest ? 'Revisar' : 'Inspecionar'} {phases[p].toLowerCase()}
                </Button>
              )}
            </div>
            {admin && latest && isCurrent(j, latest) && !['closed', 'cancelled'].includes(j.stage) && (
              <Button variant="outline"
                onClick={() =>
                  open(
                    <Form
                      title={visible ? 'Ocultar resumo' : 'Autorizar resumo'}
                      submit={visible ? 'Confirmar ocultação' : 'Autorizar publicação'}
                      run={async () => {
                        await mutate('inspection-access', {
                          jobId: j.id,
                          phase: p,
                          base: latest.version,
                          visible: !visible,
                        });
                        close();
                      }}
                    >
                      <SummaryView report={summarize(latest)} />
                      <p>
                        {visible
                          ? 'O resumo deixará de aparecer no portal e nas próximas impressões.'
                          : 'Somente este resumo aparecerá no link da OS e nas impressões. Fotos, anotações e itens adicionais ficam na oficina.'}
                      </p>
                    </Form>,
                  )
                }
              >
                {visible ? <EyeOff /> : <Eye />}
                {visible ? 'Ocultar resumo' : 'Autorizar resumo'} de {phases[p].toLowerCase()}
              </Button>
            )}
            {versions.map((i) => (
              <details key={i.version}>
                <summary>
                  v{i.version} · {i.by} · {fmt(i.at)}
                </summary>
                <div className="stack">
                  <small>
                    {i.damages.length} dano(s) · {i.checks.filter(Boolean).length} de {questions.length}{' '}
                    respondidos
                  </small>
                  {i.damages.map((d, k) => (
                    <div key={k}>
                      <b>
                        {k + 1}. {regions[d.region]} · {d.type}
                      </b>
                      <p>{d.note}</p>
                      <div className="row">
                        {d.photos.map((ref, n) => (
                          <Button key={ref} variant="ghost" className="inspection-photo-thumb-button" aria-label={'Ampliar foto '+(n+1)+' de '+regions[d.region]} onClick={()=>open(<PhotoPreview photos={d.photos} index={n} label={regions[d.region]}/>)}>
                            <Photo photo={ref} alt="" />
                          </Button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {i.note && <p>{i.note}</p>}
                  <ExtraCheckDetails checks={inspectionExtraChecks(i)}/>
                  <details>
                    <summary>Ver respostas</summary>
                    {i.checks.map((v, k) => (
                      <div className="between sub" key={k}>
                        <span>{questions[k].item}</span>
                        <b>{results[v]}</b>
                      </div>
                    ))}
                  </details>
                </div>
              </details>
            ))}
          </div>
        );
      })}
      {entry && exit && <Comparison entry={entry} exit={{ checks: exit.checks, damages: exit.damages, label: 'Saída v'+exit.version, extraChecks:inspectionExtraChecks(exit), stale: !isCurrent(j, exit) }}/>}
      {pendingExtra(j) && <small>Resolva o adicional antes de inspecionar.</small>}
    </section>
  );
}
