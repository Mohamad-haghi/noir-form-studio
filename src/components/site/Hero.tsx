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
      className="relative isolate flex min-h-[100svh] flex-col justify-center overflow-hidden border-b border-border bg-background px-5 pb-12 pt-28 sm:px-8 sm:py-24"
    >
      <div className="mx-auto flex w-full max-w-[900px] flex-1 flex-col items-center justify-center gap-7 sm:gap-9">
        <div className="relative mx-auto w-full max-w-[800px] overflow-hidden rounded-2xl border border-border/60 bg-card/30 shadow-[0_24px_80px_-36px_hsl(var(--foreground)/0.35)]">
          <img
            src="/brand/haghi-studio-hero.png"
            alt="تصویر اصلی برند HAGHI STUDIO با نشان خطاطی حقی"
            width={1536}
            height={1024}
            fetchPriority="high"
            decoding="async"
            className="block h-auto max-h-[46svh] w-full object-contain sm:max-h-[60svh]"
          />
        </div>

        <div
          className="relative z-10 w-full text-center sm:text-right"
          style={{ opacity: Math.max(0, 1 - offset / 520) }}
        >
          <p className="label mb-4 text-brand [animation-delay:120ms]">HAGHI STUDIO</p>
          <h1 className="display-hero text-balance">
            <span className="anim-fade-up block [animation-delay:200ms]">سبک شما</span>
            <span className="anim-fade-up block text-brand [animation-delay:340ms]">امضای شما</span>
          </h1>
          <div className="anim-fade-up mt-5 flex flex-col items-center gap-5 [animation-delay:520ms] sm:items-end">
            <p className="max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
              پیرایش دقیق، متناسب با سلیقه و سبک شخصی شما.
            </p>
            <div className="flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row sm:justify-start">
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
        className="mt-8 hidden flex-col items-center gap-2 text-muted-foreground transition-colors hover:text-brand sm:flex"
      >
        <span className="label">بیشتر ببینید</span>
        <ArrowDown className="anim-scroll-hint h-4 w-4" strokeWidth={1.5} />
      </a>
    </section>
  );
}
