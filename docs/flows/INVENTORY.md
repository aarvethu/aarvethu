# UI Page & Single-Action Inventory

Plain-English inventory of every screen and every single user action across all
roles, derived from the real screens in `client/web/src/app` and
`client/web/src/features` and cross-checked against the Go API under
`server/internal`.

Rules for this file:

- **One row = one single user action** (never "add/edit/delete" in one row).
- **One `.feature` file per row**, at `docs/flows/<role>/<area>/<single-action>.feature`.
- Banned filenames: `*-console`, `*-dashboard`, `*-portal`, `*-operations`, `*-overview`, `misc`, `general`, `all-*`.
- `UI Status`: `LIVE` (screen and button exist), `MISSING-UI` (backend ability with no screen/button), `CONFLICT` (screen and backend disagree).
- `Done` flips to `[x]` only after the `.feature` file exists and its traceability row is in `docs/flows/TRACEABILITY.md`.
- Backend file paths, API routes, database tables and tests live only in `docs/flows/TRACEABILITY.md`.

Counts: **44** route screens, **268** single-action flows (public 57 including 8 sign-in/setup, student 40, guide 24, college 33, support 29, admin 85), **268** done.

Route notes: `/superadmin` and `/supportadmin` are the unlinked staff OTP sign-in screens (rows `AUTH-STAFF-*` above). `/college/onboarding` renders the same College console as `/college/dashboard`, so the College rows below cover both routes; `/admin/dashboard`, `/college/dashboard` and `/support/dashboard` are the console shells for their role's rows.

## Public pages and actions (`public`)

| Flow ID | Role | Area | Screen / Tab Path | Single User Action | Planned .feature Path | UI Status | Done |
|---|---|---|---|---|---|---|---|
| PUB-HOME-VIEW | public | home | Landing page | View the landing page hero, stats, category tabs, featured colleges and partner rails | `docs/flows/public/home/view-landing.feature` | LIVE | [x] |
| PUB-HOME-SEARCH | public | home | Landing page → hero search box "Search colleges, courses, cities…" | Search colleges from the landing page | `docs/flows/public/home/search-colleges.feature` | LIVE | [x] |
| PUB-HOME-CATEGORY | public | home | Landing page → "Filter colleges by category" tabs | Browse colleges by category | `docs/flows/public/home/browse-by-category.feature` | LIVE | [x] |
| PUB-HOME-ASK-GUIDE | public | home | Landing page → "Ask a Guide" → "Send request" | Ask a guide for guidance without an account | `docs/flows/public/home/ask-a-guide.feature` | LIVE | [x] |
| PUB-HOME-RAIL-CLICK | public | home | Landing page → partner rail tile | Open a partner's website from the rail | `docs/flows/public/home/open-partner-rail.feature` | LIVE | [x] |
| PUB-HOME-FOUNDING-CTA | public | home | Landing page → "Be among the first 100+ institutions on AARVETHU." | Open the Founding 100+ page | `docs/flows/public/home/open-founding-cta.feature` | LIVE | [x] |
| PUB-SEARCH-VIEW | public | search | Search results page | View college search results | `docs/flows/public/search/view-results.feature` | LIVE | [x] |
| PUB-SEARCH-QUERY | public | search | Search page → "Search by college name, course or location…" | Search by keyword | `docs/flows/public/search/search-by-keyword.feature` | LIVE | [x] |
| PUB-SEARCH-FILTER | public | search | Search page → "Filters" | Filter search results | `docs/flows/public/search/filter-results.feature` | LIVE | [x] |
| PUB-SEARCH-CLEAR | public | search | Search page → filter sheet → "Clear all" | Clear all filters | `docs/flows/public/search/clear-filters.feature` | LIVE | [x] |
| PUB-SEARCH-VIEWMODE | public | search | Search page → "Grid view" / "List view" | Switch between grid and list view | `docs/flows/public/search/switch-view.feature` | LIVE | [x] |
| PUB-SEARCH-PAGE | public | search | Search page → "Previous" / "Next" | Move between result pages | `docs/flows/public/search/paginate-results.feature` | LIVE | [x] |
| PUB-COL-PROFILE-VIEW | public | college-profile | College profile page `/colleges/[id]` | View a college profile | `docs/flows/public/college-profile/view-profile.feature` | LIVE | [x] |
| PUB-COL-PROFILE-TAB | public | college-profile | College profile → tab strip (Overview, Courses, Admissions, Campus & Facilities, Hostel, Food & Mess, Scholarships) | Open a profile tab | `docs/flows/public/college-profile/open-profile-tab.feature` | LIVE | [x] |
| PUB-COL-PROFILE-GALLERY | public | college-profile | College profile → "Open college gallery" | Browse the campus photo gallery | `docs/flows/public/college-profile/browse-gallery.feature` | LIVE | [x] |
| PUB-COL-PROFILE-360 | public | college-profile | College profile → "360° View" → "360°" / "Map" | Open the campus tour | `docs/flows/public/college-profile/open-campus-tour.feature` | LIVE | [x] |
| PUB-COL-PROFILE-SAVE | public | college-profile | College profile → sidebar "Save" | Save a college to the shortlist | `docs/flows/public/college-profile/save-college.feature` | LIVE | [x] |
| PUB-COL-PROFILE-COMPARE | public | college-profile | College profile → sidebar "Compare" | Add a college to comparison | `docs/flows/public/college-profile/add-to-compare.feature` | LIVE | [x] |
| PUB-COL-PROFILE-SHARE | public | college-profile | College profile → breadcrumb "Share" | Share a college profile | `docs/flows/public/college-profile/share-profile.feature` | LIVE | [x] |
| PUB-COL-PROFILE-GUIDANCE | public | college-profile | College profile → hero "Get Free Guidance →" | Ask for free guidance about a college | `docs/flows/public/college-profile/request-guidance.feature` | LIVE | [x] |
| PUB-COL-PROFILE-APPLY | public | college-profile | College profile → hero "Apply Now →" | Start an application from a college profile | `docs/flows/public/college-profile/start-application.feature` | LIVE | [x] |
| PUB-COMPARE-VIEW | public | compare | Compare page | View the side-by-side comparison | `docs/flows/public/compare/view-comparison.feature` | LIVE | [x] |
| PUB-COMPARE-ADD | public | compare | Compare page → "Add another college" | Add a college to the comparison | `docs/flows/public/compare/add-college.feature` | LIVE | [x] |
| PUB-COMPARE-REMOVE | public | compare | Compare page → "Remove from comparison" | Remove a college from the comparison | `docs/flows/public/compare/remove-college.feature` | LIVE | [x] |
| PUB-COMPARE-PROFILE | public | compare | Compare page → "View College Profile →" | Open a compared college's profile | `docs/flows/public/compare/open-college-profile.feature` | LIVE | [x] |
| PUB-COMPARE-DOWNLOAD | public | compare | Compare page → "Download Report" | Download the comparison report | `docs/flows/public/compare/download-report.feature` | LIVE | [x] |
| PUB-SAVED-VIEW | public | saved | Saved Colleges page | View saved colleges | `docs/flows/public/saved/view-saved-colleges.feature` | LIVE | [x] |
| PUB-SAVED-REMOVE | public | saved | Saved Colleges page → remove control | Remove a college from saved | `docs/flows/public/saved/remove-saved-college.feature` | LIVE | [x] |
| PUB-CUTOFF-PREDICT | public | cutoff-predictor | Cutoff Predictor → "Entrance exam", "Your score / percentile" → "Check cutoffs" | Predict matching colleges from a score | `docs/flows/public/cutoff-predictor/check-cutoffs.feature` | LIVE | [x] |
| PUB-CERT-VERIFY | public | verify | `/verify` → "Certificate check" → "Check" | Verify an AARVETHU certificate code | `docs/flows/public/verify/verify-certificate.feature` | LIVE | [x] |
| PUB-GUIDES-BROWSE | public | guides | Guides page → search "Search college, city or state…" | Browse guides | `docs/flows/public/guides/browse-guides.feature` | LIVE | [x] |
| PUB-GUIDES-ASK | public | guides | Guides page → select guide → "Ask a Guide" request | Send a guidance request to a chosen guide | `docs/flows/public/guides/request-guide.feature` | LIVE | [x] |
| PUB-PARTNER-REGISTER | public | partner | Partner page → application form | Submit a partner application | `docs/flows/public/partner/register-partner.feature` | LIVE | [x] |
| PUB-FOUNDING100-REGISTER | public | partner | Founding 100+ page → registration form | Submit a Founding 100+ registration | `docs/flows/public/partner/register-founding100.feature` | LIVE | [x] |
| PUB-PAGE-ABOUT | public | content | About page | Read the About page | `docs/flows/public/content/view-about.feature` | LIVE | [x] |
| PUB-PAGE-CAREERS | public | content | Careers page | Read the Careers page | `docs/flows/public/content/view-careers.feature` | LIVE | [x] |
| PUB-PAGE-CONTACT | public | content | Contact page | Read the Contact page | `docs/flows/public/content/view-contact.feature` | LIVE | [x] |
| PUB-PAGE-FAQS | public | content | FAQs page | Read the FAQs | `docs/flows/public/content/view-faqs.feature` | LIVE | [x] |
| PUB-PAGE-FEES | public | content | Fees page | Read the published fee schedule | `docs/flows/public/content/view-fees.feature` | LIVE | [x] |
| PUB-PAGE-HOW | public | content | How It Works page | Read How It Works | `docs/flows/public/content/view-how-it-works.feature` | LIVE | [x] |
| PUB-PAGE-LEARNING | public | content | Learning page | Read the Learning page | `docs/flows/public/content/view-learning.feature` | LIVE | [x] |
| PUB-PAGE-MEMBERSHIP | public | content | Membership page | Read the Membership page | `docs/flows/public/content/view-membership.feature` | LIVE | [x] |
| PUB-PAGE-PRIVACY | public | content | Privacy page | Read the Privacy policy | `docs/flows/public/content/view-privacy.feature` | LIVE | [x] |
| PUB-PAGE-REFUND | public | content | Refund Policy page | Read the Refund Policy | `docs/flows/public/content/view-refund-policy.feature` | LIVE | [x] |
| PUB-PAGE-SUPPORT | public | content | Support page | Read Support options | `docs/flows/public/content/view-support.feature` | LIVE | [x] |
| PUB-PAGE-SLA | public | content | Support SLA page | Read the Service Level Agreement | `docs/flows/public/content/view-support-sla.feature` | LIVE | [x] |
| PUB-PAGE-TERMS | public | content | Terms page | Read the Terms of Use | `docs/flows/public/content/view-terms.feature` | LIVE | [x] |
| PUB-PAGE-GUIDE-AGREEMENT | public | content | Guide Agreement page | Read the Guide Partner Agreement | `docs/flows/public/content/view-guide-agreement.feature` | LIVE | [x] |
| PUB-PAGE-NILA | public | content | NILA page | Read the NILA page | `docs/flows/public/content/view-nila.feature` | LIVE | [x] |

