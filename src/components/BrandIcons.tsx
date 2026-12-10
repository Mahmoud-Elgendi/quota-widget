import type { ProviderId } from '../types/quota';
// Bundled vector marks and provider monograms; no remote images or icon package.
export function BrandIcon({ id }: { id: ProviderId }) {
  return <span className={`brand brand-${id}`} aria-hidden="true"><svg viewBox="0 0 32 32" fill="none">
    {id === 'claude' && <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">{Array.from({ length: 12 }, (_, i) => <path key={i} d={`M16 ${i % 2 ? 3 : 1}v${i % 2 ? 10 : 12}`} transform={`rotate(${i * 30} 16 16)`}/>)}</g>}
    {id === 'chatgpt' && <g stroke="currentColor" strokeWidth="1.45" strokeLinejoin="round">{Array.from({ length: 6 }, (_, i) => <path key={i} d="M16 5c-5-3-11 1-10 7l1 6 9 5 6-4V9Z" transform={`rotate(${i * 60} 16 16)`}/>)}</g>}
    {id === 'magnific' && <><rect x="1" y="1" width="30" height="30" rx="2" fill="#09090b"/><path d="m6 24 5-16h6l3 7 2-7h5l-5 16h-5l-4-9-3 9Z" fill="white"/></>}
    {id === 'google_flow' && <><path d="M28 16c0-1-.1-2-.3-3H16v6h6a6 6 0 0 1-3 4l4.5 3.5C27 24 28 20 28 16Z" fill="#4285f4"/><path d="M16 29c4 0 7-1.4 9-3.6L20.5 22c-3.5 2.4-8.3 1-10-3.5L6 22C8 26 11.5 29 16 29Z" fill="#34a853"/><path d="M10.5 18.5a8 8 0 0 1 0-5L6 10a14 14 0 0 0 0 12Z" fill="#fbbc05"/><path d="M16 9c2 0 3.5.7 5 2l4-4C18.5 1 10 3 6 10l4.5 3.5C11.5 10.5 13.5 9 16 9Z" fill="#ea4335"/></>}
    {id === 'cursor' && <><path d="m16 2 13 7.5v15L16 32 3 24.5v-15Z" fill="currentColor" opacity=".12"/><path d="m5 10 11 6.5L27 10M16 16.5V29M16 3 5 24l11-7.5 11 7.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></>}
    {id === 'midjourney' && <g stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"><path d="M4 24h24l-5 5H9ZM16 3v19H5ZM18 6l9 16h-9Z"/><path d="M3 31h26"/></g>}
    {id === 'elevenlabs' && <g fill="currentColor"><rect x="8" y="4" width="5" height="24" rx="1"/><rect x="19" y="4" width="5" height="24" rx="1"/></g>}
  </svg></span>;
}
