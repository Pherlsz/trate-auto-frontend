/** Accent-insensitive text for Brazilian workplace search. Keep matching/ranking at each call site. */
export const normalizeSearchText=(text:string)=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('pt-BR').trim();

export const matchSearchText=(q:string,...texts:string[])=>normalizeSearchText(texts.join(' ')).includes(normalizeSearchText(q));
export const searchWords=(value:string)=>value.trim().split(/\s+/).filter(Boolean);
