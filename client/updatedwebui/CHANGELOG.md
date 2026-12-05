# AARVETHU Web — Change History

A git-style log of every change: what was asked, which files changed, what changed and why.
Newest entry first. Every future change must add an entry here.

---

## 2026-10-15 · #11 · Legal and support page artwork reverted to previous images
**User asked:** In the legal and support pages also, revert the image back (as was done for the landing page).

| Files | What changed | Why |
|---|---|---|
| `src/assets/illustrations/legal.jpg` | Restored the earlier 1200×1008 artwork from project history (documents, shield, balance scale, clock) | The user prefers the previous legal-page image over the refreshed illustration |
| `src/assets/illustrations/support.jpg` | Restored the earlier 1200×1008 artwork from project history (support agent with headset) | The user prefers the previous contact/support image over the refreshed illustration |
| `roadmap.md`, `mem://design/public-artwork` | Recorded legal and support artwork as exceptions to the illustration direction | Future changes must not restyle these images without an explicit request |

**Preserved:** Layouts, headings, document index, version/effective badges, error and loading states, every route and CTA; legal content still comes from the server; official logos, college photographs and server-managed uploads untouched. No server or policy changes.

**Verification:** `/support-sla`, `/terms` and `/contact` render the restored 1200×1008 artwork with no horizontal overflow and no page errors at 1280px desktop. All other pages keep the refreshed editorial illustrations. External server still unavailable, so document bodies remain unverified against live data.

---

## 2026-10-15 · #10 · Landing page images reverted to previous artwork
**User asked:** Only on the landing page, revert the images back to normal (the artwork before the illustration refresh); keep the new illustration style everywhere else.

| Files | What changed | Why |
|---|---|---|
| `src/assets/illustrations/hero-student.jpg` | Restored the pre-restyle 1280×1152 hero artwork from project history | Landing hero returns to the image the user was familiar with |
| `src/views/landing-view.tsx` | Future-starts banner points back to `/images/future-starts.webp` (original alt text); removed the `future-starts.jpg` import; hero still uses `hero-student.jpg` | Restore the original text-bearing banner and hero without touching layout or actions |
| `src/components/landing-confusion-band.tsx` | Confusion band image points back to `/images/landingpage-confused.webp` at its intrinsic 2045×769; removed the `college-questions.jpg` import | Restore the original band artwork; copy, CTA and layout unchanged |
| `roadmap.md`, `mem://design/public-artwork` | Recorded the landing-page exception to the illustration direction | Future changes must not restyle landing imagery without an explicit request |

**Preserved:** All other pages keep the refreshed editorial illustrations; hero search, tabs, rails, Ask a Guide, partner rails and every route/CTA unchanged. No server or policy changes.

**Verification:** No remaining references to `future-starts.jpg` or `college-questions.jpg` in `src/`; hero file confirmed 1280×1152. Live visual check pending harness build signal; external server still unavailable, so admin-uploaded hero fallback behavior unchanged but unverified against live data.

---

## 2026-10-15 · #9 · Cohesive editorial illustration refresh
**User asked:** Replace AI-realistic imagery with purposeful illustration-style artwork across the public experience.

| Files | What changed | Why |
|---|---|---|
| `src/assets/illustrations/{hero-student,about,how-it-works,partner,founding100,guidance-discussion,faqs,legal,support}.jpg`, `src/assets/login-illustration.jpg` | Restyled existing artwork with simplified faces, ink contours, flat shapes and restrained texture | Create coherent human-centered illustration instead of synthetic realism |
| `src/assets/illustrations/college-questions.jpg`, `src/assets/illustrations/future-starts.jpg` | Reinterpreted the two legacy landing banners without embedded promotional text | Replace generic imagery with calm exploration and student-agency motifs |
| `src/components/landing-confusion-band.tsx`, `src/views/landing-view.tsx` | Imported new banner illustrations and updated intrinsic sizing/description | Serve new assets while preserving existing actions and composition |
| `AGENTS.md`, `UI_CONTRIBUTING.md`, `roadmap.md` | Recorded media boundaries, art direction and verification tasks | Keep future artwork changes consistent and separate from real uploaded media |

**Preserved:** Page layouts, content, all form/session/API behavior, official logos, real college photographs, partner rails and server-managed uploads. No policy or server changes.

