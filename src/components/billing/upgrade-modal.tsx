"use client"

import React from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Plan, getPlanConfig, getUpgradePath, formatBytes } from "@/lib/plans";
import {
  Check,
  X,
  Zap,
  Crown,
  Building2,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPlan: Plan;
  limitType: "tasks" | "members" | "storage" | "feature";
  currentUsage?: number;
  limit?: number;
  featureName?: string;
}

export function UpgradeModal({
  isOpen,
  onClose,
  currentPlan,
  limitType,
  currentUsage,
  limit,
  featureName,
}: UpgradeModalProps) {
  const router = useRouter();
  const upgradePlan = getUpgradePath(currentPlan);
  const currentConfig = getPlanConfig(currentPlan);

  const getLimitMessage = () => {
    switch (limitType) {
      case "tasks":
        return `You've reached the limit of ${limit} tasks on the ${currentConfig.name} plan.`;
      case "members":
        return `You've reached the limit of ${limit} members on the ${currentConfig.name} plan.`;
      case "storage":
        return `You've reached the storage limit of ${formatBytes(limit || 0)} on the ${currentConfig.name} plan.`;
      case "feature":
        return `${featureName} is not available on the ${currentConfig.name} plan.`;
      default:
        return "You've reached a plan limit.";
    }
  };

  const handleUpgrade = () => {
    router.push("/settings/billing");
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 dark:bg-amber-900 rounded-full">
              <AlertTriangle className="h-6 w-6 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <DialogTitle className="text-xl">Plan Limit Reached</DialogTitle>
              <DialogDescription className="mt-1">
                {getLimitMessage()}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="py-4">
          {currentUsage !== undefined && limit !== undefined && (
            <div className="mb-6">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-muted-foreground">Current Usage</span>
                <span className="font-medium">
                  {limitType === "storage"
                    ? `${formatBytes(currentUsage)} / ${formatBytes(limit)}`
                    : `${currentUsage} / ${limit}`}
                </span>
              </div>
              <div className="h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all"
                  style={{
                    width: `${Math.min(100, (currentUsage / limit) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          <h3 className="text-sm font-medium text-muted-foreground mb-3">
            Available Plans
          </h3>

          <div className="grid gap-4">
            {/* Current Plan */}
            <Card className="border-gray-200 dark:border-gray-700 opacity-75">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-gray-100 dark:bg-gray-800 rounded-lg">
                      <span className="text-lg">📦</span>
                    </div>
                    <div>
                      <h4 className="font-semibold">{currentConfig.name}</h4>
                      <p className="text-sm text-muted-foreground">
                        Current Plan
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">
                      {currentConfig.price === 0
                        ? "Free"
                        : `$${currentConfig.price}/mo`}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Upgrade Options */}
            {upgradePlan && (
              <UpgradeOptionCard
                plan={upgradePlan}
                isRecommended={true}
                onSelect={handleUpgrade}
              />
            )}

            {upgradePlan && getUpgradePath(upgradePlan) && (
              <UpgradeOptionCard
                plan={getUpgradePath(upgradePlan)!}
                isRecommended={false}
                onSelect={handleUpgrade}
              />
            )}
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={onClose} className="w-full sm:w-auto">
            Maybe Later
          </Button>
          {upgradePlan && (
            <Button onClick={handleUpgrade} className="w-full sm:w-auto">
              Upgrade Now
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface UpgradeOptionCardProps {
  plan: Plan;
  isRecommended?: boolean;
  onSelect: () => void;
}

function UpgradeOptionCard({
  plan,
  isRecommended,
  onSelect,
}: UpgradeOptionCardProps) {
  const config = getPlanConfig(plan);

  const getPlanIcon = () => {
    switch (plan) {
      case Plan.STARTER:
        return <Zap className="h-5 w-5 text-blue-600" />;
      case Plan.PRO:
        return <Crown className="h-5 w-5 text-purple-600" />;
      case Plan.BUSINESS:
        return <Building2 className="h-5 w-5 text-amber-600" />;
      default:
        return null;
    }
  };

  const getPlanColor = () => {
    switch (plan) {
      case Plan.STARTER:
        return "border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20";
      case Plan.PRO:
        return "border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20";
      case Plan.BUSINESS:
        return "border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20";
      default:
        return "";
    }
  };

  return (
    <Card
      className={cn(
        "cursor-pointer transition-all hover:shadow-md",
        getPlanColor(),
        isRecommended && "ring-2 ring-primary"
      )}
      onClick={onSelect}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "p-2 rounded-lg",
                plan === Plan.STARTER && "bg-blue-100 dark:bg-blue-900",
                plan === Plan.PRO && "bg-purple-100 dark:bg-purple-900",
                plan === Plan.BUSINESS && "bg-amber-100 dark:bg-amber-900"
              )}
            >
              {getPlanIcon()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-semibold">{config.name}</h4>
                {isRecommended && (
                  <span className="px-2 py-0.5 text-xs bg-primary text-primary-foreground rounded-full">
                    Recommended
                  </span>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                {config.description}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-semibold text-lg">${config.price}</p>
            <p className="text-xs text-muted-foreground">/month</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          {config.features.slice(0, 4).map((feature, index) => (
            <div key={index} className="flex items-center gap-2 text-sm">
              <Check className="h-4 w-4 text-green-500 flex-shrink-0" />
              <span className="text-muted-foreground truncate">{feature}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// Feature Gate Component
interface FeatureGateProps {
  children: React.ReactNode;
  plan: Plan;
  requiredPlan: Plan;
  fallback?: React.ReactNode;
}

export function FeatureGate({
  children,
  plan,
  requiredPlan,
  fallback,
}: FeatureGateProps) {
  const planOrder = [Plan.FREE, Plan.STARTER, Plan.PRO, Plan.BUSINESS];
  const currentIndex = planOrder.indexOf(plan);
  const requiredIndex = planOrder.indexOf(requiredPlan);

  if (currentIndex >= requiredIndex) {
    return <>{children}</>;
  }

  if (fallback) {
    return <>{fallback}</>;
  }

  return (
    <div className="p-4 border border-dashed border-gray-300 dark:border-gray-700 rounded-lg bg-gray-50/50 dark:bg-gray-900/50">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Crown className="h-4 w-4" />
        <span className="text-sm">
          Upgrade to {getPlanConfig(requiredPlan).name} to unlock this feature
        </span>
      </div>
    </div>
  );
}

// Plan Badge Component
interface PlanBadgeProps {
  plan: Plan;
  className?: string;
}

export function PlanBadge({ plan, className }: PlanBadgeProps) {
  const config = getPlanConfig(plan);

  const getBadgeStyles = () => {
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
  };

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium",
        getBadgeStyles(),
        className
      )}
    >
      {config.name}
    </span>
  );
}
