import Image from 'next/image';

import { RemedyVisual, remedyVariant } from '@/components/landing/remedy-visual';

/**
 * A catalogue image when the API has one, otherwise the illustrated placeholder.
 *
 * Uses `fill` — the parent must be `relative` with an explicit aspect ratio or height.
 * Callers own the outer frame (e.g. `landing-card-media`); this component fills it.
 */
export function ProductImage({
  slug,
  images,
  sizes,
  className = 'object-contain object-center p-3 sm:p-4',
  placeholderClassName = 'h-32 w-32 sm:h-36 sm:w-36',
}: {
  slug: string;
  images: string[];
  sizes: string;
  className?: string;
  placeholderClassName?: string;
}): React.ReactElement {
  const src = images[0];

  if (src) {
    return (
      <Image
        src={src}
        alt=""
        fill
        sizes={sizes}
        className={className}
        data-testid="product-image"
      />
    );
  }

  return (
    <span
      className="absolute inset-0 flex items-center justify-center"
      data-testid="product-image-placeholder"
    >
      <RemedyVisual
        kind="medicine"
        variant={remedyVariant(slug)}
        className={placeholderClassName}
      />
    </span>
  );
}
