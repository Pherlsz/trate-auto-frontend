import { useEffect, useState, useRef } from 'react';
import { ArrowLeft, ArrowRight, CircleAlert, LoaderCircle } from 'lucide-react';
import { AuthMediaCarousel } from '@/components/application/auth/auth-media-carousel';
import { LinkButton } from '@/components/base/buttons/link-button';
import { Button as BoardButton } from '@/components/base/buttons/button';
import './login-v7.css';
import { appName } from '../shared/domain.ts';
import { Logo } from './ui.tsx';
import { Button } from '@/components/ui/button';
import { demoConfig,selectDemo } from './demo/api';
import { DemoChoiceFields,type DemoConfig } from './demo/demo-controls';
const loginScenes = [
  {src:'/brand/login-arrival.png?rev=9a45696f8e',videoSrc:'/brand/login-arrival.mp4?rev=9a45696f8e',srcSet:'/brand/login-arrival-480.png?rev=9a45696f8e 480w, /brand/login-arrival.png?rev=9a45696f8e 720w',webpSrcSet:'/brand/login-arrival-480.webp?rev=9a45696f8e 480w, /brand/login-arrival.webp?rev=9a45696f8e 720w',sizes:'(min-width: 900px) 54vw, 0px', step:'Recepção', title:'Entrada do veículo', description:'Consulte o histórico e registre a entrada.'},
  {src:'/brand/login-service.png?rev=867cd52181',videoSrc:'/brand/login-service.mp4?rev=867cd52181',srcSet:'/brand/login-service-480.png?rev=867cd52181 480w, /brand/login-service.png?rev=867cd52181 720w',webpSrcSet:'/brand/login-service-480.webp?rev=867cd52181 480w, /brand/login-service.webp?rev=867cd52181 720w',sizes:'(min-width: 900px) 54vw, 0px', step:'Vistoria', title:'Vistoria e orçamento', description:'Registre a vistoria, prepare o orçamento e acompanhe a execução.'},
  {src:'/brand/login-delivery.png?rev=f6aa21de67',videoSrc:'/brand/login-delivery.mp4?rev=f6aa21de67',srcSet:'/brand/login-delivery-480.png?rev=f6aa21de67 480w, /brand/login-delivery.png?rev=f6aa21de67 720w',webpSrcSet:'/brand/login-delivery-480.webp?rev=f6aa21de67 480w, /brand/login-delivery.webp?rev=f6aa21de67 720w',sizes:'(min-width: 900px) 54vw, 0px', step:'Entrega', title:'Entrega e pós-serviço', description:'Registre a entrega e acompanhe pagamentos, garantias e retornos.'},
];
function MobileWorkshop(){
  // On phones the form never waits for video. The approved first scene is
  // reused as a single static crop, with native format fallback.
  const scene=loginScenes[0];
  const [pngOnly,setPngOnly]=useState(false);
  return <div className="auth-mobile-scene" aria-hidden="true">
    <picture key={pngOnly?'png':'webp'}>
      {!pngOnly&&<source type="image/webp" srcSet={scene.webpSrcSet} sizes="(max-width: 480px) 90vw, 410px"/>}
      <img src={scene.src} srcSet={scene.srcSet} sizes="(max-width: 480px) 90vw, 410px" alt="" width={720} height={900} decoding="async" onError={({currentTarget})=>{if(!pngOnly&&/\.webp(?:\?|$)/.test(currentTarget.currentSrc))setPngOnly(true);}}/>
    </picture>
    <span>Da recepção à entrega</span>
  </div>;
}
function LoginMedia({formFocused}:{formFocused:boolean}){
  const [index,setIndex]=useState(0),[selected,setSelected]=useState(0),[controlsFocused,setControlsFocused]=useState(false),[manualSelection,setManualSelection]=useState(false);
  return <aside className="auth-scene" aria-label="Trate Auto, da recepção à entrega">
    <div className="auth-picture" aria-hidden="true">
      <AuthMediaCarousel slides={loginScenes} selectedIndex={selected} onIndexChange={setIndex} onAdvance={setSelected} interval={6500} paused={controlsFocused||formFocused||manualSelection} className="auth-carousel"/>
    </div>
    <div className="auth-caption">
      <div key={index} className="auth-caption-copy">
        <p className="auth-caption-title">{loginScenes[index].title}</p>
        <p className="auth-caption-description">{loginScenes[index].description}</p>
      </div>
      <div className="auth-carousel-control">
        <p className="auth-scene-instruction" id="auth-scene-instruction">Escolha uma etapa para fixar a cena.</p>
        <div className="auth-scene-select" role="group" aria-label="Escolher cena da oficina" aria-describedby="auth-scene-instruction"
          onFocusCapture={()=>setControlsFocused(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))setControlsFocused(false);}}>
          {loginScenes.map((scene,i)=><BoardButton key={scene.src} type="button" variant="ghost" aria-pressed={index===i} className="auth-scene-tab" onClick={()=>{setManualSelection(true);setSelected(i);}}>
            <span className="auth-scene-tab-number">{String(i+1).padStart(2,'0')}</span><span>{scene.step}</span>
          </BoardButton>)}
        </div>

      </div>
    </div>
  </aside>;
}
export function Login({ refresh, notice }: { refresh: () => Promise<void>; notice?: string }) {
  const [config,setConfig]=useState<DemoConfig>(()=>demoConfig());
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[formFocused,setFormFocused]=useState(false);
  const inFlight=useRef(false),alertRef=useRef<HTMLParagraphElement>(null);
  const [desktop,setDesktop]=useState(()=>matchMedia('(min-width: 900px)').matches);
  useEffect(()=>{
    document.title='Explorar demonstração | '+appName;
    return()=>{document.title=appName+' | Demonstração';};
  },[]);
  useEffect(()=>{if(error)alertRef.current?.focus();},[error]);
  useEffect(()=>{
    const media=matchMedia('(min-width: 900px)');
    const update=()=>setDesktop(media.matches);
    media.addEventListener('change',update);return()=>media.removeEventListener('change',update);
  },[]);
  async function enter(){
    if(inFlight.current)return;
    inFlight.current=true;setBusy(true);setError('');
    try{selectDemo(config);await refresh();}
    catch{setError('Não foi possível iniciar a demonstração. Tente novamente.');}
    finally{inFlight.current=false;setBusy(false);}
  }
  return (
    <main className="login-screen">
      <a className="skip-link" href="#login-title" onClick={e=>{e.preventDefault();document.getElementById('login-title')?.focus();}}>Ir ao formulário de acesso</a>
      <div className="auth-stage"><div className="auth-panel"><header className="login-header">
        <Logo/>
        <LinkButton href="/" leadingIcon={ArrowLeft} variant="secondary">Voltar ao site</LinkButton>
      </header>
      {!desktop&&<MobileWorkshop/>}
      <div className="auth-content" onFocusCapture={()=>setFormFocused(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFormFocused(false);}}>
        <section className="trate-auth-card demo-entry-card" aria-labelledby="login-title">
          <span className="demo-indicator">Demonstração · dados fictícios</span>
          <h1 id="login-title" tabIndex={-1}>Explore a oficina.</h1>
          <p>Escolha um cenário e entre com o perfil que quer conhecer. Não é necessário cadastro.</p>
          <form aria-label="Entrar na demonstração" aria-busy={busy} onSubmit={event=>{event.preventDefault();void enter();}}>
            <DemoChoiceFields value={config} onChange={setConfig} disabled={busy}/>
            {error?<p className="error auth-error" role="alert" tabIndex={-1} ref={alertRef}><CircleAlert size={20} aria-hidden="true" className="auth-error-icon"/><span>{error}</span></p>:notice?<p className="auth-login-notice" role="status">{notice}</p>:null}
            <Button type="submit" disabled={busy} className="primary"><span className="auth-submit-content">{busy&&<LoaderCircle className="auth-submit-spinner" size={19} aria-hidden="true"/>}{busy?'Iniciando…':'Explorar demonstração'}{!busy&&<ArrowRight size={20} aria-hidden="true"/>}</span></Button>
            <p className="demo-entry-note">Use apenas dados fictícios. Recarregar reinicia a demonstração; nenhum pagamento ou mensagem é enviado.</p>
          </form>
        </section>
      </div>
      </div>{desktop&&<LoginMedia formFocused={formFocused}/>}
      </div>
      <span className="sr-only" role="status">{busy?'Aguarde. Iniciando demonstração.':''}</span>
    </main>
  );
}
