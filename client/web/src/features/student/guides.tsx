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
import { StudentPageShell } from "@/components/ui/student-page-shell";
import { useAuth } from "@/lib/auth-context";
import { useColleges } from "@/hooks/use-colleges";
import { useCollegeDetail } from "@/hooks/use-college-detail";
import {
  useCancelGuidanceRequest,
  useCreateGuidanceRequest,
  usePublicGuideOffers,
  useReviewGuide,
  useGuideVerdict,
  useSetGuideAccess,
  useStudentGuide,
  useSwitchGuide,
} from "@/features/guide/hooks";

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
  const paramGuideId = params.get("guideId") || "";

  const dash = useStudentGuide(isStudent);
  const request = useCreateGuidanceRequest();
  const access = useSetGuideAccess();
  const cancel = useCancelGuidanceRequest();
  const switchGuide = useSwitchGuide();
  const review = useReviewGuide();
  const verdict = useGuideVerdict();
  const [verdictRequest, setVerdictRequest] = useState<string>();
  const [verdictNote, setVerdictNote] = useState("");

  const [collegeQuery, setCollegeQuery] = useState("");
  const [college, setCollege] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [note, setNote] = useState("");
  // Student-selected Guide (Priority Exclusive): empty = broadcast to every
  // eligible guide (Standard).
  const [selectedGuideId, setSelectedGuideId] = useState(paramGuideId);
  const [reviewRequest, setReviewRequest] = useState<string>();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const deferredQuery = useDeferredValue(collegeQuery);
  const results = useColleges(
    { query: deferredQuery, limit: 6 },
    { enabled: deferredQuery.trim().length > 1 && !college },
  );
  const preselected = useCollegeDetail(college ? "" : paramCollegeId);
  const collegeGuides = usePublicGuideOffers(college?.id);

  // One row per guide (a guide may have several approved concessions).
  const guideChoices = (() => {
    const seen = new Map<
      string,
      { guide_id: string; guide_name: string; guide_code: string }
    >();
    for (const offer of collegeGuides.data?.offers || []) {
      if (!seen.has(offer.guide_id)) {
        seen.set(offer.guide_id, {
          guide_id: offer.guide_id,
          guide_name: offer.guide_name,
          guide_code: offer.guide_code || "",
        });
      }
    }
    return Array.from(seen.values());
  })();

  useEffect(() => {
    if (!college && paramCollegeId && preselected.data) {
      setCollege({ id: paramCollegeId, name: preselected.data.name });
    }
  }, [college, paramCollegeId, preselected.data]);

  useEffect(() => {
    if (paramGuideId) setSelectedGuideId(paramGuideId);
  }, [paramGuideId]);

  const error =
    dash.error || request.error || access.error || cancel.error || review.error;

  return (
    <StudentPageShell className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Student Guide</h1>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          Request free guidance from a verified consultant.
        </p>
      </div>

      {error && <StudentInlineError>{error.message}</StudentInlineError>}

      {isStudent && (
        <StudentCard>
          <StudentCardHeader>
            <p className="text-sm font-medium">
              Guidance is free
            </p>
            <p className="mt-1 text-sm text-lumina-muted-foreground">
              Free for students. Contact via your consent.
            </p>
          </StudentCardHeader>
        </StudentCard>
      )}

      {isStudent && (
        <StudentCard>
          <StudentCardHeader>
            <p className="text-sm font-medium">
              Get guidance
            </p>
            <p className="mt-1 text-sm text-lumina-muted-foreground">
              Pick a college to request guidance.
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
            {college && (
              <div className="space-y-2 rounded-2xl bg-lumina-secondary p-3">
                <p className="text-xs font-medium">
                  Choose guide
                </p>
                <p className="text-xs text-lumina-muted-foreground">
                  Standard: any guide. Priority: one guide.
                </p>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-white"
                  onClick={() => setSelectedGuideId("")}
                  aria-pressed={!selectedGuideId}
                >
                  <span
                    className={!selectedGuideId ? "font-semibold" : undefined}
                  >
                    Broadcast to all eligible guides
                  </span>
                  <StudentBadge variant="info">Standard</StudentBadge>
                </button>
                {guideChoices.map((g) => (
                  <button
                    key={g.guide_id}
                    type="button"
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-white"
                    onClick={() => setSelectedGuideId(g.guide_id)}
                    aria-pressed={selectedGuideId === g.guide_id}
                  >
                    <span
                      className={
                        selectedGuideId === g.guide_id
                          ? "font-semibold"
                          : undefined
                      }
                    >
                      {g.guide_name}
                      {g.guide_code ? (
                        <span className="block text-xs text-lumina-muted-foreground">
                          {g.guide_code}
                        </span>
                      ) : null}
                    </span>
                    <StudentBadge variant="warning">Priority Exclusive</StudentBadge>
                  </button>
                ))}
                {selectedGuideId && !guideChoices.some((g) => g.guide_id === selectedGuideId) && (
                  <p className="px-1 text-xs text-lumina-muted-foreground">
                    Selected guide: {selectedGuideId}
                  </p>
                )}
              </div>
            )}
            <Btn
              full
              disabled={!college || request.isPending}
              onClick={() =>
                college &&
                request.mutate(
                  { collegeId: college.id, note, guideId: selectedGuideId },
                  {
                    onSuccess: () => {
                      setCollege(null);
                      setNote("");
                      setSelectedGuideId("");
                    },
                  },
                )
              }
            >
              {request.isPending ? "Sending…" : "Send request — free"}
            </Btn>
          </StudentCardContent>
        </StudentCard>
      )}

      {isStudent && dash.data?.enrollment && (
        <StudentCard>
          <StudentCardHeader>
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <p className="text-sm font-medium">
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
              Your application journey is live.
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
          <h2 className="mb-3 text-sm font-medium">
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
                      {r.college_name || "General guidance"}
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
                    Cancel request
                  </Btn>
                )}
                {r.status === "acquired" && (
                  <Btn
                    className="mt-3"
                    variant="outline"
                    disabled={switchGuide.isPending}
                    onClick={() => switchGuide.mutate(r.id)}
                  >
                    Switch guide
                  </Btn>
                )}
                {r.status === "completed" && r.guide_id && (
                  verdictRequest === r.id ? (
                    <div className="mt-3 space-y-2 rounded-2xl bg-lumina-secondary p-3">
                      <TInput
                        size="sm"
                        value={verdictNote}
                        onChange={(event) => setVerdictNote(event.target.value)}
                        placeholder="Reason for rejection"
                      />
                      <div className="flex gap-2">
                        <Btn
                          size="sm"
                          tone="danger"
                          disabled={verdict.isPending || !verdictNote.trim()}
                          onClick={() =>
                            verdict.mutate(
                              { guideId: r.guide_id!, verdict: "reject", notes: verdictNote },
                              {
                                onSuccess: () => {
                                  setVerdictRequest(undefined);
                                  setVerdictNote("");
                                },
                              },
                            )
                          }
                        >
                          Submit reject
                        </Btn>
                        <Btn size="sm" variant="ghost" onClick={() => setVerdictRequest(undefined)}>
                          Cancel
                        </Btn>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex gap-2">
                      <Btn
                        size="sm"
                        variant="outline"
                        disabled={verdict.isPending}
                        onClick={() =>
                          verdict.mutate({ guideId: r.guide_id!, verdict: "approve", notes: "" })
                        }
                      >
                        Accept
                      </Btn>
                      <Btn
                        size="sm"
                        variant="outline"
                        tone="danger"
                        disabled={verdict.isPending}
                        onClick={() => setVerdictRequest(r.id)}
                      >
                        Reject
                      </Btn>
                    </div>
                  )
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
                          className="inline-flex items-center justify-center p-1"
                          onClick={() => setRating(value)}
                          aria-label={`${value} stars`}
                        >
                          <I.Star
                            size={20}
                            color={value <= rating ? "#F59E0B" : "#9CA3AF"}
                            fill={value <= rating ? "#F59E0B" : "none"}
                          />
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
          description="Send a request above."
          icon={<I.Users size={28} />}
        />
      )}
    </StudentPageShell>
  );
}
