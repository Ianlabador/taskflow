import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { checkFeatureAvailability } from "@/middleware/plan-guard";

// GET /api/tasks/[id]/timer - Get timer sessions for a task
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check if timer feature is available
    const featureCheck = await checkFeatureAvailability(token.organizationId, "taskTimer");
    if (!featureCheck.allowed) {
      return NextResponse.json(
        {
          error: "Feature not available",
          message: featureCheck.reason,
          upgradeTo: featureCheck.upgradeTo,
        },
        { status: 403 }
      );
    }

    const sessions = await prisma.timerSession.findMany({
      where: {
        taskId: params.id,
      },
      include: {
        user: {
          select: { id: true, name: true, image: true },
        },
      },
      orderBy: { startedAt: "desc" },
    });

    // Calculate total time
    const totalTime = sessions.reduce((acc, session) => {
      return acc + (session.duration || 0);
    }, 0);

    // Check if there's an active session
    const activeSession = sessions.find((s) => !s.endedAt);

    return NextResponse.json({
      sessions,
      totalTime,
      activeSession: activeSession || null,
    });
  } catch (error) {
    console.error("Error fetching timer sessions:", error);
    return NextResponse.json(
      { error: "Failed to fetch timer sessions" },
      { status: 500 }
    );
  }
}

// POST /api/tasks/[id]/timer - Start or stop timer
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check if timer feature is available
    const featureCheck = await checkFeatureAvailability(token.organizationId, "taskTimer");
    if (!featureCheck.allowed) {
      return NextResponse.json(
        {
          error: "Feature not available",
          message: featureCheck.reason,
          upgradeTo: featureCheck.upgradeTo,
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { action } = body; // 'start' or 'stop'

    if (!["start", "stop"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid action. Use 'start' or 'stop'" },
        { status: 400 }
      );
    }

    // Verify task exists and belongs to organization
    const task = await prisma.task.findFirst({
      where: {
        id: params.id,
        project: {
          organizationId: token.organizationId,
        },
      },
    });

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    if (action === "start") {
      // Check if there's already an active session for this user on this task
      const existingSession = await prisma.timerSession.findFirst({
        where: {
          taskId: params.id,
          userId: token.id as string,
          endedAt: null,
        },
      });

      if (existingSession) {
        return NextResponse.json(
          { error: "Timer is already running for this task" },
          { status: 400 }
        );
      }

      // Create new timer session
      const session = await prisma.timerSession.create({
        data: {
          taskId: params.id,
          userId: token.id as string,
          startedAt: new Date(),
        },
        include: {
          user: {
            select: { id: true, name: true, image: true },
          },
        },
      });

      // Create activity log
      await prisma.activityLog.create({
        data: {
          taskId: params.id,
          userId: token.id as string,
          action: "timer_started",
        },
      });

      return NextResponse.json({ session, action: "started" });
    } else {
      // Stop timer
      const activeSession = await prisma.timerSession.findFirst({
        where: {
          taskId: params.id,
          userId: token.id as string,
          endedAt: null,
        },
      });

      if (!activeSession) {
        return NextResponse.json(
          { error: "No active timer session found" },
          { status: 400 }
        );
      }

      const endedAt = new Date();
      const duration = Math.floor(
        (endedAt.getTime() - activeSession.startedAt.getTime()) / 1000
      );

      // Update session
      const session = await prisma.timerSession.update({
        where: { id: activeSession.id },
        data: {
          endedAt,
          duration,
        },
        include: {
          user: {
            select: { id: true, name: true, image: true },
          },
        },
      });

      // Update total time on task
      await prisma.task.update({
        where: { id: params.id },
        data: {
          totalTimeTracked: {
            increment: duration,
          },
        },
      });

      // Create activity log
      await prisma.activityLog.create({
        data: {
          taskId: params.id,
          userId: token.id as string,
          action: "timer_stopped",
          newValue: `${duration} seconds`,
        },
      });

      return NextResponse.json({ session, action: "stopped", duration });
    }
  } catch (error) {
    console.error("Error managing timer:", error);
    return NextResponse.json(
      { error: "Failed to manage timer" },
      { status: 500 }
    );
  }
}
