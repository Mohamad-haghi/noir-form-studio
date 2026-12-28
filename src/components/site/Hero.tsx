import { ArrowDown } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui-kit/Button";
import { business } from "@/data/site";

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
      className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden border-b border-border pb-16 sm:pb-20"
    >
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_72%_35%,var(--surface-2),var(--background)_58%)]" />
        <div className="absolute inset-y-0 right-[7%] hidden w-px bg-gradient-to-b from-transparent via-brand/35 to-transparent sm:block" />
        <div className="absolute right-[10%] top-[17%] hidden aspect-square w-[min(34vw,420px)] overflow-hidden border border-brand/25 sm:block">
          <img
            src="/brand/haghi-studio-logo.JPG"
            alt=""
            width={1280}
            height={720}
            fetchPriority="high"
            className="absolute left-1/2 top-1/2 h-auto w-[900px] max-w-none -translate-x-1/2 -translate-y-1/2 mix-blend-screen opacity-80"
          />
          <span className="absolute inset-4 border border-brand/15" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/35 to-background/5" />
      </div>

      <div
        className="mx-auto w-full max-w-[1600px] px-5 sm:px-8"
        style={{ opacity: Math.max(0, 1 - offset / 520) }}
      >
        <div className="mb-8 flex items-center gap-4 sm:mb-10">
          <span className="relative block h-14 w-20 overflow-hidden border border-brand/25 sm:hidden" aria-hidden="true">
            <img src="/brand/haghi-studio-logo.JPG" alt="" className="absolute left-1/2 top-1/2 h-auto w-[360px] max-w-none -translate-x-1/2 -translate-y-1/2 mix-blend-screen" />
          </span>
          <div>
            <p className="label text-brand"><bdi dir="ltr">{business.brandName}</bdi></p>
            <p className="mt-1 text-sm text-muted-foreground">{business.name} · مشهد</p>
          </div>
        </div>

        <h1 className="display-hero max-w-3xl text-balance">
          <span className="anim-fade-up block [animation-delay:200ms]">سبک شما.</span>
          <span className="anim-fade-up block text-brand [animation-delay:340ms]">امضای شما.</span>
        </h1>

        <div className="anim-fade-up mt-8 flex flex-col gap-8 [animation-delay:520ms] lg:flex-row lg:items-end lg:justify-between">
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
