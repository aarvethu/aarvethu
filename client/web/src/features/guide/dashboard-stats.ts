export type GuideDashboardStat = { label: string; value: number | string };

export type GuideDashboardInput = {
  credits?: number;
  leadsAcquired?: number;
  activeStudents?: number;
  openGuidanceLeads?: number;
};

export function guideDashboardStats(
  input: GuideDashboardInput,
): GuideDashboardStat[] {
  return [
    { label: "Credits", value: input.credits || 0 },
    { label: "Leads acquired", value: input.leadsAcquired || 0 },
    { label: "Active students", value: input.activeStudents || 0 },
    { label: "Open guidance leads", value: input.openGuidanceLeads || 0 },
  ];
}
