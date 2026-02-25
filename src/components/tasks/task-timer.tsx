"use client"

import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TimerSession, User } from "@prisma/client";
import { Play, Square, Clock, History, Timer } from "lucide-react";
import { cn, formatDuration, formatDurationDetailed } from "@/lib/utils";
import { toast } from "sonner";

interface TaskTimerProps {
  taskId: string;
  totalTimeTracked: number;
  timerSessions: (TimerSession & {
    user: Pick<User, "id" | "name" | "image">;
  })[];
  activeSession: TimerSession | null;
  onStart: () => Promise<void>;
  onStop: () => Promise<void>;
}

export function TaskTimer({
  taskId,
  totalTimeTracked,
  timerSessions,
  activeSession: initialActiveSession,
  onStart,
  onStop,
}: TaskTimerProps) {
  const [activeSession, setActiveSession] = useState<TimerSession | null>(
    initialActiveSession
  );
  const [elapsedTime, setElapsedTime] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Update elapsed time every second when timer is active
  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (activeSession) {
      interval = setInterval(() => {
        const now = new Date().getTime();
        const start = new Date(activeSession.startedAt).getTime();
        setElapsedTime(Math.floor((now - start) / 1000));
      }, 1000);
    } else {
      setElapsedTime(0);
    }

    return () => clearInterval(interval);
  }, [activeSession]);

  const handleStart = async () => {
    setIsLoading(true);
    try {
      await onStart();
      // Create a temporary session for UI
      setActiveSession({
        id: "temp",
        taskId,
        userId: "",
        startedAt: new Date(),
        endedAt: null,
        duration: null,
        createdAt: new Date(),
      });
      toast.success("Timer started");
    } catch (error) {
      toast.error("Failed to start timer");
    } finally {
      setIsLoading(false);
    }
  };

  const handleStop = async () => {
    setIsLoading(true);
    try {
      await onStop();
      setActiveSession(null);
      toast.success("Timer stopped");
    } catch (error) {
      toast.error("Failed to stop timer");
    } finally {
      setIsLoading(false);
    }
  };

  const totalTime = totalTimeTracked + elapsedTime;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center gap-2">
          <Timer className="h-5 w-5" />
          Time Tracking
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Main Timer Display */}
        <div className="text-center py-6">
          <div
            className={cn(
              "text-5xl font-mono font-bold tracking-tight",
              activeSession && "timer-active text-primary"
            )}
          >
            {formatDurationDetailed(elapsedTime || totalTime)}
          </div>
          <p className="text-sm text-muted-foreground mt-2">
            {activeSession
              ? "Timer running"
              : totalTime > 0
              ? `Total time: ${formatDuration(totalTime)}`
              : "No time tracked yet"}
          </p>
        </div>

        {/* Control Buttons */}
        <div className="flex justify-center gap-3">
          {!activeSession ? (
            <Button
              onClick={handleStart}
              disabled={isLoading}
              className="gap-2"
              size="lg"
            >
              <Play className="h-4 w-4" />
              Start Timer
            </Button>
          ) : (
            <Button
              onClick={handleStop}
              disabled={isLoading}
              variant="destructive"
              className="gap-2"
              size="lg"
            >
              <Square className="h-4 w-4" />
              Stop Timer
            </Button>
          )}
        </div>

        {/* Active Timer Indicator */}
        {activeSession && (
          <div className="flex items-center justify-center gap-2 text-sm text-primary">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
            </span>
            Recording time...
          </div>
        )}

        {/* Session History */}
        {timerSessions.length > 0 && (
          <div className="border-t pt-4 mt-4">
            <h4 className="text-sm font-medium flex items-center gap-2 mb-3">
              <History className="h-4 w-4" />
              Recent Sessions
            </h4>
            <div className="space-y-2 max-h-[200px] overflow-y-auto">
              {timerSessions.slice(0, 10).map((session) => (
                <SessionItem key={session.id} session={session} />
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface SessionItemProps {
  session: TimerSession & {
    user: Pick<User, "id" | "name" | "image">;
  };
}

function SessionItem({ session }: SessionItemProps) {
  const isActive = !session.endedAt;

  return (
    <div
      className={cn(
        "flex items-center justify-between p-2 rounded-lg text-sm",
        isActive
          ? "bg-primary/10 text-primary"
          : "bg-muted/50 text-muted-foreground"
      )}
    >
      <div className="flex items-center gap-2">
        <Clock className="h-4 w-4" />
        <span>{session.user.name}</span>
      </div>
      <div className="flex items-center gap-3">
        <span className="font-mono">
          {isActive
            ? "In progress"
            : session.duration
            ? formatDuration(session.duration)
            : "-"}
        </span>
        <span className="text-xs">
          {new Date(session.startedAt).toLocaleDateString()}
        </span>
      </div>
    </div>
  );
}

// Compact Timer Component (for task list view)
interface CompactTimerProps {
  totalTimeTracked: number;
  isActive: boolean;
  onToggle: () => void;
}

export function CompactTimer({
  totalTimeTracked,
  isActive,
  onToggle,
}: CompactTimerProps) {
  const [elapsedTime, setElapsedTime] = useState(0);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isActive) {
      interval = setInterval(() => {
        setElapsedTime((prev) => prev + 1);
      }, 1000);
    } else {
      setElapsedTime(0);
    }
    return () => clearInterval(interval);
  }, [isActive]);

  const displayTime = isActive ? elapsedTime : totalTimeTracked;

  return (
    <button
      onClick={onToggle}
      className={cn(
        "flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium transition-colors",
        isActive
          ? "bg-primary/10 text-primary hover:bg-primary/20"
          : "bg-muted text-muted-foreground hover:bg-muted/80"
      )}
    >
      {isActive ? (
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
        </span>
      ) : (
        <Clock className="h-3 w-3" />
      )}
      <span className="font-mono">{formatDuration(displayTime)}</span>
    </button>
  );
}

// Timer Summary Component (for reports)
interface TimerSummaryProps {
  sessions: TimerSession[];
}

export function TimerSummary({ sessions }: TimerSummaryProps) {
  const totalTime = sessions.reduce((acc, session) => {
    return acc + (session.duration || 0);
  }, 0);

  const uniqueUsers = new Set(sessions.map((s) => s.userId)).size;
  const averageSessionTime =
    sessions.length > 0 ? Math.round(totalTime / sessions.length) : 0;

  return (
    <div className="grid grid-cols-3 gap-4">
      <div className="bg-muted/50 p-4 rounded-lg text-center">
        <p className="text-2xl font-bold font-mono">{formatDuration(totalTime)}</p>
        <p className="text-xs text-muted-foreground">Total Time</p>
      </div>
      <div className="bg-muted/50 p-4 rounded-lg text-center">
        <p className="text-2xl font-bold">{sessions.length}</p>
        <p className="text-xs text-muted-foreground">Sessions</p>
      </div>
      <div className="bg-muted/50 p-4 rounded-lg text-center">
        <p className="text-2xl font-bold font-mono">
          {formatDuration(averageSessionTime)}
        </p>
        <p className="text-xs text-muted-foreground">Avg Session</p>
      </div>
    </div>
  );
}
