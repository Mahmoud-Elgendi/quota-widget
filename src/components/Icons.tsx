export function Icon({ name, size = 18 }: { name: 'sync' | 'settings' | 'lock' | 'unlock' | 'arrow' | 'close' | 'check' | 'back' | 'desktop' | 'external' | 'plus' | 'edit'; size?: number }) {
  const paths: Record<typeof name, React.ReactNode> = {
    sync: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 12-1l2 2M4 16l2 2a7 7 0 0 0 12-1"/></>,
    settings: <><path d="m9 3-.6 2.2-2 .9-2-.7-2 3.4L4 10.5v3L2.4 15l2 3.5 2-.7 2 .9L9 21h4l.7-2.3 2-.9 2 .7 2-3.5-1.7-1.5v-3l1.7-1.7-2-3.4-2 .7-2-.9L13 3Z"/><circle cx="11" cy="12" r="3"/></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></>,
    unlock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7-2M12 14v3"/></>,
    arrow: <path d="m9 5 7 7-7 7"/>, close: <path d="m6 6 12 12M6 18 18 6"/>, check: <path d="m5 12 4 4L19 6"/>, back: <path d="m14 5-7 7 7 7"/>,
    desktop: <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></>,
    external: <><path d="M14 3h7v7M21 3 10 14"/><path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    edit: <><path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 15Z"/></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
