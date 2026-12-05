# AARVETHU — Design System Specification

> **Document type:** Design handoff reference.
> **Audience:** Designers, frontend engineers, agency partners.
> **Scope:** Complete extraction of design tokens and component style rules for
> consistent implementation and external handoff — visual-first, token-exact.
> **Basis:** Verified against `client/web/src/lib/tokens.ts`,
> `tailwind.config.ts`, `styles/globals.css`, AGENTS §0.1/§3.3/§3.8(b)/§3.8a on
> 2026-11-05. Diagrams render with **Mermaid** (GitHub, Vercel, VS Code).

---

## 1. Overview & philosophy

Two visual registers that must never blur:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    subgraph Public["Public editorial register"]
        direction LR
        P1["Cream canvas<br/>#FBF8F1"]:::cream
        P2["ed.* palette + font-display<br/>EdPage · EdHeading · EdHero<br/>EdSection · EdFeatureGrid · EdTrustSlab<br/>EdCta · EdButton · Eyebrow"]:::paper
    end
    subgraph Console["Authenticated console register (Lumina)"]
        direction LR
        C1["Role shell chrome<br/>SHELL_THEMES blue / navy"]:::navy
        C2["Lumina content canvases<br/>--lumina-* HSL · StudentCard<br/>StudentBadge · stats · states"]:::paper
    end
    Public -.->|"never bleeds into consoles"| Console
    classDef cream fill:#FBF8F1,stroke:#E7DFCF,color:#0F1B3D;
    classDef paper fill:#FFFFFF,stroke:#E2E8F0,color:#0F172A;
    classDef navy fill:#0B1F4B,stroke:#0B1F4B,color:#FFFFFF;
```

- **Single source of truth:** `lib/tokens.ts` (JS roles, containers, shells) +
  `tailwind.config.ts` (namespaces) + `globals.css` (Lumina HSL, growth tiers,
  keyframes). **No raw color literals or inline palettes in page code** —
  new roles are centralized (AGENTS §0.1).
- Public pages use **only** the shared editorial kit
  (`components/editorial/kit.tsx`: `EdPage`, `EdContainer`, `EdHeading`,
  `EdHero`, `EdSection`, `EdFeatureGrid`, `EdTrustSlab`, `EdCta`, `EdButton`,
  `Eyebrow`, `EdDefinitions`, `EdClosing`) — extend the kit, never invent
  another marketing framework. Consoles keep Lumina + role shells untouched.

---

## 2. Global color tokens

### 2.1 Semantic roles — `T`

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    classDef trust fill:#0052CC,stroke:#0052CC,color:#FFF,font-weight:600;
    classDef action fill:#FF6600,stroke:#FF6600,color:#FFF,font-weight:600;
    classDef growth fill:#10B981,stroke:#10B981,color:#FFF,font-weight:600;
    classDef cream fill:#FBF8F1,stroke:#E7DFCF,color:#0F1B3D,font-weight:600;
    classDef paper fill:#FFF,stroke:#E2E8F0,color:#0F172A,font-weight:600;
    classDef ink fill:#0F172A,stroke:#0F172A,color:#FFF,font-weight:600;
    classDef body fill:#475569,stroke:#475569,color:#FFF,font-weight:600;
    classDef muted fill:#94A3B8,stroke:#94A3B8,color:#0F172A,font-weight:600;
    classDef border fill:#E2E8F0,stroke:#CBD5E1,color:#0F172A,font-weight:600;
    A["T.trust<br/>#0052CC"]:::trust
    B["T.action<br/>#FF6600"]:::action
    C["T.growth<br/>#10B981"]:::growth
    D["T.bg<br/>#FBF8F1"]:::cream
    E["T.surface<br/>#FFFFFF"]:::paper
    F["T.ink<br/>#0F172A"]:::ink
    G["T.body<br/>#475569"]:::body
    H["T.muted<br/>#94A3B8"]:::muted
    I["T.border<br/>#E2E8F0"]:::border
    A ~~~ B ~~~ C ~~~ D ~~~ E ~~~ F ~~~ G ~~~ H ~~~ I
```

