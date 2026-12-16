"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { EmptyState } from "@/components/ui";
import { I } from "@/components/ui/icons";
import {
  StudentCard,
  StudentCardContent,
  StudentCardHeader,
  StudentCardTitle,
} from "@/components/ui/student-card";
import {
  StudentBadge,
  StudentInlineError,
  StudentSkeleton,
} from "@/components/ui/student-feedback";
import { useAcquireLead, useGuideLeads, useRevealPhone } from "../hooks";
import { useToast } from "@/lib/toast-context";
import { motion, useReducedMotion } from "framer-motion";

// AARVETHU Student Guide billing tiers (AY 2027–2028). Prices come from the
// lead row (pricing_master.lead_credit_tiers), never from the client.
const TIER_LABEL: Record<string, string> = {
  standard: "Standard",
  high_intent: "High-Intent",
  exclusive: "Exclusive",
  priority_exclusive: "Priority Exclusive",
  priority: "Priority",
};

export function LeadsTab() {
  const reduceMotion = useReducedMotion();
  const open = useGuideLeads();
  const owned = useGuideLeads(true);
  const acquire = useAcquireLead();
  const reveal = useRevealPhone();
  const { notify } = useToast();
  const [contact, setContact] = useState<Record<string, string>>({});
  if (open.isLoading || owned.isLoading)
    return <StudentSkeleton className="h-72 w-full rounded-[32px]" />;
  const error = open.error || owned.error || acquire.error || reveal.error;
  const pilotActive = !!open.data?.pilot_active;
  const freeLimit = open.data?.free_leads_limit ?? 10;
  const freeUsed = open.data?.free_leads_used ?? 0;
  const freeLeft = Math.max(0, freeLimit - freeUsed);
  const isFreeNow = (l: { tier: string }) => pilotActive && l.tier === "standard" && freeLeft > 0;
  return (
    <div className="space-y-6">
      {error && <StudentInlineError>{error.message}</StudentInlineError>}
      {pilotActive && (
        <StudentCard>
          <StudentCardHeader>
            <p className="text-sm font-bold uppercase tracking-wide">Pilot Programme</p>
            <p className="mt-1 text-sm text-lumina-muted-foreground">
              {freeLeft} of {freeLimit} free standard leads left this month.
              {open.data?.pilot_ends_at
                ? ` Pilot window ends ${new Date(open.data.pilot_ends_at).toLocaleDateString("en-IN")}.`
                : ""}{" "}
              No monthly subscription is required.
            </p>
          </StudentCardHeader>
        </StudentCard>
      )}
      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide">
          Available leads
        </h2>
        {!open.data?.leads.length ? (
          <EmptyState
            title="No matched leads"
            description="New student intent appears here in real time."
            icon={<I.Users size={28} />}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {open.data.leads.map((l) => (
              <motion.div
                key={l.id}
                layout
                transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36 }}
              >
              <StudentCard>
                <StudentCardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <StudentCardTitle>{l.student_name}</StudentCardTitle>
                    <div className="flex flex-wrap justify-end gap-2">
                      {l.source === "landing_request" ? (
                        <StudentBadge variant="warning">Website request</StudentBadge>
                      ) : l.guidance_request_id ? (
                        <StudentBadge variant="success">Guidance request</StudentBadge>
                      ) : null}
                      <StudentBadge
                        variant={l.tier === "standard" ? "info" : "warning"}
                      >
                        {TIER_LABEL[l.tier] || l.tier}
                      </StudentBadge>
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-lumina-muted-foreground">
                    {l.college_name || "College not specified"}
                    {l.course_name ? ` · ${l.course_name}` : ""}
                  </p>
                </StudentCardHeader>
                <StudentCardContent>
                  <div className="mb-4 flex gap-2 text-xs text-lumina-muted-foreground">
                    <span>{l.student_city || "Location not shared"}</span>
                    <span>·</span>
                    <span>{l.masked_mobile || "Mobile masked"}</span>
                  </div>
                  <p className="mb-3 text-xs text-lumina-muted-foreground">
                    {isFreeNow(l)
                      ? "Free under pilot (counts toward this month's standard allowance)"
                      : `${l.price_credits} credits`}
                  </p>
                  <Btn
                    full
                    onClick={() =>
                      acquire.mutate(l.id, {
                        onSuccess: (r) =>
                          notify(
                            r.student_email
                              ? `Guidance acquired · ${r.student_email}`
                              : isFreeNow(l)
                                ? "Lead acquired — free under pilot"
                                : l.price_credits > 0
                                  ? `Lead acquired for ${l.price_credits} credits`
                                  : "Lead acquired",
                          ),
                      })
                    }
                    disabled={acquire.isPending}
                  >
                    {l.guidance_request_id
                      ? isFreeNow(l)
                        ? "Accept guidance — free under pilot"
                        : `Accept guidance — ${l.price_credits} credits`
                      : isFreeNow(l)
                        ? "Acquire lead — free under pilot"
                        : l.price_credits > 0
                          ? `Acquire for ${l.price_credits} credits`
                          : "Acquire lead"}
                  </Btn>
                </StudentCardContent>
              </StudentCard>
              </motion.div>
            ))}
          </div>
        )}
      </section>
      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide">
          Acquired leads
        </h2>
        {!owned.data?.leads.length ? (
          <EmptyState
            title="No acquired leads"
            description="Acquire one lead at a time to unlock contact actions."
            icon={<I.CheckCircle size={28} />}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {owned.data.leads.map((l) => (
              <StudentCard key={l.id}>
                <StudentCardHeader>
                  <StudentCardTitle>{l.student_name}</StudentCardTitle>
                  <p className="mt-1 text-sm text-lumina-muted-foreground">
                    {l.college_name || "College not specified"} · {l.masked_mobile}
                  </p>
                  {l.student_email && (
                    <p className="mt-1 text-sm text-lumina-muted-foreground">
                      Email: <span className="font-medium">{l.student_email}</span>
                    </p>
                  )}
                </StudentCardHeader>
                <StudentCardContent>
                  <div className="flex flex-wrap gap-2">
                    <Btn
                      onClick={() =>
                        reveal.mutate(
                          { id: l.id, kind: "call" },
                          {
                            onSuccess: (r) => {
                              setContact((v) => ({ ...v, [l.id]: r.mobile }));
                              notify(`Phone revealed for ${l.student_name}`);
                            },
                          },
                        )
                      }
                      disabled={reveal.isPending}
                    >
                      Reveal phone
                    </Btn>
                    <Btn
                      variant="outline"
                      onClick={() =>
                        reveal.mutate(
                          { id: l.id, kind: "share" },
                          {
                            onSuccess: (r) =>
                              setContact((v) => ({ ...v, [l.id]: r.mobile })),
                          },
                        )
                      }
                    >
                      Share my contact
                    </Btn>
                  </div>
                  {contact[l.id] && (
                    <p className="mt-3 text-sm font-semibold text-lumina-primary">
                      Contact: {contact[l.id]}
                    </p>
                  )}
                </StudentCardContent>
              </StudentCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
