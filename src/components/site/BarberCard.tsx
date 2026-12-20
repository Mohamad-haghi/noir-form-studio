import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

import { Button } from "@/components/ui-kit/Button";
import { Reveal } from "@/components/ui-kit/Reveal";
import type { Barber } from "@/data/site";

export function BarberCard({ barber, delay = 0 }: { barber: Barber; delay?: number }) {
  const primaryPhone = barber.phoneNumbers[0];

  return (
    <Reveal delay={delay} as="article" className="group flex flex-col">
      <div className="relative grid aspect-4/5 place-items-center overflow-hidden border border-border bg-surface">
        <span className="font-display text-7xl font-extrabold tracking-widest text-brand/70">
          {barber.order}
        </span>
      </div>
      <div className="mt-6 flex flex-1 flex-col">
        <div className="min-w-0">
          <h3 className="display-lg">{barber.name}</h3>
          <p className="label mt-2 text-brand">آرایشگر</p>
        </div>
        <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2">
          {barber.phoneNumbers.map((phone) => (
            <a
              key={phone.href}
              href={phone.href}
              dir="ltr"
              className="text-sm font-semibold text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-brand"
            >
              {phone.display}
            </a>
          ))}
        </div>
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          {primaryPhone ? (
            <Button className="sm:flex-1" asChild>
              <a href={primaryPhone.href}>تماس با {barber.firstName}</a>
            </Button>
          ) : null}
          <Button variant="outline" asChild className="sm:flex-1">
            <Link to="/barbers/$barberId" params={{ barberId: barber.id }}>
              مشاهده اطلاعات
              <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          </Button>
        </div>
      </div>
    </Reveal>
  );
}