| Role | Hex | RGB | Usage |
|---|---|---|---|
| `trust` | `#0052CC` | `0 82 204` | Links, focus rings, verified badges, nav chrome, default `Btn` |
| `action` | `#FF6600` | `255 102 0` | Conversion CTAs — public single-action + the 3 value CTAs (§5.1) |
| `growth` | `#10B981` | `16 185 129` | Positive/success (Lumina-green led) |
| `bg` | `#FBF8F1` | `251 248 241` | App canvas (`CANVAS_BG`) |
| `surface` | `#FFFFFF` | `255 255 255` | Card surface |
| `ink` | `#0F172A` | `15 23 42` | Primary text / headings |
| `body` | `#475569` | `71 85 105` | Body text |
| `muted` | `#94A3B8` | `148 163 184` | Secondary/muted text |
| `border` | `#E2E8F0` | `226 232 240` | Hairlines / borders |

### 2.2 Extended roles — `C`

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    bub["C.bubble<br/>#F1F5F9"]:::bub
    sc["C.scrollbar<br/>#CBD5E1"]:::sc
    dan["C.danger<br/>#E11D48"]:::dan
    suc["C.success<br/>#10B981"]:::suc
    fai["C.faint<br/>#94A3B8"]:::fai
    fd["C.footerdark<br/>#CBD5E1"]:::sc
    nd["C.navdark<br/>#CBD5E1"]:::sc
    bub ~~~ sc ~~~ dan ~~~ suc ~~~ fai ~~~ fd ~~~ nd
    classDef bub fill:#F1F5F9,stroke:#CBD5E1,color:#0F172A,font-weight:600;
    classDef sc fill:#CBD5E1,stroke:#94A3B8,color:#0F172A,font-weight:600;
    classDef dan fill:#E11D48,stroke:#E11D48,color:#FFFFFF,font-weight:600;
    classDef suc fill:#10B981,stroke:#10B981,color:#FFFFFF,font-weight:600;
    classDef fai fill:#94A3B8,stroke:#94A3B8,color:#0F172A,font-weight:600;
```

| Role | Hex | Usage |
|---|---|---|
| `bubble` | `#F1F5F9` | Icon/badge bubble backgrounds |
| `scrollbar` | `#CBD5E1` | Scrollbar thumb |
| `danger` | `#E11D48` | Destructive signal |
| `success` | `#10B981` | = `T.growth` |
| `faint` | `#94A3B8` | = `T.muted` |
| `footerdark` / `navdark` | `#CBD5E1` | Footer / navy-sidebar muted text |
| `body`/`muted`/`border` | — | Mirrors of `T.*` |

### 2.3 Deprecated aliases (value-identical)

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    m["midnight → #0052CC"]:::blu
    c["copper → #FF6600"]:::ora
    j["jade → #10B981"]:::gre
    s["sand → #FBF8F1"]:::cream
    ch["charcoal → #0F172A"]:::dk
    m ~~~ c ~~~ j ~~~ s ~~~ ch
    classDef blu fill:#0052CC,stroke:#0052CC,color:#fff,font-weight:600;
    classDef ora fill:#FF6600,stroke:#FF6600,color:#fff,font-weight:600;
    classDef gre fill:#10B981,stroke:#10B981,color:#fff,font-weight:600;
    classDef cream fill:#FBF8F1,stroke:#E7DFCF,color:#0F1B3D,font-weight:600;
    classDef dk fill:#0F172A,stroke:#0F172A,color:#fff,font-weight:600;
