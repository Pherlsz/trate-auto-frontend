import {printDocument} from '@/lib/print-document';
import {demoFetch} from './demo/api.ts';
import {confirmLeaveDraft} from './navigation-draft.ts';
import {laborDurationLabel} from '../shared/shop-settings.ts';
import {encodeCsv,type CsvCell} from '../shared/csv.ts';
import {businessDateTimeLabel,businessToday} from '../shared/business-date.ts';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/base/input/input';
import {Badge as BaseBadge} from '@/components/ui/badge';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { X, Search, Printer } from 'lucide-react';
import {
  money,
  appName,
  cents,
  stages,
  type State,
  type Stage,
  type Job,
  type Portal,
  type Quote,
} from '../shared/domain.ts';

export class SessionEnd extends Error {}
export class ApiProblem extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export async function api<T = unknown>(route: string, data?: unknown, referenceVersion?:string,stateVersion?:string,signal?:AbortSignal): Promise<T> {
  const r = await demoFetch(
    '/api/' + route,
    data === undefined
      ? (route==='state'?{signal,headers:{...(referenceVersion?{'X-Trate-Reference-Version':referenceVersion}:{}),...(stateVersion?{'X-Trate-State-Version':stateVersion}:{})}}:{signal})
      : { signal, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) },
  );
  // An interrupted proxy/server response may not contain JSON; keep auth and error messages useful.
  const result = await r.json().catch(() => null);
  if (r.status === 401 && route !== 'login') throw new SessionEnd(result?.error);
  if (!r.ok) throw new ApiProblem(typeof result?.error === 'string' ? result.error : 'Não foi possível concluir a operação.',r.status);
  if (result == null) throw new ApiProblem('Resposta indisponível. Confira o registro antes de tentar novamente.', 502);
  return result;
}
export type Flow = {
  s: State;
  admin: boolean;
  refresh: () => Promise<void>;
  mutate: <T = unknown>(route: string, data: unknown) => Promise<T>;
  open: (node: ReactNode) => void;
  close: () => void;
  notify: (text: string) => void;
};
export const Context = createContext<Flow>(null!);
export const useFlow = () => useContext(Context);
export const go = (route: string) => {
  location.hash = route;
};
export const key = (id: string) => id.slice(0, 8).toUpperCase();
export const fmt = businessDateTimeLabel;
export const day = (date: string) => date.split('-').reverse().join('/');
export const today = businessToday;
export const price = (value: number) => (value / 100).toFixed(2).replace('.', ',');
export function readCash(value: string) {
  const n = cents(value);
  if (!Number.isSafeInteger(n)) throw new Error('Use reais e centavos, por exemplo 125,90.');
  return n;
}
export {matchSearchText as match} from '@/lib/search-text';
export function Logo() {
  return (
    <span className="brand" role="img" aria-label={appName}>
      <img className="brand-mark" src="/brand/trate-auto-mark.png" srcSet="/brand/trate-auto-favicon-32.png 32w, /brand/trate-auto-favicon-64.png 64w, /brand/trate-auto-favicon-180.png 180w, /brand/trate-auto-mark.png 512w" sizes="48px" alt="" width="48" height="48" />
      <strong>{appName}</strong>
    </span>
  );
}
export { Plate } from './plate.tsx';
export function Badge({stage,label}: {stage:Stage;label?:string}) {
  return <BaseBadge variant="secondary" className={'badge ' + stage}>{label??stages[stage]}</BaseBadge>;
}
export function SearchBox({
  q,
  set,
  placeholder,
  ariaLabel = placeholder,
}: {
  q: string;
  set: (q: string) => void;
  placeholder: string;
  ariaLabel?: string;
}) {
  return (
    <Input className="search ds-search" fieldClassName="ds-board-field ds-search-field"
      type="search" value={q} onChange={set} aria-label={ariaLabel} placeholder={placeholder} leadingIcon={Search}/>
  );
}
export function Dialog({children,close,focusKey}:{children:ReactNode;close:()=>void;focusKey?:ReactNode}){
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    el.showModal();

    return () => {
      el.close();
      if (opener?.isConnected && document.activeElement !== document.getElementById('main-content')) opener.focus({preventScroll:true});
    };
  }, []);
  useEffect(() => {
    const el=ref.current;
    if(!el?.open)return;
    el.querySelector<HTMLElement>('.dialog-content')?.scrollTo({top:0});
    function focusContent(){
      if(!el?.open)return;
      const firstField=[...el.querySelectorAll<HTMLElement>('input:not([type=hidden]):not([type=file]):not([disabled]):not([readonly]), select:not([disabled]), textarea:not([disabled]), [role=combobox]:not([aria-disabled=true])')].find(node=>node.getClientRects().length>0&&!node.closest('[inert]'));
      const title=el.querySelector<HTMLElement>('#dialog-title');
      if(!firstField&&title)title.tabIndex=-1;
      (firstField||title||el.querySelector<HTMLElement>('.dismiss'))?.focus({preventScroll:true});
    }
    focusContent();
    let awaitingContent=!!el.querySelector('.route-loading');
    // Lazy content and modal-to-modal transitions may replace the focused
    // element. Restore focus only if it was lost; never interrupt user typing
    // when a background refresh updates data or another field renders.
    const observer=new MutationObserver(()=>{
      const loading=!!el.querySelector('.route-loading');
      if(awaitingContent&&!loading){awaitingContent=false;focusContent();return;}
      awaitingContent=loading;
      const active=document.activeElement;
      if(!active||!el.contains(active)||active===el||active.closest('.route-loading'))focusContent();
    });
    observer.observe(el,{childList:true,subtree:true});
    return ()=>observer.disconnect();
  },[focusKey]);
  return (
    <dialog ref={ref} className="app-dialog" onCancel={(e)=>{e.preventDefault();if(confirmLeaveDraft('dialog'))close();}} aria-labelledby="dialog-title">
      <Button type="button" variant="ghost" size="icon" className="icon dismiss" aria-label="Fechar" onClick={()=>{if(confirmLeaveDraft('dialog'))close();}}>
        <X aria-hidden/>
      </Button>
      <div className="dialog-content">{children}</div>
      <div data-board-overlay-root className="ds-dialog-overlay-root" />
    </dialog>
  );
}
export function Form({
  children,
  title,
  titleTag:TitleTag = 'h2',
  submit,
  run,
  secondary = false,
  destructive = false,
  className = '',
  disabled = false,
}: {
  children?: ReactNode;
  title?: string;
  titleTag?:'h1'|'h2';
  submit: string;
  run: (data: Record<string, string>) => Promise<unknown>;
  secondary?: boolean;
  destructive?: boolean;
  className?: string;
  disabled?: boolean;
}) {
  const [error, fail] = useState(''),
    [busy, set] = useState(false);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const inFlight = useRef(false);
  useEffect(()=>{ if(error) alertRef.current?.focus(); }, [error]);
  return (
    <form
      className={'stack ' + className}
      aria-busy={busy}
      onSubmit={async (e) => {
        e.preventDefault();
        if (inFlight.current || disabled) return;
        const el = e.currentTarget;
        inFlight.current = true;
        set(true);
        fail('');
        try {
          await run(
            Object.fromEntries(
              new FormData(el, e.nativeEvent instanceof SubmitEvent ? e.nativeEvent.submitter : null),
            ) as Record<string, string>,
          );
        } catch (err) {
          fail(
            err instanceof TypeError
              ? 'Falha de conexão. Verifique a ficha antes de repetir.'
              : (err as Error).message,
          );
        } finally {
          inFlight.current = false;
          set(false);
        }
      }}
    >
      {title && <TitleTag id="dialog-title">{title}</TitleTag>}
      {children}
      {error && (
        <p ref={alertRef} className="error" role="alert" tabIndex={-1}>
          {error}
        </p>
      )}
      <Button type="submit" variant={destructive?'destructive':secondary?'outline':'default'} className={destructive||secondary?'':'primary'} disabled={busy || disabled}>
        {busy ? 'Salvando…' : submit}
      </Button>
    </form>
  );
}
export function Timeline({ events }: { events: Job['history'] | Portal['history'] }) {
  return (
    <ol className="timeline">
      {events
        .slice()
        .reverse()
        .map((h, i) => (
          <li key={i}>
            <b>{h.label}</b>
            <small>
              {fmt(h.at)}
              {'by' in h ? ' · ' + h.by : ''}
            </small>
          </li>
        ))}
    </ol>
  );
}
export function Receipt({ quote }: { quote: Portal['quote'] | Quote }) {
  return (
    <div className="receipt">
      {quote.lines.map((l, i) => (
        <div className="between" key={i}>
          <div>
            {l.name}
            {'identity' in l&&l.identity&&(l.identity.brand||l.identity.manufacturerCode)&&
              <small>{[l.identity.brand,l.identity.manufacturerCode?'Código fabricante: '+l.identity.manufacturerCode:undefined].filter(Boolean).join(' · ')}</small>}
            <small>
              {l.customerSupplied?'Peça fornecida pelo cliente':l.kind === 'part' ? 'Peça' : 'Serviço'} · {l.qty}{l.customerSupplied?' un. · sem cobrança':' × '+money(l.price)}{l.labor?' · '+laborDurationLabel(l.labor.minutes)+' a '+money(l.labor.rateCents)+'/h':''}
            </small>
          </div>
          <b>{l.customerSupplied?'Sem cobrança':money(l.qty * l.price)}</b>
        </div>
      ))}
      {quote.discount > 0 && (
        <div className="between">
          <span>Desconto</span>
          <b>− {money(quote.discount)}</b>
        </div>
      )}
      <div className="between sum">
        <b>Total</b>
        <strong>{money(quote.total)}</strong>
      </div>
    </div>
  );
}
export function Print({ mode }: { mode?: 'quote' | 'order' }) {
  function print(){printDocument(mode??'quote');}
  return (
    <Button variant="outline" onClick={print}>
      <Printer size={16} />
      {mode === 'quote' ? 'Orçamento / PDF' : mode === 'order' ? 'OS / PDF' : 'Imprimir / PDF'}
    </Button>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
export function csv(name: string, rows: readonly (readonly CsvCell[])[]) {
  const url=URL.createObjectURL(new Blob([encodeCsv(rows)],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=name+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}