**Verification:** Checked 12 public pages at 1280px desktop and 390px phone widths: all visible artwork decoded, no horizontal overflow or page exceptions. Reviewed artwork screenshots; entry-page art remains desktop-only as before. Guide enquiry opens and submit remains disabled without required proof. Every content route retains head metadata; latest harness build OK. FAQ artwork is refreshed in the asset library, not inserted into its existing search-led layout. Live uploads and successful form submissions remain unverified because the external server is unavailable.

---

## 2026-10-15 · #8 · Content-led public platform redesign
**User asked:** Replace generic AI-feeling public platform layouts with intelligent, enterprise-style content design and sharper descriptions; include public college profiles and guide registration, excluding home, login, legal/support and authenticated workspaces.

| Files | What changed | Why |
|---|---|---|
| `src/components/editorial/kit.tsx`, `src/styles.css` | Opt-in heading, definition-row and closing structures; accessible button options and scoped public-profile styling | Share content-led patterns without replacing existing landing/legal compositions |
| `src/views/about/page.tsx` | Brand-led opening, audience-switching capability rows, compact journey and transparency definitions | Replace repeated cards with scannable information; retain real aggregate counts |
| `src/views/how-it-works/page.tsx` | Stage anchors, unframed six-stage process and action/response details | Make the actual admissions journey easier to inspect |
| `src/views/partner/page.tsx` | Four-track selector, track-specific information and existing registration/interest forms | Distinguish college account creation from other partnership enquiries |
| `src/views/partner/founding100/page.tsx` | Program brief and registration-versus-founding-status definitions | Clarify campaign acceptance without inventing benefits or deadlines |
| `src/features/student/guides-public.tsx`, `src/assets/illustrations/guidance-discussion.jpg` | Concise guidance topics, request sequence, cost/privacy definitions and new consultant-discussion artwork | Replace lengthy emotional persuasion with useful context while reusing the enquiry dialog |
| `src/views/faqs/page.tsx` | Question-first search, divider-led answers and shorter product explanations | Preserve searchable, expandable answers and policy qualifications; correct the browsing description to reflect the existing Search gate |
| `src/views/guide-register/page.tsx` | Focused unframed registration layout | Preserve fields, email proof, consent, prefill and redirects |
| `src/components/college-profile/public-profile.tsx`, `src/views/colleges/[id]/college-profile-client.tsx` | Signed-out college masthead, actual supplied media, factual course/fee rows and existing tab actions | Improve the public profile without restyling authenticated college views or fabricating campus data |
| `src/routes/guides.tsx`, `src/routes/partner.founding100.tsx` | Descriptions aligned with guidance/campaign content | Avoid implying automatic verified/founding acceptance |
| `AGENTS.md`, `UI_CONTRIBUTING.md`, `roadmap.md` | Updated composition guidance and tracked verification blockers | Preserve the new direction for future contributors |

**References:** Inspected Univs partnership routes/reviewed onboarding and Collegewise audience-specific partnership sections. Applied information hierarchy only, not their claims or business categories.

**Preserved:** External-server logic, API safeguards, all form payloads/validation, email-proof purposes, consent, gates, permissions, credits and redirects. Shared navigation/footer, home, login, legal/support and authenticated workspaces are not redesigned. No Cloud backend, domain or sitemap was added.

**Verification:** Seven scoped pages rendered at desktop/390px phone sizes without page exceptions or horizontal overflow. About audience switching, process anchors, partner deep links/track selection, FAQ search/clear/expansion, the guide enquiry dialog, registration email prefill and disabled-without-proof states passed. All 33 content leaves retain required metadata; latest harness build OK. Ten Node email/website tests and five Vitest search-policy/routing tests passed. A temporary browser-only empty-data fixture verified all nine public college tabs and phone framing; no fixture was added to app data. Scoped public college tab navigation uses the explicit current profile path because the existing relative query navigation could leave the profile. Authenticated tab handling remains unchanged.

**Blocked:** The external API returns 503. Live populated college content, authenticated-profile regression and successful OTP/registration checks remain unverified; browser-only layout fixtures are not production verification.

---

## 2026-10-15 · #7 · Professional root AI contribution guide
**User asked:** Review the uploaded AGENTS.md and save comprehensive root guidance so future AI models preserve the current UI and codebase layout.

| File | Change | Why |
|---|---|---|
| AGENTS.md | Expand architecture, ownership, precedence, design, safety, search and verification rules; require the companion guide | Keep future edits consistent with the migrated codebase and approved redesign |
| UI_CONTRIBUTING.md | Add detailed palette roles, typography, page recipes, illustrations/icons, form guardrails and acceptance checks | Provide a professional handoff within the root instruction size limit |