```

Role folders use the **real names** (`trust`/`action`/`growth`/`bg`/`ink` over
`midnight`/`copper`/`jade`/`sand`/`charcoal`) — value-identical back-compat only.

### 2.4 Surfaces, gradients & footer

| Token | Value | Notes |
|---|---|---|
| `CANVAS_BG` | `#FBF8F1` | `body` + `.aur-shell-backdrop` — one background rule (§3.8a) |
| `HERO_BG` | `radial-gradient(120% 95% at 50% 0%, #2E4FD8 0%, #1D36BE 45%, #111C7E 100%)` **+ dot grid** `radial-gradient(rgba(255,255,255,.06) 1px, transparent 1.4px)` | Public hero |
| `FOOTER_BG` | `#0A0A0A` | Footer (near-black) |
| `FOOTER_HAIRLINE` / `CHIP` / `HEADING` | `rgba(255,255,255,.12)` / `.08` / `#FFFFFF` | Footer details |

### 2.5 Shell themes — `SHELL_THEMES` (2)

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    subgraph Blue["Theme: blue — student"]
        direction LR
        B1["Light sidebar · accent #0052CC<br/>primary #0052CC · soft rgba(0,82,204,.14)"]:::bluebar
        B2["Canvas #FBF8F1"]:::bg
    end
    subgraph Navy["Theme: navy — guide · college · admin · support"]
        direction LR
        N1["Dark sidebar #0B1F4B<br/>text #FFFFFF · sidebarMuted rgba(255,255,255,.66)"]:::navy
        N2["Canvas #FBF8F1"]:::bg
    end
    Blue ~~~ Navy
    classDef bluebar fill:#0052CC,stroke:#0052CC,color:#FFFFFF;
    classDef navy fill:#0B1F4B,stroke:#0B1F4B,color:#FFFFFF;
    classDef bg fill:#FBF8F1,stroke:#E7DFCF,color:#0F1B3D;
```

`--lumina-primary/--lumina-info` are **not** pinned to navy on content canvases —
navy lives only in the dark sidebar chrome; the content canvas inherits Lumina.

### 2.6 Public editorial palette — `ed.*` (16 tokens)

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    classDef nc fill:#FBF8F1,stroke:#E7DFCF,color:#0F1B3D,font-weight:600;
    classDef np fill:#FFFFFF,stroke:#E7DFCF,color:#0F1B3D,font-weight:600;
    classDef nd fill:#0F1B3D,stroke:#0F1B3D,color:#FFF,font-weight:600;
    classDef ng fill:#4A5470,stroke:#4A5470,color:#FFF,font-weight:600;
    classDef ns fill:#7A8299,stroke:#7A8299,color:#FFF,font-weight:600;
    classDef nl fill:#E7DFCF,stroke:#D9CFB9,color:#0F1B3D,font-weight:600;
    classDef nb fill:#0052CC,stroke:#0052CC,color:#FFF,font-weight:600;
    classDef na fill:#0A2A6B,stroke:#0A2A6B,color:#FFF,font-weight:600;
    classDef no fill:#FF6600,stroke:#FF6600,color:#FFF,font-weight:600;
    classDef nod fill:#E05500,stroke:#E05500,color:#FFF,font-weight:600;
    classDef nt fill:#D3F1E3,stroke:#BBD9C9,color:#0F1B3D,font-weight:600;
    classDef nti fill:#0F7A52,stroke:#0F7A52,color:#FFF,font-weight:600;
    classDef nbu fill:#FFEDB0,stroke:#E8D696,color:#0F1B3D,font-weight:600;
    classDef npc fill:#FFE2CF,stroke:#E9C8B1,color:#0F1B3D,font-weight:600;
    classDef nsk fill:#DDE8FF,stroke:#C3CFEF,color:#0F1B3D,font-weight:600;
    subgraph r1["ed · neutrals"]
        direction LR
        a1["cream<br/>#FBF8F1"]:::nc
        a2["sand<br/>#F3ECDD"]:::nc
        a3["paper<br/>#FFFFFF"]:::np
        a4["ink<br/>#0F1B3D"]:::nd
    end
    subgraph r2["ed · text & lines"]
        direction LR
        b1["body<br/>#4A5470"]:::ng
        b2["soft<br/>#7A8299"]:::ns
        b3["line<br/>#E7DFCF"]:::nl
    end
    subgraph r3["ed · accents"]
        direction LR
        c1["blue<br/>#0052CC"]:::nb
        c2["blue-deep<br/>#0A2A6B"]:::na
        c3["orange<br/>#FF6600"]:::no
        c4["orange-deep<br/>#E05500"]:::nod
    end
    subgraph r4["ed · tints"]
        direction LR
        d1["mint<br/>#D3F1E3"]:::nt
        d2["mint-ink<br/>#0F7A52"]:::nti
        d3["butter<br/>#FFEDB0"]:::nbu
        d4["peach<br/>#FFE2CF"]:::npc
        d5["sky<br/>#DDE8FF"]:::nsk
    end
    r1 ~~~ r2 ~~~ r3 ~~~ r4
```

