import Link from 'next/link';

interface PingLogoProps {
  size?: 'sm' | 'md' | 'lg';
  href?: string;
}

export function PingLogo({ size = 'md', href = '/' }: PingLogoProps) {
  const iconDim = size === 'sm' ? 26 : size === 'lg' ? 38 : 30;
  const textClass = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  const content = (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="9" fill="#FF4D2D" />
        <circle cx="15" cy="17" r="7.5" stroke="#0A0A0B" strokeWidth="2.2" strokeOpacity="0.22" />
        <circle cx="15" cy="17" r="4" fill="#FFFFFF" />
        <circle cx="22.5" cy="9.5" r="2.2" fill="#FFFFFF" />
      </svg>
      <span
        className={`${textClass} font-display font-bold tracking-[-0.03em] text-[var(--text-primary)]`}
      >
        ping
      </span>
    </span>
  );

  if (!href) {
    return content;
  }

  return (
    <Link
      href={href}
      className="inline-flex items-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
    >
      {content}
    </Link>
  );
}
