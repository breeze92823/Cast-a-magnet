// SVG icons for the Upgrades, Rebirth, Merchant, Pets and Crew screens (the HUD's icon style).
const S = (body) => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
const K = 'stroke="#1b1b22" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"'

export const FX_ICONS = {
  arrowUp: S(`<path d="M32 5L56 31H43v26H21V31H8z" fill="#ffc21f" ${K}/><path d="M32 12L19 27" stroke="#ffe98a" stroke-width="4" stroke-linecap="round"/>`),
  clover: S(`<g ${K} fill="#3fcf4a"><circle cx="24" cy="26" r="11"/><circle cx="42" cy="28" r="11"/><circle cx="24" cy="43" r="11"/><circle cx="41" cy="45" r="11"/></g><g ${K} fill="#8dff6a"><path d="M52 4l9 11h-5v8h-8v-8h-5z"/><path d="M10 40l7 9h-4v7H7v-7H3z"/></g>`),
  rope: S(`<g ${K}><ellipse cx="18" cy="32" rx="10" ry="22" fill="#a5652b"/><rect x="18" y="14" width="26" height="36" fill="#e0a04a"/><ellipse cx="45" cy="32" rx="10" ry="22" fill="#c97a34"/><ellipse cx="45" cy="32" rx="3" ry="6" fill="#6b3f1c"/><path d="M22 14c4 12 4 24 0 36M30 14c4 12 4 24 0 36" fill="none"/></g>`),
  reel: S(`<g ${K}><rect x="22" y="4" width="14" height="10" fill="#8d96a3"/><circle cx="28" cy="34" r="22" fill="#2f8cff"/><circle cx="28" cy="34" r="12" fill="#cfe4ff"/><circle cx="28" cy="34" r="4" fill="#5b6475"/><path d="M30 36l22 14" fill="none" stroke-width="6"/><circle cx="53" cy="51" r="7" fill="#ffc21f"/></g>`),
  shoe: S(`<path d="M6 40c0-10 3-22 10-24l8 8 10-6c6 10 14 14 24 17v13H12c-4 0-6-3-6-8z" fill="#3fa0ff" ${K}/><path d="M6 48h52v8H12c-3 0-6-3-6-8z" fill="#f4f6fa" ${K}/><path d="M27 29l6-5M33 34l6-5" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`),
  gem: S(`<g ${K}><path d="M16 8h32l12 17-28 33L4 25z" fill="#8a4fff"/><path d="M4 25h56M16 8l8 17 8-17 8 17 8-17M24 25l8 33 8-33" fill="none"/></g>`),
  tote: S(`<g ${K}><path d="M20 22v-6a12 12 0 0 1 24 0v6" fill="none"/><path d="M12 22h40l5 36H7z" fill="#ffbc2e"/></g><path d="M16 28l-3 24" stroke="#ffe08a" stroke-width="4" stroke-linecap="round"/>`),
  clock: S(`<g ${K}><circle cx="32" cy="32" r="27" fill="#ff9a1f"/><circle cx="32" cy="32" r="18" fill="#fff3d6"/><path d="M32 20v12l9 6" fill="none"/></g>`),
  loop: S(`<g ${K}><path d="M10 30c2-14 18-22 32-14l5-7 7 23-23 2 6-7c-8-5-17-2-19 5z" fill="#3fcf4a"/><path d="M54 36c-2 14-18 22-32 14l-5 7-7-23 23-2-6 7c8 5 17 2 19-5z" fill="#cfd8e4"/></g>`),
  token: S(`<g ${K}><path d="M32 3l25 15v28L32 61 7 46V18z" fill="#7a4fe8"/><circle cx="32" cy="32" r="16" fill="#5a2fc0"/></g><path d="M22 29c3-9 17-10 20-1l4-2-3 12-9-7 4-1c-3-5-10-5-12 0z" fill="#ffd23a"/><path d="M42 36c-3 9-17 10-20 1l-4 2 3-12 9 7-4 1c3 5 10 5 12 0z" fill="#fff"/>`),
  rebirth: S(`<g ${K}><path d="M10 28C13 12 34 6 46 17l6-7 3 23-23-2 7-7c-8-7-19-4-21 6z" fill="#ff4f86"/><path d="M54 36C51 52 30 58 18 47l-6 7-3-23 23 2-7 7c8 7 19 4 21-6z" fill="#2fb8ff"/></g>`),
  paw: S(`<g ${K} fill="#e8a04a"><ellipse cx="32" cy="43" rx="17" ry="14"/><circle cx="12" cy="28" r="7"/><circle cx="24" cy="15" r="7"/><circle cx="40" cy="15" r="7"/><circle cx="52" cy="28" r="7"/></g>`),
  dog: S(`<g ${K}><path d="M14 14L4 36l12 4zM50 14l10 22-12 4z" fill="#8a5228"/><rect x="12" y="10" width="40" height="44" rx="18" fill="#e09544"/><ellipse cx="32" cy="42" rx="13" ry="10" fill="#fff1da"/><path d="M27 37h10l-5 6z" fill="#1b1b22"/></g><circle cx="23" cy="29" r="4" fill="#1b1b22"/><circle cx="41" cy="29" r="4" fill="#1b1b22"/>`),
  crew: S(`<g ${K}><path d="M8 58L46 6" fill="none" stroke-width="7"/><path d="M8 58L46 6" fill="none" stroke="#a5652b" stroke-width="3"/><path d="M46 6c10 8 10 22 8 32" fill="none"/><path d="M42 44c6-9 16-9 20 0-4 9-14 9-20 0l-8 7V37z" fill="#2f8cff"/></g><circle cx="55" cy="42" r="2.5" fill="#1b1b22"/>`),
}

export const potionIcon = (color) =>
  S(`<g ${K}><rect x="25" y="4" width="14" height="11" rx="3" fill="#c97a34"/><path d="M26 15h12v10c11 4 16 12 16 20 0 10-10 16-22 16S10 55 10 45c0-8 5-16 16-20z" fill="#dff4ff"/></g><path d="M14 40h36c1 2 1 3 1 5 0 8-8 13-19 13s-19-5-19-13c0-2 0-3 1-5z" fill="${color}"/><rect x="23" y="13" width="18" height="5" rx="2" fill="#ffd23a" ${K}/><circle cx="25" cy="47" r="3" fill="#fff" opacity=".8"/><circle cx="37" cy="50" r="2" fill="#fff" opacity=".8"/><path d="M19 36c2-3 5-5 8-6" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>`)
