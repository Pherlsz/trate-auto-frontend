import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useDndContext,
  useSensor, useSensors, pointerWithin, rectIntersection, type CollisionDetection,
  type KeyboardCoordinateGetter, type DragEndEvent, type DragStartEvent, type Modifier,
} from '@dnd-kit/core';
import { GripVertical, ChevronDown, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import {Dropdown,DropdownTrigger,DropdownPopover,DropdownGroup,DropdownItem} from '@/components/base/dropdown/dropdown';
import { createContext, useContext, useRef, useState, useEffect, type ReactNode, type HTMLAttributes } from 'react';
import { stages, type Stage } from '../../shared/domain.ts';
import { getMoveIntent, getYardMoves, unavailableMove, type YardMove } from '../../shared/yard-move.ts';

export { getMoveIntent } from '../../shared/yard-move.ts';
export type { YardMove } from '../../shared/yard-move.ts';
type GripData = {jobId:string; stage:Stage; label:string};
type ControlProps = GripData & {disabled?: boolean; reason?: string};
type DragState = GripData | null;
type YardContext = {
  drag: DragState;
  busy: boolean;
  move: (data: GripData, to: Stage) => Promise<void>;
};
const Context = createContext<YardContext | null>(null);
function useYard() {
  const c = useContext(Context);
  if (!c) throw new Error('YardDndProvider não encontrado.');
  return c;
}
const zoneId = (stage:Stage) => 'yard-stage:' + stage;
const validStage = (value:unknown): value is Stage =>
  typeof value === 'string' && Object.hasOwn(stages,value);
function dragData(value: unknown): GripData | undefined {
  const v = value as Partial<GripData> | undefined;
  if (v && typeof v.jobId==='string' && validStage(v.stage) && typeof v.label==='string')
    return {jobId:v.jobId,stage:v.stage,label:v.label};
}
const collisions:CollisionDetection = args =>
  args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args);

// The draggable node is the grip, not the whole ticket. Give the visual-only
// preview its own geometry and keep it in the viewport without changing collisions.
const keepPreviewInViewport:Modifier=({transform,activeNodeRect,overlayNodeRect,windowRect})=>{
  if(!activeNodeRect||!windowRect)return transform;
  const inset=8;
  const width=Math.max(1,Math.min(240,windowRect.width-inset*2));
  const height=overlayNodeRect?.height??80;
  const left=Math.max(inset,Math.min(windowRect.width-width-inset,
    activeNodeRect.left+transform.x+activeNodeRect.width/2-width/2));
  const top=Math.max(inset,Math.min(windowRect.height-height-inset,
    activeNodeRect.top+transform.y+activeNodeRect.height+8));
  return {...transform,x:left-activeNodeRect.left,y:top-activeNodeRect.top};
};
const keyboardCoordinates:KeyboardCoordinateGetter = (event,{ currentCoordinates,context }) => {
  if (!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(event.code)) return;
  event.preventDefault();
  const item = dragData(context.active?.data.current);
  const current = context.collisionRect;
  const route = item && getYardMoves(item.stage)[0];
  if (!route || !current) return;
  const destination = context.droppableRects.get(zoneId(route.to));
  if (!destination) return;
  return {
    x: currentCoordinates.x + destination.left + destination.width/2 - current.left - current.width/2,
    y: currentCoordinates.y + destination.top + destination.height/2 - current.top - current.height/2,
  };
};

