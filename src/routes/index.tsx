import { createFileRoute } from "@tanstack/react-router";

import { BarberSection } from "@/components/site/BarberSection";
import { BookingCta } from "@/components/site/BookingCta";
import { Contact } from "@/components/site/Contact";
import { Hero } from "@/components/site/Hero";
import { Gallery } from "@/components/site/Gallery";
import { Services } from "@/components/site/Services";
import { StudioIntro } from "@/components/site/StudioIntro";
import { WhyUs } from "@/components/site/WhyUs";
import { business } from "@/data/site";
import { getPublicServices } from "@/lib/public-services.server";
import { getPublicSiteOrigin } from "@/lib/seo";

const title = "سالن حقی | HAGHI STUDIO — آرایشگاه مردانه در مشهد";
const description =
  "سالن حقی با برند HAGHI STUDIO، آرایشگاه مردانه در مشهد، بلوار پیروزی ۶۲، جنب هتل آبان. برای هماهنگی نوبت با مجموعه تماس بگیرید.";

export const Route = createFileRoute("/")({
  loader: async () => ({
    services: await getPublicServices(),
  }),
  head: ({ loaderData }) => {
    const services = loaderData?.services ?? [];
    const origin = getPublicSiteOrigin();
    const canonical = origin ? `${origin}/` : undefined;
    return ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      ...(canonical ? [{ property: "og:url", content: canonical }] : []),
      { property: "og:locale", content: "fa_IR" },
      { property: "og:site_name", content: business.brandName },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ],
    links: canonical ? [{ rel: "canonical", href: canonical }] : [],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "BarberShop",
          ...(canonical ? { url: canonical } : {}),
          name: business.name,
          alternateName: business.brandName,
          telephone: business.phoneHref ? business.phoneHref.replace(/^tel:/, "") : undefined,
          slogan: business.tagline,
          description: business.shortDescription,
          areaServed: {
            "@type": "City",
            name: business.address.city,
          },
          address: {
            "@type": "PostalAddress",
            streetAddress: business.address.line1,
            addressLocality: business.address.city,
            ...(business.address.postcode ? { postalCode: business.address.postcode } : {}),
            addressCountry: "IR",
          },
          ...(business.instagramUrl ? { sameAs: [business.instagramUrl] } : {}),
          hasOfferCatalog: {
            "@type": "OfferCatalog",
            name: "خدمات سالن حقی",
            itemListElement: services.map((service) => ({
              "@type": "Offer",
              itemOffered: { "@type": "Service", name: service.name, serviceType: service.name },
            })),
          },
          openingHoursSpecification: [
            {
              "@type": "OpeningHoursSpecification",
              dayOfWeek: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"],
              opens: "09:00",
              closes: "23:00",
            },
          ],
        }),
      },
    ],
  });
  },
  component: HomePage,
});

function HomePage() {
  const { services } = Route.useLoaderData();

  return (
    <><Hero />
      <StudioIntro />
      <BarberSection />
      <Services services={services} />
      <Gallery showBarberFilter={false} heading={{ index: "04", eyebrow: "گالری مجموعه", title: "فضای مجموعه و نمونه‌کارها", subtitle: "عکس‌ها و ویدئوهای واقعی مجموعه در این بخش گردآوری می‌شوند." }} />
      <WhyUs />
      <BookingCta />
      <Contact />
    </>
  );
}
