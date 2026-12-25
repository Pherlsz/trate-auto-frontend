export const stockMovementKinds = ['initial', 'adjustment', 'consumption', 'return', 'purchase'] as const;
export type StockMovementKind = (typeof stockMovementKinds)[number];

export const stockMovementLabels: Record<StockMovementKind, string> = {
  initial: 'Saldo inicial',
  adjustment: 'Ajuste de estoque',
  consumption: 'Baixa para OS',
  return: 'Devolução da OS',
  purchase: 'Recebimento de compra',
};

/** Immutable movement recorded from the moment tracking starts; no invented legacy history. */
export type StockMovement = {
  id: string;
  kind: StockMovementKind;
  itemId: string;
  itemName: string;
  before: number;
  after: number;
  delta: number;
  at: string;
  by: string;
  byId?: string;
  reason: string;
  jobId?: string;
  orderId?: string;
  quoteVersion?: number;
  purchaseOrderId?:string;
  purchaseReceiptId?:string;
};
export type StockMovementPage={items:StockMovement[];nextCursor?:string;total:number};
