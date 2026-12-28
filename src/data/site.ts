/**
 * HAGHI STUDIO — single source of truth for all business content.
 *
 * Public business name: سالن حقی
 * Brand identity: HAGHI STUDIO
 * Keep the brand name and local business name distinct and consistent.
 */

import heroImage from "@/assets/hero.jpg";
import studioImage from "@/assets/studio.jpg";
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
  brandName: string;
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
  /** Image used as the card thumbnail and video poster when mediaType is video. */
  image: string;
  mediaType?: "image" | "video";
  video?: string;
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
  name: "سالن حقی",
  brandName: "HAGHI STUDIO",
  tagline: "سبک شما، امضای شما",
  shortDescription: "سالن حقی با هویت برند HAGHI STUDIO، آرایشگاه مردانه در مشهد، بلوار پیروزی ۶۲، جنب هتل آبان.",
  phone: "0935 359 7016",
  phoneHref: "tel:+989353597016",
  whatsapp: "",
  instagram: "",
  instagramUrl: "",
  email: "",
  address: {
    line1: "بلوار پیروزی ۶۲، جنب هتل آبان",
    city: "مشهد",
    postcode: "",
    country: "ایران",
  },
  mapQuery: "مشهد، بلوار پیروزی ۶۲، جنب هتل آبان",
  openingHours: [
    { label: "شنبه تا پنج‌شنبه", value: "09:00–23:00" },
    { label: "جمعه و روزهای تعطیل", value: "با هماهنگی قبلی" },
  ],
};

export const formatDuration = (minutes: number) =>
  minutes >= 60
    ? `${Math.floor(minutes / 60)} ساعت${minutes % 60 ? ` و ${minutes % 60} دقیقه` : ""}`
    : `${minutes} دقیقه`;

export const services: Service[] = [
  {
    id: "haircut",
    index: "01",
    name: "کوتاهی کلاسیک و مدرن",
    description: "کوتاهی مو متناسب با فرم سر و سلیقه مشتری.",
    duration: 60,
    category: "classic",
    barberIds: ["vahid-haghi", "omid-haghi"],
    image: "",
  },
  {
    id: "fade",
    index: "02",
    name: "انواع فید",
    description: "اجرای مدل‌های Low، Mid، High و Skin Fade.",
    duration: 60,
    category: "fade",
    barberIds: ["vahid-haghi", "omid-haghi"],
    image: "",
  },
  {
    id: "clipper-cut",
    index: "03",
    name: "اصلاح یکدست با ماشین",
    description: "کوتاهی و یکدست‌کردن مو با ماشین اصلاح.",
    duration: 60,
    category: "classic",
    barberIds: ["vahid-haghi", "omid-haghi"],
    image: "",
  },
  {
    id: "beard-trim",
    index: "04",
    name: "مرتب‌سازی و فرم‌دهی ریش",
    description: "اصلاح خطوط و مرتب‌کردن فرم ریش.",
    duration: 60,
    category: "beard",
    barberIds: ["vahid-haghi", "omid-haghi"],
    image: "",
  },
  {
    id: "clean-shave",
    index: "05",
    name: "اصلاح کامل صورت با تیغ",
    description: "اصلاح کامل صورت یا ریش با تیغ.",
    duration: 60,
    category: "grooming",
    barberIds: ["vahid-haghi", "omid-haghi"],
    image: "",
  },
  {
    id: "hair-and-beard",
    index: "06",
    name: "کوتاهی مو و اصلاح ریش",
    description: "ترکیب کوتاهی مو با مرتب‌سازی و فرم‌دهی ریش.",
    duration: 60,
    category: "beard",
    barberIds: ["vahid-haghi", "omid-haghi"],
    image: "",
  },
  {
    id: "wash-style",
    index: "07",
    name: "شست‌وشو و حالت‌دهی مو",
    description: "شست‌وشو، سشوار و حالت‌دهی ساده مو.",
    duration: 60,
    category: "styling",
    barberIds: ["vahid-haghi", "omid-haghi"],
    image: "",
  },
];

export const barbers: Barber[] = [
  {
    id: "vahid-haghi",
    order: "01",
    name: "وحید حقی",
    firstName: "وحید",
    phoneNumbers: [{ display: "0933 896 0910", href: "tel:+989338960910" }],
    title: "آرایشگر",
    image: "",
    bio: "",
    specialties: [],
    experienceYears: 0,
    serviceIds: [],
    workingDays: [0, 1, 2, 3, 4, 6],
    workingHours: { start: "09:00", end: "23:00" },
  },
  {
    id: "omid-haghi",
    order: "02",
    name: "امید حقی",
    firstName: "امید",
    phoneNumbers: [
      { display: "0935 359 7016", href: "tel:+989353597016" },
      { display: "0905 985 5837", href: "tel:+989059855837" },
    ],
    title: "آرایشگر",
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
  { id: "all", label: "همه" },
  { id: "fade", label: "فید" },
  { id: "classic", label: "کلاسیک" },
  { id: "beard", label: "ریش" },
  { id: "styling", label: "حالت‌دهی" },
  { id: "grooming", label: "مراقبت" },
];

export const testimonials: Testimonial[] = [];

export const studioStats = [{ value: "02", label: "آرایشگر" }];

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
    title: "دقت در جزئیات",
    body: "توجه به فرم مو، سلیقه فردی و جزئیاتی که نتیجه نهایی را کامل می‌کنند.",
  },
  {
    index: "02",
    title: "سبک شخصی",
    body: "هدف، انتخاب ظاهری هماهنگ با سلیقه و سبک زندگی هر فرد است.",
  },
  {
    index: "03",
    title: "مهارت و ظرافت",
    body: "توجه به اجرای تمیز و انتخاب روش مناسب برای هر مدل اصلاح.",
  },
  {
    index: "04",
    title: "ارتباط مستقیم",
    body: "امکان هماهنگی مستقیم با آرایشگر موردنظر پیش از مراجعه.",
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
  { label: "آرایشگران", href: "/#barbers" },
  { label: "خدمات", href: "/#services" },
  { label: "گالری مجموعه", href: "/#gallery" },
  { label: "درباره ما", href: "/#studio" },
  { label: "تماس با ما", href: "/#contact" },
];

export const bookingSettings = {
  slotIntervalMinutes: 30,
  daysAhead: 21,
  leadTimeHours: 2,
  referencePrefix: "HS",
};

const legacyBarberIds: Record<string, string> = {
  alex: "vahid-haghi",
  daniel: "omid-haghi",
};

export const getBarber = (id?: string | null) => {
  if (!id) return undefined;
  const canonicalId = legacyBarberIds[id] ?? id;
  return barbers.find((barber) => barber.id === canonicalId);
};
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
