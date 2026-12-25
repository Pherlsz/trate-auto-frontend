export type PrintMode='quote'|'order'|'payment';
let activeCleanup:(()=>void)|undefined;
/** Print only the explicitly selected document. Always clear the mode on
 * cancellation/close or an error; no automatic print or file download. */
export function printDocument(mode:PrintMode){
 activeCleanup?.();
 document.body.dataset.print=mode;
 const clear=()=>{
  if(document.body.dataset.print===mode)delete document.body.dataset.print;
  window.removeEventListener('afterprint',clear);
  if(activeCleanup===clear)activeCleanup=undefined;
 };
 activeCleanup=clear;
 window.addEventListener('afterprint',clear,{once:true});
 try{window.print();}catch(error){clear();throw error;}
}
export function clearPrintDocument(mode:PrintMode){
 if(document.body.dataset.print===mode)activeCleanup?.();
}
