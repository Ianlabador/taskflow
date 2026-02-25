import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Plan, SubscriptionStatus, InvoiceStatus } from "@prisma/client";
import { getPlanConfig } from "@/lib/plans";
import crypto from "crypto";

const PAYPAL_WEBHOOK_ID = process.env.PAYPAL_WEBHOOK_ID;

// Verify PayPal webhook signature
async function verifyWebhookSignature(
  body: string,
  headers: Headers
): Promise<boolean> {
  try {
    const transmissionId = headers.get("paypal-transmission-id");
    const certUrl = headers.get("paypal-cert-url");
    const authAlgo = headers.get("paypal-auth-algo");
    const transmissionSig = headers.get("paypal-transmission-sig");
    const transmissionTime = headers.get("paypal-transmission-time");

    if (!transmissionId || !certUrl || !authAlgo || !transmissionSig || !transmissionTime) {
      return false;
    }

    // In production, you should verify the certificate and signature
    // For now, we'll do a basic check
    const expectedSignature = crypto
      .createHmac("sha256", process.env.PAYPAL_CLIENT_SECRET || "")
      .update(`${transmissionId}|${transmissionTime}|${PAYPAL_WEBHOOK_ID}|${crypto.createHash("sha256").update(body).digest("hex")}`)
      .digest("base64");

    return expectedSignature === transmissionSig;
  } catch (error) {
    console.error("Error verifying webhook signature:", error);
    return false;
  }
}

// POST /api/billing/webhook - Handle PayPal webhooks
export async function POST(req: NextRequest) {
  try {
    const body = await req.text();
    const headers = req.headers;

    // Verify webhook signature in production
    if (process.env.NODE_ENV === "production") {
      const isValid = await verifyWebhookSignature(body, headers);
      if (!isValid) {
        console.error("Invalid webhook signature");
        return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
      }
    }

    const event = JSON.parse(body);
    const eventType = event.event_type;

    console.log(`Received PayPal webhook: ${eventType}`, event);

    switch (eventType) {
      case "BILLING.SUBSCRIPTION.CREATED":
        await handleSubscriptionCreated(event.resource);
        break;

      case "BILLING.SUBSCRIPTION.ACTIVATED":
        await handleSubscriptionActivated(event.resource);
        break;

      case "BILLING.SUBSCRIPTION.UPDATED":
        await handleSubscriptionUpdated(event.resource);
        break;

      case "BILLING.SUBSCRIPTION.EXPIRED":
      case "BILLING.SUBSCRIPTION.CANCELLED":
        await handleSubscriptionCancelled(event.resource);
        break;

      case "BILLING.SUBSCRIPTION.SUSPENDED":
        await handleSubscriptionSuspended(event.resource);
        break;

      case "BILLING.SUBSCRIPTION.PAYMENT.FAILED":
        await handlePaymentFailed(event.resource);
        break;

      case "PAYMENT.SALE.COMPLETED":
        await handlePaymentCompleted(event.resource);
        break;

      case "PAYMENT.SALE.REFUNDED":
        await handlePaymentRefunded(event.resource);
        break;

      default:
        console.log(`Unhandled webhook event: ${eventType}`);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Error processing webhook:", error);
    return NextResponse.json(
      { error: "Failed to process webhook" },
      { status: 500 }
    );
  }
}

async function handleSubscriptionCreated(resource: any) {
  const paypalSubscriptionId = resource.id;
  const planId = resource.plan_id;

  console.log(`Subscription created: ${paypalSubscriptionId}`);
}

async function handleSubscriptionActivated(resource: any) {
  const paypalSubscriptionId = resource.id;
  const planId = resource.plan_id;

  // Find subscription by PayPal ID
  const subscription = await prisma.subscription.findFirst({
    where: { paypalSubscriptionId },
  });

  if (subscription) {
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: SubscriptionStatus.ACTIVE,
        currentPeriodStart: new Date(resource.start_time),
        currentPeriodEnd: new Date(resource.billing_info?.next_billing_time || Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    // Create subscription event
    await prisma.subscriptionEvent.create({
      data: {
        organizationId: subscription.organizationId,
        eventType: "subscription_activated",
        newPlan: subscription.plan,
        metadata: {
          paypalSubscriptionId,
        },
      },
    });
  }
}

async function handleSubscriptionUpdated(resource: any) {
  const paypalSubscriptionId = resource.id;

  const subscription = await prisma.subscription.findFirst({
    where: { paypalSubscriptionId },
  });

  if (subscription) {
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        currentPeriodEnd: new Date(resource.billing_info?.next_billing_time || subscription.currentPeriodEnd),
      },
    });
  }
}

async function handleSubscriptionCancelled(resource: any) {
  const paypalSubscriptionId = resource.id;

  const subscription = await prisma.subscription.findFirst({
    where: { paypalSubscriptionId },
  });

  if (subscription) {
    const oldPlan = subscription.plan;

    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: SubscriptionStatus.CANCELED,
        plan: Plan.FREE,
      },
    });

    // Update organization storage limit
    const config = getPlanConfig(Plan.FREE);
    await prisma.organization.update({
      where: { id: subscription.organizationId },
      data: {
        maxStorage: BigInt(config.limits.maxStorage),
      },
    });

    // Create subscription event
    await prisma.subscriptionEvent.create({
      data: {
        organizationId: subscription.organizationId,
        eventType: "subscription_canceled",
        oldPlan,
        newPlan: Plan.FREE,
      },
    });
  }
}

async function handleSubscriptionSuspended(resource: any) {
  const paypalSubscriptionId = resource.id;

  const subscription = await prisma.subscription.findFirst({
    where: { paypalSubscriptionId },
  });

  if (subscription) {
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: SubscriptionStatus.PAST_DUE,
      },
    });
  }
}

async function handlePaymentFailed(resource: any) {
  const paypalSubscriptionId = resource.id;

  const subscription = await prisma.subscription.findFirst({
    where: { paypalSubscriptionId },
  });

  if (subscription) {
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: SubscriptionStatus.PAST_DUE,
      },
    });

    // Create subscription event
    await prisma.subscriptionEvent.create({
      data: {
        organizationId: subscription.organizationId,
        eventType: "payment_failed",
        oldPlan: subscription.plan,
      },
    });
  }
}

async function handlePaymentCompleted(resource: any) {
  const billingAgreementId = resource.billing_agreement_id;

  if (billingAgreementId) {
    const subscription = await prisma.subscription.findFirst({
      where: { paypalSubscriptionId: billingAgreementId },
    });

    if (subscription) {
      // Create invoice
      await prisma.invoice.create({
        data: {
          subscriptionId: subscription.id,
          paypalInvoiceId: resource.id,
          amount: parseFloat(resource.amount.total),
          currency: resource.amount.currency,
          status: InvoiceStatus.PAID,
          paidAt: new Date(resource.create_time),
        },
      });

      // Update subscription status if it was past due
      if (subscription.status === SubscriptionStatus.PAST_DUE) {
        await prisma.subscription.update({
          where: { id: subscription.id },
          data: {
            status: SubscriptionStatus.ACTIVE,
          },
        });
      }
    }
  }
}

async function handlePaymentRefunded(resource: any) {
  const saleId = resource.id;

  // Find and update the invoice
  const invoice = await prisma.invoice.findFirst({
    where: { paypalInvoiceId: saleId },
  });

  if (invoice) {
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        status: InvoiceStatus.REFUNDED,
      },
    });
  }
}
