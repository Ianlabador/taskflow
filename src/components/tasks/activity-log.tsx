"use client"

import React from "react";
import { ActivityLog as ActivityLogType, User } from "@prisma/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDateTime, formatRelativeDate } from "@/lib/utils";
import {
  CheckCircle2,
  Clock,
  User as UserIcon,
  Calendar,
  Flag,
  FileText,
  MessageSquare,
  Play,
  Square,
  Edit3,
  Plus,
  Trash2,
  AlertCircle,
} from "lucide-react";

interface ActivityLogProps {
  activities: (ActivityLogType & {
    user: Pick<User, "id" | "name" | "image">;
  })[];
  maxHeight?: string;
}

export function ActivityLog({ activities, maxHeight = "400px" }: ActivityLogProps) {
  if (activities.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
        <Clock className="h-12 w-12 mb-3 opacity-50" />
        <p>No activity yet</p>
        <p className="text-sm">Activities will appear here when changes are made</p>
      </div>
    );
  }

  return (
    <ScrollArea className={`h-[${maxHeight}]`} style={{ maxHeight }}>
      <div className="space-y-4 pr-4">
        {activities.map((activity) => (
          <ActivityItem key={activity.id} activity={activity} />
        ))}
      </div>
    </ScrollArea>
  );
}

interface ActivityItemProps {
  activity: ActivityLogType & {
    user: Pick<User, "id" | "name" | "image">;
  };
}

function ActivityItem({ activity }: ActivityItemProps) {
  const { icon, color, description } = getActivityDetails(activity);

  return (
    <div className="flex gap-3 group">
      <div className="flex flex-col items-center">
        <div
          className={`p-2 rounded-full ${color} transition-transform group-hover:scale-110`}
        >
          {icon}
        </div>
        <div className="w-px flex-1 bg-border mt-2" />
      </div>
      <div className="flex-1 pb-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Avatar className="h-6 w-6">
              <AvatarImage src={activity.user.image || undefined} />
              <AvatarFallback className="text-xs">
                {activity.user.name?.charAt(0) || "?"}
              </AvatarFallback>
            </Avatar>
            <span className="font-medium text-sm">{activity.user.name}</span>
          </div>
          <time
            className="text-xs text-muted-foreground"
            title={formatDateTime(activity.createdAt)}
          >
            {formatRelativeDate(activity.createdAt)}
          </time>
        </div>
        <p className="text-sm mt-1 text-muted-foreground">{description}</p>
        {activity.newValue && (
          <div className="mt-2 text-sm bg-muted/50 p-2 rounded">
            {activity.oldValue && (
              <span className="line-through text-muted-foreground mr-2">
                {formatValue(activity.action, activity.oldValue)}
              </span>
            )}
            <span className="font-medium">
              {formatValue(activity.action, activity.newValue)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function getActivityDetails(activity: ActivityLogType) {
  switch (activity.action) {
    case "task_created":
      return {
        icon: <Plus className="h-4 w-4" />,
        color: "bg-green-100 text-green-600 dark:bg-green-900 dark:text-green-300",
        description: "created this task",
      };
    case "status_changed":
      return {
        icon: <CheckCircle2 className="h-4 w-4" />,
        color: "bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300",
        description: "changed the status",
      };
    case "priority_changed":
      return {
        icon: <Flag className="h-4 w-4" />,
        color: "bg-orange-100 text-orange-600 dark:bg-orange-900 dark:text-orange-300",
        description: "changed the priority",
      };
    case "assignee_changed":
      return {
        icon: <UserIcon className="h-4 w-4" />,
        color: "bg-purple-100 text-purple-600 dark:bg-purple-900 dark:text-purple-300",
        description: "changed the assignee",
      };
    case "due_date_changed":
      return {
        icon: <Calendar className="h-4 w-4" />,
        color: "bg-yellow-100 text-yellow-600 dark:bg-yellow-900 dark:text-yellow-300",
        description: "changed the due date",
      };
    case "title_changed":
    case "description_changed":
      return {
        icon: <Edit3 className="h-4 w-4" />,
        color: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
        description: `changed the ${activity.action.replace("_changed", "")}`,
      };
    case "file_attached":
      return {
        icon: <FileText className="h-4 w-4" />,
        color: "bg-cyan-100 text-cyan-600 dark:bg-cyan-900 dark:text-cyan-300",
        description: "attached a file",
      };
    case "file_deleted":
      return {
        icon: <Trash2 className="h-4 w-4" />,
        color: "bg-red-100 text-red-600 dark:bg-red-900 dark:text-red-300",
        description: "deleted a file",
      };
    case "comment_added":
      return {
        icon: <MessageSquare className="h-4 w-4" />,
        color: "bg-indigo-100 text-indigo-600 dark:bg-indigo-900 dark:text-indigo-300",
        description: "added a comment",
      };
    case "timer_started":
      return {
        icon: <Play className="h-4 w-4" />,
        color: "bg-emerald-100 text-emerald-600 dark:bg-emerald-900 dark:text-emerald-300",
        description: "started the timer",
      };
    case "timer_stopped":
      return {
        icon: <Square className="h-4 w-4" />,
        color: "bg-rose-100 text-rose-600 dark:bg-rose-900 dark:text-rose-300",
        description: "stopped the timer",
      };
    default:
      return {
        icon: <AlertCircle className="h-4 w-4" />,
        color: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
        description: activity.action.replace(/_/g, " "),
      };
  }
}

function formatValue(action: string, value: string): string {
  if (action === "due_date_changed") {
    try {
      const date = new Date(value);
      return date.toLocaleDateString();
    } catch {
      return value;
    }
  }
  return value;
}

// Activity Log Summary Component
interface ActivityLogSummaryProps {
  activities: ActivityLogType[];
}

export function ActivityLogSummary({ activities }: ActivityLogSummaryProps) {
  const summary = activities.reduce(
    (acc, activity) => {
      acc[activity.action] = (acc[activity.action] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const totalActivities = activities.length;
  const uniqueActions = Object.keys(summary).length;

  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="bg-muted/50 p-4 rounded-lg">
        <p className="text-2xl font-bold">{totalActivities}</p>
        <p className="text-sm text-muted-foreground">Total Activities</p>
      </div>
      <div className="bg-muted/50 p-4 rounded-lg">
        <p className="text-2xl font-bold">{uniqueActions}</p>
        <p className="text-sm text-muted-foreground">Action Types</p>
      </div>
    </div>
  );
}