## Sign-in and account setup (`auth`)

| Flow ID | Role | Area | Screen / Tab Path | Single User Action | Planned .feature Path | UI Status | Done |
|---|---|---|---|---|---|---|---|
| AUTH-LOGIN-GOOGLE | public | login | Login page → "Continue with Google" | Sign in as a student with Google | `docs/flows/public/auth/sign-in-student-google.feature` | LIVE | [x] |
| AUTH-LOGIN-STUDENT-EMAIL | public | login | Login page → Email → "Continue" | Continue student sign-in with an email address | `docs/flows/public/auth/continue-student-email.feature` | LIVE | [x] |
| AUTH-LOGIN-PARTNER | public | login | Login page → "Continue as partner →" → "Guide" / "College Partner" | Sign in as a guide or college partner | `docs/flows/public/auth/sign-in-partner.feature` | LIVE | [x] |
| AUTH-REGISTER-STUDENT | public | register | Register page → "Create your student account" | Complete a new student registration | `docs/flows/public/auth/register-student.feature` | LIVE | [x] |
| AUTH-VERIFY-MOBILE | public | register | Verify Mobile page → "Send verification code" → "Verify mobile" | Verify a mobile number with a code | `docs/flows/public/auth/verify-mobile.feature` | LIVE | [x] |
| AUTH-LOGOUT | public | profile | Profile page → "Log out" | Sign out of the account | `docs/flows/public/auth/log-out.feature` | LIVE | [x] |
| AUTH-STAFF-SUPERADMIN | public | auth | Super Admin sign-in page (`/superadmin`) → "Email" → "Continue" → "Verification code" → "Verify & Continue" | Sign in to the Super Admin console with a one-time code | `docs/flows/public/auth/sign-in-super-admin.feature` | LIVE | [x] |
| AUTH-STAFF-SUPPORT | public | auth | Support sign-in page (`/supportadmin`) → "Email" → "Continue" → "Verification code" → "Verify & Continue" | Sign in to the Support console with a one-time code | `docs/flows/public/auth/sign-in-support.feature` | LIVE | [x] |

## Student pages and actions (`student`)

