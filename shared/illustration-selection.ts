import type {VehicleBody} from './visual-reference.ts';
import type { Stage } from './domain.ts';

const normalize=(text:string)=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[-_]+/g,' ').replace(/\s+/g,' ').trim();
const uniq=(values:(string|undefined)[])=>[...new Set(values.filter((v):v is string=>!!v))];

/** Only descriptors explicitly in the catalogue or vehicle record are evidence. */
export function vehicleIllustrationCandidates(_model:string,color?:string,stateFallback?:string,bodyType?:VehicleBody,approvedVisualAsset?:string):string[]{
 // A model/display name is not an explicit body-type field; never infer from it.
 const c=normalize(color??'');
 const body=bodyType==='other'?undefined:bodyType;
 const variant=body==='hatch'&&/^(vermelho|vermelha|red)$/.test(c)?'vehicle-hatch-red':
   body==='suv'&&/^(verde petroleo|azul petroleo|turquesa|teal)$/.test(c)?'vehicle-suv-teal':undefined;
 return uniq([approvedVisualAsset,variant,body?'vehicle-body-'+body:undefined,body?'vehicle-'+body:undefined,'vehicle-generic',stateFallback]);
}
export function yardStateIllustration(stage:Stage,shortage=false,pendingAdditional=false):string|undefined{
 if(shortage)return 'waiting-parts';
 if(pendingAdditional)return 'estimate';
 switch(stage){
  case 'intake':return 'inspection';
  case 'waiting':case 'refused':return 'estimate';
  case 'approved':return 'approved-estimate';
  case 'working':return 'service-generic';
  case 'ready':case 'delivered':return 'delivery-keys';
  default:return undefined;
 }
}