**Legacy reconciliation:** Reviewed the full uploaded guide; retained applicable safeguards while explicitly superseding obsolete Next.js/pixel-fidelity/public-Lumina rules. External server/mobile history and development bypasses are not treated as supported runtime instructions here.

**Scope:** Documentation only; no application behavior, server policy, authentication setting or environment file changed.

---

## 2026-10-15 · #6 · Founding 100+ editorial refresh
**User asked:** Upgrade Founding 100+ like the partner page, with better color control and layout.

| File | Change | Why |
|---|---|---|
| `src/views/partner/founding100/page.tsx` | Replace legacy dark campaign header with cream editorial layout, blue brand headline, orange registration action, illustrated campus cover, three-step process, campaign disclosure band and registration checklist | Match the partner-page design system with clearer hierarchy and restrained color roles |
| `src/assets/illustrations/founding100.jpg` | New campus-and-representatives illustration with blue, mint and butter accents | Give the campaign a distinctive college-partnership visual |

**Preserved:** Shared registration form, email verification, validation, consent, external API calls and post-registration sign-in redirect are unchanged. Campaign placement is not presented as guaranteed; no invented discount, deadline or availability count.

---

## 2026-10-15 · #5 · Dimensional public icons + search foundations
**User asked:** Replace icons across unauthenticated pages with 3D-looking or illustrative SVGs; improve SEO for AARVETHU and relevant keywords.

| File | Change | Why |
|---|---|---|
| `src/components/editorial/icon-context.tsx`, `illustrative-icon.tsx` | NEW — public-only styling boundary and hand-drawn layered SVG objects (college, cap, document, shield, wallet, chat, search and more) | Crisp dimensional details with lightweight vectors instead of flat glyphs |
| `src/components/ui/icons.tsx`, `src/components/app-shell.tsx` | Shared icons choose the illustrated version within signed-out public pages and login/registration; small tools use layered strokes; social/provider logos unchanged | Cover shared page content without changing authenticated console icons or interaction behaviour |
| `src/lib/category-icons.tsx` | Context-aware illustrated taxonomy icons; existing server icon/color precedence retained | Category tiles adopt the style without changing catalog conditions |
| `src/styles.css` | Semantic illustration colors, bevel/highlight styling and decorative icon sizing | Consistent cream/blue/mint/butter palette and stable tool dimensions |
| `src/routes/*.tsx` (leaf pages) | Page-specific titles/descriptions, Open Graph type, Twitter card and self-referencing canonical/OG URLs; generic account descriptions replaced | Strengthen AARVETHU identity and truthful topic relevance without keyword stuffing |
| `src/lib/search-policy.ts`, `search-policy.test.ts` | Account-only search exclusion policy and concrete tests; public brand/college pages remain discoverable | Keep login-gated workspaces out of search results; this is not a replacement for authentication |
| `AGENTS.md`, `roadmap.md` | Document icon boundary and outstanding sitemap dependency | Preserve technical decisions and track unfinished work |

**Evidence:** SEO foundations review passed crawler rules, homepage metadata, favicon and social basics. Missing sitemap remains unresolved because no public domain exists. Semrush India estimates: `college admission` 14,800 searches/month, difficulty 57; `compare colleges` 320/month, difficulty 33. `aarvethu` has no reported data (unknown demand, not zero). Existing comparison tools are login-gated, so they are not presented as public SEO landing pages.

**Verified:** Public page renders, About audience switch, page titles/canonicals and five targeted tests. No page errors observed; latest build OK. `/verify-mobile` redirects signed-out visitors to login as before. Live legal/catalog content and college-specific SEO naming remain dependent on the external API, which is not configured. Sitemap/domain and search indexing require publishing; no server logic, access conditions or payment rules changed.

---

## 2026-10-15 · #4 · New login page illustration
**User asked:** Generate a new right-side image for the login page — the existing one feels crap.

| File | Change | Why |
|---|---|---|
| `src/assets/login-illustration.jpg` | NEW — 960×1280 flat editorial illustration: student on book stack with laptop and verified-checkmark phone, cream/ink/blue/orange/mint palette | Replaces the old stock-style webp with on-brand artwork matching the other page illustrations |
| `src/views/login/page.tsx` | Import switched to the new illustration | Point the login hero panel at the new image |
| `src/views/verify-mobile/page.tsx`, `src/views/guide-register/page.tsx` | Same import switch | Both reuse the same login panel image |
| `src/assets/login_image.webp` | DELETED | Superseded by the new illustration |

