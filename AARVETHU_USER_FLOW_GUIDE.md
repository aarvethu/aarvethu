# AARVETHU — How the Product Actually Works, Step by Step

> **Historical baseline (non-normative).** Current behaviour specs live in
> `docs/flows/INDEX.md`; this V1.10 guide is kept for reference only.

*A plain-English guide to every journey a person can take through AARVETHU — on the website, on the phone app, and behind the scenes — including the parts that are finished, the parts that are half-done, the parts that are practice mode, and the parts that do not exist yet.*

## About this guide

| | |
|---|---|
| **What this is** | A walkthrough of every screen and decision path in AARVETHU, written for someone who does not read code |
| **Version** | 1.10 |
| **Date** | 29 November 2026 |
| **Covers** | The public website, the student area, the guide (consultant) area, the college partner area, the admin and support areas, and the student phone app |
| **How it was made** | Every flow was traced in the actual product code, not copied from an old plan. Where the product and the plans disagree, this guide describes the product |
| **One honest note** | Nothing here was tested by clicking through a live system. It describes what is built, not what was observed. Section 16 is the blunt status list |

### How to read the diagrams

Each diagram is a map of one journey. Boxes are screens or decisions. Arrows are what happens next.

```mermaid
flowchart LR
  A["You are here"] -->|"The usual next step"| B["Next screen"]
  A -.->|"A skip, a mistake or a fallback"| C["A different outcome"]
```

| Looking at | It means |
|---|---|
| **Solid arrow** | The normal path most people take |
| **Dotted arrow** | A skip, a secondary choice, or what happens when something goes wrong |
| **Rounded box** | A screen you see |
| **Diamond** | The product making a decision |
| **Cylinder** | Something saved permanently |

Under every journey you will also find **Fields this flow uses**, in two plain lines:

- **Gets** — the information the product looks up or receives to make the journey work.
- **Shows** — the information that actually appears on the screen.

That pair is the context behind the picture: what is fetched, and what the person sees. In practice they are never identical — a page usually reads far more than it displays, and deliberately hides some of what it reads.

Every journey has a short **ID** — `P1`, `S3`, `C7` — so section 16 can track it.

### The four status labels

Throughout the guide, and especially in section 16, each journey is labelled:

| Label | What it really means |
|---|---|
| ✅ **Working** | A person can complete this today, start to finish |
| 🟡 **Working, with a catch** | It runs, but depends on something outside the page, or is only on one of the two apps |
| 🟠 **Practice mode** | Deliberately pretend — a sandbox so the product can be demonstrated without real money or real messages |
| ⬜ **Not built yet** | No such path exists today, even if an old document mentions it |

## Contents

1. This guide in one minute
2. A short word guide
3. Who uses AARVETHU
4. Browsing before you sign up
5. Signing in and proving who you are
6. Becoming a partner (guides and colleges)
7. The student experience
8. The guide (consultant) experience
9. The college partner experience
10. The super-admin experience
11. The support team experience
12. The phone app
13. Money, credits and applications — how it all connects
14. Buttons and screens at a glance
15. When something goes wrong
16. What works, what is half-done, what is practice, what is missing
17. Assumptions and change log

---

# 1. This guide in one minute

AARVETHU connects three groups: **students** choosing a college, **guides** (independent consultants) who help them, and **colleges** who want applications. Two more teams run the platform: **super-admins** and **support**.

There are two front doors — a website and a phone app — and both talk to the same system, so an application you start on the phone continues on the website.

The most important journeys:

- A visitor can browse colleges and read guides without an account.
- A student signs in with Google, proves their phone number, then searches, saves, compares and applies.
- Applying costs a small fee (practice money), and the college then reviews, may ask for a correction, shortlists, and makes an offer.
- A guide earns their place through a fair, first-come marketplace: they spend credits to take a student's request and more credits to see the phone number.
- A college partner runs their entire presence — profile, courses, seats, applications, offers, billing, sponsorships — from one console.
- Admins decide what the platform says about itself: legal pages, course names, score rules, growth levels.
- Support keeps people unstuck: accounts, questions, reviews.

---

# 2. A short word guide

You do not need any technical background, but a few words come up again and again.

| Word | Plain meaning |
|---|---|
| **Session / signed in** | The product remembering who you are between pages. If it forgets, you are asked to sign in again |
| **Two-step code (OTP)** | A short number sent to your email that proves the inbox is yours |
| **Credits** | AARVETHU's internal currency for guides. Not real money in this version |
| **Practice money** | A pretend payment used to demonstrate the flow. No card is charged |
| **Escrow** | Credits held safely in the middle until a job finishes, then paid out or returned |
| **Verified college** | A college whose details passed review. Only verified, complete profiles appear in public search |
| **Score** | AARVETHU's trust and quality score for a college. Sponsorship never changes it |
| **Lead** | A student's request for guidance, offered to guides |
| **SLA** | A promised response time. Here, colleges are expected to decide on an application within 24 hours |

---

# 3. Who uses AARVETHU

| Who | Where they work | What they can do |
|---|---|---|
| **Visitor** | Website | Explore colleges, compare, read guides, read the legal pages |
| **Student** | Website and phone app | Search, save, apply, pay, track applications, ask for guidance, manage profile |
| **Guide (consultant)** | Website only | Take guidance leads, reveal contact numbers, track clients, manage credits |
| **College partner** | Website only | Publish a profile, list courses and seats, review applicants, make offers, bill |
| **Super-admin** | Website only, private address | Run the platform: people, catalog, scores, public pages, incidents |
| **Support** | Website only, private address | Help accounts, answer questions, moderate reviews |

```mermaid
flowchart TB
  PUB["Public website<br/>open to everyone"]
  STU["Student area<br/>website + phone app"]
  GUI["Guide area<br/>website"]
  COL["College area<br/>website"]
  ADM["Admin area<br/>private address"]
  SUP["Support area<br/>private address"]
  ALL["One shared system<br/>one set of records"]
  PUB --> ALL
  STU --> ALL
  GUI --> ALL
  COL --> ALL
  ADM --> ALL
  SUP --> ALL
```

**Fields this flow uses**

- **Gets:** the signed-in person's role, and which areas that role may open.
- **Shows:** only the area and menu belonging to that role; nobody sees another role's menu.

A useful rule of thumb: **everyone sees the same facts**. A status changed by a college shows up on the student's phone, and an admin's decision reaches the public page — there is no separate copy living in a different place.

---

# 4. Browsing before you sign up

These pages work without an account. They are the shop window.

## 4.1 The home page — P1

The home page is built fresh every minute for speed, with a large image, college suggestions, partner logos, a place to ask a question, and a closing invitation to join.

```mermaid
flowchart TD
  H["Home page<br/>one main button"] --> R1["College suggestions<br/>sponsored ones marked"]
  R1 --> R2["Partner logos<br/>open the partner's site"]
  R2 --> ASK["Ask a Guide<br/>email, phone, question"]
  R2 --> JOIN["Register or search"]
  ASK --> CHECK{"Looks like a real person?"}
  CHECK -->|"No"| DROP["Quietly ignored"]
  CHECK -->|"Yes"| MAIL["Prove the email address"]
  MAIL --> SAVE[("Saved as an open request<br/>no credits held")]
  SAVE --> SHARE["Offered to guides"]
```

