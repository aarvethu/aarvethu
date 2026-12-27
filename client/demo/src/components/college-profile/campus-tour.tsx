"use client";

// campus-tour.tsx — "Campus 360°" viewer for a college profile (migration 114).
//
// Source priority, matching the server contract:
//   1. street_view_embed_url — a Google Maps Embed URL the college saved. No
//      API key needed, so this is what most profiles will use.
//   2. NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY + street_view_pano_id, or the campus
//      latitude/longitude — rendered through the Maps Embed API. Coordinates
//      also enable the satellite toggle for campuses with no Street View.
//   3. Nothing — hasCampusTour() is false and the page hides the tab instead of
//      rendering an empty map box.
//
// The stored URL is validated in Go (internal/domain/catalog/streetview.go) and
// by a CHECK constraint; the startsWith guard below is defence in depth so a
// value that somehow bypassed both still cannot frame a non-Google origin.

import { useCallback, useEffect, useState } from "react";
import type { CollegeDetail } from "@/hooks/use-college-detail";
import { I } from "@/components/ui/icons";

export const CAMPUS_TOUR_TAB = "tour";

const EMBED_PREFIX = "https://www.google.com/maps/embed";

function isGoogleEmbed(url: string): boolean {
  return url.startsWith(EMBED_PREFIX);
}

function embedKey(): string {
  return process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY || "";
}

function coordsOf(college: CollegeDetail): { lat: number; lng: number } | null {
  const lat = college.campus_latitude;
  const lng = college.campus_longitude;
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

/** True when the profile has anything at all to show in the 360° tab. */
export function hasCampusTour(college: CollegeDetail): boolean {
  if (college.street_view_embed_url && isGoogleEmbed(college.street_view_embed_url)) return true;
  if (!embedKey()) return false;
  return Boolean(college.street_view_pano_id) || Boolean(coordsOf(college));
}

/** True when a key-based source exists, so the Street View / Map toggle makes sense. */
function hasKeySource(college: CollegeDetail): boolean {
  if (!embedKey()) return false;
  return Boolean(college.street_view_pano_id) || Boolean(coordsOf(college));
}

function streetViewSrc(college: CollegeDetail): string | null {
  const key = embedKey();
  if (!key) return null;
  const heading = Number.isFinite(college.street_view_heading) ? college.street_view_heading : 0;
  const pitch = Number.isFinite(college.street_view_pitch) ? college.street_view_pitch : 0;
  const params = new URLSearchParams({
    key,
    heading: String(heading),
    pitch: String(pitch),
    fov: "80",
  });
  if (college.street_view_pano_id) {
    params.set("pano", college.street_view_pano_id);
    return `${EMBED_PREFIX}/v1/streetview?${params.toString()}`;
  }
  const coords = coordsOf(college);
  if (!coords) return null;
  params.set("location", `${coords.lat},${coords.lng}`);
  return `${EMBED_PREFIX}/v1/streetview?${params.toString()}`;
}

function satelliteSrc(college: CollegeDetail): string | null {
  const key = embedKey();
  const coords = coordsOf(college);
  if (!key || !coords) return null;
  const params = new URLSearchParams({
    key,
    center: `${coords.lat},${coords.lng}`,
    zoom: "18",
    maptype: "satellite",
  });
  return `${EMBED_PREFIX}/v1/view?${params.toString()}`;
}

function TourFrame({ src, title, className }: { src: string; title: string; className?: string }) {
  return (
    <iframe
      src={src}
      title={title}
      loading="lazy"
      allowFullScreen
      referrerPolicy="no-referrer-when-downgrade"
      sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
      className={className ?? "h-full w-full border-0"}
    />
  );
}

export function CampusTourSection({
  college,
  heading = "Campus 360°",
}: {
  college: CollegeDetail;
  heading?: string;
}) {
  const [mode, setMode] = useState<"street" | "satellite">("street");
  const [expanded, setExpanded] = useState(false);

  const close = useCallback(() => setExpanded(false), []);
  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [expanded, close]);

  if (!hasCampusTour(college)) return null;

  const saved = college.street_view_embed_url;
  const keyAware = hasKeySource(college);
  const satellite = satelliteSrc(college);
  const street = streetViewSrc(college);
  const showToggle = keyAware && Boolean(satellite) && Boolean(street);
  // Saved URL is always the primary view; the key-based renders are the
  // fallback the toggle can swap to.
  const baseSrc = saved && isGoogleEmbed(saved) ? saved : street;
  if (!baseSrc) return null;
  const src = mode === "satellite" && satellite ? satellite : baseSrc;
  const title =
    mode === "satellite" ? `${college.name} satellite map` : `${college.name} 360° street view`;

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      {showToggle && (
        <div className="flex rounded-full border border-ed-line bg-white/90 p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode("street")}
            aria-pressed={mode === "street"}
            className={`min-h-9 rounded-full px-3 ${mode === "street" ? "bg-ed-ink text-white" : "text-ed-body hover:text-ed-ink"}`}
          >
            360°
          </button>
          <button
            type="button"
            onClick={() => setMode("satellite")}
            aria-pressed={mode === "satellite"}
            className={`min-h-9 rounded-full px-3 ${mode === "satellite" ? "bg-ed-ink text-white" : "text-ed-body hover:text-ed-ink"}`}
          >
            Map
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ed-line bg-white/90 px-3 text-xs font-semibold text-ed-ink hover:border-ed-ink"
      >
        <I.Maximize size={14} />
        Expand
      </button>
    </div>
  );

  return (
    <section aria-labelledby="campus-tour-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="campus-tour-heading" className="font-display text-3xl font-bold">
            {heading}
          </h2>
          <p className="mt-1 text-sm text-ed-body">
            Explore the campus on Google Street View. Imagery is owned by Google and may predate
            recent construction.
          </p>
        </div>
        {controls}
      </div>
      <div className="relative aspect-video max-h-[420px] w-full overflow-hidden rounded-2xl border border-ed-line bg-ed-cream">
        <TourFrame src={src} title={title} />
      </div>
      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-[120] flex flex-col bg-black/90 p-3 sm:p-6"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-3 text-white">
            <p className="text-sm font-semibold">{title}</p>
            <button
              type="button"
              onClick={close}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/40 px-4 text-sm font-semibold hover:bg-white/10"
            >
              <I.X size={16} />
              Close
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden rounded-xl bg-black">
            <TourFrame src={src} title={title} />
          </div>
        </div>
      )}
    </section>
  );
}

/** Compact hero-bar trigger; renders nothing when the profile has no tour. */
export function CampusTourButton({
  college,
  onOpen,
}: {
  college: CollegeDetail;
  onOpen: () => void;
}) {
  if (!hasCampusTour(college)) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ed-line bg-white/90 px-4 text-sm font-semibold text-ed-ink hover:border-ed-ink"
    >
      <I.Globe size={16} />
      360° View
    </button>
  );
}
