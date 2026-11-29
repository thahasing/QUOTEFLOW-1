# SignOff

**From meeting notes to a signed deal in 5 minutes.**

Paste call notes into Claude and say "make a SignOff proposal". Claude writes it with priced line items and sends it to SignOff over MCP. You review and edit it in the dashboard, then send the client one link. The client reads it, then **approves with a typed signature** or **requests changes**. Claude reads the change request, revises the proposal, and the client signs v2. Signed proposals are locked, with an audit trail.

**No AI inside the app.** There are no OpenAI or Anthropic SDKs or keys. The customer's own Claude plan does all the writing. SignOff stores, hosts, calculates, tracks and collects signatures.

## Try it (reviewers)
- **Live app:** `https://<your-app>.vercel.app` → "Start free" (instant private workspace, no signup) or "Try the demo"
- **MCP URL:** shown at the top of your dashboard ("Copy MCP URL")
  - Personal workspace: `https://<your-app>.vercel.app/api/w/<workspace-key>/mcp`
  - Shared demo workspace: `https://<your-app>.vercel.app/api/mcp`

### Connect to Claude
1. Claude (web or desktop) → **Settings → Connectors → Add custom connector**
2. Name: `SignOff` · URL: your MCP URL → **Add**
3. In a new chat, make sure SignOff is enabled in the tools menu, then try:

> Notes from my call with Bloom Café: they want an Instagram retainer, 12 reels and 16 posts a month plus daily community management, 3 months, around ₹50k/month + GST, billed monthly. Create a SignOff proposal.

4. Open the client link, click **Request changes** and type something like "Can we do 8 reels and get it under ₹45k?"
5. Back in Claude: *"Check my client feedback and revise the proposal."* Then refresh the client link: you'll see v2 with an "Updated based on your feedback" banner. Sign it.

## MCP tools
| Tool | What it does |
|---|---|
| `create_proposal` | New proposal with line items, currency, tax %, payment terms and validity. Returns dashboard and client links |
| `list_proposals` | Status, totals, client views and open change requests |
| `get_proposal` | Full content, totals and feedback history |
| `list_client_feedback` | Open change requests from clients |
| `update_proposal` | Revises an unsigned proposal (only changed fields), bumps the version, resolves feedback. Signed ones are locked |

## Features
- **Instant workspaces:** each user gets a private dashboard and their own MCP URL (secret key). No passwords, and the dashboard link works across devices
- **Live dashboard:** proposals created or revised from Claude appear within about 4 seconds, with pop-up alerts when a client opens, comments or signs. Deal tracker (created, opened, changes, signed), pipeline, signed value and win rate
- **Line-item editor:** totals and GST are calculated by the app, not the AI, so the numbers are always correct
- **Client deal room:** no login, mobile-friendly, version badge, "Download PDF" (print-optimized)
- **Change requests → revision loop:** feedback goes to Claude, then v2, then sign
- **View tracking:** view count and last opened (owner previews aren't counted)
- **E-signature audit trail:** name, timestamp, IP, user agent, signed version. Signed proposals are locked
- **Safe concurrent edits:** the dashboard saves only the fields you changed, so a revision Claude makes at the same time isn't overwritten

## Stack
Next.js 15 (App Router) · Tailwind CSS v4 · Neon Postgres · `mcp-handler` (Streamable HTTP) · Vercel

```
app/
  page.tsx                       Landing page + "Start free"
  dashboard/page.tsx             Owner dashboard (cookie-scoped workspace)
  p/[slug]/page.tsx              Public client deal room
  w/[key]/route.ts               Magic dashboard link → sets workspace cookie
  demo/route.ts                  Opens the shared demo workspace
  api/[transport]/route.ts       MCP for the demo workspace      → /api/mcp
  api/w/[key]/[transport]/route.ts  MCP per workspace           → /api/w/<key>/mcp
  actions.ts                     Server actions (save, sign, request changes…)
lib/
  db.ts         Neon client; auto-creates tables on first request
  proposals.ts  All queries: versions, feedback, activity, signing
  mcp.ts        MCP tool definitions
  money.ts      Totals, tax, currency formatting
  workspaces.ts / session.ts / seed.ts
schema.sql      Reference schema (optional, the app creates it itself)
```

## Deploy (about 10 minutes)
1. Push this folder to a GitHub repo.
2. vercel.com → **Add New → Project →** import the repo → **Deploy**.
3. Project → **Storage → Create Database → Neon → Connect** (adds `DATABASE_URL`).
4. **Deployments → Redeploy.** Tables and demo data are created automatically on first visit.

Local dev: `npm install`, put `DATABASE_URL` in `.env.local`, then run `npm run dev`.

## Roadmap
Invoice and payment link on sign-off · email/WhatsApp view alerts · custom branding · OAuth for the MCP connector · templates from past winning proposals
