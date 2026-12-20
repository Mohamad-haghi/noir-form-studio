/**
 * NOIR & FORM — single source of truth for all business content.
 *
 * Replace unverified content only after owner confirmation. Some portfolio, biography, service and testimonial entries remain provisional demo content.
 */

import heroImage from "@/assets/hero.jpg";
import studioImage from "@/assets/studio.jpg";
import barberAlex from "@/assets/barber-alex.jpg";
import barberDaniel from "@/assets/barber-daniel.jpg";
import work1 from "@/assets/work-1.jpg";
import work2 from "@/assets/work-2.jpg";
import work3 from "@/assets/work-3.jpg";
import work4 from "@/assets/work-4.jpg";
import work5 from "@/assets/work-5.jpg";
import work6 from "@/assets/work-6.jpg";
import craft1 from "@/assets/craft-1.jpg";
import craft2 from "@/assets/craft-2.jpg";
import beforeImage from "@/assets/before.jpg";
import afterImage from "@/assets/after.jpg";

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface BusinessInfo {
  name: string;
  tagline: string;
  shortDescription: string;
  phone: string;
  phoneHref: string;
  whatsapp: string;
  instagram: string;
  instagramUrl: string;
  email: string;
  address: { line1: string; city: string; postcode: string; country: string };
  mapQuery: string;
  openingHours: { label: string; value: string }[];
}

export interface Barber {
  id: string;
  order: string;
  name: string;
  firstName: string;
  phoneNumbers: { display: string; href: string }[];
  title: string;
  image: string;
  bio: string;
  specialties: string[];
  experienceYears: number;
  serviceIds: string[];
  workingDays: Weekday[];
  workingHours: { start: string; end: string };
}

export interface Service {
  id: string;
  index: string;
  name: string;
  description: string;
  duration: number;
  category: GalleryCategory;
  barberIds: string[];
  image: string;
}

export type GalleryCategory = "fade" | "classic" | "beard" | "styling" | "grooming";

export interface GalleryItem {
  id: string;
  image: string;
  title: string;
  category: GalleryCategory;
  barberId: string;
  serviceId: string;
  span: "feature" | "tall" | "wide" | "square";
  width: number;
  height: number;
}

export interface Testimonial {
  id: string;
  quote: string;
  name: string;
  service: string;
  rating: number;
}

export const business: BusinessInfo = {
  name: "Noir & Form",
  tagline: "Your style. Your signature.",
  shortDescription: "آرایشگاه مردانه NOIR & FORM در مشهد، بلوار پیروزی، میدان حافظ، جنب هتل آبان.",
  phone: "0935 359 7016",
  phoneHref: "tel:+989353597016",
  whatsapp: "",
  instagram: "",
  instagramUrl: "",
  email: "",
  address: {
    line1: "بلوار پیروزی، میدان حافظ، جنب هتل آبان",
    city: "مشهد",
    postcode: "",
    country: "ایران",
  },
  mapQuery: "مشهد، بلوار پیروزی، میدان حافظ، جنب هتل آبان",
  openingHours: [
    { label: "Saturday — Thursday", value: "09:00 — 23:00" },
    { label: "Friday & holidays", value: "By prior arrangement" },
  ],
};

export const formatDuration = (minutes: number) =>
  minutes >= 60
    ? `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ""}`
    : `${minutes} min`;

export const services: Service[] = [];

export const barbers: Barber[] = [
  {
    id: "alex",
    order: "01",
    name: "Vahid Haghi",
    firstName: "Vahid",
    phoneNumbers: [{ display: "0933 896 0910", href: "tel:+989338960910" }],
    title: "Barber",
    image: "",
    bio: "",
    specialties: [],
    experienceYears: 0,
    serviceIds: [],
    workingDays: [0, 1, 2, 3, 4, 6],
    workingHours: { start: "09:00", end: "23:00" },
  },
  {
    id: "daniel",
    order: "02",
    name: "Omid Haghi",
    firstName: "Omid",
    phoneNumbers: [
      { display: "0935 359 7016", href: "tel:+989353597016" },
      { display: "0905 985 5837", href: "tel:+989059855837" },
    ],
    title: "Barber",
    image: "",
    bio: "",
    specialties: [],
    experienceYears: 0,
    serviceIds: [],
    workingDays: [0, 1, 2, 3, 4, 6],
    workingHours: { start: "09:00", end: "23:00" },
  },
];

