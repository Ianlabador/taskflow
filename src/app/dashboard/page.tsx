"use client";

import React from "react";
import { useSession } from "next-auth/react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import {
  CheckSquare,
  Clock,
  Users,
  FolderKanban,
  TrendingUp,
  AlertCircle,
  ArrowRight,
  Plus,
} from "lucide-react";
import { formatDate, cn, formatBytes } from "@/lib/utils";
import { Plan, TaskStatus, Priority } from "@prisma/client";
import { useQuery } from "@tanstack/react-query";
import { PlanBadge, UpgradeModal } from "@/components/billing/upgrade-modal";
import { getPlanConfig, formatBytes as formatBytesUtil } from "@/lib/plans";

interface DashboardStats {
  totalTasks: number;
  tasksByStatus: Record<TaskStatus, number>;
  tasksByPriority: Record<Priority, number>;
  overdueTasks: number;
  totalProjects: number;
  totalMembers: number;
  storageUsed: number;
  maxStorage: number;
  recentTasks: any[];
}

export default function DashboardPage() {
  const { data: session } = useSession();
  const userPlan = (session?.user?.plan as Plan) || Plan.FREE;
  const planConfig = getPlanConfig(userPlan);

  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const response = await fetch("/api/dashboard/stats");
      if (!response.ok) throw new Error("Failed to fetch stats");
      return response.json();
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  const taskLimitReached =
    planConfig.limits.maxTasks !== null &&
    stats &&
    stats.totalTasks >= planConfig.limits.maxTasks;

  const memberLimitReached =
    planConfig.limits.maxMembers !== null &&
    stats &&
    stats.totalMembers >= planConfig.limits.maxMembers;

  const storagePercentage = stats
    ? (stats.storageUsed / stats.maxStorage) * 100
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">
            Welcome back, {session?.user?.name}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/dashboard/projects">
              <FolderKanban className="mr-2 h-4 w-4" />
              Projects
            </Link>
          </Button>
          <Button asChild>
            <Link href="/dashboard/tasks/new">
              <Plus className="mr-2 h-4 w-4" />
              New Task
            </Link>
          </Button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Tasks"
          value={stats?.totalTasks || 0}
          icon={<CheckSquare className="h-5 w-5" />}
          description={
            planConfig.limits.maxTasks
              ? `of ${planConfig.limits.maxTasks} limit`
              : "Unlimited"
          }
          alert={taskLimitReached}
        />
        <StatCard
          title="In Progress"
          value={stats?.tasksByStatus?.ONGOING || 0}
          icon={<Clock className="h-5 w-5" />}
          trend={+5}
        />
        <StatCard
          title="Team Members"
          value={stats?.totalMembers || 0}
          icon={<Users className="h-5 w-5" />}
          description={
            planConfig.limits.maxMembers
              ? `of ${planConfig.limits.maxMembers} limit`
              : "Unlimited"
          }
          alert={memberLimitReached}
        />
        <StatCard
          title="Projects"
          value={stats?.totalProjects || 0}
          icon={<FolderKanban className="h-5 w-5" />}
        />
      </div>

      {/* Storage & Plan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Storage Usage */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Storage Usage</CardTitle>
            <CardDescription>
              {formatBytesUtil(stats?.storageUsed || 0)} of{" "}
              {formatBytesUtil(stats?.maxStorage || 0)} used
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Progress
              value={storagePercentage}
              className={cn(
                "h-2",
                storagePercentage >= 90 && "bg-red-500",
                storagePercentage >= 70 && storagePercentage < 90 && "bg-yellow-500"
              )}
            />
            <div className="flex justify-between mt-2 text-sm text-muted-foreground">
              <span>{Math.round(storagePercentage)}% used</span>
              <span>{formatBytesUtil((stats?.maxStorage || 0) - (stats?.storageUsed || 0))} remaining</span>
            </div>
          </CardContent>
        </Card>

        {/* Current Plan */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center justify-between">
              Current Plan
              <PlanBadge plan={userPlan} />
            </CardTitle>
            <CardDescription>{planConfig.description}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {planConfig.features.slice(0, 4).map((feature, index) => (
                <div key={index} className="flex items-center gap-2 text-sm">
                  <CheckSquare className="h-4 w-4 text-green-500" />
                  <span>{feature}</span>
                </div>
              ))}
            </div>
            <Button variant="outline" className="w-full mt-4" asChild>
              <Link href="/settings/billing">
                Manage Plan
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Tasks by Status & Priority */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Tasks by Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(stats?.tasksByStatus || {}).map(([status, count]) => (
                <div key={status} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className={cn(
                        status === TaskStatus.TODO &&
                          "bg-slate-100 text-slate-700",
                        status === TaskStatus.ONGOING &&
                          "bg-blue-100 text-blue-700",
                        status === TaskStatus.COMPLETED &&
                          "bg-green-100 text-green-700"
                      )}
                    >
                      {status}
                    </Badge>
                  </div>
                  <span className="font-medium">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Tasks by Priority</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(stats?.tasksByPriority || {}).map(([priority, count]) => (
                <div key={priority} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className={cn(
                        priority === Priority.LOW && "bg-green-100 text-green-700",
                        priority === Priority.MEDIUM &&
                          "bg-yellow-100 text-yellow-700",
                        priority === Priority.HIGH &&
                          "bg-orange-100 text-orange-700",
                        priority === Priority.URGENT && "bg-red-100 text-red-700"
                      )}
                    >
                      {priority}
                    </Badge>
                  </div>
                  <span className="font-medium">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Tasks */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-lg">Recent Tasks</CardTitle>
            <CardDescription>Your most recently updated tasks</CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/tasks">View All</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {stats?.recentTasks && stats.recentTasks.length > 0 ? (
            <div className="space-y-3">
              {stats.recentTasks.map((task: any) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                >
                  <div>
                    <p className="font-medium">{task.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {task.project.name} • Updated{" "}
                      {formatDate(task.updatedAt)}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      task.status === TaskStatus.TODO &&
                        "bg-slate-100 text-slate-700",
                      task.status === TaskStatus.ONGOING &&
                        "bg-blue-100 text-blue-700",
                      task.status === TaskStatus.COMPLETED &&
                        "bg-green-100 text-green-700"
                    )}
                  >
                    {task.status}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <CheckSquare className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>No tasks yet</p>
              <p className="text-sm">Create your first task to get started</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

interface StatCardProps {
  title: string;
  value: number | string;
  icon: React.ReactNode;
  description?: string;
  trend?: number;
  alert?: boolean;
}

function StatCard({ title, value, icon, description, trend, alert }: StatCardProps) {
  return (
    <Card className={cn(alert && "border-red-500")}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div
            className={cn(
              "p-2 rounded-lg",
              alert
                ? "bg-red-100 text-red-600"
                : "bg-primary/10 text-primary"
            )}
          >
            {icon}
          </div>
          {trend !== undefined && (
            <div
              className={cn(
                "flex items-center gap-1 text-sm",
                trend > 0 ? "text-green-600" : "text-red-600"
              )}
            >
              <TrendingUp className="h-4 w-4" />
              <span>{Math.abs(trend)}%</span>
            </div>
          )}
          {alert && (
            <div className="text-red-600">
              <AlertCircle className="h-5 w-5" />
            </div>
          )}
        </div>
        <div className="mt-4">
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-sm text-muted-foreground">{title}</p>
          {description && (
            <p className="text-xs text-muted-foreground mt-1">{description}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
