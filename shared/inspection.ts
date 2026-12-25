import type { Job } from './domain.ts';
import type {ExtraInspectionCheck} from './inspection-template.ts';
export const phases = { entry: 'Entrada', exit: 'Saída' } as const;
export type Phase = keyof typeof phases;
export const regions = {
  front: 'Para-choque dianteiro',
  hood: 'Capô',
  leftFront: 'Para-lama dianteiro esquerdo',
  rightFront: 'Para-lama dianteiro direito',
  glass: 'Para-brisa',
  leftDoor: 'Porta dianteira esquerda',
  rightDoor: 'Porta dianteira direita',
  roof: 'Teto',
  leftBack: 'Porta traseira esquerda',
  rightBack: 'Porta traseira direita',
  rearGlass: 'Vidro traseiro',
  leftRear: 'Lateral traseira esquerda',
  rightRear: 'Lateral traseira direita',
  trunk: 'Porta-malas',
  rear: 'Para-choque traseiro',
  leftMirror: 'Retrovisor esquerdo',
  rightMirror: 'Retrovisor direito',
  leftFrontWheel: 'Roda / pneu dianteiro esquerdo',
  rightFrontWheel: 'Roda / pneu dianteiro direito',
  leftRearWheel: 'Roda / pneu traseiro esquerdo',
  rightRearWheel: 'Roda / pneu traseiro direito',
  leftFrontWindow: 'Vidro lateral dianteiro esquerdo',
  rightFrontWindow: 'Vidro lateral dianteiro direito',
  leftRearWindow: 'Vidro lateral traseiro esquerdo',
  rightRearWindow: 'Vidro lateral traseiro direito',
  leftHeadlight: 'Farol esquerdo',
  rightHeadlight: 'Farol direito',
  leftTaillight: 'Lanterna traseira esquerda',
  rightTaillight: 'Lanterna traseira direita',
  grille: 'Grade dianteira',
  leftSill: 'Soleira esquerda',
  rightSill: 'Soleira direita',
} as const;
export type Region = keyof typeof regions;
export const damageTypes = [
  'Risco',
  'Amassado',
  'Trinca',
  'Quebra',
  'Pintura danificada',
  'Outro',
] as const;
export const results = ['Não avaliado', 'OK', 'Atenção', 'Não se aplica'] as const;
// v1 positions are durable. Introduce another schema version if changing this checklist.
export const areas = [
  ['Carroceria', ['Pintura', 'Para-choques', 'Portas', 'Capô', 'Porta-malas', 'Retrovisores', 'Vidros']],
  [
    'Rodas e pneus',
    [
      'Dianteiro esquerdo',
      'Dianteiro direito',
      'Traseiro esquerdo',
      'Traseiro direito',
      'Calibragem',
      'Rodas',
      'Estepe',
    ],
  ],
  [
    'Iluminação',
    [
      'Farol baixo',
      'Farol alto',
      'Lanternas',
      'Setas',
      'Luzes de freio',
      'Luz de ré',
      'Iluminação da placa',
    ],
  ],
  [
    'Motor e fluidos',
    [
      'Óleo do motor',
      'Líquido de arrefecimento',
      'Fluido de freio',
      'Correias',
      'Mangueiras',
      'Vazamentos',
      'Filtro de ar',
    ],
  ],
  [
    'Freios e suspensão',
    ['Pastilhas', 'Discos', 'Freio de estacionamento', 'Amortecedores', 'Molas', 'Buchas', 'Direção'],
  ],
  ['Elétrica', ['Bateria', 'Partida', 'Alternador', 'Painel', 'Buzina', 'Vidros elétricos', 'Travas']],
  [
    'Cabine',
    ['Bancos', 'Cintos', 'Tapetes', 'Ar-condicionado', 'Ventilação', 'Comandos', 'Objetos pessoais'],
  ],
  [
    'Acessórios e entrega',
    [
      'Palhetas',
      'Lavador do para-brisa',
      'Triângulo',
      'Macaco',
      'Chave de roda',
      'Chaves do veículo',
      'Limpeza',
    ],
  ],
] as const;
export const questions = areas.flatMap(([area, items]) => items.map((item) => ({ area, item })));
export type Damage = {
  region: Region;
  type: (typeof damageTypes)[number];
  note: string;
  photos: string[];
};
type InspectionBase = {
  phase: Phase;
  version: number;
  at: string;
  by: string;
  byId: string;
  checks: number[];
  damages: Damage[];
  note: string;
  scope: number;
};
/** A phase that started with the base-only schema can never acquire extra checks through revision. */
export type InspectionVersionFields={schema:1}|{schema:2;templateRevision:number;extraChecks:ExtraInspectionCheck[]};
export type Inspection=InspectionBase&InspectionVersionFields;
export type Summary = {
  phase: Phase;
  version: number;
  at: string;
  counts: number[];
  damages: Pick<Damage, 'region' | 'type'>[];
};
export const currentInspection = (j: Job, phase: Phase) =>
  j.inspections?.findLast((i) => i.phase === phase);
export const allowedPhase = (j: Job): Phase | undefined =>
  ['intake', 'waiting', 'refused', 'approved'].includes(j.stage)
    ? 'entry'
    : j.stage === 'ready'
      ? 'exit'
      : undefined;
export const scopeVersion = (j: Job) =>
  j.quotes.findLast((q) => q.decision === 'approved')?.version ?? 0;
export const isCurrent = (j: Job, i: Inspection) => i.phase === 'entry' || i.scope === scopeVersion(j);
export function summarize(i: Inspection): Summary {
  return {
    phase: i.phase,
    version: i.version,
    at: i.at,
    counts: results.map((_, index) => i.checks.filter((n) => n === index).length),
    damages: i.damages.map(({ region, type }) => ({ region, type })),
  };
}
export function published(j: Job) {
  return (['entry', 'exit'] as const).flatMap((phase) => {
    const i = currentInspection(j, phase);
    return i && isCurrent(j, i) && j.inspectionAccess?.[phase] === i.version ? [summarize(i)] : [];
  });
}
