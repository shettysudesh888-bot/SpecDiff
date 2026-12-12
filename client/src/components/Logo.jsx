/** SpecDiff mark: two offset contract sheets with a change marker. Decorative unless titled. */
export default function Logo({ size = 32, title }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : "true"}
      aria-label={title}
      className="shrink-0"
    >
      <rect width="32" height="32" rx="8" fill="#4F46E5" />
      <rect x="7" y="7" width="12" height="15" rx="2" fill="#C7D2FE" />
      <rect x="13" y="11" width="12" height="15" rx="2" fill="#FFFFFF" />
      <rect x="15.5" y="15" width="7" height="1.8" rx="0.9" fill="#4F46E5" />
      <rect x="15.5" y="19" width="4.5" height="1.8" rx="0.9" fill="#94A3B8" />
      <circle cx="25" cy="11" r="3.2" fill="#F59E0B" stroke="#4F46E5" strokeWidth="1.5" />
    </svg>
  );
}