**Fields this flow uses**

- **Gets:** college name, city, fee range, rating and sponsored label for the suggestion cards; partner name, logo and website; the current home-page image; the question, email and phone typed into Ask a Guide.
- **Shows:** hero image and one main button, suggestion cards (photo, name, city, fees, rating, "Sponsored" tag), partner logos, the three-field question form, and the footer links. It does not show who else looked at the same colleges.

| What you can do | What happens |
|---|---|
| Press the main button | Takes you to registration |
| Tap a college | Opens the college's page |
| Tap a partner logo | Opens the partner's own website |
| Use "Ask a Guide" | Your question is saved as a real request and offered to guides |
| Read the footer links | Open the legal, contact, FAQ and help pages |

Two details worth knowing: an anonymous question holds no credits, so nothing needs refunding; and when that visitor later creates an account with the same phone number, their earlier question is attached to them quietly.

## 4.2 Search and filters — P2

Search is the heart of discovery. You type, filter, and the results update. Sponsored colleges are clearly marked and may appear first, but sponsorship never touches the score.

```mermaid
flowchart TD
  Q["Type what you want"] --> F["Narrow it down<br/>type of college, course, place, fees, rating"]
  F --> S["Results"]
  S --> SAVE["Save it"]
  S --> CMP["Add it to a comparison"]
  S --> OPEN["Open the college page"]
```

**Fields this flow uses**

- **Gets:** college name, city, state, ownership, course level, degree, branch, fee range, rating, score and sponsored label; the chosen filter values; a count per filter value.
- **Shows:** filter labels with counts that match the list, and result cards with photo, name, place, fee range, rating and a "Sponsored" tag. The exact score weighting is not shown here — only on the college page.

| Filter | Example |
|---|---|
| Who runs it | Government, private, deemed |
| Level | Undergraduate, postgraduate, diploma, doctorate |
| Course and branch | Chosen from AARVETHU's own list, not typed freely |
| Place | State and city |
| Fees and rating | A range you are comfortable with |

One promise behind the scenes: when a filter says "12 colleges", the number and the list always agree. Earlier versions could show a count that did not match its own results; that is fixed by counting each college the same way the filter does.

## 4.3 A college's page — P3

Each college has a public page: photos, an overview, courses, seats, fees and scholarships, placements, hostel and food, facilities, reviews and questions.

```mermaid
flowchart LR
  L["Found in search"] --> P["College page"]
  P --> ASK{"Signed in?"}
  ASK -->|"No"| NUDGE["Invitation to sign in"]
  ASK -->|"Yes"| ACT["Save, apply, ask a question, write a review"]
```

**Fields this flow uses**

- **Gets:** every published profile card (basic details, courses, seats, fees and scholarships, placements, hostel and food, facilities), the photo gallery, reviews with replies, questions with answers, the score and its factors, and whether the viewer has saved it.
- **Shows:** the profile sections, course list, photo gallery, rating and reviews, question thread and the apply button. Private college documents — bank details, legal paperwork, internal notes — never appear here.

Courses follow one strict idea: a course is **degree + branch + short form**, such as "B.Tech — Computer Science — CSE". Colleges choose from AARVETHU's list rather than inventing their own names, which is what keeps search, filters and comparisons honest.

## 4.4 Compare — P4

**Fields this flow uses**

- **Gets:** for each chosen college, fees, courses, seats, placements, rating, location and score.
- **Shows:** two to four side-by-side columns with the same rows repeated, so differences stand out.

Pick two to four colleges and see them side by side: fees, courses, seats, placements, rating, location and score. The selection lives in your browser; there is no shared comparison link yet.

## 4.5 Cutoff predictor — P5 🟡

**Fields this flow uses**

- **Gets:** the marks you enter, plus recorded past cutoffs per course, with college name and city.
- **Shows:** a list of colleges within reach, and — where no cutoffs are recorded — a clear pointer to a guide instead of a guess.

Enter your marks and see which colleges are in reach. It can only speak about colleges that have recorded past cutoffs; for the rest it points you towards a guide instead.

## 4.6 The guides directory — P6

**Fields this flow uses**

- **Gets:** guide name, expertise, languages, rating, number of reviews and availability.
- **Shows:** guide cards with those details and an "Ask this guide" action. Phone numbers and email addresses are never shown here.

Guides are listed publicly with their expertise, languages, rating and number of reviews. Contacting one requires a student account and enters the fair marketplace described in section 8.2 — the directory itself never reveals personal contact details.

## 4.7 Trust and legal pages — P7

**Fields this flow uses**

- **Gets:** each published document's title, version, effective date and body; the company's contact facts.
- **Shows:** the formatted document with section anchors, its version and date, and the footer links. Old versions are kept but not shown publicly.

| Page | What it holds |
|---|---|
| About | What AARVETHU is and how the score works |
| How it works | The journey in six steps |
| FAQs | Common questions in a simple expandable list |
| Contact | Who runs the company, where, how to reach support, and how to escalate a complaint |
| Terms, Privacy, Refunds, Fees, Support Promise | The formal documents, each with its own address and its own version history |
| Guidelines | The rules for students, with links to every legal document |

Legal documents are never edited in place. Publishing a change creates a new version, so an application that agreed to yesterday's terms still points at exactly what was agreed.

---

# 5. Signing in and proving who you are

AARVETHU uses different front doors for different people, always to keep the experience short for students and stricter for partners and staff.

```mermaid
flowchart TD
  WHO{"Who is signing in?"}
  WHO -->|"Student"| G["Continue with Google"]
  WHO -->|"Guide or college"| P["Continue as partner<br/>then pick a track"]
  WHO -->|"Staff"| S["Private admin or support address"]
  G --> TOKEN["Google proves the email"]
  P --> CODE["Email code proves the inbox"]
  S --> CODE
  TOKEN --> IN["Signed in"]
  CODE --> IN
  IN --> PHONE{"Student phone proven?"}
  PHONE -->|"No"| ASK["Ask for the phone number"]
  PHONE -->|"Yes"| HOME["Your home screen"]
```

**Fields this flow uses**

- **Gets:** the proven email address, the role attached to it (student, guide, college, admin, support), whether the phone is proven, and the welcome-credit balance for a new student.
- **Shows:** your name in the greeting, your role's home screen, and — for a student who has not proven a phone — the phone step instead of anything else.

## 5.1 Students sign in with Google — I1

The default sign-in is a single official Google button: **Continue with Google**. A student can also type their email first to have Google open on the right account.

**Fields this flow uses**

- **Gets:** the Google email, whether Google considers it verified, and the matching AARVETHU account (or a new one to create).
- **Shows:** the Google button, and after signing in, the student's first name and dashboard. It never shows whether an email was previously a guide or college account — that is refused quietly.

