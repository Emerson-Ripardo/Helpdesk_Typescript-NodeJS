import { LoaderCircle } from 'lucide-react';

export function BootLoading() {
  return <div className="startup-screen" role="status">
    <div className="startup-card">
      <span className="startup-mark" aria-hidden="true">FLF</span>
      <span className="startup-brand">Central de chamados</span>
      <p className="startup-title">Preparando seu Helpdesk</p>
      <p className="startup-caption">Validando sua sessão e carregando suas preferências.</p>
      <span className="startup-track" aria-hidden="true" />
    </div>
  </div>;
}

export type LoadingLayout = 'list' | 'summary' | 'cards' | 'detail';

function SkeletonRows() {
  return [1, 2, 3, 4].map(row => <div className="skeleton-row" key={row}>
    <span className="skeleton-block skeleton-icon" />
    <div className="skeleton-copy"><span className="skeleton-block" /><span className="skeleton-block" /></div>
    <span className="skeleton-block skeleton-pill" />
  </div>);
}

function SkeletonCards() {
  return <div className="skeleton-cards">
    {[1, 2, 3].map(card => <div className="skeleton-panel skeleton-copy" key={card}>
      <span className="skeleton-block skeleton-icon" />
      <span className="skeleton-block" /><span className="skeleton-block" />
    </div>)}
  </div>;
}

export function PageLoading({ label, layout }: { label: string; layout: LoadingLayout }) {
  return <div className="page-loading">
    <div className="loading-caption" role="status"><LoaderCircle className="spin" aria-hidden="true" />{label}</div>
    <div className={`skeleton-layout skeleton-layout--${layout}`} aria-hidden="true">
      {(layout === 'summary' || layout === 'cards') && <SkeletonCards />}
      {layout !== 'cards' && <div className="skeleton-panel"><SkeletonRows /></div>}
      {layout === 'detail' && <div className="skeleton-panel skeleton-copy skeleton-sidebar">
        <span className="skeleton-block" /><span className="skeleton-block" /><span className="skeleton-block" />
      </div>}
    </div>
  </div>;
}
