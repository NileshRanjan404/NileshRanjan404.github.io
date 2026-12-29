// The site's own icons, drawn for the places they stand for. One grid of 24, one line weight, two tones: the plain lines are
// the machine, and `.live` is the part of it that works. That part is unlit until the place is pointed at or visited, and it
// moves the way the real thing moves (the movements are in site.css, under "icons").
const wheel = (x, y, r) => `<g class="wheel" style="transform-origin:${x}px ${y}px"><circle cx="${x}" cy="${y}" r="${r}"/><path d="M${x} ${y - r + 1.3}v${r * 2 - 2.6}"/></g>`;
export const ICONS = {
  lab: '<ellipse cx="12" cy="17.4" rx="9.2" ry="3.7"/><ellipse cx="12" cy="17.4" rx="3" ry=".9"/><path d="M9.8 3h4.4"/><path class="live lamp" d="M10.6 6L7.4 13M13.4 6l3.2 7"/>',
  robot: `${wheel(6.4, 17.4, 3.1)}${wheel(17.6, 17.4, 3.1)}<path d="M3.6 12.6h16.8M6.6 8.6h10.8M8.2 8.6v4M15.8 8.6v4"/><g class="live puck"><path d="M9.6 8.6V6.4a1 1 0 011-1h2.8a1 1 0 011 1v2.2"/><path class="ray" d="M17 5.6h4"/></g>`,
  apart: '<path class="up" d="M12 2.6l7.4 3.1L12 8.8 4.6 5.7z"/><path class="live" d="M12 8.9l7.4 3.1-7.4 3.1L4.6 12z"/><path class="down" d="M12 15.2l7.4 3.1-7.4 3.1-7.4-3.1z"/>',
  arena: '<path d="M12 20.8c-.4-4.4-3.4-7.4-8.8-8.2M12 20.8c.1-5.6 2.2-10 6.3-13.2M12 20.8c.4-4.4 3.4-7.4 8.8-8.2"/><rect x="4.2" y="3.6" width="4.6" height="4.6" rx=".6"/><path class="live draw" pathLength="1" d="M12 20.8c0-6.5.3-11.8 1.2-17.6"/>',
  drive: '<path d="M8.7 3.6L4 20.4M15.3 3.6L20 20.4"/><path class="live dash" d="M12 3.6v16.8"/>',
  'real-robot': '<path d="M8 4H5.2A1.7 1.7 0 003.5 5.7v12.6A1.7 1.7 0 005.2 20h13.6a1.7 1.7 0 001.7-1.7V5.7A1.7 1.7 0 0018.8 4H16"/><circle cx="8.7" cy="15.3" r="1.6"/><circle cx="15.3" cy="15.3" r="1.6"/><path d="M7 11.8h10M10.4 11.8V9.6h3.2v2.2"/><circle class="live rec" cx="12" cy="4" r="1.3"/>',
  terrarover: `<circle cx="4.9" cy="18" r="2.5"/><circle cx="12" cy="18" r="2.5"/><circle cx="19.1" cy="18" r="2.5"/><path d="M4.9 15.5l3.3-3.3h8.6l2.3 3.3M12 15.5l-1.7-3.3M6.8 12.2V9h8.8v3.2"/><g class="live mast"><path d="M13.2 9V5.8"/><rect x="11" y="3" width="5.2" height="2.8" rx=".8"/></g>`,
  'rover-arm': '<path d="M4 20.6h9.6M8.8 20.6v-3M8.8 17.6L7 9.3"/><g class="live fore"><circle cx="6.7" cy="7.6" r="1.7"/><path d="M8.3 7l8.2-1.9M19.4 2.7l-2.9 2.4 3.5 1.5"/></g>',
  'space-invaders': '<g class="foe"><path d="M8.3 3.4v2.4H5.5v6.6h2.8v2.4h2.6v-2.4h2.2v2.4h2.6v-2.4h2.8V5.8h-2.8V3.4h-2.6v2.4h-2.2V3.4z"/><path d="M9.7 9.1h.01M14.3 9.1h.01" stroke-width="2.2"/></g><path class="live shot" d="M12 17.7v3.2"/>',
  'object-seeking-robot': '<path d="M8.8 17.4h6.4M9.9 17.4v-6.6M14.1 17.4v-6.6M8.9 10.8h6.2M9.9 10.8a2.1 2.5 0 014.2 0M9.9 13.6H8.3M14.1 13.6h1.6"/><path class="live box" d="M3.6 7.6v-4h4M16.4 3.6h4v4M20.4 16.4v4h-4M7.6 20.4h-4v-4"/>',
  'eureka-lite': '<path d="M4.5 21h15"/><g class="hop"><path d="M11 3v5.6"/><g class="live"><circle cx="11" cy="9.8" r="1.2"/><path d="M12 10.5l3.2 2.8-4 4.5M9 17.8h5.4"/></g></g>',
  control: '<rect x="3.2" y="3.6" width="17.6" height="13" rx="1.7"/><path d="M8.5 20.6h7M12 16.6v4"/><g class="live who"><circle cx="12" cy="8.3" r="1.8"/><path d="M8.2 13.7a3.9 3.2 0 017.6 0"/></g>',
  world: '<path d="M12 10.2l9 4.6-9 4.6-9-4.6z"/><path d="M7.5 12.5l9 4.6M16.5 12.5l-9 4.6"/><g class="live eye"><path d="M12 2.6v4.6M9.9 5.2L12 7.3l2.1-2.1"/></g>',
  free: '<circle cx="12" cy="12" r="2.6"/><g class="live orbit"><path d="M4.2 15.2C2.4 12 5.6 8.3 12 8.3s9.6 3.7 7.8 6.9c-1.2 2-4.3 3.2-7.8 3.2"/><path d="M14.4 16l-2.6 2.4 2.6 2.4"/></g>',
  recentre: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle class="live" cx="12" cy="12" r="2"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path class="live" d="M9.8 4.6L12 6.8l2.2-2.2M9.8 19.4l2.2-2.2 2.2 2.2M4.6 10.6l3-.8-.8-3M19.4 13.4l-3 .8.8 3M4.6 13.4l3 .8-.8 3M19.4 10.6l-3-.8.8-3"/>',
  sound: '<path d="M3.8 9.6h3l4.4-3.8v12.4l-4.4-3.8h-3z"/><g class="live waves"><path d="M14.6 9.5a4 4 0 010 5"/><path d="M17.3 7.2a7.4 7.4 0 010 9.6"/></g><path class="mute" d="M15 9.8l4.4 4.4M19.4 9.8L15 14.2"/>',
  text: '<path d="M5 4.6h14M5 14.2h14M5 19h8.5"/><path class="live line" d="M5 9.4h14"/>',
  built: '<path d="M8.6 7L3.6 12l5 5M15.4 7l5 5-5 5"/><path class="live" d="M13.4 5.4l-2.8 13.2"/>',
  mail: '<rect x="3.4" y="5.4" width="17.2" height="13.2" rx="1.7"/><path class="live" d="M4.2 7l7.8 6 7.8-6"/>',
  places: '<path d="M6 9.5l6 6 6-6"/>',
};
// GitHub's and LinkedIn's own marks, unchanged.
const MARKS = {
  github: 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z',
  linkedin: 'M0 1.146C0 .513.526 0 1.175 0h13.65C15.474 0 16 .513 16 1.146v13.708c0 .633-.526 1.146-1.175 1.146H1.175C.526 16 0 15.487 0 14.854V1.146zm4.943 12.248V6.169H2.542v7.225h2.401zm-1.2-8.212c.837 0 1.358-.554 1.358-1.248-.015-.709-.52-1.248-1.342-1.248-.822 0-1.359.54-1.359 1.248 0 .694.521 1.248 1.327 1.248h.016zm4.908 8.212V9.359c0-.216.016-.432.08-.586.173-.431.568-.878 1.232-.878.869 0 1.216.662 1.216 1.634v3.865h2.401V9.25c0-2.22-1.184-3.252-2.764-3.252-1.274 0-1.845.7-2.165 1.193v.025h-.016a5.54 5.54 0 01.016-.025V6.169h-2.4c.03.678 0 7.225 0 7.225h2.4z',
};
export const icon = (id) => (MARKS[id] ? `<svg class="ico mark" viewBox="0 0 16 16" aria-hidden="true"><path d="${MARKS[id]}"/></svg>` : `<svg class="ico i-${id}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>`);
export const dress = (root = document) => root.querySelectorAll('[data-icon]').forEach((e) => { if (!e.querySelector(':scope > .ico')) e.insertAdjacentHTML('afterbegin', icon(e.dataset.icon)); });
