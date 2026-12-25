import { Illustration } from '@/illustrations';

/** A decorative, finite-motion workbench; no video, timers or form state. */
const parts = [
  { name: 'brake-rotor', label: 'Freios', tone: 'steel' },
  { name: 'shock-absorber', label: 'Suspensão', tone: 'paper' },
  { name: 'oil-filter', label: 'Lubrificação', tone: 'sand' },
  { name: 'alternator', label: 'Elétrica', tone: 'paper' },
  { name: 'battery', label: 'Bateria', tone: 'paper' },
  { name: 'air-filter', label: 'Filtros', tone: 'sand' },
  { name: 'wheel', label: 'Rodas', tone: 'steel' },
  { name: 'diagnostics', label: 'Diagnóstico', tone: 'steel' },
  { name: 'clutch-kit', label: 'Transmissão', tone: 'sand' },
  { name: 'water-pump', label: 'Arrefecimento', tone: 'paper' },
  { name: 'brake-caliper', label: 'Pinça de freio', tone: 'paper' },
  { name: 'steering-rack', label: 'Direção', tone: 'steel' },
] as const;

export function LoginWorkshopArt() {
  return (
    <aside className="auth-workbench" aria-hidden="true">
      <div className="auth-workbench-inner">
        <div className="auth-parts-grid">
          {parts.map(({ name, label, tone }) => (
            <div className="auth-part" data-tone={tone} key={name}>
              <Illustration name={name} width={128} height={112} sizes="(min-width: 1440px) 128px, 96px" />
              <span>{label}</span>
            </div>
          ))}
          <div className="auth-car-bay">
            <span className="auth-bay-label">Trate Auto</span>
            <div className="auth-bay-orbit" />
            <picture className="auth-bay-car">
              <source type="image/webp" srcSet="/brand/trate-auto-coupe-vector-192.webp 192w, /brand/trate-auto-coupe-vector-384.webp 384w" sizes="(min-width: 1440px) 340px, 24vw" />
              <img src="/brand/trate-auto-coupe-vector-384.png" alt="" width={384} height={192} decoding="async" draggable={false} />
            </picture>
          </div>
        </div>
        <p className="auth-workbench-caption">Vistoria<span />Orçamento<span />Execução<span />Entrega</p>
      </div>
    </aside>
  );
}