type ProviderProps = {
  children:ReactNode;
  onMove:(request:YardMove)=>void|Promise<void>;
  onError?:(error:unknown)=>void|Promise<void>;
};
export function YardDndProvider({children,onMove,onError}:ProviderProps) {
  const [drag,setDrag] = useState<DragState>(null);
  const [dragOver,setDragOver] = useState<Stage>();
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [failed,setFailed] = useState(false);
  const moving = useRef(false);
  const sensors = useSensors(
    useSensor(PointerSensor,{activationConstraint:{distance:8}}),
    useSensor(KeyboardSensor,{coordinateGetter:keyboardCoordinates}),
  );
  function feedback(text:string,error=false) {
    setMessage(text); setFailed(error);
  }
  async function move(item:GripData,to:Stage) {
    if (moving.current) return;
    const intent = getMoveIntent(item.stage,to);
    if (!intent) {
      feedback(unavailableMove(item.stage,to)); return;
    }
    moving.current = true; setBusy(true); feedback('');
    try {
      await onMove({jobId:item.jobId,from:item.stage,to,intent});
      feedback('Ação de movimentação aberta. Confira e confirme se necessário.');
    } catch (error) {
      feedback(error instanceof Error && error.message
        ? error.message : 'Não foi possível movimentar. Confira a ficha antes de tentar novamente.',true);
      try { await onError?.(error); } catch { /* o erro original continua visível */ }
    } finally {
      moving.current=false; setBusy(false);
    }
  }
  function start(event:DragStartEvent) {
    feedback('');
    setDragOver(undefined);
    setDrag(dragData(event.active.data.current) ?? null);
  }
  function end(event:DragEndEvent) {
    const item = dragData(event.active.data.current);
    const to = event.over?.data.current?.stage;
    setDrag(null);
    if (!item || !validStage(to)) {
      feedback('Movimentação cancelada. O cartão não foi alterado.');
      return;
    }
    void move(item,to);
  }
  const describe = (item:GripData|undefined,to:unknown) => {
    if (!item || !validStage(to)) return 'Fora de um destino. Nenhuma alteração.';
    return getMoveIntent(item.stage,to)
      ? 'Destino disponível: '+stages[to]+'. A confirmação será solicitada.'
      : unavailableMove(item.stage,to);
  };
  return (
    <Context.Provider value={{drag,busy,move}}>
      <DndContext
        sensors={sensors} collisionDetection={collisions}
        autoScroll={{threshold:{x:0.18,y:0.12},acceleration:10}}
        onDragStart={start} onDragEnd={end}
        onDragOver={({over})=>{const stage=over?.data.current?.stage;setDragOver(validStage(stage)?stage:undefined);}}
        onDragCancel={()=>{setDrag(null);setDragOver(undefined);feedback('Movimentação cancelada. O cartão não foi alterado.');}}
        accessibility={{
          restoreFocus:true,
          screenReaderInstructions:{draggable:'Pressione Espaço ou Enter para começar a arrastar, uma seta para ir ao destino possível, Espaço ou Enter para concluir, Escape para cancelar. Você também pode usar a próxima ação do cartão. O menu Mover aparece quando há uma ação alternativa.'},
          announcements:{
            onDragStart:({active})=> {
              const item=dragData(active.data.current);
              return item ? item.label+' selecionado. '+(getYardMoves(item.stage)[0]?.label ?? 'Sem movimento disponível')+'.' : undefined;
            },
            onDragOver:({active,over})=>describe(dragData(active.data.current),over?.data.current?.stage),
            onDragEnd:({active,over})=>describe(dragData(active.data.current),over?.data.current?.stage),
            onDragCancel:()=> 'Movimentação cancelada.',
          },
        }}
      >
        {children}
        <DragOverlay dropAnimation={null} modifiers={[keepPreviewInViewport]} className="yard-drag-preview-shell" style={{width:'min(240px, calc(100vw - 16px))',height:'auto',pointerEvents:'none'}}>
          {drag && (
            <div className="yard-drag-overlay" aria-hidden="true" data-preview-state={dragOver&&dragOver!==drag.stage?(getMoveIntent(drag.stage,dragOver)?'allowed':'blocked'):'neutral'}>
              <strong>{drag.label}</strong>
              <div>{getYardMoves(drag.stage)[0]?.label}</div>
              <small className="ds-drag-status">{dragOver&&dragOver!==drag.stage?(getMoveIntent(drag.stage,dragOver)?<><CheckCircle2 aria-hidden/>Solte para continuar</>:<><AlertCircle aria-hidden/>Esta etapa não aceita o cartão</>):<><ArrowRight aria-hidden/>Leve à etapa destacada</>}</small>
            </div>
          )}
        </DragOverlay>
      </DndContext>
      <div className={message?'yard-move-feedback rounded-md border p-2 text-sm mt-2':'sr-only'} role={failed?'alert':'status'} aria-live={failed?'assertive':'polite'}>
        {message}
      </div>
    </Context.Provider>
  );
}

