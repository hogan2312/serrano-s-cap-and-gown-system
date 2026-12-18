/** Canonical TanStack Query keys used throughout SCAG. */
export const queryKeys = {
  dashboard: {
    all: ["dashboard"] as const,
    forAccess: (canOperate: boolean, canFinance: boolean, canAudit: boolean) => ["dashboard", canOperate, canFinance, canAudit] as const,
  },
  academicManagement: {
    directory: ["academic-management", "directory"] as const,
    sections: (schoolYearId: string) => ["academic-management", "sections", schoolYearId] as const,
  },
  activityLogs: ["activity-logs"] as const,
  inventory: { items: ["inventory", "items"] as const },
  rolePermissions: ["role-permissions"] as const,
  users: { directory: ["users", "directory"] as const },
  students: {
    directorySetup: ["students", "directory-setup"] as const,
    sections: (schoolYearId: string) => ["students", "sections", schoolYearId] as const,
    records: (sectionId: string) => ["students", "records", sectionId] as const,
    sizeHistory: (studentId: string) => ["students", "size-history", studentId] as const,
  },
  tableRows: (table: string, select: string, orderField?: string) => ["table-rows", table, select, orderField ?? null] as const,
};
