import { createFileRoute } from "@tanstack/react-router";

import { BookingEngine } from "@/components/booking/BookingEngine";

const title = "Appointments — NOIR & FORM";
const description =
  "Contact NOIR & FORM in Mashhad to arrange an appointment. Online booking is being prepared.";

export const Route = createFileRoute("/book")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/book" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ],
    links: [{ rel: "canonical", href: "/book" }],
  }),
  component: BookPage,
});

function BookPage() {
  return (
    <section className="pt-28 pb-24 sm:pt-32">
      <div className="mx-auto max-w-3xl px-5 sm:px-8">
        <p className="label text-brand">Appointments</p>
        <h1 className="display-xl mt-4">Arrange an appointment</h1>
        <p className="mt-5 max-w-lg text-sm leading-relaxed text-muted-foreground">
          Online booking is not active yet. Please contact the studio directly while the live booking system is being prepared.
        </p>
        <div className="mt-12">
          <BookingEngine />
        </div>
      </div>
    </section>
  );
}
