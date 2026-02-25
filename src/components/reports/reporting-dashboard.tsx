"use client"

import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from "recharts";
import {
  Download,
  TrendingUp,
  TrendingDown,
  Users,
  CheckCircle2,
  Clock,
  AlertCircle,
  Calendar,
} from "lucide-react";
import { TaskStatus, Priority } from "@prisma/client";
import { formatDate, cn } from "@/lib/utils";
import { toast } from "sonner";

interface ReportingDashboardProps {
  data: {
    overview: {
      totalTasks: number;
      completedTasks: number;
      overdueTasks: number;
      completionRate: number;
      averageCompletionTime: number; // in hours
    };
    tasksByStatus: { status: string; count: number }[];
    tasksByPriority: { priority: string; count: number }[];
    tasksOverTime: { date: string; created: number; completed: number }[];
    teamPerformance: {
      userId: string;
      name: string;
      tasksAssigned: number;
      tasksCompleted: number;
      averageCompletionTime: number;
    }[];
    overdueTasks: {
      id: string;
      title: string;
      dueDate: Date;
      assignee: string;
      priority: Priority;
    }[];
  };
}

const COLORS = {
  status: {
    [TaskStatus.TODO]: "#94a3b8",
    [TaskStatus.ONGOING]: "#3b82f6",
    [TaskStatus.COMPLETED]: "#22c55e",
  },
  priority: {
    [Priority.LOW]: "#22c55e",
    [Priority.MEDIUM]: "#eab308",
    [Priority.HIGH]: "#f97316",
    [Priority.URGENT]: "#ef4444",
  },
};

