/** Local photo validation before attachment. The server remains authoritative
 * for format signatures, animation, byte/pixel limits and sanitization. */
const PHOTO_TYPES=new Set(['image/jpeg','image/png','image/webp']);
const MAX_PHOTO_BYTES=4*1024*1024;
const MAX_PHOTO_PIXELS=24_000_000;
function checkFile(file:File){
 if(!PHOTO_TYPES.has(file.type)||!file.size||file.size>MAX_PHOTO_BYTES)
   throw new Error('Use JPEG, PNG ou WebP até 4 MB por foto.');
}
export async function validatePhoto(file:File){
 checkFile(file);
 const url=URL.createObjectURL(file), image=new Image();
 let timeout:number|undefined;
 try{
   const deadline=new Promise<never>((_,reject)=>{timeout=window.setTimeout(()=>reject(new Error('Não foi possível conferir a foto. Tente outro arquivo.')),8000);});
  const loaded=new Promise<void>((resolve,reject)=>{
     image.onload=()=>resolve();
     image.onerror=()=>reject(new Error('Não foi possível abrir a foto. Confira o arquivo.'));
     image.src=url;
   });
   await Promise.race([loaded,deadline]);
   const {naturalWidth:width,naturalHeight:height}=image;
   if(!width||!height)throw new Error('Foto inválida. Confira o arquivo.');
   if(width*height>MAX_PHOTO_PIXELS)throw new Error('A foto excede 24 MP. Reduza a resolução antes de anexar.');
   // Decode only after the metadata dimensions pass. This catches corrupt
   // image data; the temporary Image is never inserted into the DOM.
   if(typeof image.decode==='function'){
     await Promise.race([image.decode().catch(()=>{throw new Error('Não foi possível decodificar a foto. Confira o arquivo.');}),deadline]);
   }
 }finally{
   if(timeout!==undefined)window.clearTimeout(timeout);
   image.onload=null;image.onerror=null;image.removeAttribute('src');URL.revokeObjectURL(url);
 }
}
export function asPhoto(file:File){
 checkFile(file);
 return new Promise<string>((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(String(reader.result));
   reader.onerror=()=>reject(new Error('Falha ao ler foto.'));
   reader.readAsDataURL(file);
 });
}
