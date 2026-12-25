import { lazy, Suspense, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  CarFront,
  ClipboardList,
  History as HistoryIcon,
  Wallet,
  ScanLine,
  RotateCcw,
  Check,
  X,
  ChevronDown,
} from 'lucide-react';
import { Button } from '@/components/base/buttons/button';
import { Carousel, CarouselItem, type CarouselApi } from '@/components/base/carousel/carousel';
import { PillTab, PillTabList } from '@/components/base/tabs/pill-tab';
import { Chip } from '@/components/base/badges/chip';
import {
  Dropdown,
  DropdownTrigger,
  DropdownPopover,
  DropdownItem,
} from '@/components/base/dropdown/dropdown';
import { Divider } from '@/components/base/divider/divider';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/base/segmented-control/segmented-control';
import { ProgressTrack } from '@/components/base/progress/progress';
import { Plate } from '@/plate';
import argo128 from '@/assets/illustrations/png/visual-group-fiat-argo-w128.png';
import argo256 from '@/assets/illustrations/png/visual-group-fiat-argo-w256.png';
import argo512 from '@/assets/illustrations/png/visual-group-fiat-argo-w512.png';
import argo768 from '@/assets/illustrations/png/visual-group-fiat-argo-w768.png';
import argoWebp128 from '@/assets/illustrations/marketing/visual-group-fiat-argo-w128.webp';
import argoWebp256 from '@/assets/illustrations/marketing/visual-group-fiat-argo-w256.webp';
import argoWebp512 from '@/assets/illustrations/marketing/visual-group-fiat-argo-w512.webp';
import argoWebp768 from '@/assets/illustrations/marketing/visual-group-fiat-argo-w768.webp';
import onix128 from '@/assets/illustrations/png/visual-group-chevrolet-onix-g1-w128.png';
import onix256 from '@/assets/illustrations/png/visual-group-chevrolet-onix-g1-w256.png';
import onix512 from '@/assets/illustrations/png/visual-group-chevrolet-onix-g1-w512.png';
import onix768 from '@/assets/illustrations/png/visual-group-chevrolet-onix-g1-w768.png';
import onixWebp128 from '@/assets/illustrations/marketing/visual-group-chevrolet-onix-g1-w128.webp';
import onixWebp256 from '@/assets/illustrations/marketing/visual-group-chevrolet-onix-g1-w256.webp';
import onixWebp512 from '@/assets/illustrations/marketing/visual-group-chevrolet-onix-g1-w512.webp';
import onixWebp768 from '@/assets/illustrations/marketing/visual-group-chevrolet-onix-g1-w768.webp';
import polo128 from '@/assets/illustrations/png/visual-group-volkswagen-polo-2018-w128.png';
import polo256 from '@/assets/illustrations/png/visual-group-volkswagen-polo-2018-w256.png';
import polo512 from '@/assets/illustrations/png/visual-group-volkswagen-polo-2018-w512.png';
import polo768 from '@/assets/illustrations/png/visual-group-volkswagen-polo-2018-w768.png';
import poloWebp128 from '@/assets/illustrations/marketing/visual-group-volkswagen-polo-2018-w128.webp';
import poloWebp256 from '@/assets/illustrations/marketing/visual-group-volkswagen-polo-2018-w256.webp';
import poloWebp512 from '@/assets/illustrations/marketing/visual-group-volkswagen-polo-2018-w512.webp';
import poloWebp768 from '@/assets/illustrations/marketing/visual-group-volkswagen-polo-2018-w768.webp';
import filter from '@/assets/illustrations/png/air-filter-w128.png';
import maintenance from '@/assets/illustrations/png/maintenance-w128.png';
import drawer from '@/assets/illustrations/png/cash-drawer-w512.png';

function InspectionUnavailable({ go }: { go: (destination: number) => void }) {
  return (
    <div className="split inspection-loading">
      <div>
        <h2>Vistoria indisponível</h2>
        <p role="status">Não foi possível carregar a vistoria. As outras abas continuam disponíveis.</p>
        <div className="decision">
          <Button className="action" onClick={() => go(0)}>
            Voltar ao pátio
          </Button>
          <Button
            className="action secondary"
            variant="secondary"
            onClick={() => window.location.reload()}
          >
            Recarregar demonstração
          </Button>
        </div>
      </div>
    </div>
  );
}
const Inspection = lazy(() =>
  import('./inspection-demo').catch(() => ({ default: InspectionUnavailable })),
);

