import { isPlateStyle, plateStyleLabels, plateStyleMatches, type PlateStyle } from '../shared/plates.ts';
import '@fontsource/barlow-condensed/latin-700.css';
import './plate.css';

type Props = { value: string; plateStyle?: PlateStyle | null };
/** Compact display badge; deliberately not an official, authenticated or printable PIV. */
export function Plate({value, plateStyle}: Props) {
  const style = isPlateStyle(plateStyle) && plateStyleMatches(value, plateStyle) ? plateStyle : undefined;
  const legacy = style?.startsWith('legacy-') ?? false;
  const modern = style?.startsWith('mercosul-') ?? false;
  const display = legacy ? value.toUpperCase().replace(/^(\w{3})-?(\d{4})$/, '$1-$2') : value;
  const description = 'Placa ' + display + ' · ' + (style ? plateStyleLabels[style] : 'tipo não informado');
  return <span className="plate plate-badge" data-plate-style={style ?? 'unknown'} title={description} aria-label={description} role="img">
    {modern&&<span className="plate-banner" aria-hidden="true">
      <span className="plate-banner-side">{style==='mercosul-collection-national'?'':'MERCOSUL'}</span>
      <span>BRASIL</span><span className="plate-banner-side"><span className="plate-flag" /></span>
    </span>}
    {legacy&&<span className="plate-legacy-label" aria-hidden="true">MODELO ANTIGO</span>}
    <span className="plate-number">{display}</span>
  </span>;
}


