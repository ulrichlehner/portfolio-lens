import './lib/tokens.css';
import './lib/base.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { embedded, type PageData } from './lib/data';

// Load every face before the first paint, so no text moves when one arrives. Give up after a second.
const fonts = () =>
  Promise.race([Promise.all([...document.fonts].map((f) => f.load())), new Promise((r) => setTimeout(r, 1000))]).catch(() => {});

async function start() {
  await fonts();
  let data: PageData | null = embedded();
  // during development the page has no data inside: use the synthetic demo data
  if (!data && import.meta.env.DEV) data = (await import('../fixtures/demo.json')).default as unknown as PageData;
  mount(App, { target: document.getElementById('app')!, props: { data } });
}
start();
