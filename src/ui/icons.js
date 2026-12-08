// Icons for the src/ui/ windows and their HUD buttons, in the HUD's chunky outlined style.
const S = (body) => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
const K = 'stroke="#1b1b22" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"'

export const UI_ICONS = {
  calendar: S(`<g ${K}><rect x="6" y="12" width="52" height="46" rx="8" fill="#f4f6fa"/><path d="M6 20a8 8 0 0 1 8-8h36a8 8 0 0 1 8 8v8H6z" fill="#e8343f"/><rect x="16" y="5" width="7" height="14" rx="3" fill="#8d96a3"/><rect x="41" y="5" width="7" height="14" rx="3" fill="#8d96a3"/></g><text x="32" y="53" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="24" fill="#1b2a4a">31</text>`),
  target: S(`<g ${K}><circle cx="30" cy="36" r="24" fill="#f4f6fa"/><circle cx="30" cy="36" r="17" fill="#e8343f"/><circle cx="30" cy="36" r="10" fill="#f4f6fa"/><circle cx="30" cy="36" r="4" fill="#e8343f"/><path d="M30 36L52 10" fill="none" stroke-width="5"/></g><path d="M30 36L52 10" stroke="#ffd23a" stroke-width="2.4" stroke-linecap="round"/><path d="M50 4l4 8 8 2-6 4-6-6z" fill="#e8343f" ${K}/>`),
  gift: S(`<g ${K}><rect x="8" y="26" width="48" height="32" rx="4" fill="#ff5a63"/><rect x="5" y="17" width="54" height="12" rx="3" fill="#ff8a8f"/><rect x="27" y="17" width="10" height="41" fill="#ffd23a"/><path d="M32 17c-6-12-20-12-16-2 2 4 10 3 16 2zM32 17c6-12 20-12 16-2-2 4-10 3-16 2z" fill="#ffd23a"/></g>`),
  lock: S(`<g ${K}><path d="M20 28v-7a12 12 0 0 1 24 0v7" fill="none" stroke-width="7"/><path d="M20 28v-7a12 12 0 0 1 24 0v7" fill="none" stroke="#c9ced8" stroke-width="3"/><rect x="12" y="27" width="40" height="31" rx="6" fill="#ffc21f"/><circle cx="32" cy="40" r="4.5" fill="#1b1b22"/><path d="M32 42v7" stroke-width="4"/></g>`),
  check: S(`<g ${K}><circle cx="32" cy="32" r="26" fill="#3fcf4a"/><path d="M19 33l9 9 18-19" fill="none" stroke="#fff" stroke-width="7"/></g>`),
  weight: S(`<g ${K}><path d="M22 22a10 10 0 1 1 20 0" fill="none" stroke-width="7"/><path d="M22 22a10 10 0 1 1 20 0" fill="none" stroke="#8d96a3" stroke-width="3.5"/><path d="M16 24h32l8 30a3 3 0 0 1-3 4H11a3 3 0 0 1-3-4z" fill="#6f7987"/></g><text x="32" y="50" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="15" fill="#fff">KG</text>`),
  star: S(`<path d="M32 5l8 17 18 2-13 12 4 18-17-10-17 10 4-18L6 24l18-2z" fill="#ffd23a" stroke="#1b1b22" stroke-width="3" stroke-linejoin="round"/>`),
  starOff: S(`<path d="M32 5l8 17 18 2-13 12 4 18-17-10-17 10 4-18L6 24l18-2z" fill="#4a5470" stroke="#1b1b22" stroke-width="3" stroke-linejoin="round"/>`),
  sun: S(`<g ${K}><circle cx="32" cy="32" r="14" fill="#ffd23a"/></g><g stroke="#ffb01f" stroke-width="5" stroke-linecap="round"><path d="M32 4v8M32 52v8M4 32h8M52 32h8M12 12l6 6M46 46l6 6M12 52l6-6M46 18l6-6"/></g>`),
  sort: S(`<g ${K} fill="none" stroke-width="5"><path d="M20 10v44M10 44l10 10 10-10M44 54V10M34 20l10-10 10 10"/></g>`),
}
