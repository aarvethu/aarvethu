// campus-photo.ts — shared representative campus photo pool + deterministic pick.
//
// §6.1c (landing) / §6.1e (dashboard): no `image` column exists yet, so every
// card photo slot shows a stable Unsplash stock campus image chosen by an
// FNV-1a hash of the college id (the same college always shows the same photo).
// These are REPRESENTATIVE stock images — NOT the real campus — and the slot
// upgrades automatically once a real image_url column lands. Shared by the
// landing "Popular" rail and the student dashboard "Recommended" grid.

export const CAMPUS_POOL = [
  // Local first entry guarantees a renderable fallback when an external
  // representative image is unavailable or blocked by an optimizer/CDN.
  '/images/hero-campus.webp',
  'https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1564981797816-1043664bf78d?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1607237138185-eedd9c632b0b?auto=format&fit=crop&w=600&q=80',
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
  return imageUrl && imageUrl.trim() !== '' ? imageUrl : campusPhoto(id);
}