const features = [
  ['Pátio', CarFront],
  ['Orçamento', ClipboardList],
  ['Vistoria', ScanLine],
  ['Histórico', HistoryIcon],
  ['Financeiro', Wallet],
] as const;
const cars = [
  {
    model: 'Fiat Argo',
    photo: argo512,
    thumbnail: argo128,
    thumbnailWebp: argoWebp128,
    srcSet: `${argo256} 256w, ${argo512} 512w, ${argo768} 768w`,
    webpSrcSet: `${argoWebp256} 256w, ${argoWebp512} 512w, ${argoWebp768} 768w`,
    plate: 'FLW2D22',
    style: 'mercosul-commercial',
    name: 'Bruna Lopes',
    status: 'Aguardando aprovação',
    action: 'Ver orçamento',
    index: 1,
    detail: 'Revisão preventiva e filtro de ar',
    value: 'R$ 349,00',
  },
  {
    model: 'Chevrolet Onix',
    photo: onix512,
    thumbnail: onix128,
    thumbnailWebp: onixWebp128,
    srcSet: `${onix256} 256w, ${onix512} 512w, ${onix768} 768w`,
    webpSrcSet: `${onixWebp256} 256w, ${onixWebp512} 512w, ${onixWebp768} 768w`,
    plate: 'FLW4D24',
    style: 'mercosul-private',
    name: 'Camila Rocha',
    status: 'Em avaliação',
    action: 'Abrir vistoria',
    index: 2,
    detail: 'Diagnóstico eletrônico',
    value: '60.210 km',
  },
  {
    model: 'Volkswagen Polo',
    photo: polo512,
    thumbnail: polo128,
    thumbnailWebp: poloWebp128,
    srcSet: `${polo256} 256w, ${polo512} 512w, ${polo768} 768w`,
    webpSrcSet: `${poloWebp256} 256w, ${poloWebp512} 512w, ${poloWebp768} 768w`,
    plate: 'FLW1D21',
    style: 'mercosul-private',
    name: 'Ícaro Neves',
    status: 'Pronto para retirar',
    action: 'Ver caixa da oficina',
    index: 4,
    detail: 'Inspeção de saída e entrega',
    value: 'R$ 320,90',
  },
] as const;

// Compact transport formats for exactly these three reviewed illustrations.
// PNG remains a real responsive fallback; no change to the vehicle catalog.
function CarPicture({
  car,
  sizes,
  scene = false,
}: {
  car: (typeof cars)[number];
  sizes: string;
  scene?: boolean;
}) {
  return (
    <picture className="vehicle-picture">
      <source type="image/webp" srcSet={car.webpSrcSet} sizes={sizes} />
      <img
        src={car.photo}
        srcSet={car.srcSet}
        sizes={sizes}
        alt=""
        data-current={scene || undefined}
        fetchPriority={scene ? 'high' : undefined}
        decoding="async"
      />
    </picture>
  );
}

type Decision = 'Aprovado' | 'Recusado' | null;
type Go = (index: number) => void;

