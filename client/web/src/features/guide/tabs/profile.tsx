"use client";

import { useEffect, useState } from "react";
import { Btn, Field, TInput, TSelect } from "@/components/ui";
import {
  StudentCard,
  StudentCardContent,
  StudentCardHeader,
  StudentCardTitle,
} from "@/components/ui/student-card";
import { StudentInlineError, StudentSkeleton } from "@/components/ui/student-feedback";
import { useGuideProfile, useUpdateGuideProfile } from "../hooks";

export function ProfileTab() {
  const profile = useGuideProfile();
  const update = useUpdateGuideProfile();
  const [headline, setHeadline] = useState("");
  const [specialties, setSpecialties] = useState("");
  const [regions, setRegions] = useState("");
  const [languages, setLanguages] = useState("");
  const [experience, setExperience] = useState("0");
  const [fee, setFee] = useState("0");
  const [tier, setTier] = useState("standard");

  useEffect(() => {
    const value = profile.data?.profile;
    if (!value) return;
    setHeadline(value.headline);
    setSpecialties(value.specialties.join(", "));
    setRegions(value.regions.join(", "));
    setLanguages((value.languages ?? []).join(", "));
    setExperience(String(value.experience_years));
    setFee(String(value.guidance_fee_default));
    setTier(value.lead_tier_pref);
  }, [profile.data]);

  if (profile.isLoading) return <StudentSkeleton className="h-96 rounded-[32px]" />;

  return (
    <StudentCard>
      <StudentCardHeader>
        <StudentCardTitle>Guide profile</StudentCardTitle>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          Keep your public expertise, service regions, and default guidance fee current.
        </p>
      </StudentCardHeader>
      <StudentCardContent className="space-y-4">
        {(profile.error || update.error) && (
          <StudentInlineError>{(profile.error || update.error)?.message}</StudentInlineError>
        )}
        <Field label="Headline">
          <TInput value={headline} onChange={(event) => setHeadline(event.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Specialties (comma separated)">
            <TInput value={specialties} onChange={(event) => setSpecialties(event.target.value)} />
          </Field>
          <Field label="Regions (comma separated)">
            <TInput value={regions} onChange={(event) => setRegions(event.target.value)} />
          </Field>
          <Field label="Languages spoken (comma separated)">
            <TInput value={languages} onChange={(event) => setLanguages(event.target.value)} />
          </Field>
          <Field label="Experience years">
            <TInput type="number" min={0} max={80} value={experience} onChange={(event) => setExperience(event.target.value)} />
          </Field>
          <Field label="Default guidance fee (credits)">
            <TInput type="number" min={0} max={100000} value={fee} onChange={(event) => setFee(event.target.value)} />
          </Field>
          <Field label="Lead preference">
            <TSelect value={tier} onChange={(event) => setTier(event.target.value)}>
              <option value="standard">Standard</option>
              <option value="priority">Priority</option>
              <option value="all">All matched leads</option>
            </TSelect>
          </Field>
        </div>
        <Btn
          disabled={update.isPending}
          onClick={() =>
            update.mutate({
              headline: headline.trim(),
              specialties: specialties.split(",").map((value) => value.trim()).filter(Boolean),
              regions: regions.split(",").map((value) => value.trim()).filter(Boolean),
              languages: languages.split(",").map((value) => value.trim()).filter(Boolean),
              experience_years: Number(experience),
              guidance_fee_default: Number(fee),
              lead_tier_pref: tier,
            })
          }
        >
          {update.isPending ? "Saving…" : "Save profile"}
        </Btn>
      </StudentCardContent>
    </StudentCard>
  );
}
