import {validSupplierSnapshot,type SupplierSnapshot} from './suppliers.ts';

/** Internal purchasing only. A receipt records physical stock, not an invoice or payable. */
export const purchaseOrderStatuses=['ordered','partial','received','cancelled'] as const;
export type PurchaseOrderStatus=(typeof purchaseOrderStatuses)[number];
export type PurchaseOrderEvent={
 action:'created'|'received'|'cancelled';at:string;by:string;byId:string;
 quantity?:number;receiptId?:string;reason?:string;
};
export type PurchaseOrder=SupplierSnapshot&{
 id:string;itemId:string;itemName:string;supplier:string;quantity:number;expectedDate?:string;
 received:number;status:PurchaseOrderStatus;revision:number;history:PurchaseOrderEvent[];
};
export const purchaseOrderStatusLabels:Record<PurchaseOrderStatus,string>={
 ordered:'Pedido aberto',partial:'Recebimento parcial',received:'Recebido',cancelled:'Cancelado',
};
export const isOpenPurchaseOrder=(order:PurchaseOrder)=>order.status==='ordered'||order.status==='partial';
export const purchaseOrderRemaining=(order:PurchaseOrder)=>isOpenPurchaseOrder(order)?order.quantity-order.received:0;

/** Open balances indexed by item; receipts and cancelled remainders never count as incoming. */
export function purchaseOrderIncomingByItem(orders:readonly PurchaseOrder[]):Map<string,number>{
 const incoming=new Map<string,number>();
 for(const order of orders)if(isOpenPurchaseOrder(order)&&validSupplierSnapshot(order)){
  incoming.set(order.itemId,(incoming.get(order.itemId)??0)+purchaseOrderRemaining(order));
 }
 return incoming;
}
