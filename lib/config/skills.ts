/** Skill verticals → category landing pages. Sub-skills become worker tags + search facets. */

export interface SubSkill {
  slug: string;
  name: string;
}

export interface Vertical {
  slug: string;
  name: string;
  /** Unique, human, non-AI-filler description for the category page (SEO). */
  description: string;
  subSkills: SubSkill[];
}

export const VERTICALS: Vertical[] = [
  {
    slug: "virtual-assistant",
    name: "Virtual Assistants",
    description:
      "Experienced Pakistani virtual assistants for inbox and calendar management, data entry, research, travel booking, and day-to-day operational support across time zones.",
    subSkills: [
      { slug: "inbox-management", name: "Inbox Management" },
      { slug: "calendar-scheduling", name: "Calendar & Scheduling" },
      { slug: "data-entry", name: "Data Entry" },
      { slug: "research", name: "Web Research" },
      { slug: "travel-coordination", name: "Travel Coordination" },
    ],
  },
  {
    slug: "ecommerce-ops",
    name: "E-commerce Operations",
    description:
      "Store operators who manage Shopify and Amazon listings, order fulfilment, inventory, product research, and marketplace support for growing e-commerce brands.",
    subSkills: [
      { slug: "shopify", name: "Shopify" },
      { slug: "amazon-fba", name: "Amazon FBA" },
      { slug: "product-listing", name: "Product Listing" },
      { slug: "order-fulfillment", name: "Order Fulfilment" },
      { slug: "inventory-management", name: "Inventory Management" },
    ],
  },
  {
    slug: "bookkeeping",
    name: "Bookkeeping & Finance",
    description:
      "Bookkeepers fluent in QuickBooks and Xero for reconciliations, accounts payable/receivable, invoicing, payroll support, and monthly financial reporting.",
    subSkills: [
      { slug: "quickbooks", name: "QuickBooks" },
      { slug: "xero", name: "Xero" },
      { slug: "reconciliation", name: "Reconciliation" },
      { slug: "accounts-payable", name: "Accounts Payable" },
      { slug: "payroll", name: "Payroll Support" },
    ],
  },
  {
    slug: "customer-support",
    name: "Customer Support",
    description:
      "Support agents with strong written and spoken English for email, live chat, and phone support on Zendesk, Intercom, and Freshdesk — including technical and e-commerce queues.",
    subSkills: [
      { slug: "email-support", name: "Email Support" },
      { slug: "live-chat", name: "Live Chat" },
      { slug: "phone-support", name: "Phone Support" },
      { slug: "zendesk", name: "Zendesk" },
      { slug: "technical-support", name: "Technical Support" },
    ],
  },
  {
    slug: "development",
    name: "Development",
    description:
      "Software engineers building and maintaining web and mobile apps in React, Node, Laravel, and Python, plus WordPress and no-code builds for startups and agencies.",
    subSkills: [
      { slug: "react", name: "React" },
      { slug: "nodejs", name: "Node.js" },
      { slug: "laravel-php", name: "Laravel / PHP" },
      { slug: "python", name: "Python" },
      { slug: "wordpress", name: "WordPress" },
    ],
  },
  {
    slug: "design",
    name: "Design",
    description:
      "Designers producing brand identity, social creative, UI/UX, and video edits in Figma, Adobe, and Canva for founders and marketing teams.",
    subSkills: [
      { slug: "graphic-design", name: "Graphic Design" },
      { slug: "ui-ux", name: "UI/UX" },
      { slug: "figma", name: "Figma" },
      { slug: "video-editing", name: "Video Editing" },
      { slug: "brand-identity", name: "Brand Identity" },
    ],
  },
];

export const VERTICAL_SLUGS = VERTICALS.map((v) => v.slug);

export function vertical(slug: string): Vertical | undefined {
  return VERTICALS.find((v) => v.slug === slug);
}

/** All sub-skills flattened (for seeding the skills table + search facets). */
export const ALL_SUBSKILLS: (SubSkill & { verticalSlug: string })[] = VERTICALS.flatMap((v) =>
  v.subSkills.map((s) => ({ ...s, verticalSlug: v.slug })),
);

/** Category page must have at least this many indexable workers or it gets noindex (thin-content). */
export const CATEGORY_MIN_WORKERS_FOR_INDEX = 5;

export const ENGLISH_LEVELS = ["basic", "conversational", "fluent", "native"] as const;
export type EnglishLevel = (typeof ENGLISH_LEVELS)[number];

export const PK_CITIES = [
  "Karachi",
  "Lahore",
  "Islamabad",
  "Rawalpindi",
  "Faisalabad",
  "Multan",
  "Peshawar",
  "Quetta",
  "Sialkot",
  "Hyderabad",
] as const;
