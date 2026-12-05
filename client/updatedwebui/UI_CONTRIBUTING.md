# AARVETHU — Public UI Design and Handoff Guide

Read alongside root AGENTS.md. This guide preserves the approved visual direction; it is not a backend, business-policy or deployment specification.

## 1. Reference pages and legacy reconciliation

The uploaded legacy AGENTS.md describes a larger Next.js/Go/mobile project with historical database migrations and superseded visual rules. Retain shared mutation paths, role boundaries, server-owned facts, consent, verification and secret safety. Do not copy obsolete framework paths, pixel-identical HTML demands, all-Lumina public styling or development bypasses into this checkout.

| Reference | What to study |
|---|---|
| src/views/partner/page.tsx | Editorial hierarchy, partner tracks, registration composition |
| src/views/partner/founding100/page.tsx | Campaign headline, campus cover, unframed process, disclosure and checklist |
| src/views/about/page.tsx | Audience-specific content and illustrated features |
| src/views/how-it-works/page.tsx | Journey hierarchy and step illustrations |
| src/components/editorial/kit.tsx | Shared public composition primitives |
| src/components/legal-doc-page.tsx | Server-served versioned document presentation |
| src/components/partner-registration-form.tsx | Existing registration, consent and inline email proof |

References guide consistency, not permission to duplicate mutations or copy legacy hardcoded styles.

## 2. Audience and hierarchy

Student-friendly, crisp, credible and recognizable; playful detail with institutional restraint.

- Make the actual page subject obvious immediately: college discovery, partnership, guidance or a document.
- One primary conversion per view; quieter secondary actions use neutral/ghost treatments.
- Clear title, concise lead, useful operational details. Avoid equally bold/colorful everything.
- Show truthful disclosures close to the relevant action. Never invent urgency, deadlines, counts, testimonials or guarantees.
- No visible copy describing design choices, application features or how the interface works.

## 3. Semantic palette and typography

Read tailwind.config.ts, src/styles.css and scoped tokens first. The imported config owns ed.* colors; global CSS owns reusable effects and illustration variables. User-chosen design values remain in project memory; code uses semantic roles.

| Role | Existing class vocabulary | Purpose |
|---|---|---|
| Canvas | bg-ed-cream | Cream public background, never plain white |
| Individual surface | bg-ed-paper | White cards/forms on cream |
| Hierarchy | text-ed-ink / text-ed-body / text-ed-soft | Title / body / secondary |
| Trust | text-ed-blue / bg-ed-sky | Links, selected state, selective emphasis |
| Conversion | Primary EdButton | Orange for the main action, not every control |
| Verification | bg-ed-mint / text-ed-mint-ink | Genuine verified/private/safe signals |
| Supporting emphasis | bg-ed-butter / bg-ed-peach | Small tiles, highlights and disclosure bands |
| Separation | border-ed-line | Quiet structural dividers |

No raw color literals, bg-white/text-white, arbitrary color utilities or inline visual palettes in new page code. Add missing semantic roles centrally. Existing hardcoded styles are not an example to copy. Lumina variables use HSL channels; illustration variables are full colors. Do not silently change formats or migrate the palette during a page request.

Public headings use Bricolage Grotesque via font-display; body uses the existing Inter stack. Fonts load in root head links, never remote CSS imports/next/font. No serif replacement, negative spacing or viewport-scaled fonts. Use explicit responsive type steps, readable line lengths and comfortable leading. Let long headings wrap instead of clipping.

## 4. Layout recipes

### Shared pieces
- EdPage: public canvas/text scope.
- EdContainer: existing PAGE_CONTAINER width/gutters (currently maximum 1536px).
- EdSection: full-width section/band and optional title/lead/anchor.
- Eyebrow: short contextual label, never the only signal of the page subject.
- EdButton: primary, secondary and ghost actions.
- EdFeatureGrid: independent repeated items, not another panel to wrap in a card.

Extend the kit for reusable patterns, not one-off decoration. Private consoles keep their separate Lumina/role-shell conventions.

### Opening
Show the page subject and relevant artwork immediately. Keep primary content unframed, not inside a floating card. For a cover image, leave readable negative space behind text. On phones reframe/stack artwork so key objects remain visible and text does not collide. Leave a hint of the next section in the first viewport where feasible. Preserve shared navigation/footer and sticky-header clearance.

### Process/features
Use stable numbered columns or rows for ordered steps, with consistent icon/type dimensions. Cards suit independent repeated features. Prefer dividers and selective sky/mint/butter accents over many saturated tiles. Sections are full-width bands or unframed layouts, never nested decorative cards.

### Content-led platform pages
The public platform refresh uses distinct information structures instead of repeating EdHero → feature cards → trust panel. About owns audience-switching capability rows; How It Works owns an anchored admissions rail and action/response sections; Partner owns track-specific details linked to the existing forms; Founding 100+ distinguishes standard registration from confirmed campaign status; Guides owns practical discussion topics and request/privacy/credit disclosures; FAQs owns search and divider-led answers. Guide registration stays a focused account form. Signed-out college profiles use actual college media and factual rows, never representative photos or an invented “Popular” course label.