Google only proves the email. AARVETHU then creates or finds the student, gives a new student 500 welcome credits, links any earlier anonymous questions, and signs them in. A guide, college or staff email trying this door is refused — students have their own entrance, and saying so plainly avoids confusing anyone.

If the Google setup is missing on a given deployment, the page says it is "being set up" rather than showing a button that cannot work.

## 5.2 Guides and colleges sign in with an email code — I2

Behind **Continue as partner →** are two tracks: **Guide** and **College Partner**. Both follow the same calm rhythm: type your email, press Continue, receive a six-digit code, type it, press Verify.

```mermaid
flowchart LR
  E["Your email"] --> V{"Looks like an email?"}
  V -->|"No"| FIX["Please enter a valid email"]
  V -->|"Yes"| POL{"College track?<br/>Is it a work address?"}
  POL -->|"A personal inbox"| BLOCK["Please use your institution's email"]
  POL -->|"Fine"| SEND["Send the code"]
  SEND --> TYPE["Type the six digits"]
  TYPE --> OK["Signed in"]
```

**Fields this flow uses**

- **Gets:** the email typed, which track it belongs to, whether the address is a personal or institution inbox, whether a college with that address already exists, and the code result.
- **Shows:** the email field, the code field, a policy note for personal inboxes, and the same neutral message for an unknown account as for a wrong code.

Colleges must use an institution address (for example `registrar@college.edu.in`), not a personal inbox. A college already registered with a personal address keeps working — the rule is never allowed to lock an existing partner out. Guides may use any address, because a guide is a person, not an institution.

An unknown guide or college email gets the same gentle "could not sign you in" message as a wrong code. Nothing reveals whether an account exists. Those attempts are quietly recorded for the admin team, and the visitor is pointed towards joining as a partner.

## 5.3 Students create an account — I3 🟡

The registration page asks for a name, the email the student will sign in with, a 10-digit mobile number, and consent.

```mermaid
flowchart TD
  F["Name, email, phone, consent"] --> V{"Checks the details"}
  V -->|"Something wrong"| FIX["Inline hint under the field"]
  V -->|"Fine"| CREATE["Account created<br/>500 credits added"]
  CREATE --> GO["Sent to sign in with Google"]
  GO --> PHONE["Phone check on first visit"]
```

**Fields this flow uses**

- **Gets:** name, email, mobile, consent; whether that email or mobile is already used.
- **Shows:** an inline hint under the field that needs fixing, a clear conflict message for a duplicate, and then the sign-in page with the email already filled in.

Two honest notes. Registration itself does **not** sign anyone in — the student then continues with Google using the same email. And the phone number is checked for shape here, not yet proven by a text message on this page; proof happens at the phone step (5.4). This is the current reality and it is labelled 🟡 in section 16.

## 5.4 Proving the phone number — I4 🟡

Until the phone is proven, the product politely shows one screen at a time and nothing else: send a code, type it, continue.

```mermaid
flowchart TD
  NEED["Student reaches the phone step"] --> SEND["Send a code"]
  SEND --> HOW{"Text messages configured?"}
  HOW -->|"Yes"| SMS["A real text message"]
  HOW -->|"No"| MOCK{"Practice mode on?"}
  MOCK -->|"Yes"| DEV["The trial code 123456 works"]
  MOCK -->|"No"| WAIT["A clear notice that texts are not set up yet"]
  SMS --> DONE["Phone proven, continue"]
  DEV --> DONE
```

**Fields this flow uses**

- **Gets:** the 10-digit number, the code result, and whether that number is already linked to another live account.
- **Shows:** the phone field, the code field, a resend option, and a plain notice when text messaging is not configured. It never shows the other account behind a conflict — only that the number is already in use.

If text messages are not configured, the product says so plainly instead of pretending. A number already linked to a different live account is refused, so one phone cannot quietly serve two students.

## 5.5 Staff enter through private doors — I5

**Fields this flow uses**

- **Gets:** the staff email, the role attached to it, which private door was used, and the code result.
- **Shows:** a sign-in form with no sign that the address exists at the wrong door — the refusal is simply a mismatch message.

Super-admins and support staff do not use the public sign-in at all. They use two private addresses that appear nowhere in the site's navigation and are kept out of search engines. Staff sign in with an emailed code only — there is no staff password to forget, reset or leak. A support email arriving at the admin door is turned away.

## 5.6 Staying signed in — I6

**Fields this flow uses**

- **Gets:** your current session, when it expires, the small anti-forgery handshake, and the attempt count for repeated guessing.
- **Shows:** nothing extra while it works; when it expires, the sign-in page with the place you were going remembered.

Signing in once should feel like signing in once. The product keeps a secure session, renews it quietly, and asks for the password-less proof again only when it genuinely expires. Writes require a small extra handshake so another website cannot act on a user's behalf. Repeated guessing is slowed down rather than blocked forever, and the person is told to wait a moment rather than left staring at an error.

---

# 6. Becoming a partner (guides and colleges)

The public **Partner with us** page (`/partner`) is the single front door for four kinds of partner. It is one page with four tracks, and each track can be linked to directly.

```mermaid
flowchart TD
  HUB["Partner with us"] --> T1["College Partner<br/>real account"]
  HUB --> T2["Student Guide<br/>real account"]
  HUB --> T3["Learning Partner<br/>interest only"]
  HUB --> T4["Career Partner<br/>interest only"]
  T1 --> FORM["Registration form<br/>institution, person, place"]
  T2 --> GFORM["Guide registration form"]
  T3 --> NOTE["Short interest form"]
  T4 --> NOTE
  FORM --> VERIFY["Prove the official email"]
  GFORM --> VERIFY
  VERIFY --> MADE["Account created"]
  NOTE --> QUEUE["Queued for the admin team"]
  QUEUE --> FOLLOW["Follow-up by support"]
```

**Fields this flow uses**

- **Gets:** which track the address points at; the registration details you type (institution name, official email, contact person, place, website); whether each email is a work address; and the interest details for learning and career partners.
- **Shows:** four track cards, the matching form, the proof-of-email step, and on return the same form with the email already filled in. Learning and career enquirers see a simple thank-you, never an account they do not have.

| Track | Who it is for | What happens |
|---|---|---|
| **College Partner** | Institutions that want to publish courses and take applications | A real account is created; the official email must be proven; the college then completes their profile and waits for verification |
| **Student Guide** | Independent consultants helping students | A real account is created; the guide completes a public profile |
| **Learning Partner** | Coaching, skilling and course providers | A short interest form; no account is created; the admin team follows up |
| **Career Partner** | Employers offering internships and placements | Same as learning: interest form, then a human follow-up |

The page remembers which track you chose in the address itself, so a link can send someone straight to the college form, and after registering the person is returned to the right place with their email already filled in.

**Founding 100+** is a presentation page for colleges considering an early partnership. It uses exactly the same college form underneath — one registration path, however you arrive at it.

---

# 7. The student experience

Once signed in and phone-proven, a student lives in a calm dashboard with a few clear destinations.

## 7.1 The dashboard — S1