| Token | Hex | Token | Hex |
|---|---|---|---|
| `ed.cream` | `#FBF8F1` | `ed.blue` | `#0052CC` |
| `ed.sand` | `#F3ECDD` | `ed.blue-deep` | `#0A2A6B` |
| `ed.paper` | `#FFFFFF` | `ed.orange` | `#FF6600` |
| `ed.ink` | `#0F1B3D` | `ed.orange-deep` | `#E05500` |
| `ed.body` | `#4A5470` | `ed.mint` | `#D3F1E3` |
| `ed.soft` | `#7A8299` | `ed.mint-ink` | `#0F7A52` |
| `ed.line` | `#E7DFCF` | `ed.butter` | `#FFEDB0` |
| — | — | `ed.peach` / `ed.sky` | `#FFE2CF` / `#DDE8FF` |

### 2.7 Lumina — `--lumina-*` HSL channels (`globals.css`)

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    classDef cl fill:#FBF8F1,stroke:#D6CEBC,color:#0F172A,font-weight:600;
    classDef cd fill:#1E2024,stroke:#1E2024,color:#FFF,font-weight:600;
    classDef cw fill:#FFFFFF,stroke:#E2E8F0,color:#0F172A,font-weight:600;
    classDef cb fill:#D5D8DE,stroke:#CBD5E1,color:#0F172A,font-weight:600;
    classDef cg fill:#10B77F,stroke:#10B77F,color:#FFF,font-weight:600;
    classDef cy fill:#FAC814,stroke:#D3B000,color:#0F1B3D,font-weight:600;
    classDef ci fill:#0EA8E0,stroke:#0EA8E0,color:#FFF,font-weight:600;
    classDef cr fill:#EF4444,stroke:#EF4444,color:#FFF,font-weight:600;
    L1["background<br/>43 60% 96.5%"]:::cl
    L2["foreground<br/>220 9% 13%"]:::cd
    L3["card<br/>0 0% 100%"]:::cw
    L4["muted<br/>220 14% 93%"]:::cl
    L5["primary (green)<br/>160 84% 39%"]:::cg
    L6["success<br/>142 76% 36%"]:::cg
    L7["warning<br/>47 96% 53%"]:::cy
    L8["info<br/>199 89% 48%"]:::ci
    L9["destructive<br/>0 84.2% 60.2%"]:::cr
    L10["border<br/>220 13% 85%"]:::cb
    L1 ~~~ L2 ~~~ L3 ~~~ L4 ~~~ L5 ~~~ L6 ~~~ L7 ~~~ L8 ~~~ L9 ~~~ L10
