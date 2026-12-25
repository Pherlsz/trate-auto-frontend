import type {FuelLevel} from './fuel-level.ts';
import type {ReturnVisit} from './return-visit.ts';
import type {ExpenseCategory} from './expense-category.ts';
import type {ManualQuoteDecision,QuoteRefusalReason} from './quote-decision.ts';
import type {OperationalIssue} from './operational-issue.ts';
import type {PurchaseOrder} from './purchase-orders.ts';
import type {Payable} from './payables.ts';
import type {Supplier} from './suppliers.ts';
import type {Recommendation} from './recommendations.ts';
import type {Custody} from './custody.ts';
import type {QuoteTemplate} from './quote-templates.ts';
import type {ShopSettings,LaborPricing} from './shop-settings.ts';
import type { StockMovement } from './stock.ts';
import type {ExecutionCheck} from './execution.ts';
import type {RegisteredServiceReference,ServiceReferenceLibrary} from './services-reference.ts';
import type {PlateStyle} from './plates.ts';
import type {VehicleBody,VisualReference} from './visual-reference.ts';
import type { CatalogReference, ItemIdentity, LineIdentity, SupplierQuote } from './catalog.ts';
import type { Appointment } from './agenda.ts';
import type { Phase, Inspection, Summary } from './inspection.ts';
import type {InspectionTemplates} from './inspection-template.ts';
export const appName = 'Trate Auto';
export const stages = {
  intake: 'Em diagnóstico',
  waiting: 'Aguardando aprovação',
  refused: 'Recusado',
  approved: 'Aprovado',
  working: 'Em execução',
  ready: 'Pronto para retirar',
  delivered: 'Entregue',
  closed: 'Encerrado',
  cancelled: 'Cancelada',
} as const;
export type Stage = keyof typeof stages;
export const nextStage: Partial<Record<Stage, Stage>> = {
  approved: 'working',
  working: 'ready',
  ready: 'delivered',
};
export const checkLabels = [
  'Lataria e pintura',
  'Vidros e faróis',
  'Pneus e rodas',
  'Painel e luzes',
  'Estepe e ferramentas',
];
export const conditions = ['Não verificado', 'Em ordem', 'Ocorrência'] as const;
export const reminderContactMethods=['phone','whatsapp','in-person','other'] as const;
export type ReminderContactMethod=(typeof reminderContactMethods)[number];
export const reminderContactLabels:Record<ReminderContactMethod,string>={phone:'Telefone',whatsapp:'WhatsApp','in-person':'Presencial',other:'Outro'};
export const methods = ['Pix', 'Dinheiro', 'Crédito', 'Débito', 'Transferência'] as const;
export type User = { id: string; name: string; role: 'admin' | 'tech'; active: number;passwordChangeRequired?:boolean };
export type CatalogEdit = { at: string; by: string; byId?:string; fields: string[] };
export type RegistryAudit = { revision?: number; edits?: CatalogEdit[] };
export type Client = { id: string; name: string; phone: string } & RegistryAudit;
export type Vehicle = RegistryAudit & {
  id: string;
  clientId: string;
  plate: string;
  plateStyle?: PlateStyle;
  model: string;
  year: number;
  color?: string;
  bodyType?:VehicleBody;
  vehicleFamilyKey?:string;
  visualGroupId?:string;
};
export type Item = {
  revision?: number;
  id: string;
  name: string;
  kind: 'part' | 'service';
  price: number;
  cost: number;
  stock: number;
  minStock?: number;
  storageLocation?:string;
  catalog?: ItemIdentity;
  supplierQuotes?: SupplierQuote[];
  serviceReference?:RegisteredServiceReference;
};
export type Line = {id:string;name:string;kind:'part'|'service';price:number;cost:number;qty:number;identity?:LineIdentity;labor?:LaborPricing;customerSupplied?:true;external?:true};
export type PaymentInstallment={due:string;amount:number};
export type PaymentPlan={revision:number;installments:PaymentInstallment[]};
export type Quote = {
  additional?: boolean;
  withdrawn?: string;
  version: number;
  created: string;
  lines: Line[];
  discount: number;
  total: number;
  decision?: 'approved' | 'refused';
  decided?: string;
  /** Internal evidence; management only. Never returned in the public quote. */
  manualDecision?: ManualQuoteDecision;
  /** Internal customer feedback; management only. */
  refusalReason?:QuoteRefusalReason;
  /** Read-only projection of manualDecision for non-management viewers. */
  decisionRecordedByWorkshop?: true;
};
export const jobEventKinds=['intake','note','planning','quote','execution','status','payment','inspection','reminder','link','operationalIssue'] as const;
export type JobEventKind=(typeof jobEventKinds)[number];
export type JobHistoryEvent={at:string;label:string;by:string;byId?:string;kind?:JobEventKind;visible:boolean};
export type Job = {
  appointmentId?: string;
  returnVisit?:ReturnVisit;
  fuelLevel?:FuelLevel;
  custody?:Custody;
  operationalIssue?:OperationalIssue;
  inspections?: Inspection[];
  inspectionAccess?: Partial<Record<Phase, number>>;
  year?: number;
  color?: string;
  bodyType?:VehicleBody;
  vehicleFamilyKey?:string;
  visualGroupId?:string;
  id: string;
  vehicleId: string;
  model: string;
  plate: string;
  plateStyle?: PlateStyle;
  clientId: string;
  km: number;
  reason: string;
  checks: number[];
  issue: string;
  photos: string[];
  created: string;
  stage: Stage;
  quotes: Quote[];
  executionChecks?: ExecutionCheck[];
  history: JobHistoryEvent[];
  order?: string;
  cancellation?: {
    from: Stage;
    reason: string;
    byId: string;
    at: string;
    returns: number[];
    laborCost: number;
    partsCost: number;
  };
  assigned?: string;
  due?: string;
  planRevision?:number;
  paymentPlan?:PaymentPlan;
  executionPeriods?:{startedAt:string;endedAt?:string}[];
  delivered?: string;
  warranty?: string;
  reminder?: { date?: string; targetKm?:number; description: string; done: boolean; revision?:number;contact?:{at:string;by:string;byId:string;method:ReminderContactMethod;note?:string} };
  expires?: number;
};
export const terminalVehicleStages: readonly Stage[] = ['closed','delivered','cancelled'];
export const vehicleHistory = (jobs: Job[], vehicleId: string) =>
  jobs.filter(j => j.vehicleId === vehicleId).sort((a,b) => b.created.localeCompare(a.created));
