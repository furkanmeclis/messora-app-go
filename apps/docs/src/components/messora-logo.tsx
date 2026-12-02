/** The Messora mark: an "m" in an indigo speech bubble with a mint AI dot. */
export function MessoraMark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden focusable="false">
      <path
        d="M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H26l-12 9v-9a10 10 0 0 1-10-10V16A10 10 0 0 1 14 6z"
        className="fill-[#3b4cca] dark:fill-[#5b6bf0]"
      />
      <path
        d="M19 39V24a5 5 0 0 1 10 0v15M29 24a5 5 0 0 1 10 0v15M39 24a5 5 0 0 1 6-4.9"
        fill="none"
        stroke="#fff"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <circle cx="47" cy="17" r="4" fill="#2dd4a7" />
    </svg>
  );
}

/** Mark, wordmark and a tag ("API", "Partner API"), for the docs navigation. */
export function MessoraDocsLogo({ badge = 'API' }: { badge?: string }) {
  return (
    <span className="inline-flex items-center gap-2" aria-label={`Messora ${badge}`} role="img">
      <MessoraMark />
      <span aria-hidden className="font-display text-[19px] leading-none font-extrabold tracking-[-0.03em]">
        messora
      </span>
      <span
        aria-hidden
        className="rounded-md bg-fd-primary/12 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-fd-primary"
      >
        {badge}
      </span>
    </span>
  );
}
