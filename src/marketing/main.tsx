import { useEffect, useState } from 'react';
import { inView } from 'motion';
import { createRoot } from 'react-dom/client';
import { ArrowUpRight, Menu } from 'lucide-react';
import { LinkButton } from '@/components/base/buttons/link-button';
import { ButtonLink } from '@/components/base/buttons/button';
import { Dropdown, DropdownPopover, DropdownTrigger } from '@/components/base/dropdown/dropdown';
import { Accordion, AccordionItem } from '@/components/base/accordion/accordion';
import { Tabs, TabList, Tab, TabPanel } from '@/components/base/tabs/tabs';
import { Demo } from './demo';
import './board.css';

// Keep one source of public copy. The HTML remains usable before JS, or if it never arrives.
const nav = Array.from(document.querySelectorAll<HTMLAnchorElement>('.mast nav a'), (a) => ({
  label: a.textContent,
  href: a.hash,
}));
function MobileMenu() {
  const [open, setOpen] = useState(false);
  return (
    <Dropdown isOpen={open} onOpenChange={setOpen}>
      <DropdownTrigger className="menu-button" aria-label="Menu de navegação">
        <Menu aria-hidden />
      </DropdownTrigger>
      <DropdownPopover placement="bottom end" offset={14} aria-label="Navegação móvel" className="mobile-links">
        {nav.map(({ label, href }) => (
          <LinkButton variant="secondary" key={href} href={href} onClick={() => setOpen(false)}>
            {label}
          </LinkButton>
        ))}
      </DropdownPopover>
    </Dropdown>
  );
}

const workflow = document.querySelector<HTMLElement>('#workflow')!;
function readFigure(figure: HTMLElement) {
  const image = figure.querySelector('img')!;
  return {
    frame: figure.className,
    src: image.src,
    srcSet: image.getAttribute('srcset') ?? undefined,
    sizes: image.getAttribute('sizes') ?? undefined,
    alt: image.alt,
    width: image.getAttribute('width')!,
    height: image.getAttribute('height')!,
    caption: figure.querySelector('figcaption')?.textContent,
    sources: Array.from(figure.querySelectorAll('source'), (source) => ({
      media: source.media || undefined,
      type: source.type || undefined,
      srcSet: source.srcset,
      sizes: source.sizes || undefined,
      width: source.getAttribute('width') ?? undefined,
      height: source.getAttribute('height') ?? undefined,
    })),
  };
}
const steps = Array.from(workflow.querySelectorAll('article'), (article) => ({
  label: article.querySelector('h3')!.textContent,
  title: article.querySelector('h4')!.textContent,
  description: article.querySelector('p')!.textContent,
  figures: Array.from(article.querySelectorAll('figure'), readFigure),
}));

function WorkflowFigure({ figure }: { figure: ReturnType<typeof readFigure> }) {
  const img = (
    <img
      src={figure.src}
      srcSet={figure.srcSet}
      sizes={figure.sizes}
      alt={figure.alt}
      width={figure.width}
      height={figure.height}
      loading="eager"
      fetchPriority="auto"
      decoding="async"
    />
  );
  return (
    <figure className={figure.frame}>
      {figure.sources.length ? (
        <picture>
          {figure.sources.map((source) => (
            <source key={`${source.media ?? 'all'}-${source.type ?? 'png'}`} {...source} />
          ))}
          {img}
        </picture>
      ) : (
        img
      )}
      {figure.caption && <figcaption>{figure.caption}</figcaption>}
    </figure>
  );
}

function Workflow() {
  const [step, setStep] = useState({ index: 0, backward: false });
  // The decorative coupe follows the selected workflow step; it never advances tabs.
  useEffect(() => {
    document.querySelector<HTMLElement>('.connection-route')?.setAttribute('data-step', String(step.index));
  }, [step.index]);
  return (
    <Tabs
      className="workflow-tabs"
      selectedKey={steps[step.index].label}
      data-backward={step.backward}
      onSelectionChange={(key) => {
        const index = steps.findIndex((s) => s.label === key);
        setStep({ index, backward: index < step.index });
      }}
    >
      <TabList aria-label="Etapas na oficina">
        {steps.map(({ label }) => (
          <Tab key={label} id={label}>
            {label}
          </Tab>
        ))}
      </TabList>
      {steps.map((step) => (
        <TabPanel key={step.label} id={step.label}>
          <div className="workflow-copy">
            <h3>{step.title}</h3>
            <p>{step.description}</p>
            <small>Telas com dados fictícios</small>
            {step.figures.slice(0, -1).map((figure) => (
              <WorkflowFigure key={figure.src} figure={figure} />
            ))}
          </div>
          <WorkflowFigure figure={step.figures.at(-1)!} />
        </TabPanel>
      ))}
    </Tabs>
  );
}

const faq = document.querySelector<HTMLElement>('.faq-list')!;
const questions = Array.from(faq.querySelectorAll('details'), (el) => ({
  question: el.querySelector('summary')!.textContent,
  answer: el.querySelector('p')!.textContent,
}));
createRoot(document.getElementById('demo')!).render(<Demo />);
createRoot(document.getElementById('mobile-nav')!).render(<MobileMenu />);
createRoot(workflow).render(<Workflow />);
createRoot(faq).render(
  <Accordion indicator="plus">
    {questions.map(({ question, answer }) => (
      <AccordionItem key={question} id={question} title={question}>
        <p>{answer}</p>
      </AccordionItem>
    ))}
  </Accordion>,
);
document.querySelectorAll<HTMLElement>('[data-cta]').forEach((el) => {
  const link = el.querySelector('a')!;
  createRoot(el).render(
    <ButtonLink
      variant={el.dataset.cta === 'secondary' ? 'secondary' : 'primary'}
      href={link.getAttribute('href')!}
      trailingIcon={ArrowUpRight}
      className="enter"
    >
      {link.textContent}
    </ButtonLink>,
  );
});

// Motion observes each block once. Content is visible by default, including without JS.
const revealSelector = '.journey h2, #workflow, .faq h2, .faq-list, .closing, [data-reveal]';
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('has-motion');
  const threshold = window.innerHeight * 1.02;
  document.querySelectorAll<HTMLElement>(revealSelector).forEach((element) => {
    if (element.getBoundingClientRect().top < threshold) element.classList.add('revealed');
  });
  inView(
    revealSelector,
    (element) => {
      element.classList.add('revealed');
    },
    { margin: '0px 0px -4% 0px' },
  );
}
