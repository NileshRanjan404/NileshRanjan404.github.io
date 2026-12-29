// Plain page behaviour that works with or without 3D: project details, diagram tabs, menu highlight.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function startUi() {
  document.documentElement.classList.add('js');

  // Project details open as dialogs with their own address, so they can be linked to and the Back button closes them.
  const dialogs = $$('dialog'), tabs = $$('[role=tab]');
  let came = null, pushed = false;
  const show = () => {
    const want = dialogs.find((d) => `#${d.id}` === location.hash);
    for (const d of dialogs) if (d.open && d !== want) { d.close(); $$('video', d).forEach((v) => v.pause()); }
    if (want && !want.open) { want.showModal(); want.scrollTop = 0; $('.close', want).focus({ preventScroll: true }); }
    document.body.style.overflow = want ? 'hidden' : '';
    if (!want && came) { came.focus({ preventScroll: true }); came = null; }
  };
  const close = () => {
    if (pushed) { pushed = false; history.back(); } else { history.replaceState(null, '', location.pathname + location.search); show(); }
  };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const tab = tabs.find((t) => `#${t.getAttribute('aria-controls')}` === a.hash);
    if (tab) pick(tab);
    if (dialogs.some((d) => `#${d.id}` === a.getAttribute('href'))) {
      e.preventDefault(); came = a; history.pushState(null, '', a.getAttribute('href')); pushed = true; show();
    } else if (a.closest('dialog')) { came = null; pushed = false; document.body.style.overflow = ''; a.closest('dialog').close(); }
  });
  for (const d of dialogs) {
    $('.close', d).addEventListener('click', close);
    d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    d.addEventListener('click', (e) => { if (e.target === d) close(); });
  }
  addEventListener('popstate', () => { pushed = false; show(); });
  addEventListener('hashchange', show);
  show();

  // Diagrams
  for (const flow of $$('.flow, .cycle')) {
    const out = document.createElement('p'); out.className = 'explain'; out.setAttribute('aria-live', 'polite'); flow.append(out);
    const steps = $$('li button', flow);
    const open = (b) => {
      steps.forEach((x) => x.setAttribute('aria-expanded', x === b));
      const title = document.createElement('b'); title.textContent = $('b', b).textContent;
      out.replaceChildren(title, ...[...b.nextElementSibling.childNodes].map((n) => n.cloneNode(true)));
    };
    steps.forEach((b) => b.addEventListener('click', () => open(b)));
    open(steps[0]);
  }
  const pick = (t, focus) => {
    for (const x of tabs) { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute('aria-controls')).hidden = !on; }
    if (focus) t.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(t));
    t.addEventListener('keydown', (e) => { const step = { ArrowRight: 1, ArrowLeft: tabs.length - 1 }[e.key]; if (step) pick(tabs[(i + step) % tabs.length], true); });
  });
  pick(tabs[0]);

  // Menu highlight
  const menu = $$('.bar div:not(.here):not(.ends) a'), seen = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) seen.set(e.target.id, e.isIntersecting);
    const now = menu.filter((a) => seen.get(a.hash.slice(1))).at(-1);
    const strip = menu[0].parentElement;                // on phones the menu scrolls sideways, so keep the current item in view
    if (now && strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: now.offsetLeft - strip.offsetLeft - 20 });
    menu.forEach((a) => (a === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  }, { rootMargin: '-45% 0px -50% 0px' });
  menu.forEach((a) => { const s = $(a.hash); if (s) io.observe(s); });
}
