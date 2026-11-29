/** Mark: an ink nib stroke that resolves into a tick. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden>
      <rect width="28" height="28" rx="8" fill="#1f3a93" />
      <path
        d="M6.5 16.2c1.6-.4 2.6.6 3.6 2.4.5.9 1 .9 1.5.1L20.8 7.5"
        stroke="#fff"
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M8 21.5h12.5" stroke="#b6c6ee" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <Logo size={size} />
      <span className="text-[1.15rem] font-bold tracking-[-0.02em] text-graphite-900">SignOff</span>
    </span>
  );
}
