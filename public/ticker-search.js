// Search-as-you-type ticker picker (ARIA combobox) backed by /api/tickers/search.
// The list is appended to <body> with fixed positioning so it is never clipped by
// table rows, drawers or modals, and stays usable at phone widths.
window.SFTicker = (() => {
  let seq = 0;

  function attach(input, opts = {}) {
    if (!input || input.dataset.sfTicker) return;
    input.dataset.sfTicker = '1';
    const strings = { noMatches: 'No matches', searching: 'Searching…', ...(opts.strings || {}) };
    const id = `sf-ticker-list-${++seq}`;
    const list = document.createElement('ul');
    list.id = id;
    list.setAttribute('role', 'listbox');
    list.className = 'sf-ticker-list hidden fixed z-[2147483000] max-h-72 overflow-auto rounded-xl border border-zinc-200 bg-white shadow-lg py-1 text-sm';
    document.body.appendChild(list);

    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', id);
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocapitalize', 'characters');
    input.setAttribute('spellcheck', 'false');

    let items = [];
    let active = -1;
    let timer = null;
    let controller = null;
    let open = false;

    function place() {
      const r = input.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const width = Math.min(Math.max(r.width, 300), vw - 16);
      const left = Math.min(Math.max(8, r.left), vw - width - 8);
      const below = window.innerHeight - r.bottom;
      list.style.width = `${width}px`;
      list.style.left = `${left}px`;
      if (below < 220 && r.top > below) {
        list.style.top = '';
        list.style.bottom = `${window.innerHeight - r.top + 4}px`;
      } else {
        list.style.bottom = '';
        list.style.top = `${r.bottom + 4}px`;
      }
    }

    function show() {
      open = true;
      place();
      list.classList.remove('hidden');
      input.setAttribute('aria-expanded', 'true');
    }

    function hide() {
      open = false;
      list.classList.add('hidden');
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      active = -1;
    }

    function message(text) {
      list.innerHTML = `<li class="px-3 py-2.5 text-xs text-zinc-500" role="presentation">${text}</li>`;
      show();
    }

    function render() {
      if (!items.length) return message(strings.noMatches);
      list.innerHTML = items.map((it, i) => `
        <li id="${id}-opt-${i}" role="option" aria-selected="${i === active}" data-i="${i}"
            class="flex items-baseline gap-2.5 px-3 py-2.5 cursor-pointer ${i === active ? 'bg-zinc-100' : 'hover:bg-zinc-50'}">
          <span class="font-mono font-bold text-zinc-900 shrink-0" translate="no">${escapeHtml(it.ticker)}</span>
          <span class="text-zinc-600 truncate" translate="no">${escapeHtml(it.name)}</span>
        </li>`).join('');
      if (active >= 0) {
        input.setAttribute('aria-activedescendant', `${id}-opt-${active}`);
        list.querySelector(`#${id}-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
      }
      show();
    }

    async function search() {
      const q = input.value.trim();
      if (!q) return hide();
      controller?.abort();
      controller = new AbortController();
      if (!items.length) message(strings.searching);
      try {
        const res = await fetch(`/api/tickers/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        items = res.ok ? await res.json() : [];
        active = items.length ? 0 : -1;
        if (document.activeElement === input) render();
      } catch (e) {
        if (e.name !== 'AbortError') message(strings.noMatches);
      }
    }

    function choose(i) {
      const it = items[i];
      if (!it) return;
      input.value = it.ticker;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      if (opts.nameInput) {
        opts.nameInput.value = it.name;
        opts.nameInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      items = [];
      hide();
      opts.onSelect?.(it);
    }

    input.addEventListener('input', (e) => {
      if (!e.isTrusted) return;
      clearTimeout(timer);
      timer = setTimeout(search, 140);
    });
    input.addEventListener('focus', () => { if (input.value.trim()) search(); });
    input.addEventListener('keydown', (e) => {
      if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { search(); return; }
      if (!open) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(items.length - 1, active + 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); render(); }
      else if (e.key === 'Enter') { if (active >= 0 && items.length) { e.preventDefault(); choose(active); } }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(); }
      else if (e.key === 'Tab') { if (active >= 0 && items.length) choose(active); else hide(); }
    });
    input.addEventListener('blur', () => setTimeout(hide, 120));
    // pointerdown + preventDefault keeps focus in the input so taps on phones select reliably.
    list.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const li = e.target.closest('[data-i]');
      if (li) choose(Number(li.dataset.i));
    });
    window.addEventListener('resize', () => open && place());
    window.addEventListener('scroll', () => open && place(), true);
    const observer = new MutationObserver(() => {
      if (!document.body.contains(input)) { list.remove(); observer.disconnect(); }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  return { attach };
})();