```

| CSS var | HSL | Meaning | CSS var | HSL | Meaning |
|---|---|---|---|---|---|
| `--lumina-background` | `43 60% 96.5%` | Canvas | `--lumina-secondary` | `220 14% 93%` | Secondary surface |
| `--lumina-foreground` | `220 9% 13%` | Text | `--lumina-success` | `142 76% 36%` | Success |
| `--lumina-card` | `0 0% 100%` | Card | `--lumina-warning` | `47 96% 53%` | Warning/amber |
| `--lumina-muted` | `220 14% 93%` | Muted bg | `--lumina-info` | `199 89% 48%` | Info |
| `--lumina-muted-foreground` | `220 6% 38%` | Muted text | `--lumina-destructive` | `0 84.2% 60.2%` | Destructive |
| `--lumina-border` | `220 13% 85%` | Border | `--lumina-card-shadow` | `0 10px 40px -15px rgba(0,0,0,.09)` | Card elevation |
| `--lumina-primary` | `160 84% 39%` | Primary (green) | `--lumina-radius` | `0.625rem` | Default radius |

### 2.8 Growth tier matrix

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    g1["basic<br/>#14b8c6"]:::g1
    g2["standard<br/>#0b3d3b"]:::g2
    g3["advanced<br/>#6d9e12"]:::g3
    g4["premium<br/>#ff9f0a"]:::g4
    g5["active<br/>#eaf7fa<br/>(dark #10262c)"]:::g5
    g1 ~~~ g2 ~~~ g3 ~~~ g4 ~~~ g5
    classDef g1 fill:#14b8c6,stroke:#14b8c6,color:#fff,font-weight:600;
    classDef g2 fill:#0b3d3b,stroke:#0b3d3b,color:#fff,font-weight:600;
    classDef g3 fill:#6d9e12,stroke:#6d9e12,color:#fff,font-weight:600;
    classDef g4 fill:#ff9f0a,stroke:#ff9f0a,color:#0F1B3D,font-weight:600;
    classDef g5 fill:#eaf7fa,stroke:#b9d6d4,color:#0B3D3B,font-weight:600;
```

Tailwind surface: `bg-growth-tier-*` / `text-growth-tier-*` / `border-growth-tier-*`
(`growthTier` namespace → `var(--growth-tier-*)`).

---

## 3. Typography

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    S["Sans — Inter (self-hosted · next/font/google)<br/>--font-sans · fallback system-ui"]
    D["Display — Bricolage Grotesque<br/>--font-display · public editorial headings"]
    S ~~~ D
```

| Usage | Family | CSS var |
|---|---|---|
| Platform-wide body & console UI | **Inter** | `--font-sans` |
| Public editorial headings | **Bricolage Grotesque** | `--font-display` |
| Fallback | `system-ui, sans-serif` | — |

**Rule:** self-hosted via `next/font` only — never a Google `<link>` in the
shipped client (prototype-only pattern).

### Type scale

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    H1["type-h1 — 2.125rem / 34px 700 "]:::h1
    H2["type-h2 — 1.625rem / 26px 700 "]:::h2
    H3["type-h3 — 1.3125rem / 21px 600 "]:::h3
    BO["type-body — 0.9375rem / 15px 400 "]:::h
    SM["type-small — 0.75rem / 12px"]:::h
    H1 --> H2 --> H3 --> BO --> SM
    classDef h1 fill:#0B1F4B,stroke:#0B1F4B,color:#FFFFFF;
    classDef h2 fill:#0A2A6B,stroke:#0A2A6B,color:#FFFFFF;
    classDef h3 fill:#0052CC,stroke:#0052CC,color:#FFFFFF;
    classDef h fill:#F1F5F9,stroke:#CBD5E1,color:#0F172A;
```

Component scale (AGENTS §3.8): card titles `text-2xl font-semibold`; section
headers `text-sm font-bold uppercase tracking-wide`; stat values
`text-3xl font-bold`; micro-labels `text-[10px]`/`text-[11px]`. Editorial
body (`ed-prose`): `0.975rem`, `line-height 1.75`, `ed.body` colour; editorial
headings use `font-display`. Weights 400/500/600/700 only.

---

## 4. Layout & containers

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    subgraph pub["Public pages"]
        direction LR
        PC["PAGE_CONTAINER<br/>max-w-1536px · mx-auto · px-4/5/6"]
    end
    subgraph con["Console shells"]
        direction LR
        SC["SHELL_CONTAINER<br/>max-w-1760px · mx-auto · px-4/5/6"]
    end
    pub ~~~ con
