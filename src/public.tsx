import { useEffect, useState, useRef } from 'react';
import { ArrowLeft, ArrowRight, CircleAlert, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { AuthCard } from '@/components/application/auth/auth-card';
import { AuthMediaCarousel } from '@/components/application/auth/auth-media-carousel';
import { LinkButton } from '@/components/base/buttons/link-button';
import { Button as BoardButton } from '@/components/base/buttons/button';
import { I18nProvider } from 'react-aria-components';
import './login-v7.css';
import { appName } from '../shared/domain.ts';
import { Logo, api, ApiProblem } from './ui.tsx';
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
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[show,setShow]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[formFocused,setFormFocused]=useState(false);
  const inFlight=useRef(false),alertRef=useRef<HTMLParagraphElement>(null),emailRef=useRef<HTMLInputElement>(null),passwordRef=useRef<HTMLInputElement>(null);
  const [passwordId,setPasswordId]=useState('login-password');
  const localDemo=location.hostname==='127.0.0.1'||location.hostname==='localhost';
  useEffect(()=>{
    document.title='Entrar | '+appName;
    return()=>{document.title=appName+' | Gestão de oficinas';};
  },[]);
  useEffect(()=>{if(error)alertRef.current?.focus();},[error]);
  useEffect(()=>{if(passwordRef.current?.id)setPasswordId(passwordRef.current.id);},[]);
  // Credential managers may update the real fields without dispatching an
  // input event. Adopt those values before a controlled React render.
  function syncCredentials(overrides?:{email?:string;password?:string}){
    const nextEmail=overrides?.email??emailRef.current?.value;
    const nextPassword=overrides?.password??passwordRef.current?.value;
    if(nextEmail!==undefined)setEmail(nextEmail);
    if(nextPassword!==undefined)setPassword(nextPassword);
  }
  async function submit(data:FormData){
    if(inFlight.current)return;
    // Read the real fields so browser autofill and password managers remain useful.
    const credentials={email:String(data.get('email')??''),password:String(data.get('password')??'')};
    syncCredentials(credentials);
    inFlight.current=true;setBusy(true);setError('');
    try{
      await api('login',credentials);
      setPassword('');setShow(false);
      await refresh();
    }catch(e){
      setPassword('');setShow(false);
      setError(e instanceof ApiProblem&&e.status===401?
        'E-mail ou senha incorretos. Confira os dados e tente novamente.':
        e instanceof ApiProblem&&e.status===429?
        'Muitas tentativas. Aguarde um minuto e tente novamente.':
        e instanceof ApiProblem&&e.status===400?
        'Confira o formato do e-mail e os campos informados.':
        'Não foi possível entrar agora. Verifique a conexão e tente novamente.');
    }finally{inFlight.current=false;setBusy(false);}
  }
  const [desktop,setDesktop]=useState(()=>matchMedia('(min-width: 900px)').matches);
  useEffect(()=>{
    const media=matchMedia('(min-width: 900px)');
    const update=()=>{syncCredentials();setDesktop(media.matches);};
    media.addEventListener('change',update);return()=>media.removeEventListener('change',update);
  },[]);
  return (
    <main className="login-screen">
      <a className="skip-link" href="#login-title" onClick={e=>{e.preventDefault();document.getElementById('login-title')?.focus();}}>Ir ao formulário de acesso</a>
      <div className="auth-stage"><div className="auth-panel"><header className="login-header">
        <Logo/>
        <LinkButton href="/" leadingIcon={ArrowLeft} variant="secondary">Voltar ao site</LinkButton>
      </header>
      {!desktop&&<MobileWorkshop/>}
      <div className="auth-content" onFocusCapture={()=>{syncCredentials();setFormFocused(true);}} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget)){syncCredentials();setFormFocused(false);}}}><I18nProvider locale="pt-BR">
        <AuthCard className="trate-auth-card"
          title="Acesso à oficina" titleId="login-title" formLabel="Entrar na oficina"
          description="Entre com seus dados cadastrados." onSubmit={submit}
          submitLabel={<span className="auth-submit-content">{busy&&<LoaderCircle className="auth-submit-spinner" size={19} aria-hidden="true"/>}{busy?'Entrando…':'Entrar'}{!busy&&<ArrowRight size={20} aria-hidden="true"/>}</span>} submitting={busy}
          emailProps={{label:'E-mail',placeholder:'nome@oficina.com.br',inputMode:'email',autoComplete:'username',autoCapitalize:'none',spellCheck:'false',maxLength:150,value:email,onChange:value=>syncCredentials({email:value}),ref:emailRef,fieldClassName:'ds-board-field auth-field'}}
          passwordProps={{label:'Senha',placeholder:'Sua senha',id:'login-password',type:show?'text':'password',autoComplete:'current-password',autoCapitalize:'none',spellCheck:'false',maxLength:128,value:password,onChange:value=>syncCredentials({password:value}),ref:passwordRef,fieldClassName:'ds-board-field auth-field',trailingAddon:
            <BoardButton type="button" variant="ghost" iconOnly leadingIcon={show?EyeOff:Eye} aria-label={show?'Ocultar senha':'Mostrar senha'} aria-controls={passwordId} disabled={busy} onClick={()=>{syncCredentials();setShow(v=>!v);}} className="auth-eye"/>}}
          beforeSubmit={error?<p className="error auth-error" role="alert" tabIndex={-1} ref={alertRef}><CircleAlert size={20} aria-hidden="true" className="auth-error-icon"/><span>{error}</span></p>:notice?<p className="auth-login-notice" role="status">{notice}</p>:undefined}
          footnote={<><span><strong className="auth-help-title">Sem acesso?</strong> Fale com a gestão da sua oficina.</span>{localDemo&&<span className="auth-demo">Demonstração local · dados fictícios.</span>}</>}
        />
      </I18nProvider></div>
      </div>{desktop&&<LoginMedia formFocused={formFocused}/>}
      </div>
      <span className="sr-only" role="status">{busy?'Aguarde. Validando seu acesso.':''}</span>
    </main>
  );
}