export function ReportingDashboard({ data }: ReportingDashboardProps) {
  const handleExportCSV = () => {
    // Generate CSV content
    const csvContent = generateCSV(data);
    downloadFile(csvContent, "report.csv", "text/csv");
    toast.success("Report exported as CSV");
  };

  const handleExportPDF = () => {
    // In a real implementation, you would generate a PDF
    // For now, we'll just show a toast
    toast.info("PDF export coming soon");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Reports & Analytics</h2>
          <p className="text-muted-foreground">
            Track team performance and task metrics
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExportCSV}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
          <Button variant="outline" onClick={handleExportPDF}>
            <Download className="h-4 w-4 mr-2" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <OverviewCard
          title="Total Tasks"
          value={data.overview.totalTasks}
          icon={<CheckCircle2 className="h-5 w-5" />}
          trend={+12}
        />
        <OverviewCard
          title="Completion Rate"
          value={`${data.overview.completionRate}%`}
          icon={<TrendingUp className="h-5 w-5" />}
          trend={+5}
          trendLabel="vs last month"
        />
        <OverviewCard
          title="Avg. Completion Time"
          value={`${data.overview.averageCompletionTime}h`}
          icon={<Clock className="h-5 w-5" />}
          trend={-8}
          trendLabel="faster"
        />
        <OverviewCard
          title="Overdue Tasks"
          value={data.overview.overdueTasks}
          icon={<AlertCircle className="h-5 w-5" />}
          variant="danger"
        />
      </div>

      {/* Charts */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="team">Team Performance</TabsTrigger>
          <TabsTrigger value="overdue">Overdue Tasks</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Tasks by Status */}
            <Card>
              <CardHeader>
                <CardTitle>Tasks by Status</CardTitle>
                <CardDescription>Distribution of tasks across statuses</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={data.tasksByStatus}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ status, count }) => `${status}: ${count}`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="count"
                      nameKey="status"
                    >
                      {data.tasksByStatus.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={
                            COLORS.status[entry.status as TaskStatus] || "#8884d8"
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Tasks by Priority */}
            <Card>
              <CardHeader>
                <CardTitle>Tasks by Priority</CardTitle>
                <CardDescription>Distribution of tasks by priority level</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={data.tasksByPriority}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="priority" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="count" name="Tasks">
                      {data.tasksByPriority.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={
                            COLORS.priority[entry.priority as Priority] || "#8884d8"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Tasks Over Time */}
          <Card>
            <CardHeader>
              <CardTitle>Tasks Over Time</CardTitle>
              <CardDescription>Task creation and completion trends</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={data.tasksOverTime}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="created"
                    name="Created"
                    stroke="#3b82f6"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="completed"
                    name="Completed"
                    stroke="#22c55e"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="team">
          <Card>
            <CardHeader>
              <CardTitle>Team Performance</CardTitle>
              <CardDescription>Individual team member metrics</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {data.teamPerformance.map((member) => (
                  <TeamMemberRow key={member.userId} member={member} />
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="overdue">
          <Card>
            <CardHeader>
              <CardTitle>Overdue Tasks</CardTitle>
              <CardDescription>Tasks that have passed their due date</CardDescription>
            </CardHeader>
            <CardContent>
              {data.overdueTasks.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <CheckCircle2 className="h-12 w-12 mx-auto mb-3 text-green-500" />
                  <p>No overdue tasks!</p>
                  <p className="text-sm">Great job keeping up with deadlines</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.overdueTasks.map((task) => (
                    <OverdueTaskRow key={task.id} task={task} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface OverviewCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: number;
  trendLabel?: string;
  variant?: "default" | "danger";
}

function OverviewCard({
  title,
  value,
  icon,
  trend,
  trendLabel,
  variant = "default",
}: OverviewCardProps) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div
            className={cn(
              "p-2 rounded-lg",
              variant === "danger"
                ? "bg-red-100 text-red-600 dark:bg-red-900 dark:text-red-300"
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
              {trend > 0 ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )}
              <span>{Math.abs(trend)}%</span>
            </div>
          )}
        </div>
        <div className="mt-4">
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-sm text-muted-foreground">{title}</p>
          {trendLabel && (
            <p className="text-xs text-muted-foreground mt-1">{trendLabel}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

interface TeamMemberRowProps {
  member: {
    userId: string;
    name: string;
    tasksAssigned: number;
    tasksCompleted: number;
    averageCompletionTime: number;
  };
}

function TeamMemberRow({ member }: TeamMemberRowProps) {
  const completionRate =
    member.tasksAssigned > 0
      ? Math.round((member.tasksCompleted / member.tasksAssigned) * 100)
      : 0;

  return (
    <div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
          <Users className="h-5 w-5 text-primary" />
        </div>
        <div>
          <p className="font-medium">{member.name}</p>
          <p className="text-sm text-muted-foreground">
            {member.tasksCompleted} / {member.tasksAssigned} tasks completed
          </p>
        </div>
      </div>
      <div className="text-right">
        <div className="flex items-center gap-2">
          <div className="w-24 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 transition-all"
              style={{ width: `${completionRate}%` }}
            />
          </div>
          <span className="text-sm font-medium w-10">{completionRate}%</span>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Avg: {member.averageCompletionTime}h per task
        </p>
      </div>
    </div>
  );
}

interface OverdueTaskRowProps {
  task: {
    id: string;
    title: string;
    dueDate: Date;
    assignee: string;
    priority: Priority;
  };
}

function OverdueTaskRow({ task }: OverdueTaskRowProps) {
  const daysOverdue = Math.floor(
    (new Date().getTime() - new Date(task.dueDate).getTime()) / (1000 * 60 * 60 * 24)
  );

  const priorityColors = {
    [Priority.LOW]: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
    [Priority.MEDIUM]: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
    [Priority.HIGH]: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
    [Priority.URGENT]: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
  };

  return (
    <div className="flex items-center justify-between p-4 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900 rounded-lg">
      <div className="flex items-center gap-3">
        <AlertCircle className="h-5 w-5 text-red-500" />
        <div>
          <p className="font-medium">{task.title}</p>
          <p className="text-sm text-muted-foreground">
            Assigned to {task.assignee}
          </p>
        </div>
      </div>
      <div className="text-right">
        <Badge variant="outline" className={priorityColors[task.priority]}>
          {task.priority}
        </Badge>
        <p className="text-sm text-red-600 mt-1">
          {daysOverdue} days overdue
        </p>
      </div>
    </div>
  );
}

// Helper functions
function generateCSV(data: ReportingDashboardProps["data"]): string {
  const headers = [
    "Metric",
    "Value",
  ].join(",");

  const rows = [
    ["Total Tasks", data.overview.totalTasks],
    ["Completed Tasks", data.overview.completedTasks],
    ["Overdue Tasks", data.overview.overdueTasks],
    ["Completion Rate (%)", data.overview.completionRate],
    ["Average Completion Time (hours)", data.overview.averageCompletionTime],
  ].map((row) => row.join(","));

  return [headers, ...rows].join("\n");
}

function downloadFile(content: string, filename: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