```mermaid
flowchart TD
  D["Student dashboard"] --> HELLO["A greeting with your name"]
  D --> RING["Journey progress<br/>built from real activity"]
  D --> APPS{"Any applications?"}
  APPS -->|"No"| EMPTY["A friendly empty state"]
  APPS -->|"Yes"| CARDS["Your applications and their status"]
  D --> REC["Colleges picked for you"]
  D --> SAVED["Colleges you saved"]
```

**Fields this flow uses**

- **Gets:** first name, applications with their statuses, saved colleges, recommended colleges, profile completeness, and the unread notification count.
- **Shows:** a greeting, the progress ring, application cards with status badges, suggestion cards, and the unread badge. It does not show internal notes a college wrote about an application.

The progress ring is not decoration: it is made from applications, profile completeness and saved activity, so it moves only when the student actually moves.

## 7.2 Search, save, compare — S2

**Fields this flow uses**

- **Gets:** the same results as public search, plus the student's saved list and current comparison selection.
- **Shows:** a filled heart on saved colleges, the saved list, and the compare tray with two to four entries.

The same search as the public site, now with memory: saving a college keeps it on your list, and compare keeps up to four side by side.

## 7.3 Applications — S3

Everything a student has applied to, sorted into four simple views: **All**, **In Progress**, **Offers**, **Withdrawn**.

```mermaid
stateDiagram-v2
  state "Submitted" as Submitted
  state "Under review" as UnderReview
  state "Correction needed" as CorrectionNeeded
  state "Shortlisted" as Shortlisted
  state "Rejected" as Rejected
  state "Offer made" as Offer
  state "Fee pending" as FeePending
  state "Confirmed" as Confirmed
  state "Offer no longer available" as Unavailable
  state "Withdrawn" as Withdrawn
  [*] --> Submitted
  Submitted --> UnderReview
  UnderReview --> CorrectionNeeded
  CorrectionNeeded --> UnderReview: student fixes it
  UnderReview --> Shortlisted
  UnderReview --> Rejected
  Shortlisted --> Offer
  Offer --> FeePending
  FeePending --> Confirmed: admission fee paid
  Offer --> Unavailable: student confirmed elsewhere
  UnderReview --> Withdrawn: student withdraws
  Confirmed --> [*]
  Rejected --> [*]
```

**Fields this flow uses**

- **Gets:** college and course name, current status, dates of each step, the expected decision time, any fee still due, and the correction note when one exists.
- **Shows:** the four views, cards with a status badge and an age marker, the five-stage timeline, and only the buttons that fit the current stage — pay, upload a correction, or withdraw.

The student sees five friendly stages — Submitted, Under Review, Interview or Counselling, Offer Received, Confirmed — while the system keeps the finer detail behind them.

| Button | What it does |
|---|---|
| **Pay admission fee** | Opens the (practice) payment step |
| **Withdraw** | Allowed only before confirmation |
| **Upload correction** | Only when the college asked for one; sending it puts the application back in review |

The 24-hour expectation is visible, not hidden: a college that sits on an application shows up as slow rather than quietly forgotten.

## 7.4 Applying — S4 🟠

Applying is a five-step conversation, not a form dump: choose the course, check eligibility, fill in details, pay the application fee, review and send.

```mermaid
flowchart LR
  C["Choose a course"] --> E["Eligibility"]
  E --> D["Your details"]
  D --> P["Pay the application fee"]
  P --> MOCK["Practice payment<br/>brief pause, pretend receipt"]
  MOCK --> R{"Went through?"}
  R -->|"Yes"| DONE["Application sent"]
  R -->|"No"| TRY["Try again or change method"]
```

**Fields this flow uses**

- **Gets:** the course and its eligibility rules, the college's application fee, the flat platform charge, the student's saved details, and the payment result.
- **Shows:** five steps, the fee breakdown (college fee plus ₹250), the practice receipt, and the submitted confirmation with the application's first status.

The fee is the college's application fee plus a flat platform charge of ₹250. No real money moves in this version: there is a short pause and a pretend receipt, so the whole journey can be demonstrated safely.

## 7.5 The profile — S5 🟡

**Fields this flow uses**

- **Gets:** the five sections' saved values, the KYC document list, and the current session details.
- **Shows:** the five sections, inline save confirmation, the KYC list, and a clear notice when document storage is not switched on.

Five sections: **Personal**, **Academic**, **Preferences**, **KYC**, **Account**.

| Section | What it holds |
|---|---|
| Personal | Name, phone, city, language |
| Academic | Marks, board, subjects |
| Preferences | Preferred states, courses, budget |
| KYC | Identity documents for verification |
| Account | Signing out and sessions |

KYC upload needs real file storage to be switched on. Until it is, the page says clearly that document upload is not available yet rather than failing silently.

## 7.6 Asking for guidance — S6

**Fields this flow uses**

- **Gets:** the request text, the student's city and course interest, the 100-credit hold, whether a guide has taken it, and whether the phone was revealed.
- **Shows:** the request status, the assigned guide (once taken), a chat, and clear buttons to share the phone, confirm completion or cancel.

A student writes one request — not aimed at any particular guide — and 100 credits are held safely in the middle. The first guide to accept it is assigned. The student can chat, agree to share their phone, confirm completion, or cancel for a refund.

## 7.7 Notifications and chat — S7

**Fields this flow uses**

- **Gets:** new notifications, unread counts and chat messages for this account.
- **Shows:** a badge, a short list, a toast, and the conversation.

Messages and status changes arrive live, without refreshing. A notification badge counts what is unread; on the phone, the same event also produces a phone notification when that capability is enabled.

---

# 8. The guide (consultant) experience

A guide's world is five tabs: **Dashboard**, **Leads**, **Wallet**, **CRM**, **Profile**.

## 8.1 The dashboard — G1

**Fields this flow uses**

- **Gets:** earnings so far, open and taken leads, rating, review count, wallet balance.
- **Shows:** four summary tiles, the next worthwhile lead, and a shortcut to the wallet.

Today's earnings, leads taken, rating, reviews, wallet balance and the next thing worth doing — all real numbers, nothing decorative.

## 8.2 The lead marketplace — G2

This is the fairest part of the product, and the easiest to misunderstand, so it is worth walking slowly.

```mermaid
flowchart TD
  REQ["Student asks for guidance<br/>100 credits held"] --> POOL["An open request<br/>no names attached"]
  POOL --> SEE["Guides see it is available"]
  SEE --> TAKE{"Take it for 100 credits?"}
  TAKE -->|"Not enough credits"| TOP["Top up first"]
  TAKE -->|"Yes"| MINE["Yours — and only yours"]
  MINE --> REVEAL{"See the phone number?<br/>another 100, once"}
  REVEAL -->|"Yes"| PHONE["The student's number appears"]
  MINE --> WORK["Help the student"]
  WORK --> END{"How does it end?"}
  END -->|"Completed"| PAY["The held 100 credits become yours"]
  END -->|"Student cancels"| BACK["The 100 credits return to the student"]
  END -->|"You step away"| AGAIN["It returns to the pool"]
```

**Fields this flow uses**

