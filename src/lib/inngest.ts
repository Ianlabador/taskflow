import { Inngest } from "inngest";
import { prisma } from "./prisma";
import { ReminderType, Plan } from "@prisma/client";
import { getPlanConfig } from "./plans";
import nodemailer from "nodemailer";

// Initialize Inngest client
export const inngest = new Inngest({
  id: "taskflow",
  eventKey: process.env.INNGEST_EVENT_KEY,
});

// Email transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || "587"),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },
});

// ==================== BACKGROUND JOBS ====================

// 1. Recurring Reminder Scheduler (Starter+ plans)
export const recurringReminderFunction = inngest.createFunction(
  { id: "recurring-reminders" },
  { cron: "0 */6 * * *" }, // Run every 6 hours
  async ({ step }) => {
    // Find all tasks with recurring reminders
    const tasks = await step.run("fetch-recurring-tasks", async () => {
      return prisma.task.findMany({
        where: {
          reminderType: {
            in: [ReminderType.DAILY, ReminderType.WEEKLY],
          },
          status: {
            not: "COMPLETED",
          },
        },
        include: {
          assignee: {
            select: { id: true, name: true, email: true },
          },
          project: {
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
    });

    for (const task of tasks) {
      const plan = task.project.organization.subscription?.plan || Plan.FREE;
      const config = getPlanConfig(plan);

      // Skip if recurring tasks not available on plan
      if (!config.capabilities.recurringTasks) continue;

      const now = new Date();
      const lastReminder = task.lastReminderAt;
      const interval = task.reminderInterval || 1;

      let shouldSend = false;

      if (!lastReminder) {
        shouldSend = true;
      } else {
        const hoursSinceLastReminder =
          (now.getTime() - new Date(lastReminder).getTime()) / (1000 * 60 * 60);

        if (task.reminderType === ReminderType.DAILY) {
          shouldSend = hoursSinceLastReminder >= interval * 24;
        } else if (task.reminderType === ReminderType.WEEKLY) {
          shouldSend = hoursSinceLastReminder >= interval * 7 * 24;
        }
      }

      if (shouldSend && task.assignee?.email) {
        await step.run(`send-reminder-${task.id}`, async () => {
          await sendReminderEmail(task.assignee!, task);
        });

        await step.run(`update-last-reminder-${task.id}`, async () => {
          await prisma.task.update({
            where: { id: task.id },
            data: { lastReminderAt: new Date() },
          });
        });
      }
    }

    return { processed: tasks.length };
  }
);

// 2. Due Date Notifications (Daily at 9 AM)
export const dueDateNotificationFunction = inngest.createFunction(
  { id: "due-date-notifications" },
  { cron: "0 9 * * *" }, // Run daily at 9 AM
  async ({ step }) => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);

    const dayAfterTomorrow = new Date(tomorrow);
    dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 1);

    // Find tasks due tomorrow
    const tasksDueTomorrow = await step.run("fetch-due-tomorrow", async () => {
      return prisma.task.findMany({
        where: {
          dueDate: {
            gte: tomorrow,
            lt: dayAfterTomorrow,
          },
          status: {
            not: "COMPLETED",
          },
          assigneeId: {
            not: null,
          },
        },
        include: {
          assignee: {
            select: { id: true, name: true, email: true },
          },
          project: {
            select: { name: true },
          },
        },
      });
    });

    // Find overdue tasks
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const overdueTasks = await step.run("fetch-overdue", async () => {
      return prisma.task.findMany({
        where: {
          dueDate: {
            lt: today,
          },
          status: {
            not: "COMPLETED",
          },
          assigneeId: {
            not: null,
          },
        },
        include: {
          assignee: {
            select: { id: true, name: true, email: true },
          },
          project: {
            select: { name: true },
          },
        },
      });
    });

    // Send notifications
    for (const task of tasksDueTomorrow) {
      if (task.assignee?.email) {
        await step.run(`notify-due-tomorrow-${task.id}`, async () => {
          await sendDueDateEmail(task.assignee!, task, "tomorrow");
        });
      }
    }

    for (const task of overdueTasks) {
      if (task.assignee?.email) {
        await step.run(`notify-overdue-${task.id}`, async () => {
          await sendDueDateEmail(task.assignee!, task, "overdue");
        });
      }
    }

    return {
      dueTomorrow: tasksDueTomorrow.length,
      overdue: overdueTasks.length,
    };
  }
);

// 3. Storage Quota Warnings
export const storageQuotaFunction = inngest.createFunction(
  { id: "storage-quota-warnings" },
  { cron: "0 0 * * *" }, // Run daily at midnight
  async ({ step }) => {
    const organizations = await step.run("fetch-organizations", async () => {
      return prisma.organization.findMany({
        include: {
          subscription: true,
          members: {
            where: { role: "ADMIN" },
            include: {
              user: {
                select: { email: true, name: true },
              },
            },
          },
        },
      });
    });

    for (const org of organizations) {
      const plan = org.subscription?.plan || Plan.FREE;
      const config = getPlanConfig(plan);
      const maxStorage = BigInt(config.limits.maxStorage);
      const usagePercentage = Number((org.storageUsed * BigInt(100)) / maxStorage);

      // Warn at 80% and 95% usage
      if (usagePercentage >= 80 && usagePercentage < 95) {
        for (const member of org.members) {
          if (member.user.email) {
            await step.run(`storage-warning-80-${org.id}`, async () => {
              await sendStorageWarningEmail(member.user, org, usagePercentage);
            });
          }
        }
      } else if (usagePercentage >= 95) {
        for (const member of org.members) {
          if (member.user.email) {
            await step.run(`storage-warning-95-${org.id}`, async () => {
              await sendStorageWarningEmail(member.user, org, usagePercentage);
            });
          }
        }
      }
    }

    return { processed: organizations.length };
  }
);

// 4. Failed Payment Retry Logic
export const failedPaymentRetryFunction = inngest.createFunction(
  { id: "failed-payment-retry" },
  { cron: "0 */12 * * *" }, // Run every 12 hours
  async ({ step }) => {
    const subscriptions = await step.run("fetch-failed-subscriptions", async () => {
      return prisma.subscription.findMany({
        where: {
          status: "PAST_DUE",
        },
        include: {
          organization: {
            include: {
              members: {
                where: { role: "ADMIN" },
                include: {
                  user: {
                    select: { email: true, name: true },
                  },
                },
              },
            },
          },
        },
      });
    });

    for (const subscription of subscriptions) {
      // Send payment failure notification
      for (const member of subscription.organization.members) {
        if (member.user.email) {
          await step.run(`payment-failed-${subscription.id}`, async () => {
            await sendPaymentFailedEmail(member.user, subscription);
          });
        }
      }
    }

    return { processed: subscriptions.length };
  }
);

// 5. Activity Log Aggregation (Daily summary)
export const activitySummaryFunction = inngest.createFunction(
  { id: "activity-summary" },
  { cron: "0 17 * * *" }, // Run daily at 5 PM
  async ({ step }) => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const organizations = await step.run("fetch-orgs", async () => {
      return prisma.organization.findMany({
        include: {
          members: {
            include: {
              user: {
                select: { email: true, name: true },
              },
            },
          },
        },
      });
    });

    for (const org of organizations) {
      // Get activity for yesterday
      const activities = await step.run(`fetch-activity-${org.id}`, async () => {
        return prisma.activityLog.findMany({
          where: {
            task: {
              project: {
                organizationId: org.id,
              },
            },
            createdAt: {
              gte: yesterday,
              lt: today,
            },
          },
          include: {
            user: {
              select: { name: true },
            },
            task: {
              select: { title: true },
            },
          },
          orderBy: { createdAt: "desc" },
        });
      });

      if (activities.length > 0) {
        for (const member of org.members) {
          if (member.user.email) {
            await step.run(`send-summary-${org.id}-${member.userId}`, async () => {
              await sendActivitySummaryEmail(member.user, org, activities);
            });
          }
        }
      }
    }

    return { processed: organizations.length };
  }
);