---

## 2026-10-15 · #3 · Editorial redesign of public pages + cream canvas
**User asked:** Redesign About, How it works, FAQs and Partner With Us (modern, sleek, minimal, crisp, student-friendly,
colour/human psychology); create a new landing hero image; make the landing more enterprise-crisp; switch white
background to cream; redesign legal & support pages (content still comes from the server) with illustrations;
start keeping a change-history file.

**Design direction:** cream canvas `#FBF8F1`, deep ink `#0F1B3D` text, brand blue `#0052CC` = trust,
orange `#FF6600` = the single conversion action per view, mint = verified/safe, soft butter/peach/sky tiles for rhythm.
Display font Bricolage Grotesque for headings (friendly, iconic), Inter for body.

| File | Change | Why |
|---|---|---|
| `tailwind.config.ts` | Added `ed.*` palette + `font-display` | Single source for the new editorial colours/typography |
| `src/styles.css` | Lumina background → cream; body bg → cream; added `.ed-card`, `.ed-lift`, `.ed-grain`, `.ed-underline`, `.ed-rise`, `.ed-float`, `.ed-prose` | Cream canvas for warmer, less glaring UX; shared card/motion/prose styles |
| `src/lib/tokens.ts` | `T.bg`, `T.sand`, `CANVAS_BG` → `#FBF8F1` | Inline-token surfaces follow the cream canvas |
| `src/routes/__root.tsx` | Loads Bricolage Grotesque with Inter | Display headings |
| `src/components/editorial/kit.tsx` | **New** — EdPage, EdHero, EdSection, EdFeatureGrid, EdTrustSlab, EdCta, EdButton, Eyebrow | Reusable layout kit so every public page shares one design language |
| `src/assets/illustrations/*.jpg` | **New** — hero-student, about, how-it-works, faqs, partner, legal, support | Custom illustrations in the brand palette |
| `src/views/landing-view.tsx` | Hero rebuilt as cream split layout (copy + search left, illustration right, floating verified chip, trust ticks); Founding banner → ink with orange glow | Crisper enterprise feel; admin-uploaded hero image still overrides the illustration |
| `src/views/about/page.tsx` | New layout: split hero, live stats strip (hidden until data loads), Students/Colleges toggle, numbered journey, dark trust slab, blue CTA | Same content, clearer hierarchy |
| `src/views/how-it-works/page.tsx` | Alternating timeline of six steps, two-column students vs colleges panels, trust slab, CTA | Steps read as a journey, not a grid |
| `src/views/faqs/page.tsx` | Hero with live answer search, sticky topic nav, grouped accordions, CTA | Faster to find an answer |
| `src/views/partner/page.tsx` | Hero, selectable track cards, benefits grid, form section with track switcher (form logic unchanged) | Clear choice → form path |
| `src/components/legal-doc-page.tsx` | Legal hero + illustration, sticky document nav, help card, prose-styled server content, related docs | Enterprise-style policy reader; content still served by API |
| `src/views/contact/page.tsx` | Hero with direct email/phone actions + SLA chip, Support vs Grievance cards, document links | Clear two-door support model |

No server logic, API calls or form behaviour were changed.

---

## 2026-10-15 · #2 · API pass-through fails gracefully
**User asked:** Fix 500 errors on `/api/*` calls.

| File | Change | Why |
|---|---|---|
| `src/routes/api/$.ts` | Returns 503 when `API_URL` is unset/self-pointing, 502 when the server is unreachable | Previously looped back into itself and timed out |

---

## 2026-10-15 · #1 · Imported web UI from Next.js zip
**User asked:** Replace the codebase with the uploaded web UI; keep server logic on the existing server.

| File | Change | Why |
|---|---|---|
| `src/views/**`, `src/components/**`, `src/features/**`, `src/hooks/**`, `src/lib/**` | Copied from upload | Original UI |
| `src/routes/*` | One route per page with titles/descriptions | TanStack routing |
| `src/compat/next-*` | Shims for next/link, next/navigation, next/image | Keep original code unchanged |
| `src/routes/api/$.ts` | Proxy `/api/*` → `API_URL` | Replaces Next.js rewrite |
| `legacy-next-server/` | Original email-OTP / Google handlers parked | Node-only, need porting |
