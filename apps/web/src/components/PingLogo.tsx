import Link from 'next/link';

interface PingLogoProps {
  size?: 'sm' | 'md' | 'lg';
  href?: string;
}

export function PingLogo({ size = 'md', href = '/' }: PingLogoProps) {
  const iconDim = size === 'sm' ? 24 : size === 'lg' ? 36 : 28;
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
        <rect width="32" height="32" rx="9" fill="#111622" stroke="#1F293D" strokeWidth="1.2" />
        <circle cx="16" cy="16" r="9" stroke="#1D9BF0" strokeOpacity="0.32" strokeWidth="1.5" />
        <circle cx="16" cy="16" r="4.2" fill="#1D9BF0" />
        <circle cx="22.5" cy="9.5" r="1.8" fill="#60A5FA" />
      </svg>
      <span className={`${textClass} font-semibold tracking-tight text-[#F3F5F8]`}>Ping</span>
    </span>
  );

  if (!href) {
    return content;
  }

  return (
    <Link
      href={href}
      className="inline-flex items-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D9BF0]"
    >
      {content}
    </Link>
  );
}
