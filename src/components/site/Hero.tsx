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
      className="relative isolate flex min-h-[100svh] flex-col items-center justify-center gap-5 overflow-hidden border-b border-border px-5 pb-16 pt-28 sm:gap-7 sm:px-8 sm:pb-20 sm:pt-32"
    >
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_24%,hsl(var(--brand)/0.10),transparent_58%)]" />
        <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-background/80 to-transparent" />
      </div>

      <div className="relative z-10 flex w-full max-w-[760px] justify-center">
        <img
          src="/brand/haghi-studio-logo-clean.svg"
          alt="لوگوی سالن حقی، HAGHI STUDIO"
          width={1280}
          height={720}
          fetchPriority="high"
          decoding="async"
          className="h-[25svh] max-h-[250px] w-full max-w-[430px] object-contain brightness-110 contrast-110 saturate-110 sm:h-[34svh] sm:max-h-[320px]"
        />
      </div>

      <div
        className="relative z-10 mx-auto w-full max-w-[900px] text-center"
        style={{ opacity: Math.max(0, 1 - offset / 520) }}
      >
        <p className="label mb-4 text-brand [animation-delay:120ms]">HAGHI STUDIO</p>
        <h1 className="display-hero text-balance">
          <span className="anim-fade-up block [animation-delay:200ms]">سبک شما</span>
          <span className="anim-fade-up block text-brand [animation-delay:340ms]">امضای شما</span>
        </h1>
        <div className="anim-fade-up mx-auto mt-5 flex max-w-3xl flex-col items-center gap-5 [animation-delay:520ms]">
          <p className="max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
            پیرایش دقیق، متناسب با سلیقه و سبک شخصی شما.
          </p>
          <div className="flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row sm:items-center">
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
        className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-muted-foreground transition-colors hover:text-brand sm:flex"
      >
        <span className="label">بیشتر ببینید</span>
        <ArrowDown className="anim-scroll-hint h-4 w-4" strokeWidth={1.5} />
      </a>
    </section>
  );
}
