import {phases,regions,type Summary} from '../../../shared/inspection.ts';
import {fmt} from '@/ui';

export function SummaryView({ report }: { report: Summary }) {
  return (
    <div className="inspection-summary stack">
      <h3>
        Inspeção de {phases[report.phase].toLowerCase()} · v{report.version}
      </h3>
      <small>{fmt(report.at)}</small>
      <p>
        {report.counts[1]} OK · {report.counts[2]} com atenção · {report.counts[0]} sem avaliação ·{' '}
        {report.counts[3]} não se aplicam
      </p>
      {report.damages.length ? (
        report.damages.map((d, i) => (
          <p key={i}>
            {i + 1}. {regions[d.region]} · {d.type}
          </p>
        ))
      ) : (
        <p>Sem danos registrados nesta versão.</p>
      )}
    </div>
  );
}
