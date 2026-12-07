<script lang="ts">
  type Choice = 'dark' | 'auto' | 'light';
  const stored = (): Choice => {
    try {
      const t = localStorage.getItem('theme');
      return t === 'dark' || t === 'light' ? t : 'auto';
    } catch {
      return 'auto';
    }
  };
  let choice = $state<Choice>(stored());
  const media = matchMedia('(prefers-color-scheme: dark)');

  function apply() {
    const dark = choice === 'dark' || (choice === 'auto' && media.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }

  function pick(next: Choice) {
    choice = next;
    try {
      if (next === 'auto') localStorage.removeItem('theme');
      else localStorage.setItem('theme', next);
    } catch {
      // private mode: the choice lasts for this visit
    }
    apply();
  }

  $effect(() => {
    apply();
    const listener = () => choice === 'auto' && apply();
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  });

  const options: { id: Choice; label: string; icon: string }[] = [
    { id: 'dark', label: 'Dark', icon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z' },
    { id: 'auto', label: 'Automatic, like your system', icon: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18' },
    { id: 'light', label: 'Light', icon: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4' }
  ];
</script>

<div class="theme" role="group" aria-label="Theme">
  {#each options as o}
    <button type="button" aria-pressed={choice === o.id} aria-label={o.label} title={o.label} onclick={() => pick(o.id)}>
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d={o.icon} /></svg>
    </button>
  {/each}
</div>

<style>
  .theme {
    display: flex;
    padding: 2px;
    border-radius: var(--radius-pill);
    background: var(--toggle-bg);
    box-shadow: inset 0 0 0 1px var(--toggle-line);
  }
  button {
    display: grid;
    place-items: center;
    width: 30px;
    height: 26px;
    border: 0;
    border-radius: var(--radius-pill);
    background: none;
    color: var(--ink-3);
  }
  button[aria-pressed='true'] {
    background: var(--thumb);
    color: var(--ink);
    box-shadow: var(--shadow-thumb);
  }
</style>