/** Match explicit item descriptions. A generic illustration is safer than the wrong part. */
export function itemIllustrationCandidates(kind:'part'|'service',name:string):string[]{
 const t=normalize(name);
 let specific:string|undefined;
 if(kind==='part'){
   if(/\b(tampa|sensor|mangueira|cabo|suporte)\b.*\breservatorio\b/.test(t))specific=undefined;
   else if(/\b(reservatorio)\b.*\b(freio|freios)\b/.test(t))specific='brake-fluid-reservoir';
   else if(/\b(reservatorio)\b.*\b(arrefecimento|radiador|expansao)\b/.test(t))specific='coolant-reservoir';
   else if(/\b(modulo)\b.*\bbateria\b.*\b(hibrida|hibrido|alta tensao)\b/.test(t))specific='hybrid-battery-module';
   else if(/\b(inversor de tracao|inversor do motor eletrico)\b/.test(t))specific='ev-inverter';
   else if(/\b(modulo|conjunto)\b.*\b(tracao eletrica|motor de tracao eletrico)\b/.test(t))specific='ev-drive-module';
   else if(/\bcompressor eletrico\b.*\bar condicionado\b/.test(t))specific='ev-ac-compressor';
   else if(/\bcaixa de direcao\b/.test(t)&&!/\b(reparo|coifa|mangueira|terminal|sensor)\b/.test(t))specific='steering-rack';
   else if(/\b(junta homocinetica externa|homocinetica externa|junta lado roda)\b/.test(t)&&!/\b(coifa|abracadeira|graxa)\b/.test(t))specific='cv-joint-outer';
   else if(/\b(tulipa|trizeta|junta homocinetica interna)\b/.test(t)&&!/\b(coifa|abracadeira|graxa)\b/.test(t))specific='cv-joint-inner';
   else if(/\b(semieixo completo|semieixo)\b/.test(t)&&!/\b(coifa|junta|parafuso|rolamento)\b/.test(t))specific='drive-shaft';
   else if(/\b(pinca de freio)\b/.test(t)&&!/\b(reparo|pistao|suporte|pino|guia|parafuso)\b/.test(t))specific='brake-caliper';
   else if(/\b(flexivel de freio|mangueira de freio)\b/.test(t))specific='brake-hose';
   else if(/\b(servo freio|hidrovacuo)\b/.test(t)&&!/\b(mangueira|valvula|reparo)\b/.test(t))specific='brake-booster';
   else if(/\b(sensor maf|sensor de massa de ar)\b/.test(t)&&!/\b(conector|chicote|cabo)\b/.test(t))specific='maf-sensor';
   else if(/\b(corpo de borboleta|tbi)\b/.test(t)&&!/\b(junta|sensor|reparo|conector)\b/.test(t))specific='throttle-body';
   else if(/\b(bico injetor|injetor de combustivel)\b/.test(t)&&!/\b(anel|reparo|flauta|chicote|conector)\b/.test(t))specific='fuel-injector';
   else if(/\b(flauta de combustivel|flauta de injetores)\b/.test(t)&&!/\b(sensor|reparo|valvula)\b/.test(t))specific='fuel-rail';
   else if(/\b(sensor de rotacao|sensor ckp)\b/.test(t)&&!/\b(conector|chicote|cabo)\b/.test(t))specific='crankshaft-position-sensor';
   else if(/\b(lampada[s]? h4|lampada de farol h4)\b/.test(t))specific='h4-bulb';
   else if(/\b(barra axial|terminal axial)\b/.test(t)&&!/\b(coifa|kit de reparo)\b/.test(t))specific='axial-tie-rod';
   else if(/\b(pivo de suspensao|pivo da bandeja|pivo)\b/.test(t)&&!/\b(coifa|reparo|parafuso)\b/.test(t))specific='ball-joint';
   else if(/\bbieleta\b/.test(t)&&!/\b(coifa|reparo|bucha)\b/.test(t))specific='stabilizer-link';
   else if(/\bterminal de direcao\b/.test(t)&&!/\b(coifa|reparo)\b/.test(t))specific='tie-rod-end';
   else if(/\bbandeja de suspensao\b/.test(t)&&!/\b(bucha|pivo|parafuso|reparo)\b/.test(t))specific='control-arm';
   else if(/\bcilindro mestre de freio\b/.test(t)&&!/\b(reparo|reservatorio)\b/.test(t))specific='brake-master-cylinder';
   else if(/\bcilindro de roda\b/.test(t)&&!/\b(reparo|coifa)\b/.test(t))specific='wheel-cylinder';
   else if(/\b(cabo[s]? de ignicao|cabo[s]? de vela)\b/.test(t))specific='ignition-cables';
   else if(/\b(sensor map|sensor de pressao absoluta)\b/.test(t)&&!/\b(conector|chicote|cabo)\b/.test(t))specific='map-sensor';
   else if(/\bkit (de )?embreagem\b/.test(t))specific='clutch-kit';
   else if(/\b(bobina de ignicao|bobinas de ignicao)\b/.test(t)&&!/\b(cabo|conector|suporte|chicote)\b/.test(t))specific='ignition-coil';
   else if(/\b(rele automotivo|rele de partida|rele auxiliar)\b/.test(t)&&!/\b(suporte|caixa|soquete)\b/.test(t))specific='automotive-relay';
   else if(/\b(fusivel de lamina|fusiveis de lamina)\b/.test(t)&&!/\b(caixa|suporte|porta|extrator)\b/.test(t))specific='blade-fuses';
   else if(/\b(filtro secador|reservatorio secador)\b/.test(t))specific='receiver-drier';
   else if(/\b(compressor)\b.*\bar condicionado\b/.test(t))specific='ac-compressor';
   else if(/\b(condensador)\b.*\bar condicionado\b/.test(t))specific='ac-condenser';
   else if(/\b(radiador do ar quente|radiador do aquecedor|colmeia do ar quente)\b/.test(t))specific='heater-core';
   else if(/\b(mangueira)\b.*\b(radiador|arrefecimento)\b/.test(t))specific='coolant-hose';
   else if(/\b(ventoinha|eletroventilador)\b.*\b(radiador|arrefecimento)\b/.test(t))specific='radiator-fan';
   else if(/\b(filtro)\b.*\b(cabine|ar condicionado|habitaculo)\b/.test(t))specific='cabin-filter';
   else if(/\bfiltro (de )?oleo\b/.test(t))specific='oil-filter';
   else if(/\bfiltro (de )?(combustivel|gasolina|diesel)\b/.test(t))specific='fuel-filter';
   else if(/\bfiltro (de )?ar\b/.test(t))specific='air-filter';
   else if(/\b(pastilha[s]? de freio[s]?|jogo de pastilha[s]?)\b/.test(t))specific='brake-pads';
   else if(/\b(disco[s]? de freio[s]?|rotor[s]? de freio[s]?)\b/.test(t))specific='brake-rotor';
   else if(/\btambor(es)? de freio[s]?\b/.test(t))specific='brake-drum';
   else if(/\bsapata[s]? de freio[s]?\b/.test(t))specific='brake-shoes';
   else if(/\bvela[s]? de ignicao\b/.test(t))specific='spark-plugs';
   else if(/\bbateria\b/.test(t)&&!/\b(bateria de chave|pilha|celular|terminal|cabo|suporte|carregador|alta tensao|tracao|hibrido|hibrida)\b/.test(t))specific='battery';
   else if(/\b(coxim)\b.*\b(amortecedor|suspensao)\b/.test(t))specific='strut-top-mount';
   else if(/\b(bucha)\b.*\b(suspensao|bandeja)\b/.test(t))specific='suspension-bushing';
   else if(/\b(mola helicoidal|mola de suspensao|mola da suspensao)\b/.test(t))specific='coil-spring';
   else if(/\b(conjunto)\b.*\bmcpherson\b/.test(t))specific='macpherson-assembly';
   else if(/\b(coluna de suspensao|strut)\b/.test(t))specific='suspension-strut';
   else if(/\b(amortecedor|amortecedores)\b/.test(t))specific='shock-absorber';
   else if(/\bkit\b.*\bcorreia dentada\b/.test(t))specific='timing-belt-kit';
   else if(/\b(correia de acessorios|correia auxiliar|correia poly v)\b/.test(t))specific='accessory-belt';
   else if(/\balternador\b/.test(t)&&!/\b(polia|correia|regulador|rolamento|escova|tampa|conector|cabo|reparo)\b/.test(t))specific='alternator';
   else if(/\b(motor de partida|arranque)\b/.test(t)&&!/\b(escova|solenoide|reparo|cabo)\b/.test(t))specific='starter';
   else if(/\b(modulo|conjunto)\b.*\bbomba (de )?combustivel\b/.test(t))specific='fuel-pump-module';
   else if(/\bjunta (do |de )?cabecote\b/.test(t))specific='head-gasket';
   else if(/\b(pistao|pistoes)\b/.test(t)&&!/\b(anel|pino|biela)\b/.test(t))specific='piston';
   else if(/\btensor (da |de )?correia\b/.test(t))specific='belt-tensioner';
   else if(/\bcatalisador\b/.test(t)&&!/\b(sensor|sonda|tampa|suporte)\b/.test(t))specific='catalytic-converter';
   else if(/\bsilencioso\b/.test(t)&&!/\b(suporte|abracadeira|borracha)\b/.test(t))specific='muffler';
   else if(/\bbomba (de )?agua\b/.test(t))specific='water-pump';
   else if(/\b(valvula termostatica|termostato)\b/.test(t))specific='thermostat';
   else if(/\b(radiador)\b/.test(t)&&!/\b(aditivo|fluido|liquido|mangueira|tampa|reservatorio|suporte)\b/.test(t))specific='radiator';
   else if(/\b(palheta[s]? (do |de )?limpador|palheta[s]? (do |de )?para brisa[s]?)\b/.test(t))specific='wiper-blades';
   else if(/\blampada[s]? (de |do )?farol\b/.test(t))specific='headlight-bulbs';
   else if(/\b(sonda lambda|sensor de oxigenio)\b/.test(t))specific='oxygen-sensor';
   else if(/\bcubo (de |da )?roda\b.*\bcom rolamento\b/.test(t)&&!/\b(kit de reparo|parafuso|tampa|sensor)\b/.test(t))specific='wheel-hub-bearing';
   else if(/\b(roda[s]?)\b/.test(t)&&!/\b(pneu[s]?|parafuso|rolamento|tampa|cubo|calota)\b/.test(t))specific='wheel';
   else if(/\b(fluido de transmissao|oleo (de )?(cambio|transmissao)|atf)\b/.test(t))specific='transmission-fluid';
   else if(/\b(fluido de freio[s]?|liquido de freio[s]?)\b/.test(t)&&!/\breservatorio\b/.test(t))specific='brake-fluid-bottle';
   else if(/\b(aditivo (do |de |para )?radiador|liquido de arrefecimento|fluido de arrefecimento)\b/.test(t)&&!/\breservatorio\b/.test(t))specific='coolant-bottle';
   else if(/\b(liquido (do |de )?lavador|fluido (do |de )?lavador|liquido (para |de )?para brisa[s]?)\b/.test(t)&&!/\breservatorio\b/.test(t))specific='windshield-washer';
   else if(/\b(oleo (de |do )?motor|oleo [0-9]{1,2}w ?[0-9]{1,2})\b/.test(t)&&!/\b(filtro|transmissao|cambio|hidraulico)\b/.test(t))specific='engine-oil';
 } else {
   if(/\b(polimento|polimento automotivo)\b/.test(t))specific='polishing';
   else if(/\b(funilaria|reparo de carroceria)\b/.test(t))specific='bodywork';
   else if(/\b(manutencao|revisao|diagnostico)\b.*\b(veiculo eletrico|veiculo hibrido|sistema de alta tensao)\b/.test(t))specific='ev-service';
   else if(/\b(diagnostico|scanner)\b/.test(t))specific='diagnostics';
   else if(/\btroca (de )?oleo\b/.test(t)&&!/\b(transmissao|cambio)\b/.test(t))specific='oil-change';
   else if(/\balinhamento\b/.test(t))specific='alignment';
   else if(/\b(freio[s]?|frenagem)\b/.test(t))specific='brakes';
   else if(/\bar condicionado\b/.test(t))specific='air-conditioning';
   else if(/\b(eletrica|eletrico)\b/.test(t))specific='electrical';
   else if(/\b(revisao preventiva|manutencao preventiva)\b/.test(t))specific='maintenance';
 }
 return uniq([specific,kind==='part'?'part-generic':'service-generic']);
}
export function selectIllustration(sources:Record<string,string>,names:readonly string[]):string|undefined{
 for(const name of names){if(Object.hasOwn(sources,name)&&sources[name])return sources[name];}
 return undefined;
}