| Flow ID | Role | Area | Screen / Tab Path | Single User Action | Planned .feature Path | UI Status | Done |
|---|---|---|---|---|---|---|---|
| STU-DASH-VIEW | student | dashboard | Dashboard | View the student dashboard | `docs/flows/student/dashboard/view-student-home.feature` | LIVE | [x] |
| STU-DASH-CONTINUE-DRAFT | student | dashboard | Dashboard → draft application notice | Continue an unfinished application | `docs/flows/student/dashboard/continue-draft-application.feature` | LIVE | [x] |
| STU-DASH-EXPLORE | student | dashboard | Dashboard → "Explore colleges" | Open college search from the dashboard | `docs/flows/student/dashboard/open-college-search.feature` | LIVE | [x] |
| STU-DASH-MY-CAMPUS | student | dashboard | Dashboard → "My Campus" card | Open the My Campus card | `docs/flows/student/dashboard/open-my-campus.feature` | LIVE | [x] |
| STU-PROFILE-VIEW | student | profile | Profile page → "Personal" / "Academic" / "Preferences" tabs | View profile sections | `docs/flows/student/profile/view-profile.feature` | LIVE | [x] |
| STU-PROFILE-SAVE | student | profile | Profile page → "Save changes" | Save profile changes | `docs/flows/student/profile/save-profile.feature` | LIVE | [x] |
| STU-PROFILE-CANCEL | student | profile | Profile page → "Cancel" | Discard unsaved profile edits | `docs/flows/student/profile/discard-profile-edits.feature` | LIVE | [x] |
| STU-PROFILE-SUPPORT | student | profile | Profile page → "Contact Support ↗" | Open support contact from the profile | `docs/flows/student/profile/open-support-link.feature` | LIVE | [x] |
| STU-APPLY-VIEW | student | apply | Apply wizard `/apply` | View the application wizard | `docs/flows/student/apply/view-wizard.feature` | LIVE | [x] |
| STU-APPLY-NEXT | student | apply | Apply wizard → "Continue" / "Back" | Move through application steps | `docs/flows/student/apply/step-through-wizard.feature` | LIVE | [x] |
| STU-APPLY-SUBMIT | student | apply | Apply wizard → payment step → submit | Submit an application and pay the application fee | `docs/flows/student/apply/submit-application.feature` | LIVE | [x] |
| STU-APPLY-GUIDANCE | student | apply | Apply wizard → "Get free guidance" | Open free guidance from the wizard | `docs/flows/student/apply/open-guidance.feature` | LIVE | [x] |
| STU-APPLY-BACK-PROFILE | student | apply | Apply wizard → "Back to college profile" | Return to the college profile | `docs/flows/student/apply/back-to-college-profile.feature` | LIVE | [x] |
| STU-APPLY-VIEW-APP | student | apply | Apply wizard → "View this application" | Open the submitted application | `docs/flows/student/apply/open-submitted-application.feature` | LIVE | [x] |
| STU-APPS-VIEW | student | applications | Applications page | View the application tracker | `docs/flows/student/applications/view-applications.feature` | LIVE | [x] |
| STU-APPS-DETAILS | student | applications | Applications → "View Details" | View application details | `docs/flows/student/applications/view-details.feature` | LIVE | [x] |
| STU-APPS-WITHDRAW | student | applications | Applications → "Withdraw & request refund" → confirm | Withdraw an application and request a refund | `docs/flows/student/applications/withdraw-and-refund.feature` | LIVE | [x] |
| STU-APPS-CANCEL | student | applications | Applications → "Request admission cancellation" → confirm | Request admission cancellation | `docs/flows/student/applications/request-admission-cancellation.feature` | LIVE | [x] |
| STU-APPS-ACCEPT-OFFER | student | applications | Applications → "Accept Offer & Continue" | Accept a college offer | `docs/flows/student/applications/accept-offer.feature` | LIVE | [x] |
| STU-APPS-RECEIPT | student | applications | Applications → payment receipt "View" | View a payment receipt | `docs/flows/student/applications/view-payment-receipt.feature` | LIVE | [x] |
| STU-APPS-UPLOAD-KYC | student | applications | Applications → KYC gate → "Upload KYC document" | Upload KYC from the application flow | `docs/flows/student/applications/upload-kyc-from-application.feature` | LIVE | [x] |
| STU-KYC-UPLOAD | student | kyc | Profile → "KYC Documents" → "Upload KYC document" | Upload a KYC document | `docs/flows/student/kyc/upload-kyc-document.feature` | LIVE | [x] |
| STU-KYC-DIGILOCKER | student | kyc | KYC dialog → "Use DigiLocker" → "Continue to DigiLocker" | Import a document through DigiLocker | `docs/flows/student/kyc/use-digilocker.feature` | LIVE | [x] |
| STU-TICKET-CREATE | student | support | Support page → "New support ticket" | Create a support ticket | `docs/flows/student/support/create-ticket.feature` | LIVE | [x] |
| STU-TICKET-VIEW | student | support | Support page → ticket list | View support tickets | `docs/flows/student/support/view-tickets.feature` | LIVE | [x] |
| STU-GRIEVANCE-SUBMIT | student | grievance | Academic Grievance → "New grievance" | Submit an academic grievance | `docs/flows/student/grievance/submit-grievance.feature` | LIVE | [x] |
| STU-GRIEVANCE-VIEW | student | grievance | Academic Grievance → list → "View attachment" | View a grievance and its attachment | `docs/flows/student/grievance/view-grievance.feature` | LIVE | [x] |
| STU-GUIDES-REQUEST | student | guides | Guides page → select guide → request | Request guidance from a guide | `docs/flows/student/guides/request-guidance.feature` | LIVE | [x] |
| STU-GUIDES-CANCEL | student | guides | Guides page → my guidance request → cancel | Cancel a guidance request | `docs/flows/student/guides/cancel-guidance-request.feature` | LIVE | [x] |
| STU-GUIDES-SWITCH | student | guides | Guides page → my guidance request → switch guide | Switch to another guide | `docs/flows/student/guides/switch-guide.feature` | LIVE | [x] |
| STU-NILA-ASK | student | nila | NILA AI → "Your question" → send | Ask NILA a question | `docs/flows/student/nila/ask-question.feature` | LIVE | [x] |
| STU-PASSPORT-VIEW | student | passport | Passport page | View the admission passport | `docs/flows/student/passport/view-passport.feature` | LIVE | [x] |
| STU-PASSPORT-PRINT | student | passport | Passport page → "Print passport" | Print the passport | `docs/flows/student/passport/print-passport.feature` | LIVE | [x] |
| STU-PASSPORT-EDIT | student | passport | Passport page → "Edit" | Edit profile from the passport | `docs/flows/student/passport/edit-from-passport.feature` | LIVE | [x] |
| STU-PASSPORT-FIX | student | passport | Passport page → missing-item "Fix" | Fix a missing passport item | `docs/flows/student/passport/fix-missing-item.feature` | LIVE | [x] |
| STU-PASSPORT-TRACKER | student | passport | Passport page → "Open tracker" / timeline toggle | Open an application timeline | `docs/flows/student/passport/open-application-timeline.feature` | LIVE | [x] |
| STU-ID-VIEW | student | student-id | Student ID page | View the digital student ID | `docs/flows/student/student-id/view-student-id.feature` | LIVE | [x] |
| STU-GOVCONNECT-VIEW | student | government-connect | Government Connect page | View government schemes | `docs/flows/student/government-connect/view-schemes.feature` | LIVE | [x] |
| STU-GUIDELINES-VIEW | student | guidelines | Guidelines page | Read student guidelines | `docs/flows/student/guidelines/view-guidelines.feature` | LIVE | [x] |
| STU-EXTERNAL-TRACK | student | my-campus | My Campus → external admission card / "Certificate tracker" | Track an external admission or certificate return | `docs/flows/student/my-campus/track-external-admission.feature` | LIVE | [x] |

## Guide pages and actions (`guide`)

