import {useEffect,useState} from 'react';
import {ArrowLeft,ArrowRight} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useFlow} from '@/ui';
import {demoPhotoUrl} from '../../demo/api.ts';

export type InspectionPhotoSource=File|string;
export function InspectionPhoto({ photo, alt = 'Foto da avaria', preview = false, onDimensions }: { photo: InspectionPhotoSource; alt?: string; preview?: boolean; onDimensions?: (width:number,height:number)=>void }) {
  const [url, set] = useState('');
  const [unavailable,setUnavailable] = useState(false);
  useEffect(() => {
    setUnavailable(false);
    if (typeof photo === 'string') {
      const source=demoPhotoUrl(photo);set(source??'');if(!source)setUnavailable(true);
      return;
    }
    const src = URL.createObjectURL(photo);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [photo]);
  if (unavailable && preview) return <p className="inspection-preview-unavailable" role="status">Não foi possível abrir esta foto.</p>;
  return url ? <img width="73" height="56" src={url} alt={alt} onError={()=>setUnavailable(true)} onLoad={event=>onDimensions?.(event.currentTarget.naturalWidth,event.currentTarget.naturalHeight)} /> : null;
}
export function InspectionPhotoPreview({photos, index, label}: {photos: readonly InspectionPhotoSource[]; index: number; label: string}) {
  const [active, setActive] = useState(index);
  const [dimensions,setDimensions] = useState<{width:number;height:number}>();
  const [original,setOriginal] = useState(false);
  function advance(delta:number){setOriginal(false);setDimensions(undefined);setActive(n=>n+delta);}
  const {close} = useFlow();
  return <section className="inspection-photo-preview no-print">
    <h2 id="dialog-title">Foto da avaria</h2>
    <p>{label} · Privada da oficina</p>
    {dimensions && <div className="inspection-preview-tools"><small>{dimensions.width.toLocaleString('pt-BR')} × {dimensions.height.toLocaleString('pt-BR')} px</small><Button variant="outline" aria-pressed={original} onClick={()=>setOriginal(value=>!value)}>{original?'Ajustar à tela':'Tamanho real'}</Button></div>}
    <div className="inspection-preview-image" data-original={original} tabIndex={original?0:undefined} role={original?'region':undefined} aria-label={original?'Foto em tamanho real, use a rolagem para explorar':undefined}>
      <InspectionPhoto key={active} photo={photos[active]} alt={'Foto '+(active+1)+' de '+label} preview onDimensions={(width,height)=>setDimensions({width,height})}/>
    </div>
    <div className="inspection-preview-controls">
      {photos.length > 1 && <Button variant="outline" disabled={active === 0} onClick={()=>advance(-1)} aria-label="Foto anterior"><ArrowLeft aria-hidden size={16}/> Anterior</Button>}
      <span role="status">Foto {active+1} de {photos.length}</span>
      {photos.length > 1 && <Button variant="outline" disabled={active === photos.length-1} onClick={()=>advance(1)} aria-label="Próxima foto">Próxima <ArrowRight aria-hidden size={16}/></Button>}
      {photos.length === 1 && <Button variant="outline" onClick={close}>Fechar foto</Button>}
    </div>
  </section>;
}
