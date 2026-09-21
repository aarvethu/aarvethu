"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Btn, Modal, TInput } from "@/components/ui";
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
  studentStatusVariant,
} from "@/components/ui/student-feedback";
import { LuminaPageShell } from "@/components/ui/student-page-shell";
import { useAuth } from "@/lib/auth-context";
import {
  GuideProfile,
  usePublicGuides,
  useCancelGuidanceRequest,
  useRequestGuidance,
  useReviewGuide,
  useSetGuideAccess,
  useStudentGuide,
  useStudentWallet,
  useStudentWalletTopUp,
} from "@/features/guide/hooks";
export function StudentGuides() {
  const { user } = useAuth();
  const params = useSearchParams();
  const collegeId = params.get("collegeId") || undefined;
  const guideParam = params.get("guide");
  const guides = usePublicGuides();
  const dash = useStudentGuide(user?.role === "student");
  const request = useRequestGuidance();
  const access = useSetGuideAccess();
  const wallet = useStudentWallet(user?.role === "student");
  const topup = useStudentWalletTopUp();
  const cancel = useCancelGuidanceRequest();
  const review = useReviewGuide();
  const [chosen, setChosen] = useState<GuideProfile>();
  const [openedParam, setOpenedParam] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [credits, setCredits] = useState("100");
  const [reviewRequest, setReviewRequest] = useState<string>();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  useEffect(() => {
    if (guideParam && guideParam !== openedParam && guides.data) {
      setChosen(guides.data.guides.find((g) => g.user_id === guideParam));
      setOpenedParam(guideParam);
    }
  }, [guideParam, guides.data, openedParam]);
  return (
    <LuminaPageShell className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Student Guide</h1>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          Choose a verified expert without exposing private contact details.
        </p>
      </div>
      {(guides.error || dash.error || wallet.error || request.error || access.error || topup.error || cancel.error || review.error) && (
        <StudentInlineError>
          {
            (guides.error || dash.error || wallet.error || request.error || access.error || topup.error || cancel.error || review.error)
              ?.message
          }
        </StudentInlineError>
      )}
      {user?.role === "student" && (
        <StudentCard>
          <StudentCardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold uppercase tracking-wide">Guidance credits</p>
                <StudentCardTitle className="mt-1">{wallet.data?.balance ?? 0} credits</StudentCardTitle>
              </div>
              <StudentBadge variant="info">Sandbox ledger</StudentBadge>
            </div>
          </StudentCardHeader>
          <StudentCardContent>
            <p className="mb-3 text-sm text-lumina-muted-foreground">
              Top-ups use the internal MOCK_TXN gateway. No money is collected.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <TInput type="number" min={50} max={10000} value={credits} onChange={(event) => setCredits(event.target.value)} />
              <Btn
                disabled={topup.isPending}
                onClick={() => topup.mutate(Number(credits))}
              >
                {topup.isPending ? "Processing…" : "Mock top-up"}
              </Btn>
            </div>
          </StudentCardContent>
        </StudentCard>
      )}
      {user?.role === "student" && dash.data?.enrollment && (
        <StudentCard>
          <StudentCardHeader>
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <p className="text-sm font-bold uppercase tracking-wide">
                  My guide
                </p>
                <StudentCardTitle className="mt-1">
                  {dash.data.enrollment.guide_name}
                </StudentCardTitle>
              </div>
              <StudentBadge
                variant={studentStatusVariant(dash.data.enrollment.stage)}
              >
                {dash.data.enrollment.stage.replaceAll("_", " ")}
              </StudentBadge>
            </div>
          </StudentCardHeader>
          <StudentCardContent>
            <p className="mb-4 text-sm text-lumina-muted-foreground">
              Your application journey is live. Payment remains under your
              control.
            </p>
            <Btn
              variant={
                dash.data.enrollment.access_granted ? "outline" : "solid"
              }
              onClick={() =>
                access.mutate({
                  guideId: dash.data!.enrollment!.guide_id,
                  grant: !dash.data!.enrollment!.access_granted,
                })
              }
            >
              {dash.data.enrollment.access_granted
                ? "Revoke profile access"
                : "Grant profile access"}
            </Btn>
          </StudentCardContent>
        </StudentCard>
      )}
      {user?.role === "student" && !!dash.data?.requests.length && (
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide">
            My requests
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {dash.data.requests.map((r) => (
              <StudentCard key={r.id} className="p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">{r.guide_name}</p>
                    <p className="text-xs text-lumina-muted-foreground">
                      {r.college_name || "General guidance"} · {r.fee_credits}{" "}
                      credits
                    </p>
                  </div>
                  <StudentBadge variant={studentStatusVariant(r.status)}>
                    {r.status}
                  </StudentBadge>
                </div>
                {r.status === "requested" && (
                  <Btn className="mt-3" variant="outline" tone="danger" onClick={() => cancel.mutate(r.id)}>
                    Cancel & refund
                  </Btn>
                )}
                {r.status === "completed" && reviewRequest !== r.id && (
                  <Btn className="mt-3" variant="outline" onClick={() => setReviewRequest(r.id)}>
                    Rate your guide
                  </Btn>
                )}
                {reviewRequest === r.id && (
                  <div className="mt-3 space-y-2 rounded-2xl bg-lumina-secondary p-3">
                    <div className="flex gap-1" aria-label="Rating out of five">
                      {[1, 2, 3, 4, 5].map((value) => (
                        <button key={value} type="button" className="text-xl" onClick={() => setRating(value)} aria-label={`${value} stars`}>
                          {value <= rating ? "★" : "☆"}
                        </button>
                      ))}
                    </div>
                    <TInput value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Share your experience" />
                    <Btn
                      disabled={review.isPending}
                      onClick={() => review.mutate({ guideId: r.guide_id, requestId: r.id, rating, comment }, {
                        onSuccess: () => {
                          setReviewRequest(undefined);
                          setComment("");
                        },
                      })}
                    >
                      Submit review
                    </Btn>
                  </div>
                )}
              </StudentCard>
            ))}
          </div>
        </section>
      )}
      {guides.isLoading ? (
        <StudentSkeleton className="h-72 rounded-[32px]" />
      ) : !guides.data?.guides.length ? (
        <EmptyState
          title="No guides available"
          description="Verified student guides will appear here."
          icon={<I.Users size={28} />}
        />
      ) : (
        <div className="aur-college-grid">
          {guides.data.guides.map((g) => (
            <StudentCard key={g.user_id} hover>
              <StudentCardHeader>
                <div className="flex justify-between gap-3">
                  <StudentCardTitle>{g.display_name}</StudentCardTitle>
                  {g.verified && (
                    <StudentBadge variant="success">Verified</StudentBadge>
                  )}
                </div>
                <p className="mt-2 text-sm text-lumina-muted-foreground">
                  {g.headline || "Admissions and application guidance"}
                </p>
              </StudentCardHeader>
              <StudentCardContent>
                <div className="mb-4 flex flex-wrap gap-2">
                  {g.specialties.map((s) => (
                    <StudentBadge key={s} variant="info">
                      {s}
                    </StudentBadge>
                  ))}
                </div>
                <p className="mb-4 text-sm">
                  <strong>{g.experience_years} years</strong> experience · ★{" "}
                  {g.rating_avg.toFixed(1)} ({g.rating_count})
                </p>
                <Btn
                  full
                  onClick={() =>
                    user?.role === "student"
                      ? setChosen(g)
                      : location.assign("/login")
                  }
                >
                  Request guidance · {g.guidance_fee_default} credits
                </Btn>
              </StudentCardContent>
            </StudentCard>
          ))}
        </div>
      )}
      <Modal
        open={!!chosen}
        onClose={() => setChosen(undefined)}
        title={`Request ${chosen?.display_name || "guide"}`}
      >
        <label className="mb-1 block text-xs font-medium">
          What help do you need?
        </label>
        <TInput
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Tell your guide about your goals"
        />
        <Btn
          full
          className="mt-4"
          disabled={request.isPending}
          onClick={() =>
            chosen &&
            request.mutate(
              { guideId: chosen.user_id, collegeId, note },
              {
                onSuccess: () => {
                  setChosen(undefined);
                  setNote("");
                },
              },
            )
          }
        >
          {request.isPending ? "Requesting…" : `Send request · ${chosen?.guidance_fee_default || 0} credits`}
        </Btn>
      </Modal>
    </LuminaPageShell>
  );
}