- **Gets:** open requests (subject, city, course interest, when it arrived, credits held), the guide's balance, whether this guide already revealed the phone, and the outcome.
- **Shows:** request cards with no name or number, the price (100 credits), the take and reveal buttons, your balance, and after completion the payout in your history.

| Rule | Why it exists |
|---|---|
| First guide to accept wins | No bidding wars, no double-charging |
| The student's identity is hidden until paid for | Privacy by default |
| Revealing the number is charged once per lead | No repeat charges for the same client |
| Credits move only when the status moves | Money and state can never disagree |
| A question from the public home page holds no credits | There is nothing to refund if it goes nowhere |

## 8.3 The wallet — G3 🟠

**Fields this flow uses**

- **Gets:** the balance, every ledger row with its reason and date, and the top-up result.
- **Shows:** balance, a plain history, amount choices and a practice receipt.

Balance, a clear history of every credit earned or spent, and a top-up button. Top-ups use the same practice payment: a short pause and a pretend receipt. Students never top up — they start with 500 free credits.

## 8.4 The client list (CRM) — G4

**Fields this flow uses**

- **Gets:** taken leads, each client's stage, the notes you wrote and the follow-up date.
- **Shows:** a simple pipeline board and the notes panel. It never shows anything the student has not shared.

Taken leads become a simple pipeline: New, Contacted, In progress, Converted, Lost — with notes and a follow-up date. This is the guide's own organisation; it does not change the student's college application.

## 8.5 The guide's profile — G5

**Fields this flow uses**

- **Gets:** name, expertise, languages, introduction and availability.
- **Shows:** the same details on the public guides page, exactly as written.

Name, expertise, languages, a short introduction, and availability. What is saved here is exactly what the public guides page shows.

---

# 9. The college partner experience

A college works from one console with eleven tabs. A new college first completes onboarding, then waits for verification.

```mermaid
stateDiagram-v2
  state "Draft" as Draft
  state "Submitted" as Submitted
  state "In review" as InReview
  state "Correction needed" as CorrectionNeeded
  state "Verified" as Verified
  state "Rejected" as Rejected
  state "Suspended" as Suspended
  [*] --> Draft
  Draft --> Submitted: send for verification
  Submitted --> InReview
  InReview --> CorrectionNeeded
  CorrectionNeeded --> Submitted: resubmit
  InReview --> Verified
  InReview --> Rejected
  Verified --> Suspended: policy action
  Suspended --> Verified
  Verified --> [*]
```

**Fields this flow uses**

- **Gets:** the college's verification status, the list of missing profile items, the completeness percentage, and whether it may appear publicly.
- **Shows:** a status banner, a missing-item list with links, and the honest consequence: only verified, complete profiles appear in public search.

Only **verified** colleges whose profile is complete appear in public search. Everyone else can still work inside their console.

| Tab | What the college does |
|---|---|
| Overview | See status, what is missing, and today's activity |
| Profile | Describe the institution, in eleven cards |
| Applications | Review applicants and decide |
| Admissions | Make offers and reconcile fees |
| Seats | Set how many places exist per course |
| Reviews | Reply to student reviews |
| Questions | Answer student questions |
| Analytics | See traffic, leads and conversions |
| Growth | See the partnership level and its benefits |
| Sponsor | Buy and manage promoted placement |
| Billing | Credits, invoices, earnings and payouts |

## 9.1 Overview — C1

**Fields this flow uses**

- **Gets:** status, missing checks, applications today, shortlist rate, score breakdown.
- **Shows:** the status banner, completeness ring, today's numbers and quick links.

A status banner, a completeness ring with exactly what is missing, application counts, the score breakdown, and shortcuts to the next useful action.

## 9.2 The profile, and its one-save rule — C2

The profile is eleven cards: Basic, Legal, Representative, Location, Bank, Admission, Placement, Startup, Infrastructure, Hostel and food, Scholarships — plus photos and courses.

The rule that makes this pleasant: **each card has exactly one Save button.** Type as much as you like, press Save once, and the card tucks itself back into reading mode.

```mermaid
flowchart TD
  R["Read the card"] --> E["Edit it"]
  E --> TYPE["Change as many fields as you like"]
  TYPE --> SAVE{"Press Save once"}
  SAVE -->|"A required field is blank"| STOP["Inline hint, save stays off"]
  SAVE -->|"All good"| STORED["Saved and collapsed"]
```

**Fields this flow uses**

- **Gets:** every field in the card, the required-field list for that card, and the save result.
- **Shows:** the read view, the editable fields, an inline "required" hint, and the card collapsing on success. Internal notes are stored separately and never shown on the public page.

Five cards — Basic, Legal, Representative, Location, Bank — require every field while editing, so a half-finished institution cannot be submitted. Photos come through one proper upload dialog with progress, never a silent background upload.

## 9.3 Courses — C3

**Fields this flow uses**

- **Gets:** the official course list (degree, branch, short form) and the college's operational details — duration, eligibility, exam, admission route, seats, fees.
- **Shows:** the chosen courses with those details, and a picker rather than a free-text name field.

A college picks courses from AARVETHU's list. It then owns the practical details: duration, eligibility, entrance exam, admission route, seats and fees. It does not invent course names — that is what keeps the catalog consistent across every college.

## 9.4 Seats — C4

**Fields this flow uses**

- **Gets:** course, year, reserved and open seat counts.
- **Shows:** the seat grid, and the same totals on the public profile.

Seats per course per year, split into reserved and open. This number feeds both the public page and the admissions check.

## 9.5 Reviewing applicants — C5

**Fields this flow uses**

- **Gets:** the applicant's submitted details, course, status, documents and timeline — under a public student code, never an internal account identity.
- **Shows:** applicant cards, a details panel on demand, and the decision buttons with their note fields.

Applicants appear as cards, with a details panel that opens only when needed.

| College action | What the student sees next |
|---|---|
| **Shortlist** | You are shortlisted |
| **Request correction** | Please fix something, with a note |
| **Reject** | A clear, respectful outcome |
| **Make an offer** | An offer you can accept and pay for |

A privacy rule matters here: a college never receives a student's internal account identifier. They see a public student code, so one college cannot learn about a student's activity elsewhere.

## 9.6 Admissions — C6

**Fields this flow uses**

- **Gets:** offers made, their fee status, confirmations, and whether the student confirmed elsewhere.
- **Shows:** offered, fee pending and confirmed lists, with the switch to "unavailable" explained rather than silent.

Offers, confirmations, fees received, and the case where a student confirms at another college — the offer then politely becomes unavailable rather than silently disappearing.

## 9.7 Billing — C7

**Fields this flow uses**

- **Gets:** credits bought and spent, invoice number and date, application-fee earnings, weekly payouts.
- **Shows:** the ledger, invoice dialogs, an earnings split (admission fee goes fully to the college) and payout rows.

The credits ledger, one invoice per top-up, application-fee earnings, and weekly payouts. An admission fee goes entirely to the college; the platform takes no share of it.

## 9.8 Sponsorship — C8