| Flow ID | Role | Area | Screen / Tab Path | Single User Action | Planned .feature Path | UI Status | Done |
|---|---|---|---|---|---|---|---|
| GUIDE-DASH-VIEW | guide | dashboard | Student Guide console → "Dashboard" | View the guide dashboard | `docs/flows/guide/dashboard/view-guide-home.feature` | LIVE | [x] |
| GUIDE-LEADS-VIEW | guide | leads | Guide console → "Leads" | Browse available leads | `docs/flows/guide/leads/view-leads.feature` | LIVE | [x] |
| GUIDE-LEADS-SHARE | guide | leads | Guide console → "Leads" → "Share my contact" | Share contact details for a lead | `docs/flows/guide/leads/share-contact.feature` | LIVE | [x] |
| GUIDE-OFFERS-VIEW | guide | offers | Guide console → "Offers" | View offers | `docs/flows/guide/offers/view-offers.feature` | LIVE | [x] |
| GUIDE-OFFERS-CREATE | guide | offers | Guide console → "Offers" → send offer form | Send an offer to a student | `docs/flows/guide/offers/send-offer.feature` | LIVE | [x] |
| GUIDE-OFFERS-WITHDRAW | guide | offers | Guide console → "Offers" → "Withdraw" | Withdraw an offer | `docs/flows/guide/offers/withdraw-offer.feature` | LIVE | [x] |
| GUIDE-MYCOLLEGES-VIEW | guide | my-colleges | Guide console → "My Colleges" | View colleges linked to the guide | `docs/flows/guide/my-colleges/view-my-colleges.feature` | LIVE | [x] |
| GUIDE-MYCOLLEGES-ADD | guide | my-colleges | Guide console → "My Colleges" → add college | Request to add a college | `docs/flows/guide/my-colleges/request-add-college.feature` | LIVE | [x] |
| GUIDE-WALLET-VIEW | guide | wallet | Guide console → "Wallet" | View wallet balance and ledger | `docs/flows/guide/wallet/view-wallet.feature` | LIVE | [x] |
| GUIDE-WALLET-BUY | guide | wallet | Guide console → "Wallet" → buy credits | Buy guide credits | `docs/flows/guide/wallet/buy-credits.feature` | LIVE | [x] |
| GUIDE-CRM-VIEW | guide | crm | Guide console → "Students" | View guided students | `docs/flows/guide/crm/view-students.feature` | LIVE | [x] |
| GUIDE-CRM-NOTE | guide | crm | Student detail → add note | Add a note to a student | `docs/flows/guide/crm/add-note.feature` | LIVE | [x] |
| GUIDE-CRM-CALL | guide | crm | Student detail → log call | Log a call with a student | `docs/flows/guide/crm/log-call.feature` | LIVE | [x] |
| GUIDE-CRM-STAGE | guide | crm | Student detail → move stage | Move a student to another stage | `docs/flows/guide/crm/move-stage.feature` | LIVE | [x] |
| GUIDE-CRM-PROFILE | guide | crm | Student detail → save profile fields | Save a student's profile details | `docs/flows/guide/crm/save-student-profile.feature` | LIVE | [x] |
| GUIDE-CRM-NOTIFY | guide | crm | Student detail → notify student | Notify a student | `docs/flows/guide/crm/notify-student.feature` | LIVE | [x] |
| GUIDE-CRM-COMPLETE | guide | crm | Student detail → complete guidance | Mark guidance as complete | `docs/flows/guide/crm/complete-guidance.feature` | LIVE | [x] |
| GUIDE-ASSIST-NOTE | guide | assist | Guide console → "Assist Workspace" → send note | Send an assist note to a student | `docs/flows/guide/assist/send-note.feature` | LIVE | [x] |
| GUIDE-VERIFY-AGREEMENT | guide | verification | Guide console → "Verification" → accept agreement checkboxes | Accept the guide agreements | `docs/flows/guide/verification/accept-agreements.feature` | LIVE | [x] |
| GUIDE-VERIFY-SUBMIT | guide | verification | Guide console → "Verification" → submit documents | Submit guide verification documents | `docs/flows/guide/verification/submit-verification.feature` | LIVE | [x] |
| GUIDE-PROFILE-SAVE | guide | profile | Guide console → "Profile" → save | Save the guide profile | `docs/flows/guide/profile/save-profile.feature` | LIVE | [x] |
| GUIDE-REFERRAL-CREATE | guide | referrals | Guide console → "Student Connect" → "Create referral code" | Create a referral code | `docs/flows/guide/referrals/create-referral-code.feature` | LIVE | [x] |
| GUIDE-INVOICES-VIEW | guide | invoices | Guide console → "Payable Invoices" | View guide invoices | `docs/flows/guide/invoices/view-invoices.feature` | LIVE | [x] |
| GUIDE-EXTERNAL-SUBMIT | guide | external-admissions | Guide console → "External Admissions" → "Submit for review (500 credits)" | Submit an external admission claim | `docs/flows/guide/external-admissions/submit-claim.feature` | LIVE | [x] |

## College partner pages and actions (`college`)

