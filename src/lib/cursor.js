// The pointer inside the 3D scenes. Four corners, like the frame a detector puts round what it finds: they sit close
// together while there is nothing to do and open round the pointer when there is. A few words say what a click would do.
// Only for a mouse. Touch, high-contrast mode and the page's own buttons keep what the browser gives them.
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(forced-colors: active)').matches;
let box = null, words = null, state = '', said = '', shown = false, x = 0, y = 0, view = null, wait = 0;
const place = () => { box.style.transform = `translate(${x}px,${y}px)`; box.classList.toggle('flip', x > innerWidth - 250); box.classList.toggle('over', y > innerHeight - 90); };
const show = (v) => { if (v === shown) return; shown = v; box.classList.toggle('on', v); document.body.classList.toggle('aiming', v); };

export const cursor = {
  // look: turn the view. go: a click sends something there. use: a click does something. drag: it can be moved. held: it is being moved. no: nothing can be done here.
  set(now, text = '') {
    if (!box) return; if (now !== state) { box.className = `${shown ? 'on' : ''} is-${now}`; state = now; place(); }
    if (text !== said) { said = text; clearTimeout(wait); if (text) words.textContent = text; box.classList.toggle('says', !!text && now === 'read'); if (text && now !== 'read') wait = setTimeout(() => box.classList.add('says'), 160); } else if (text) box.classList.add('says');
  },
  start() {
    if (!fine || box) return; box = document.createElement('div'); box.id = 'cursor'; box.setAttribute('aria-hidden', 'true'); box.innerHTML = '<svg viewBox="-24 -24 48 48"><g><path d="M-14-8v-6h6"/><path d="M8-14h6v6"/><path d="M14 8v6H8"/><path d="M-8 14h-6V8"/></g><path class="ways" d="M-9-3l-3 3 3 3M9-3l3 3-3 3M-3-9l3-3 3 3M-3 9l3 3 3-3"/><circle r="2"/></svg><span></span>'; words = box.lastChild; document.body.append(box); this.set('look');
    addEventListener('pointermove', (e) => { const on = e.pointerType === 'mouse' && document.body.classList.contains('world') && !!e.target.closest?.('.view'); view = on ? e.target : null; show(on); if (on) { x = e.clientX; y = e.clientY; place(); } }, { passive: true, capture: true });
    addEventListener('pointerdown', () => box.classList.add('down'), { passive: true, capture: true }); for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => box.classList.remove('down'), { passive: true, capture: true });
    document.documentElement.addEventListener('pointerleave', () => show(false)); void view;
  },
};
