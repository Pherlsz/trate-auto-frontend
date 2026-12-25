/** Manufacturer identity and fitment evidence are independent of shop stock and price. */
export type CatalogEvidence = { sourceUrl:string; checkedAt:string; title:string };
export type CatalogFitment = {
  make:string; model:string; years?:{from:number;to?:number};
  engine?:string; variant?:string; productionPeriod?:string; evidence:CatalogEvidence;
  /** Structured documentary filters, curated from the cited manufacturer row. Never inferred from free text. */
  verification?:CatalogVerification;
};
export type CatalogVerification = {engine:string;variants?:string[];productionFrom:string;productionTo?:string};
export type CatalogCrossReference = {kind:'predecessor'|'oe';brand:string;code:string;evidence:CatalogEvidence};
export type CatalogPhoto = { assetKey:string; evidence:CatalogEvidence; authorization:'owner-authorized' };
export type CatalogProduct = {
  id:string; family:string; brand:string; manufacturerCode:string; name:string;
  catalogSku?:string; manufacturerEvidence:CatalogEvidence; fitments:CatalogFitment[]; image?:CatalogPhoto; crossReferences?:CatalogCrossReference[];
};
export type CatalogReference = {status:'available'|'missing'|'invalid';products:CatalogProduct[]};
/** Shop item metadata. A source-backed identity snapshot is supplied only by the server. */
export type ItemIdentity = {
  family?:string; brand?:string; manufacturerCode?:string; localSku?:string;
  referenceId?:string; catalogSku?:string; manufacturerEvidence?:CatalogEvidence;
  fitments?:CatalogFitment[]; image?:CatalogPhoto; applicationNote?:string; crossReferences?:CatalogCrossReference[];
};
export type SupplierQuote = {
  supplier:string; supplierSku?:string; priceCents?:number; quotedAt?:string; reference?:string;
};
export type LineIdentity = { brand?:string;manufacturerCode?:string;localSku?:string;catalogSku?:string;referenceId?:string };

export const catalogFamilies:Record<string,string>={
 'oil-filter':'Filtro de óleo','air-filter':'Filtro de ar','cabin-filter':'Filtro de cabine','fuel-filter':'Filtro de combustível',
 'engine-oil':'Óleo do motor','brake-pads':'Pastilhas de freio','brake-rotor':'Discos de freio','battery':'Bateria',
 'spark-plugs':'Velas de ignição','suspension-strut':'Suspensão/amortecedor','timing-belt-kit':'Kit correia dentada','radiator':'Radiador',
 'alternator':'Alternador','starter':'Motor de partida','water-pump':'Bomba de água','thermostat':'Válvula termostática',
 'accessory-belt':'Correia de acessórios','wiper-blades':'Palhetas','headlight-bulbs':'Lâmpadas do farol','coolant-reservoir':'Reservatório de arrefecimento',
 'brake-fluid-reservoir':'Reservatório de fluido de freio','oxygen-sensor':'Sensor de oxigênio','coolant-bottle':'Líquido de arrefecimento',
 'brake-fluid-bottle':'Fluido de freio','windshield-washer':'Líquido do lavador','transmission-fluid':'Fluido de transmissão','wheel':'Roda','wheel-hub-bearing':'Cubo de roda com rolamento',
 'ignition-coil':'Bobina de ignição','ignition-cables':'Cabos de ignição','map-sensor':'Sensor MAP','shock-absorber':'Amortecedor','axial-tie-rod':'Barra axial','ball-joint':'Pivô','stabilizer-link':'Bieleta','tie-rod-end':'Terminal de direção','control-arm':'Bandeja de suspensão','brake-master-cylinder':'Cilindro mestre de freio','wheel-cylinder':'Cilindro de roda','brake-shoes':'Sapatas de freio','muffler':'Silencioso','head-gasket':'Junta do cabeçote','piston':'Pistão','belt-tensioner':'Tensor de correia','fuel-pump-module':'Módulo da bomba de combustível','catalytic-converter':'Catalisador','coolant-hose':'Mangueira do arrefecimento','radiator-fan':'Ventoinha do radiador','ac-compressor':'Compressor do ar condicionado','ac-condenser':'Condensador do ar condicionado','receiver-drier':'Filtro secador','heater-core':'Radiador do ar quente','coil-spring':'Mola helicoidal','strut-top-mount':'Coxim do amortecedor','suspension-bushing':'Bucha de suspensão','macpherson-assembly':'Conjunto McPherson','brake-drum':'Tambor de freio','steering-rack':'Caixa de direção','clutch-kit':'Kit de embreagem','automotive-relay':'Relé automotivo','blade-fuses':'Fusíveis de lâmina','ev-ac-compressor':'Compressor elétrico do ar condicionado','ev-inverter':'Inversor de tração','ev-drive-module':'Módulo de tração elétrica','hybrid-battery-module':'Módulo de bateria de alta tensão híbrida'
};
export const displayFamily=(family?:string)=>family ? (catalogFamilies[family]??family.replaceAll('-',' ')) : 'Família não informada';
export const identityKey=(text?:string)=>text?.normalize('NFKC').trim().toUpperCase().replace(/\s+/g,'')??'';
export function catalogSearchTerms(identity?:ItemIdentity):string[]{
 if(!identity)return [];
 return [identity.brand,identity.manufacturerCode,identity.localSku,identity.catalogSku,identity.family,displayFamily(identity.family),identity.referenceId,...(identity.crossReferences??[]).map(r=>r.code)].filter((v):v is string=>!!v);
}
export function referenceSearchTerms(product:CatalogProduct):string[]{
 return [product.name,product.brand,product.manufacturerCode,product.catalogSku??'',product.family,displayFamily(product.family),...(product.crossReferences??[]).map(r=>r.code),
   ...product.fitments.map(f=>[f.make,f.model,f.engine??'',f.variant??'',f.productionPeriod??'',String(f.years?.from??''),String(f.years?.to??'')].join(' '))];
}
export const fitmentPeriod=(f:CatalogFitment)=>f.productionPeriod??(f.years?(f.years.to===undefined?'Desde '+f.years.from:f.years.from===f.years.to?String(f.years.from):f.years.from+'–'+f.years.to):'Período não informado');
/** Preserve only unambiguous identity text in versioned quotes, never purchase evidence/offers. */
export function snapshotLineIdentity(identity?:ItemIdentity):LineIdentity|undefined{
 if(!identity)return undefined;
 const {brand,manufacturerCode,localSku,catalogSku,referenceId}=identity;
 return brand||manufacturerCode||localSku||catalogSku||referenceId?{brand,manufacturerCode,localSku,catalogSku,referenceId}:undefined;
}

