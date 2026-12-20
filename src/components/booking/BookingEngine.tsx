import { business } from "@/data/site";

export function BookingEngine() {
  return (
    <section className="border border-border p-6 sm:p-8" aria-labelledby="booking-unavailable-title">
      <p className="label text-brand">Online booking</p>
      <h2 id="booking-unavailable-title" className="display-xl mt-4 text-balance">
        Online booking is being prepared
      </h2>
      <p className="mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground">
        Online availability and booking confirmation are not connected to a live booking system yet. To avoid showing sample times or creating a booking that has not actually been saved, online requests are temporarily unavailable.
      </p>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
        Please contact the studio directly to arrange your appointment.
      </p>
      <a href={business.phoneHref} className="mt-6 inline-flex border border-brand px-5 py-3 font-display text-sm font-bold tracking-wide text-brand hover:bg-brand hover:text-brand-foreground">
        Call {business.phone}
      </a>
    </section>
  );
}