// ==================== EMAIL HELPERS ====================

async function sendReminderEmail(user: any, task: any) {
  const subject = `Reminder: ${task.title}`;
  const html = `
    <h2>Task Reminder</h2>
    <p>Hi ${user.name},</p>
    <p>This is a reminder for your task:</p>
    <div style="border: 1px solid #e5e7eb; padding: 16px; border-radius: 8px; margin: 16px 0;">
      <h3 style="margin-top: 0;">${task.title}</h3>
      <p><strong>Project:</strong> ${task.project.name}</p>
      <p><strong>Due:</strong> ${task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "No due date"}</p>
      <p><strong>Priority:</strong> ${task.priority}</p>
    </div>
    <p><a href="${process.env.NEXTAUTH_URL}/tasks/${task.id}" style="background: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">View Task</a></p>
  `;

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: user.email,
    subject,
    html,
  });
}

async function sendDueDateEmail(user: any, task: any, type: "tomorrow" | "overdue") {
  const subject =
    type === "tomorrow"
      ? `Due Tomorrow: ${task.title}`
      : `Overdue: ${task.title}`;
  const html = `
    <h2>${type === "tomorrow" ? "Task Due Tomorrow" : "Task Overdue"}</h2>
    <p>Hi ${user.name},</p>
    <p>${
      type === "tomorrow"
        ? "This task is due tomorrow:"
        : "This task is overdue:"
    }</p>
    <div style="border: 1px solid #e5e7eb; padding: 16px; border-radius: 8px; margin: 16px 0;">
      <h3 style="margin-top: 0;">${task.title}</h3>
      <p><strong>Project:</strong> ${task.project.name}</p>
      <p><strong>Due:</strong> ${task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "No due date"}</p>
      <p><strong>Priority:</strong> ${task.priority}</p>
    </div>
    <p><a href="${process.env.NEXTAUTH_URL}/tasks/${task.id}" style="background: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">View Task</a></p>
  `;

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: user.email,
    subject,
    html,
  });
}