export const activeVehicleJob = (jobs: Job[], vehicleId: string) =>
  vehicleHistory(jobs,vehicleId).find(j => !terminalVehicleStages.includes(j.stage));
export type Entry = {
  /** Link actual expense/correction to an internal payable, never a scheduled payment. */
  payableId?:string;
  payableRevision?:number;
  expenseCategory?: ExpenseCategory;
  reversalOf?: string;
  reason?: string;
  byId?: string;
  duplicateOf?: string;
  id: string;
  jobId?: string;
  amount: number;
  description: string;
  created: string;
  by: string;
};
export type State = {
  appointments: Appointment[];
  /** Private operational checklist definitions for both workshop roles. */
  inspectionTemplates?:InspectionTemplates;
  shop: string;
  shopSettings?: ShopSettings;
  quoteTemplates?:QuoteTemplate[];
  recommendations?:Recommendation[];
  purchaseOrders?:PurchaseOrder[];
  /** Gestão only. Obligations are not cash movements. */
  payables?:Payable[];
  suppliers?:Supplier[];
  me: User;
  users: User[];
  clients: Client[];
  vehicles: Vehicle[];
  items: Item[];
  /** Conditional state refresh token; scoped to the authenticated actor and server instance. */
  stateVersion?:string;
  referenceVersion?: string;
  catalogReference?: CatalogReference;
  visualReference?:VisualReference;
  servicesReference?:ServiceReferenceLibrary;
  jobs: Job[];
  entries: Entry[];
  /** Admin-only movement trail. Empty means no recorded history yet. */
  stockMovements?: StockMovement[];
  stockMovementCounts?:Record<string,number>;
};
export type StateUnchanged={unchanged:true;stateVersion:string};
export type Portal = {
  inspections: Summary[];
  approvedTotal: number;
  previous: Portal['quote'][];
  shop: string;
  shopPhone?: string;
  model: string;
  stage: Stage;
  due?: string;
  warranty?: string;
  history: { label: string; at: string }[];
  quote: Omit<Quote, 'lines' | 'manualDecision' | 'refusalReason'> & { lines: Pick<Line, 'name' | 'kind' | 'qty' | 'price' | 'labor' | 'customerSupplied'>[] };
};
export function cents(value: string) {
  const match = /^(\d{1,7})(?:[,.](\d{1,2}))?$/.exec(value.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : NaN;
}
export function total(lines: Pick<Line, 'qty' | 'price'>[], discount = 0) {
  return lines.reduce((sum, line) => sum + line.qty * line.price, 0) - discount;
}
export const last = (job: Job) => job.quotes.at(-1);
export const activeOrder = (j: Job) => !!j.order && j.stage !== 'cancelled';
export const approved = (j: Job) => j.quotes.filter((q) => q.decision === 'approved');
/** Historical service names come exclusively from authorized quote versions. */
export const approvedServiceNames = (j: Job): string[] =>
  [...new Set(approved(j).flatMap(q=>q.lines.filter(l=>l.kind==='service').map(l=>l.name)))];
export const approvedTotal = (j: Job) => approved(j).reduce((sum, q) => sum + q.total, 0);
export const pendingExtra = (j: Job) => {
  const q = last(j);
  return !!q?.additional && !q.decision && !q.withdrawn;
};
export const partLines = (j: Job) =>
  approved(j).flatMap((q) =>
    q.lines.filter((l) => l.kind === 'part' && !l.customerSupplied).map((l) => ({ ...l, version: q.version })),
  );
export const displayedTotal = (j: Job) =>
  j.stage === 'cancelled' ? 0 : j.order ? approvedTotal(j) : (last(j)?.total ?? 0);
export function similarPayment(entries: Entry[], jobId: string, amount: number) {
  const reversed = new Set(entries.map((e) => e.reversalOf));
  return entries.find(
    (e) => e.jobId === jobId && e.amount === amount && !e.reversalOf && !reversed.has(e.id),
  );
}
export const paid = (entries: Entry[], job: Job) =>
  entries.reduce((sum, e) => sum + (e.jobId === job.id ? e.amount : 0), 0);
export const balance = (entries: Entry[], job: Job) =>
  activeOrder(job) ? approvedTotal(job) - paid(entries, job) : 0;
export const money = (c: number) =>
  (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export function financials(state: Pick<State, 'entries' | 'jobs'>) {
  const orders = state.jobs.filter(activeOrder);
  const revenue = state.entries.filter((e) => e.jobId).reduce((a, e) => a + e.amount, 0);
  const expenses = state.entries.filter((e) => !e.jobId).reduce((a, e) => a + e.amount, 0);
  const billed = orders.reduce((a, j) => a + approvedTotal(j), 0);
  const costs = orders.reduce(
    (a, j) =>
      a +
      approved(j)
        .flatMap((q) => q.lines)
        .reduce((s, l) => s + l.qty * l.cost, 0),
    0,
  );
  return {
    revenue,
    expenses,
    costs,
    billed,
    outstanding: billed - revenue,
    ticket: orders.length ? Math.round(billed / orders.length) : 0,
  };
}