```

| Token | Value | Surface |
|---|---|---|
| `PAGE_CONTAINER` | `max-w-[1536px] mx-auto px-4 sm:px-5 lg:px-6` | Public pages + `EdContainer` |
| `SHELL_CONTAINER` | `max-w-[1760px] mx-auto px-4 sm:px-5 lg:px-6` | `LuminaPageShell` consoles |
| `CANVAS_BG` | `#FBF8F1` | One canvas (`body`, `.aur-shell-backdrop`, `T.bg`) |
| `FOOTER_BG` | `#0A0A0A` | Footer band |
| `BOTTOM_NAV` | `56px` | Mobile bottom dock |
| `SAFE_TOP`/`SAFE_BOTTOM` | `env(safe-area-inset-*)` | Mobile insets |
| `SCROLL_X`/`ACTION_GROUP` | `aur-scroll-x` / `aur-action-group` | Scroll surface / action row |

Breakpoints: `sm 640` · `md 768` · `lg 1024` · `2k 1920` · `qhd 2560` ·
`4k 3840`. **Never hand-roll `mx-auto px-*` containers** — widths must not
drift between the two registers.

---

## 5. Component styles

### 5.1 Buttons — `Btn` (tone map)

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    A["Default action<br/>T.trust #0052CC"]:::blu
    B["Value CTAs ONLY<br/>Apply Now · Check Eligibility · Top Up Credits<br/>T.action #FF6600"]:::ora
    C["Destructive<br/>danger #E11D48"]:::red
    D["Raw solid (search · toggles · ChatInput)<br/>trust blue"]:::blu
    A ~~~ B ~~~ C ~~~ D
    classDef blu fill:#0052CC,stroke:#0052CC,color:#fff;
    classDef ora fill:#FF6600,stroke:#FF6600,color:#fff;
    classDef red fill:#E11D48,stroke:#E11D48,color:#fff;
```

Radius `rounded-xl` (12 px). On public surfaces the editorial register uses a
single-action orange conversion CTA.

### 5.2 Cards, badges, pills, tiles, states

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    sc["StudentCard<br/>rounded-[32px] · borderless<br/>--lumina-card-shadow"]:::paper
    ic["Inner tile / dialog<br/>rounded-2xl"]:::bub
    ib["Icon box<br/>rounded-xl"]:::bub
    pi["Badge · pill · progress<br/>rounded-full"]:::gre
    th["List thumbnail<br/>rounded-lg"]:::bub
    sk["Skeleton<br/>rounded-md"]:::bub
    sc ~~~ ic ~~~ ib ~~~ pi ~~~ th ~~~ sk
    classDef paper fill:#FFFFFF,stroke:#E2E8F0,color:#0F172A;
    classDef bub fill:#F1F5F9,stroke:#CBD5E1,color:#0F172A;
    classDef gre fill:#10B981,stroke:#10B981,color:#fff;
```

| Component | Style | Notes |
|---|---|---|
| Outer content card | `StudentCard` → `rounded-[32px]`, borderless | `--lumina-card-shadow` |
| Dialogs / section cards / inline errors | `rounded-2xl` | `Card` (16px bordered) is dialog/landing only |
| Icon boxes, `Btn`, inputs, chips | `rounded-xl` | |
| Badges, pills, progress track+fill | `rounded-full` | `StudentBadge` tinted/solid |
| List-row thumbnails | `rounded-lg` | |
| Skeletons | `rounded-md` | `StudentSkeleton` shaped like real content |

- College browse uses **`CollegePhotoCard` only** (270 px ref width, 4:3 ≥sm /
  16:9 <sm, ≈340 px tall, 44 px CTAs) + `CollegeCardRow` dense lists +
  `.aur-college-grid`.
- Status palette (`lib/progress-status.ts`): positive & active green
  `#10B981`, warning amber `#D97706`, stalled red — no dark bar fills;
  `score-gauge.tsx` protected/stable both `#10B981`.
