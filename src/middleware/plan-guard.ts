import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { Plan, canCreateTask, canAddMember, canUploadFile, hasCapability, getPlanConfig } from "@/lib/plans";

export interface PlanCheckResult {
  allowed: boolean;
  reason?: string;
  currentUsage?: number;
  limit?: number;
  upgradeTo?: Plan;
}

// Check if user can create a new task
export async function checkTaskLimit(organizationId: string): Promise<PlanCheckResult> {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: { subscription: true },
  });

  if (!organization) {
    return { allowed: false, reason: "Organization not found" };
  }

  const plan = organization.subscription?.plan || Plan.FREE;
  const config = getPlanConfig(plan);

  // Unlimited tasks
  if (config.limits.maxTasks === null) {
    return { allowed: true };
  }

  const currentTaskCount = await prisma.task.count({
    where: {
      project: {
        organizationId,
      },
    },
  });

  if (currentTaskCount >= config.limits.maxTasks) {
    return {
      allowed: false,
      reason: `You've reached the limit of ${config.limits.maxTasks} tasks on the ${config.name} plan.`,
      currentUsage: currentTaskCount,
      limit: config.limits.maxTasks,
      upgradeTo: getNextPlan(plan),
    };
  }

  return { allowed: true, currentUsage: currentTaskCount, limit: config.limits.maxTasks };
}

// Check if user can add a new member
export async function checkMemberLimit(organizationId: string): Promise<PlanCheckResult> {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: { subscription: true },
  });

  if (!organization) {
    return { allowed: false, reason: "Organization not found" };
  }

  const plan = organization.subscription?.plan || Plan.FREE;
  const config = getPlanConfig(plan);

  // Unlimited members
  if (config.limits.maxMembers === null) {
    return { allowed: true };
  }

  const currentMemberCount = await prisma.organizationMember.count({
    where: { organizationId },
  });

  if (currentMemberCount >= config.limits.maxMembers) {
    return {
      allowed: false,
      reason: `You've reached the limit of ${config.limits.maxMembers} members on the ${config.name} plan.`,
      currentUsage: currentMemberCount,
      limit: config.limits.maxMembers,
      upgradeTo: getNextPlan(plan),
    };
  }

  return { allowed: true, currentUsage: currentMemberCount, limit: config.limits.maxMembers };
}

// Check if user can upload a file
export async function checkStorageLimit(
  organizationId: string,
  fileSize: bigint
): Promise<PlanCheckResult> {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: { subscription: true },
  });

  if (!organization) {
    return { allowed: false, reason: "Organization not found" };
  }

  const plan = organization.subscription?.plan || Plan.FREE;
  const config = getPlanConfig(plan);

  const currentStorage = await prisma.fileAttachment.aggregate({
    where: {
      task: {
        project: {
          organizationId,
        },
      },
    },
    _sum: { size: true },
  });

  const currentStorageUsed = currentStorage._sum.size || BigInt(0);
  const newTotal = currentStorageUsed + fileSize;

  if (newTotal > BigInt(config.limits.maxStorage)) {
    return {
      allowed: false,
      reason: `This upload would exceed your ${formatBytes(config.limits.maxStorage)} storage limit.`,
      currentUsage: Number(currentStorageUsed),
      limit: config.limits.maxStorage,
      upgradeTo: getNextPlan(plan),
    };
  }

  return { allowed: true, currentUsage: Number(currentStorageUsed), limit: config.limits.maxStorage };
}

// Check if a feature is available
export async function checkFeatureAvailability(
  organizationId: string,
  feature: keyof ReturnType<typeof getPlanConfig>["capabilities"]
): Promise<PlanCheckResult> {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: { subscription: true },
  });

  if (!organization) {
    return { allowed: false, reason: "Organization not found" };
  }

  const plan = organization.subscription?.plan || Plan.FREE;
  const config = getPlanConfig(plan);

  if (!config.capabilities[feature]) {
    const featureNames: Record<string, string> = {
      recurringTasks: "Recurring Tasks",
      taskTimer: "Task Timer",
      categories: "Task Categories",
      enhancedPriority: "Enhanced Priority",
      customRoles: "Custom Roles",
      apiAccess: "API Access",
      advancedReporting: "Advanced Reporting",
      webhooks: "Webhooks",
    };

    return {
      allowed: false,
      reason: `${featureNames[feature] || feature} is not available on the ${config.name} plan.`,
      upgradeTo: getNextPlan(plan),
    };
  }

  return { allowed: true };
}

// Middleware for API routes
export function createPlanGuardMiddleware(
  checkType: "task" | "member" | "storage" | "feature",
  feature?: string
) {
  return async (req: NextRequest) => {
    try {
      const token = await getToken({ req });
      
      if (!token?.organizationId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      let result: PlanCheckResult;

      switch (checkType) {
        case "task":
          result = await checkTaskLimit(token.organizationId);
          break;
        case "member":
          result = await checkMemberLimit(token.organizationId);
          break;
        case "storage": {
          const contentLength = req.headers.get("content-length");
          const fileSize = contentLength ? BigInt(contentLength) : BigInt(0);
          result = await checkStorageLimit(token.organizationId, fileSize);
          break;
        }
        case "feature":
          result = await checkFeatureAvailability(token.organizationId, feature as any);
          break;
        default:
          return NextResponse.json({ error: "Invalid check type" }, { status: 400 });
      }

      if (!result.allowed) {
        return NextResponse.json(
          {
            error: "Plan limit exceeded",
            message: result.reason,
            currentUsage: result.currentUsage,
            limit: result.limit,
            upgradeTo: result.upgradeTo,
          },
          { status: 403 }
        );
      }

      // Add plan info to headers for downstream use
      const response = NextResponse.next();
      response.headers.set("X-Plan-Check", "passed");
      return response;
    } catch (error) {
      console.error("Plan guard error:", error);
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
  };
}

// Helper function to get next plan in hierarchy
function getNextPlan(currentPlan: Plan): Plan | undefined {
  const planOrder = [Plan.FREE, Plan.STARTER, Plan.PRO, Plan.BUSINESS];
  const currentIndex = planOrder.indexOf(currentPlan);
  return planOrder[currentIndex + 1];
}

// Format bytes helper
function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

// Server action wrapper for plan checks
export function withPlanCheck<T extends (...args: any[]) => Promise<any>>(
  checkType: "task" | "member" | "feature",
  featureName?: string,
  action: T
): T {
  return (async (...args: any[]) => {
    // This would need to be called within a context where we have the organizationId
    // Implementation depends on your server action setup
    return action(...args);
  }) as T;
}
