import {safeSessionGet,safeSessionSet} from '@/lib/browser-storage';
import {useState,useEffect,useRef,lazy,Suspense,Component,type ReactNode} from 'react';
import { createRoot } from 'react-dom/client';
import {
  CarFront,
  ArrowLeft,
  CalendarDays,
  Users,
  Boxes,
  Wallet,
  Contact,
  RefreshCw,
  Plus,
  LogOut,
  Menu,
  X,
  Building2,
  PanelLeftClose,
  PanelLeftOpen,
  Settings as SettingsIcon,
  Search,
  BarChart3,
} from 'lucide-react';
import './geist-extra.css';
import './theme.css';
import './app-shell.css';
import { appName } from '../shared/domain.ts';
document.title = appName+' | Demonstração';
import type {State,StateUnchanged} from '../shared/domain.ts';
import { Context, api, ApiProblem, SessionEnd, Logo, go, Dialog, Empty } from './ui.tsx';
import { FirstSteps } from './components/application/first-steps';
import {demoConfig,selectDemo} from './demo/api';
import {DemoToolbar,DemoSettings,DemoPortalBanner,type DemoConfig} from './demo/demo-controls';
import {defaultYardContext,type YardContext} from '@/lib/yard-context';
import { Button } from '@/components/ui/button';
import { listenGuardedHashRoute, confirmLeaveDraft, clearDraftNavigation } from './navigation-draft.ts';
// The shell and session bootstrap stay eager. Login, password change, portal
// and private screen modules load only after their route/state is reached.
const Login=lazy(()=>import('./public.tsx').then(m=>({default:m.Login})));
const Customer=lazy(()=>import('./customer.tsx').then(m=>({default:m.Customer})));
const Dashboard=lazy(()=>import('./dashboard.tsx').then(m=>({default:m.Dashboard})));
const Agenda=lazy(()=>import('./agenda.tsx').then(m=>({default:m.Agenda})));
const Clients=lazy(()=>import('./records.tsx').then(m=>({default:m.Clients})));
const Intake=lazy(()=>import('./intake.tsx').then(m=>({default:m.Intake})));
const Catalog=lazy(()=>import('./components/application/inventory.tsx').then(m=>({default:m.Catalog})));
const Finance=lazy(()=>import('./management.tsx').then(m=>({default:m.Finance})));
const Team=lazy(()=>import('./team.tsx').then(m=>({default:m.Users})));
const Settings=lazy(()=>import('./settings.tsx').then(m=>({default:m.Settings})));
const OperationsReport=lazy(()=>import('./operations-report.tsx').then(m=>({default:m.OperationsReport})));
const InspectionPage=lazy(()=>import('./inspection.tsx').then(m=>({default:m.InspectionPage})));
const Detail=lazy(()=>import('./job.tsx').then(m=>({default:m.Detail})));
const Estimate=lazy(()=>import('./components/application/estimate.tsx').then(m=>({default:m.Estimate})));
const GlobalSearch=lazy(()=>import('./components/application/global-search.tsx').then(m=>({default:m.GlobalSearch})));

function RouteLoading({dialog=false}:{dialog?:boolean}){
 return <section className="route-loading" role="status">{dialog?<h2 id="dialog-title">Carregando</h2>:<span>Carregando tela…</span>}</section>;
}
/** An interrupted asset download or a replaced deployment should not leave a
 * blank screen. Do not automatically reload or discard an unsaved form. */