- `PrimaryStatTile`: neutral white card, green icon box; `PASTELS`/
  `SUBJECT_VISUALS` green-led.
- Inline errors: `border border-red-200 bg-red-50 text-red-700` in-card.
- Empty: shared Lumina `EmptyState`; shell owns 150 ms transitions + hover lift.

### 5.3 Score gauge

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    subgraph preview["Card · preview mode"]
        P["chips ×4<br/>+N more · active-deduction count · Read more dialog"]
    end
    subgraph analytics["Analytics tab"]
        L["factors full-width left"]
        SQ["square score card lg:w-[260px] right"]
    end
```

---

## 6. Corner-radius scale (single source — AGENTS §3.8b)

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    R32["32px<br/>StudentCard"]:::s32
    R16["16px<br/>Dialogs · inner tiles · errors"]:::s16
    R12["12px<br/>Icon boxes · Btn · chips"]:::s12
    R99["9999px<br/>Badges · pills · progress"]:::s99
    R8["8px<br/>List thumbnails"]:::s8
    R6["6px<br/>Skeletons"]:::s6
    R32 ~~~ R16 ~~~ R12 ~~~ R99 ~~~ R8 ~~~ R6
    classDef s32 fill:#D3F1E3,stroke:#8FBFB0,color:#0F1B3D;
    classDef s16 fill:#DDE8FF,stroke:#9FB0E0,color:#0F1B3D;
    classDef s12 fill:#FFEDB0,stroke:#DFC879,color:#0F1B3D;
    classDef s99 fill:#FFE2CF,stroke:#E6BFA4,color:#0F1B3D;
    classDef s8 fill:#F1F5F9,stroke:#CBD5E1,color:#0F172A;
    classDef s6 fill:#F1F5F9,stroke:#CBD5E1,color:#0F172A;
```

| Surface | Class | px |
|---|---|---|
| Page-level / floating content card | `StudentCard` → `rounded-[32px]` | 32 |
| Dialog, section `Card`, inset tile/panel, inline error | `rounded-2xl` | 16 |
| Icon box, `Btn`/input/segmented control, media chip | `rounded-xl` | 12 |
| Badge, pill, progress track and fill | `rounded-full` | 9999 |
| List-row thumbnail | `rounded-lg` | 8 |
| Skeleton | `rounded-md` | 6 |

---

## 7. Iconography

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    I1["I.* — 83 flat React glyphs<br/>components/ui/icons.tsx<br/>24×24 · strokeWidth 2 · currentColor<br/>default size 16 (Star 13)"]:::ink
    I2["Category marks — 27 × react-icons/fa<br/>lib/category-icons.tsx · FaCogs · FaUniversity ·<br/>FaSchool · FaStethoscope · FaLaptop · …"]:::ink
    I1 ~~~ I2
    classDef ink fill:#FBF8F1,stroke:#E7DFCF,color:#0F1B3D;
```

- **Flat, stroked, 2 px, `currentColor`** — same system on public pages and
  authenticated consoles. Brand glyphs (Linkedin/Twitter/Instagram/Youtube)
  fill `currentColor`; provider/social marks unchanged.
- **No dimensional/3D icon layer exists**: no `PublicIconContext`,
  `illustrative-icon.tsx`, `public-icon-scope` wrapper or `--pi-*` tokens
  (removed 2026-10-17). No extruded slabs, gradient faces or gloss bars on icon
  tiles. Stable icon dimensions preserve interaction meaning.

---

## 8. Motion & animation

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    A["ed-rise<br/>opacity 0→1 · translateY 14px→0<br/>0.7s cubic-bezier(.2,.7,.2,1) both"]:::ed
    B["Stagger<br/>ed-rise-2 delay .12s<br/>ed-rise-3 delay .24s"]:::ed
    C["ed-float<br/>6s ease-in-out · bob -8px@50%"]:::ed
    D["Shell transitions<br/>150ms colour · card-hover lift"]:::ed
    E["Reduced motion<br/>prefers-reduced-motion respected<br/>motion never carries meaning"]:::ed
    A ~~~ B ~~~ C ~~~ D ~~~ E
    classDef ed fill:#D3F1E3,stroke:#8FBFB0,color:#0F1B3D;
```

