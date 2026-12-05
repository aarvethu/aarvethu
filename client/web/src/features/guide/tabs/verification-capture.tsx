"use client";
// features/guide/tabs/verification-capture.tsx — owner selfie / liveness and
// GPS consultancy-office capture (migration 100, V4.0 §08). Home-based guides
// are not blocked: they declare home-based and request manual review instead.
import { useRef, useState } from "react";
import { Btn } from "@/components/ui";
import { StudentBadge, StudentInlineError } from "@/components/ui/student-feedback";
import { useSaveGuideLocation, useUploadGuideKYC, useUploadGuideLocationPhoto } from "../hooks";
import type { GuideOnboarding } from "../hooks";

type Capture = { latitude: number; longitude: number; accuracy_m: number; captured_at: string };

export function SelfieLocationCapture({ o }: { o: GuideOnboarding }) {
  const selfieUpload = useUploadGuideKYC();
  const photoUpload = useUploadGuideLocationPhoto();
  const saveLocation = useSaveGuideLocation();
  const selfieRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"office" | "home">(o.home_based ? "home" : "office");
  const [capture, setCapture] = useState<Capture | null>(
    o.has_office_location && o.office_latitude && o.office_longitude
      ? {
          latitude: o.office_latitude,
          longitude: o.office_longitude,
          accuracy_m: o.office_accuracy_m ?? 0,
          captured_at: o.office_captured_at ?? "",
        }
      : null,
  );
  const [reason, setReason] = useState("");
  const [gpsError, setGpsError] = useState("");
  const [locating, setLocating] = useState(false);

  const error = selfieUpload.error || photoUpload.error || saveLocation.error;

  function locate() {
    setGpsError("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("GPS is not available in this browser");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCapture({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy_m: Math.round(pos.coords.accuracy * 10) / 10,
          captured_at: new Date(pos.timestamp).toISOString(),
        });
        setLocating(false);
      },
      (err) => {
        setGpsError(err.message || "Could not read your location");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  function save() {
    if (mode === "home" && !reason.trim()) {
      setGpsError("Tell us why manual review is needed");
      return;
    }
    setGpsError("");
    saveLocation.mutate({
      latitude: mode === "office" ? (capture?.latitude ?? 0) : 0,
      longitude: mode === "office" ? (capture?.longitude ?? 0) : 0,
      accuracy_m: mode === "office" ? (capture?.accuracy_m ?? 0) : 0,
      captured_at: mode === "office" ? (capture?.captured_at ?? "") : "",
      home_based: mode === "home",
      manual_review_reason: mode === "home" ? reason.trim() : "",
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-lumina-secondary p-4">
        <div>
          <p className="font-semibold">Owner selfie</p>
          <p className="text-[11px] text-lumina-muted-foreground">
            {o.selfie_uploaded ? "Selfie on record" : "JPG or PNG, up to 10 MB"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StudentBadge variant={o.selfie_uploaded ? "success" : "warning"}>
            {o.selfie_uploaded ? "uploaded" : "missing"}
          </StudentBadge>
          <input
            ref={selfieRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="user"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) selfieUpload.mutate({ documentType: "owner_selfie", file });
              e.target.value = "";
            }}
          />
          <Btn
            type="button"
            className="!text-xs"
            disabled={selfieUpload.isPending}
            onClick={() => selfieRef.current?.click()}
          >
            {selfieUpload.isPending ? "Uploading…" : o.selfie_uploaded ? "Replace" : "Take selfie"}
          </Btn>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-lumina-secondary p-4">
        <div>
          <p className="font-semibold">Office photo</p>
          <p className="text-[11px] text-lumina-muted-foreground">
            {o.office_photo_file_name || "Owner present at the consultancy office"}
          </p>
        </div>
        <input
          ref={photoRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) photoUpload.mutate(file);
            e.target.value = "";
          }}
        />
        <Btn
          type="button"
          className="!text-xs"
          disabled={photoUpload.isPending}
          onClick={() => photoRef.current?.click()}
        >
          {photoUpload.isPending ? "Uploading…" : o.office_photo_file_name ? "Replace" : "Capture"}
        </Btn>
      </div>

      <div className="space-y-2">
        <div className="flex gap-1 rounded-xl bg-lumina-muted p-1">
          {(
            [
              ["office", "Office-based"],
              ["home", "Home-based / Independent"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold ${
                mode === value ? "bg-white shadow-sm" : ""
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "office" ? (
          <div className="rounded-2xl bg-lumina-secondary p-4">
            {capture ? (
              <p className="text-xs text-lumina-muted-foreground">
                {capture.latitude.toFixed(5)}, {capture.longitude.toFixed(5)} · ±
                {capture.accuracy_m} m
                {capture.captured_at
                  ? ` · ${new Date(capture.captured_at).toLocaleString()}`
                  : ""}
              </p>
            ) : (
              <p className="text-xs text-lumina-muted-foreground">
                No GPS captured yet
              </p>
            )}
            <Btn
              type="button"
              variant="outline"
              className="mt-2 !text-xs"
              disabled={locating}
              onClick={locate}
            >
              {locating ? "Reading GPS…" : capture ? "Recapture location" : "Capture office GPS"}
            </Btn>
          </div>
        ) : (
          <label className="block text-sm">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-lumina-muted-foreground">
              Why manual review
            </span>
            <input
              className="w-full rounded-xl border border-lumina-border bg-white px-3 py-2"
              value={reason}
              maxLength={2000}
              placeholder="Home-based, no commercial office"
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        )}

        {o.manual_review_requested && (
          <p className="text-[11px] text-lumina-muted-foreground">
            Manual review requested.
          </p>
        )}

        {(gpsError || error) && (
          <StudentInlineError>{gpsError || error?.message}</StudentInlineError>
        )}

        <Btn
          type="button"
          disabled={saveLocation.isPending || (mode === "office" && !capture)}
          onClick={save}
        >
          {saveLocation.isPending ? "Saving…" : "Save location"}
        </Btn>
      </div>
    </div>
  );
}
