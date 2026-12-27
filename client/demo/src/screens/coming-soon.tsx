"use client";
import { Button } from "@/components/ui/button";
import { Empty, Go, Page, Tag } from "@/kit/ui";
import { HOME } from "@/kit/shell";
import { setRole } from "@/services";
import type { Role } from "@/domain/types";

const DEMO_ROLES: { role: Role; label: string }[] = [
  { role: "student", label: "Continue as demo Student" },
  { role: "guide", label: "Continue as demo Guide" },
  { role: "support", label: "Open Support" },
  { role: "admin", label: "Open Super Admin" },
];

function Actions({ primaryRole }: { primaryRole?: Role }) {
  const ordered = primaryRole
    ? [...DEMO_ROLES.filter((r) => r.role === primaryRole), ...DEMO_ROLES.filter((r) => r.role !== primaryRole)]
    : DEMO_ROLES;
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {ordered.map(({ role, label }, i) => (
        <Button key={role} variant={i === 0 ? "default" : "outline"} asChild>
          <Go
            href={HOME[role]}
            title={label}
            className="cursor-pointer"
          >
            <span
              onClick={() => setRole(role)}
              className="contents"
            >
              {primaryRole === role ? `Continue as demo ${role.charAt(0).toUpperCase() + role.slice(1)}` : label}
            </span>
          </Go>
        </Button>
      ))}
    </div>
  );
}

export function ComingSoon({ variant, path }: { variant: "college" | "rest"; path?: string }) {
  if (variant === "college") {
    return (
      <div data-surface="college">
        <Page
          title="College Partner portal is coming soon"
          sub="Applications, the guarded reveal of applicant contacts, profile completion, seats, leads, sponsor campaigns and billing."
          tag={<Tag kind="built">PROPOSED NEW / NEW IN NEXT</Tag>}
        >
          <Empty
            title="The College Partner portal is not in this version yet"
            hint="Use the demo roles below to explore the four available portals."
            action={<Actions />}
          />
        </Page>
      </div>
    );
  }

  const roleParam = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("role") : null;
  const primaryRole = roleParam && roleParam in HOME ? (roleParam as Role) : undefined;

  return (
    <div data-surface="public">
      <Page
        title="This part of Aarvethu isn't in this version yet"
        sub="The Student, Student Guide, Support Admin and Super Admin portals are available in this version."
        tag={<Tag kind="built">PROPOSED NEW / NEW IN NEXT</Tag>}
      >
        <Empty
          title="Coming soon"
          hint={path ? `Requested path: ${path}` : undefined}
          action={<Actions primaryRole={primaryRole} />}
        />
        {path ? (
          <p className="mt-4 text-center text-xs text-foreground">
            <span className="idcode">{path}</span>
          </p>
        ) : null}
      </Page>
    </div>
  );
}
