import { useEffect, useState, useRef } from 'react';
import { ArrowLeft, ArrowRight, CircleAlert, LoaderCircle } from 'lucide-react';
import { LoginWorkshopArt } from '@/components/application/auth/login-workshop-art';
import { LinkButton } from '@/components/base/buttons/link-button';
import './login.css';
import { appName } from '../shared/domain.ts';
import { Logo } from './ui.tsx';
import { Button } from '@/components/ui/button';
import { demoConfig,selectDemo } from './demo/api';
import { DemoChoiceFields,type DemoConfig } from './demo/demo-controls';
export function Login({ refresh, notice }: { refresh: () => Promise<void>; notice?: string }) {
  const [config,setConfig]=useState<DemoConfig>(()=>demoConfig());
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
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
      <div className="auth-content">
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
      </div>{desktop&&<LoginWorkshopArt/>}
      </div>
      <span className="sr-only" role="status">{busy?'Aguarde. Iniciando demonstração.':''}</span>
    </main>
  );
}
