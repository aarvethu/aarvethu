"use client";
import { useDeferredValue, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Btn, TInput } from "@/components/ui";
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
import { useColleges } from "@/hooks/use-colleges";
import { useCollegeDetail } from "@/hooks/use-college-detail";
import {
  useCancelGuidanceRequest,
  useCreateGuidanceRequest,
  useReviewGuide,
  useSetGuideAccess,
  useStudentGuide,
  useStudentWallet,
} from "@/features/guide/hooks";

const REQUEST_FEE = 100;

const statusLabel: Record<string, string> = {
  requested: "Waiting for a consultant",
  acquired: "Consultant assigned",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function StudentGuides() {
  const { user } = useAuth();
  const params = useSearchParams();
  const isStudent = user?.role === "student";
  const paramCollegeId = params.get("collegeId") || "";

  const dash = useStudentGuide(isStudent);
  const request = useCreateGuidanceRequest();
  const access = useSetGuideAccess();
  const wallet = useStudentWallet(isStudent);
  const cancel = useCancelGuidanceRequest();
  const review = useReviewGuide();

  const [collegeQuery, setCollegeQuery] = useState("");
  const [college, setCollege] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [note, setNote] = useState("");
  const [reviewRequest, setReviewRequest] = useState<string>();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const deferredQuery = useDeferredValue(collegeQuery);
  const results = useColleges(
    { query: deferredQuery, limit: 6 },
    { enabled: deferredQuery.trim().length > 1 && !college },
  );
  const preselected = useCollegeDetail(college ? "" : paramCollegeId);

  useEffect(() => {
    if (!college && paramCollegeId && preselected.data) {
      setCollege({ id: paramCollegeId, name: preselected.data.name });
    }
  }, [college, paramCollegeId, preselected.data]);

  const error =
    dash.error || wallet.error || request.error || access.error || cancel.error || review.error;

  return (
    <LuminaPageShell className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Student Guide</h1>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          Request guidance and let a verified consultant pick up your case. Your
          contact details stay private until you grant access.
        </p>
      </div>

      {error && <StudentInlineError>{error.message}</StudentInlineError>}

      {isStudent && (
        <StudentCard>
          <StudentCardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold uppercase tracking-wide">
                  Guidance credits
                </p>
                <StudentCardTitle className="mt-1">
                  {wallet.data?.balance ?? 0} credits
                </StudentCardTitle>
              </div>
              <StudentBadge variant="info">Sandbox ledger</StudentBadge>
            </div>
          </StudentCardHeader>
          <StudentCardContent>
            <p className="text-sm text-lumina-muted-foreground">
              Requests cost {REQUEST_FEE} credits. You received 500 free credits
              when your account opened — there is no top-up.
            </p>
            {!!wallet.data?.holds.filter((h) => h.status === "held").length && (
              <p className="mt-2 text-sm text-lumina-muted-foreground">
                {wallet.data.holds.filter((h) => h.status === "held").length}{" "}
                request(s) holding {REQUEST_FEE} credits in escrow.
              </p>
            )}
          </StudentCardContent>
        </StudentCard>
      )}

      {isStudent && (
        <StudentCard>
          <StudentCardHeader>
            <p className="text-sm font-bold uppercase tracking-wide">
              Get guidance
            </p>
            <p className="mt-1 text-sm text-lumina-muted-foreground">
              Tell us which college you need help with. We&apos;ll match you with
              an available consultant.
            </p>
          </StudentCardHeader>
          <StudentCardContent className="space-y-3">
            {college ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-lumina-secondary px-4 py-3">
                <span className="text-sm font-medium">{college.name}</span>
                <Btn
                  variant="outline"
                  onClick={() => {
                    setCollege(null);
                    setCollegeQuery("");
                  }}
                >
                  Change
                </Btn>
              </div>
            ) : (
              <div>
                <TInput
                  type="search"
                  value={collegeQuery}
                  onChange={(event) => setCollegeQuery(event.target.value)}
                  placeholder="Search college, city or state…"
                />
                {deferredQuery.trim().length > 1 && (
                  <div className="mt-2 space-y-1">
                    {results.isLoading ? (
                      <StudentSkeleton className="h-10 rounded-xl" />
                    ) : !results.data?.colleges.length ? (
                      <p className="px-1 py-2 text-sm text-lumina-muted-foreground">
                        No colleges found.
                      </p>
                    ) : (
                      results.data.colleges.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-lumina-secondary"
                          onClick={() => {
                            setCollege({ id: c.id, name: c.name });
                            setCollegeQuery("");
                          }}
                        >
                          <span>{c.name}</span>
                          <span className="text-xs text-lumina-muted-foreground">
                            {c.city}
                            {c.state ? `, ${c.state}` : ""}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
            <TInput
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="What help do you need? (optional)"
            />
            <Btn
              full
              disabled={!college || request.isPending}
              onClick={() =>
                college &&
                request.mutate(
                  { collegeId: college.id, note },
                  {
                    onSuccess: () => {
                      setCollege(null);
                      setNote("");
                    },
                  },
                )
              }
            >
              {request.isPending
                ? "Sending…"
                : `Send request · ${REQUEST_FEE} credits`}
            </Btn>
          </StudentCardContent>
        </StudentCard>
      )}

      {isStudent && dash.data?.enrollment && (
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
              variant={dash.data.enrollment.access_granted ? "outline" : "solid"}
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

      {isStudent && !!dash.data?.requests.length && (
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide">
            My requests
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {dash.data.requests.map((r) => (
              <StudentCard key={r.id} className="p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {r.guide_name || r.college_name || "Guidance request"}
                    </p>
                    <p className="text-xs text-lumina-muted-foreground">
                      {r.college_name || "General guidance"} · {r.fee_credits}{" "}
                      credits
                    </p>
                  </div>
                  <StudentBadge variant={studentStatusVariant(r.status)}>
                    {statusLabel[r.status] || r.status}
                  </StudentBadge>
                </div>
                {r.status === "requested" && (
                  <Btn
                    className="mt-3"
                    variant="outline"
                    tone="danger"
                    onClick={() => cancel.mutate(r.id)}
                  >
                    Cancel & refund
                  </Btn>
                )}
                {r.status === "completed" && r.guide_id && reviewRequest !== r.id && (
                  <Btn
                    className="mt-3"
                    variant="outline"
                    onClick={() => setReviewRequest(r.id)}
                  >
                    Rate your guide
                  </Btn>
                )}
                {reviewRequest === r.id && r.guide_id && (
                  <div className="mt-3 space-y-2 rounded-2xl bg-lumina-secondary p-3">
                    <div className="flex gap-1" aria-label="Rating out of five">
                      {[1, 2, 3, 4, 5].map((value) => (
                        <button
                          key={value}
                          type="button"
                          className="text-xl"
                          onClick={() => setRating(value)}
                          aria-label={`${value} stars`}
                        >
                          {value <= rating ? "★" : "☆"}
                        </button>
                      ))}
                    </div>
                    <TInput
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                      placeholder="Share your experience"
                    />
                    <Btn
                      disabled={review.isPending}
                      onClick={() =>
                        review.mutate(
                          {
                            guideId: r.guide_id!,
                            requestId: r.id,
                            rating,
                            comment,
                          },
                          {
                            onSuccess: () => {
                              setReviewRequest(undefined);
                              setComment("");
                            },
                          },
                        )
                      }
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

      {isStudent && !dash.isLoading && !dash.data?.requests.length && !dash.data?.enrollment && (
        <EmptyState
          title="No guidance requests yet"
          description="Send a request above and a consultant will pick it up."
          icon={<I.Users size={28} />}
        />
      )}
    </LuminaPageShell>
  );
}
