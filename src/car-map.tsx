import { useEffect, useState } from 'react';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/base/segmented-control/segmented-control';
import { LinkButton } from '@/components/base/buttons/link-button';
import { ChoiceSelect } from '@/components/ui/choice-select';
import { regions, type Region } from '../shared/inspection.ts';
import { width, height, views, type View } from './car-map-zones';
import './car-map-v9.css';

const keys = Object.keys(views) as View[];
const labels = {
  top: ['Superior', 'Topo', 'Carroceria e vidros principais'],
  left: ['Esquerda', 'Esq.', 'Lado esquerdo'],
  right: ['Direita', 'Dir.', 'Lado direito'],
  front: ['Frente', 'Frente', 'Frente'],
  rear: ['Traseira', 'Trás', 'Traseira'],
};
export const regionVisible = (view: View, id: Region) =>
  views[view].zones.some((zone) => zone.id === id);
export function regionView(id: Region): View {
  if (id === 'front' || id.endsWith('Headlight') || id === 'grille') return 'front';
  if (id === 'rear' || id === 'trunk' || id === 'rearGlass' || id.endsWith('Taillight')) return 'rear';
  if (id.startsWith('left')) return 'left';
  if (id.startsWith('right')) return 'right';
  return 'top';
}
export const mapRegionOptions = Object.entries(regions).map(([value, label]) => ({
  value,
  label,
  group: labels[regionView(value as Region)][2],
}));

type MapProps = {
  selection?: Region;
  pins: Region[];
  choose: (region: Region) => void;
  regionPicker?: boolean;
  showViewCounts?: boolean;
  navigation?: { view: View; setView: (view: View) => void };
};

function PhotoMap({ view, selection, pins, choose }: MapProps & { view: View }) {
  const { src, zones } = views[view];
  const [hot, setHot] = useState<Region>();
  const [failed, setFailed] = useState(false);
  const counts = new Map<Region, number>();
  for (const pin of pins) counts.set(pin, (counts.get(pin) ?? 0) + 1);
  const mirrored = view === 'right';
  const xPos = (x: number) => ((mirrored ? width - x : x) / width) * 100 + '%';
  const damageCount = (id: Region) => {
    const count = counts.get(id);
    return count ? count + (count === 1 ? ' dano' : ' danos') : undefined;
  };
  return (
    <div className="cm-photo">
      {failed ? (
        <ChoiceSelect
          label="Imagem indisponível. Escolha a região"
          value={selection ?? ''}
          options={mapRegionOptions}
          onValueChange={(next) => choose(next as Region)}
        />
      ) : (
        <>
          <img
            src={src}
            alt=""
            draggable={false}
            onError={() => setFailed(true)}
            className={mirrored ? 'cm-reverse' : undefined}
          />
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className={mirrored ? 'cm-diagram cm-reverse' : 'cm-diagram'}
            style={{ maskImage: 'url(' + src + ')' }}
            role="group"
            aria-label={'Mapa do veículo · ' + labels[view][0]}
          >
            {zones.map(({ id, path }) => (
              <path
                key={id}
                d={path}
                vectorEffect="non-scaling-stroke"
                fillRule="evenodd"
                className="cm-zone"
                data-damaged={counts.has(id)}
                role="button"
                aria-label={regions[id]}
                aria-description={damageCount(id)}
                aria-pressed={id === selection}
                tabIndex={0}
                onPointerEnter={(event) => {
                  if (event.pointerType !== 'touch') setHot(id);
                }}
                onPointerLeave={() => setHot(undefined)}
                onFocus={(event) => {
                  if (event.currentTarget.matches(':focus-visible')) setHot(id);
                }}
                onBlur={() => setHot(undefined)}
                onClick={() => choose(id)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setHot(undefined);
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    if (!event.repeat) choose(id);
                  }
                }}
              />
            ))}
          </svg>
          {zones
            .filter(({ id }) => counts.has(id) || id === selection)
            .map(({ id, x, y }) => (
              <span
                key={id}
                className="cm-marker"
                data-damaged={counts.has(id)}
                data-selected={selection === id}
                aria-hidden
                style={{ left: xPos(x), top: (y / height) * 100 + '%' }}
              />
            ))}
          {hot && (
            <span className="cm-tip" aria-hidden>
              {regions[hot]}
              {counts.has(hot) && ' · ' + damageCount(hot)}
            </span>
          )}
        </>
      )}
    </div>
  );
}

export function CarMap({ selection, pins, choose, regionPicker = true, navigation, showViewCounts = false }: MapProps) {
  const [localView, setLocalView] = useState<View>(() =>
    selection && !regionVisible('top', selection) ? regionView(selection) : 'top',
  );
  const view = navigation?.view ?? localView;
  const setView = navigation?.setView ?? setLocalView;
  // Editing a saved damage or using the list follows its region. Browsing never edits the draft.
  useEffect(() => {
    if (selection)
      setLocalView((current) => (regionVisible(current, selection) ? current : regionView(selection)));
  }, [selection]);
  const offscreen = selection && !regionVisible(view, selection);
  return (
    <div className="cm-map">
      <SegmentedControl
        aria-label="Vista do veículo"
        className={showViewCounts ? "cm-views cm-view-counts" : "cm-views"}
        selectedKeys={[view]}
        onSelectionChange={(selected) => {
          const next = keys.find((key) => selected.has(key));
          if (next) setView(next);
        }}
      >
        {keys.map((key) => {
          const count = showViewCounts ? pins.filter(id=>regionVisible(key,id)).length : 0;
          const name = labels[key][0]===labels[key][1]?labels[key][0]:labels[key][0]+' ('+labels[key][1]+')';
          return <SegmentedControlItem key={key} id={key} aria-label={name+(count?', '+count+' avaria(s) nesta vista':'')}>
            <span className="cm-full">{labels[key][0]}</span>
            <span className="cm-short">{labels[key][1]}</span>
            {count>0&&<span className="cm-view-count" aria-hidden="true">{count}</span>}
          </SegmentedControlItem>;
        })}
      </SegmentedControl>
      <div className="cm-stage">
        <PhotoMap key={view} view={view} selection={selection} pins={pins} choose={choose} />
      </div>
      <div className="cm-meta" aria-live="polite">
        {!selection && !pins.length && <span>Toque na peça para selecionar a região.</span>}
        {selection &&
          (offscreen ? (
            <LinkButton
              size="small"
              className="cm-return"
              onClick={() => setView(regionView(selection))}
            >
              Ver seleção: {regions[selection]}
            </LinkButton>
          ) : (
            <span>
              <i className="cm-swatch" data-damaged={pins.includes(selection)} aria-hidden />
              {regions[selection]}
            </span>
          ))}
        {pins.length > 0 && (
          <span>
            <i className="cm-swatch cm-damaged" aria-hidden />
            {pins.length} {pins.length === 1 ? 'dano' : 'danos'}
            {pins.some((id) => !regionVisible(view, id)) && ' no total'}
          </span>
        )}
      </div>
      {regionPicker && (
        <ChoiceSelect
          label="Escolher região"
          value={selection ?? ''}
          options={mapRegionOptions}
          onValueChange={(next) => {
            if (Object.hasOwn(regions, next)) choose(next as Region);
          }}
        />
      )}
    </div>
  );
}