| Flow ID | Role | Area | Screen / Tab Path | Single User Action | Planned .feature Path | UI Status | Done |
|---|---|---|---|---|---|---|---|
| COLL-OVERVIEW-VIEW | college | overview | College dashboard → "Overview" | View the college overview summary | `docs/flows/college/overview/view-college-summary.feature` | LIVE | [x] |
| COLL-ANALYTICS-VIEW | college | analytics | College dashboard → "Analytics" | View dashboard analytics | `docs/flows/college/analytics/view-analytics.feature` | LIVE | [x] |
| COLL-PROFILE-EDIT | college | profile | College dashboard → "My Profile" → edit section → "Save changes" | Edit and save a profile section | `docs/flows/college/profile/save-profile-section.feature` | LIVE | [x] |
| COLL-PROFILE-CANCEL | college | profile | College dashboard → "My Profile" → "Cancel" | Discard profile edits | `docs/flows/college/profile/discard-profile-edits.feature` | LIVE | [x] |
| COLL-PROFILE-SUBMIT-VERIFY | college | profile | College dashboard → verification prompt → submit | Submit the profile for verification | `docs/flows/college/profile/submit-for-verification.feature` | LIVE | [x] |
| COLL-APPS-VIEW | college | applications | College dashboard → "Applications" | View incoming applications | `docs/flows/college/applications/view-applications.feature` | LIVE | [x] |
| COLL-APPS-DETAILS | college | applications | College dashboard → "Applications" → application row | Open an applicant's details | `docs/flows/college/applications/view-applicant-details.feature` | LIVE | [x] |
| COLL-APPS-OFFER | college | applications | College dashboard → "Applications" → offer action | Send an offer to an applicant | `docs/flows/college/applications/send-offer.feature` | LIVE | [x] |
| COLL-ADMISSIONS-VIEW | college | admissions | College dashboard → "Admissions" | View confirmed admissions | `docs/flows/college/admissions/view-admissions.feature` | LIVE | [x] |
| COLL-ADMISSIONS-REVEAL | college | admissions | College dashboard → "Admissions" → reveal student details | Reveal a confirmed student's details | `docs/flows/college/admissions/reveal-student-details.feature` | LIVE | [x] |
| COLL-SEATS-VIEW | college | seats | College dashboard → "Seats" | View seat matrix | `docs/flows/college/seats/view-seats.feature` | LIVE | [x] |
| COLL-SEATS-SAVE | college | seats | College dashboard → "Seats" → save | Update seat counts | `docs/flows/college/seats/update-seats.feature` | LIVE | [x] |
| COLL-REVIEWS-VIEW | college | reviews | College dashboard → "Reviews" | View college reviews | `docs/flows/college/reviews/view-reviews.feature` | LIVE | [x] |
| COLL-REVIEWS-RESPOND | college | reviews | College dashboard → "Reviews" → respond | Respond to a review | `docs/flows/college/reviews/respond-to-review.feature` | LIVE | [x] |
| COLL-QUESTIONS-VIEW | college | questions | College dashboard → "Questions" | View student questions | `docs/flows/college/questions/view-questions.feature` | LIVE | [x] |
| COLL-QUESTIONS-REPLY | college | questions | College dashboard → "Questions" → reply | Answer a student question | `docs/flows/college/questions/reply-to-question.feature` | LIVE | [x] |
| COLL-GUIDE-OFFER-APPROVE | college | guide-offers | College dashboard → "Guide Offers" → approve | Approve a guide offer | `docs/flows/college/guide-offers/approve-guide-offer.feature` | LIVE | [x] |
| COLL-GUIDE-OFFER-REJECT | college | guide-offers | College dashboard → "Guide Offers" → reject | Reject a guide offer | `docs/flows/college/guide-offers/reject-guide-offer.feature` | LIVE | [x] |
| COLL-GUIDE-REQUEST-APPROVE | college | guide-requests | College dashboard → "Guide Requests" → approve | Approve a guide request | `docs/flows/college/guide-requests/approve-guide-request.feature` | LIVE | [x] |
| COLL-GUIDE-REQUEST-REJECT | college | guide-requests | College dashboard → "Guide Requests" → reject | Reject a guide request | `docs/flows/college/guide-requests/reject-guide-request.feature` | LIVE | [x] |
| COLL-EXTERNAL-SUBMIT | college | external-admissions | College dashboard → "External Admissions" → submit | Submit an external admission | `docs/flows/college/external-admissions/submit-external-admission.feature` | LIVE | [x] |
| COLL-GROWTH-VIEW | college | growth | College dashboard → "Growth" | View growth level and benefits | `docs/flows/college/growth/view-growth.feature` | LIVE | [x] |
| COLL-GROWTH-UNLOCK | college | growth | College dashboard → "Growth" → unlock benefit | Unlock a growth benefit | `docs/flows/college/growth/unlock-growth-benefit.feature` | LIVE | [x] |
| COLL-SPONSOR-CAMPAIGN | college | sponsor | College dashboard → "Sponsorship" → campaign wizard | Create a sponsorship campaign | `docs/flows/college/sponsor/create-campaign.feature` | LIVE | [x] |
| COLL-SPONSOR-PAUSE | college | sponsor | College dashboard → "Sponsorship" → pause campaign | Pause a sponsorship campaign | `docs/flows/college/sponsor/pause-campaign.feature` | LIVE | [x] |
| COLL-SPONSOR-RESUME | college | sponsor | College dashboard → "Sponsorship" → resume campaign | Resume a sponsorship campaign | `docs/flows/college/sponsor/resume-campaign.feature` | LIVE | [x] |
| COLL-SPONSOR-CANCEL | college | sponsor | College dashboard → "Sponsorship" → cancel campaign | Cancel a sponsorship campaign | `docs/flows/college/sponsor/cancel-campaign.feature` | LIVE | [x] |
| COLL-BILLING-TOPUP | college | billing | College dashboard → "Billing" → top up | Buy college credits | `docs/flows/college/billing/top-up-credits.feature` | LIVE | [x] |
| COLL-BILLING-INVOICE | college | billing | College dashboard → "Billing" → invoice → "View" | View a billing invoice | `docs/flows/college/billing/view-invoice.feature` | LIVE | [x] |
| COLL-COMPLIANCE-VIEW | college | compliance | College dashboard → "Compliance" | View compliance status | `docs/flows/college/compliance/view-compliance.feature` | LIVE | [x] |
| COLL-REFUND-CENTRE | college | refund-centre | College dashboard → "Refund Centre" | View and act on refund requests | `docs/flows/college/refund-centre/view-refunds.feature` | LIVE | [x] |
| COLL-WAITING-LIST | college | waiting-list | College dashboard → "Waiting List" | View the waiting list | `docs/flows/college/waiting-list/view-waiting-list.feature` | LIVE | [x] |
| COLL-CERT-RETURNS | college | certificate-returns | College dashboard → "Certificate Returns" | Record a certificate return | `docs/flows/college/certificate-returns/record-certificate-return.feature` | LIVE | [x] |

## Support console pages and actions (`support`)

