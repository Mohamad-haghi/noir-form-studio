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
      className="relative isolate flex min-h-[100svh] flex-col justify-center overflow-hidden border-b border-border bg-background px-5 pb-20 pt-28 sm:px-8 sm:pb-20 sm:pt-32"
    >
      <img
        src="/brand/haghi-studio-hero.png"
        alt="فضای داخلی و نشان طلایی HAGHI STUDIO"
        width={1536}
        height={1024}
        fetchPriority="high"
        decoding="async"
        className="absolute inset-0 -z-20 h-full w-full object-cover object-[52%_center]"
      />
      <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-t from-background via-background/45 to-background/10 sm:bg-gradient-to-l sm:from-background/85 sm:via-background/35 sm:to-transparent" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_78%_48%,hsl(var(--brand)/0.08),transparent_55%)]" aria-hidden="true" />

      <div
        className="relative z-10 mx-auto flex w-full max-w-[1200px] justify-center sm:justify-end"
        style={{ opacity: Math.max(0, 1 - offset / 520) }}
      >
        <div className="w-full max-w-[540px] text-center sm:text-right">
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
        className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-muted-foreground transition-colors hover:text-brand sm:flex"
      >
        <span className="label">بیشتر ببینید</span>
        <ArrowDown className="anim-scroll-hint h-4 w-4" strokeWidth={1.5} />
      </a>
    </section>
  );
}
