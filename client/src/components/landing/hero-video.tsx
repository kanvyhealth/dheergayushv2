/**
 * Hero marketing video.
 *
 * Muted autoplay is required for browsers to allow playback without a user gesture.
 * `playsInline` keeps iOS from forcing fullscreen. The clip is decorative — the hero
 * copy already states what the product does.
 *
 * **The plate holds a 4:3 box whether or not the video ever arrives.** A `<video>` with
 * no intrinsic size falls back to 300×150, so until metadata loads the hero collapsed to
 * a short bar and then jumped to full height — a layout shift on the first screen of the
 * site, and on a slow connection or an unplayable codec it simply stayed a stub. The
 * ratio matches the admin-supplied `<img>` branch on the page, so both look the same to
 * the layout, which is what that branch already claims. The gradient plate shows through
 * as a deliberate backdrop rather than an empty rectangle.
 */
export function HeroVideo(): React.ReactElement {
  return (
    <div className="relative mx-auto w-full max-w-2xl">
      <div className="landing-hero-plate aspect-[4/3] max-h-[min(32rem,70vh)] overflow-hidden">
        <video
          className="h-full w-full object-cover"
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          aria-hidden="true"
        >
          <source src="/videos/hero.mp4" type="video/mp4" />
        </video>
      </div>
    </div>
  );
}
