import {activeOrder,last,pendingExtra,type Job,type Quote} from './domain.ts';

/** A customer decision recorded manually by an authenticated manager. The
 * quote's `decided` is the time of registration, not an inferred consent date. */
export const manualQuoteDecisionChannels = ['phone', 'whatsapp', 'in-person', 'other'] as const;
export type ManualQuoteDecisionChannel = (typeof manualQuoteDecisionChannels)[number];
export const manualQuoteDecisionLabels: Record<ManualQuoteDecisionChannel, string> = {
  phone: 'Telefone',
  whatsapp: 'WhatsApp',
  'in-person': 'Presencial',
  other: 'Outro',
};
export type ManualQuoteDecision = {
  channel: ManualQuoteDecisionChannel;
  reason: string;
  recordedBy: string;
  recordedById: string;
};

/** Optional feedback on a refusal, never a public document or a manual consent record. */
export const quoteRefusalCategories=['price','timing','scope','alternative','other'] as const;
export type QuoteRefusalCategory=(typeof quoteRefusalCategories)[number];
export type QuoteRefusalReason={category:QuoteRefusalCategory;note?:string};
export const quoteRefusalLabels:Record<QuoteRefusalCategory,string>={
 price:'Valor acima do esperado',
 timing:'Prefere fazer depois',
 scope:'Não precisa de todos os itens',
 alternative:'Vai resolver de outra forma',
 other:'Outro motivo',
};
/** Eligibility for a new decision only. Exact replays are handled by the server
 * before consulting this predicate. Both client views and the server use it. */
export function canRecordQuoteDecision(job:Job,quote:Quote):boolean {
  return last(job)?.version===quote.version&&!quote.decision&&!quote.withdrawn&&
    (quote.additional?activeOrder(job)&&pendingExtra(job)&&['approved','working','ready'].includes(job.stage):!job.order&&job.stage==='waiting');
}