export const gallery: GalleryItem[] = [];

export const galleryCategories: { id: "all" | GalleryCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "fade", label: "Fade" },
  { id: "classic", label: "Classic" },
  { id: "beard", label: "Beard" },
  { id: "styling", label: "Styling" },
  { id: "grooming", label: "Grooming" },
];

export const testimonials: Testimonial[] = [];

export const studioStats = [{ value: "02", label: "Barbers" }];

export const craftChapters = [
  {
    index: "01",
    title: "Precision",
    body: "Every appointment opens with a consultation, not a clipper. We map growth patterns, cowlicks and how you actually wear your hair before anything is cut.",
    image: craft2,
  },
  {
    index: "02",
    title: "The Fade",
    body: "Graduation is built in layers, blade by blade, checked against the light. The line should disappear — that is the entire point of it.",
    image: craft1,
  },
  {
    index: "03",
    title: "The Detail",
    body: "Necklines, temples and beard edges are finished with a straight razor. This is the five minutes most people never see and always notice.",
    image: work3,
  },
  {
    index: "04",
    title: "The Finish",
    body: "Hot towel, matte product, and a walkthrough so the look is repeatable at home on a Tuesday morning without us.",
    image: work4,
  },
];

export const whyUs = [
  {
    index: "01",
    title: "Precision",
    body: "Structured cutting, checked from four angles. Nothing leaves the chair unbalanced.",
  },
  {
    index: "02",
    title: "Personal Style",
    body: "We shape the cut around your life and your routine, not a trend cycle.",
  },
  {
    index: "03",
    title: "Craftsmanship",
    body: "Scissor-led technique, straight razor finishing and tools maintained like instruments.",
  },
  {
    index: "04",
    title: "Consistency",
    body: "The same standard on your tenth visit as your first. Same barber, same result.",
  },
];

export const transformation = {
  title: "The Transformation",
  before: { image: beforeImage, label: "Before" },
  after: { image: afterImage, label: "After" },
  caption: "Signature Haircut + Beard Sculpt · 75 minutes with Daniel",
  disclaimer: "Results shown are representative examples. Individual results may vary.",
};

export const heroMedia = {
  image: heroImage,
  /** Drop a studio film here later — the hero renders it in place of the image. */
  video: null as string | null,
  poster: heroImage,
};

export const studioMedia = { image: studioImage };

export const navigation = [
  { label: "Work", href: "/#work" },
  { label: "Barbers", href: "/#barbers" },
  { label: "Services", href: "/#services" },
  { label: "The Craft", href: "/#craft" },
  { label: "About", href: "/#studio" },
  { label: "Contact", href: "/#contact" },
];

export const bookingSettings = {
  slotIntervalMinutes: 30,
  daysAhead: 21,
  leadTimeHours: 2,
  referencePrefix: "NF",
};

export const getBarber = (id?: string | null) => barbers.find((b) => b.id === id);
export const getService = (id?: string | null) => services.find((s) => s.id === id);
export const servicesForBarber = (barberId?: string | null) => {
  const barber = getBarber(barberId);
  if (!barber) return services;
  return services.filter((s) => barber.serviceIds.includes(s.id));
};
export const galleryForBarber = (barberId: string) =>
  gallery.filter((item) => item.barberId === barberId);
export const testimonialsForService = (serviceNames: string[]) =>
  testimonials.filter((t) => serviceNames.includes(t.service));
