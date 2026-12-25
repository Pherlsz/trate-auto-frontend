/** A template stores only catalogue identities and quantities, never a price,
 * customer, authorisation, discount, compatibility assertion or stock reservation. */
export type QuoteTemplateLine={itemId:string;qty:number};
export type QuoteTemplate={id:string;name:string;lines:QuoteTemplateLine[];revision:number;active:boolean;updatedAt:string;byId:string};

/** Applying a template never overwrites an existing draft line or its custom price. */
export function templateAdditions(lines:QuoteTemplateLine[],existingIds:Set<string>,availableIds:Set<string>,currentCount:number){
 const missing=lines.filter(l=>!availableIds.has(l.itemId));
 const duplicate=lines.filter(l=>existingIds.has(l.itemId));
 const add=lines.filter(l=>availableIds.has(l.itemId)&&!existingIds.has(l.itemId));
 if(currentCount+add.length>50)return {add:[],missing,duplicate,limitExceeded:true};
 return {add,missing,duplicate,limitExceeded:false};
}
