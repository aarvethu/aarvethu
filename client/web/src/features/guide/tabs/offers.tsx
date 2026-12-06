"use client";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { api } from "@/lib/api-client";
import { useToast } from "@/lib/toast-context";
import {
  useCreateGuideOffer,
  useGuideOffers,
  useWithdrawGuideOffer,
  type GuideOffer,
} from "../hooks";

const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);

type CollegeOption = { id: string; name: string; city: string; state: string };

function OfferStatus({ offer }: { offer: GuideOffer }) {
  if (offer.status === "approved")
    return <StudentBadge variant="success">Approved</StudentBadge>;
  if (offer.status === "rejected")
    return <StudentBadge variant="danger">Rejected</StudentBadge>;
  if (offer.status === "withdrawn")
    return <StudentBadge variant="info">Withdrawn</StudentBadge>;
  return <StudentBadge variant="warning">Pending college approval</StudentBadge>;
}

export function OffersTab() {
  const offers = useGuideOffers();
  const create = useCreateGuideOffer();
  const withdraw = useWithdrawGuideOffer();
  const { notify } = useToast();

  const [collegeID, setCollegeID] = useState("");
  const [courseLabel, setCourseLabel] = useState("");
  const [courseID, setCourseID] = useState("");
  const [officialFee, setOfficialFee] = useState("");
  const [payableFee, setPayableFee] = useState("");
  const [validTo, setValidTo] = useState("");
  const [terms, setTerms] = useState("");

  const { data: colleges } = useQuery<{ colleges: CollegeOption[] }>({
    queryKey: ["colleges", "guide-offers"],
    queryFn: () => api("/colleges?limit=100"),
  });
  const { data: detail } = useQuery<{
    college?: {
      courses: Array<{
        course_code: string;
        name: string;
        degree: string;
        shortform: string;
        fees?: { admission?: number; tuition?: number };
      }>;
    };
  }>({
    queryKey: ["college", collegeID, "courses"],
    queryFn: () => api(`/colleges/${collegeID}`),
    enabled: !!collegeID,
  });

  const courseOptions = useMemo(
    () => (detail?.college?.courses || []).map((c) => ({
      value: c.course_code,
      label: `${c.degree} ${c.shortform}`,
      name: c.name,
      admissionFee: c.fees?.admission,
    })),
    [detail],
  );

  const official = Number(officialFee) || 0;
  const payable = Number(payableFee) || 0;
  const concession = Math.max(official - payable, 0);
  const valid = collegeID && courseLabel && official > 0 && payable >= 0 && concession > 0 && validTo;

  const submit = () => {
    create.mutate(
      {
        college_id: collegeID,
        course_label: courseLabel,
        official_fee: official,
        concession_amount: concession,
        validity_from: new Date().toISOString().slice(0, 10),
        validity_to: validTo,
        terms,
      },
      {
        onSuccess: () => {
          notify("Offer sent to the college for approval.");
          setCourseLabel("");
          setCourseID("");
          setOfficialFee("");
          setPayableFee("");
          setValidTo("");
          setTerms("");
        },
        onError: (e) => notify(e.message),
      },
    );
  };

  if (offers.isLoading) return <StudentSkeleton className="h-72 w-full rounded-[32px]" />;

  return (
    <div className="space-y-6">
      {(offers.error || create.error) && (
        <StudentInlineError>{offers.error?.message || create.error?.message}</StudentInlineError>
      )}

      <StudentCard>
        <StudentCardHeader>
          <StudentCardTitle>New fee concession</StudentCardTitle>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            The college approves every concession before students see it.
          </p>
        </StudentCardHeader>
        <StudentCardContent>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-medium">
              College
              <select
                className="mt-1 w-full rounded-xl border border-lumina-border bg-white p-3"
                value={collegeID}
                onChange={(e) => {
                  setCollegeID(e.target.value);
                  setCourseID("");
                  setCourseLabel("");
                }}
              >
                <option value="">Select a college</option>
                {(colleges?.colleges || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.city}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium">
              Course
              <select
                className="mt-1 w-full rounded-xl border border-lumina-border bg-white p-3"
                value={courseID}
                onChange={(e) => {
                  setCourseID(e.target.value);
                  const found = courseOptions.find((o) => o.value === e.target.value);
                  setCourseLabel(found?.name || "");
                  if (found?.admissionFee) setOfficialFee(String(found.admissionFee));
                }}
                disabled={!collegeID}
              >
                <option value="">Select a course</option>
                {courseOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium">
              Official admission fee (₹)
              <input
                type="number"
                min={0}
                className="mt-1 w-full rounded-xl border border-lumina-border p-3"
                value={officialFee}
                onChange={(e) => setOfficialFee(e.target.value)}
                placeholder="185000"
              />
            </label>

            <label className="text-sm font-medium">
              Student payable after concession (₹)
              <input
                type="number"
                min={0}
                className="mt-1 w-full rounded-xl border border-lumina-border p-3"
                value={payableFee}
                onChange={(e) => setPayableFee(e.target.value)}
                placeholder="160000"
              />
            </label>

            <label className="text-sm font-medium">
              Valid until
              <input
                type="date"
                className="mt-1 w-full rounded-xl border border-lumina-border p-3"
                value={validTo}
                onChange={(e) => setValidTo(e.target.value)}
              />
            </label>

            <div className="rounded-xl border border-lumina-border p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-lumina-muted-foreground">
                Concession shown to students
              </p>
              <p className="mt-1 text-2xl font-bold">{money(concession)}</p>
            </div>
          </div>

          <label className="mt-4 block text-sm font-medium">
            Terms (optional)
            <textarea
              className="mt-1 min-h-20 w-full rounded-xl border border-lumina-border p-3"
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              placeholder="Applies to the 2027 intake, first-year fee only."
            />
          </label>

          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            AARVETHU does not pay guide commissions. Any remuneration for this
            concession comes from your own separate agreement with the college or
            the family; AARVETHU is not a party to it.
          </p>

          <div className="mt-4">
            <Btn onClick={submit} disabled={!valid || create.isPending}>
              {create.isPending ? "Sending…" : "Submit for college approval"}
            </Btn>
          </div>
        </StudentCardContent>
      </StudentCard>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide">My offers</h2>
        {!offers.data?.offers.length ? (
          <EmptyState
            title="No offers yet"
            description="Approved concessions appear on the college profile under Student Guides."
            icon={<I.Tag size={28} />}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {offers.data.offers.map((o) => (
              <StudentCard key={o.id}>
                <StudentCardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <StudentCardTitle>{o.course_label}</StudentCardTitle>
                    <OfferStatus offer={o} />
                  </div>
                  <p className="mt-1 text-sm text-lumina-muted-foreground">
                    Official {money(o.official_fee)} · Student pays {money(o.student_payable_fee)}
                  </p>
                </StudentCardHeader>
                <StudentCardContent>
                  <p className="text-sm">
                    Concession <span className="font-semibold">{money(o.concession_amount)}</span>
                    {o.validity_to ? ` · valid to ${o.validity_to}` : ""}
                  </p>
                  {o.status === "rejected" && o.decision_reason && (
                    <p className="mt-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      College reason: {o.decision_reason}
                    </p>
                  )}
                  {(o.status === "pending" || o.status === "approved") && (
                    <div className="mt-3">
                      <Btn
                        variant="outline"
                        onClick={() =>
                          withdraw.mutate(o.id, {
                            onSuccess: () => notify("Offer withdrawn."),
                          })
                        }
                        disabled={withdraw.isPending}
                      >
                        Withdraw
                      </Btn>
                    </div>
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