function Yard({
  decision,
  go,
  vehicle,
  setVehicle,
}: {
  decision: Decision;
  go: Go;
  vehicle: number;
  setVehicle: (i: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const car = cars[vehicle];
  const status = (i: number) =>
    i === 0 && decision ? 'Orçamento ' + decision.toLowerCase() : cars[i].status;
  const label = (i: number) => (
    <>
      <picture className="transport-picture">
        <source type="image/webp" srcSet={cars[i].thumbnailWebp} />
        <img src={cars[i].thumbnail} alt="" decoding="async" />
      </picture>
      <span>
        {cars[i].model}
        <small>{status(i)}</small>
      </span>
    </>
  );
  return (
    <div className="yard">
      <div className="yard-heading">
        <h2>Pátio da oficina</h2>
        <p>{cars.length} veículos · Selecione um atendimento</p>
      </div>
      <div className="fleet" role="group" aria-label="Selecione um veículo do pátio">
        {cars.map((c, i) => (
          <Button
            key={c.model}
            variant="secondary"
            className="car-pick"
            aria-pressed={i === vehicle}
            onClick={() => setVehicle(i)}
          >
            {label(i)}
          </Button>
        ))}
      </div>
      <div className="vehicle-choice">
        <Dropdown isOpen={open} onOpenChange={setOpen}>
          <DropdownTrigger aria-label={'Selecionar veículo, ' + car.model} className="vehicle-trigger">
            <CarFront size={20} aria-hidden />
            {car.model}
            <ChevronDown size={20} aria-hidden />
          </DropdownTrigger>
          <DropdownPopover aria-label="Veículos no pátio" className="mobile-links vehicle-list">
            {cars.map((c, i) => (
              <DropdownItem
                key={c.model}
                selected={i === vehicle}
                onSelect={() => {
                  setVehicle(i);
                  setOpen(false);
                }}
              >
                {label(i)}
              </DropdownItem>
            ))}
          </DropdownPopover>
        </Dropdown>
      </div>
      <div className="car-scene">
        <CarPicture
          key={car.model}
          car={car}
          sizes="(max-width: 480px) 256px, (max-width: 735px) 330px, (max-width: 1080px) 46vw, 430px"
          scene
        />
      </div>
      <div className="job-detail" aria-live="polite" aria-atomic="true">
        <Chip
          key={status(vehicle)}
          color={
            !vehicle && !decision ? 'yellow' : decision === 'Recusado' && !vehicle ? 'rose' : 'cyan'
          }
        >
          {status(vehicle)}
        </Chip>
        <h2 key={car.model}>{car.model}</h2>
        <div className="owner" key={car.plate}>
          <Plate value={car.plate} plateStyle={car.style} />
          {car.name}
        </div>
        <Divider />
        <p key={car.detail}>{car.detail}</p>
        <strong key={car.value}>{car.value}</strong>
        <Button className="action" trailingIcon={ArrowRight} onClick={() => go(car.index)}>
          {car.action}
        </Button>
      </div>
    </div>
  );
}

function Quote({
  decision,
  decide,
  go,
}: {
  decision: Decision;
  decide: (value: Decision) => void;
  go: Go;
}) {
  return (
    <div className="split quote">
      <div className="quote-car">
        <h2>Orçamento do Fiat Argo</h2>
        <p>Confira a proposta e simule a resposta do cliente.</p>
        <CarPicture car={cars[0]} sizes="(max-width: 735px) 70vw, 430px" />
      </div>
      <div className="receipt" data-decision={decision}>
        <div>
          <img src={maintenance} alt="" />
          <span>
            Revisão preventiva<small>Serviço</small>
          </span>
          <b>R$ 290,00</b>
        </div>
        <Divider />
        <div>
          <img src={filter} alt="" />
          <span>
            Filtro de ar<small>1 peça</small>
          </span>
          <b>R$ 59,00</b>
        </div>
        <Divider />
        <div className="total">
          Total <strong>R$ 349,00</strong>
        </div>
        <p role="status">
          <span key={decision ?? 'pending'}>
            {decision === 'Aprovado' && <Check size={17} aria-hidden />}
            {decision === 'Recusado' && <X size={17} aria-hidden />}
            {decision ? decision + ' na demonstração.' : 'Demonstração com dados fictícios'}
          </span>
        </p>
        <div className="decision">
          {decision ? (
            <>
              <Button className="action" leadingIcon={ArrowLeft} onClick={() => go(0)}>
                Ver pátio
              </Button>
              <Button
                className="action secondary"
                variant="secondary"
                leadingIcon={RotateCcw}
                onClick={() => decide(null)}
              >
                Reiniciar
              </Button>
            </>
          ) : (
            <>
              <Button className="action" leadingIcon={Check} onClick={() => decide('Aprovado')}>
                Aprovar
              </Button>
              <Button
                className="action secondary"
                variant="secondary"
                onClick={() => decide('Recusado')}
              >
                Recusar
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Only the two recorded readings appear in the odometer, even mid-transition.
const readings = ['56.610', '60.210'];
function Odometer({ older }: { older: boolean }) {
  return (
    <strong className="odometer" data-older={older}>
      <span className="sr-only">{readings[older ? 0 : 1]} km</span>
      <span aria-hidden="true">
        {Array.from(readings[0], (digit, i) =>
          digit === readings[1][i] ? (
            digit
          ) : (
            <span key={i} className="digit">
              <span>{digit}</span>
              <span>{readings[1][i]}</span>
            </span>
          ),
        )}{' '}
        km
      </span>
    </strong>
  );
}

function History({ go }: { go: Go }) {
  const [older, setOlder] = useState(false);
  return (
    <div className="split history-demo">
      <div className="quote-car">
        <h2>Histórico do Onix</h2>
        <p>Compare as duas últimas visitas de Camila.</p>
        <CarPicture car={cars[1]} sizes="(max-width: 735px) 70vw, 430px" />
      </div>
      <div className="history-info">
        <SegmentedControl
          aria-label="Data do atendimento"
          selectedKeys={[older ? 'old' : 'now']}
          onSelectionChange={(keys) => setOlder(keys.has('old'))}
        >
          <SegmentedControlItem id="old">13 nov 2026</SegmentedControlItem>
          <SegmentedControlItem id="now">24 dez 2026</SegmentedControlItem>
        </SegmentedControl>
        <div className="visit" aria-live="polite">
          <Chip key={String(older)} color="cyan">
            {older ? 'Entregue' : 'Em diagnóstico'}
          </Chip>
          <Odometer older={older} />
          <p>Diagnóstico eletrônico</p>
        </div>
        <Button
          className="action secondary"
          variant="secondary"
          leadingIcon={ArrowLeft}
          onClick={() => go(2)}
        >
          Vistoria atual
        </Button>
      </div>
    </div>
  );
}

const cash = [
  ['Recebimentos', 51690],
  ['Estornos', 8250],
  ['Despesas', 4500],
] as const;
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
function Finance({ go }: { go: Go }) {
  const total = cash[0][1] - cash[1][1] - cash[2][1];
  return (
    <div className="split ledger">
      <div>
        <h2>Caixa da oficina</h2>
        <p>Dezembro de 2026</p>
        <img src={drawer} alt="" />
      </div>
      <div className="entries">
        {cash.map(([item, amount]) => (
          <div key={item} className="cash-row">
            <p>
              {item}
              <b>{currency.format(amount / 100)}</b>
            </p>
            <ProgressTrack percentage={(amount * 100) / cash[0][1]} />
          </div>
        ))}
        <Divider />
        <p>
          Fluxo líquido <strong>{currency.format(total / 100)}</strong>
        </p>
        <Button
          className="action secondary"
          variant="secondary"
          leadingIcon={ArrowLeft}
          onClick={() => go(0)}
        >
          Voltar ao pátio
        </Button>
      </div>
    </div>
  );
}

export function Demo() {
  const [vehicle, setVehicle] = useState(0);
  const [decision, decide] = useState<Decision>(null);
  const [index, setIndex] = useState(0);
  const [visited, setVisited] = useState(() => new Set([0]));
  const visit = (destination: number) => {
    setVisited((previous) =>
      previous.has(destination) ? previous : new Set(previous).add(destination),
    );
  };
  const selectIndex = (destination: number) => {
    visit(destination);
    setIndex(destination);
  };
  const api = useRef<CarouselApi>(null);
  const ref = useRef<HTMLDivElement>(null);
  const go: Go = (destination) => {
    visit(destination);
    // Don't leave keyboard focus inside the slide that is about to become inert.
    const track = ref.current?.querySelector<HTMLElement>('[data-carousel=track]');
    if (track?.contains(document.activeElement)) track.focus({ preventScroll: true });
    api.current?.goTo(destination);
  };
  const compact = ['Pátio', 'Orçar', 'Vistoria', 'Histórico', 'Caixa'];
  return (
    <div className="tablet-device">
      <div className="tablet-screen">
        <div className="tablet-toolbar">
          <div className="tablet-brand">
            <span className="demo-indicator" aria-hidden />
            <span>Oficina de demonstração</span>
          </div>
          <span className="tablet-demo-label">Dados fictícios</span>
        </div>
        <div className="feature-nav">
          <PillTabList aria-label="Recursos da oficina" className="feature-choices">
            {features.map(([label, Symbol], i) => (
              <PillTab
                key={label}
                variant="gray"
                icon={Symbol}
                isSelected={i === index}
                onSelect={() => go(i)}
              >
                <span className="tab-label-full">{label}</span>
                <span className="tab-label-compact">
                  {compact[i]}
                  {compact[i] !== label && <span className="sr-only"> ({label})</span>}
                </span>
              </PillTab>
            ))}
          </PillTabList>
        </div>
        <Carousel
          apiRef={api}
          ref={ref}
          aria-label="Explore o Trate Auto"
          gap={0}
          showArrows={false}
          showDots={false}
          onIndexChange={selectIndex}
          className="tour"
        >
          <CarouselItem>
            <Yard decision={decision} go={go} vehicle={vehicle} setVehicle={setVehicle} />
          </CarouselItem>
          <CarouselItem>
            {visited.has(1) && (
              <Quote
                decision={decision}
                decide={(value) => {
                  decide(value);
                  setVehicle(0);
                }}
                go={go}
              />
            )}
          </CarouselItem>
          <CarouselItem>
            {visited.has(2) && (
              <Suspense
                fallback={
                  <div className="split inspection-loading" role="status">
                    Carregando vistoria…
                  </div>
                }
              >
                <Inspection go={go} />
              </Suspense>
            )}
          </CarouselItem>
          <CarouselItem>{visited.has(3) && <History go={go} />}</CarouselItem>
          <CarouselItem>{visited.has(4) && <Finance go={go} />}</CarouselItem>
        </Carousel>
        <div className="tablet-footer">
          <p className="disclaimer">
            <span className="demo-indicator" aria-hidden />
            As alterações não são salvas
          </p>
          <span>Exemplos de cada recurso</span>
        </div>
      </div>
    </div>
  );
}
