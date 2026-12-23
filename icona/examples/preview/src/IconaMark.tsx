/** Icona's logo: the circle and the rounded square icons are drawn on. Same art as public/favicon.svg. */
export function IconaMark({ size, title, className }: { size: number; title?: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path fill="#3B6EF5" d="M6 8h1.2a8.5 8.5 0 0 0 8.8 8.8V18a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-6a4 4 0 0 1 4-4Z" />
      <circle cx="15.5" cy="8.5" r="6.5" fill="#F97362" />
    </svg>
  );
}
