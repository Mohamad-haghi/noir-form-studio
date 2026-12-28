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
      className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden border-b border-border pb-20 pt-28 sm:pb-24 sm:pt-32"
    >
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <img
          src="/brand/haghi-studio-logo.JPG"
          alt=""
          width={1280}
          height={720}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center mix-blend-screen"
        />
        <div className="absolute inset-0 bg-background/10" />
        <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-background/75 to-transparent sm:h-44" />
        <div className="absolute inset-x-0 bottom-0 h-[68%] bg-gradient-to-t from-background via-background/90 to-background/5" />
      </div>

      <div
        className="relative z-10 mx-auto w-full max-w-[1600px] px-5 sm:px-8"
        style={{ opacity: Math.max(0, 1 - offset / 520) }}
      >
        <div className="max-w-2xl">
          <p className="label mb-5 text-brand [animation-delay:120ms]">HAGHI STUDIO · مشهد</p>
          <h1 className="display-hero max-w-3xl text-balance">
            <span className="anim-fade-up block [animation-delay:200ms]">سبک شما</span>
            <span className="anim-fade-up block text-brand [animation-delay:340ms]">امضای شما</span>
          </h1>
          <div className="anim-fade-up mt-6 flex flex-col gap-6 [animation-delay:520ms] lg:flex-row lg:items-end lg:justify-between">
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
