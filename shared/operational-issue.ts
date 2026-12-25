import { terminalVehicleStages, type Job } from './domain.ts';
import { businessToday } from './business-date.ts';

export const operationalIssueCategories = ['customer-part', 'external-service', 'diagnosis-info', 'other'] as const;
export type OperationalIssueCategory = (typeof operationalIssueCategories)[number];
export const operationalIssueLabels: Record<OperationalIssueCategory, string> = {
  'customer-part': 'Peça do cliente',
  'external-service': 'Serviço terceirizado',
  'diagnosis-info': 'Informação de diagnóstico',
  other: 'Outro',
};

export type OperationalIssue = {
  category: OperationalIssueCategory;
  description: string;
  /** Civil date in the workshop's timezone, independent of the delivery deadline. */
  followUp?: string;
  revision: number;
  status: 'open' | 'resolved';
  openedAt: string;
  openedBy: string;
  openedById: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolvedById?: string;
  resolutionReason?: string;
};

/** Terminal jobs retain their latest issue without counting it as an active concern. */
export function activeOperationalIssue(job: Job): OperationalIssue | undefined {
  return !terminalVehicleStages.includes(job.stage) && job.operationalIssue?.status === 'open'
    ? job.operationalIssue
    : undefined;
}

export function isOperationalIssueOverdue(job: Job, asOf = businessToday()): boolean {
  const issue = activeOperationalIssue(job);
  return !!issue?.followUp && issue.followUp < asOf;
}
