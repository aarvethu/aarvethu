// company.ts — the single source for who operates AARVETHU and how to reach
// them. Every public surface that prints an address, a phone number or a mailbox
// reads from here, so /contact, the footer and any future page cannot disagree
// with each other or with the seeded legal documents.
//
// Why a module instead of inline copy (user-directed 2026-10-13): these details
// are legally load-bearing. The Consumer Protection (E-Commerce) Rules 2020 and
// the IT Rules 2021 both require the operator, its grievance officer and its
// response timelines to be published, and the DPDP Act requires the grievance
// contact to appear inside the privacy notice itself. Until this module the
// footer printed one mailbox, /contact did not exist, and the phone number,
// refund address and grievance address existed only inside a SQL seed — published
// nowhere a visitor could find.
//
// These values mirror the Refund Policy and Privacy Notice rows that
// 082_legal_document_publication.sql publishes. When any of them changes, the
// same change must land in the legal document content as a new version — a
// published notice is versioned, so it is never edited in place.

// The legal entity that operates the platform.
export const COMPANY_LEGAL_NAME = 'Garden Greens Private Limited';
export const COMPANY_TRADING_NAME = 'AARVETHU';

// Registered office. Printed on /contact as the place to serve a notice by post.
export const COMPANY_REGISTERED_OFFICE = 'Ramanathapuram, Tamil Nadu, India';

// General support: the first place a student, parent or college is pointed to.
export const COMPANY_SUPPORT_EMAIL = 'support.gardengreens.official@gmail.com';
export const COMPANY_SUPPORT_PHONE = '8825454486';
export const COMPANY_SUPPORT_HOURS = 'Monday to Saturday, 10:00–19:00 IST';

/** The Grievance Officer named under the DPDP Act §5(9) and the IT Rules 2021. */
export const GRIEVANCE_OFFICER_DESIGNATION = 'Grievance Officer';
export const GRIEVANCE_OFFICER_EMAIL = 'grievance@aarvethu.com';
/** Acknowledgement and resolution targets, mirroring the Privacy Notice §7. */
export const GRIEVANCE_ACK_DAYS = '2 working days';
export const GRIEVANCE_RESOLVE_DAYS = '30 days';

/** Refunds sit with their own mailbox so payment mail is not mixed with support. */
export const REFUND_EMAIL = 'refund@aarvethu.com';

/** A mailto: link for the support address, with a pre-filled subject. */
export const supportMailto = (subject = 'AARVETHU support request') =>
  `mailto:${COMPANY_SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;

export const grievanceMailto = () =>
  `mailto:${GRIEVANCE_OFFICER_EMAIL}?subject=${encodeURIComponent(
    'Grievance — please reference my email address and the date of the issue',
  )}`;