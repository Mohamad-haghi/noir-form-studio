import { ArrowDown } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui-kit/Button";

export function Hero() {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setOffset(Math.min(window.scrollY, 900)));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section
      id="hero"
      className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden border-b border-border pb-16 pt-28 sm:pb-20 sm:pt-32"
    >
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_22%,var(--surface-2),var(--background)_66%)]" />
        <div className="absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-background via-background/90 to-transparent" />
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 top-[5.5rem] flex h-[min(43vh,390px)] items-center justify-center px-5 sm:top-24 sm:h-[min(48vh,440px)]"
        aria-hidden="true"
      >
        <img
          src="/brand/haghi-studio-logo-clean.svg"
          alt=""
          width={1280}
          height={720}
          fetchPriority="high"
          decoding="async"
          className="h-full w-full max-w-[min(86vw,470px)] object-contain"
        />
      </div>

      <div
        className="relative z-10 mx-auto w-full max-w-[1600px] px-5 sm:px-8"
        style={{ opacity: Math.max(0, 1 - offset / 520) }}
      >
        <h1 className="display-hero max-w-3xl text-balance">
          <span className="anim-fade-up block [animation-delay:200ms]">سبک شما</span>
          <span className="anim-fade-up block text-brand [animation-delay:340ms]">امضای شما</span>
        </h1>

        <div className="anim-fade-up mt-7 flex flex-col gap-7 [animation-delay:520ms] lg:flex-row lg:items-end lg:justify-between">
          <p className="max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
            پیرایش دقیق، متناسب با سلیقه و سبک شخصی شما.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button size="lg" asChild>
              <a href="/#barbers">انتخاب آرایشگر برای هماهنگی نوبت</a>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <a href="#studio">درباره مجموعه</a>
            </Button>
          </div>
        </div>
      </div>

      <a
        href="#studio"
        aria-label="رفتن به بخش معرفی مجموعه"
        className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-muted-foreground transition-colors hover:text-brand sm:flex"
      >
        <span className="label">بیشتر ببینید</span>
        <ArrowDown className="anim-scroll-hint h-4 w-4" strokeWidth={1.5} />
      </a>
    </section>
  );
}
