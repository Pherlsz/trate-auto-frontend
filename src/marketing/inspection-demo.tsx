import { useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { CarMap, regionVisible } from '@/car-map';
import type { View } from '@/car-map-zones';
import { regions, type Region } from '../../shared/inspection';

const demoInspectionPins: Region[] = ['leftDoor', 'rear'];

export default function InspectionDemo({ go }: { go: (destination: number) => void }) {
  const [view, setView] = useState<View>('top');
  const [selection, choose] = useState<Region>('leftDoor');
  const [marks, setMarks] = useState<Region[]>([...demoInspectionPins]);
  const part = regionVisible(view, selection) ? selection : undefined;
  const marked = !!part && marks.includes(part);
  const visibleMarks = marks.filter((id) => regionVisible(view, id)).length;
  return (
    <div className="split inspection-demo">
      <div className="inspection-stage">
        <CarMap
          navigation={{ view, setView }}
          selection={part}
          pins={marks}
          choose={choose}
          regionPicker={false}
        />
      </div>
      <div className="inspection-controls">
        <h2>Vistoria do Onix</h2>
        <p>O contorno vermelho indica uma avaria.</p>
        <div className="chosen" aria-live="polite">
          <b key={part ?? view}>{part ? regions[part] : 'Selecione uma peça'}</b>
          <span key={marks.length}>
            {part
              ? marked
                ? 'Dano marcado nesta região'
                : 'Sem marcação nesta região'
              : visibleMarks === 1
                ? '1 dano nesta vista'
                : visibleMarks + ' danos nesta vista'}
          </span>
        </div>
        <div className="decision">
          <Button
            className="action"
            disabled={!part}
            onClick={() => {
              if (part)
                setMarks((current) =>
                  current.includes(part) ? current.filter((id) => id !== part) : [...current, part],
                );
            }}
          >
            <span key={String(part) + marked}>{marked ? 'Remover ponto' : 'Marcar dano'}</span>
          </Button>
          <Button className="action secondary" variant="secondary" onClick={() => go(3)}>
            Ver histórico
          </Button>
        </div>
      </div>
    </div>
  );
}
