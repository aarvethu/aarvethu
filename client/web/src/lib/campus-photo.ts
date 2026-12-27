// campus-photo.ts — shared representative campus photo pool + deterministic pick.
//
// §6.1c (landing) / §6.1e (dashboard): no `image` column exists yet, so every
// card photo slot shows a stable Unsplash stock campus image chosen by an
// FNV-1a hash of the college id (the same college always shows the same photo).
// These are REPRESENTATIVE stock images — NOT the real campus — and the slot
// upgrades automatically once a real image_url column lands. Shared by the
// landing "Popular" rail and the student dashboard "Recommended" grid.

export const CAMPUS_POOL = [
  '/images/hero-campus.webp',
  '/images/campus/main-block.webp',
  '/images/campus/library.webp',
  '/images/campus/laboratory.webp',
  '/images/campus/hostel.webp',
];

// Deterministic pick: FNV-1a hash of the college id → stable pool index.
export function campusPhoto(id: string): string {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return CAMPUS_POOL[Math.abs(h) % CAMPUS_POOL.length];
}

// collegeImage is the single source for a college's display photo: the college's
// OWN uploaded building image (image_url, migration 032) when present, else the
// deterministic stock campus photo (§6.1c precedent). Every card + profile image
// slot renders through this so an upload propagates everywhere at once.
// 4:3 crop is applied by the caller via object-cover (§6.1k standard size).
export function collegeImage(id: string, imageUrl?: string): string {
  const url = imageUrl?.trim() ?? '';
  // Ignore legacy/broken asset paths (e.g. Lovable `/__l5e/` placeholders) so
  // every card always resolves to a real renderable cover image.
  const valid = url !== '' && !url.startsWith('/__l5e/') && (url.startsWith('/') || url.startsWith('https://'));
  return valid ? url : campusPhoto(id);
}
