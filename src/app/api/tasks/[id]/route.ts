import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { TaskStatus, Priority, ReminderType } from "@prisma/client";
import { z } from "zod";

const updateTaskSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  assigneeId: z.string().optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  reminderType: z.nativeEnum(ReminderType).optional().nullable(),
  reminderInterval: z.number().optional().nullable(),
});

// GET /api/tasks/[id] - Get a specific task
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const task = await prisma.task.findFirst({
      where: {
        id: params.id,
        project: {
          organizationId: token.organizationId,
        },
      },
      include: {
        assignee: {
          select: { id: true, name: true, email: true, image: true },
        },
        creator: {
          select: { id: true, name: true, email: true, image: true },
        },
        category: true,
        project: {
          select: { id: true, name: true },
        },
        comments: {
          include: {
            user: {
              select: { id: true, name: true, image: true },
            },
            replies: {
              include: {
                user: {
                  select: { id: true, name: true, image: true },
                },
              },
            },
          },
          orderBy: { createdAt: "desc" },
        },
        fileAttachments: {
          include: {
            uploader: {
              select: { id: true, name: true },
            },
          },
          orderBy: { createdAt: "desc" },
        },
        activityLogs: {
          include: {
            user: {
              select: { id: true, name: true, image: true },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        },
        messages: {
          include: {
            user: {
              select: { id: true, name: true, image: true },
            },
          },
          orderBy: { createdAt: "asc" },
          take: 100,
        },
        timerSessions: {
          where: {
            userId: token.id as string,
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    return NextResponse.json({ task });
  } catch (error) {
    console.error("Error fetching task:", error);
    return NextResponse.json({ error: "Failed to fetch task" }, { status: 500 });
  }
}

// PATCH /api/tasks/[id] - Update a task
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const validatedData = updateTaskSchema.parse(body);

    // Get current task for comparison
    const currentTask = await prisma.task.findFirst({
      where: {
        id: params.id,
        project: {
          organizationId: token.organizationId,
        },
      },
    });

    if (!currentTask) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    // Build update data
    const updateData: any = {};
    const activityLogs: any[] = [];

    if (validatedData.title !== undefined && validatedData.title !== currentTask.title) {
      updateData.title = validatedData.title;
      activityLogs.push({
        taskId: params.id,
        userId: token.id as string,
        action: "title_changed",
        oldValue: currentTask.title,
        newValue: validatedData.title,
      });
    }

    if (validatedData.description !== undefined) {
      updateData.description = validatedData.description;
    }

    if (validatedData.status !== undefined && validatedData.status !== currentTask.status) {
      updateData.status = validatedData.status;
      activityLogs.push({
        taskId: params.id,
        userId: token.id as string,
        action: "status_changed",
        oldValue: currentTask.status,
        newValue: validatedData.status,
      });

      // Set completedAt if status is COMPLETED
      if (validatedData.status === TaskStatus.COMPLETED) {
        updateData.completedAt = new Date();
      } else {
        updateData.completedAt = null;
      }
    }

    if (validatedData.priority !== undefined && validatedData.priority !== currentTask.priority) {
      updateData.priority = validatedData.priority;
      activityLogs.push({
        taskId: params.id,
        userId: token.id as string,
        action: "priority_changed",
        oldValue: currentTask.priority,
        newValue: validatedData.priority,
      });
    }

    if (validatedData.assigneeId !== undefined && validatedData.assigneeId !== currentTask.assigneeId) {
      updateData.assigneeId = validatedData.assigneeId;
      const oldAssignee = currentTask.assigneeId
        ? await prisma.user.findUnique({ where: { id: currentTask.assigneeId }, select: { name: true } })
        : null;
      const newAssignee = validatedData.assigneeId
        ? await prisma.user.findUnique({ where: { id: validatedData.assigneeId }, select: { name: true } })
        : null;
      activityLogs.push({
        taskId: params.id,
        userId: token.id as string,
        action: "assignee_changed",
        oldValue: oldAssignee?.name || "Unassigned",
        newValue: newAssignee?.name || "Unassigned",
      });
    }

    if (validatedData.dueDate !== undefined) {
      const newDueDate = validatedData.dueDate ? new Date(validatedData.dueDate) : null;
      if (newDueDate?.getTime() !== currentTask.dueDate?.getTime()) {
        updateData.dueDate = newDueDate;
        activityLogs.push({
          taskId: params.id,
          userId: token.id as string,
          action: "due_date_changed",
          oldValue: currentTask.dueDate?.toISOString() || null,
          newValue: newDueDate?.toISOString() || null,
        });
      }
    }

    if (validatedData.categoryId !== undefined) {
      updateData.categoryId = validatedData.categoryId;
    }

    if (validatedData.reminderType !== undefined) {
      updateData.reminderType = validatedData.reminderType;
    }

    if (validatedData.reminderInterval !== undefined) {
      updateData.reminderInterval = validatedData.reminderInterval;
    }

    // Update task
    const task = await prisma.task.update({
      where: { id: params.id },
      data: updateData,
      include: {
        assignee: {
          select: { id: true, name: true, email: true, image: true },
        },
        category: true,
        project: {
          select: { id: true, name: true },
        },
      },
    });

    // Create activity logs
    if (activityLogs.length > 0) {
      await prisma.activityLog.createMany({
        data: activityLogs,
      });
    }

    return NextResponse.json({ task });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation error", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error updating task:", error);
    return NextResponse.json({ error: "Failed to update task" }, { status: 500 });
  }
}

// DELETE /api/tasks/[id] - Delete a task
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check if user has permission to delete (admin or task creator)
    const task = await prisma.task.findFirst({
      where: {
        id: params.id,
        project: {
          organizationId: token.organizationId,
        },
      },
      include: {
        fileAttachments: true,
      },
    });

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    const canDelete =
      token.role === "ADMIN" || task.creatorId === token.id;

    if (!canDelete) {
      return NextResponse.json(
        { error: "You don't have permission to delete this task" },
        { status: 403 }
      );
    }

    // Delete task (cascading deletes will handle related records)
    await prisma.task.delete({
      where: { id: params.id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting task:", error);
    return NextResponse.json({ error: "Failed to delete task" }, { status: 500 });
  }
}
