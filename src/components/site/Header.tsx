import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui-kit/Button";
import { business, navigation } from "@/data/site";
import { cn } from "@/lib/utils";

export function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuCloseRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    document.body.style.overflow = "hidden";
    menuCloseRef.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = document.getElementById("mobile-site-menu");
      const focusable = dialog?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [menuOpen]);

  return (
    <>
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-[100] transition-[background-color,border-color,backdrop-filter] duration-500 ease-editorial",
        scrolled
          ? "border-b border-border bg-background/85 backdrop-blur-md"
          : "border-b border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto grid h-16 max-w-[1600px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 sm:h-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <Link
          to="/"
          className="inline-flex w-fit max-w-full shrink-0 whitespace-nowrap font-display text-[0.95rem] font-bold leading-none tracking-[0.015em] transition-colors hover:text-brand sm:text-lg sm:tracking-[0.025em]"
          aria-label="صفحه اصلی سالن حقی، HAGHI STUDIO"
        >
          <span className="block whitespace-nowrap font-display text-[0.95rem] font-bold leading-none tracking-[0.015em] sm:text-lg sm:tracking-[0.025em]">HAGHI STUDIO</span>
        </Link>

        <nav aria-label="منوی اصلی" className="hidden justify-center lg:flex">
          <ul className="flex items-center gap-8">
            {navigation.map((item) => (
              <li key={item.label}>
                <a
                  href={item.href}
                  className="label relative text-muted-foreground transition-colors after:absolute after:-bottom-2 after:right-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-brand after:transition-transform after:duration-300 hover:text-foreground hover:after:origin-left hover:after:scale-x-100"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center justify-end gap-2">
          <Button size="sm" className="hidden sm:inline-flex" variant="solid" asChild>
            <a href="/#barbers">انتخاب آرایشگر</a>
          </Button>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="grid h-11 w-11 shrink-0 place-items-center text-foreground transition-colors hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand lg:hidden"
            aria-label="باز کردن منو"
            aria-expanded={menuOpen}
            aria-controls="mobile-site-menu"
          >
            <Menu className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      </header>

      <div
        className={cn(
          "fixed inset-0 z-[110] bg-black/35 transition-[opacity,visibility] duration-300 ease-editorial lg:hidden",
          menuOpen ? "visible opacity-100" : "invisible opacity-0",
        )}
        onClick={() => setMenuOpen(false)}
        aria-hidden={!menuOpen}
      >
        <div
          id="mobile-site-menu"
          className="absolute inset-y-0 right-0 flex w-[min(88vw,420px)] flex-col bg-background shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-label="منوی سایت"
        >
          <div className="flex h-16 shrink-0 items-center justify-between px-5 sm:h-20 sm:px-8">
            <span className="whitespace-nowrap font-display text-base font-bold leading-none tracking-[0.02em]">HAGHI STUDIO</span>
            <button
              ref={menuCloseRef}
              type="button"
              onClick={() => setMenuOpen(false)}
              className="grid h-11 w-11 place-items-center transition-colors hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
              aria-label="بستن منو"
            >
              <X className="h-5 w-5" strokeWidth={1.5} />
            </button>
          </div>

          <nav
            aria-label="منوی موبایل"
            className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-5 pb-10 sm:px-8"
          >
            <ul className="mt-6 flex flex-col">
              {navigation.map((item, index) => (
                <li key={item.label} className="border-b border-border">
                  <a
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="flex items-baseline gap-4 py-5 transition-colors hover:text-brand"
                    style={{ transitionDelay: `${index * 20}ms` }}
                  >
                    <span className="numeric-display w-6 text-xs text-brand">{String(index + 1).padStart(2, "0")}</span>
                    <span className="display-lg">{item.label}</span>
                  </a>
                </li>
              ))}
            </ul>

            <div className="mt-10 space-y-6">
              <Button size="lg" block asChild>
                <a href="/#barbers" onClick={() => setMenuOpen(false)}>انتخاب آرایشگر برای هماهنگی نوبت</a>
              </Button>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>{business.name} · {business.address.line1}، {business.address.city}</p>
              </div>
            </div>
          </nav>
        </div>
      </div>
    </>
  );
}