export function YardDropZone({stage,children,className,onlyWhileAllowed=false,...rest}:HTMLAttributes<HTMLDivElement>&{stage:Stage;onlyWhileAllowed?:boolean}) {
  const {drag} = useYard();
  const {measureDroppableContainers} = useDndContext();
  const {setNodeRef,isOver} = useDroppable({id:zoneId(stage),data:{stage}});
  const allowed = !!drag && !!getMoveIntent(drag.stage,stage);
  useEffect(()=>{
    if(!onlyWhileAllowed||!allowed)return;
    const frame=requestAnimationFrame(()=>measureDroppableContainers([zoneId(stage)]));
    return ()=>cancelAnimationFrame(frame);
  },[onlyWhileAllowed,allowed,stage,measureDroppableContainers]);
  const drop = drag ? (allowed ? isOver?'over':'valid' : 'invalid') : undefined;
  return <div {...rest} ref={setNodeRef} className={className} data-yard-stage={stage} data-drop-hidden={onlyWhileAllowed&&!allowed||undefined} aria-hidden={onlyWhileAllowed&&!allowed||undefined} data-drop-state={drop} data-drop-over={drag&&isOver?'true':undefined}>
    {children}
  </div>;
}

function disabledReason(stage:Stage,reason?:string) {
  return reason || (getYardMoves(stage).length ? undefined
    : (stage==='waiting'||stage==='refused' ? 'A aprovação depende do cliente.' : 'Sem movimentação disponível.'));
}
export function YardGrip({jobId,stage,label,disabled,reason}:ControlProps) {
  const {busy} = useYard();
  const blocked = !!disabled || busy || !getYardMoves(stage).length;
  const {attributes,listeners,setNodeRef,setActivatorNodeRef,isDragging} = useDraggable({
    id:'yard-job:'+jobId, data:{jobId,stage,label}, disabled:blocked,
  });
  return (
    <button
      type="button"
      ref={node=>{setNodeRef(node);setActivatorNodeRef(node);}}
      {...attributes} {...listeners}
      aria-label={'Arrastar '+label} disabled={!!disabled||!getYardMoves(stage).length} aria-disabled={blocked||undefined}
      title={blocked ? disabledReason(stage,reason) : 'Arrastar para mover'}
      data-yard-grip={jobId}
      data-dragging={isDragging?'true':undefined}
      className="yard-grip inline-flex items-center justify-center rounded-md p-2 min-h-9 min-w-9 hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
      style={{touchAction:blocked?'auto':'none',cursor:blocked?undefined:isDragging?'grabbing':'grab'}}
    >
      <GripVertical size={16} aria-hidden="true" />
    </button>
  );
}

export function MoveMenu({jobId,stage,label,disabled,reason}:ControlProps) {
  const {busy,move} = useYard();
  const [menuOpen,setMenuOpen]=useState(false);
  const selected=useRef<Stage|undefined>(undefined);
  const trigger=useRef<HTMLButtonElement>(null);
  const routes=getYardMoves(stage);
  // Open the business confirmation only after the non-modal menu has closed
  // and its focus restoration has run. The card never reflows.
  useEffect(()=>{
    if(menuOpen||!selected.current)return;
    const to=selected.current;selected.current=undefined;
    const frame=requestAnimationFrame(()=>{trigger.current?.focus({preventScroll:true});void move({jobId,stage,label},to);});
    return ()=>cancelAnimationFrame(frame);
  },[menuOpen]);
  return <Dropdown isOpen={menuOpen} onOpenChange={next=>{if(!next||(!busy&&!disabled&&routes.length))setMenuOpen(next);}}>
    <DropdownTrigger ref={trigger} className="yard-move-trigger" isDisabled={!!disabled||!routes.length} aria-disabled={busy||disabled||!routes.length||undefined} aria-label={'Mover para… '+label+((disabled||!routes.length)&&disabledReason(stage,reason)?'. '+disabledReason(stage,reason):'')}>Mover<ChevronDown size={16} aria-hidden="true"/></DropdownTrigger>
    <DropdownPopover aria-label="Escolher próxima etapa" placement="bottom end" variant="compact" className="ds-menu yard-move-popover">
      <DropdownGroup>{routes.map(route=><DropdownItem key={route.to} className="ds-menu-item" onSelect={()=>{selected.current=route.to;setMenuOpen(false);}}><ArrowRight size={16} aria-hidden="true"/>{route.label}</DropdownItem>)}</DropdownGroup>
    </DropdownPopover>
  </Dropdown>;
}
