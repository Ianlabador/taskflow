import { Plan } from "@prisma/client";

export interface PlanConfig {
  name: string;
  price: number;
  currency: string;
  interval: "month" | "year";
  description: string;
  features: string[];
  limits: {
    maxTasks: number | null; // null = unlimited
    maxMembers: number | null;
    maxStorage: number; // in bytes
  };
  capabilities: {
    recurringTasks: boolean;
    taskTimer: boolean;
    categories: boolean;
    enhancedPriority: boolean;
    customRoles: boolean;
    apiAccess: boolean;
    advancedReporting: boolean;
    webhooks: boolean;
  };
}

export const PLAN_CONFIG: Record<Plan, PlanConfig> = {
  [Plan.FREE]: {
    name: "Free",
    price: 0,
    currency: "USD",
    interval: "month",
    description: "Perfect for individuals and small teams getting started",
    features: [
      "Up to 4 tasks",
      "Up to 3 team members",
      "100MB file storage",
      "Basic task management",
      "Activity log",
      "File attachments",
      "Basic reminders (one-time)",
    ],
    limits: {
      maxTasks: 4,
      maxMembers: 3,
      maxStorage: 100 * 1024 * 1024, // 100MB
    },
    capabilities: {
      recurringTasks: false,
      taskTimer: false,
      categories: false,
      enhancedPriority: false,
      customRoles: false,
      apiAccess: false,
      advancedReporting: false,
      webhooks: false,
    },
  },
  [Plan.STARTER]: {
    name: "Starter",
    price: 9,
    currency: "USD",
    interval: "month",
    description: "For growing teams that need more flexibility",
    features: [
      "Unlimited tasks",
      "Unlimited members",
      "1GB file storage",
      "Recurring tasks (daily/weekly)",
      "All Free features",
      "Priority email support",
    ],
    limits: {
      maxTasks: null,
      maxMembers: null,
      maxStorage: 1 * 1024 * 1024 * 1024, // 1GB
    },
    capabilities: {
      recurringTasks: true,
      taskTimer: false,
      categories: false,
      enhancedPriority: false,
      customRoles: false,
      apiAccess: false,
      advancedReporting: false,
      webhooks: false,
    },
  },
  [Plan.PRO]: {
    name: "Pro",
    price: 29,
    currency: "USD",
    interval: "month",
    description: "For professional teams with advanced needs",
    features: [
      "Everything in Starter",
      "10GB file storage",
      "Advanced task timer",
      "Task categories & labels",
      "Enhanced priority system",
      "Advanced filtering",
      "Time tracking reports",
    ],
    limits: {
      maxTasks: null,
      maxMembers: null,
      maxStorage: 10 * 1024 * 1024 * 1024, // 10GB
    },
    capabilities: {
      recurringTasks: true,
      taskTimer: true,
      categories: true,
      enhancedPriority: true,
      customRoles: false,
      apiAccess: false,
      advancedReporting: false,
      webhooks: false,
    },
  },
  [Plan.BUSINESS]: {
    name: "Business",
    price: 99,
    currency: "USD",
    interval: "month",
    description: "For organizations that need enterprise features",
    features: [
      "Everything in Pro",
      "100GB file storage",
      "Advanced role permissions",
      "Custom roles",
      "Full API access",
      "Advanced reporting dashboard",
      "Exportable reports (CSV/PDF)",
      "Webhook integrations",
      "Dedicated support",
    ],
    limits: {
      maxTasks: null,
      maxMembers: null,
      maxStorage: 100 * 1024 * 1024 * 1024, // 100GB
    },
    capabilities: {
      recurringTasks: true,
      taskTimer: true,
      categories: true,
      enhancedPriority: true,
      customRoles: true,
      apiAccess: true,
      advancedReporting: true,
      webhooks: true,
    },
  },
};

export function getPlanConfig(plan: Plan): PlanConfig {
  return PLAN_CONFIG[plan];
}

export function canCreateTask(currentTaskCount: number, plan: Plan): boolean {
  const config = PLAN_CONFIG[plan];
  if (config.limits.maxTasks === null) return true;
  return currentTaskCount < config.limits.maxTasks;
}

export function canAddMember(currentMemberCount: number, plan: Plan): boolean {
  const config = PLAN_CONFIG[plan];
  if (config.limits.maxMembers === null) return true;
  return currentMemberCount < config.limits.maxMembers;
}

export function canUploadFile(
  currentStorageUsed: bigint,
  fileSize: bigint,
  plan: Plan
): boolean {
  const config = PLAN_CONFIG[plan];
  const newTotal = currentStorageUsed + fileSize;
  return newTotal <= BigInt(config.limits.maxStorage);
}

export function getRemainingStorage(currentStorageUsed: bigint, plan: Plan): bigint {
  const config = PLAN_CONFIG[plan];
  const maxStorage = BigInt(config.limits.maxStorage);
  return maxStorage > currentStorageUsed ? maxStorage - currentStorageUsed : BigInt(0);
}

export function formatBytes(bytes: bigint | number): string {
  const numBytes = typeof bytes === "bigint" ? Number(bytes) : bytes;
  if (numBytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(numBytes) / Math.log(k));
  return parseFloat((numBytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

export function getStoragePercentage(currentStorageUsed: bigint, plan: Plan): number {
  const config = PLAN_CONFIG[plan];
  const maxStorage = Number(config.limits.maxStorage);
  const used = Number(currentStorageUsed);
  return Math.min(100, (used / maxStorage) * 100);
}

export function hasCapability(
  plan: Plan,
  capability: keyof PlanConfig["capabilities"]
): boolean {
  return PLAN_CONFIG[plan].capabilities[capability];
}

export function getPlanDisplayName(plan: Plan): string {
  return PLAN_CONFIG[plan].name;
}

export function getPlanPrice(plan: Plan): string {
  const config = PLAN_CONFIG[plan];
  if (config.price === 0) return "Free";
  return `$${config.price}/${config.interval}`;
}

export function getUpgradePath(currentPlan: Plan): Plan | null {
  const planOrder: Plan[] = [Plan.FREE, Plan.STARTER, Plan.PRO, Plan.BUSINESS];
  const currentIndex = planOrder.indexOf(currentPlan);
  if (currentIndex < planOrder.length - 1) {
    return planOrder[currentIndex + 1];
  }
  return null;
}

export function getPlanBadgeColor(plan: Plan): string {
  switch (plan) {
    case Plan.FREE:
      return "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
    case Plan.STARTER:
      return "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300";
    case Plan.PRO:
      return "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300";
    case Plan.BUSINESS:
      return "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300";
    default:
      return "bg-gray-100 text-gray-700";
  }
}