| Flow ID | Role | Area | Screen / Tab Path | Single User Action | Planned .feature Path | UI Status | Done |
|---|---|---|---|---|---|---|---|
| SUP-COL-VIEW | support | colleges | Support console → "College Management" | Search and view colleges | `docs/flows/support/colleges/search-colleges.feature` | LIVE | [x] |
| SUP-COL-APPROVE | support | colleges | College row → approve | Approve a college | `docs/flows/support/colleges/approve-college.feature` | LIVE | [x] |
| SUP-COL-CORRECTION | support | colleges | College row → request correction | Request a correction from a college | `docs/flows/support/colleges/request-correction.feature` | LIVE | [x] |
| SUP-COL-EDIT | support | colleges | College row → "Edit full profile" → save | Edit a college profile on its behalf | `docs/flows/support/colleges/edit-college-profile.feature` | LIVE | [x] |
| SUP-GUIDE-VIEW | support | guides | Support console → "Guides" | Search and view guides | `docs/flows/support/guides/view-guides.feature` | LIVE | [x] |
| SUP-GUIDE-CREATE | support | guides | Guides → "New guide" | Create a guide account | `docs/flows/support/guides/create-guide.feature` | LIVE | [x] |
| SUP-GUIDE-EDIT | support | guides | Guides → edit → save | Edit a guide | `docs/flows/support/guides/edit-guide.feature` | LIVE | [x] |
| SUP-GUIDE-DELETE | support | guides | Guides → delete → confirm | Delete a guide | `docs/flows/support/guides/delete-guide.feature` | LIVE | [x] |
| SUP-GUIDE-APPROVE | support | guides | Guides → guide verification approve | Approve guide verification | `docs/flows/support/guides/approve-verification.feature` | LIVE | [x] |
| SUP-SPONSOR-VIEW | support | sponsor-campaigns | Support console → "Sponsor Campaigns" | Review sponsorship campaigns | `docs/flows/support/sponsor-campaigns/view-campaigns.feature` | LIVE | [x] |
| SUP-SPONSOR-APPROVE | support | sponsor-campaigns | Sponsor campaign → approve | Approve a sponsorship campaign | `docs/flows/support/sponsor-campaigns/approve-campaign.feature` | LIVE | [x] |
| SUP-SPONSOR-REJECT | support | sponsor-campaigns | Sponsor campaign → reject | Reject a sponsorship campaign | `docs/flows/support/sponsor-campaigns/reject-campaign.feature` | LIVE | [x] |
| SUP-QUESTIONS-VIEW | support | questions | Support console → "Questions" | View support tickets | `docs/flows/support/questions/view-tickets.feature` | LIVE | [x] |
| SUP-QUESTIONS-RESOLVE | support | questions | Ticket → "Mark resolved" | Mark a support ticket resolved | `docs/flows/support/questions/resolve-ticket.feature` | LIVE | [x] |
| SUP-REVIEWS-MODERATE | support | reviews | Support console → "Reviews" | Moderate reviews | `docs/flows/support/reviews/moderate-review.feature` | LIVE | [x] |
| SUP-KYC-VERIFY | support | kyc | Support console → "KYC Queue" → verify | Verify a KYC document | `docs/flows/support/kyc/verify-document.feature` | LIVE | [x] |
| SUP-KYC-REJECT | support | kyc | Support console → "KYC Queue" → reject | Reject a KYC document | `docs/flows/support/kyc/reject-document.feature` | LIVE | [x] |
| SUP-SLA-VERIFY | support | sla | Support console → "SLA Queue" → verify | Verify a service-level claim | `docs/flows/support/sla/verify-sla-claim.feature` | LIVE | [x] |
| SUP-SLA-REJECT | support | sla | Support console → "SLA Queue" → reject | Reject a service-level claim | `docs/flows/support/sla/reject-sla-claim.feature` | LIVE | [x] |
| SUP-REFUND-RECOMMEND | support | refunds | Support console → "Refund Queue" → record recommendation | Record a refund recommendation | `docs/flows/support/refunds/record-recommendation.feature` | LIVE | [x] |
| SUP-CREATIVE-APPROVE | support | creatives | Support console → "Creatives" → approve | Approve a sponsor creative | `docs/flows/support/creatives/approve-creative.feature` | LIVE | [x] |
| SUP-CREATIVE-REJECT | support | creatives | Support console → "Creatives" → reject | Reject a sponsor creative | `docs/flows/support/creatives/reject-creative.feature` | LIVE | [x] |
| SUP-DISPUTE-RECOMMEND | support | disputes | Support console → "Credit Disputes" → "Recommend" | Recommend a decision on a credit dispute | `docs/flows/support/disputes/recommend-resolution.feature` | LIVE | [x] |
| SUP-EXTERNAL-REVIEW | support | external | Support console → "External Admissions" → verify | Review an external admission | `docs/flows/support/external-admissions/review-claim.feature` | LIVE | [x] |
| SUP-EXTDISPUTE-VIEW | support | external-disputes | Support console → "External Disputes" | View external admission disputes | `docs/flows/support/external-disputes/view-disputes.feature` | LIVE | [x] |
| SUP-GRIEVANCE-RESOLVE | support | grievances | Support console → "Academic Grievances" | Resolve an academic grievance | `docs/flows/support/grievances/resolve-grievance.feature` | LIVE | [x] |
| SUP-NILA-APPROVE | support | nila | Support console → "NILA Review" → "Approve and publish" | Approve and publish a NILA knowledge answer | `docs/flows/support/nila/approve-nila-answer.feature` | LIVE | [x] |
| SUP-NILA-REJECT | support | nila | Support console → "NILA Review" → "Reject" | Reject a NILA knowledge answer | `docs/flows/support/nila/reject-nila-answer.feature` | LIVE | [x] |
| SUP-NILA-KB-SAVE | support | nila | Support console → "NILA Review" → save knowledge entry | Add or update a NILA knowledge entry | `docs/flows/support/nila/save-knowledge-entry.feature` | LIVE | [x] |

## Super Admin console pages and actions (`admin`)

