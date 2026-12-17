import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  CreditCard,
  Heart,
  LayoutGrid,
  Mail,
  Menu,
  MessageCircle,
  Minus,
  Moon,
  Music2,
  Plus,
  Search,
  Send,
  Share2,
  ShoppingBag,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import './AtelierStyles.css';

export const ATELIER_CATEGORIES = [
  { name: 'Fashion & Clothing', kind: 'Products', note: 'Clothing, collections and everyday style', image: 'photo-1483985988355-763728e1935b', accent: 'fashion' },
  { name: 'Shoes & Footwear', kind: 'Products', note: 'Sneakers, heels and footwear', image: 'photo-1542291026-7eec264c27ff', accent: 'shoes' },
  { name: 'Bags & Accessories', kind: 'Products', note: 'Bags, accessories and finishing touches', image: 'photo-1584917865442-de89df76afd3', accent: 'bags' },
  { name: 'Jewelry', kind: 'Products', note: 'Fine jewellery, watches and keepsakes', image: 'photo-1617038220319-276d3cfab638', accent: 'jewelry' },
  { name: 'Beauty & Cosmetics', kind: 'Products', note: 'Makeup, beauty and cosmetics', image: 'photo-1596462502278-27bfdc403348', accent: 'beauty' },
  { name: 'Hair & Barbing', kind: 'Bookings', note: 'Hair styling, cuts and grooming', image: 'photo-1560066984-138dadb4c035', accent: 'hair' },
  { name: 'Skincare', kind: 'Products', note: 'Skin essentials and daily rituals', image: 'photo-1608248543803-ba4f8c70ae0b', accent: 'skin' },
  { name: 'Food & Restaurant', kind: 'Products', note: 'Restaurant menus and food orders', image: 'photo-1555939594-58d7cb561ad1', accent: 'food' },
  { name: 'Fast Food', kind: 'Products', note: 'Quick bites, combos and takeaway', image: 'photo-1568901346375-23c9450c58cd', accent: 'fastfood' },
  { name: 'Bakery & Cakes', kind: 'Products', note: 'Fresh bakes, cakes and sweet treats', image: 'photo-1509440159596-0249088772ff', accent: 'bakery' },
  { name: 'Catering', kind: 'Bookings', note: 'Menus, event catering and enquiries', image: 'photo-1555244162-803834f70033', accent: 'catering' },
  { name: 'Drinks & Beverages', kind: 'Products', note: 'Drinks, juices and refreshments', image: 'photo-1544145945-f90425340c7e', accent: 'drinks' },
  { name: 'Supermarket & Grocery', kind: 'Products', note: 'Groceries and everyday essentials', image: 'photo-1542838132-92c53300491e', accent: 'grocery' },
  { name: 'Electronics', kind: 'Products', note: 'Consumer electronics and gadgets', image: 'photo-1498049794561-7780e7231661', accent: 'electronics' },
  { name: 'Phones & Accessories', kind: 'Products', note: 'Smartphones and mobile accessories', image: 'photo-1511707171634-5f897ff02aa9', accent: 'phones' },
  { name: 'Furniture & Home Decor', kind: 'Products', note: 'Furniture, objects and interiors', image: 'photo-1616486338812-3dadae4b4ace', accent: 'home' },
  { name: 'Baby & Kids', kind: 'Products', note: 'Little ones, toys and essentials', image: 'photo-1519238263530-99bdd11df2ea', accent: 'kids' },
  { name: 'Sports & Fitness', kind: 'Products', note: 'Sportswear, equipment and active life', image: 'photo-1517836357463-d25dfeac3438', accent: 'sports' },
  { name: 'Automobile & Auto Parts', kind: 'Products', note: 'Vehicles, parts and accessories', image: 'photo-1492144534655-ae79c964c9d7', accent: 'auto' },
  { name: 'Logistics & Delivery', kind: 'Bookings', note: 'Delivery services and shipment requests', image: 'photo-1586528116311-ad8dd3c8310d', accent: 'logistics' },
  { name: 'Travel & Tourism', kind: 'Bookings', note: 'Trips, tours and travel experiences', image: 'photo-1488646953014-85cb44e25828', accent: 'travel' },
  { name: 'Hotels & Shortlets', kind: 'Bookings', note: 'Rooms, suites and short stays', image: 'photo-1611892440504-42a792e24d32', accent: 'hotel' },
  { name: 'Real Estate', kind: 'Bookings', note: 'Property listings and viewing requests', image: 'photo-1600607687939-ce8a6c25118c', accent: 'realestate' },
  { name: 'Construction', kind: 'Bookings', note: 'Projects, contractors and consultations', image: 'photo-1504307651254-35680f356dfd', accent: 'construction' },
  { name: 'Agriculture', kind: 'Products', note: 'Farm produce and agricultural supplies', image: 'photo-1500382017468-9049fed747ef', accent: 'agriculture' },
  { name: 'Poultry & Fish Farming', kind: 'Products', note: 'Farm products, poultry and fish', image: 'photo-1500382017468-9049fed747ef', accent: 'farm' },
  { name: 'Professional Services', kind: 'Bookings', note: 'Expert services and consultations', image: 'photo-1497366754035-f200968a6e72', accent: 'professional' },
  { name: 'Legal, Accounting & Consulting', kind: 'Bookings', note: 'Professional advice and appointments', image: 'photo-1450101499163-c8848c66ca85', accent: 'legal' },
  { name: 'Education & Schools', kind: 'Bookings', note: 'Courses, programmes and enrolment', image: 'photo-1509062522246-3755977927d7', accent: 'education' },
  { name: 'Health & Wellness', kind: 'Bookings', note: 'Wellness services and appointments', image: 'photo-1505751172876-fa1923c5c528', accent: 'health' },
  { name: 'Pharmacy', kind: 'Products', note: 'Health essentials and pharmacy items', image: 'photo-1587854692152-cbe660dbde88', accent: 'pharmacy' },
  { name: 'Photography & Videography', kind: 'Bookings', note: 'Creative sessions and visual stories', image: 'photo-1542038784456-1ea8e935640e', accent: 'photo' },
  { name: 'Events & Entertainment', kind: 'Bookings', note: 'Events, experiences and tickets', image: 'photo-1511795409834-ef04bbd61622', accent: 'events' },
  { name: 'Printing & Digital Marketing', kind: 'Bookings', note: 'Print products and creative campaigns', image: 'photo-1499951360447-b19be8fe80f5', accent: 'marketing' },
  { name: 'Technology & Software', kind: 'Products', note: 'Digital products, software and tools', image: 'photo-1518770660439-4636190af475', accent: 'software' },
  { name: 'Creative Services & Manufacturing', kind: 'Bookings', note: 'Made-to-order work and creative projects', image: 'photo-1452860606245-08befc0ff44b', accent: 'creative' },
  { name: 'Wholesale & Retail', kind: 'Products', note: 'Bulk orders and retail collections', image: 'photo-1556742049-0cfed4f6a45d', accent: 'retail' },
  { name: 'Ankara & Fabrics', kind: 'Products', note: 'Prints, textiles and fabric collections', image: 'photo-1605000797499-95a51c5269ae', accent: 'fabric' },
  { name: 'Tailoring & Fashion Design', kind: 'Bookings', note: 'Custom tailoring and fittings', image: 'photo-1529139574466-a303027c1d8b', accent: 'tailor' },
  { name: 'Wigs & Hair Extensions', kind: 'Products', note: 'Wigs, bundles and hair extensions', image: 'photo-1522337360788-8b13dee7a37e', accent: 'wigs' },
  { name: 'Perfumes & Fragrances', kind: 'Products', note: 'Signature scents and fragrance houses', image: 'photo-1594035910387-fea47794261f', accent: 'perfume' },
  { name: 'Nail & Lash Studio', kind: 'Bookings', note: 'Nail art, lashes and beauty appointments', image: 'photo-1604654894610-df63bc536371', accent: 'nails' },
  { name: 'Spa & Massage', kind: 'Bookings', note: 'Restorative treatments and relaxation', image: 'photo-1540555700478-4be289fbecef', accent: 'spa' },
  { name: 'Gym & Fitness Studio', kind: 'Bookings', note: 'Memberships, classes and coaching', image: 'photo-1534438327276-14e5300c3a48', accent: 'gym' },
  { name: 'Laptops & Computers', kind: 'Products', note: 'Computers, laptops and accessories', image: 'photo-1496181133206-80ce9b88a853', accent: 'laptops' },
  { name: 'Solar & Inverters', kind: 'Products', note: 'Solar power and energy solutions', image: 'photo-1509391366360-2e959784a276', accent: 'solar' },
  { name: 'Home Appliances', kind: 'Products', note: 'Appliances for modern living', image: 'photo-1556911220-e15b29be8c8f', accent: 'appliances' },
  { name: 'Building Materials', kind: 'Products', note: 'Materials, tools and supplies', image: 'photo-1504307651254-35680f356dfd', accent: 'building' },
  { name: 'Interior Design', kind: 'Bookings', note: 'Interior concepts and design consultations', image: 'photo-1600210492486-724fe5c67fb0', accent: 'interior' },
  { name: 'Car Sales & Auto Repair', kind: 'Bookings', note: 'Vehicle sales, servicing and repairs', image: 'photo-1486262715619-67b85e0b08d3', accent: 'carservice' },
  { name: 'Cleaning & Laundry', kind: 'Bookings', note: 'Home care, cleaning and laundry bookings', image: 'photo-1581578731548-c64695cc6952', accent: 'cleaning' },
  { name: 'Event Planning & Decorations', kind: 'Bookings', note: 'Celebrations, styling and event planning', image: 'photo-1464366400600-7168b8af9bc3', accent: 'decor' },
  { name: 'Books & Stationery', kind: 'Products', note: 'Books, paper goods and stationery', image: 'photo-1495446815901-a7297e633e8d', accent: 'books' },
  { name: 'Toys & Games', kind: 'Products', note: 'Play, games and family fun', image: 'photo-1558877385-81a1c7e67d72', accent: 'toys' },
  { name: 'Pet Supplies', kind: 'Products', note: 'Pet care, food and accessories', image: 'photo-1450778869180-41d0601e046e', accent: 'pets' },
  { name: 'Frozen Foods & Meat', kind: 'Products', note: 'Frozen foods, meat and seafood', image: 'photo-1607623814075-e51df1bdc82f', accent: 'frozen' },
  { name: 'Provisions & Mini Mart', kind: 'Products', note: 'Convenience shopping and provisions', image: 'photo-1604719312566-8912e9c8a213', accent: 'provisions' },
  { name: 'Water & Beverage Factory', kind: 'Products', note: 'Packaged water and beverage supply', image: 'photo-1532634896-26909d0d4b7a', accent: 'water' },
  { name: 'Farm Produce', kind: 'Products', note: 'Fresh produce direct from farms', image: 'photo-1540420773420-3366772f4999', accent: 'produce' },
  { name: 'Cargo & Dispatch', kind: 'Bookings', note: 'Cargo handling and dispatch requests', image: 'photo-1580674285054-bed31e145f59', accent: 'cargo' },
];