```mermaid
flowchart TD
  BAL{"Credits available?"} -->|"Yes"| LIVE["Promoted placement runs<br/>clearly marked Sponsored"]
  BAL -->|"No"| PAUSE["Pauses by itself"]
  LIVE --> CLICK["A student taps the card today"]
  CLICK --> CHARGE["One credit is used"]
  CHARGE --> BAL
```

**Fields this flow uses**

- **Gets:** credit balance, today's charged taps, and whether the placement is paused.
- **Shows:** live or paused, spend so far, and tap counts with no identities — the college never learns who tapped.

Only the first tap from a given student each day costs a credit. Ordinary interest is free and unlimited. Sponsorship never changes the score, and the college never learns who tapped.

## 9.9 Growth levels — C9

**Fields this flow uses**

- **Gets:** the level ladder and its benefits, the college's current measurements (confirmed admissions, leads, score, completeness, conversion, rating, reviews, courses).
- **Shows:** current level, progress to the next, and the next level's benefit list.

Partnership levels are set by the admin team, not hard-coded. Each level has a plain list of benefits. Progress is measured only in things the system can honestly count — confirmed admissions, leads, score, profile completeness, conversion, rating, reviews and course count.

## 9.10 Reviews and questions — C10

**Fields this flow uses**

- **Gets:** each review with its rating and text, each question and its answers, and moderation state.
- **Shows:** the review list with a reply box, and the question thread with an answer box.

Colleges reply to reviews and answer questions. Support keeps an eye on both.

## 9.11 Analytics — C11

**Fields this flow uses**

- **Gets:** views, leads, applications and conversions for the chosen dates, plus the score and its factors.
- **Shows:** the date range, the four headline numbers, and the score broken into factors — never collapsed or hidden.

A date range, views, leads, applications and conversion, plus the score explained factor by factor — always visible, never hidden behind a paywall or a collapsed panel.

---

# 10. The super-admin experience

The admin console is the control room. It is deliberately large, and it is grouped by job rather than by database table.

| Group | What the admin controls |
|---|---|
| **People** | Students, colleges, staff accounts, and the list of unsuccessful sign-in attempts |
| **Demand** | All applications, all payments, and partner enquiries |
| **Trust** | The score rules, and the four weights that must add up to 100 |
| **Growth** | Partnership levels and the college profile form itself |
| **Catalog** | Categories and the official course list |
| **Marketing** | Partner logos, the home-page image, and every public document |
| **Operations** | Incidents, the audit trail, reports, reviews and questions |

## 10.1 Editing public pages — A1

The admin can edit every public document — contact, terms, privacy, refunds, fees and the support promise — in a Word-like canvas.

```mermaid
flowchart TD
  OPEN["Open a page, for example Privacy"] --> WRITE["Write and format"]
  WRITE --> PREVIEW["Preview"]
  PREVIEW --> PUBLISH{"Publish"}
  PUBLISH --> CLEAN["Tidy the formatting"]
  CLEAN --> SAVE[("New version saved<br/>the old one kept")]
  SAVE -->|"Version name already used"| AGAIN["Pick another version name"]
  SAVE -->|"Fine"| LIVE["The public page updates"]
```

**Fields this flow uses**

- **Gets:** the page's current text, its version history, the new version name typed, and the save result.
- **Shows:** the editing canvas, the preview, the history list, and the updated public page. Older versions stay readable to the team but are not served publicly.

A version is never edited after publishing; a change creates a new one. Support can read these pages but cannot publish them. Pictures, tables and tracked changes in that editor are deliberately left for a later version.

## 10.2 The home page image and partner logos — A2

**Fields this flow uses**

- **Gets:** the chosen image, its size and type, and each partner's name, logo and link.
- **Shows:** the new hero image on the home page, or the default when none is set; the partner rail in the chosen order.

The admin swaps the home-page image (a modern web image, up to 10 MB, any shape) and manages the partner logos and their links. With no image chosen, a sensible default appears.

## 10.3 The course list — A3

**Fields this flow uses**

- **Gets:** each course definition (degree, branch, short form) and how many colleges offer it.
- **Shows:** the list with an offered-by count, and a clear refusal when deleting a course still in use.

The single place where official courses are created, adjusted and retired. A course already offered by a college cannot be deleted — it is retired instead, so no college is left with a course that no longer exists.

## 10.4 Growth levels and the profile form — A4

**Fields this flow uses**

- **Gets:** the level tiers with benefits, every metric and its wired measurement, and each profile field with its required and counted-towards-completeness flags.
- **Shows:** the ladder, the builder, and a warning that changing a "counted" flag changes who becomes publicly visible.

Admins design the partnership levels and the college profile form. Changing whether a field is required changes what a college must fill in; changing whether it counts towards completeness changes whether the college becomes publicly visible. Those two ideas are deliberately separate.

## 10.5 Score rules — A5

**Fields this flow uses**

- **Gets:** the four weights, their current sum, and the score breakdown they produce.
- **Shows:** the four inputs with a live total, and a refusal to save until the total is exactly 100.

Four weights, which must add up to exactly 100 before saving. The score page then shows the breakdown it actually used.

## 10.6 Incidents — A6

**Fields this flow uses**

- **Gets:** each incident's short code, severity, time, affected page, count of repeats and current state.
- **Shows:** a trend line, a list and a details panel — with personal details already removed.

When something breaks, the person sees a friendly message with a short reference code. The admin sees the incident, its trend and its details, and can mark it resolved or ignored — without ever seeing private personal data.

## 10.7 The audit trail — A7

**Fields this flow uses**

- **Gets:** who acted, what they did, on what, and when.
- **Shows:** a filterable, oldest-to-newest-preserved list; entries are never editable.

A permanent record of who did what. Entries are never edited; they are only cleared automatically after a week, by the system itself.

## 10.8 People management — A8

**Fields this flow uses**

- **Gets:** name, email, role and account state for each person.
- **Shows:** the searchable list, the create form, and the suspend/reactivate control. No password field exists anywhere.

Create staff, create college accounts, suspend or reactivate. No passwords are ever set: everyone proves their email when they first sign in.

---

# 11. The support team experience

Support has a small, focused console with four tabs: **Colleges**, **Guides**, **Questions**, **Reviews**.

**Fields this flow uses**

- **Gets:** college and guide summaries, open questions, reviews awaiting moderation, and the account state behind each.
- **Shows:** search results and detail panels — enough to help, with no ability to publish pages, change score rules, or promote anyone.

| Tab | What support does |
|---|---|
| Colleges | Search, inspect, create a college account, flag for review |
| Guides | Search and moderate guide profiles |
| Questions | Answer and close student questions |
| Reviews | Keep reviews and replies fair |

Support can look and help, but cannot publish public pages, change score rules, or promote anyone to admin. Trying the wrong private door is refused, not half-allowed.

---

# 12. The phone app

The phone app is for students only, and it is the same product in a smaller frame: a student can start on the phone and finish on the website.

