import {type Item} from '../../shared/domain.ts';
import {catalogSearchTerms,referenceSearchTerms,identityKey,type CatalogProduct} from '../../shared/catalog.ts';
import {matchSearchText as match,searchWords as words} from './search-text';
export function matchesLocalItem(query:string,item:Item){
 const terms=catalogSearchTerms(item.catalog),normalized=identityKey(query);
 const texts=[item.name,item.id.slice(0,8).toUpperCase(),item.kind==='part'?'peça':'serviço',item.serviceReference?.categoryLabel??'',item.serviceReference?.description??'',item.kind==='part'?item.storageLocation??'':'',...terms];
 return words(query).every(word=>match(word,...texts)) ||
   (!!normalized&&[item.catalog?.manufacturerCode,item.catalog?.localSku,item.catalog?.catalogSku,...(item.catalog?.crossReferences??[]).map(r=>r.code)].some(code=>identityKey(code).includes(normalized)));
}
export function codeRank(query:string,values:(string|undefined)[],related:string[]=[]){
 const key=identityKey(query);if(!key)return 0;
 if(values.some(value=>identityKey(value)===key))return 100;
 if(related.some(value=>identityKey(value)===key))return 80;
 if(values.some(value=>identityKey(value).startsWith(key)))return 60;
 return 0;
}
export function matchesReference(query:string,product:CatalogProduct){
 const n=identityKey(query);
 return words(query).every(word=>match(word,...referenceSearchTerms(product))) || (!!n&&[product.manufacturerCode,product.catalogSku,...(product.crossReferences??[]).map(r=>r.code)].some(code=>identityKey(code).includes(n)));
}
