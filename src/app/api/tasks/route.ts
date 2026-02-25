import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { checkTaskLimit, checkFeatureAvailability } from "@/middleware/plan-guard";
import { TaskStatus, Priority, ReminderType, Plan } from "@prisma/client";
import { z } from "zod";

const createTaskSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().optional(),
  projectId: z.string(),
  status: z.nativeEnum(TaskStatus).optional().default(TaskStatus.TODO),
  priority: z.nativeEnum(Priority).optional().default(Priority.MEDIUM),
  assigneeId: z.string().optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  reminderType: z.nativeEnum(ReminderType).optional().nullable(),
  reminderInterval: z.number().optional().nullable(),
});

// GET /api/tasks - List tasks
export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    const status = searchParams.get("status");
    const priority = searchParams.get("priority");
    const assigneeId = searchParams.get("assigneeId");
    const categoryId = searchParams.get("categoryId");
    const search = searchParams.get("search");

    const where: any = {
      project: {
        organizationId: token.organizationId,
      },
    };

    if (projectId) where.projectId = projectId;
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (assigneeId) where.assigneeId = assigneeId;
    if (categoryId) where.categoryId = categoryId;
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    const tasks = await prisma.task.findMany({
      where,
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
        _count: {
          select: { comments: true, fileAttachments: true },
        },
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ tasks });
  } catch (error) {
    console.error("Error fetching tasks:", error);
    return NextResponse.json({ error: "Failed to fetch tasks" }, { status: 500 });
  }
}

// POST /api/tasks - Create a new task
export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check task limit
    const limitCheck = await checkTaskLimit(token.organizationId);
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          error: "Plan limit exceeded",
          message: limitCheck.reason,
          currentUsage: limitCheck.currentUsage,
          limit: limitCheck.limit,
          upgradeTo: limitCheck.upgradeTo,
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const validatedData = createTaskSchema.parse(body);

    // Check if recurring reminders are allowed
    if (validatedData.reminderType && validatedData.reminderType !== ReminderType.ONCE) {
      const featureCheck = await checkFeatureAvailability(
        token.organizationId,
        "recurringTasks"
      );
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
    }

    // Check if category is allowed
    if (validatedData.categoryId) {
      const featureCheck = await checkFeatureAvailability(token.organizationId, "categories");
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
    }

    // Verify project belongs to organization
    const project = await prisma.project.findFirst({
      where: {
        id: validatedData.projectId,
        organizationId: token.organizationId,
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Create task
    const task = await prisma.task.create({
      data: {
        title: validatedData.title,
        description: validatedData.description,
        projectId: validatedData.projectId,
        status: validatedData.status,
        priority: validatedData.priority,
        assigneeId: validatedData.assigneeId,
        creatorId: token.id as string,
        dueDate: validatedData.dueDate ? new Date(validatedData.dueDate) : null,
        categoryId: validatedData.categoryId,
        reminderType: validatedData.reminderType,
        reminderInterval: validatedData.reminderInterval,
      },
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

    // Create activity log
    await prisma.activityLog.create({
      data: {
        taskId: task.id,
        userId: token.id as string,
        action: "task_created",
        newValue: task.title,
      },
    });

    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation error", details: error.errors },
        { status: 400 }
      );
    }
    console.error("Error creating task:", error);
    return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  }
}