```mermaid
flowchart TD
  OPEN["Open the app"] --> WHO{"Signed in?"}
  WHO -->|"No"| LOGIN["Continue with Google<br/>or partner code"]
  WHO -->|"Yes, phone not proven"| VERIFY["Prove your phone"]
  WHO -->|"Yes, ready"| TABS["Five tabs:<br/>Home, Search, Compare, Applications, Profile"]
  TABS --> MORE["More screens:<br/>saved colleges, guides, cutoff predictor,<br/>guidelines, notifications"]
  TABS --> DEEP["Deeper screens:<br/>college page, apply, chat"]
```

**Fields this flow uses**

- **Gets:** the same records as the website, plus phone state — location, connection, notification permission — used only as information.
- **Shows:** five tabs and the extra screens, an offline banner when there is no connection, and a plain notice when a phone feature is unavailable.

| Part | What it does |
|---|---|
| **Home** | Greeting, progress, application cards, suggestions |
| **Search** | The same search, with filters in a bottom sheet |
| **Compare** | Up to four colleges, side by side |
| **Applications** | The same four views as the website |
| **Apply** | The same five steps, same practice payment |
| **Profile** | The same five sections, plus location autofill |
| **Chat** | Talk to a guide, with messages arriving live |

A few honest notes about the app:

- It can run in **practice mode** with example data, or in **live mode** against the real system. Live mode refuses to build without the security certificate settings it needs.
- It asks the phone for location, notifications, network status and device integrity — but only to *report* what the phone says. It never makes decisions about eligibility, prices or trust on the device.
- If a phone capability is turned off, the app uses a documented stand-in (a sample location, an assumed connection) so nothing crashes.
- Push notifications through Apple and Google services are not built yet; in-app notifications are.

---

# 13. Money, credits and applications — how it all connects

## 13.1 Credits and escrow — X1 🟠

```mermaid
flowchart TD
  NEW["A new student"] --> FREE["500 free credits<br/>students never buy credits"]
  ASK["A guidance request"] --> HOLD["100 credits held"]
  HOLD --> TAKE["A guide takes it: 100 from their wallet"]
  TAKE --> SEE["Seeing the phone: another 100, once"]
  SEE --> END{"Finished?"}
  END -->|"Yes"| PAYOUT["The held 100 go to the guide"]
  END -->|"Student cancels"| REFUND["The 100 go back to the student"]
  BUY["A guide tops up"] --> RECEIPT["Credits and an invoice, together"]
```

**Fields this flow uses**

- **Gets:** the student's balance, the held amount, the guide's balance, and every ledger row with its reason and reference.
- **Shows:** balance, a readable history, and the payout or refund that resulted.

The rules are simple to state and strict to enforce: credits are only ever created by a top-up or the welcome gift, only ever moved when a status changes, and always with a record that can be inspected later. In this version the values are practice values — no real money is collected anywhere.

## 13.2 One application, start to finish — X2

```mermaid
sequenceDiagram
  participant S as Student
  participant C as College
  participant P as AARVETHU
  S->>P: Apply and pay the application fee
  P->>C: The application appears, under a student code
  C->>P: Shortlist, ask for a correction, or decline
  C->>P: Make an offer
  S->>P: Pay the admission fee
  P->>S: Confirmed, with the full history
  Note over P: The admission fee goes entirely to the college
```

**Fields this flow uses**

- **Gets:** the application and its status, course and fee, each decision with its note, the payment result, and whether the student confirmed elsewhere.
- **Shows:** the student sees status and timeline; the college sees the applicant under a student code; both see the final confirmation.

## 13.3 Sponsored placement — X3

**Fields this flow uses**

- **Gets:** the college's balance, today's charged taps, and the pause state.
- **Shows:** the one credit used, the remaining balance, and a "Sponsored" label on the card.

One credit per college per student per day, charged at the moment a student shows real interest, not on page views. It pauses by itself when credits run out.

## 13.4 When something breaks — X4

**Fields this flow uses**

- **Gets:** the request reference, what failed, when, and how often it repeats — with personal details stripped out.
- **Shows:** the person sees a friendly message and a short code; the admin sees the incident and its trend.

Every request carries a reference. If the product fails, the person sees a friendly message and a short code like `ERR-8F2K1A`, which support and admins can look up. No personal details are stored with it.

---

# 14. Buttons and screens at a glance

## 14.1 Public website

| Screen | What you can press |
|---|---|
| Home | Main button, college cards, partner logos, Ask a Guide |
| Search | Search box, filters, sort, Save, Compare, open a college |
| College page | Photos, Save, Apply, Ask a question, Write a review |
| Compare | Add a college, remove one |
| Cutoff predictor | Marks box, Predict |
| Guides | Guide card, Ask this guide |
| Legal and contact | Section links, email addresses, escalation steps |

## 14.2 Signing in and joining

| Screen | What you can press |
|---|---|
| Student sign-in | Continue with Google |
| Partner sign-in | Continue as partner, Guide or College, Send code, Verify, Back |
| Register | Name, email, phone, consent, Create account |
| Prove phone | Send code, Verify, Resend |
| Partner with us | Four tracks, the matching registration form, Submit |
| Founding 100+ | The same college form |
| Staff doors | Email, Send code, Sign in |

## 14.3 Student area

| Screen | What you can press |
|---|---|
| Dashboard | Browse colleges, open an application, saved colleges |
| Applications | The four views, Pay admission fee, Withdraw, Upload correction |
| Apply | Continue, Back, Pay, Submit |
| Profile | Five sections, Save, Upload KYC, Sign out |
| Saved and compare | Remove, Compare selected |
| Guidance | Request guidance, Chat, Cancel, Confirm complete |

## 14.4 Guide area

| Screen | What you can press |
|---|---|
| Dashboard | Date range, lead cards, wallet shortcut |
| Leads | Take a lead, See the phone, Open the client list |
| Wallet | Top up, amount choices, history |
| Client list | Stage, Add note, Follow-up date, Save |
| Profile | Edit fields, Save |

## 14.5 College area

| Tab | What you can press |
|---|---|
| Overview | Missing-item links, quick actions |
| Profile | Edit a card, Save (once per card), Cancel, Upload photos |
| Courses | Add a course, edit, delete or retire |
| Seats | Year, seat numbers, Save |
| Applications | Filters, Student details, Shortlist, Request correction, Reject |
| Admissions | Make an offer, fee status |
| Billing | Ledger filters, Invoice, payouts |
| Sponsor | Top up, campaign status |
| Growth | Level ladder and benefits |
| Reviews and questions | Reply, Answer |
| Analytics | Date range, Read more |

## 14.6 Admin and support

| Screen | What you can press |
|---|---|
| Public pages | Formatting tools, Preview, Publish, History |
| Course list | New course, Edit, Retire, Delete (blocked while a college uses it) |
| Growth and profile form | Add a level, add a measure, add a field, Save |
| Score rules | Four weights, Save |
| Incidents | Filters, details, Resolve or Ignore |
| People | Create staff, create college, suspend or reactivate |
| Support | Search, view, create college, answer, moderate |

## 14.7 Phone app

