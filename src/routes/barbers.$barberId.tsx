import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui-kit/Button";
import { Reveal } from "@/components/ui-kit/Reveal";
import { business, getBarber } from "@/data/site";
import { getPublicSiteOrigin } from "@/lib/seo";

const weekdayNames = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];

export const Route = createFileRoute("/barbers/$barberId")({
  loader: ({ params }) => {
    const barber = getBarber(params.barberId);
    if (!barber) throw notFound();
    return { barberId: barber.id, name: barber.name };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return { meta: [{ title: `آرایشگر پیدا نشد | ${business.name}` }, { name: "robots", content: "noindex" }] };
    }
    const title = `${loaderData.name} | ${business.name} — ${business.brandName}`;
    const description = `${loaderData.name}، آرایشگر سالن حقی با برند HAGHI STUDIO در مشهد، بلوار پیروزی ۶۲، جنب هتل آبان. برای هماهنگی نوبت تماس بگیرید.`;
    const origin = getPublicSiteOrigin();
    const canonical = origin ? `${origin}/barbers/${loaderData.barberId}` : undefined;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "profile" },
        ...(canonical ? [{ property: "og:url", content: canonical }] : []),
        { property: "og:locale", content: "fa_IR" },
        { property: "og:site_name", content: business.brandName },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: canonical ? [{ rel: "canonical", href: canonical }] : [],
    };
  },
  component: BarberProfilePage,
});

function BarberProfilePage() {
  const { barberId } = Route.useParams();
  const barber = getBarber(barberId);
  if (!barber) return null;
  const primaryPhone = barber.phoneNumbers[0];

  return (
    <section className="border-b border-border pt-28 pb-20 sm:pt-32 lg:pt-40">
      <div className="mx-auto max-w-4xl px-5 sm:px-8">
        <Link
          to="/"
          className="label inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-brand"
        >
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          بازگشت به صفحه اصلی
        </Link>
        <div className="mt-12 grid gap-10 sm:grid-cols-[0.7fr_1.3fr] sm:items-end">
          <Reveal
            className="relative isolate grid aspect-square place-items-center overflow-hidden border border-border bg-[radial-gradient(ellipse_at_50%_42%,var(--surface-2),var(--background)_72%)]"
          >
            <div aria-hidden="true" className="absolute inset-4 border border-brand/20" />
            <div aria-hidden="true" className="absolute inset-x-7 top-7 flex items-center justify-between">
              <span className="label text-brand">HAGHI STUDIO</span>
              <span className="label text-muted-foreground">{barber.order}</span>
            </div>
            <span
              aria-hidden="true"
              className="relative font-display text-[clamp(7rem,18vw,12rem)] font-extrabold leading-none tracking-widest text-transparent opacity-80 [-webkit-text-stroke:1px_var(--brand)]"
            >
              {barber.order}
            </span>
            <div aria-hidden="true" className="absolute inset-x-7 bottom-7 flex items-center gap-3">
              <span className="label text-muted-foreground">BARBER</span>
              <span className="h-px flex-1 bg-border-strong" />
              <span className="label text-muted-foreground">MASHHAD</span>
            </div>
          </Reveal>
          <Reveal delay={90}>
            <p className="label text-brand">آرایشگر <bdi dir="ltr">{business.brandName}</bdi></p>
            <h1 className="display-xl mt-5">{barber.name}</h1>
            <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
              برای هماهنگی نوبت و دریافت اطلاعات بیشتر، مستقیماً تماس بگیرید.
            </p>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-3">
              {barber.phoneNumbers.map((phone) => (
                <a key={phone.href} href={phone.href} dir="ltr" className="font-semibold underline decoration-border underline-offset-4">
                  {phone.display}
                </a>
              ))}
            </div>
            {primaryPhone ? (
              <Button asChild size="lg" className="mt-8">
                <a href={primaryPhone.href}>تماس با {barber.firstName}</a>
              </Button>
            ) : null}
          </Reveal>
        </div>
        <div className="mt-14 grid gap-8 border-t border-border pt-8 sm:grid-cols-2">
          <div>
            <p className="label text-brand">روزهای کاری</p>
            <p className="mt-3 text-sm font-semibold">
              {barber.workingDays.map((day) => weekdayNames[day]).join("، ")}
            </p>
          </div>
          <div>
            <p className="label text-brand">ساعات کاری</p>
            <p className="mt-3 text-sm font-semibold" dir="ltr">
              {barber.workingHours.start} تا {barber.workingHours.end}
            </p>
          </div>
        </div>
        <p className="mt-10 text-sm text-muted-foreground">
          {business.name} · {business.address.line1}، {business.address.city}
        </p>
      </div>
    </section>
  );
}