async function sendStorageWarningEmail(user: any, org: any, percentage: number) {
  const subject = `Storage Warning: ${org.name}`;
  const html = `
    <h2>Storage Warning</h2>
    <p>Hi ${user.name},</p>
    <p>Your organization <strong>${org.name}</strong> has used <strong>${percentage}%</strong> of its storage limit.</p>
    <p>Consider upgrading your plan or deleting unused files to avoid interruptions.</p>
    <p><a href="${process.env.NEXTAUTH_URL}/settings/billing" style="background: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Manage Billing</a></p>
  `;

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: user.email,
    subject,
    html,
  });
}

async function sendPaymentFailedEmail(user: any, subscription: any) {
  const subject = `Payment Failed: ${subscription.organization.name}`;
  const html = `
    <h2>Payment Failed</h2>
    <p>Hi ${user.name},</p>
    <p>We were unable to process your payment for <strong>${subscription.organization.name}</strong>.</p>
    <p>Please update your payment method to avoid service interruption.</p>
    <p><a href="${process.env.NEXTAUTH_URL}/settings/billing" style="background: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Update Payment</a></p>
  `;

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: user.email,
    subject,
    html,
  });
}

async function sendActivitySummaryEmail(user: any, org: any, activities: any[]) {
  const subject = `Daily Summary: ${org.name}`;
  const activityList = activities
    .slice(0, 10)
    .map(
      (a) => `
      <li>
        <strong>${a.user.name}</strong> ${a.action.replace(/_/g, " ")} 
        ${a.task ? `on "${a.task.title}"` : ""}
      </li>
    `
    )
    .join("");

  const html = `
    <h2>Daily Activity Summary</h2>
    <p>Hi ${user.name},</p>
    <p>Here's what happened in <strong>${org.name}</strong> yesterday:</p>
    <ul>${activityList}</ul>
    ${activities.length > 10 ? `<p>...and ${activities.length - 10} more activities</p>` : ""}
    <p><a href="${process.env.NEXTAUTH_URL}/dashboard" style="background: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">View Dashboard</a></p>
  `;

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: user.email,
    subject,
    html,
  });
}

// ==================== INNGEST API ROUTE ====================

export const inngestRoute = inngest.createRoute("/api/inngest", {
  functions: [
    recurringReminderFunction,
    dueDateNotificationFunction,
    storageQuotaFunction,
    failedPaymentRetryFunction,
    activitySummaryFunction,
  ],
});