| Screen | What you can press |
|---|---|
| Sign-in | Continue with Google, partner code |
| Prove phone | Send code, Verify |
| Home | Suggestions, notifications bell |
| Search | Search box, Filters, Apply filters |
| Compare | Picker, tray, remove |
| Applications | The four views, Pay |
| Apply | Step controls, Pay, Submit |
| Profile | Sections, Save, Location autofill |
| Chat | Message box, Send |

---

# 15. When something goes wrong

Good products are judged on their bad days. These are the promised behaviours.

| Situation | What the person sees | The way out |
|---|---|---|
| No colleges yet | A calm message that colleges are being onboarded | Browse guides |
| Filters match nothing | "No colleges match these filters" | Clear filters |
| Signed out, pressing Apply | An invitation to sign in, with the trip remembered | Sign in or register |
| Phone not proven | The phone step, full screen | Prove the phone |
| A mistyped email | A gentle inline hint | Correct it |
| Personal inbox on the college track | A note to use the institution address | Use the work email |
| Unknown guide or college email | The same message as a wrong code | Try again, or join as a partner |
| Wrong or expired code | "That code is wrong or has expired" | Resend |
| Too many attempts | "Too many attempts, try again in a moment" | Wait |
| Something broke | A friendly message plus a short reference | Try again, quote the reference |
| Session expired | Quiet renewal; if that fails, sign in with the trip remembered | Sign in |
| No applications | "No applications yet" | Browse colleges |
| A slow college | A visible age marker | Nudge through chat |
| Payment did not go through | A clear failure message | Retry or change method |
| A guide short on credits | The balance and the shortfall | Top up |
| A lead already taken | "Another consultant took this" | Back to the list |
| A blank required field | An inline hint, Save stays off | Fill it in |
| Incomplete college profile | A banner with exactly what is missing | Follow the links |
| No admission fee set | The offer button stays off, with the reason | Set the fee |
| A reused page version | "That version already exists" | Choose a new one |
| Score weights not 100 | The save is refused, with the current total | Adjust |
| Document upload not switched on | A plain notice | Try later |
| Phone app offline | A clear banner, never a fake success | Retry |
| A phone feature turned off | A documented stand-in continues the journey | Nothing to do |
| Missing security settings | The live build refuses to be made | Add the settings |
| Text messages not set up | The send button is off, with the reason | Configure messaging |

---

# 16. What works, what is half-done, what is practice, what is missing

This is the honest list. **Working** means a person can finish the journey. **Working, with a catch** means it runs but depends on something being switched on. **Practice mode** is deliberate. **Not built** means the old plans may mention it, but the product does not have it.

## 16.1 Working (✅)

| ID | Journey | Where it lives |
|---|---|---|
| P1 | Home page, including Ask a Guide | Home page |
| P2 | Search and filters, with sponsored colleges labelled | Search |
| P3 | Public college page | College page |
| P4 | Compare | Compare |
| P6 | Guides directory | Guides |
| P7 | Legal, contact, FAQs, how it works | Public pages |
| I1 | Student Google sign-in | Sign-in |
| I2 | Guide and college email sign-in | Sign-in |
| I5 | Private staff doors | Admin and support addresses |
| I6 | Staying signed in safely | Everywhere |
| S1–S3 | Dashboard, saving, application tracking | Student area |
| S6–S7 | Asking for guidance, notifications and chat | Student area |
| G1, G2, G4, G5 | Guide dashboard, marketplace, client list, profile | Guide area |
| C1–C6, C8–C11 | College console, except billing detail | College area |
| C7 | Invoices, earnings and payouts | College billing |
| A1–A8 | All admin tools | Admin area |
| U1–U2 | All support tools | Support area |
| M1, M4, M5, M8–M11 | App setup, home, search, college page, guides, chat, phone features | Phone app |
| X2–X4 | Application lifecycle, sponsorship billing, incident reporting | Across the product |

## 16.2 Working, with a catch (🟡)

| ID | Journey | The catch |
|---|---|---|
| I3 | Student registration | The phone number is only checked for shape here; the text-message proof happens at the next step, not on this page |
| I4 | Proving the phone | Depends on real text messaging being configured; without it, the trial code or a clear notice |
| P5 | Cutoff predictor | Only speaks for colleges with recorded cutoffs |
| S5 | Profile and KYC | Document upload needs real file storage; until then a clear notice |
| C2 | College profile | A few complex cards (weekly menu, hostel rooms, recruiters, gallery) still use their own screens rather than the flexible form builder |
| A1 | Public page editor | No pictures, tables or tracked changes yet — deliberately left for a later version |
| M3 | Phone app verification | Same text-messaging dependency as the website |
| M6 | Phone app compare | A shareable comparison link is still to come |
| M11 | Phone app push notifications | Apple and Google push are deferred; in-app alerts work |

## 16.3 Practice mode (🟠)

| Journey | What is pretend |
|---|---|
| Application and admission payments | A short pause and a pretend receipt; no card, no money |
| Guide credit top-ups | Same practice payment |
| Codes by email or text | The trial code **123456** works in this version |
| Credit amounts | 500 welcome, 100 per request, 100 to reveal a phone |
| Phone app example data | A sample catalogue and a sample Google sign-in |

## 16.4 Not built (⬜)

| Area | Status |
|---|---|
| Real card payments | Removed on purpose; only practice payments remain |
| Government document verification | Removed; old records keep their labels |
| Old authentication provider | Fully removed |
| Staff passwords | Removed; emailed codes only |
| Push notifications | Deferred |
| iPhone build pipeline | No iPhone build job |
| Automated browser tests | Retired on purpose |
| Guide and college phone experience | The app is student-only |
| Shareable compare links | Deferred |
| Pictures and tables in the page editor | Deferred |

## 16.5 Promises that must never quietly break

1. Browsing the public site never uses up anyone's fair-use allowance, and every refusal is recorded with a reason.
2. A college never learns a student's internal account identity.
3. Each college profile card has exactly one Save; completeness decides public visibility.
4. Courses are named by the platform, not invented by colleges.
5. A published legal document is never rewritten — only superseded.
6. Credits move only together with the status they belong to.
7. Sponsorship never affects the score and never reveals who tapped.
8. The phone never decides eligibility, price, credits or trust.
9. The phone-number step is the only gate between creating an account and using the student area.
10. Practice data is for development only; real fixes ship as numbered releases.

---

# 17. Assumptions and change log

### Assumptions

- This guide describes the product as the code reads on 29 November 2026.
- Where the product and the older architecture notes disagree, the product is described; the differences are listed in section 16 rather than smoothed over.
- No journey was clicked through against a live system while writing this, so nothing here is a test result.

### Change log

| Date | Version | Change |
|---|---|---|
| 29 November 2026 | 1.10 | Added **Fields this flow uses** under every journey — a plain **Gets** / **Shows** pair giving the context behind each diagram: what is looked up, and what the person actually sees. |
| 28 November 2026 | 1.00 | First edition. Plain-English version of the full interaction guide, covering all six user types, both apps, the shared money and application journeys, a complete button list, bad-day behaviours, and an honest status list. The partner registration tracks (college, guide, learning, career) and the Founding 100+ page are included. |
