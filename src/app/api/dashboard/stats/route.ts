import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { TaskStatus, Priority } from "@prisma/client";

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const organizationId = token.organizationId;

    // Get total tasks
    const totalTasks = await prisma.task.count({
      where: {
        project: {
          organizationId,
        },
      },
    });

    // Get tasks by status
    const tasksByStatusGroup = await prisma.task.groupBy({
      by: ["status"],
      where: {
        project: {
          organizationId,
        },
      },
      _count: {
        status: true,
      },
    });

    const tasksByStatus = tasksByStatusGroup.reduce((acc, item) => {
      acc[item.status] = item._count.status;
      return acc;
    }, {} as Record<TaskStatus, number>);

    // Get tasks by priority
    const tasksByPriorityGroup = await prisma.task.groupBy({
      by: ["priority"],
      where: {
        project: {
          organizationId,
        },
      },
      _count: {
        priority: true,
      },
    });

    const tasksByPriority = tasksByPriorityGroup.reduce((acc, item) => {
      acc[item.priority] = item._count.priority;
      return acc;
    }, {} as Record<Priority, number>);

    // Get overdue tasks
    const overdueTasks = await prisma.task.count({
      where: {
        project: {
          organizationId,
        },
        dueDate: {
          lt: new Date(),
        },
        status: {
          not: TaskStatus.COMPLETED,
        },
      },
    });

    // Get total projects
    const totalProjects = await prisma.project.count({
      where: {
        organizationId,
      },
    });

    // Get total members
    const totalMembers = await prisma.organizationMember.count({
      where: {
        organizationId,
      },
    });

    // Get storage used
    const storageResult = await prisma.fileAttachment.aggregate({
      where: {
        task: {
          project: {
            organizationId,
          },
        },
      },
      _sum: {
        size: true,
      },
    });

    const storageUsed = Number(storageResult._sum.size || 0);

    // Get max storage from organization
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { maxStorage: true },
    });

    const maxStorage = Number(organization?.maxStorage || 104857600); // 100MB default

    // Get recent tasks
    const recentTasks = await prisma.task.findMany({
      where: {
        project: {
          organizationId,
        },
      },
      include: {
        project: {
          select: { name: true },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
      take: 5,
    });

    return NextResponse.json({
      totalTasks,
      tasksByStatus,
      tasksByPriority,
      overdueTasks,
      totalProjects,
      totalMembers,
      storageUsed,
      maxStorage,
      recentTasks,
    });
  } catch (error) {
    console.error("Error fetching dashboard stats:", error);
    return NextResponse.json(
      { error: "Failed to fetch dashboard stats" },
      { status: 500 }
    );
  }
}