class RouteBoundary extends Component<{children:ReactNode;onClose?:()=>void},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  if(!this.state.failed)return this.props.children;
  return <section className="card stack route-load-error" role="alert">
    {this.props.onClose?<h2 id="dialog-title">Não foi possível abrir</h2>:<h2>Não foi possível carregar esta tela</h2>}
    <p>Confira a conexão e tente novamente.</p>
    <Button variant="outline" onClick={this.props.onClose??(()=>{if(confirmLeaveDraft())location.reload();})}>{this.props.onClose?'Fechar':'Recarregar página'}</Button>
  </section>;
 }
}
const pages = [
  { id: 'patio', name: 'Pátio', icon: CarFront },
  { id: 'agenda', name: 'Agenda', icon: CalendarDays },
  { id: 'clientes', name: 'Clientes e veículos', icon: Contact },
  { id: 'catalogo', name: 'Peças e serviços', icon: Boxes },
  { id: 'caixa', name: 'Financeiro', icon: Wallet, admin: true },
  { id: 'relatorios', name: 'Indicadores', icon: BarChart3, admin: true },
  { id: 'equipe', name: 'Equipe', icon: Users, admin: true },
  { id: 'configuracoes', name: 'Configurações', icon: SettingsIcon, admin: true },
];
function Office({ route }: { route: string }) {
  const [page, id, version] = route.split('/');
  const [yardContext,setYardContext]=useState<YardContext>(defaultYardContext);
  const [demoEpoch,setDemoEpoch]=useState(0);
  const actorId=useRef<string|undefined>(undefined);
  const [s, set] = useState<State | null>(),
    [error, fail] = useState(''),
    [toast, notify] = useState(''),
    [loginNotice,setLoginNotice]=useState(''),
    [modal, open] = useState<ReactNode>(null),
    [menu, toggle] = useState(false),
    [expanded, expand] = useState(() => {
      const preference = safeSessionGet('office-rail');
      return preference ? preference === 'expanded' : matchMedia('(min-width:1280px)').matches;
    });
  const mobileMenu = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const [isMobile, setMobile] = useState(() => matchMedia('(max-width:767px)').matches);
  const [refreshing, setRefreshing] = useState(false);
  const previousRoute = useRef(route);
  const menuOpen = menu && isMobile;
  const closeMenu = (restoreFocus = true) => {
    toggle(false);
    if (restoreFocus) requestAnimationFrame(() => mobileMenu.current?.focus());
  };
  useEffect(() => {
    const query = matchMedia('(max-width:767px)');
    const change = () => { setMobile(query.matches); if (!query.matches) toggle(false); };
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    const frame = requestAnimationFrame(() => (navRef.current?.querySelector<HTMLElement>('[aria-current=page]') ?? navRef.current?.querySelector<HTMLElement>('a[href]'))?.focus({preventScroll:true}));
    const escape = (e: KeyboardEvent) => {
      if(e.key === 'Escape') { e.preventDefault(); closeMenu(); }
    };
    window.addEventListener('keydown', escape);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('keydown', escape); };
  }, [menuOpen]);
  const openSearch=()=>{if(menuOpen)closeMenu(false);open(<GlobalSearch/>);};
  useEffect(()=>{
    if(!s||s.me.passwordChangeRequired||modal)return;
    const shortcut=(event:KeyboardEvent)=>{
      if(event.key.toLowerCase()==='k'&&(event.ctrlKey||event.metaKey)&&!event.altKey){
        event.preventDefault();openSearch();
      }
    };
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  },[s?.me.id,modal,menuOpen]);
  type References=Pick<State,'referenceVersion'|'catalogReference'|'visualReference'|'servicesReference'>;
  const referenceCache=useRef<References|undefined>(undefined);
  const stateVersion=useRef<string|undefined>(undefined);
  const stateStale=useRef(false);
  const sequence = useRef(0);
  const session = useRef(0);
  const signedOut = useRef(false);
  function logout() {
    ++session.current;
    ++sequence.current;
    signedOut.current = true;
    actorId.current=undefined;
    setYardContext(defaultYardContext);
    set(null);
    referenceCache.current=undefined;
    stateVersion.current=undefined;stateStale.current=false;
    setRefreshing(false);
    close();
    toggle(false);
    notify('');
    setLoginNotice('');
    fail('');
  }
  const close = () => open(null);
  async function signOut(){
    await api('logout',{});clearDraftNavigation();logout();go('patio');
  }
  function applyDemo(config:DemoConfig,reset:boolean){
    const current=demoConfig(),changingScenario=config.scenario!==current.scenario;
    if(!reset&&!changingScenario&&config.role===current.role)return;
    if(!confirmLeaveDraft())return;
    if((reset||changingScenario)&&!window.confirm(reset?'Reiniciar este cenário? As alterações simuladas desta aba serão descartadas.':'Trocar de cenário? Os dados simulados deste cenário serão substituídos.'))return;
    try{selectDemo({...config,reset});}
    catch{notify('Não foi possível alterar a demonstração.');return;}
    ++session.current;++sequence.current;
    signedOut.current=false;actorId.current=undefined;
    referenceCache.current=undefined;stateVersion.current=undefined;stateStale.current=false;
    clearDraftNavigation();close();toggle(false);notify('');fail('');
    setYardContext(defaultYardContext);setDemoEpoch(value=>value+1);set(undefined);
    go('patio');void refresh();
  }
  async function refresh() {
    const n = ++sequence.current;
    setRefreshing(true);
    try {
      const known=referenceCache.current;
      const knownState=stateVersion.current;
      let response=await api<State|StateUnchanged>('state',undefined,known?.referenceVersion,knownState);
      if(n!==sequence.current)return;
      if('unchanged' in response){
        if(knownState&&response.stateVersion===knownState&&actorId.current){
          // Retain document identities, but let clock-based labels refresh.
          stateStale.current=false;
          set(previous=>previous?{...previous}:previous);
          fail('');return;
        }
        response=await api<State>('state');
      }
      let state=response;
      if(n!==sequence.current)return;
      if(state.referenceVersion&&state.catalogReference===undefined&&state.visualReference===undefined&&state.servicesReference===undefined){
        if(known?.referenceVersion===state.referenceVersion)state={...state,...known};
        else state=await api<State>('state');
      }
      if (n === sequence.current) {
        if(actorId.current&&actorId.current!==state.me.id){
          ++session.current;
          clearDraftNavigation();
          close();toggle(false);notify('');
          setYardContext(defaultYardContext);
          go('patio');
        }
        actorId.current=state.me.id;
        referenceCache.current=state.referenceVersion?{
          referenceVersion:state.referenceVersion,catalogReference:state.catalogReference,visualReference:state.visualReference,servicesReference:state.servicesReference,
        }:undefined;
        signedOut.current = false;
        stateVersion.current=state.stateVersion;stateStale.current=false;
        set(state);
        fail('');
      }
    } catch (e) {
      if (n !== sequence.current) return;
      if (e instanceof SessionEnd) logout();
      else {stateStale.current=true;fail('Falha ao atualizar. Confira a conexão e tente novamente.');}
    } finally {
      if (n === sequence.current) setRefreshing(false);
    }
  }
  async function mutate<T>(op: string, data: unknown) {
    const generation = session.current;
    if(stateStale.current)throw new ApiProblem('Atualize os dados antes de registrar outra alteração.',409);
    try {
      const result = await api<T>(op, data);
      if (generation !== session.current) throw new SessionEnd();
      await refresh();
      if (generation !== session.current) throw new SessionEnd();
      notify(stateStale.current?'Registro salvo. Atualize para conferir.':'Registro salvo');
      return result;
    } catch (e) {
      if (generation === session.current) {
        if (e instanceof SessionEnd) logout();
        else if (e instanceof ApiProblem && e.status===409) await refresh();
      }
      throw e;
    }
  }
  useEffect(() => {
    const sync = () => {
      if (signedOut.current) return;
      if (document.visibilityState === 'visible' && !document.querySelector('dialog[open]'))
        void refresh();
    };

    window.addEventListener('focus', sync);
    const timer = setInterval(sync, 30000);
    void refresh();
    return () => {
      clearInterval(timer);
      ++sequence.current;
      ++session.current;
      window.removeEventListener('focus', sync);
    };
  }, []);
  useEffect(() => {
    close();
    toggle(false);
    window.scrollTo(0, 0);
    if (previousRoute.current !== route) {
      previousRoute.current = route;
      const frame = requestAnimationFrame(() => document.getElementById('main-content')?.focus({preventScroll:true}));
      return () => cancelAnimationFrame(frame);
    }
  }, [route]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => notify(''), 2200);
      return () => clearTimeout(t);
    }
  }, [toast]);
  if (s === undefined)
    return (
      <div className="login">
        {error ? (
          <section className="connection-error stack" role="alert">
            <Logo />
            <h1>Não foi possível carregar sua oficina</h1>
            <p>{error}</p>
            <Button className="primary" disabled={refreshing} onClick={refresh}>{refreshing ? 'Conectando…' : 'Tentar novamente'}</Button>
          </section>
        ) : (
          <section className="loading" role="status" aria-label="Carregando oficina">
            <Logo />
            <i />
            <i />
            <i />
          </section>
        )}
      </div>
    );
  if (!s) return <RouteBoundary><Suspense fallback={<RouteLoading/>}><Login refresh={refresh} notice={loginNotice||undefined}/></Suspense></RouteBoundary>;
  const admin = s.me.role === 'admin';
  const job = s.jobs.find((j) => j.id === id);
  const appointment = s.appointments.find((a) => a.id === id);
  const title =
    page === 'entrada' || page === 'chegada' ? 'Nova entrada' : page==='primeiros-passos'?'Configurar oficina':pages.find((p) => p.id === page)?.name;
  const nav = pages.filter((p) => !p.admin || admin);
  const activePage = page === 'primeiros-passos'?'configuracoes':page === 'chegada' ? 'agenda' : ['ficha','entrada','inspecao','orcamento'].includes(page) ? 'patio' : page;
  const navGroups = [{label:'Oficina', items:nav.filter(p=>!p.admin)},{label:'Gestão', items:nav.filter(p=>p.admin)}].filter(group=>group.items.length);
  const date = new Date().toLocaleDateString('pt-BR', {
    timeZone:'America/Sao_Paulo',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return (
    <Context.Provider key={s.me.id+'-'+demoEpoch} value={{ s, admin, refresh, mutate, open, close, notify }}>
      <a className="skip-link" href="#main-content" onClick={e => { e.preventDefault(); document.getElementById('main-content')?.focus(); }}>Pular para o conteúdo</a>
      <div className={'office-shell' + (expanded ? ' rail-expanded' : '') + (menuOpen ? ' menu-open' : '')}>
      <div className="mobile no-print">
        <Logo />
        <div className="mobile-tools">
          <Button variant="outline" size="icon" aria-label="Buscar na oficina" aria-keyshortcuts="Control+K Meta+K" className="mobile-search-button" onClick={openSearch}><Search aria-hidden/></Button>
          <Button ref={mobileMenu} type="button" variant="outline" className="mobile-menu-button" aria-label={menuOpen ? 'Fechar menu' : 'Menu'} aria-expanded={menuOpen} aria-controls="office-nav" onClick={() => menuOpen ? closeMenu() : toggle(true)}>
            {menuOpen ? <X aria-hidden/> : <Menu aria-hidden/>}<span>{menuOpen ? 'Fechar menu' : 'Menu'}</span>
          </Button>
        </div>
      </div>
      {menuOpen && <div className="office-nav-scrim no-print" aria-hidden="true" onClick={() => closeMenu()} />}
      <nav ref={navRef} id="office-nav" aria-label="Menu principal" className={'rail no-print ' + (menuOpen ? 'show' : '')}>
        <div className="rail-brand" title={appName}><Logo /><Button variant="ghost" size="icon" className="icon rail-toggle" aria-label={expanded ? 'Recolher navegação' : 'Expandir navegação'} aria-expanded={expanded} onClick={() => { expand(!expanded); safeSessionSet('office-rail', expanded ? 'collapsed' : 'expanded'); }}>{expanded ? <PanelLeftClose aria-hidden /> : <PanelLeftOpen aria-hidden />}</Button></div>
        <div className="shop" title={s.shop}>
          <Building2 size={18} aria-hidden />
          <span>{s.shop}</span>
        </div>
        <Button variant="outline" className="rail-search" aria-label={expanded ? "Buscar Ctrl K" : "Buscar na oficina"} aria-keyshortcuts="Control+K Meta+K" onClick={openSearch}><Search aria-hidden/><span className="rail-search-label">Buscar</span>{' '}<kbd aria-hidden="true">Ctrl K</kbd></Button>
        <div className="links">
          {navGroups.map(group => (
            <div className="rail-group" key={group.label} role="group" aria-label={group.label}>
              <span className="rail-group-label" aria-hidden="true">{group.label}</span>
              {group.items.map(({ id, name, icon: Icon }) => (
                <a key={id} href={'#' + id} title={name} aria-label={name}
                  aria-current={activePage === id ? 'page' : undefined}
                  className={activePage === id ? 'active' : ''}
                  onClick={() => {
                    if (menuOpen) { closeMenu(false); if (route === id) requestAnimationFrame(() => document.getElementById('main-content')?.focus()); }
                  }}>
                  <Icon aria-hidden /><span>{name}</span>
                </a>
              ))}
            </div>
          ))}
        </div>
        <div className="profile">
          <span className="avatar">
            {s.me.name
              .split(' ')
              .map((n) => n[0])
              .slice(0, 2)
              .join('')}
          </span>
          <div className="grow">
            <b>{s.me.name}</b>
            <small>{admin ? 'Gestão' : 'Técnico'}</small>
          </div>
          <div className="profile-actions">
          <Button variant="ghost" aria-label="Sair"
            onClick={async () => {
              if(!confirmLeaveDraft()) return;
              try {
                await signOut();
              } catch {
                fail('Não foi possível encerrar a sessão.');
              }
            }}
          >
            <LogOut aria-hidden/><span>Sair</span>
          </Button>
          </div>
        </div>
      </nav>
      <main id="main-content" tabIndex={-1} inert={menuOpen} className={'work stack page-' + page}>
        <DemoToolbar config={demoConfig()} onOpen={()=>open(<DemoSettings initial={demoConfig()} onApply={applyDemo}/>)}/>
        {page !== 'inspecao' && (
          <header className="page-header between no-print">
            {page === 'ficha' ? (
              <a className="job-back-link" href="#patio"><ArrowLeft aria-hidden size={18}/>Pátio <span aria-hidden="true">/</span> <b>{job?.order?'Ordem de serviço':'Ficha de atendimento'}</b></a>
            ) : page==='orcamento'&&job ? (
              <a className="job-back-link" href={'#ficha/'+job.id}><ArrowLeft aria-hidden size={18}/>Ficha <span aria-hidden="true">/</span><b>{job.model}</b></a>
            ) : (
              <div className="page-title">
                {page === 'patio' && <small className="date">{date}</small>}
                <h1>{page === 'orcamento' ? 'Novo orçamento' : title}</h1>
              </div>
            )}
            <div className="row">
              {['patio','ficha','agenda'].includes(page) && <Button variant="outline" size="icon" className="icon shell-refresh" type="button" title={refreshing ? 'Atualizando dados' : 'Atualizar dados'} aria-label={refreshing ? 'Atualizando dados' : 'Atualizar dados'} disabled={refreshing} onClick={refresh}><RefreshCw aria-hidden className={refreshing ? 'is-refreshing' : ''} /></Button>}
              {page === 'patio' && <Button className="primary" onClick={() => go('entrada')}><Plus aria-hidden/>Nova entrada</Button>}
              {(page === 'entrada' || page === 'chegada') && <Button variant="outline" onClick={() => go(page === 'chegada' ? 'agenda' : 'patio')}>Cancelar</Button>}
            </div>
          </header>
        )}
        {error && (
          <div className="error shell-error" role="alert"><p>{error}</p><Button variant="outline" disabled={refreshing} onClick={refresh}>Tentar atualizar</Button></div>
        )}
        <RouteBoundary key={route}><Suspense fallback={<RouteLoading/>}>
        {page === 'patio' ? (
          <><FirstSteps key={s.me.id} state={s}/><Dashboard context={yardContext} onContextChange={setYardContext}/></>
        ) : page === 'agenda' ? (
          <Agenda initialView={id==='retornos'?'Retornos':id==='recomendacoes'?'Recomendações':'Semana'} initialVehicleId={id==='veiculo'?version:undefined}/>
        ) : page === 'chegada' && appointment ? (
          appointment.status === 'scheduled' && String(appointment.version) === version ? (
            <Intake key={route} vehicleId={appointment.vehicleId} appointment={appointment} />
          ) : (
            <a href={appointment.jobId ? '#ficha/' + appointment.jobId : '#agenda'}>
              {appointment.jobId
                ? 'Veículo já recebido. Abrir ficha'
                : 'O horário mudou. Voltar à agenda'}
            </a>
          )
        ) : page === 'entrada' ? (
          <Intake key={route} vehicleId={id} />
        ) : page === 'clientes' ? (
          <Clients key={route} initialVehicleId={id==='veiculo'?version:undefined} initialClientId={id==='cliente'?version:undefined}/>
        ) : page === 'catalogo' ? (
          <Catalog key={route} initialItemId={id==='item'?version:undefined}/>
        ) : page === 'caixa' && admin ? (
          <Finance />
        ) : page === 'relatorios' && admin ? (
          <OperationsReport/>
        ) : page === 'equipe' && admin ? (
          <Team />
        ) : page === 'primeiros-passos' && admin ? (
          <Settings key='onboarding' mode='onboarding'/>
        ) : page === 'configuracoes' && admin ? (
          <Settings key='settings'/>
        ) : page === 'inspecao' && job ? (
          <InspectionPage key={id} j={job} />
        ) : page === 'orcamento' && job && admin ? (
          <section className="quote-editor stack">
            <Estimate key={id} j={job} standalone />
          </section>
        ) : page === 'ficha' && job ? (
          <Detail key={id} j={job} />
        ) : (
          <Empty>Registro indisponível.</Empty>
        )}
        </Suspense></RouteBoundary>
      </main>
      </div>
      {modal && <Dialog close={close} focusKey={modal}><RouteBoundary onClose={close}><Suspense fallback={<RouteLoading dialog/>}>{modal}</Suspense></RouteBoundary></Dialog>}
      {toast && (
        <div className="toast no-print" role="status">
          {toast}
        </div>
      )}
    </Context.Provider>
  );
}
function App() {
  const [route, set] = useState(location.hash.slice(1) || 'patio');
  useEffect(()=>listenGuardedHashRoute(set),[]);
  return route.startsWith('cliente/') ? (
    <RouteBoundary key={route}><Suspense fallback={<div className="login"><RouteLoading/></div>}><DemoPortalBanner/><Customer key={route} token={route.slice(8)} /></Suspense></RouteBoundary>
  ) : (
    <Office route={route} />
  );
}
createRoot(document.getElementById('root')!).render(<App />);