Use EdHeading, EdDefinitions and EdClosing from the existing kit with the opt-in `public-content` scope. Keep sentences concise and concrete, with essential qualifications near the relevant action. More content means useful detail and hierarchy, not longer emotional persuasion. Do not add fake product screenshots, statistics, plan tiers or decorative controls. Home, login, legal/support and authenticated workspaces retain their approved compositions.

### Registration
Wrap the shared form with a clear heading and relevant checklist. Do not add an outer decorative card around its own section cards. Preserve every field, inline email proof, consent, pending/error state and redirect. Campaign disclosures remain readable without resembling emergency alerts. Do not invent discounts or automatic founding acceptance.

### Legal/support
Preserve title/version/state handling, rich-text sanitization and server-provided facts. Use comfortable reading rhythm and genuine headings. Never replace missing legal text or company facts with invented copy; published versions are not edited through a visual task.

### Geometry/motion
Reuse radii owned by existing primitives; no global corner-scale changes during a page request. Keep new small tiles restrained. Labels/icons/hover states must not resize controls. Animations and scrolling respect prefers-reduced-motion. Avoid purple gradients, glow orbs, excessive glass, atmospheric darkness and arbitrary floating panels.

## 5. Artwork, icons and controls

Images should show the actual subject: recognizable students, colleges or partner objects—not blurred stock atmosphere. Reuse on-brand art where appropriate; generated art uses project src/assets imports. Uploaded media follows the asset flow; reference-only uploads are not embedded. Provide intrinsic dimensions, meaningful alt text, eager hero/lazy supporting loading and stable framing. Check image loading/cropping at phone and desktop sizes.

Public artwork uses clearly illustrated editorial scenes: simplified expressive faces, deliberate ink contours, flat shapes and restrained texture. Topic-specific metaphors support student agency, calm exploration and trust; avoid realistic AI people, glossy plastic rendering, floating icon clutter and embedded promotional text. This artwork preference includes landing, login and legal/support images without changing their approved layouts. Real institutional logos, college photographs and server-managed uploads remain real media, never replaced by representative illustrations.

Public I icons use context-aware dimensional SVGs. Extend shared motifs and --pi-* tokens rather than a per-page icon system. Larger decorative objects must not change tool dimensions. Arrows/menu/search/close/plus retain familiar meanings. Provider/social brand marks stay accurate. Decorative icons do not duplicate accessible labels; icon-only actions need names and unfamiliar tools need tooltips.

Use existing EdButton, Btn, fields, selectors, checkboxes and feedback. Keep keyboard access, visible focus, labels and stable hit areas. Do not communicate status or selection through color alone.

## 6. Server and interaction guardrails

A UI task never changes hook payloads, validation, permissions, role gates, email-proof purposes, consent or redirects. Existing category precedence, partner rails and legal/company data stay server-driven. Missing configuration is a blocker, not permission for fake production data. Do not import archived Node handlers or add a backend to finish a visual request.

The legacy guide includes server/mobile history, mock-payment and OTP exceptions, migration runbooks and deployment settings. Those are not verified settings in this checkout or authorization to recreate insecure bypasses. Consult the external project only for separately requested server work. Never put secrets in code or create extra environment files on initiative.

## 7. Search and publication

Leaf route wrappers own page-specific head metadata. Title is inside meta; canonical/OG URLs identify the page itself. Root never owns a canonical or page share image. Keywords support natural truthful wording, not repetitions or guaranteed rankings. Dynamic college names require real data.

No public domain is currently recorded: retain relative page URLs and defer new sitemap setup. Share-image tags require a valid absolute HTTPS rendition of the image shown on that page; otherwise omit them. Lastmod uses authoritative page-specific content timestamps, never build/current time. Respect existing private noindex decisions without confusing them with access control. Live metadata changes require publication.

## 8. Verification and handoff

Every change, including documentation, adds a newest-first CHANGELOG.md entry:

```text
Date / entry title
User asked: requested result
Files: file -> what changed -> why
Preserved: behavior/scope boundaries
Verified: checks actually performed
Blocked: unavailable configuration/service, if any
```

Before completion:
- Read affected source, shared primitives and relevant project memory.
- Confirm correct view/route ownership and no duplicate mutation/router.
- Check cream canvas, semantic colors, hierarchy and stable controls.
- Inspect desktop/phone screenshots for text fit, overlap, overflow and image crop.
- Exercise the main action and relevant selectors/consent/error states.
- Review latest available build/runtime signals; run targeted tests for changed logic.
- Distinguish signed-out rendering from successful API/auth/email/payment checks.
- Keep temporary browser scripts in /tmp/browser/; do not restore the retired legacy E2E suite.
- Update CHANGELOG.md and relevant roadmap tasks; structural decisions belong in AGENTS.md, user design preferences in project memory.

Documentation-only changes require content/reference checks, not invented claims of new application testing.
