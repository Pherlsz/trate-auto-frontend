import type { Ref } from 'react';
import {
  PanelLeftClose, PanelLeftOpen, BarChart3, Boxes, Building2, CalendarDays,
  CarFront, Contact, LogOut, Search, Settings, Users, Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '../../ui';

/** One permission-filtered navigation structure for every rail density. */
export const officePages = [
  { id: 'patio', name: 'Pátio', icon: CarFront, admin: false },
  { id: 'agenda', name: 'Agenda', icon: CalendarDays, admin: false },
  { id: 'clientes', name: 'Clientes e veículos', icon: Contact, admin: false },
  { id: 'catalogo', name: 'Peças e serviços', icon: Boxes, admin: false },
  { id: 'caixa', name: 'Financeiro', icon: Wallet, admin: true },
  { id: 'relatorios', name: 'Indicadores', icon: BarChart3, admin: true },
  { id: 'equipe', name: 'Equipe', icon: Users, admin: true },
  { id: 'configuracoes', name: 'Configurações', icon: Settings, admin: true },
];

interface OfficeNavigationProps {
  navRef: Ref<HTMLElement>;
  shop: string;
  name: string;
  admin: boolean;
  expanded: boolean;
  mobileOpen: boolean;
  activePage: string;
  onToggle: () => void;
  onSearch: () => void;
  onNavigate: (id: string) => void;
  onSignOut: () => void;
}

export function OfficeNavigation({
  navRef, shop, name, admin, expanded, mobileOpen, activePage,
  onToggle, onSearch, onNavigate, onSignOut,
}: OfficeNavigationProps) {
  const groups = [
    { label: 'Oficina', items: officePages.filter(p => !p.admin) },
    ...(admin ? [{ label: 'Gestão', items: officePages.filter(p => p.admin) }] : []),
  ];
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

  return (
    <nav ref={navRef} id="office-nav" aria-label="Menu principal" className={'rail no-print' + (mobileOpen ? ' show' : '')}>
      <header className="rail-brand">
        <Logo />
        <Button
          variant="ghost" size="icon" className="rail-toggle"
          title={expanded ? 'Recolher navegação' : 'Expandir navegação'}
          aria-label={expanded ? 'Recolher navegação' : 'Expandir navegação'}
          aria-expanded={expanded} aria-controls="office-nav-links" onClick={onToggle}
        >
          {expanded ? <PanelLeftClose aria-hidden /> : <PanelLeftOpen aria-hidden />}
        </Button>
      </header>
      <div className="rail-tools">
        <div className="rail-workspace" title={shop}>
          <span className="rail-workspace-icon"><Building2 aria-hidden /></span>
          <div className="rail-workspace-label"><span>Oficina atual</span><strong>{shop}</strong></div>
        </div>
        <Button variant="outline" className="rail-search" title="Buscar na oficina (Ctrl + K)"
          aria-label="Buscar na oficina" aria-keyshortcuts="Control+K Meta+K" onClick={onSearch}>
          <Search aria-hidden />
          <span className="rail-search-label">Buscar</span>
          <kbd aria-hidden="true">Ctrl K</kbd>
        </Button>
      </div>
      <div id="office-nav-links" className="rail-links">
        {groups.map(group => (
          <section className="rail-group" key={group.label} aria-label={group.label}>
            <h2 className="rail-group-label" aria-hidden="true">{group.label}</h2>
            <ul role="list">
              {group.items.map(({ id, name: label, icon: Icon }) => (
                <li key={id}>
                  <a href={'#' + id} title={label} aria-label={label}
                    aria-current={activePage === id ? 'page' : undefined}
                    onClick={() => onNavigate(id)}>
                    <Icon aria-hidden /><span className="rail-link-text">{label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <footer className="rail-account">
        <div className="rail-account-person" title={name}>
          <span className="rail-avatar" aria-hidden="true">{initials}</span>
          <div className="rail-account-label"><strong>{name}</strong><span>{admin ? 'Gestão' : 'Técnico'}</span></div>
        </div>
        <div className="rail-account-actions">

          <Button variant="ghost" aria-label="Sair" title="Sair" onClick={onSignOut}>
            <LogOut aria-hidden /><span>Sair</span>
          </Button>
        </div>
      </footer>
    </nav>
  );
}
