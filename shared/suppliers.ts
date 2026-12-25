/** Private, tenant-scoped supplier identity. Archived entries remain recoverable. */
export type Supplier={id:string;revision:number;name:string;active:boolean;contactName?:string;phone?:string;email?:string};
export const supplierNameKey=(name:string)=>name.normalize('NFC').trim().toLocaleLowerCase('pt-BR').replace(/\s+/gu,' ');
/** Immutable identity/name-at-registration fields on purchases and obligations.
 * Historical free text has no supplierId or supplierRevision and is never auto-linked. */
export type SupplierSnapshot={supplier?:string;supplierId?:string;supplierRevision?:number};
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validSupplierSnapshot(s:SupplierSnapshot){
 if(s.supplierId===undefined&&s.supplierRevision===undefined)return true;
 return typeof s.supplierId==='string'&&uuidPattern.test(s.supplierId)&&
  typeof s.supplierRevision==='number'&&Number.isSafeInteger(s.supplierRevision)&&s.supplierRevision>=0&&
  typeof s.supplier==='string'&&s.supplier.trim().length>=2&&s.supplier.trim().length<=150;
}
