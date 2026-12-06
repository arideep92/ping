import Link from 'next/link';

interface PingLogoProps {
  size?: 'sm' | 'md' | 'lg';
  href?: string;
}

export function PingLogo({ size = 'md', href = '/' }: PingLogoProps) {
  const iconDim = size === 'sm' ? 28 : size === 'lg' ? 40 : 32;
  const textClass = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  const content = (
    <span className="inline-flex items-center gap-2.5 select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/ping-icon.png"
        alt=""
        aria-hidden="true"
        width={iconDim}
        height={iconDim}
        className="shrink-0 rounded-xl shadow-xs"
      />
      <span
        className={`${textClass} font-display font-bold tracking-[-0.03em] text-[var(--text-primary)]`}
      >
        Ping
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