framer-motion 11.18.2 powers interactions across the client.

---

## 9. Dark mode

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    L["Light (default)<br/>background 43 60% 96.5%"]:::light
    D[".dark (class)<br/>overrides 8 Lumina vars + card-shadow<br/>growth-tier-active #10262c"]:::dark
    F["Footer #0A0A0A both modes<br/>public editorial stays light-first"]:::footer
    L --- D --- F
    classDef light fill:#FBF8F1,stroke:#E7DFCF,color:#0F1B3D;
    classDef dark fill:#0F172A,stroke:#0F172A,color:#FFFFFF;
    classDef footer fill:#0A0A0A,stroke:#0A0A0A,color:#CBD5E1;
```

Toggle is `darkMode: 'class'`. No dedicated `dark:` palette is authored for the
`ed.*` public editorial tokens.

---

## 10. Usage rules & traceability

1. **Where tokens live:** `lib/tokens.ts` (JS roles + containers + shells),
   `tailwind.config.ts` (namespaces `ed.*`, `aarvethu.*`, `lumina.*`,
   `growthTier.*`), `globals.css` (`--lumina-*` HSL, `--growth-tier-*`,
   keyframes). Centralize new color/shadow/gradient roles **globally** — no raw
   visual colors or inline palettes in page code.
2. **Read the format first:** Lumina tokens are **HSL channels**; illustration/
   `ed` variables are **full colors**. Never mix.
3. **Scoping:** content-led compositions use the `public-content` scope +
   shared heading/definition/closing primitives; college-profile presentation
   stays in the signed-out branch. Consoles keep Lumina + role shells unless
   asked.
4. **Fidelity:** on any surface not yet on the editorial language, the client
   renders pixel-identical to the reference; `className`/`style` from the
   reference are preserved verbatim; §2.3 aliases map to real names —
   value-identical.
5. **Self-hosted fonts only (§3); imports-first Tailwind `@config` bridge; no
   remote CSS imports.**
6. **Every edit adds a newest-first `CHANGELOG.md` entry**: request, files,
   what, why, preserved behavior.
7. **Traceability:** each page must identify its shell and primitives and
   justify every non-Lumina content colour; hand-styled cards/badges/skeletons
   in new console code are review failures (AGENTS §3.8).

---

## Appendix A — Quick-reference palette

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'Inter, system-ui, sans-serif'}}}%%
flowchart LR
    T["T.trust #0052CC · action #FF6600 · growth #10B981<br/>bg #FBF8F1 · surface #FFFFFF · ink #0F172A ·<br/>body #475569 · muted #94A3B8 · border #E2E8F0"]:::s1
    C["C.bubble #F1F5F9 · danger #E11D48 · success #10B981<br/>scrollbar · footerdark · navdark #CBD5E1"]:::s1
    E["ed.cream #FBF8F1 · sand #F3ECDD · paper #FFF · ink #0F1B3D<br/>body #4A5470 · soft #7A8299 · line #E7DFCF · blue #0052CC<br/>blue-deep #0A2A6B · orange #FF6600 · orange-deep #E05500<br/>mint #D3F1E3 · mint-ink #0F7A52 · butter #FFEDB0 · peach #FFE2CF · sky #DDE8FF"]:::s1
    L["Lumina primary 160 84% 39% · background 43 60% 96.5% · card 0 0% 100%<br/>Hero gradient #2E4FD8→#1D36BE→#111C7E · Footer #0A0A0A"]:::s1
    G["Growth: basic #14b8c6 · standard #0b3d3b · advanced #6d9e12 · premium #ff9f0a"]:::s1
    T --- C --- E --- L --- G
    classDef s1 fill:#FBF8F1,stroke:#E7DFCF,color:#0F1B3D;
```