| Flow ID | Role | Area | Screen / Tab Path | Single User Action | Planned .feature Path | UI Status | Done |
|---|---|---|---|---|---|---|---|
| ADM-OVERVIEW-VIEW | admin | overview | Admin Dashboard → "Overview" | View admin overview metrics | `docs/flows/admin/overview/view-admin-home.feature` | LIVE | [x] |
| ADM-STUDENT-VIEW | admin | students | Admin Dashboard → "Students" | Search and view students | `docs/flows/admin/students/search-students.feature` | LIVE | [x] |
| ADM-STUDENT-SUSPEND | admin | students | Student row → suspend → confirm | Suspend a student account | `docs/flows/admin/students/suspend-student.feature` | LIVE | [x] |
| ADM-STUDENT-RESTORE | admin | students | Student row → restore | Restore a suspended student | `docs/flows/admin/students/restore-student.feature` | LIVE | [x] |
| ADM-STUDENT-QUESTION | admin | students | Student row → "Raise question" | Raise a question for a student | `docs/flows/admin/students/raise-question.feature` | LIVE | [x] |
| ADM-COLLEGE-VIEW | admin | colleges | Admin Dashboard → "College Directory" → "Directory" | Search and view colleges | `docs/flows/admin/colleges/search-colleges.feature` | LIVE | [x] |
| ADM-COLLEGE-CREATE | admin | colleges | College Directory → "Add college" wizard → save | Create a college with the full form | `docs/flows/admin/colleges/add-college.feature` | LIVE | [x] |
| ADM-COLLEGE-EDIT | admin | colleges | College row → "Edit full profile" → save | Edit a college's full profile | `docs/flows/admin/colleges/edit-college.feature` | LIVE | [x] |
| ADM-COLLEGE-APPROVE | admin | colleges | College row → approve | Approve a college | `docs/flows/admin/colleges/approve-college.feature` | LIVE | [x] |
| ADM-COLLEGE-CORRECTION | admin | colleges | College row → request correction | Request a correction from a college | `docs/flows/admin/colleges/request-correction.feature` | LIVE | [x] |
| ADM-COLLEGE-PUBLISH | admin | colleges | College row → publish / unpublish | Publish or unpublish a college profile | `docs/flows/admin/colleges/publish-college.feature` | LIVE | [x] |
| ADM-COLLEGE-SUSPEND | admin | colleges | College row → suspend → confirm | Suspend a college | `docs/flows/admin/colleges/suspend-college.feature` | LIVE | [x] |
| ADM-COLLEGE-RESTORE | admin | colleges | College row → restore | Restore a suspended college | `docs/flows/admin/colleges/restore-college.feature` | LIVE | [x] |
| ADM-COLLEGE-RESET-PW | admin | colleges | College row → reset password | Reset a college account password | `docs/flows/admin/colleges/reset-college-password.feature` | LIVE | [x] |
| ADM-COLLEGE-DELETE | admin | colleges | College row → delete → confirm | Delete a college | `docs/flows/admin/colleges/delete-college.feature` | LIVE | [x] |
| ADM-COLLEGE-CLASSIFY | admin | colleges | College → classification editor → save | Classify a college's ownership and category | `docs/flows/admin/colleges/classify-college.feature` | LIVE | [x] |
| ADM-PARTNER-REQ-VIEW | admin | colleges | College Directory → "College Requests" | View college requests | `docs/flows/admin/colleges/view-partner-requests.feature` | LIVE | [x] |
| ADM-PARTNER-REQ-APPROVE | admin | colleges | College request → approve | Approve a college request | `docs/flows/admin/colleges/approve-partner-request.feature` | LIVE | [x] |
| ADM-PARTNER-REQ-REJECT | admin | colleges | College request → reject | Reject a college request | `docs/flows/admin/colleges/reject-partner-request.feature` | LIVE | [x] |
| ADM-PARTNER-REQ-CONTACT | admin | colleges | College request → mark contacted | Mark a college request contacted | `docs/flows/admin/colleges/mark-partner-request-contacted.feature` | LIVE | [x] |
| ADM-GUIDE-ROUTING-ADD | admin | guide-routing | College Directory → "Guide Routing" → add rule | Add a guide routing rule | `docs/flows/admin/guide-routing/add-rule.feature` | LIVE | [x] |
| ADM-GUIDE-ROUTING-OFF | admin | guide-routing | Guide Routing → deactivate rule | Deactivate a guide routing rule | `docs/flows/admin/guide-routing/deactivate-rule.feature` | LIVE | [x] |
| ADM-APPS-VIEW | admin | applications | Admin Dashboard → "Applications" | View all applications | `docs/flows/admin/applications/view-applications.feature` | LIVE | [x] |
| ADM-PAYMENTS-VIEW | admin | payments | Admin Dashboard → "Payments" | View payments | `docs/flows/admin/payments/view-payments.feature` | LIVE | [x] |
| ADM-REFUND-APPROVE | admin | payments | Payments → refund request → approve | Approve a refund request | `docs/flows/admin/payments/approve-refund.feature` | LIVE | [x] |
| ADM-REFUND-REJECT | admin | payments | Payments → refund request → reject | Reject a refund request | `docs/flows/admin/payments/reject-refund.feature` | LIVE | [x] |
| ADM-TRUST-VIEW | admin | trust | Admin Dashboard → "Trust & Payouts" | View trust and payout settings | `docs/flows/admin/trust/view-trust.feature` | LIVE | [x] |
| ADM-TRUST-SAVE | admin | trust | Trust & Payouts → edit weights → save | Save trust rule weights | `docs/flows/admin/trust/save-trust-rules.feature` | LIVE | [x] |
| ADM-TRUST-PAYOUT-APPROVE | admin | trust | Trust & Payouts → payout request → approve | Approve a payout | `docs/flows/admin/trust/approve-payout.feature` | LIVE | [x] |
| ADM-TRUST-PAYOUT-SETTLE | admin | trust | Trust & Payouts → payout request → settle | Settle a payout | `docs/flows/admin/trust/settle-payout.feature` | LIVE | [x] |
| ADM-PRICING-SAVE | admin | pricing | Admin Dashboard → "Pricing Master" → save | Save pricing settings | `docs/flows/admin/pricing/save-pricing.feature` | LIVE | [x] |
| ADM-CONTRACT-EDIT | admin | contracts | Admin Dashboard → "Partner Contracts" → edit | Edit a partner contract | `docs/flows/admin/contracts/edit-contract.feature` | LIVE | [x] |
| ADM-CONTRACT-CLEAR | admin | contracts | Partner Contracts → "Clear contract" | Clear a partner contract | `docs/flows/admin/contracts/clear-contract.feature` | LIVE | [x] |
| ADM-GROWTH-LEVELS | admin | growth | Admin Dashboard → "Growth" → edit levels → save | Save growth level definitions | `docs/flows/admin/growth/save-growth-levels.feature` | LIVE | [x] |
| ADM-GROWTH-METRICS | admin | growth | Growth → edit metrics → save | Save growth metric definitions | `docs/flows/admin/growth/save-growth-metrics.feature` | LIVE | [x] |
| ADM-SPONSOR-VIEW | admin | sponsor-campaigns | Admin Dashboard → "Sponsor Campaigns" | Review sponsorship campaigns | `docs/flows/admin/sponsor-campaigns/view-campaigns.feature` | LIVE | [x] |
| ADM-SPONSOR-APPROVE | admin | sponsor-campaigns | Sponsor campaign → approve | Approve a sponsorship campaign | `docs/flows/admin/sponsor-campaigns/approve-campaign.feature` | LIVE | [x] |
| ADM-SPONSOR-REJECT | admin | sponsor-campaigns | Sponsor campaign → reject | Reject a sponsorship campaign | `docs/flows/admin/sponsor-campaigns/reject-campaign.feature` | LIVE | [x] |
| ADM-SCHEMA-FIELD-ADD | admin | catalog | Admin Dashboard → "Profile Schema" → add field | Add a profile form field | `docs/flows/admin/catalog/add-profile-field.feature` | LIVE | [x] |
| ADM-SCHEMA-FIELD-SAVE | admin | catalog | Profile Schema → field → save | Save a profile form field | `docs/flows/admin/catalog/save-profile-field.feature` | LIVE | [x] |
| ADM-SCHEMA-FIELD-DISABLE | admin | catalog | Profile Schema → field → disable | Disable a profile form field | `docs/flows/admin/catalog/disable-profile-field.feature` | LIVE | [x] |
| ADM-SCHEMA-SECTION-SAVE | admin | catalog | Profile Schema → section → save | Save a profile section | `docs/flows/admin/catalog/save-profile-section.feature` | LIVE | [x] |
| ADM-SCHEMA-SECTION-DISABLE | admin | catalog | Profile Schema → section → disable | Disable a profile section | `docs/flows/admin/catalog/disable-profile-section.feature` | LIVE | [x] |
| ADM-CATEGORY-ADD | admin | catalog | Admin Dashboard → "Categories" → add category | Add a college category | `docs/flows/admin/catalog/add-category.feature` | LIVE | [x] |
| ADM-CATEGORY-EDIT | admin | catalog | Categories → edit → save | Edit a college category | `docs/flows/admin/catalog/edit-category.feature` | LIVE | [x] |
| ADM-CATEGORY-DELETE | admin | catalog | Categories → delete → confirm | Delete a college category | `docs/flows/admin/catalog/delete-category.feature` | LIVE | [x] |
| ADM-COURSE-CREATE | admin | catalog | Admin Dashboard → "Course Catalog" → add course | Add a course to the catalog | `docs/flows/admin/catalog/add-course.feature` | LIVE | [x] |
| ADM-COURSE-EDIT | admin | catalog | Course Catalog → course → edit → save | Edit a catalog course | `docs/flows/admin/catalog/edit-course.feature` | LIVE | [x] |
| ADM-COURSE-STATE | admin | catalog | Course Catalog → change course state | Publish or retire a catalog course | `docs/flows/admin/catalog/change-course-state.feature` | LIVE | [x] |
| ADM-GUIDEVERIFY-VIEW | admin | guide-verification | Admin Dashboard → "Guide Verification" | View guide verification queue | `docs/flows/admin/guide-verification/view-queue.feature` | LIVE | [x] |
| ADM-GUIDEVERIFY-APPROVE | admin | guide-verification | Guide verification → approve | Approve a guide verification | `docs/flows/admin/guide-verification/approve-guide.feature` | LIVE | [x] |
| ADM-GUIDEVERIFY-CORRECTION | admin | guide-verification | Guide verification → request correction | Request a correction from a guide | `docs/flows/admin/guide-verification/request-correction.feature` | LIVE | [x] |
| ADM-GUIDEVERIFY-REJECT | admin | guide-verification | Guide verification → reject | Reject a guide verification | `docs/flows/admin/guide-verification/reject-guide.feature` | LIVE | [x] |
| ADM-REVIEWS-MODERATE | admin | reviews | Admin Dashboard → "Reviews" | Moderate a college review | `docs/flows/admin/reviews/moderate-review.feature` | LIVE | [x] |
| ADM-QUESTIONS-VIEW | admin | questions | Admin Dashboard → "Questions" | View support tickets | `docs/flows/admin/questions/view-tickets.feature` | LIVE | [x] |
| ADM-QUESTIONS-RESOLVE | admin | questions | Ticket → "Mark resolved" | Mark a support ticket resolved | `docs/flows/admin/questions/resolve-ticket.feature` | LIVE | [x] |
| ADM-QUESTIONS-SENT | admin | questions | Questions → sent questions | View sent questions | `docs/flows/admin/questions/view-sent-questions.feature` | LIVE | [x] |
| ADM-PARTNER-VIEW | admin | partners | Admin Dashboard → "Landing Page" | View landing partners and the hero image | `docs/flows/admin/partners/view-partners.feature` | LIVE | [x] |
| ADM-PARTNER-ADD | admin | partners | Landing Page → add partner → save | Add a landing partner | `docs/flows/admin/partners/add-partner.feature` | LIVE | [x] |
| ADM-PARTNER-EDIT | admin | partners | Landing Page → edit → save | Edit a landing partner | `docs/flows/admin/partners/edit-partner.feature` | LIVE | [x] |
| ADM-PARTNER-DELETE | admin | partners | Landing Page → delete → confirm | Delete a landing partner | `docs/flows/admin/partners/delete-partner.feature` | LIVE | [x] |
| ADM-PARTNER-LOGO | admin | partners | Landing Page → replace logo | Upload a partner logo | `docs/flows/admin/partners/upload-logo.feature` | LIVE | [x] |
| ADM-PARTNER-ORDER | admin | partners | Landing Page → move up / move down | Reorder a landing partner | `docs/flows/admin/partners/reorder-partners.feature` | LIVE | [x] |
| ADM-HERO-UPLOAD | admin | partners | Admin Dashboard → "Landing Page" → upload image | Upload the landing hero image | `docs/flows/admin/partners/upload-hero-image.feature` | LIVE | [x] |
| ADM-HERO-REMOVE | admin | partners | Landing Page → "Remove" → confirm | Remove the landing hero image | `docs/flows/admin/partners/remove-hero-image.feature` | LIVE | [x] |
| ADM-ANALYTICS-VIEW | admin | analytics | Admin Dashboard → "Analytics" | View admin analytics | `docs/flows/admin/analytics/view-analytics.feature` | LIVE | [x] |
| ADM-INCIDENT-VIEW | admin | incidents | Admin Dashboard → "Incidents" → row | Open an incident detail | `docs/flows/admin/incidents/view-incident.feature` | LIVE | [x] |
| ADM-INCIDENT-RESOLVE | admin | incidents | Incident detail → "Mark resolved" | Mark an incident resolved | `docs/flows/admin/incidents/mark-resolved.feature` | LIVE | [x] |
| ADM-INCIDENT-IGNORE | admin | incidents | Incident detail → "Ignore" | Ignore an incident | `docs/flows/admin/incidents/ignore-incident.feature` | LIVE | [x] |
| ADM-INCIDENT-REOPEN | admin | incidents | Incident detail → "Reopen" | Reopen an incident | `docs/flows/admin/incidents/reopen-incident.feature` | LIVE | [x] |
| ADM-AUDIT-VIEW | admin | audit-log | Admin Dashboard → "Audit Log" | Filter and view the audit log | `docs/flows/admin/audit-log/view-audit-log.feature` | LIVE | [x] |
| ADM-USER-CREATE | admin | users | Admin Dashboard → "Staff" → "New account" | Create a staff account | `docs/flows/admin/users/create-account.feature` | LIVE | [x] |
| ADM-USER-EDIT | admin | users | Staff → edit → save | Edit a staff account | `docs/flows/admin/users/edit-account.feature` | LIVE | [x] |
| ADM-USER-DELETE | admin | users | Staff → delete → confirm | Delete a staff account | `docs/flows/admin/users/delete-account.feature` | LIVE | [x] |
| ADM-LOGINATTEMPTS-VIEW | admin | login-attempts | Admin Dashboard → "Login Attempts" | Filter and view login attempts | `docs/flows/admin/login-attempts/view-login-attempts.feature` | LIVE | [x] |
| ADM-SITE-EDIT | admin | site-pages | Admin Dashboard → "Site Pages" → "Contact & Grievances" / "Terms & Conditions" / "Privacy Notice" / "Refund Policy" / "Fee & Charges" / "Service Levels" / "Guide Agreement" | Edit a site page | `docs/flows/admin/site-pages/edit-page.feature` | LIVE | [x] |
| ADM-SITE-PUBLISH | admin | site-pages | Site page editor → save/publish | Publish a site page version | `docs/flows/admin/site-pages/publish-page.feature` | LIVE | [x] |
| ADM-SITE-DISCARD | admin | site-pages | Site page editor → discard | Discard site page edits | `docs/flows/admin/site-pages/discard-page-edits.feature` | LIVE | [x] |
| ADM-SITE-PREVIEW | admin | site-pages | Site page editor → preview | Preview a site page | `docs/flows/admin/site-pages/preview-page.feature` | LIVE | [x] |
| ADM-EXTERNAL-APPROVE | admin | external-admissions | Admin Dashboard → "External Approvals" → approve | Approve an external admission | `docs/flows/admin/external-admissions/approve-claim.feature` | LIVE | [x] |
| ADM-EXTERNAL-REJECT | admin | external-admissions | External Approvals → reject | Reject an external admission | `docs/flows/admin/external-admissions/reject-claim.feature` | LIVE | [x] |
| ADM-EXTERNAL-SWEEP | admin | external-admissions | No screen present | Trigger the external admission sweep | `docs/flows/admin/external-admissions/run-sweep.feature` | MISSING-UI | [x] |
| ADM-EXTDISPUTE-RESOLVE | admin | external-disputes | Admin Dashboard → "External Disputes" → uphold/reject | Decide an external admission dispute | `docs/flows/admin/external-disputes/resolve-dispute.feature` | LIVE | [x] |
| ADM-NILA-APPROVE | admin | nila | Admin Dashboard → "NILA Unanswered Queries" → "Approve and publish" | Approve an unanswered NILA question | `docs/flows/admin/nila/approve-unanswered.feature` | LIVE | [x] |
| ADM-NILA-REJECT | admin | nila | Admin Dashboard → "NILA Unanswered Queries" → "Reject" | Reject an unanswered NILA question | `docs/flows/admin/nila/reject-unanswered.feature` | LIVE | [x] |

## Legacy catch-all stubs to replace

These older prose specs bundle several actions behind one role-wide document. Keep them until every `.feature` listed above for that role exists, then mark them `SUPERSEDED` in `docs/flows/TRACEABILITY.md` (never delete silently):

- `docs/flows/admin/superadmin-console.md` → superseded by `docs/flows/admin/**` `.feature` files.
- `docs/flows/support/support-console.md` → superseded by `docs/flows/support/**` `.feature` files.

Domain spine/leaf specs under `docs/flows/{admissions,billing,catalog,engagement,external-admissions,governance,guide,identity,mobile,partners,platform,student,trustscore}/` are behaviour specs, not role catch-alls, and stay as they are.
