// The view and its state in the page address, such as "#own?by=country&box=…", so a reload shows the same.
import { shared } from './period.svelte';

export interface Route {
  view: string;
  params: URLSearchParams;
}

/** The view of the address; empty when it names none. */
export function route(hash: string = location.hash): Route {
  const text = hash.replace(/^#/, '');
  const at = text.indexOf('?');
  const view = (at < 0 ? text : text.slice(0, at)) || '';
  return { view, params: new URLSearchParams(at < 0 ? '' : text.slice(at + 1)) };
}

/** Keeps a view's state in the address without a new history entry. */
export function keep(view: string, params: Record<string, string | null>) {
  const p = new URLSearchParams();
  if (shared.period && !('period' in params)) p.set('period', shared.period);
  for (const [k, v] of Object.entries(params)) if (v) p.set(k, v);
  const text = p.toString();
  history.replaceState(history.state, '', `#${view}${text ? '?' + text : ''}`);
}
