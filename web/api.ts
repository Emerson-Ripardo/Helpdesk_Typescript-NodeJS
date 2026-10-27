export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
export function getToken(): string { return sessionStorage.getItem('helpdesk-token') ?? ''; }
export function setToken(token: string): void { if (token) sessionStorage.setItem('helpdesk-token', token); else sessionStorage.removeItem('helpdesk-token'); }
export async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const token = getToken();
  const response = await fetch('/api' + path, { method, signal, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  if (response.status === 204) return undefined as T;
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login') window.dispatchEvent(new Event('helpdesk-session-expired'));
    throw new ApiError(response.status, data.mensagem ?? 'Não foi possível concluir a operação.');
  }
  return data as T;
}
export function navigate(route: string): void { window.location.hash = route; }
export async function downloadReport(query: string): Promise<void> {
  const response = await fetch(`/api/relatorios?${query}&formato=csv`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!response.ok) throw new Error('Não foi possível exportar o relatório.');
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'chamados.csv'; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
