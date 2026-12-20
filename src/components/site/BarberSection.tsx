import { SectionHeading } from "@/components/ui-kit/SectionHeading";
import { barbers } from "@/data/site";
import { BarberCard } from "./BarberCard";

export function BarberSection() {
  return (
    <section id="barbers" className="scroll-mt-20 border-t border-border py-20 sm:py-28 lg:py-36">
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8">
        <SectionHeading
          index="02"
          eyebrow="تیم مجموعه"
          title="آشنایی با آرایشگران"
          subtitle="برای هماهنگی نوبت می‌توانید مستقیماً با آرایشگر موردنظر خود تماس بگیرید."
        />
        <div className="mt-14 grid gap-14 sm:mt-20 lg:grid-cols-2 lg:gap-10">
          {barbers.map((barber, index) => (
            <BarberCard key={barber.id} barber={barber} delay={index * 120} />
          ))}
        </div>
      </div>
    </section>
  );
}
