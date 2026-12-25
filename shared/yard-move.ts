import type { Stage } from './domain.ts';

export type MoveIntent = 'estimate' | 'start' | 'ready' | 'deliver';
export type YardMove = { jobId: string; from: Stage; to: Stage; intent: MoveIntent };
const routes: Partial<Record<Stage, {to: Stage; intent: MoveIntent; label: string}>> = {
  intake: {to:'waiting',intent:'estimate',label:'Preparar orçamento'},
  approved: {to:'working',intent:'start',label:'Iniciar execução'},
  working: {to:'ready',intent:'ready',label:'Marcar como pronto'},
  ready: {to:'delivered',intent:'deliver',label:'Entregar veículo'},
};
export function getMoveIntent(from: Stage, to: Stage): MoveIntent | undefined {
  const route = routes[from];
  return route?.to === to ? route.intent : undefined;
}
export function getYardMoves(from: Stage) {
  const route = routes[from];
  return route ? [route] : [];
}
export function unavailableMove(from: Stage, to?: Stage) {
  if ((from === 'waiting' || from === 'refused') && to === 'approved')
    return 'A aprovação depende da confirmação do cliente pelo link.';
  return 'Esta movimentação não é permitida. O cartão não foi alterado.';
}
