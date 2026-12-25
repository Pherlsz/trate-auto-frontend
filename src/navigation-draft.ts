/**
 * The hash router is the only place that commits a route change. Draft editors
 * register a status reader; no draft content leaves component state.
 */
export type DraftNavigationStatus = 'clean' | 'dirty' | 'saving';
type DraftReader = () => DraftNavigationStatus;
export type DraftScope='page'|'dialog';
const drafts=new Map<DraftReader,DraftScope>();
function draftStatus(scope?:DraftScope):DraftNavigationStatus{
  let status:DraftNavigationStatus='clean';
  for(const [read,kind] of drafts){
    if(scope&&kind!==scope)continue;
    const value=read();
    if(value==='saving')return 'saving';
    if(value==='dirty')status='dirty';
  }
  return status;
}
function beforeUnload(event:BeforeUnloadEvent){
  if(draftStatus()==='clean')return;
  event.preventDefault();event.returnValue=true;
}
export function registerNavigationDraft(read:DraftReader,scope:DraftScope='page'){
  if(!drafts.size)window.addEventListener('beforeunload',beforeUnload);
  drafts.set(read,scope);
  return ()=>{
    drafts.delete(read);
    if(!drafts.size)window.removeEventListener('beforeunload',beforeUnload);
  };
}

/** Explicit logout checks all editors before destroying the session. A modal
 * dismissal checks only its own draft, not the page behind it. */
export function confirmLeaveDraft(scope?:DraftScope){
  const status=draftStatus(scope);
  if(status==='saving'){
    window.alert('Aguarde a conclusão do salvamento antes de sair.');
    return false;
  }
  return status!=='dirty'||window.confirm('Descartar alterações ainda não salvas?');
}
export function clearDraftNavigation(){
  drafts.clear();
  window.removeEventListener('beforeunload',beforeUnload);
}

type RouteSnapshot = { route: string; href: string; index?: number };
// Modern browsers expose the real history index, including fragment navigation.
function snapshot(): RouteSnapshot {
  const index = (window as Window & {
    navigation?: { currentEntry?: { index: number } | null };
  }).navigation?.currentEntry?.index;
  return {
    route: location.hash.slice(1) || 'patio',
    href: location.href,
    index: typeof index === 'number' && index >= 0 ? index : undefined,
  };
}

/**
 * App's hashchange subscription. A cancelled Back/Forward is rolled back to
 * its original entry using history.go. Browsers without a history index use
 * pushState (does not dispatch hashchange); the previously visited route is
 * not overwritten. In either case no rejected route reaches React.
 */
export function listenGuardedHashRoute(onRoute: (route: string) => void) {
  let accepted = snapshot();
  let rollbackTimer: number | undefined;

  function clearRollback() {
    if (rollbackTimer !== undefined) window.clearTimeout(rollbackTimer);
    rollbackTimer = undefined;
  }
  function restoreWithoutTraversal() {
    clearRollback();
    if (location.href !== accepted.href) {
      history.pushState(history.state, '', accepted.href);
    }
    accepted = snapshot();
  }
  function changed() {
    const candidate = snapshot();
    if (candidate.route === accepted.route) {
      clearRollback();
      accepted = candidate;
      return;
    }
    // A history.go rollback must not prompt again or commit an intermediate route.
    if (rollbackTimer !== undefined) {
      restoreWithoutTraversal();
      return;
    }
    if (confirmLeaveDraft()) {
      accepted = candidate;
      onRoute(candidate.route);
      return;
    }
    if (accepted.index !== undefined && candidate.index !== undefined && accepted.index !== candidate.index) {
      // Set a bounded fallback before traversal; history.go is asynchronous.
      rollbackTimer = window.setTimeout(restoreWithoutTraversal, 900);
      history.go(accepted.index - candidate.index);
    } else {
      restoreWithoutTraversal();
    }
  }
  window.addEventListener('hashchange', changed);
  return () => {
    clearRollback();
    window.removeEventListener('hashchange', changed);
  };
}
