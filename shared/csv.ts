/** CSV is a separate output context: never treat user-provided strings as formulas. */
export type CsvCell=string|number|{cents:number};
export function encodeCsv(rows:readonly (readonly CsvCell[])[]){
 const cell=(value:CsvCell)=>{
  let text:string;
  if(typeof value==='object'){
   if(!Number.isSafeInteger(value.cents))throw new Error('Valor inválido.');
   const cents=BigInt(value.cents);
   const absolute=cents<0n?-cents:cents;
   text=(cents<0n?'-':'')+String(absolute/100n)+','+String(absolute%100n).padStart(2,'0');
  }else if(typeof value==='number'){
   if(!Number.isFinite(value))throw new Error('Valor inválido.');
   text=String(value);
  }else{
   text=value;
   // Spreadsheet programs may ignore leading whitespace/formatting characters.
   if(/^[\s\u0000-\u001f\u007f-\u009f\u200b\u202a-\u202e\u2066-\u2069\ufeff]*[=+@-]/u.test(text)||/^[\t\r\n]/.test(text))text="'"+text;
  }
  return '"'+text.replaceAll('"','""')+'"';
 };
 return '\ufeff'+rows.map(row=>row.map(cell).join(';')).join('\r\n');
}
