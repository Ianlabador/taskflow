import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
});

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

// Helper functions for common queries
export async function getUserWithOrganization(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: {
      organizationMembers: {
        include: {
          organization: {
            include: {
              subscription: true,
            },
          },
        },
      },
    },
  });
}

export async function getOrganizationWithMembers(organizationId: string) {
  return prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              image: true,
            },
          },
        },
      },
      subscription: true,
      projects: {
        where: { status: "ACTIVE" },
      },
    },
  });
}

export async function getOrganizationTaskCount(organizationId: string) {
  return prisma.task.count({
    where: {
      project: {
        organizationId,
      },
    },
  });
}

export async function getOrganizationMemberCount(organizationId: string) {
  return prisma.organizationMember.count({
    where: { organizationId },
  });
}

export async function getOrganizationStorageUsed(organizationId: string) {
  const result = await prisma.fileAttachment.aggregate({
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
  return result._sum.size || BigInt(0);
}
