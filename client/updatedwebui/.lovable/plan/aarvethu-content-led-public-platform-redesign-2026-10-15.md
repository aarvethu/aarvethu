# AARVETHU — content-led public platform redesign

## Goal and scope
Redesign the public platform pages with distinct, enterprise-quality layouts, sharper descriptions and useful information—not the same illustrated opening followed by repeated cards.

Include **About, How It Works, product FAQs, Partner With Us, Founding 100+, public Guides, Guide Registration, and signed-out College Profiles**. Your scope answer includes college profiles and guide registration.

Leave **home/landing, login, legal documents, Contact/support pages, mobile verification, staff entry screens, and authenticated workspaces** unchanged. Preserve shared navigation/footer appearance so these excluded pages do not change indirectly.

## What the review confirmed
- About repeats feature grids, journey tiles and a trust panel; How It Works uses alternating timeline cards and another trust panel.
- Partner repeats track cards and benefit cards; Founding 100+ already has unframed process rows but can offer a stronger program-reading structure.
- Public Guides contains long emotional descriptions, nested panels and feature grids. Its signed-in student version is a separate experience and will remain intact.
- College Profiles already have tabs, gallery and application/save/compare actions. Guide Registration already has name, email verification and consent requirements.
- Product FAQs already have search, topic navigation and accessible expandable answers. Keep those useful controls rather than adding redundant ones.

## Design direction
**A student-friendly institutional publication, not a generic marketing template.** Keep the cream canvas, ink headings, selective trust blue, one main orange action and meaningful mint verification accents. Retain Bricolage Grotesque headings, Inter body and dimensional public icons.

- Give each page its own information hierarchy and composition.
- Replace repeated card grids with editorial rows, divider-led lists, process rails, definition tables, topic navigation and working selectors where they help the reader.
- Add substance by surfacing existing details—not by adding longer copy, decorative controls or invented services.
- Use recognizable campus/student artwork and actual product visuals only where they communicate something useful. Replace imagery selectively; do not generate another interchangeable illustration for every section.
- Shorten descriptions to a direct statement plus any essential qualification. Preserve important privacy, sponsorship, verification and payment disclosures; remove unsupported superlatives and broad competitor claims.

## Page-by-page layouts
| Page | Proposed composition | Useful controls/content |
|---|---|---|
| **About** | Brand-led editorial opening; student/college audience selector; substantial capability rows; compact admissions journey; transparent-practice definition table | Preserve audience switching and real aggregate counts. Explain what AARVETHU does without repetitive mission statements or unsupported social proof. |
| **How It Works** | Connected six-stage process rail with anchor navigation; unframed stage sections; concise student-action/platform-response rows | Show existing discovery, comparison, verification, application, tracking and enrolment concepts. Link to real destinations without changing their sign-in requirements. Do not fabricate populated application screens. |
| **Product FAQs** | Compact question-first opening; stronger search/topic hierarchy; divider-led expandable answers | Retain search and keyboard-accessible answers. Summarize product explanations while preserving policy qualifications and links to unchanged authoritative documents. |
| **Partner With Us** | Four-track selector tied to a single detail area; track-specific purpose and next-step rows; clear distinction between account registration and interest submission | Preserve `?type=` links, all four tracks, the shared college form and existing interest forms. Do not present college-only capabilities as benefits for every partner type. |
| **Founding 100+** | Program brief; registration-versus-founding-status definition table; milestone rail; preparation checklist beside the shared registration form | Keep the founding-status disclosure close to the action. No invented deadlines, remaining-place counters, special benefits or guaranteed acceptance. |
| **Public Guides** | Guidance-focused opening; practical discussion-topic rows; request-to-contact sequence; privacy/cost disclosure area; compact expandable questions | Keep the existing Ask a Guide dialog and signed-in dispatch. Replace lengthy emotional persuasion with concrete, concise descriptions; retain necessary credit/sandbox qualifications without inventing prices or guide statistics. |
| **Guide Registration** | Focused, unframed account-creation layout with concise context, clear field hierarchy and restrained supporting artwork | Keep name, email proof, consent links, loading/errors, prefilled email and login redirect exactly as they work now. Do not add fields or onboarding promises. |
| **Signed-out College Profiles** | College-first masthead with actual campus media; compact factual summary; existing tab navigation; scannable course/fee/admission rows; gallery and action area | Preserve supplied college data and all existing tabs/actions. Show unavailable information honestly; no invented ratings, fees, verification claims or campus photos. Keep the authenticated profile presentation unchanged. |

## Web references informing the layouts
- [Univs partnership page](https://univs.com/partners/) — inspected headings separate partnership routes, describe reviewed onboarding and set clear expectations. Apply that route clarity to AARVETHU’s **existing four tracks**, not the reference’s business categories.
- [Collegewise partnerships](https://collegewise.com/partnerships) — inspected sections distinguish corporate, school and nonprofit partnerships before presenting commitment, collaboration and comfort. Use the audience-specific editorial structure, not its copy or claims.

These references inform hierarchy and content organization; they are not templates to copy. Other researched sites restricted access, so their layouts will not be treated as verified evidence.

## Implementation sequence and technical details
1. Establish the new composition on **About**, then apply the distinct layouts page by page: How It Works → Partner → Founding 100+ → Guides → FAQs → Guide Registration → public College Profiles.
2. Extend the existing editorial kit with small reusable structural patterns. Keep `src/views/**` page ownership, thin TanStack route wrappers and role-owned feature modules.
3. Scope new styles so home, login, legal/support and authenticated surfaces retain their current appearance. Preserve the existing Tailwind configuration bridge and semantic token formats.
4. Reuse current hooks, dialogs and forms. No external-server, API, pricing, permission, validation, consent, session-gate or redirect changes; no new backend.
5. Align affected leaf metadata with the revised page copy while preserving search exclusions and relative canonical URLs. No invented domain or sitemap expansion.
6. Record the requested design preference during implementation; update the contribution guidance for the new content-led patterns and add newest-first CHANGELOG entries plus a lean roadmap.

## Verification and completion
- Review each changed page at desktop and phone sizes for hierarchy, text fit, image framing, sticky elements and overflow.
- Exercise audience selection, process navigation, partner tracks/deep links, FAQ search/expansion, guide dialog and form validation states.
- Verify college tabs/gallery/actions against real available catalog data; preserve signed-in presentation and existing sign-in redirects.
- Check excluded pages for accidental shared-style changes and inspect the latest build/runtime signals. Run targeted existing tests where affected; add concrete tests only if an actual rule changes.
- External-service checks depend on a reachable API and appropriate session. Report any unavailable college data, OTP or registration verification explicitly—never use fabricated success or seeded marketing data to hide it.

**Done means:** every scoped public platform page has a distinct, content-led layout and sharper copy, with preserved behavior and an explicit list of any checks blocked by the external service.