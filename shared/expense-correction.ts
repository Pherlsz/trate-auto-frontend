import type {Entry} from './domain.ts';

/** Original positive expense (standalone or a linked payable settlement). */
export function isExpenseOriginal(entry:Entry|undefined):entry is Entry {
  return !!entry&&!entry.jobId&&!entry.reversalOf&&!entry.duplicateOf&&Number.isSafeInteger(entry.amount)&&entry.amount>0;
}

/** Generic expense correction must never bypass payable settlement rules. */
export function isCorrectableExpense(entry:Entry|undefined):entry is Entry {
  return isExpenseOriginal(entry)&&entry.payableId===undefined&&entry.payableRevision===undefined;
}

/** Exact negation on its own recorded date, keeping the original linkage.
 * The caller still checks permissions and uniqueness within the tenant. */
export function isExpenseCorrection(entry:Entry,original:Entry|undefined):original is Entry {
  return isExpenseOriginal(original)&&!entry.jobId&&!entry.duplicateOf&&entry.reversalOf===original.id&&
    entry.payableId===original.payableId&&
    (original.payableId===undefined?original.payableRevision===undefined&&entry.payableRevision===undefined:
      entry.expenseCategory===original.expenseCategory&&Number.isSafeInteger(original.payableRevision)&&original.payableRevision!>=0&&Number.isSafeInteger(entry.payableRevision)&&entry.payableRevision!>original.payableRevision!)&&
    Number.isSafeInteger(entry.amount)&&entry.amount===-original.amount&&entry.description===original.description&&
    typeof entry.reason==='string'&&entry.reason.trim().length>=2&&entry.reason.trim().length<=240&&
    Number.isFinite(Date.parse(original.created))&&Number.isFinite(Date.parse(entry.created))&&Date.parse(entry.created)>=Date.parse(original.created);
}