export const atelierImageUrl = (id, width = 760) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=75`;

export const slugifyAtelier = value =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function templateForAtelier(categoryName, planName = 'Starter') {
  const cat =
    ATELIER_CATEGORIES.find(c => c.name === categoryName) || ATELIER_CATEGORIES[0];
  const suffix =
    planName === 'Pro' ? 'bold' : planName === 'Business' ? 'modern' : 'editorial';
  const styleLabel =
    planName === 'Pro' ? 'Bold' : planName === 'Business' ? 'Modern' : 'Editorial';
  return {
    id: `${slugifyAtelier(cat.name)}-${suffix}`,
    name: `${cat.name} ${styleLabel}`,
    cat: cat.name,
    plan: planName,
    emoji: planName === 'Pro' ? '◈' : planName === 'Business' ? '▦' : '✦',
    tone: planName === 'Pro' ? 'charcoal' : planName === 'Business' ? 'blue' : 'cream',
    layout: planName === 'Pro' ? 'service' : planName === 'Business' ? 'grid' : 'editorial',
    image: atelierImageUrl(cat.image, 1600),
    desc: `A ${styleLabel.toLowerCase()} Storefront Design for ${cat.name.toLowerCase()} businesses.`,
  };
}

export const SERVICE_CATEGORY_RE = /service|barber|hair|salon|beauty|makeup|spa|massage|nail|lash|clean|laundry|cater|event|photo|video|consult|agency|repair|auto|tutor|educat|school|health|wellness|fitness|gym|tailor|fashion design|interior|estate|construct|travel|hotel|shortlet|logistics|cargo|dispatch|print|creative|legal|account/i;
export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DEFAULT_AVAILABILITY = {
  enabled: true,
  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  startTime: '09:00',
  endTime: '18:00',
  slotMinutes: 60,
  disabledSlots: [],
  customSlots: [],
  note: '',
};

export function isServiceBusiness(categoryName, availability) {
  if (availability && availability.enabled === false) return false;
  if (availability && availability.enabled === true) return true;
  if (ATELIER_CATEGORIES.some(c => c.kind === 'Bookings' && c.name === categoryName)) return true;
  return SERVICE_CATEGORY_RE.test(String(categoryName || ''));
}

function parseHhmm(hhmm) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return -1;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h >= 0 && h <= 23 && min >= 0 && min <= 59 ? h * 60 + min : -1;
}

export function formatTimeLabel(hhmm) {
  const mins = parseHhmm(hhmm);
  if (mins < 0) return String(hhmm || '');
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function generateTimeSlots(availability) {
  const a = availability && typeof availability === 'object' ? { ...DEFAULT_AVAILABILITY, ...availability } : DEFAULT_AVAILABILITY;
  const start = parseHhmm(a.startTime);
  const end = parseHhmm(a.endTime);
  const step = Number(a.slotMinutes) || 60;
  const disabled = new Set(Array.isArray(a.disabledSlots) ? a.disabledSlots : []);
  const set = new Set();
  if (start >= 0 && end > start && step > 0) {
    for (let t = start; t + step <= end; t += step) {
      const val = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
      if (!disabled.has(val)) set.add(val);
    }
  }
  if (Array.isArray(a.customSlots)) {
    for (const s of a.customSlots) {
      if (parseHhmm(s) >= 0 && !disabled.has(s)) set.add(s);
    }
  }
  return Array.from(set)
    .sort()
    .map(value => ({ value, label: formatTimeLabel(value) }));
}

export function dayShortFromIso(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!m) return '';
  const dt = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return '';
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getUTCDay()] || '';
}

export function nextAvailableDateIso(days = DEFAULT_AVAILABILITY.days) {
  const open = new Set(Array.isArray(days) && days.length ? days : DEFAULT_AVAILABILITY.days);
  const base = new Date();
  for (let offset = 0; offset < 14; offset++) {
    const dt = new Date(base.getTime() + offset * 86400000);
    const iso = dt.toISOString().slice(0, 10);
    if (open.has(dayShortFromIso(iso))) return iso;
  }
  return new Date().toISOString().slice(0, 10);
}

export function availabilitySummaryText(availability) {
  const a = availability && typeof availability === 'object' ? { ...DEFAULT_AVAILABILITY, ...availability } : DEFAULT_AVAILABILITY;
  const days = Array.isArray(a.days) && a.days.length ? a.days.join(', ') : 'Mon–Sat';
  return `${days} · ${formatTimeLabel(a.startTime)} – ${formatTimeLabel(a.endTime)}`;
}

export function industryKeyFor(categoryName, isBooking = false) {
  const s = String(categoryName || '');
  if (/fashion|clothing|tailor|ankara|fabric|shoe|footwear|bag|jewelry|wig/i.test(s)) return 'fashion';
  if (/perfume|fragrance/i.test(s)) return 'fragrance';
  if (/beauty|cosmetic|skin|nail|lash|spa|hair|barbing/i.test(s)) return 'beauty';
  if (/food|restaurant|bakery|cake|catering|drink|beverage|grocery|supermarket|provision|farm|poultry|fish|frozen/i.test(s)) return 'food';
  if (/hotel|shortlet|travel|tourism|real estate/i.test(s)) return 'hospitality';
  if (/electronics|phone|laptop|computer|technology|software|solar|appliance/i.test(s)) return 'technology';
  return isBooking ? 'booking' : 'retail';
}

export function copyForIndustry(industryKey) {
  return {
    fashion: { announcement: 'THE NEW SEASON IS HERE · DISCOVER THE EDIT', eyebrow: 'THE STYLE JOURNAL', heading: 'A wardrobe with a point of view.', body: 'Explore considered outfits, signature pieces and styling details selected to make getting dressed feel effortless.', features: ['New-season arrivals', 'Fit & size guidance', 'Curated outfit edits'], label: 'THE LOOKBOOK', review: 'Beautiful pieces, thoughtful details and a fit that feels made for me.', reviewer: 'A happy customer' },
    fragrance: { announcement: 'FIND YOUR NEXT SIGNATURE SCENT · DISCOVERY EDIT', eyebrow: 'THE FRAGRANCE JOURNAL', heading: 'Find the feeling behind the fragrance.', body: 'Explore scent families, discover the notes you love and choose a fragrance for every mood and moment.', features: ['Top, heart & base notes', 'Scent discovery edit', 'Gift-ready selections'], label: 'SCENT STORIES', review: 'The scent profile made choosing something new feel easy and personal.', reviewer: 'A fragrance lover' },
    beauty: { announcement: 'YOUR DAILY RITUAL, BEAUTIFULLY CONSIDERED', eyebrow: 'THE BEAUTY EDIT', heading: 'A little ritual. A lot of confidence.', body: 'Build a routine around your needs with curated essentials, clear product details and expert-led service options.', features: ['Routine-led collections', 'Ingredient & care notes', 'Book a beauty session'], label: 'THE DAILY RITUAL', review: 'The collection feels thoughtful and easy to shop, from the first step to the last.', reviewer: 'A beauty customer' },
    food: { announcement: 'FRESHLY MADE · READY TO BE ENJOYED', eyebrow: 'FROM OUR KITCHEN', heading: 'Good food deserves a beautiful menu.', body: 'Browse signature plates, discover the ingredients and choose how you would love to enjoy your next meal.', features: ['Chef’s signature menu', 'Freshly prepared favourites', 'Pickup & delivery details'], label: 'THE MENU STORY', review: 'The menu is clear, inviting and makes choosing what to order a pleasure.', reviewer: 'A food lover' },
    hospitality: { announcement: 'MAKE YOUR NEXT STAY OR GETAWAY MEMORABLE', eyebrow: 'THE EXPERIENCE GUIDE', heading: 'Your next memorable escape starts here.', body: 'Explore spaces and experiences with clear highlights, helpful details and a simple path to enquire or reserve.', features: ['Spaces & experience gallery', 'Stay and service details', 'Enquire or reserve'], label: 'THE EXPERIENCE EDIT', review: 'Everything I needed to picture the experience was easy to find.', reviewer: 'A recent guest' },
    technology: { announcement: 'SMARTER FINDS · THOUGHTFULLY SELECTED', eyebrow: 'THE PRODUCT GUIDE', heading: 'The right technology, without the guesswork.', body: 'Compare essential details, explore product highlights and find the right fit for the way you work and live.', features: ['Product specifications', 'What’s in the box', 'Warranty & support details'], label: 'THE TECH EDIT', review: 'The product details make it easier to understand exactly what I am choosing.', reviewer: 'A tech customer' },
    booking: { announcement: 'YOUR TIME, YOUR EXPERIENCE · RESERVE WITH EASE', eyebrow: 'THE SERVICE JOURNAL', heading: 'A better experience, from the first hello.', body: 'Discover the service, understand what is included and send a booking request around the time that works for you.', features: ['Explore signature services', 'What to expect at your visit', 'Choose a date & time'], label: 'THE SERVICE GUIDE', review: 'The service information makes the whole experience feel welcoming before I arrive.', reviewer: 'A service client' },
    retail: { announcement: 'THOUGHTFULLY SELECTED · MADE FOR EVERYDAY LIVING', eyebrow: 'THE COLLECTION JOURNAL', heading: 'Everyday finds, chosen with care.', body: 'Explore useful favourites, discover the details and shop a collection designed around what matters to you.', features: ['Featured collections', 'Product details & care', 'Delivery information'], label: 'THE COLLECTION EDIT', review: 'A clean, considered shopping experience that makes browsing feel effortless.', reviewer: 'A valued customer' },
  }[industryKey] || { announcement: 'THOUGHTFULLY SELECTED · MADE FOR EVERYDAY LIVING', eyebrow: 'THE COLLECTION JOURNAL', heading: 'Everyday finds, chosen with care.', body: 'Explore useful favourites, discover the details and shop a collection designed around what matters to you.', features: ['Featured collections', 'Product details & care', 'Delivery information'], label: 'THE COLLECTION EDIT', review: 'A clean, considered shopping experience that makes browsing feel effortless.', reviewer: 'A valued customer' };
}

export function productsForCategory(category, isBooking) {
  const key = String(category || '').toLowerCase();
  if (isBooking) {
    if (/hair|barbing/.test(key)) return [
      { name: 'Low Fade Haircut', price: '₦5,000', image: 'photo-1503951914875-452162b0f3f1', tag: 'POPULAR CUT', description: 'A clean low fade with a precise blend, sharp outline and fresh finish.' },
      { name: 'Beard Trim & Line-up', price: '₦3,500', image: 'photo-1621605815971-fbc98d665033', tag: 'GROOMING', description: 'A shaped beard, neat cheek lines and a carefully finished neckline.' },
      { name: 'Waves & Full Grooming', price: '₦8,000', image: 'photo-1622286342621-4bd786c2447c', tag: 'SIGNATURE SERVICE', description: 'Haircut, wave styling and complete grooming for a polished look.' },
    ];
    if (/spa|massage/.test(key)) return [
      { name: 'Swedish Full-Body Massage', price: '₦35,000', image: 'photo-1544161515-4ab6ce6db874', tag: 'RELAX & RESTORE', description: 'A relaxing full-body massage using flowing techniques to ease everyday tension.' },
      { name: 'Deep Tissue Massage', price: '₦45,000', image: 'photo-1519823551278-64ac92734fb1', tag: 'THERAPEUTIC', description: 'Focused pressure on areas of deeper muscle tension, tailored to your comfort.' },
      { name: 'Hot Stone Therapy', price: '₦50,000', image: 'photo-1600334129128-685c5582fd35', tag: 'SIGNATURE RITUAL', description: 'A restorative treatment combining warm stones and calming massage techniques.' },
    ];
    if (/nail|lash/.test(key)) return [
      { name: 'Luxury Manicure', price: '₦12,000', image: 'photo-1604654894610-df63bc536371', tag: 'NAIL CARE', description: 'Nail shaping, cuticle care and a flawless polish finish.' },
      { name: 'Gel Extensions & Nail Art', price: '₦22,000', image: 'photo-1610992015732-2449b76344bc', tag: 'MOST LOVED', description: 'Beautifully shaped gel extensions with your choice of detailed nail art.' },
      { name: 'Classic Lash Extensions', price: '₦18,000', image: 'photo-1583001931096-959e9a1a6223', tag: 'LASH STUDIO', description: 'A soft, natural-looking lash set applied to complement your eyes.' },
    ];
    if (/hotel|shortlet/.test(key)) return [
      { name: 'Deluxe King Room', price: '₦85,000 / night', image: 'photo-1611892440504-42a792e24d32', tag: 'DELUXE ROOM', description: 'A spacious guest room with a king bed and considered in-room comforts.' },
      { name: 'One-Bedroom Shortlet', price: '₦120,000 / night', image: 'photo-1600210492486-724fe5c67fb0', tag: 'PRIVATE STAY', description: 'A furnished one-bedroom apartment for a comfortable private stay.' },
      { name: 'Executive Suite', price: '₦160,000 / night', image: 'photo-1616486338812-3dadae4b4ace', tag: 'PREMIUM SUITE', description: 'An elevated suite with generous space for a more indulgent stay.' },
    ];
    if (/construction/.test(key)) return [
      { name: 'Building Project Consultation', price: '₦35,000', image: 'photo-1504307651254-35680f356dfd', tag: 'PROJECT START', description: 'Discuss project scope, site requirements, budget and next steps with a specialist.' },
      { name: 'Site Assessment Visit', price: '₦50,000', image: 'photo-1504307651254-35680f356dfd', tag: 'SITE VISIT', description: 'An initial site assessment to understand the project conditions and requirements.' },
      { name: 'Renovation Planning Session', price: '₦30,000', image: 'photo-1600607687939-ce8a6c25118c', tag: 'PLANNING', description: 'A focused session to plan renovation priorities, finishes and project stages.' },
    ];
    return [
      { name: 'Service Consultation', price: '₦20,000', image: 'photo-1497366754035-f200968a6e72', tag: 'CONSULTATION', description: 'A dedicated appointment to understand your requirements and plan the service.' },
      { name: 'Standard Service Session', price: '₦25,000', image: 'photo-1600334129128-685c5582fd35', tag: 'POPULAR SERVICE', description: 'A focused service appointment with clear steps and personal attention.' },
      { name: 'Premium Service Package', price: '₦40,000', image: 'photo-1600210492486-724fe5c67fb0', tag: 'PREMIUM', description: 'An extended service package with additional time and support.' },
    ];
  }
  if (/beauty & cosmetics/.test(key)) return [
    { name: 'Velvet Matte Lipstick', price: '₦8,500', image: 'photo-1586495777744-4413f21062fa', tag: 'MAKEUP', description: 'A richly pigmented matte lipstick for a smooth, comfortable finish.' },
    { name: 'Radiance Foundation', price: '₦18,000', image: 'photo-1596462502278-27bfdc403348', tag: 'COMPLEXION', description: 'A buildable complexion base for an even, natural-looking finish.' },
    { name: 'Everyday Makeup Brush Set', price: '₦14,500', image: 'photo-1512496015851-a90fb38ba796', tag: 'MAKEUP TOOLS', description: 'A versatile brush collection for everyday makeup application.' },
  ];
  if (/skincare/.test(key)) return [
    { name: 'Gentle Daily Cleanser', price: '₦9,500', image: 'photo-1556229010-6c3f2c9ca5f8', tag: 'CLEANSE', description: 'A gentle facial cleanser for a simple daily skincare routine.' },
    { name: 'Vitamin C Brightening Serum', price: '₦16,500', image: 'photo-1608248543803-ba4f8c70ae0b', tag: 'TREAT', description: 'A lightweight serum formulated for a bright, refreshed-looking complexion.' },
    { name: 'Hydrating Face Moisturiser', price: '₦12,000', image: 'photo-1601049541289-9b1b7bbbfe19', tag: 'HYDRATE', description: 'A daily moisturiser to help keep skin feeling soft and hydrated.' },
  ];
  if (/perfume|fragrance/.test(key)) return [
    { name: 'Amber & Bergamot Eau de Parfum', price: '₦38,000', image: 'photo-1594035910387-fea47794261f', tag: 'SIGNATURE SCENT', description: 'Warm amber balanced by bright bergamot and soft woods.' },
    { name: 'Velvet Rose Extrait', price: '₦45,000', image: 'photo-1541643600914-78b084683601', tag: 'EVENING EDIT', description: 'A luminous floral composition made to linger effortlessly.' },
    { name: 'Discovery Sample Trio', price: '₦14,000', image: 'photo-1592945403244-b3fbafd7f539', tag: 'DISCOVERY', description: 'Three travel sprays to explore your signature notes.' },
  ];
  if (/phones|electronics|laptop|technology|software/.test(key)) return [
    { name: 'Android Smartphone', price: '₦285,000', image: 'photo-1511707171634-5f897ff02aa9', tag: 'SMARTPHONES', description: 'A modern smartphone for communication, content and everyday productivity.' },
    { name: 'Noise-Cancelling Headphones', price: '₦78,000', image: 'photo-1505740420928-5e560c06d30e', tag: 'AUDIO', description: 'Over-ear headphones designed for immersive listening and everyday comfort.' },
    { name: 'Wireless Fast Charger', price: '₦18,500', image: 'photo-1583863788434-e58a36330cf0', tag: 'ACCESSORIES', description: 'A convenient wireless charging accessory for compatible devices.' },
  ];
  if (/food|restaurant|fast food|frozen|meat|poultry|fish/.test(key)) return [
    { name: 'Chef’s Special Platter', price: '₦8,500', image: 'photo-1547592180-85f173990554', tag: 'BESTSELLER', description: 'A freshly prepared meal made with quality ingredients and balanced flavour.' },
    { name: 'Grilled Chicken Meal', price: '₦6,800', image: 'photo-1532550907401-a500c9a57435', tag: 'CUSTOMER FAVOURITE', description: 'Tender grilled chicken served as a satisfying everyday favourite.' },
    { name: 'Fresh Salad Bowl', price: '₦4,500', image: 'photo-1512621776951-a57141f2eefd', tag: 'FRESH PICK', description: 'A crisp, colourful bowl prepared fresh for a lighter option.' },
  ];
  if (/bakery|cake/.test(key)) return [
    { name: 'Celebration Cake', price: '₦35,000', image: 'photo-1578985545062-69928b1d9587', tag: 'BESTSELLER', description: 'A beautifully finished cake for your special celebration.' },
    { name: 'Butter Croissants', price: '₦3,500', image: 'photo-1555507036-ab1f4038808a', tag: 'FRESHLY BAKED', description: 'Flaky, golden pastries baked fresh for your table.' },
    { name: 'Cupcake Box', price: '₦9,000', image: 'photo-1519869325930-281384150729', tag: 'SWEET TREAT', description: 'Assorted frosted cupcakes boxed cleanly for sharing and gifting.' },
  ];
  if (/fashion|clothing|tailor|ankara|fabric|shoe|footwear|bag|jewelry/.test(key)) return [
    { name: 'Tailored Statement Set', price: '₦48,000', image: 'photo-1529139574466-a303027c1d8b', tag: 'NEW SEASON', description: 'A polished wardrobe piece with a considered silhouette and refined finish.' },
    { name: 'Everyday Linen Shirt', price: '₦22,500', image: 'photo-1598033129183-c4f50c736f10', tag: 'CUSTOMER FAVOURITE', description: 'An easy-to-style essential made for relaxed, versatile dressing.' },
    { name: 'Modern Occasion Look', price: '₦65,000', image: 'photo-1483985988355-763728e1935b', tag: 'CURATED PICK', description: 'A distinctive look for occasions that call for a little extra polish.' },
  ];
  return [
    { name: 'Signature House Edition', price: '₦35,000', image: ATELIER_CATEGORIES.find(c => c.name === category)?.image || 'photo-1483985988355-763728e1935b', tag: 'FEATURED', description: 'A thoughtfully curated flagship piece selected for quality and everyday use.' },
    { name: 'Essential Everyday Pick', price: '₦22,000', image: 'photo-1556742049-0cfed4f6a45d', tag: 'BESTSELLER', description: 'A dependable favourite designed with careful attention to material and detail.' },
    { name: 'Collector’s Gift Edit', price: '₦48,000', image: 'photo-1616486338812-3dadae4b4ace', tag: 'LIMITED EDITION', description: 'Presented in clean packaging, ready to deliver or gift.' },
  ];
}

const PLAN_NAMES = ['Starter', 'Business', 'Pro'];

export default function StorefrontAtelier({
  nav,
  plan: currentPlan = 'Starter',
  access,
  useTemplate,
  selected: externalSelected,
  setSelected: setExternalSelected,
  auth = null,
  onSelectAndPay,
}) {
  const initialCat =
    externalSelected?.cat && ATELIER_CATEGORIES.some(c => c.name === externalSelected.cat)
      ? externalSelected.cat
      : ATELIER_CATEGORIES[0].name;
  const initialPlan =
    externalSelected?.plan && PLAN_NAMES.includes(externalSelected.plan)
      ? externalSelected.plan
      : PLAN_NAMES.includes(currentPlan)
        ? currentPlan
        : 'Starter';

  const [categoryName, setCategoryName] = useState(initialCat);
  const [plan, setPlan] = useState(initialPlan);
  const [kind, setKind] = useState('All');
  const [search, setSearch] = useState('');
  const [dark, setDark] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [customerWelcomeOpen, setCustomerWelcomeOpen] = useState(true);
  const [designApplied, setDesignApplied] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [saved, setSaved] = useState([]);
  const [cartCount, setCartCount] = useState(0);
  const [wishlist, setWishlist] = useState([]);
  const [activeProduct, setActiveProduct] = useState(null);
  const [productQuantity, setProductQuantity] = useState(1);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState('M');
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [orderSent, setOrderSent] = useState(false);
  const [newsletter, setNewsletter] = useState('');
  const [newsletterDone, setNewsletterDone] = useState(false);
  const [newsletterPopupOpen, setNewsletterPopupOpen] = useState(false);
  const [shareNotice, setShareNotice] = useState('');
  const [payment, setPayment] = useState('Flutterwave');
  const [previewBookingDate, setPreviewBookingDate] = useState(() => nextAvailableDateIso(DEFAULT_AVAILABILITY.days));
  const [previewBookingTime, setPreviewBookingTime] = useState('10:00');
  const previewSlots = useMemo(() => generateTimeSlots(DEFAULT_AVAILABILITY), []);

  const selected = ATELIER_CATEGORIES.find(item => item.name === categoryName) ?? ATELIER_CATEGORIES[0];
  const isBooking = selected.kind === 'Bookings';
  const demoProducts = useMemo(
    () => productsForCategory(selected.name, isBooking),
    [selected.name, isBooking]
  );

  const selectedTpl = useMemo(
    () => templateForAtelier(selected.name, plan),
    [selected.name, plan]
  );
  const canUseSelected = access ? access(selectedTpl) : true;

  useEffect(() => {
    if (!previewOpen) return;
    const warmImages = [selected.image, ...demoProducts.slice(0, 2).map(product => product.image)];
    warmImages.forEach(id => {
      const image = new Image();
      image.decoding = 'async';
      image.src = atelierImageUrl(id, 760);
    });
  }, [previewOpen, selected.image, demoProducts]);

  useEffect(() => {
    if (activeProduct === null) return;
    const modal = document.querySelector('.atelier-store-modal');
    if (modal) modal.scrollTop = 0;
  }, [activeProduct]);

  useEffect(() => {
    if (!previewOpen && !templateOpen) return;
    const handleEscape = event => {
      if (event.key === 'Escape') closeDesignOverlays();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [previewOpen, templateOpen]);

  const filtered = useMemo(
    () =>
      ATELIER_CATEGORIES.filter(
        item =>
          (kind === 'All' || item.kind === kind) &&
          (item.name.toLowerCase().includes(search.toLowerCase()) ||
            item.note.toLowerCase().includes(search.toLowerCase()))
      ),
    [kind, search]
  );

  const planName =
    plan === 'Starter'
      ? 'The Essential Edit'
      : plan === 'Business'
        ? 'The Signature House'
        : 'The Atelier Collection';
  const savedKey = categoryName + '-' + plan;
  const title = isBooking
    ? selected.name.includes('Hotel') || selected.name.includes('Shortlet')
      ? 'Stay somewhere\nremarkable.'
      : selected.name.includes('Travel')
        ? 'Go beyond\nthe ordinary.'
        : selected.name.includes('Photography')
          ? 'Keep the\nmoment.'
          : selected.name.includes('Event')
            ? 'Make room\nfor magic.'
            : selected.name.includes('Fitness') || selected.name.includes('Gym')
              ? 'Find your\nstrong.'
              : selected.name.includes('Real Estate')
                ? 'Find your\nplace.'
                : selected.name.includes('Spa')
                  ? 'Make time\nfor yourself.'
                  : 'A better way\nto experience.'
    : selected.name.includes('Food') || selected.name.includes('Bakery')
      ? 'Made to be\nsavoured.'
      : selected.name.includes('Perfume')
        ? 'A scent that\nstays with you.'
        : selected.name.includes('Fashion') || selected.name.includes('Tailoring')
          ? 'Wear your\nown story.'
          : selected.name.includes('Home') || selected.name.includes('Interior')
            ? 'Live with\nintention.'
            : selected.name.includes('Electronics') || selected.name.includes('Technology')
              ? 'Better by\ndesign.'
              : 'The art of\nthe detail.';

  const brand = selected.name.includes('Food') || selected.name.includes('Fast Food')
    ? 'THE GOOD TABLE'
    : selected.name.includes('Perfume')
      ? 'MAISON DE SCENT'
      : selected.name.includes('Hotel')
        ? 'THE SUNDAY HOUSE'
        : selected.name.includes('Fashion')
          ? 'ATELIER / 09'
          : selected.name.includes('Beauty') || selected.name.includes('Skincare')
            ? 'SUNDAY SKIN'
            : selected.name.includes('Electronics') || selected.name.includes('Phones')
              ? 'FORM / FUNCTION'
              : selected.name.toUpperCase().split(' ').slice(0, 3).join(' · ');

  const industryKey = industryKeyFor(selected.name, isBooking);
  const industryContent = copyForIndustry(industryKey);
  const optionLabels = /fashion|clothing|shoe|footwear|wig|hair|tailor|fabric/i.test(selected.name)
    ? ['XS', 'S', 'M', 'L', 'XL']
    : ['Standard', 'Premium', 'Gift-ready'];

  function closeDesignOverlays() {
    setPreviewOpen(false);
    setTemplateOpen(false);
    setCartOpen(false);
    setCheckoutOpen(false);
    setNewsletterPopupOpen(false);
    setCustomerWelcomeOpen(true);
    setActiveProduct(null);
    setMobileNav(false);
  }

  function openTemplate(item) {
    setCategoryName(item.name);
    setTemplateOpen(true);
    setPreviewOpen(false);
    setDesignApplied(false);
    setMobileNav(false);
  }

  function openPreview() {
    setTemplateOpen(false);
    setCustomerWelcomeOpen(true);
    setPreviewOpen(true);
    setCartOpen(false);
    setCheckoutOpen(false);
    setOrderSent(false);
    setCartCount(0);
    setNewsletterDone(false);
    setNewsletterPopupOpen(false);
    setShareNotice('');
  }

  function applySelectedDesign() {
    setExternalSelected?.(selectedTpl);
    if (auth?.token && !canUseSelected && onSelectAndPay) {
      onSelectAndPay(selectedTpl);
      return;
    }
    useTemplate?.(selectedTpl);
    setDesignApplied(true);
  }

  function submitNewsletter(event) {
    event.preventDefault();
    if (!newsletter.trim()) return;
    setNewsletterDone(true);
  }

  async function shareProduct(product, index) {
    const url = `${window.location.origin}${window.location.pathname}#product-${encodeURIComponent(categoryName)}-${index}`;
    try {
      if (navigator.share) await navigator.share({ title: product.name, text: `Take a look at ${product.name} from ${brand}.`, url });
      else {
        await navigator.clipboard.writeText(url);
        setShareNotice('Product link copied.');
      }
    } catch {
      setShareNotice('Could not share this link on this device.');
    }
  }

  function submitOrder(event) {
    event.preventDefault();
    setOrderSent(true);
  }

  return (
    <div className={dark ? 'atelier-shell dark' : 'atelier-shell'}>
      <aside className={mobileNav ? 'atelier-sidebar open' : 'atelier-sidebar'}>
        <div className='atelier-brand'>
          <div className='atelier-mark'>a<span>.</span></div>
          <div>
            <strong>amf<span>.</span></strong>
            <small>STOREFRONT ATELIER</small>
          </div>
          <button
            type='button'
            className='atelier-icon close-mobile'
            onClick={() => setMobileNav(false)}
            aria-label='Close menu'
          >
            <X size={18} />
          </button>
        </div>

        <div className='atelier-side-kicker'>YOUR CREATIVE SPACE</div>
        <button
          type='button'
          className='atelier-nav active'
          onClick={() => setMobileNav(false)}
        >
          <LayoutGrid size={17} /> Design library <span>{ATELIER_CATEGORIES.length}</span>
        </button>
        <div className='atelier-side-rule' />
        <div className='atelier-side-kicker'>
          BUSINESS CATEGORIES <span>{ATELIER_CATEGORIES.length}</span>
        </div>
        <div className='atelier-category-list'>
          {ATELIER_CATEGORIES.map(item => (
            <button
              type='button'
              key={item.name}
              className={categoryName === item.name ? 'atelier-category active' : 'atelier-category'}
              onClick={() => {
                setCategoryName(item.name);
                setMobileNav(false);
              }}
            >
              <i className={item.kind === 'Bookings' ? 'booking-dot' : ''} />
              <span>{item.name}</span>
              {categoryName === item.name && <ChevronRight size={14} />}
            </button>
          ))}
        </div>
        <div className='atelier-sidebar-foot'>
          <Sparkles size={16} />
          <strong>Every business deserves a beautiful storefront.</strong>
          <small>Thoughtful design, made for the way you work.</small>
        </div>
      </aside>

      {mobileNav && (
        <button
          type='button'
          className='atelier-scrim'
          onClick={() => setMobileNav(false)}
          aria-label='Close navigation'
        />
      )}

      <main className='atelier-main'>
        <header className='atelier-topbar'>
          <div className='atelier-breadcrumb'>
            <button
              type='button'
              className='atelier-icon open-mobile'
              onClick={() => setMobileNav(true)}
              aria-label='Open menu'
            >
              <Menu size={19} />
            </button>
            <button
              type='button'
              className='atelier-top-preview'
              style={{ height: 34, fontSize: 11, padding: '0 11px', background: 'transparent', color: 'inherit', borderColor: 'var(--line)' }}
              onClick={() =>
                nav?.(
                  auth?.token
                    ? auth.business?.onboardingComplete
                      ? 'dashboard'
                      : 'onboarding'
                    : 'home'
                )
              }
              aria-label='Back'
            >
              <ArrowLeft size={14} />{' '}
              {auth?.token
                ? auth.business?.onboardingComplete
                  ? 'Back to dashboard'
                  : 'Back to setup'
                : 'Back to AMF'}
            </button>
            <span>AMF for Business</span>
            <ChevronRight size={14} />
            <strong>Storefront designs</strong>
          </div>
          <div className='atelier-top-actions'>
            <span className='atelier-status'>
              <i /> DESIGN COLLECTION
            </span>
            <button type='button' className='atelier-top-preview' onClick={openPreview}>
              Preview selected storefront <ArrowUpRight size={15} />
            </button>
            <button
              type='button'
              className='atelier-icon'
              onClick={() => setDark(!dark)}
              aria-label='Toggle theme'
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </header>

        <div className='atelier-content'>
          <section className='atelier-hero-intro'>
            <div>
              <div className='atelier-eyebrow'>
                <span /> AMF DESIGN EDITION · 2026
              </div>
              <h1>
                Make your first
                <br />
                <em>impression</em> unforgettable.
              </h1>
              <p>
                Distinctive storefront experiences for every kind of business — designed to turn a
                visit into a feeling, and a feeling into a customer.
              </p>
            </div>
            <div className='atelier-intro-note'>
              <span>
                DESIGNED AROUND
                <br />
                YOUR BUSINESS
              </span>
              <div>Not one template for everyone. A visual identity for every industry.</div>
              <ArrowRight size={22} />
            </div>
          </section>

          <section className='atelier-plans'>
            <div className='atelier-section-heading'>
              <div>
                <small>01 / CHOOSE YOUR AMF PLAN</small>
                <h2>Three levels. Three distinct expressions.</h2>
              </div>
              <button
                type='button'
                className='atelier-primary atelier-plan-preview'
                onClick={openPreview}
              >
                Preview this design <ArrowUpRight size={16} />
              </button>
            </div>
            <div className='atelier-plan-grid'>
              {PLAN_NAMES.map((item, index) => (
                <button
                  type='button'
                  key={item}
                  className={`atelier-plan-card ${item.toLowerCase()} ${plan === item ? 'selected' : ''}`}
                  onClick={() => setPlan(item)}
                >
                  <div className='atelier-plan-top'>
                    <span>
                      0{index + 1} / {item.toUpperCase()}
                    </span>
                    {plan === item ? (
                      <b>
                        <Check size={12} /> SELECTED
                      </b>
                    ) : (
                      <ArrowUpRight size={16} />
                    )}
                  </div>
                  <strong>{item}</strong>
                  <p>
                    {item === 'Starter'
                      ? 'A confident, beautifully simple online home for getting started.'
                      : item === 'Business'
                        ? 'A richer brand experience for growing businesses ready to stand apart.'
                        : 'A high-impact, editorial storefront for brands that want the exceptional.'}
                  </p>
                  <div className='atelier-plan-foot'>
                    {item === 'Starter'
                      ? 'ESSENTIAL · CLEAN · CLEAR'
                      : item === 'Business'
                        ? 'REFINED · FLEXIBLE · DISTINCTIVE'
                        : 'LUXURY · IMMERSIVE · ELEVATED'}
                    <span>
                      <ArrowUpRight size={16} />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className='atelier-library'>
            <div className='atelier-section-heading'>
              <div>
                <small>02 / EXPLORE THE INDUSTRIES</small>
                <h2>Made for your kind of business.</h2>
                <p>
                  Browse the complete AMF business-type collection. Product stores and booking-based
                  businesses each get the right experience.
                </p>
              </div>
              <div className='atelier-total'>
                <strong>{ATELIER_CATEGORIES.length}</strong>
                <span>
                  BUSINESS
                  <br />
                  TYPES
                </span>
              </div>
            </div>

            <div className='atelier-toolbar'>
              <div className='atelier-filters'>
                {['All', 'Products', 'Bookings'].map(item => (
                  <button
                    type='button'
                    key={item}
                    className={kind === item ? 'active' : ''}
                    onClick={() => setKind(item)}
                  >
                    {item}
                    {item === 'Bookings' && (
                      <small>{ATELIER_CATEGORIES.filter(c => c.kind === 'Bookings').length}</small>
                    )}
                  </button>
                ))}
              </div>
              <label className='atelier-search'>
                <Search size={16} />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder='Search business type...'
                />
                {search && (
                  <button
                    type='button'
                    onClick={() => setSearch('')}
                    aria-label='Clear search'
                  >
                    <X size={14} />
                  </button>
                )}
              </label>
            </div>

            <div className='atelier-grid'>
              {filtered.map((item, index) => (
                <button
                  type='button'
                  key={item.name}
                  className={categoryName === item.name ? 'atelier-industry chosen' : 'atelier-industry'}
                  onClick={() => openTemplate(item)}
                >
                  <div className='atelier-industry-photo'>
                    <img
                      className='atelier-photo-img'
                      src={atelierImageUrl(item.image, 620)}
                      alt={`${item.name} storefront photography`}
                      loading='lazy'
                      onError={event => {
                        event.currentTarget.src = atelierImageUrl('photo-1490481651871-ab68de25d43d', 620);
                      }}
                    />
                    <span>#{String(index + 1).padStart(2, '0')}</span>
                    <b>{item.kind === 'Bookings' ? 'BOOKING EXPERIENCE' : 'ONLINE STORE'}</b>
                    {categoryName === item.name && (
                      <i>
                        <Check size={14} />
                      </i>
                    )}
                  </div>
                  <div className='atelier-industry-info'>
                    <div>
                      <strong>{item.name}</strong>
                      <small>{item.note}</small>
                    </div>
                    <ArrowUpRight size={16} />
                  </div>
                </button>
              ))}
              {filtered.length === 0 && (
                <div className='atelier-empty'>No business types found. Try a different search.</div>
              )}
            </div>
          </section>

          <section className='atelier-preview'>
            <div className='atelier-section-heading'>
              <div>
                <small>03 / LIVE DESIGN PREVIEW</small>
                <h2>See the storefront come to life.</h2>
                <p>
                  Preview the selected industry in your chosen plan, then apply it directly to your
                  AMF business.
                </p>
              </div>
              <button type='button' className='atelier-primary' onClick={openPreview}>
                Open interactive preview <ArrowUpRight size={16} />
              </button>
            </div>

            <div className={`atelier-browser ${plan.toLowerCase()}`}>
              <div className='atelier-browser-bar'>
                <span>
                  <i />
                  <i />
                  <i />
                </span>
                <small>{selected.name.toLowerCase().replaceAll(' ', '-')}.amfforbusiness.ng</small>
                <b>PREVIEW</b>
              </div>
              <div className='atelier-store-sample'>
                <div className='sample-nav'>
                  <strong>{brand}</strong>
                  <div>
                    <span>{isBooking ? 'SERVICES' : 'SHOP'}</span>
                    <span>OUR STORY</span>
                    <span>CONTACT</span>
                  </div>
                  <b>{isBooking ? 'BOOK NOW' : 'BAG (0)'}</b>
                </div>
                <div className='sample-hero'>
                  <div>
                    <small>
                      {plan === 'Pro'
                        ? 'THE ART OF THE EXCEPTIONAL'
                        : plan === 'Business'
                          ? 'THOUGHTFULLY CURATED FOR YOU'
                          : 'A GOOD PLACE TO BEGIN'}
                    </small>
                    <h3>{title}</h3>
                    <p>
                      {isBooking
                        ? 'Thoughtful experiences, considered details and a simple way to reserve your moment.'
                        : 'A considered collection of favourites, chosen with care and made to be part of your everyday.'}
                    </p>
                    <button type='button' onClick={openPreview}>
                      {isBooking ? 'EXPLORE SERVICES' : 'SHOP THE COLLECTION'}{' '}
                      <ArrowUpRight size={13} />
                    </button>
                  </div>
                  <div className='sample-image'>
                    <img
                      className='atelier-photo-img'
                      src={atelierImageUrl(selected.image, 1000)}
                      alt={`${selected.name} storefront hero`}
                      onError={event => {
                        event.currentTarget.src = atelierImageUrl('photo-1490481651871-ab68de25d43d', 1000);
                      }}
                    />
                    <span>
                      {selected.name.toUpperCase()} · {plan.toUpperCase()} EDITION
                    </span>
                  </div>
                </div>
                <div className='sample-strip'>
                  <span>DESIGNED FOR YOUR BUSINESS</span>
                  <span>{planName.toUpperCase()}</span>
                </div>
              </div>
            </div>

            <div className='atelier-preview-meta'>
              <div>
                <small>SELECTED DESIGN</small>
                <strong>{planName}</strong>
                <span>
                  {selected.name} · {plan} plan ·{' '}
                  {isBooking ? 'Booking-focused experience' : 'Commerce-focused experience'}
                </span>
              </div>
              <div>
                <button
                  type='button'
                  className='atelier-save'
                  onClick={() =>
                    setSaved(old =>
                      old.includes(savedKey) ? old.filter(v => v !== savedKey) : [...old, savedKey]
                    )
                  }
                >
                  <Heart size={16} fill={saved.includes(savedKey) ? 'currentColor' : 'none'} />
                  {saved.includes(savedKey) ? 'Saved' : 'Save design'}
                </button>
                <button type='button' className='atelier-primary' onClick={applySelectedDesign}>
                  {auth?.token && !canUseSelected
                    ? `Select & pay for ${plan}`
                    : canUseSelected
                      ? 'Use this design'
                      : `Needs ${plan} plan`}{' '}
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </section>

          <footer className='atelier-footer'>
            <strong>amf<span>.</span></strong>
            <span>STOREFRONT ATELIER · DESIGN COLLECTION</span>
            <span>STARTER · BUSINESS · PRO</span>
          </footer>
        </div>
      </main>

      {templateOpen && (
        <div
          className='atelier-modal-backdrop template-backdrop'
          role='dialog'
          aria-modal='true'
          aria-label={`${selected.name} template details`}
        >
          <div className='atelier-template-modal'>
            <header className='atelier-template-head'>
              <div className='atelier-template-brand'>
                <span>amf.</span>
                <small>STOREFRONT COLLECTION</small>
              </div>
              <div className='atelier-template-head-actions'>
                <span>{plan.toUpperCase()} EDITION</span>
                <button
                  type='button'
                  className='atelier-cancel-design'
                  onClick={closeDesignOverlays}
                >
                  CANCEL / BACK TO DESIGNS
                </button>
                <button
                  type='button'
                  className='atelier-icon'
                  onClick={closeDesignOverlays}
                  aria-label='Close template'
                >
                  <X size={20} />
                </button>
              </div>
            </header>

            <section className='atelier-template-landing'>
              <div className='atelier-template-copy'>
                <h1>{title}</h1>
                {designApplied ? (
                  <div className='atelier-design-applied'>
                    <Check size={18} />
                    <div>
                      <strong>{selectedTpl.name} selected</strong>
                      <small>
                        {auth?.token
                          ? canUseSelected
                            ? 'Applied to your store settings.'
                            : `Ready on ${plan} plan — proceed to billing to activate.`
                          : 'Selected for your store setup.'}
                      </small>
                      {auth?.token && (
                        <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type='button'
                            className='atelier-primary'
                            onClick={() => {
                              closeDesignOverlays();
                              if (onSelectAndPay && !canUseSelected) onSelectAndPay(selectedTpl);
                              else nav?.(auth.business?.onboardingComplete ? 'dashboard' : 'onboarding');
                            }}
                          >
                            {onSelectAndPay && !canUseSelected
                              ? `Pay for ${plan} plan →`
                              : auth.business?.onboardingComplete
                                ? 'Return to dashboard →'
                                : 'Return to setup →'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className='atelier-template-actions'>
                    <button type='button' className='atelier-primary' onClick={openPreview}>
                      Preview <ArrowUpRight size={16} />
                    </button>
                    <button
                      type='button'
                      className='atelier-use-design'
                      onClick={applySelectedDesign}
                    >
                      {auth?.token && !canUseSelected
                        ? `Select & pay (${plan})`
                        : canUseSelected
                          ? 'Use Design'
                          : `Needs ${plan} plan`}{' '}
                      <ArrowRight size={16} />
                    </button>
                  </div>
                )}
              </div>

              <div className='atelier-template-visual'>
                <div
                  className='atelier-template-image'
                  style={{
                    backgroundImage: `linear-gradient(180deg,rgba(15,24,17,.02),rgba(15,24,17,.12)),url(${atelierImageUrl(demoProducts[0].image, 1100)})`,
                  }}
                />
                <div className='atelier-welcome-motion' aria-hidden='true'>
                  <div className='atelier-motion-product atelier-motion-product-main'>
                    <img src={atelierImageUrl(demoProducts[0].image, 760)} alt={demoProducts[0].name} />
                  </div>
                  <div className='atelier-motion-product atelier-motion-product-small'>
                    <img src={atelierImageUrl(demoProducts[1].image, 560)} alt={demoProducts[1].name} />
                  </div>
                  <div className='atelier-welcome-product-label'>
                    <small>{isBooking ? 'FEATURED EXPERIENCE' : 'THE FEATURED PIECE'}</small>
                    <strong>{demoProducts[0].name}</strong>
                    <span>{demoProducts[0].price}</span>
                  </div>
                </div>
                <div className='atelier-template-image-caption'>
                  <span>{brand}</span>
                  <small>
                    {selected.name.toUpperCase()} / {plan.toUpperCase()}
                  </small>
                </div>
                <div className='atelier-template-side-note'>
                  A STOREFRONT WITH
                  <br />
                  ITS OWN POINT OF VIEW.
                </div>
              </div>
            </section>

            <section className='atelier-template-bottom'>
              <div>
                <small>YOUR BUSINESS, INTRODUCED BEAUTIFULLY</small>
                <strong>
                  {selected.name} · {plan} plan
                </strong>
              </div>
              <span>
                {isBooking
                  ? 'Landing page · Services · Booking journey'
                  : 'Landing page · Collections · Product pages · Checkout'}
              </span>
            </section>
          </div>
        </div>
      )}

      {previewOpen && (
        <div
          className='atelier-modal-backdrop'
          role='dialog'
          aria-modal='true'
          aria-label='Interactive storefront preview'
        >
          <div className='atelier-store-modal'>
            <div className='atelier-modal-head'>
              <div>
                <small>LIVE FRONTEND DEMO · {plan.toUpperCase()} PLAN</small>
                <strong>{selected.name} storefront</strong>
              </div>
              <div>
                <button
                  type='button'
                  className='atelier-modal-cart'
                  onClick={() => {
                    setCartOpen(!cartOpen);
                    setCheckoutOpen(false);
                  }}
                >
                  <ShoppingBag size={16} /> {isBooking ? 'My booking' : `Bag (${cartCount})`}
                </button>
                <button
                  type='button'
                  className='atelier-primary'
                  onClick={applySelectedDesign}
                >
                  {canUseSelected ? 'Use this design' : `Needs ${plan}`}
                </button>
                <button
                  type='button'
                  className='atelier-cancel-design'
                  onClick={closeDesignOverlays}
                >
                  CANCEL / BACK TO DESIGNS
                </button>
                <button
                  type='button'
                  className='atelier-icon'
                  onClick={closeDesignOverlays}
                  aria-label='Close preview'
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {!checkoutOpen &&
              !cartOpen &&
              (customerWelcomeOpen ? (
                <section className={`atelier-customer-welcome ${plan.toLowerCase()} industry-${industryKey}`}>
                  <div className='customer-welcome-showcase' aria-hidden='true'>
                    {demoProducts.map((product, index) => (
                      <div
                        className='customer-welcome-slide'
                        key={product.name}
                        style={{ animationDelay: `${index * 4}s` }}
                      >
                        <img
                          src={atelierImageUrl(product.image, 1500)}
                          alt=''
                          loading={index === 0 ? 'eager' : 'lazy'}
                          decoding='async'
                        />
                      </div>
                    ))}
                  </div>
                  <div className='customer-welcome-shade' />
                  <div className='customer-welcome-content'>
                    <span className='customer-welcome-brand'>{brand}</span>
                    <button
                      type='button'
                      className='customer-enter-store'
                      onClick={() => {
                        setCustomerWelcomeOpen(false);
                        setNewsletterPopupOpen(true);
                      }}
                    >
                      ENTER STORE <ArrowRight size={17} />
                    </button>
                  </div>
                </section>
              ) : (
                <div className={`atelier-customer-site ${plan.toLowerCase()} industry-${industryKey}`}>
                  {activeProduct !== null ? (
                    <section className='customer-product-page luxury-product-page'>
                      <div className='luxury-product-header'>
                        <button
                          type='button'
                          className='luxury-back-link'
                          onClick={() => setActiveProduct(null)}
                        >
                          <ArrowRight size={15} /> BACK
                        </button>
                        <strong>{brand}</strong>
                        <button
                          type='button'
                          className='luxury-cart-link'
                          onClick={() => setCartOpen(true)}
                        >
                          <ShoppingBag size={17} /> BAG ({cartCount})
                        </button>
                      </div>

                      {isBooking ? (
                        <div className='amf-booking-detail'>
                          <div className='amf-booking-gallery'>
                            <div className='amf-booking-main-image'>
                              <img
                                src={atelierImageUrl(
                                  demoProducts[galleryIndex]?.image ?? demoProducts[activeProduct].image,
                                  1600
                                )}
                                alt={demoProducts[activeProduct].name}
                              />
                              <span>{selected.name.toUpperCase()} · SERVICE PREVIEW</span>
                              <div className='amf-booking-image-count'>
                                0{galleryIndex + 1} / 0{demoProducts.length}
                              </div>
                            </div>
                            <div className='amf-booking-thumbnails'>
                              {demoProducts.map((item, index) => (
                                <button
                                  type='button'
                                  key={item.name}
                                  className={galleryIndex === index ? 'chosen' : ''}
                                  onClick={() => setGalleryIndex(index)}
                                  aria-label={`View ${item.name}`}
                                >
                                  <img src={atelierImageUrl(item.image, 320)} alt='' />
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className='amf-booking-detail-copy'>
                            <small>{selected.name.toUpperCase()} / SERVICE DETAILS</small>
                            <h1>{demoProducts[activeProduct].name}</h1>
                            <strong className='amf-detail-price'>{demoProducts[activeProduct].price}</strong>
                            <p>{demoProducts[activeProduct].description}</p>
                            <div className='amf-booking-facts'>
                              <div>
                                <span>SESSION</span>
                                <b>{DEFAULT_AVAILABILITY.slotMinutes} mins per slot</b>
                              </div>
                              <div>
                                <span>AVAILABILITY</span>
                                <b>{availabilitySummaryText(DEFAULT_AVAILABILITY)}</b>
                              </div>
                              <div>
                                <span>LOCATION</span>
                                <b>Merchant’s selected service location</b>
                              </div>
                            </div>
                            <div className='amf-booking-includes'>
                              <small>CHOOSE AN AVAILABLE TIME</small>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                                <input
                                  type='date'
                                  value={previewBookingDate}
                                  min={new Date().toISOString().slice(0, 10)}
                                  onChange={e => setPreviewBookingDate(e.target.value)}
                                  style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid currentColor', fontSize: 12 }}
                                />
                                {previewSlots.slice(0, 6).map(s => (
                                  <button
                                    key={s.value}
                                    type='button'
                                    onClick={() => setPreviewBookingTime(s.value)}
                                    style={{
                                      padding: '6px 10px',
                                      borderRadius: 6,
                                      fontSize: 12,
                                      border: '1px solid currentColor',
                                      background: previewBookingTime === s.value ? 'var(--accent, #2563eb)' : 'transparent',
                                      color: previewBookingTime === s.value ? '#fff' : 'inherit',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    {s.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <button
                              type='button'
                              className='amf-booking-cta'
                              onClick={() => setCheckoutOpen(true)}
                            >
                              CHOOSE DATE & TIME <CalendarDays size={17} />
                            </button>
                          </div>
                        </div>
                      ) : plan === 'Starter' ? (
                        <div className='amf-detail-starter'>
                          <div className='amf-starter-photo'>
                            <img
                              src={atelierImageUrl(
                                demoProducts[galleryIndex]?.image ?? demoProducts[activeProduct].image,
                                1400
                              )}
                              alt={demoProducts[activeProduct].name}
                            />
                            <span>THE EVERYDAY EDIT</span>
                          </div>
                          <div className='amf-starter-detail'>
                            <small>{selected.name.toUpperCase()} / PRODUCT DETAILS</small>
                            <h1>{demoProducts[activeProduct].name}</h1>
                            <strong className='amf-detail-price'>{demoProducts[activeProduct].price}</strong>
                            <p>{demoProducts[activeProduct].description}</p>
                            <div className='amf-option-row'>
                              <b>CHOOSE {optionLabels.length === 5 ? 'SIZE' : 'OPTION'}</b>
                              <div>
                                {optionLabels.map(option => (
                                  <button
                                    type='button'
                                    key={option}
                                    className={selectedOption === option ? 'chosen' : ''}
                                    onClick={() => setSelectedOption(option)}
                                  >
                                    {option}
                                  </button>
                                ))}
                              </div>
                              {optionLabels.length === 5 && (
                                <input
                                  value={optionLabels.includes(selectedOption) ? '' : selectedOption}
                                  onChange={e => setSelectedOption(e.target.value || optionLabels[2])}
                                  placeholder='Or set your own size (e.g. EU 43, XXL, Waist 34)'
                                  style={{ marginTop: 8, padding: '8px 10px', borderRadius: 7, border: '1px solid rgba(15,23,42,0.2)', fontSize: 12.5, width: '100%', maxWidth: 300 }}
                                />
                              )}
                            </div>
                            <div className='amf-qty-row'>
                              <span>Quantity</span>
                              <div>
                                <button type='button' onClick={() => setProductQuantity(q => Math.max(1, q - 1))}>
                                  <Minus size={14} />
                                </button>
                                {productQuantity}
                                <button type='button' onClick={() => setProductQuantity(q => q + 1)}>
                                  <Plus size={14} />
                                </button>
                              </div>
                            </div>
                            <button
                              type='button'
                              className='amf-add-primary'
                              onClick={() => {
                                setCartCount(v => v + productQuantity);
                                setActiveProduct(null);
                              }}
                            >
                              ADD TO BAG <ShoppingBag size={16} />
                            </button>
                            <button
                              type='button'
                              className='amf-buy-secondary'
                              onClick={() => {
                                setCartCount(v => v + productQuantity);
                                setCheckoutOpen(true);
                              }}
                            >
                              BUY NOW
                            </button>
                            <button
                              type='button'
                              className='amf-share-inline'
                              onClick={() => shareProduct(demoProducts[activeProduct], activeProduct)}
                            >
                              <Share2 size={15} /> SHARE PRODUCT
                            </button>
                          </div>
                        </div>
                      ) : plan === 'Business' ? (
                        <div className='amf-detail-business'>
                          <div className='amf-business-gallery'>
                            <div className='amf-business-main-photo'>
                              <img
                                src={atelierImageUrl(
                                  demoProducts[galleryIndex]?.image ?? demoProducts[activeProduct].image,
                                  1400
                                )}
                                alt={demoProducts[activeProduct].name}
                              />
                              <span>CURATED FOR YOU</span>
                            </div>
                            <div className='amf-business-thumbs'>
                              {demoProducts.map((p, i) => (
                                <button
                                  type='button'
                                  className={galleryIndex === i ? 'chosen' : ''}
                                  key={p.name}
                                  onClick={() => setGalleryIndex(i)}
                                >
                                  <img src={atelierImageUrl(p.image, 300)} alt={p.name} />
                                </button>
                              ))}
                            </div>
                          </div>
                          <aside className='amf-business-detail'>
                            <small>
                              THE {industryKey.toUpperCase()} EDIT / 0{activeProduct + 1}
                            </small>
                            <h1>{demoProducts[activeProduct].name}</h1>
                            <strong className='amf-detail-price'>{demoProducts[activeProduct].price}</strong>
                            <p>{demoProducts[activeProduct].description}</p>
                            <div className='amf-business-detail-rule' />
                            <div className='amf-option-row'>
                              <b>SELECT {optionLabels.length === 5 ? 'SIZE' : 'OPTION'}</b>
                              <div>
                                {optionLabels.map(option => (
                                  <button
                                    type='button'
                                    key={option}
                                    className={selectedOption === option ? 'chosen' : ''}
                                    onClick={() => setSelectedOption(option)}
                                  >
                                    {option}
                                  </button>
                                ))}
                              </div>
                              {optionLabels.length === 5 && (
                                <input
                                  value={optionLabels.includes(selectedOption) ? '' : selectedOption}
                                  onChange={e => setSelectedOption(e.target.value || optionLabels[2])}
                                  placeholder='Or set your own size (e.g. EU 43, XXL, Waist 34)'
                                  style={{ marginTop: 8, padding: '8px 10px', borderRadius: 7, border: '1px solid rgba(15,23,42,0.2)', fontSize: 12.5, width: '100%', maxWidth: 300 }}
                                />
                              )}
                            </div>
                            <div className='amf-qty-row'>
                              <span>QUANTITY</span>
                              <div>
                                <button type='button' onClick={() => setProductQuantity(q => Math.max(1, q - 1))}>
                                  <Minus size={14} />
                                </button>
                                {productQuantity}
                                <button type='button' onClick={() => setProductQuantity(q => q + 1)}>
                                  <Plus size={14} />
                                </button>
                              </div>
                            </div>
                            <button
                              type='button'
                              className='amf-add-primary'
                              onClick={() => {
                                setCartCount(v => v + productQuantity);
                                setActiveProduct(null);
                              }}
                            >
                              ADD TO BAG <ArrowRight size={16} />
                            </button>
                            <button
                              type='button'
                              className='amf-buy-secondary'
                              onClick={() => {
                                setCartCount(v => v + productQuantity);
                                setCheckoutOpen(true);
                              }}
                            >
                              BUY NOW
                            </button>
                          </aside>
                        </div>
                      ) : (
                        <div className='amf-detail-pro'>
                          <div className='amf-pro-gallery'>
                            <div className='amf-pro-image-large'>
                              <img
                                src={atelierImageUrl(
                                  demoProducts[galleryIndex]?.image ?? demoProducts[activeProduct].image,
                                  1500
                                )}
                                alt={demoProducts[activeProduct].name}
                              />
                              <span>AMF / SIGNATURE COLLECTION</span>
                            </div>
                            <div className='amf-pro-gallery-strip'>
                              {demoProducts.map((p, i) => (
                                <button
                                  type='button'
                                  className={galleryIndex === i ? 'chosen' : ''}
                                  key={p.name}
                                  onClick={() => setGalleryIndex(i)}
                                >
                                  <img src={atelierImageUrl(p.image, 360)} alt={p.name} />
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className='amf-pro-detail-card'>
                            <small>THE SIGNATURE COLLECTION</small>
                            <h1>{demoProducts[activeProduct].name}</h1>
                            <strong className='amf-detail-price'>{demoProducts[activeProduct].price}</strong>
                            <p>{demoProducts[activeProduct].description}</p>
                            <div className='amf-pro-detail-divider' />
                            <div className='amf-option-row'>
                              <b>{optionLabels.length === 5 ? 'SIZE' : 'EDITION'}</b>
                              <div>
                                {optionLabels.map(option => (
                                  <button
                                    type='button'
                                    key={option}
                                    className={selectedOption === option ? 'chosen' : ''}
                                    onClick={() => setSelectedOption(option)}
                                  >
                                    {option}
                                  </button>
                                ))}
                              </div>
                              {optionLabels.length === 5 && (
                                <input
                                  value={optionLabels.includes(selectedOption) ? '' : selectedOption}
                                  onChange={e => setSelectedOption(e.target.value || optionLabels[2])}
                                  placeholder='Or set your own size (e.g. EU 43, XXL, Waist 34)'
                                  style={{ marginTop: 8, padding: '8px 10px', borderRadius: 7, border: '1px solid rgba(15,23,42,0.2)', fontSize: 12.5, width: '100%', maxWidth: 300 }}
                                />
                              )}
                            </div>
                            <div className='amf-qty-row'>
                              <span>QUANTITY</span>
                              <div>
                                <button type='button' onClick={() => setProductQuantity(q => Math.max(1, q - 1))}>
                                  <Minus size={14} />
                                </button>
                                {productQuantity}
                                <button type='button' onClick={() => setProductQuantity(q => q + 1)}>
                                  <Plus size={14} />
                                </button>
                              </div>
                            </div>
                            <button
                              type='button'
                              className='amf-add-primary'
                              onClick={() => {
                                setCartCount(v => v + productQuantity);
                                setActiveProduct(null);
                              }}
                            >
                              ADD TO COLLECTION BAG <ShoppingBag size={16} />
                            </button>
                            <button
                              type='button'
                              className='amf-buy-secondary'
                              onClick={() => {
                                setCartCount(v => v + productQuantity);
                                setCheckoutOpen(true);
                              }}
                            >
                              PURCHASE NOW
                            </button>
                          </div>
                        </div>
                      )}

                      <section className='luxury-related'>
                        <div>
                          <h2>More to explore</h2>
                        </div>
                        <div className='luxury-related-grid'>
                          {demoProducts.map((product, index) => (
                            <button
                              type='button'
                              key={product.name}
                              onClick={() => {
                                setActiveProduct(index);
                                setGalleryIndex(index);
                                setProductQuantity(1);
                              }}
                            >
                              <img src={atelierImageUrl(product.image, 520)} alt={product.name} />
                              <span>{product.name}</span>
                              <strong>{product.price}</strong>
                            </button>
                          ))}
                        </div>
                      </section>
                    </section>
                  ) : (
                    <>
                      {plan === 'Starter' ? (
                        <>
                          <nav className='amf-starter-store-nav'>
                            <button
                              type='button'
                              className='amf-store-menu-trigger'
                              onClick={() => setMobileNav(v => !v)}
                            >
                              <Menu size={19} />
                              <span>MENU</span>
                            </button>
                            <strong>{brand}</strong>
                            <button
                              type='button'
                              className='amf-store-bag-trigger'
                              onClick={() => setCartOpen(true)}
                            >
                              <ShoppingBag size={17} />
                              <span>BAG ({cartCount})</span>
                            </button>
                          </nav>
                          <section className='amf-starter-hero amf-storefront-hero'>
                            <div className='amf-storefront-hero-media' aria-hidden='true'>
                              {demoProducts.map((product, index) => (
                                <div className='amf-storefront-hero-slide' key={product.name}>
                                  <img
                                    src={atelierImageUrl(product.image, 1600)}
                                    alt=''
                                    loading={index === 0 ? 'eager' : 'lazy'}
                                  />
                                </div>
                              ))}
                            </div>
                            <div className='amf-starter-hero-copy amf-storefront-hero-copy'>
                              <h2>{title}</h2>
                              <p>
                                {isBooking
                                  ? 'Thoughtful services, considered details and a simple way to reserve your moment.'
                                  : 'Discover a thoughtful collection, selected with care and made to be part of your everyday.'}
                              </p>
                              <button
                                type='button'
                                onClick={() =>
                                  document.getElementById('customer-products')?.scrollIntoView({ behavior: 'smooth' })
                                }
                              >
                                {isBooking ? 'EXPLORE SERVICES' : 'SHOP THE COLLECTION'}{' '}
                                <ArrowRight size={15} />
                              </button>
                            </div>
                          </section>
                          <div className='amf-starter-benefits'>
                            <span>THOUGHTFULLY SELECTED</span>
                            <span>MADE TO BE DISCOVERED</span>
                            <span>HERE TO HELP</span>
                          </div>
                          <section className='amf-starter-products' id='customer-products'>
                            <div className='amf-section-intro'>
                              <small>THE COLLECTION</small>
                              <h2>Good things, gathered.</h2>
                              <p>A simple edit of pieces we think you’ll love.</p>
                            </div>
                            <div className='amf-starter-grid'>
                              {demoProducts.map((product, n) => (
                                <article
                                  key={product.name}
                                  onClick={() => {
                                    setActiveProduct(n);
                                    setProductQuantity(1);
                                    setGalleryIndex(n);
                                    setSelectedOption(optionLabels[2] ?? optionLabels[0]);
                                  }}
                                >
                                  <div>
                                    <img src={atelierImageUrl(product.image, 650)} alt={product.name} />
                                    <button
                                      type='button'
                                      className={wishlist.includes(n) ? 'saved' : ''}
                                      onClick={e => {
                                        e.stopPropagation();
                                        setWishlist(items =>
                                          items.includes(n) ? items.filter(x => x !== n) : [...items, n]
                                        );
                                      }}
                                    >
                                      <Heart size={16} fill={wishlist.includes(n) ? 'currentColor' : 'none'} />
                                    </button>
                                  </div>
                                  <small>{product.tag}</small>
                                  <strong>{product.name}</strong>
                                  <span>{product.price}</span>
                                  <button
                                    type='button'
                                    className='amf-card-buy'
                                    onClick={e => {
                                      e.stopPropagation();
                                      setCartCount(v => v + 1);
                                    }}
                                  >
                                    ADD TO BAG <Plus size={13} />
                                  </button>
                                </article>
                              ))}
                            </div>
                          </section>
                        </>
                      ) : plan === 'Business' ? (
                        <>
                          <nav className='amf-business-store-nav'>
                            <button
                              type='button'
                              className='amf-store-menu-trigger'
                              onClick={() => setMobileNav(v => !v)}
                            >
                              <Menu size={19} />
                              <span>MENU</span>
                            </button>
                            <div className='amf-business-wordmark'>
                              {brand}
                              <small>EST. 2026</small>
                            </div>
                            <div className='amf-business-nav-actions'>
                              <button
                                type='button'
                                aria-label='Wishlist'
                                onClick={() =>
                                  document.getElementById('customer-products')?.scrollIntoView({ behavior: 'smooth' })
                                }
                              >
                                <Heart size={17} />
                                <span>{wishlist.length}</span>
                              </button>
                              <button
                                type='button'
                                className='amf-store-bag-trigger'
                                onClick={() => setCartOpen(true)}
                              >
                                <ShoppingBag size={17} />
                                <span>BAG ({cartCount})</span>
                              </button>
                            </div>
                          </nav>
                          <section className='amf-business-hero amf-storefront-hero'>
                            <div className='amf-storefront-hero-media' aria-hidden='true'>
                              {demoProducts.map((product, index) => (
                                <div className='amf-storefront-hero-slide' key={product.name}>
                                  <img
                                    src={atelierImageUrl(product.image, 1600)}
                                    alt=''
                                    loading={index === 0 ? 'eager' : 'lazy'}
                                  />
                                </div>
                              ))}
                            </div>
                            <div className='amf-business-hero-copy amf-storefront-hero-copy'>
                              <h2>{industryContent.heading}</h2>
                              <p>
                                {isBooking
                                  ? 'Explore considered services and reserve an experience shaped around you.'
                                  : 'Explore the collection — thoughtfully selected, beautifully presented and made to be discovered.'}
                              </p>
                              <button
                                type='button'
                                onClick={() =>
                                  document.getElementById('customer-products')?.scrollIntoView({ behavior: 'smooth' })
                                }
                              >
                                {isBooking ? 'EXPLORE SERVICES' : 'SHOP THE COLLECTION'}{' '}
                                <ArrowUpRight size={15} />
                              </button>
                              <span>THE {plan.toUpperCase()} EXPERIENCE</span>
                            </div>
                          </section>
                          <section className='amf-business-catalogue' id='customer-products'>
                            <div className='amf-business-catalogue-head'>
                              <div>
                                <small>THE COLLECTION</small>
                                <h2>Shop the edit</h2>
                              </div>
                              <span>0{demoProducts.length} PIECES</span>
                            </div>
                            <div className='amf-business-grid'>
                              {demoProducts.map((product, n) => (
                                <article
                                  key={product.name}
                                  onClick={() => {
                                    setActiveProduct(n);
                                    setProductQuantity(1);
                                    setGalleryIndex(n);
                                    setSelectedOption(optionLabels[2] ?? optionLabels[0]);
                                  }}
                                >
                                  <div className='amf-business-card-image'>
                                    <img src={atelierImageUrl(product.image, 800)} alt={product.name} />
                                    <button
                                      type='button'
                                      onClick={e => {
                                        e.stopPropagation();
                                        setWishlist(items =>
                                          items.includes(n) ? items.filter(x => x !== n) : [...items, n]
                                        );
                                      }}
                                    >
                                      <Heart size={17} fill={wishlist.includes(n) ? 'currentColor' : 'none'} />
                                    </button>
                                  </div>
                                  <small>{product.tag}</small>
                                  <div>
                                    <strong>{product.name}</strong>
                                    <b>{product.price}</b>
                                  </div>
                                  <button
                                    type='button'
                                    className='amf-card-buy'
                                    onClick={e => {
                                      e.stopPropagation();
                                      setCartCount(v => v + 1);
                                    }}
                                  >
                                    VIEW PIECE <ArrowUpRight size={14} />
                                  </button>
                                </article>
                              ))}
                            </div>
                          </section>
                        </>
                      ) : (
                        <>
                          <nav className='amf-pro-store-nav'>
                            <button
                              type='button'
                              className='amf-store-menu-trigger'
                              onClick={() => setMobileNav(v => !v)}
                            >
                              <Menu size={19} />
                              <span>MENU</span>
                            </button>
                            <div>
                              <small>THE HOUSE OF</small>
                              <strong>{brand}</strong>
                            </div>
                            <button
                              type='button'
                              className='amf-store-bag-trigger'
                              onClick={() => setCartOpen(true)}
                            >
                              <span>BAG ({cartCount})</span>
                              <ShoppingBag size={17} />
                            </button>
                          </nav>
                          <section className='amf-pro-hero amf-storefront-hero'>
                            <div className='amf-storefront-hero-media' aria-hidden='true'>
                              {demoProducts.map((product, index) => (
                                <div className='amf-storefront-hero-slide' key={product.name}>
                                  <img
                                    src={atelierImageUrl(product.image, 1600)}
                                    alt=''
                                    loading={index === 0 ? 'eager' : 'lazy'}
                                  />
                                </div>
                              ))}
                            </div>
                            <div className='amf-pro-hero-copy amf-storefront-hero-copy'>
                              <h2>{title}</h2>
                              <p>
                                {isBooking
                                  ? 'Discover considered services and reserve your next experience.'
                                  : 'A distinctive collection, thoughtfully chosen and made to leave a lasting impression.'}
                              </p>
                              <button
                                type='button'
                                onClick={() =>
                                  document.getElementById('customer-products')?.scrollIntoView({ behavior: 'smooth' })
                                }
                              >
                                {isBooking ? 'EXPLORE SERVICES' : 'SHOP THE COLLECTION'}{' '}
                                <ArrowRight size={15} />
                              </button>
                              <span>THE SIGNATURE EDIT / {selected.name.toUpperCase()}</span>
                            </div>
                          </section>
                          <section className='amf-pro-catalogue' id='customer-products'>
                            <div>
                              <small>THE COLLECTION</small>
                              <h2>Signature pieces</h2>
                            </div>
                            <div className='amf-pro-grid'>
                              {demoProducts.map((product, n) => (
                                <article
                                  key={product.name}
                                  onClick={() => {
                                    setActiveProduct(n);
                                    setProductQuantity(1);
                                    setGalleryIndex(n);
                                    setSelectedOption(optionLabels[2] ?? optionLabels[0]);
                                  }}
                                >
                                  <div>
                                    <img src={atelierImageUrl(product.image, 1000)} alt={product.name} />
                                    <button
                                      type='button'
                                      onClick={e => {
                                        e.stopPropagation();
                                        setWishlist(items =>
                                          items.includes(n) ? items.filter(x => x !== n) : [...items, n]
                                        );
                                      }}
                                    >
                                      <Heart size={17} fill={wishlist.includes(n) ? 'currentColor' : 'none'} />
                                    </button>
                                    <span>
                                      0{n + 1} / 0{demoProducts.length}
                                    </span>
                                  </div>
                                  <small>{product.tag}</small>
                                  <h3>{product.name}</h3>
                                  <strong>{product.price}</strong>
                                  <button
                                    type='button'
                                    className='amf-card-buy'
                                    onClick={e => {
                                      e.stopPropagation();
                                      setCartCount(v => v + 1);
                                    }}
                                  >
                                    DISCOVER PIECE <ArrowUpRight size={14} />
                                  </button>
                                </article>
                              ))}
                            </div>
                          </section>
                        </>
                      )}

                      {shareNotice && (
                        <p className='share-feedback customer-share-feedback' role='status'>
                          {shareNotice}
                        </p>
                      )}

                      <section className='store-newsletter-section'>
                        <div className='store-newsletter-copy'>
                          <small>LETTERS FROM {brand}</small>
                          <h2>
                            A little note,
                            <br />
                            <em>now and then.</em>
                          </h2>
                        </div>
                        {newsletterDone ? (
                          <div className='store-newsletter-success'>
                            <Check size={24} />
                            <strong>You’re on the list.</strong>
                            <span>Preview subscription complete.</span>
                          </div>
                        ) : (
                          <form className='store-newsletter-form' onSubmit={submitNewsletter}>
                            <label htmlFor='store-newsletter-email-main'>Your email address</label>
                            <div>
                              <input
                                id='store-newsletter-email-main'
                                type='email'
                                value={newsletter}
                                onChange={e => setNewsletter(e.target.value)}
                                placeholder='you@example.com'
                                required
                              />
                              <button type='submit'>
                                SUBSCRIBE <ArrowRight size={15} />
                              </button>
                            </div>
                          </form>
                        )}
                      </section>

                      <footer className='customer-footer'>
                        <strong>{brand}</strong>
                        <div className='store-contact-links'>
                          <a href='#customer-products'>
                            <Mail size={17} />
                            <span>Email</span>
                          </a>
                          <a href='#customer-products'>
                            <MessageCircle size={17} />
                            <span>WhatsApp</span>
                          </a>
                          <a href='#customer-products'>
                            <Send size={17} />
                            <span>Telegram</span>
                          </a>
                          <a href='#customer-products'>
                            <Music2 size={17} />
                            <span>TikTok</span>
                          </a>
                        </div>
                        <span className='powered-by-amf'>
                          Powered by <b>AMF</b>
                        </span>
                      </footer>
                    </>
                  )}
                </div>
              ))}

            {cartOpen && (
              <div className={`atelier-checkout-panel amf-bag-${plan.toLowerCase()}`}>
                <div className='amf-bag-starter-head'>
                  <button type='button' onClick={() => setCartOpen(false)}>
                    <X size={18} />
                  </button>
                  <small>YOUR SELECTION</small>
                  <h2>
                    Shopping bag <span>({cartCount})</span>
                  </h2>
                </div>
                <div className='amf-bag-starter-item'>
                  <img src={atelierImageUrl(selected.image, 320)} alt={selected.name} />
                  <div>
                    <small>{selected.name.toUpperCase()}</small>
                    <strong>{demoProducts[0].name}</strong>
                    <b>{demoProducts[0].price}</b>
                    <div>
                      <button type='button' onClick={() => setCartCount(v => Math.max(0, v - 1))}>
                        −
                      </button>
                      {Math.max(1, cartCount)}
                      <button type='button' onClick={() => setCartCount(v => v + 1)}>
                        +
                      </button>
                    </div>
                  </div>
                </div>
                <button
                  type='button'
                  className='amf-bag-cta'
                  onClick={() => {
                    setCartOpen(false);
                    setCheckoutOpen(true);
                  }}
                >
                  CONTINUE TO CHECKOUT <ArrowRight size={15} />
                </button>
                <p className='demo-disclaimer'>Frontend design preview only.</p>
              </div>
            )}

            {checkoutOpen && (
              <div className='atelier-checkout-panel'>
                <div className='checkout-title'>
                  <div>
                    <small>SECURE CUSTOMER JOURNEY · PREVIEW</small>
                    <h2>{isBooking ? 'Complete your booking' : 'Delivery & payment'}</h2>
                  </div>
                  <button
                    type='button'
                    className='atelier-icon'
                    onClick={() => setCheckoutOpen(false)}
                  >
                    <X size={19} />
                  </button>
                </div>
                {orderSent ? (
                  <div className='checkout-confirm'>
                    <div className='order-success-mark'>
                      <Check size={30} />
                    </div>
                    <h3>Preview complete.</h3>
                    <button
                      type='button'
                      className='atelier-primary'
                      onClick={() => {
                        setOrderSent(false);
                        setCheckoutOpen(false);
                        setCartOpen(false);
                        setCartCount(0);
                      }}
                    >
                      Continue exploring
                    </button>
                  </div>
                ) : (
                  <form className='atelier-order-form' onSubmit={submitOrder}>
                    <div className='checkout-summary'>
                      <span>
                        {selected.name} · {plan} plan
                      </span>
                      <strong>{demoProducts[0].price}</strong>
                    </div>
                    <div className='checkout-fields'>
                      <label>
                        Full name
                        <input required placeholder='Your full name' />
                      </label>
                      <label>
                        Email address
                        <input type='email' required placeholder='you@example.com' />
                      </label>
                      <label>
                        Phone number
                        <input type='tel' required placeholder='+234' />
                      </label>
                      {isBooking && (
                        <>
                          <label>
                            Preferred date
                            <input
                              type='date'
                              value={previewBookingDate}
                              min={new Date().toISOString().slice(0, 10)}
                              onChange={e => setPreviewBookingDate(e.target.value)}
                            />
                          </label>
                          <label>
                            Available time slot
                            <select
                              value={previewBookingTime}
                              onChange={e => setPreviewBookingTime(e.target.value)}
                            >
                              {previewSlots.map(s => (
                                <option key={s.value} value={s.value}>{s.label}</option>
                              ))}
                            </select>
                          </label>
                        </>
                      )}
                    </div>
                    <div className='checkout-payment'>
                      <strong>
                        <CreditCard size={16} /> Payment method
                      </strong>
                      <div>
                        {['Flutterwave', 'Paystack', 'Bank transfer', 'Cash on delivery'].map(m => (
                          <button
                            type='button'
                            key={m}
                            className={payment === m ? 'selected' : ''}
                            onClick={() => setPayment(m)}
                          >
                            {payment === m && <Check size={13} />} {m}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button className='atelier-primary checkout-submit' type='submit'>
                      Complete preview <ArrowRight size={15} />
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
