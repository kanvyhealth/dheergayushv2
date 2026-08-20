import Image from 'next/image';
import Link from 'next/link';

/** Source asset is 1024×244 — the horizontal lockup with wordmark and tagline. */
const LOGO_WIDTH = 1024;
const LOGO_HEIGHT = 244;

export type BrandLogoSize = 'sm' | 'md' | 'lg';
export type BrandLogoTone = 'default' | 'inverse';

const HEIGHTS: Record<BrandLogoSize, number> = {
  sm: 32,
  md: 40,
  lg: 48,
};

export function BrandLogo({
  href,
  size = 'md',
  tone = 'default',
  className = '',
  priority = false,
}: {
  href?: string;
  size?: BrandLogoSize;
  /** `inverse` uses a light wordmark for dark bands (auth panel, footer). */
  tone?: BrandLogoTone;
  className?: string;
  priority?: boolean;
}): React.ReactElement {
  const height = HEIGHTS[size];
  const width = Math.round((height * LOGO_WIDTH) / LOGO_HEIGHT);
  const src = tone === 'inverse' ? '/brand/logo-on-dark.png' : '/brand/logo.png';

  const image = (
    <Image
      src={src}
      alt="DHEERGAYUSH — Your personal health expert, just a tap away"
      width={width}
      height={height}
      priority={priority}
      className="h-auto max-w-full"
      style={{ height, width: 'auto' }}
    />
  );

  if (href === undefined) {
    return <span className={`inline-flex shrink-0 items-center ${className}`}>{image}</span>;
  }

  return (
    <Link
      href={href}
      className={`inline-flex shrink-0 items-center transition-opacity hover:opacity-80 ${className}`}
    >
      {image}
    </Link>
  );
}
