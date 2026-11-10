import { createContext, useContext, useEffect, useState } from 'react';
import type { Config, Route, User } from './types';
import { PageLoading, type LoadingLayout } from './loading';
export interface AppState { user: User; config: Config; revision: number; refresh: () => void; notify: (message: string) => void; }
export const AppContext = createContext<AppState | null>(null);
export function useApp(): AppState { const value = useContext(AppContext); if (!value) throw new Error('Aplicação não inicializada.'); return value; }
export function useRoute(defaultPage: string): Route {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => { const changed = () => { setHash(window.location.hash); window.scrollTo({ top: 0, behavior: 'instant' }); }; window.addEventListener('hashchange', changed); return () => window.removeEventListener('hashchange', changed); }, []);
  const [page, query = ''] = hash.slice(1).split('?');
  return { page: page || defaultPage, params: new URLSearchParams(query), key: hash };
}
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, key: string | number): { data: T | null; error: string; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError('');
    load(controller.signal).then(value => { if (!controller.signal.aborted) setData(value); }).catch((e: Error) => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
    // The caller supplies a key containing all request parameters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, retry]);
  return { data, error, reload: () => setRetry(v => v + 1) };
}
export function DataState({ error, reload, label, layout = 'list' }: { error: string; reload: () => void; label: string; layout?: LoadingLayout }) {
  if (error) return <section className="card empty-state"><h2>Não foi possível carregar</h2><p role="alert">{error}</p><button className="btn" onClick={reload}>Tentar novamente</button></section>;
  return <PageLoading label={label} layout={layout} />;
}
