import { useEffect, useState, useRef } from 'react';
import { AlertTriangle, CheckCircle2, CircleX, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import './customer-portal.css';
import { appName, type Portal, money } from '../shared/domain.ts';
import { Logo, api, ApiProblem, SessionEnd, Form, Receipt, Timeline, Badge, Print, fmt, day } from './ui.tsx';
import { SummaryView } from './components/application/inspection-summary';
import { prettyPhone } from '@/lib/registry-search';
import { isPortalResponse } from '../shared/portal-response.ts';
import {RefusalFields,validRefusalDraft,refusalDraftValue} from '@/components/application/refusal-fields';
import type {QuoteRefusalCategory} from '../shared/quote-decision.ts';

// Retain only an already-authorized snapshot on a transport failure. An
// authentication/authorization failure or any other client error clears it.
function temporaryReadFailure(problem: unknown) {
  return problem instanceof ApiProblem
    ? problem.status >= 500 || problem.status === 408 || problem.status === 429
    : problem instanceof TypeError || (problem instanceof DOMException && ['AbortError','TimeoutError','NetworkError'].includes(problem.name));
}

// A local display snapshot can only answer its own pending version. The
// server separately enforces token validity, stage and full quote eligibility.
function pendingVersion(snapshot: Portal|undefined, version: number) {
  return snapshot?.quote.version === version && !snapshot.quote.decision && !snapshot.quote.withdrawn;
}

export function Customer({ token }: { token: string }) {
  const [p, set] = useState<Portal>(),
    [error, fail] = useState(''),
    [choice, choose] = useState<{decision: 'approved' | 'refused'; version: number}>(),
    [refusalCategory,setRefusalCategory]=useState<QuoteRefusalCategory|''>(''),
    [refusalNote,setRefusalNote]=useState(''),
    [notice, setNotice] = useState(''),
    [refreshing, setRefreshing] = useState(false),
    [refreshAnnouncement, announceRefresh] = useState(''),
    [decisionBusy, setDecisionBusy] = useState(false),
    [stale, setStale] = useState(false),
    [updatedAt, setUpdatedAt] = useState<string>();
  const snapshot = useRef<Portal|undefined>(undefined);
  const staleNow = useRef(false);
  const read = useRef<AbortController|null>(null);
  const mutation = useRef<AbortController|null>(null);
  const pollSuspended = useRef(false);
  const staleRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLElement>(null);
  const focusAlert = useRef(false);
  const refusalFocus = useRef<HTMLElement|null>(null);
  const confirmationRef = useRef<HTMLParagraphElement>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const decisionRef = useRef<HTMLParagraphElement>(null);
  const approveRef = useRef<HTMLButtonElement>(null);
  const refuseRef = useRef<HTMLButtonElement>(null);
  const activeChoice = !stale && choice && pendingVersion(p,choice.version)
    ? choice : undefined;

  useEffect(() => {
    if (!choice || !p) return;
    if (!pendingVersion(p,choice.version)) {
      clearChoice();
      setNotice(choice.version !== p.quote.version
        ? 'O orçamento foi atualizado. Revise a nova versão antes de responder.'
        : 'A situação do orçamento mudou. Confira as informações atualizadas.');
    } else {
      confirmationRef.current?.focus({preventScroll: true});
    }
  }, [choice, p?.quote.version, p?.quote.decision, p?.quote.withdrawn]);
  useEffect(() => { if (notice) noticeRef.current?.focus({preventScroll: true}); }, [notice]);
  useEffect(() => {
    if(!focusAlert.current)return;
    const target=stale?staleRef.current:error?errorRef.current:null;
    if(target){focusAlert.current=false;target.focus({preventScroll:true});}
  },[stale,error]);
  useEffect(()=>{
    if(refreshing||!refusalFocus.current)return;
    const target=refusalFocus.current;
    refusalFocus.current=null;
    if(!stale&&!error&&activeChoice?.decision==='refused'&&target.isConnected&&document.activeElement===confirmationRef.current)
      target.focus({preventScroll:true});
  },[refreshing,stale,error,activeChoice?.decision,activeChoice?.version]);

  function resetRefusal(){setRefusalCategory('');setRefusalNote('');}
  function clearChoice(){choose(undefined);resetRefusal();}
  function selectDecision(decision: 'approved' | 'refused') {
    if (!p || staleNow.current || read.current || deciding.current || !pendingVersion(snapshot.current,p.quote.version)) return;
    setNotice('');
    resetRefusal();
    choose({decision, version: p.quote.version});
  }
  function backToChoices() {
    const previous = activeChoice?.decision;
    clearChoice();
    requestAnimationFrame(() => (previous === 'refused' ? refuseRef : approveRef).current?.focus());
  }
  const sequence = useRef(0);
  const deciding = useRef(false);
  const refreshAnnouncementPending=useRef(false);
  useEffect(()=>{document.title='Acompanhamento | '+appName;return()=>{document.title=appName+' | Gestão de oficinas';};},[]);
  function acceptSnapshot(result: unknown) {
    if(!isPortalResponse(result))throw new ApiProblem('Resposta indisponível. Confira o atendimento antes de responder.',502);
    snapshot.current = result;
    staleNow.current = false;
    pollSuspended.current = false;
    set(result);
    setStale(false);
    setUpdatedAt(new Date().toISOString());
    fail('');
  }
  function clearSnapshot(message: string) {
    const focusWasInAction = document.activeElement?.closest('.portal-confirmation,.portal-choice-actions,.portal-print');
    snapshot.current = undefined;
    staleNow.current = false;
    set(undefined);
    setUpdatedAt(undefined);
    setStale(false);
    clearChoice();
    setNotice('');
    fail(message);
    if(focusWasInAction) focusAlert.current=true;
  }
  function markStale() {
    const focusWasInAction = document.activeElement?.closest('.portal-confirmation,.portal-choice-actions,.portal-print');
    staleNow.current = true;
    setStale(true);
    clearChoice();
    setNotice('');
    fail('');
    if(focusWasInAction) focusAlert.current=true;
  }
  function cancelRead() {
    read.current?.abort();
    read.current = null;
  }
  async function load(announce=false) {
    if (deciding.current) return;
    // A slow poll and a manual refresh share the same read; decisions have a
    // separate version-checked request and always invalidate the active read.
    if(announce){refreshAnnouncementPending.current=true;announceRefresh('Atualizando atendimento…');}
    if(read.current) return;
    const controller = new AbortController();
    read.current = controller;
    const request = ++sequence.current;
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    // A background poll disables the confirmation submit button. Keep
    // keyboard focus in the confirmation instead of letting it fall to body.
    const focused=document.activeElement;
    const openedRefusalSelector=document.querySelector<HTMLElement>('.portal-refusal-fields button[aria-expanded="true"]');
    const refusalTarget=focused instanceof HTMLElement&&focused.closest('.portal-refusal-fields')?focused:
      openedRefusalSelector&&focused?.closest('[role="listbox"]')?openedRefusalSelector:null;
    if(refusalTarget){
      refusalFocus.current=refusalTarget;
      confirmationRef.current?.focus({preventScroll:true});
    }else if(focused?.matches('.portal-confirmation button[type=submit]'))
      confirmationRef.current?.focus({preventScroll:true});
    setRefreshing(true);
    try {
      const result = await api<unknown>('portal', { token }, undefined, undefined, controller.signal);
      if (request !== sequence.current) return;
      acceptSnapshot(result);
      if(refreshAnnouncementPending.current){refreshAnnouncementPending.current=false;announceRefresh('Atendimento atualizado.');}
    } catch (e) {
      if (request !== sequence.current) return;
      if(snapshot.current && temporaryReadFailure(e)) markStale();
      else {
        if(!temporaryReadFailure(e)) pollSuspended.current = true;
        clearSnapshot(temporaryReadFailure(e) ? 'Falha de conexão. Atualize para tentar novamente.' : e instanceof SessionEnd ? 'Este atendimento não está mais disponível.' : (e as Error).message);
      }
      if(refreshAnnouncementPending.current){refreshAnnouncementPending.current=false;announceRefresh('Não foi possível atualizar o atendimento.');}
    } finally {
      window.clearTimeout(timeout);
      if (read.current === controller) read.current = null;
      if (request === sequence.current) setRefreshing(false);
    }
  }
  useEffect(() => {
    void load();
    const id = setInterval(() => {
      if (!pollSuspended.current && document.visibilityState === 'visible') void load();
    }, 30000);
    return () => {
      ++sequence.current;
      cancelRead();
      mutation.current?.abort();
      mutation.current = null;
      clearInterval(id);
    };
  }, [token]);
  return (
    <main className="public stack customer-portal">
      <header className="portal-header">
        <div className="portal-brand"><Logo/><span className="portal-header-context">Acompanhamento do veículo</span></div>
        <Button variant="outline" aria-label={refreshing?'Atualizando atendimento':'Atualizar atendimento'} aria-disabled={refreshing||decisionBusy} aria-busy={refreshing}
          onClick={()=>{if(!refreshing&&!decisionBusy)void load(true);}}>
          <RefreshCw size={16} aria-hidden="true" className={refreshing?'portal-refreshing':''} />{refreshing?'Atualizando…':'Atualizar'}
        </Button>
        <span className="sr-only" role="status">{refreshAnnouncement}</span>
      </header>
      {updatedAt && <p className="portal-last-check">Última atualização: <time dateTime={updatedAt}>{fmt(updatedAt)}</time></p>}
      {stale && <div className="portal-stale-banner" ref={staleRef} tabIndex={-1} role="alert">
        <AlertTriangle size={20} aria-hidden="true"/><div><strong>Dados desatualizados</strong><p>Não conseguimos atualizar o atendimento. Confira as informações novamente antes de responder ou imprimir.</p></div>
      </div>}
      {error ? (
        <section className="portal-error" role="alert" ref={errorRef} tabIndex={-1}>
          <h1>Não foi possível abrir o atendimento</h1><p>{error}</p>
        </section>
      ) : !p ? (
        <section className="card loading" role="status">
          <p>Consultando atendimento…</p>
          <i />
          <i />
          <i />
        </section>
      ) : (
        <div className="portal-layout">
          <div className="portal-main">
            <article className="portal-document" aria-label="Proposta de serviço">
              <header className="portal-summary">
                <div className="portal-summary-identity"><small>{p.shop}</small><h1>{p.model}</h1>
                  {p.shopPhone && /^\d{10,11}$/.test(p.shopPhone) && <a className="portal-shop-phone" href={'tel:+55' + p.shopPhone}><span>Telefone da oficina:</span> <strong>{prettyPhone(p.shopPhone)}</strong></a>}
                </div>
                <div className="portal-summary-status"><Badge stage={p.stage}/></div>
                {(p.due || p.warranty)&&<div className="portal-estimate-date">
                  {p.due && !p.warranty && <p><small>Previsão de entrega</small><strong>{fmt(p.due)}</strong></p>}
                  {p.warranty && <p><small>Garantia até</small><strong>{day(p.warranty)}</strong></p>}
                </div>}
              </header>
              <section className="portal-quote" aria-labelledby="portal-quote-title">
                <div className="portal-quote-heading">
                  <h2 id="portal-quote-title">{p.quote.additional ? 'Serviço adicional' : 'Orçamento'}</h2>
                  <span className="portal-version">Versão {p.quote.version}</span>
                </div>
                <small className="portal-quote-date">{fmt(p.quote.created)}</small>
            {notice && <p ref={noticeRef} className="warn portal-update-notice no-print" role="status" tabIndex={-1}>{notice}</p>}
            {p.quote.additional && (
              <div className="stack">
                <b>Total já autorizado · {money(p.approvedTotal)}</b>
                {p.previous.map((v) => (
                  <details key={v.version}>
                    <summary>
                      {v.additional ? 'Adicional' : 'Orçamento'} v{v.version} ·{' '}
                      {v.decisionRecordedByWorkshop === true ? 'aprovação registrada em' : 'aprovado em'}{' '}
                      {fmt(v.decided!)}
                      {v.decisionRecordedByWorkshop === true && ' · Decisão registrada pela oficina'}
                    </summary>
                    <Receipt quote={v} />
                  </details>
                ))}
                {!p.quote.decision && !p.quote.withdrawn && (
                  <p className="warn">
                    A aprovação soma {money(p.quote.total)} à OS. Novo total de{' '}
                    {money(p.approvedTotal + p.quote.total)}. A recusa mantém o valor já autorizado.
                  </p>
                )}
              </div>
            )}
            <div className="portal-item-heading"><span>Peça ou serviço</span><span>Valor</span></div>
            <Receipt quote={p.quote} />
            {p.quote.withdrawn ? (
              <p>Adicional retirado pela oficina.</p>
            ) : !p.quote.decision ? (
              <div className="no-print stack">
                {!activeChoice ? (
                  <div className="portal-choice-actions">
                    <div className="portal-response-heading"><h3>Sua resposta</h3><p>{stale?'Atualize o atendimento para responder.':refreshing?'Aguarde a atualização para responder.':'Confira o valor total antes de confirmar.'}</p></div>
                    <div className="row">
                      <Button ref={approveRef} aria-disabled={stale||refreshing||decisionBusy} onClick={() => selectDecision('approved')}>
                        {p.quote.additional ? 'Aprovar adicional' : 'Aprovar orçamento'}
                      </Button>
                      <Button ref={refuseRef} variant="outline" aria-disabled={stale||refreshing||decisionBusy} onClick={() => selectDecision('refused')}>Recusar</Button>
                    </div>
                  </div>
                ) : (
                  <Form
                    className="portal-confirmation"
                    disabled={stale||refreshing||decisionBusy||(activeChoice.decision==='refused'&&!validRefusalDraft(refusalCategory,refusalNote))}
                    destructive={activeChoice.decision === 'refused'}
                    submit={activeChoice.decision === 'approved' ? 'Confirmar aprovação' : 'Confirmar recusa'}
                    run={async () => {
                      if (deciding.current || staleNow.current || read.current) return;
                      if(activeChoice.decision==='refused'&&!validRefusalDraft(refusalCategory,refusalNote))return;
                      const refusalReason=activeChoice.decision==='refused'?refusalDraftValue(refusalCategory,refusalNote):undefined;
                      // Only respond to the exact version the customer selected.
                      if (!pendingVersion(snapshot.current,activeChoice.version)) {
                        clearChoice();
                        setNotice('O orçamento foi atualizado. Revise a nova versão antes de responder.');
                        return;
                      }
                      // Submitting disables the native button. Move focus before
                      // that happens so a transport error can announce the stale
                      // warning instead of leaving the keyboard on the body.
                      confirmationRef.current?.focus({preventScroll:true});
                      deciding.current = true;
                      setDecisionBusy(true);
                      setRefreshing(false);
                      if(refreshAnnouncementPending.current){refreshAnnouncementPending.current=false;announceRefresh('');}
                      const request = ++sequence.current;
                      cancelRead();
                      const controller = new AbortController();
                      mutation.current = controller;
                      // Bound the client's wait only. The server may already
                      // have recorded the decision, so timeout is ambiguous.
                      const timeout = window.setTimeout(() => controller.abort(), 30000);
                      try {
                        const result = await api<unknown>('portal', {
                          token,
                          version: activeChoice.version,
                          decision: activeChoice.decision,
                          ...(refusalReason?{refusalReason}:{}),
                        }, undefined, undefined, controller.signal);
                        window.clearTimeout(timeout);
                        if (request === sequence.current) {
                          acceptSnapshot(result);
                          clearChoice();
                          setNotice('');
                          requestAnimationFrame(() => decisionRef.current?.focus({preventScroll:true}));
                        }
                      } catch (e) {
                        window.clearTimeout(timeout);
                        if(request !== sequence.current) return;
                        deciding.current = false;
                        // Never replay an ambiguous decision. Re-read the actual
                        // backend state before allowing another response.
                        const ambiguous = temporaryReadFailure(e);
                        const changed = e instanceof ApiProblem && e.status === 409;
                        if(!ambiguous && !changed) {
                          pollSuspended.current = true;
                          clearSnapshot(e instanceof SessionEnd ? 'Este atendimento não está mais disponível.' : 'Não foi possível confirmar a resposta. Atualize o atendimento antes de tentar novamente.');
                          return;
                        }
                        if(snapshot.current && ambiguous) markStale();
                        else clearSnapshot('Não foi possível confirmar a resposta. Consultando a situação atual.');
                        await load();
                        if(mutation.current === controller && snapshot.current && !staleNow.current) {
                          if(snapshot.current.quote.decision) requestAnimationFrame(() => decisionRef.current?.focus({preventScroll:true}));
                          else setNotice('Não foi possível confirmar a resposta. Confira a proposta atual antes de responder.');
                        }
                      } finally {
                        window.clearTimeout(timeout);
                        if(mutation.current === controller){
                          mutation.current = null;
                          deciding.current = false;
                          setDecisionBusy(false);
                        }
                      }
                    }}
                  >
                    <p ref={confirmationRef} tabIndex={-1} className="portal-confirmation-copy">
                      <strong>{activeChoice.decision === 'approved' ? 'Confirmar aprovação' : 'Confirmar recusa'} · versão {activeChoice.version}</strong>
                      <span>{activeChoice.decision === 'approved'
                        ? 'Autorizo os serviços e valores desta versão.'
                        : 'Quero recusar esta versão. A oficina poderá preparar outra proposta.'}</span>
                    </p>
                    {activeChoice.decision==='refused'&&<div className="portal-refusal-fields">
                      <RefusalFields category={refusalCategory} note={refusalNote} onCategoryChange={setRefusalCategory} onNoteChange={setRefusalNote} disabled={stale||refreshing||decisionBusy} emptyLabel="Prefiro não informar"/>
                      <small>Disponível somente à gestão da oficina.</small>
                    </div>}
                    <Button type="button" variant="outline" disabled={decisionBusy} onClick={backToChoices}>Voltar</Button>
                  </Form>
                )}
              </div>
            ) : (
              <p ref={decisionRef} tabIndex={-1} className={'portal-decision-status '+(p.quote.decision === 'approved'?'accepted':'declined')}>
                {p.quote.decision === 'approved' ? <CheckCircle2 size={18} aria-hidden="true"/> : <CircleX size={18} aria-hidden="true"/>}
                <span className="portal-decision-copy">
                  <span>{p.quote.decision === 'approved'
                    ? (p.quote.decisionRecordedByWorkshop === true ? 'Aprovação registrada em' : 'Aprovado em')
                    : (p.quote.decisionRecordedByWorkshop === true ? 'Recusa registrada em' : 'Recusado em')} {fmt(p.quote.decided!)}</span>
                  {p.quote.decisionRecordedByWorkshop === true && <small>Decisão registrada pela oficina</small>}
                </span>
              </p>
            )}
                {!stale && <div className="portal-print"><Print/></div>}
              </section>
            </article>
            {p.inspections.map((r) => (
              <section key={r.phase} className="portal-document portal-inspection">
                <SummaryView report={r} />
              </section>
            ))}
          </div>
          <aside className="portal-history" aria-labelledby="portal-history-title">
            <h2 id="portal-history-title">Histórico do atendimento</h2>
            {p.history.length ? <Timeline events={p.history}/> : <p className="portal-history-empty">Ainda não há novas atualizações.</p>}
            <small className="portal-privacy-note">Este link dá acesso ao atendimento. Não o encaminhe a terceiros.</small>
          </aside>
        </div>
      )}
    </main>
  );
}
