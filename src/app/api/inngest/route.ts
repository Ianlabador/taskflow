import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest";
import {
  recurringReminderFunction,
  dueDateNotificationFunction,
  storageQuotaFunction,
  failedPaymentRetryFunction,
  activitySummaryFunction,
} from "@/lib/inngest";

// Create an API endpoint that Inngest uses to send and register background functions
export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    recurringReminderFunction,
    dueDateNotificationFunction,
    storageQuotaFunction,
    failedPaymentRetryFunction,
    activitySummaryFunction,
  ],
});
