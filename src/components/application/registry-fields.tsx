import {useState} from 'react';
import type {Client,Vehicle} from '../../../shared/domain.ts';
import {plateStyleGroups,plateStyleLabels,plateStyleMatches,type PlateStyle} from '../../../shared/plates.ts';
import {vehicleBodies,bodyLabels,approvedGroupsForFamily,type VehicleBody} from '../../../shared/visual-reference.ts';
import {normalizedPhone,prettyPhone,plainPlate,sameName} from '@/lib/registry-search';
import {Button} from '@/components/ui/button';
import {ChoiceSelect} from '@/components/ui/choice-select';
import {SearchSelect} from '@/components/ui/search-select';
import {VehicleArt,hasIllustration} from '@/illustrations';
import {Plate,useFlow} from '@/ui';

export function Contact({ client, onExisting }: { client?: Client; onExisting?:(id:string)=>void }) {
  const {s}=useFlow();
  const [name,setName]=useState(client?.name??'');
  const [phone,setPhone]=useState(client?prettyPhone(client.phone):'');
  const matches=normalizedPhone(phone).length>=10?s.clients.filter(c=>c.id!==client?.id&&c.phone===normalizedPhone(phone)):[];
  const duplicate=matches.some(c=>sameName(c.name,name));
  return (
    <div className="grid">
      <label>
        Nome do cliente
        <input required minLength={2} maxLength={100} name="name" value={name} onChange={e=>setName(e.target.value)} autoComplete="name" />
      </label>
      <label>
        Telefone com DDD
        <input
          type="tel"
          required
          maxLength={25}
          placeholder="(00) 00000-0000"
          name="phone"
          value={phone}
          onChange={e=>setPhone(e.target.value)}
          autoComplete="tel-national"
        />
      </label>
      {!!matches.length&&<div className="crm-contact-match" role="status">
        <b>{duplicate?'Cliente com nome e telefone já cadastrado':'Este telefone consta em outros cadastros'}</b>
        <small>{duplicate?'Use o cadastro existente para manter o histórico.':'Confirme se é a mesma pessoa. Telefones podem ser compartilhados.'}</small>
        {matches.map(c=><div className="between" key={c.id}><span>{c.name}</span>{onExisting&&<Button variant="outline" type="button" onClick={()=>onExisting(c.id)}>Usar cliente</Button>}</div>)}
      </div>}
    </div>
  );
}
export function contactData(d: Record<string, string>) {
  const phone = normalizedPhone(d.phone);
  if (!/^\d{10,11}$/.test(phone)) throw new Error('Informe o telefone com DDD e 10 ou 11 dígitos.');
  return { name: d.name, phone };
}
export function VehicleFields({ vehicle,initialPlate='',onExistingVehicle,onDraftChange }: { vehicle?: Vehicle;initialPlate?:string;onExistingVehicle?:(id:string)=>void;onDraftChange?:()=>void }) {
  const {s}=useFlow();
  const visuals=s.visualReference;
  const families=visuals?.status==='available'?visuals.vehicleFamilies??[]:[];
  const [plate,setPlate]=useState(vehicle?.plate??initialPlate);
  const [plateStyle,setPlateStyle]=useState<PlateStyle|''>(vehicle?.plateStyle??'');
  const duplicateCar=s.vehicles.find(v=>v.id!==vehicle?.id&&v.plate===plainPlate(plate));
  const ownerOf=(id:string)=>s.clients.find(c=>c.id===id);
  const [familyKey,setFamilyKey]=useState(vehicle?.vehicleFamilyKey??'');
  const [model,setModel]=useState(vehicle?.model??'');
  const [group,setGroup]=useState(vehicle?.visualGroupId??'');
  const [body,setBody]=useState<VehicleBody|''>(vehicle?.bodyType??'');
  const [visualOpen,setVisualOpen]=useState(!!(vehicle?.bodyType||vehicle?.visualGroupId||vehicle?.vehicleFamilyKey));
  const selected=families.find(f=>f.key===familyKey);
  const groups=approvedGroupsForFamily(selected,visuals);
  const previewGroup=groups.find(g=>g.id===group);
  const specificArt=!!previewGroup&&hasIllustration(previewGroup.assetKey);
  const bodyArt=!!body&&body!=='other'&&['vehicle-body-'+body,'vehicle-'+body].some(hasIllustration);
  const previewLabel=specificArt?previewGroup!.label:bodyArt?(previewGroup?'Ilustração genérica de carroceria (arte do grupo indisponível)':bodyLabels[body as VehicleBody]):undefined;
  const fleetPriority=['Volkswagen|Gol','Fiat|Uno','Fiat|Palio','Fiat|Strada','Volkswagen|Fusca','Chevrolet|Onix','Chevrolet|Corsa','Chevrolet|Celta','Volkswagen|Fox','Ford|Fiesta','Volkswagen|Saveiro','Ford|Ka','Fiat|Siena','Hyundai|HB20','Volkswagen|Voyage'];
  const popular=fleetPriority.map(key=>families.find(f=>f.key===key)).filter(f=>f!==undefined);
  const others=families.filter(f=>!fleetPriority.includes(f.key));
  const brands=[...new Set(others.map(f=>f.brand))];
  return (
    <>
      <div className="grid">
        <label>
          Placa
          <input
            name="plate"
            required
            value={plate}
            onChange={e=>setPlate(plainPlate(e.target.value))}
            autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off"
            placeholder="ABC1D23"
            pattern="[A-Za-z]{3}[0-9][A-Za-z0-9][0-9]{2}"
            maxLength={8}
          />
        </label>
        <label>
          Ano
          <input
            type="number"
            required
            name="year"
            min="1900"
            max={new Date().getFullYear() + 2}
            defaultValue={vehicle?.year}
          />
        </label>
      </div>
      {duplicateCar&&<div className="crm-alert" role="alert"><b>Placa já cadastrada</b><span>{duplicateCar.model} · {ownerOf(duplicateCar.clientId)?.name}. Localize o veículo existente para preservar o vínculo e o histórico.</span>{onExistingVehicle&&<Button variant="outline" type="button" onClick={()=>onExistingVehicle(duplicateCar.id)}>Usar veículo cadastrado</Button>}</div>}
      {!!families.length?<SearchSelect label="Família do catálogo (opcional)" name="vehicleFamilyKey" value={selected?.key??''} onValueChange={value=>{
          onDraftChange?.();const chosen=families.find(f=>f.key===value);
          setFamilyKey(chosen?.key??'');setGroup('');
          if(chosen){setModel(chosen.brand+' '+chosen.model);setVisualOpen(true);}
        }} placeholder="Buscar marca ou modelo" options={[
          {value:'',label:'Cadastro manual'},
          ...popular.map(f=>({value:f.key,label:f.brand+' '+f.model,group:'Mais comuns na frota brasileira'})),
          ...brands.flatMap(brand=>others.filter(f=>f.brand===brand).map(f=>({value:f.key,label:f.brand+' '+f.model,group:brand})))
        ]}/>:<input type="hidden" name="vehicleFamilyKey" value=""/>}
      <small className="field-tip">Escolha um modelo da lista ou digite abaixo. Não precisa encontrar um modelo no catálogo para registrar o veículo.</small>
      <label>
        Marca e modelo
        <input
          name="model"
          required
          minLength={2}
          maxLength={100}
          value={model}
          onChange={e=>{setModel(e.target.value);setFamilyKey('');setGroup('');}}
          placeholder="Ex. Honda Fit LX"
        />
      </label>
      <label>
        Cor (opcional)
        <input name="color" defaultValue={vehicle?.color} maxLength={35} />
      </label>
      <ChoiceSelect label="Modelo de placa (opcional)" name="plateStyle" value={plateStyle} onValueChange={value=>{setPlateStyle(value as PlateStyle|'');onDraftChange?.();}} options={[
        {value:'',label:'Não informado'},...plateStyleGroups.flatMap(g=>g.styles.map(style=>({value:style,label:plateStyleLabels[style],group:g.label})))
      ]}/>
      {plateStyle&&plate.length===7&&(plateStyleMatches(plate,plateStyle)?<div className="crm-plate-preview"><Plate value={plate} plateStyle={plateStyle}/><small>Modelo informado. Confira a placa instalada.</small></div>:<small className="late" role="status">A numeração não corresponde a este modelo de placa.</small>)}

      <details className="form-optional stack crm-visual-fields" open={visualOpen} onToggle={e=>setVisualOpen(e.currentTarget.open)}>
      <summary>Identificação visual do veículo (opcional)</summary>
      <div><small>Ajuda a identificar o carro no pátio. Não é obrigatório para cadastrar ou abrir uma ficha.</small></div>
      <ChoiceSelect label="Carroceria (informação visual opcional)" name="bodyType" value={body} onValueChange={value=>{setBody(value as VehicleBody|'');onDraftChange?.();}} options={[
        {value:'',label:'Não informada'},...vehicleBodies.map(value=>({value,label:bodyLabels[value]}))
      ]}/>
      {selected&&<details className="stack">
        <summary>Referências de geração: {selected.brand} {selected.model}</summary>
        {selected.body&&<small>Carroceria de referência: {selected.body}. Confirme no veículo e selecione acima.</small>}
        <small>Os anos abaixo são pontos documentais, não intervalos completos de ano-modelo.</small>
        {selected.generations.map((g,i)=><div key={i}>
          <b>{g.label}</b>{g.representativeYears.length>0&&<small> · {g.representativeYears.join(', ')}</small>}
          {g.notes&&<p className="muted">{g.notes}</p>}
          {g.source&&<small><a href={g.source} target="_blank" rel="noopener noreferrer">Fonte documental</a></small>}
        </div>)}
      </details>}
      {!!groups.length?<ChoiceSelect label="Grupo visual aprovado (opcional)" name="visualGroupId" value={groups.some(g=>g.id===group)?group:''} onValueChange={value=>{setGroup(value);onDraftChange?.();}}
        options={[{value:'',label:'Usar ilustração genérica'},...groups.map(g=>({value:g.id,label:g.label}))]}/>:<><input type="hidden" name="visualGroupId" value=""/>{selected&&<small>Nenhuma ilustração de geração homologada para esta família. Escolha a carroceria genérica.</small>}</>}
      {previewLabel&&<figure className="vehicle-form-preview" aria-label="Prévia da ilustração selecionada">
        <VehicleArt model={model} bodyType={body||undefined} visualAsset={specificArt?previewGroup?.assetKey:undefined} width={180} height={126} sizes="(max-width: 767px) 120px, 180px"/>
        <figcaption><b>{previewLabel}</b><small>Ilustração de referência, não foto do veículo.</small></figcaption>
      </figure>}
      {!previewLabel&&(previewGroup||body&&body!=='other')&&<small className="field-tip">{body&&body!=='other'?'Sem ilustração aprovada para esta carroceria.':'Sem ilustração aprovada para o grupo selecionado.'}{previewGroup?' A referência documental permanece selecionada.':''}</small>}
      <small>A ilustração não confirma quais peças servem no veículo. Escolha o desenho da geração somente após conferir o carro. Alterar a marca ou modelo remove a referência selecionada.</small>
      </details>

    </>
  );
}
export const vehicleData = (d: Record<string, string>) => ({
  plate: plainPlate(d.plate),
  ...(Object.hasOwn(d,'plateStyle')?{plateStyle:d.plateStyle||null}:{}),
  model: d.model,
  color: d.color,
  year: +d.year,
  ...(Object.hasOwn(d,'bodyType')?{bodyType:d.bodyType||null}:{}),
  ...(Object.hasOwn(d,'vehicleFamilyKey')?{vehicleFamilyKey:d.vehicleFamilyKey||null}:{}),
  ...(Object.hasOwn(d,'visualGroupId')?{visualGroupId:d.visualGroupId||null}:{}),
});
