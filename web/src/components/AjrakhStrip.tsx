/** A thin block-print border: indigo ground, madder and cloth geometry. Decorative. */
export function AjrakhStrip({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={`block h-3 w-full ${className}`}>
      <defs>
        <pattern id="ajrakh" width="24" height="12" patternUnits="userSpaceOnUse">
          <rect width="24" height="12" fill="#141e3c" />
          <rect y="1" width="24" height="1" fill="#ffffff" />
          <rect y="10" width="24" height="1" fill="#ffffff" />
          <path d="M6 2.5 9.5 6 6 9.5 2.5 6Z" fill="#a62b32" stroke="#ffffff" />
          <path d="M18 3v6M15 6h6" stroke="#ffffff" strokeWidth="1.5" />
          <path d="M12 3.5 13.5 6 12 8.5 10.500 6Z" fill="#2b4a9b" />
        </pattern>
      </defs>
      <rect width="100%" height="12" fill="url(#ajrakh)" />
    </svg>
  );
}
