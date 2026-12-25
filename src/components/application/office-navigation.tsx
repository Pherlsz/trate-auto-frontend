import { useEffect, useState, type Ref } from 'react';
import {
  RiParkingBoxLine, RiParkingBoxFill, RiCalendarScheduleLine, RiCalendarScheduleFill,
  RiContactsBook3Line, RiContactsBook3Fill, RiToolsLine, RiToolsFill,
  RiHandCoinLine, RiHandCoinFill, RiLineChartLine, RiLineChartFill,
  RiTeamLine, RiTeamFill, RiSettings4Line, RiSettings4Fill,
  RiSearch2Line, RiMenuFoldLine, RiMenuUnfoldLine, RiArrowDownSLine,
  RiLockPasswordLine, RiLogoutBoxRLine,
} from '@remixicon/react';
import { Button } from '@/components/ui/button';
import { Dropdown, DropdownTrigger, DropdownPopover, DropdownGroup, DropdownItem } from '@/components/base/dropdown/dropdown';
import { Logo } from '../../ui';

/** Route ownership, permissions and iconography live in a single catalog. */
export const officePages = [
  { id: 'patio', name: 'Pátio', group: 'Atendimento', icon: RiParkingBoxLine, activeIcon: RiParkingBoxFill, admin: false },
  { id: 'agenda', name: 'Agenda', group: 'Atendimento', icon: RiCalendarScheduleLine, activeIcon: RiCalendarScheduleFill, admin: false },
  { id: 'clientes', name: 'Clientes e veículos', group: 'Atendimento', icon: RiContactsBook3Line, activeIcon: RiContactsBook3Fill, admin: false },
  { id: 'catalogo', name: 'Peças e serviços', group: 'Operação', icon: RiToolsLine, activeIcon: RiToolsFill, admin: false },
  { id: 'equipe', name: 'Equipe', group: 'Operação', icon: RiTeamLine, activeIcon: RiTeamFill, admin: true },
  { id: 'caixa', name: 'Financeiro', group: 'Gestão', icon: RiHandCoinLine, activeIcon: RiHandCoinFill, admin: true },
  { id: 'relatorios', name: 'Indicadores', group: 'Gestão', icon: RiLineChartLine, activeIcon: RiLineChartFill, admin: true },
  { id: 'configuracoes', name: 'Configurações', group: 'Preferências', icon: RiSettings4Line, activeIcon: RiSettings4Fill, admin: true },
] as const;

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
  onPassword?: () => void;
  onSignOut: () => void;
}

export function OfficeNavigation({
  navRef, shop, name, admin, expanded, mobileOpen, activePage,
  onToggle, onSearch, onNavigate, onPassword, onSignOut,
}: OfficeNavigationProps) {
  const [accountOpen, setAccountOpen] = useState(false);
  useEffect(() => setAccountOpen(false), [expanded, mobileOpen, activePage]);
  const visible = officePages.filter(page => !page.admin || admin);
  const groups = ['Atendimento', 'Operação', 'Gestão'] as const;
  const settings = visible.find(page => page.id === 'configuracoes');
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const link = ({ id, name: label, icon, activeIcon }: typeof officePages[number]) => {
    const selected = activePage === id;
    const Icon = selected ? activeIcon : icon;
    return <a href={'#' + id} title={label} aria-label={label}
      aria-current={selected ? 'page' : undefined} onClick={() => onNavigate(id)}>
      <Icon aria-hidden /><span className="rail-link-text">{label}</span>
    </a>;
  };
  const accountAction = (action: () => void) => {
    setAccountOpen(false);
    action();
  };

  return (
    <nav ref={navRef} id="office-nav" aria-label="Menu principal" className={'rail no-print' + (mobileOpen ? ' show' : '')}>
      <header className="rail-brand">
        <div className="rail-identity">
          <Logo />
          <span className="rail-shop" title={shop}>{shop}</span>
        </div>
        <Button
          variant="ghost" size="icon" className="rail-toggle"
          title={expanded ? 'Recolher navegação' : 'Expandir navegação'}
          aria-label={expanded ? 'Recolher navegação' : 'Expandir navegação'}
          aria-expanded={expanded} aria-controls="office-nav-links" onClick={onToggle}
        >
          {expanded ? <RiMenuFoldLine aria-hidden /> : <RiMenuUnfoldLine aria-hidden />}
        </Button>
      </header>
      <div className="rail-tools">
        <Button variant="outline" className="rail-search" title="Buscar na oficina (Ctrl + K)"
          aria-label="Buscar na oficina" aria-keyshortcuts="Control+K Meta+K" onClick={onSearch}>
          <RiSearch2Line aria-hidden />
          <span className="rail-search-label">Buscar na oficina</span>
          <kbd aria-hidden="true">Ctrl K</kbd>
        </Button>
      </div>
      <div id="office-nav-links" className="rail-links">
        {groups.map(group => {
          const items = visible.filter(page => page.group === group);
          if (!items.length) return null;
          return <section className="rail-group" key={group} aria-label={group}>
            <h2 className="rail-group-label" aria-hidden="true">{group}</h2>
            <ul role="list">
              {items.map(page => <li key={page.id}>{link(page)}</li>)}
            </ul>
          </section>;
        })}
      </div>
      <footer className="rail-account">
        {settings && <div className="rail-group rail-settings">{link(settings)}</div>}
        <Dropdown isOpen={accountOpen} onOpenChange={setAccountOpen}>
          <DropdownTrigger className="rail-profile" aria-label={'Conta de ' + name}>
            <span className="rail-avatar" aria-hidden="true">{initials}</span>
            <span className="rail-account-label"><strong>{name}</strong><span>{admin ? 'Gestão' : 'Técnico'}</span></span>
            <RiArrowDownSLine className="rail-profile-chevron" aria-hidden />
          </DropdownTrigger>
          <DropdownPopover aria-label="Conta" variant="compact" placement={expanded || mobileOpen ? 'top start' : 'right'} offset={8} className="ds-menu rail-account-popover">
            <DropdownGroup>
              {onPassword && <DropdownItem className="ds-menu-item" onSelect={() => accountAction(onPassword)}><RiLockPasswordLine aria-hidden /> Alterar senha</DropdownItem>}
              <DropdownItem className="ds-menu-item" onSelect={() => accountAction(onSignOut)}><RiLogoutBoxRLine aria-hidden /> Sair</DropdownItem>
            </DropdownGroup>
          </DropdownPopover>
        </Dropdown>
      </footer>
    </nav>
  );
}
