import {serviceArtKeys} from '../shared/services-reference.ts';
import type {VehicleBody} from '../shared/visual-reference.ts';
import {catalogFamilies,displayFamily,type ItemIdentity} from '../shared/catalog.ts';
import { itemIllustrationCandidates, selectIllustration, vehicleIllustrationCandidates } from '../shared/illustration-selection.ts';

// Only independently reviewed transparent PNGs may be rendered. The old
// WebP files and untouched 2K exports remain on disk for provenance/QA but
// are never a visual fallback in the V5 interface.
type Variant={file:string;width:number;height:number};
const files=import.meta.glob('./assets/illustrations/png/*.png',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const indexModules=import.meta.glob('./assets/illustrations/png/index.json',{eager:true,import:'default'}) as Record<string,Record<string,Variant[]>>;
const index=Object.values(indexModules)[0]??{};
const responsive=Object.fromEntries(Object.entries(index).flatMap(([name,variants])=>{
 const urls=variants.map(v=>({...v,url:files['./assets/illustrations/png/'+v.file]})).filter(v=>!!v.url).sort((a,b)=>a.width-b.width);
 return urls.length?[[name,urls] as const]:[];
}));
const sources=Object.fromEntries(Object.entries(responsive).map(([name,variants])=>[name,(variants.find(v=>v.width===256)??variants.at(-1)!).url]));
const urlsToVariants=new Map(Object.entries(sources).map(([name,url])=>[url,responsive[name]]));
/** A documentary visual group may lack approved alpha artwork. UI can distinguish this from exact imagery. */
export const hasIllustration=(name:string):boolean=>Object.hasOwn(sources,name)&&!!sources[name];

type ArtProps={name:string;fallback?:string;className?:string;width?:number;height?:number;sizes?:string};
function Artwork({names,className='',width=56,height=40,sizes,title='Ilustração de referência'}:{names:string[];className?:string;width?:number;height?:number;sizes?:string;title?:string}){
 const src=selectIllustration(sources,names);
 if(!src)return null;
 const variants=urlsToVariants.get(src);
 return <img className={'illustration '+className} src={src}
   srcSet={variants?.map(v=>v.url+' '+v.width+'w').join(', ')} sizes={sizes??String(width)+'px'}
   alt="" aria-hidden="true" title={title} width={width} height={height} decoding="async" loading="lazy" draggable={false}/>;
}
export function Illustration({name,fallback,className,width,height,sizes}:ArtProps){
 return <Artwork names={fallback?[name,fallback]:[name]} className={className} width={width} height={height} sizes={sizes}/>;
}
export function VehicleArt({model,color,stateFallback,bodyType,visualAsset,className='',width=58,height=42,sizes}:{model:string;color?:string;stateFallback?:string;bodyType?:VehicleBody;visualAsset?:string;className?:string;width?:number;height?:number;sizes?:string}){
 // A registered body without approved PNG must not display a different
 // vehicle type or disguise a status icon as that vehicle. An unknown body
 // may still display an explicitly contextual state icon.
 const fallback=bodyType&&bodyType!=='other'?undefined:stateFallback;
 return <Artwork names={vehicleIllustrationCandidates(model,color,fallback,bodyType,visualAsset)} className={className} width={width} height={height} sizes={sizes}/>;
}
export function ItemArt({kind,name='',identity,showLabel=false,compactLabel=false,serviceIllustration}:{kind:'part'|'service';name?:string;identity?:ItemIdentity;showLabel?:boolean;compactLabel?:boolean;serviceIllustration?:string}){
 const photoKey=identity?.referenceId&&identity.manufacturerEvidence&&identity.image?.authorization==='owner-authorized'&&identity.image.assetKey.startsWith('sku-photo-')?identity.image.assetKey:undefined;
 const hasPhoto=!!photoKey&&!!selectIllustration(sources,[photoKey]);
 const family=identity?.family;
 // Unknown/unsupported family must not fall through to a different named article.
 const candidates=kind==='service'&&serviceIllustration&&serviceArtKeys.has(serviceIllustration)?[serviceIllustration,'service-generic']:family
  ? (kind==='part'&&Object.hasOwn(catalogFamilies,family)?[family,'part-generic']:kind==='part'?['part-generic']:['service-generic'])
  : itemIllustrationCandidates(kind,name);
 const names=hasPhoto?[photoKey!]:candidates;
 const exists=!!selectIllustration(sources,names);
 const title=hasPhoto?'Foto autorizada do SKU':exists?'Ilustração genérica da família':'Sem foto específica do SKU';
 if(!showLabel)return <Artwork names={names} className="item-illustration" width={48} height={48} title={title}/>;
 return <span className="catalog-art">
   <Artwork names={names} className="item-illustration" width={48} height={48} title={title}/>
   {kind==='part'&&<small>{compactLabel?(hasPhoto?'Foto do SKU':exists?'Ilustração genérica':'Sem foto do SKU'):title}{family&&!hasPhoto&&!compactLabel?' · '+displayFamily(family):''}</small>}
 </span>;
}
