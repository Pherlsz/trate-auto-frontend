import { useState } from 'react';
import { ArrowRight, Check, CarFront, ContactRound, Wrench } from 'lucide-react';
import { ButtonLink } from '@/components/base/buttons/button';
import { LinkButton } from '@/components/base/buttons/link-button';
import type { State } from '../../../shared/domain';

/** First-use guidance for a real provisioned workshop. Each item points to an existing flow. */
export function FirstSteps({ state }: { state: State }) {
  const key = 'trate-first-steps:' + state.me.id;
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem(key) === 'hidden'; } catch { return false; } });
  function setVisible(visible: boolean) {
    setCollapsed(!visible);
    try { if (visible) localStorage.removeItem(key); else localStorage.setItem(key, 'hidden'); } catch { /* optional display preference */ }
  }
  if (state.me.role !== 'admin' || state.jobs.length > 0) return null;
  if (collapsed) return <div className="first-steps-collapsed"><LinkButton onClick={() => setVisible(true)}>Primeiros passos</LinkButton></div>;
  const steps = [
    { label: 'Primeiro atendimento', description: 'Registre a chegada, o km e o relato do cliente. Cadastre o veículo durante a entrada, se precisar.', href: '#entrada', done: false, icon: CarFront, action: 'Registrar entrada' },
    { label: 'Cliente e veículo', description: 'Reaproveite cadastros nas próximas visitas.', href: '#clientes', done: state.clients.length > 0 && state.vehicles.length > 0, icon: ContactRound, action: 'Ver clientes' },
    { label: 'Peças e serviços', description: 'Cadastre os itens que cobra. Um serviço também pode ser cadastrado no primeiro orçamento.', href: '#catalogo', done: state.items.length > 0, icon: Wrench, action: 'Ver catálogo' },
  ];
  return (
    <section className="card first-steps" aria-labelledby="first-steps-title">
      <div className="first-steps-heading">
        <div><small>Primeiros passos</small><h2 id="first-steps-title">Receba o primeiro veículo</h2><p>Cadastre agora ou <a href="#primeiros-passos">configure a oficina e o valor-hora</a> antes de começar.</p></div>
        <LinkButton variant="secondary" onClick={() => setVisible(false)}>Agora não</LinkButton>
      </div>
      <div className="first-steps-grid">
        {steps.map(({label,description,href,done,icon:Icon,action})=>(
          <article className="first-step" key={label}>
            <div className="first-step-icon" data-done={done}><Icon aria-hidden size={23}/></div>
            <div><h3>{label}</h3>{done && <span className="first-step-done"><Check aria-hidden size={15}/>Já cadastrado</span>}<p>{description}</p></div>
            <ButtonLink href={href} className="first-step-action" variant={href==='#entrada'?'primary':'secondary'} trailingIcon={ArrowRight}>{action}</ButtonLink>
          </article>
        ))}
      </div>
    </section>
  );
}
