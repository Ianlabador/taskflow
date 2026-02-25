import { PrismaClient, Plan, Role, TaskStatus, Priority } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting database seed...\n");

  // Create permissions
  const permissions = [
    { name: "tasks:read", description: "View tasks" },
    { name: "tasks:create", description: "Create tasks" },
    { name: "tasks:update", description: "Update tasks" },
    { name: "tasks:delete", description: "Delete tasks" },
    { name: "projects:read", description: "View projects" },
    { name: "projects:create", description: "Create projects" },
    { name: "projects:update", description: "Update projects" },
    { name: "projects:delete", description: "Delete projects" },
    { name: "members:read", description: "View members" },
    { name: "members:invite", description: "Invite members" },
    { name: "members:remove", description: "Remove members" },
    { name: "billing:read", description: "View billing" },
    { name: "billing:manage", description: "Manage billing" },
    { name: "api:access", description: "Access API" },
  ];

  console.log("Creating permissions...");
  for (const permission of permissions) {
    await prisma.permission.upsert({
      where: { name: permission.name },
      update: {},
      create: permission,
    });
  }
  console.log(`✅ Created ${permissions.length} permissions\n`);

  // Create demo user
  console.log("Creating demo user...");
  const hashedPassword = await bcrypt.hash("demo123456", 12);

  const demoUser = await prisma.user.upsert({
    where: { email: "demo@taskflow.com" },
    update: {},
    create: {
      name: "Demo User",
      email: "demo@taskflow.com",
      password: hashedPassword,
    },
  });

  // Create demo organization
  const demoOrg = await prisma.organization.upsert({
    where: { slug: "demo-org" },
    update: {},
    create: {
      name: "Demo Organization",
      slug: "demo-org",
      members: {
        create: {
          userId: demoUser.id,
          role: Role.ADMIN,
        },
      },
      subscription: {
        create: {
          plan: Plan.PRO,
          status: "ACTIVE",
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      },
    },
  });

  console.log("✅ Created demo user and organization\n");

  // Create sample project
  const project = await prisma.project.upsert({
    where: {
      id: "demo-project",
    },
    update: {},
    create: {
      id: "demo-project",
      organizationId: demoOrg.id,
      name: "Sample Project",
      description: "This is a sample project to get you started with TaskFlow.",
    },
  });

  // Create sample categories
  const categories = [
    { name: "Bug", color: "#ef4444" },
    { name: "Feature", color: "#22c55e" },
    { name: "Documentation", color: "#3b82f6" },
    { name: "Design", color: "#a855f7" },
  ];

  for (const category of categories) {
    await prisma.category.upsert({
      where: {
        id: `demo-${category.name.toLowerCase()}`,
      },
      update: {},
      create: {
        id: `demo-${category.name.toLowerCase()}`,
        organizationId: demoOrg.id,
        name: category.name,
        color: category.color,
      },
    });
  }

  // Create sample tasks
  const sampleTasks = [
    {
      title: "Welcome to TaskFlow!",
      description: "This is a sample task to help you get started. You can edit, assign, and track this task.",
      status: TaskStatus.ONGOING,
      priority: Priority.HIGH,
    },
    {
      title: "Explore the dashboard",
      description: "Take a tour of the TaskFlow dashboard and discover all the features available.",
      status: TaskStatus.TODO,
      priority: Priority.MEDIUM,
    },
    {
      title: "Invite team members",
      description: "Collaborate with your team by inviting them to your organization.",
      status: TaskStatus.TODO,
      priority: Priority.LOW,
    },
    {
      title: "Create your first project",
      description: "Start organizing your work by creating a new project.",
      status: TaskStatus.COMPLETED,
      priority: Priority.MEDIUM,
    },
  ];

  for (let i = 0; i < sampleTasks.length; i++) {
    const task = sampleTasks[i];
    await prisma.task.upsert({
      where: {
        id: `demo-task-${i}`,
      },
      update: {},
      create: {
        id: `demo-task-${i}`,
        projectId: project.id,
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        creatorId: demoUser.id,
        assigneeId: demoUser.id,
      },
    });
  }

  console.log("✅ Created sample project, categories, and tasks\n");

  console.log("🎉 Database seed completed!");
  console.log("\nDemo credentials:");
  console.log("Email: demo@taskflow.com");
  console.log("Password: demo123456");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
