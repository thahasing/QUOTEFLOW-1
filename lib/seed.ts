import { query } from "./db";

export const SAMPLE_SLUG = "northwind-labs-brand-identity-sample";

type Seed = {
  slug: string;
  client_name: string;
  title: string;
  overview: string;
  deliverables: string;
  timeline: string;
  line_items: { description: string; quantity: number; unit_price: number }[];
  payment_terms: string;
  status: "Pending" | "Changes Requested" | "Approved";
  version: number;
  daysAgo: number;
  views: number;
  signed_by?: string;
  feedback?: { author: string; message: string };
};

const SEEDS: Seed[] = [
  {
    slug: SAMPLE_SLUG,
    client_name: "Northwind Labs",
    title: "Brand Identity Package",
    overview:
      "Northwind Labs is launching its first consumer product and needs a brand that feels premium but approachable. We'll create a complete identity system, from logo to launch-ready assets, so every touchpoint looks consistent from day one.",
    deliverables:
      "- Brand discovery workshop (2 hours)\n- Logo suite: primary, secondary and icon marks\n- Colour palette and typography system\n- **Brand guidelines** PDF (20+ pages)\n- Social media launch kit (12 templates)",
    timeline: "4 weeks: discovery in week 1, concepts in week 2, refinement and handover in weeks 3–4",
    line_items: [
      { description: "Brand discovery workshop", quantity: 1, unit_price: 15000 },
      { description: "Logo suite (3 concepts, 2 revision rounds)", quantity: 1, unit_price: 45000 },
      { description: "Brand guidelines document", quantity: 1, unit_price: 25000 },
      { description: "Social media templates", quantity: 12, unit_price: 1500 },
    ],
    payment_terms: "50% upfront, 50% on final handover. Net 7 days.",
    status: "Pending",
    version: 1,
    daysAgo: 1,
    views: 2,
  },
  {
    slug: "bloom-cafe-instagram-growth-retainer-demo",
    client_name: "Bloom Café",
    title: "Instagram Growth Retainer — Q1",
    overview:
      "Bloom Café wants to turn its Instagram into a steady source of weekend footfall. We'll run content, community and paid boosts for three months, with a monthly report on reach and walk-ins.",
    deliverables:
      "- 12 reels per month\n- 16 static posts per month\n- Community management (daily)\n- Monthly performance report",
    timeline: "3-month retainer starting the first Monday after sign-off",
    line_items: [
      { description: "Reels (per month)", quantity: 12, unit_price: 2500 },
      { description: "Static posts (per month)", quantity: 16, unit_price: 800 },
      { description: "Community management (per month)", quantity: 1, unit_price: 8000 },
    ],
    payment_terms: "Billed monthly in advance.",
    status: "Changes Requested",
    version: 1,
    daysAgo: 2,
    views: 4,
    feedback: {
      author: "Ananya Rao",
      message:
        "Looks great! Can we drop reels to 8 per month and bring the monthly total under ₹45,000?",
    },
  },
  {
    slug: "acme-corp-website-redesign-demo",
    client_name: "Acme Corp",
    title: "Website Redesign & Rebuild 2027",
    overview:
      "Acme's current site is slow and doesn't convert. We'll redesign and rebuild it on a modern stack focused on lead generation, with a CMS the marketing team can update without developers.",
    deliverables:
      "- New homepage design\n- 5 inner pages (About, Services, Pricing, Blog, Contact)\n- Mobile-first responsive build\n- CMS setup and training session\n- 2 rounds of revisions",
    timeline: "3 weeks: design in week 1, build in weeks 2–3",
    line_items: [
      { description: "UX & visual design", quantity: 1, unit_price: 25000 },
      { description: "Development (6 pages)", quantity: 6, unit_price: 5000 },
      { description: "CMS setup & training", quantity: 1, unit_price: 10000 },
    ],
    payment_terms: "50% upfront, 50% on launch.",
    status: "Approved",
    version: 2,
    daysAgo: 5,
    views: 6,
    signed_by: "Priya Sharma",
  },
];

export async function seedDemo(workspaceId: string) {
  for (const s of SEEDS) {
    const created = `now() - interval '${s.daysAgo} days'`;
    const rows = await query<{ id: string }>(
      `INSERT INTO proposals (workspace_id, slug, client_name, title, overview, deliverables, timeline,
         line_items, currency, tax_rate, payment_terms, valid_until, status, version, signed_by, signed_at,
         signed_ip, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,'INR',18,$9, now() + interval '14 days', $10, $11, $12,
         ${s.signed_by ? `now() - interval '${s.daysAgo - 1} days'` : "NULL"},
         ${s.signed_by ? "'103.21.58.12'" : "NULL"}, ${created}, ${created})
       ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [
        workspaceId,
        s.slug,
        s.client_name,
        s.title,
        s.overview,
        s.deliverables,
        s.timeline,
        JSON.stringify(s.line_items),
        s.payment_terms,
        s.status,
        s.version,
        s.signed_by ?? null,
      ]
    );
    const id = rows[0]?.id;
    if (!id) continue;
    await query(
      `INSERT INTO activity (proposal_id, type, actor, created_at) VALUES ($1,'created','Claude', ${created})`,
      [id]
    );
    for (let v = 0; v < s.views; v++) {
      await query(
        `INSERT INTO activity (proposal_id, type, actor, created_at)
         VALUES ($1,'viewed','Client', now() - interval '${s.daysAgo} days' + interval '${(v + 1) * 3} hours')`,
        [id]
      );
    }
    if (s.feedback) {
      await query(
        `INSERT INTO feedback (proposal_id, author, message, version, created_at)
         VALUES ($1,$2,$3,1, now() - interval '20 hours')`,
        [id, s.feedback.author, s.feedback.message]
      );
      await query(
        `INSERT INTO activity (proposal_id, type, actor, detail, created_at)
         VALUES ($1,'changes_requested',$2,$3, now() - interval '20 hours')`,
        [id, s.feedback.author, s.feedback.message.slice(0, 140)]
      );
    }
    if (s.signed_by) {
      await query(
        `INSERT INTO activity (proposal_id, type, actor, detail, created_at)
         VALUES ($1,'edited','You','v2: price', ${created} + interval '6 hours'),
                ($1,'approved',$2,'v2', now() - interval '${s.daysAgo - 1} days')`,
        [id, s.signed_by]
      );
    }
  }
}
