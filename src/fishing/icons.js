// Inline SVG icons for the HUD, drawn in the chunky outlined style of the game.
const S = (body, vb = '0 0 64 64') => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
const K = 'stroke="#1b1b22" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"'

export const ICONS = {
  cash: S(`
    <g ${K}>
      <rect x="6" y="30" width="44" height="22" rx="3" fill="#2fa84a" transform="rotate(-18 28 41)"/>
      <rect x="10" y="22" width="44" height="22" rx="3" fill="#3fc35a" transform="rotate(-18 32 33)"/>
      <rect x="14" y="14" width="44" height="22" rx="3" fill="#55d86b" transform="rotate(-18 36 25)"/>
      <rect x="30" y="12" width="9" height="26" fill="#ffd23a" transform="rotate(-18 36 25)"/>
    </g>
    <circle cx="25" cy="29" r="4" fill="#2a8a3c" transform="rotate(-18 36 25)"/>`),
  book: S(`
    <g ${K}>
      <path d="M12 10h36a4 4 0 0 1 4 4v38a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V12z" fill="#2f7ef0"/>
      <path d="M14 46h38v8H14a4 4 0 0 1 0-8z" fill="#f4f1e6"/>
      <path d="M10 12v38" fill="none"/>
      <path d="M38 10v18l5-4 5 4V10z" fill="#e8434b"/>
    </g>
    <path d="M18 16h12" stroke="#9cc4ff" stroke-width="3" stroke-linecap="round"/>`),
  basket: S(`
    <g ${K}>
      <path d="M18 28c0-14 28-14 28 0" fill="none" stroke-width="5"/>
      <path d="M18 28c0-14 28-14 28 0" fill="none" stroke="#d9d9de" stroke-width="2.5"/>
      <path d="M6 26h52l-6 28a4 4 0 0 1-4 3H16a4 4 0 0 1-4-3z" fill="#e8343f"/>
      <path d="M6 26h52v7H6z" fill="#ff5a63"/>
      <path d="M22 36v14M32 36v14M42 36v14" fill="none" stroke="#a31620"/>
    </g>`),
  clover: S(`
    <g ${K} fill="#3fcf4a">
      <path d="M32 31C22 31 14 24 17 16c3-6 12-5 15 2 3-7 12-8 15-2 3 8-5 15-15 15z"/>
      <path d="M32 33c-10 0-18 7-15 15 3 6 12 5 15-2 3 7 12 8 15 2 3-8-5-15-15-15z"/>
      <path d="M31 32c0-10-7-18-15-15-6 3-5 12 2 15-7 3-8 12-2 15 8 3 15-5 15-15z"/>
      <path d="M33 32c0-10 7-18 15-15 6 3 5 12-2 15 7 3 8 12 2 15-8 3-15-5-15-15z"/>
    </g>
    <path d="M32 40l4 18" stroke="#1b1b22" stroke-width="5" stroke-linecap="round"/>
    <path d="M32 40l4 18" stroke="#2e9a37" stroke-width="2" stroke-linecap="round"/>
    <circle cx="25" cy="22" r="3" fill="#a6f59c"/>`),
  magnet: S(`
    <g ${K}>
      <path d="M10 22v12a22 22 0 0 0 22 22V42a8 8 0 0 1-8-8V22z" fill="#e8343f"/>
      <path d="M54 22v12a22 22 0 0 1-22 22V42a8 8 0 0 0 8-8V22z" fill="#2f6ff0"/>
      <rect x="10" y="10" width="14" height="12" fill="#f4f6fa"/>
      <rect x="40" y="10" width="14" height="12" fill="#f4f6fa"/>
    </g>
    <path d="M14 28v6a18 18 0 0 0 8 15" fill="none" stroke="#ff8f96" stroke-width="3" stroke-linecap="round"/>`),
  weight: S(`
    <g ${K}>
      <path d="M22 22a10 10 0 1 1 20 0" fill="none" stroke-width="7"/>
      <path d="M22 22a10 10 0 1 1 20 0" fill="none" stroke="#8d96a3" stroke-width="3.5"/>
      <path d="M16 24h32l8 30a3 3 0 0 1-3 4H11a3 3 0 0 1-3-4z" fill="#6f7987"/>
    </g>
    <text x="32" y="50" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="15" fill="#fff">KG</text>`),
  bag: S(`
    <g ${K}>
      <path d="M22 16v-4a10 10 0 0 1 20 0v4" fill="none" stroke-width="6"/>
      <path d="M22 16v-4a10 10 0 0 1 20 0v4" fill="none" stroke="#a5652b" stroke-width="2.5"/>
      <rect x="10" y="16" width="44" height="42" rx="10" fill="#c97a34"/>
      <rect x="16" y="34" width="32" height="18" rx="4" fill="#e09544"/>
      <path d="M10 28h44" fill="none"/>
      <rect x="28" y="24" width="8" height="12" rx="2" fill="#ffcf3a"/>
      <rect x="4" y="30" width="8" height="20" rx="3" fill="#a5652b"/>
      <rect x="52" y="30" width="8" height="20" rx="3" fill="#a5652b"/>
    </g>`),
  cloud: S(`
    <g ${K}>
      <path d="M16 48a11 11 0 0 1 1-22 15 15 0 0 1 28-4 12 12 0 0 1 5 24z" fill="#e8f2ff"/>
    </g>
    <path d="M18 44a8 8 0 0 1 2-14" fill="none" stroke="#b5cdee" stroke-width="3" stroke-linecap="round"/>`, '0 0 64 64'),
  star: S(`<path d="M32 6l7 16 17 2-13 11 4 17-15-9-15 9 4-17L8 24l17-2z" fill="#ffd23a" stroke="#1b1b22" stroke-width="3" stroke-linejoin="round"/>`),
}
