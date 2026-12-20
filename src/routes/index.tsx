import { createFileRoute } from "@tanstack/react-router";

import { BarberSection } from "@/components/site/BarberSection";
import { BookingCta } from "@/components/site/BookingCta";
import { Contact } from "@/components/site/Contact";
import { Hero } from "@/components/site/Hero";
import { Services } from "@/components/site/Services";
import { StudioIntro } from "@/components/site/StudioIntro";
import { WhyUs } from "@/components/site/WhyUs";
import { business, services } from "@/data/site";

const title = "NOIR & FORM — آرایشگاه مردانه در مشهد";
const description =
  "NOIR & FORM، آرایشگاه مردانه در مشهد، بلوار پیروزی، میدان حافظ، جنب هتل آبان. برای هماهنگی نوبت با مجموعه تماس بگیرید.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ],
    links: [{ rel: "canonical", href: "/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "HairSalon",
          additionalType: "https://schema.org/BarberShop",
          name: business.name,
          slogan: business.tagline,
          description: business.shortDescription,
          telephone: business.phone,
          address: {
            "@type": "PostalAddress",
            streetAddress: business.address.line1,
            addressLocality: business.address.city,
            ...(business.address.postcode ? { postalCode: business.address.postcode } : {}),
            addressCountry: "IR",
          },
          ...(business.instagramUrl ? { sameAs: [business.instagramUrl] } : {}),
          openingHoursSpecification: [
            {
              "@type": "OpeningHoursSpecification",
              dayOfWeek: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"],
              opens: "09:00",
              closes: "23:00",
            },
          ],
          hasOfferCatalog: {
            "@type": "OfferCatalog",
            name: "فهرست خدمات NOIR & FORM",
            itemListElement: services.map((service) => ({
              "@type": "Offer",
              itemOffered: {
                "@type": "Service",
                name: service.name,
                description: service.description,
              },
            })),
          },
        }),
      },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  return (
    <>
      <h1 className="sr-only">
        NOIR &amp; FORM — آرایشگاه مردانه در مشهد
      </h1>
      <Hero />
      <StudioIntro />
      <BarberSection />
      <Services />
      <WhyUs />
      <BookingCta />
      <Contact />
    </>
  );
}
