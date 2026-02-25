import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { Plan, SubscriptionStatus } from "@prisma/client";
import { getPlanConfig } from "@/lib/plans";

// PayPal API client
const PAYPAL_API_URL =
  process.env.PAYPAL_ENVIRONMENT === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";

async function getPayPalAccessToken(): Promise<string> {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("PayPal credentials not configured");
  }

  const response = await fetch(`${PAYPAL_API_URL}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  if (!response.ok) {
    throw new Error("Failed to get PayPal access token");
  }

  const data = await response.json();
  return data.access_token;
}

// GET /api/billing/subscription - Get current subscription
export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const subscription = await prisma.subscription.findUnique({
      where: { organizationId: token.organizationId },
      include: {
        invoices: {
          orderBy: { createdAt: "desc" },
          take: 12,
        },
      },
    });

    if (!subscription) {
      return NextResponse.json({ error: "Subscription not found" }, { status: 404 });
    }

    const config = getPlanConfig(subscription.plan);

    return NextResponse.json({
      subscription: {
        ...subscription,
        planConfig: config,
      },
    });
  } catch (error) {
    console.error("Error fetching subscription:", error);
    return NextResponse.json(
      { error: "Failed to fetch subscription" },
      { status: 500 }
    );
  }
}

// POST /api/billing/subscription - Create or update subscription
export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Only admins can manage billing
    if (token.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only organization admins can manage billing" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { plan, paypalSubscriptionId } = body;

    if (!plan || !Object.values(Plan).includes(plan)) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    const currentSubscription = await prisma.subscription.findUnique({
      where: { organizationId: token.organizationId },
    });

    if (!currentSubscription) {
      return NextResponse.json(
        { error: "Subscription not found" },
        { status: 404 }
      );
    }

    const oldPlan = currentSubscription.plan;

    // Update subscription
    const updatedSubscription = await prisma.subscription.update({
      where: { organizationId: token.organizationId },
      data: {
        plan,
        paypalSubscriptionId: paypalSubscriptionId || currentSubscription.paypalSubscriptionId,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    // Create subscription event
    await prisma.subscriptionEvent.create({
      data: {
        organizationId: token.organizationId,
        eventType: oldPlan === plan ? "subscription_updated" : "plan_upgraded",
        oldPlan,
        newPlan: plan,
        metadata: {
          paypalSubscriptionId,
        },
      },
    });

    // Update organization storage limit based on plan
    const config = getPlanConfig(plan);
    await prisma.organization.update({
      where: { id: token.organizationId },
      data: {
        maxStorage: BigInt(config.limits.maxStorage),
      },
    });

    return NextResponse.json({ subscription: updatedSubscription });
  } catch (error) {
    console.error("Error updating subscription:", error);
    return NextResponse.json(
      { error: "Failed to update subscription" },
      { status: 500 }
    );
  }
}

// DELETE /api/billing/subscription - Cancel subscription
export async function DELETE(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Only admins can cancel
    if (token.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only organization admins can cancel subscription" },
        { status: 403 }
      );
    }

    const subscription = await prisma.subscription.findUnique({
      where: { organizationId: token.organizationId },
    });

    if (!subscription) {
      return NextResponse.json({ error: "Subscription not found" }, { status: 404 });
    }

    // Cancel PayPal subscription if exists
    if (subscription.paypalSubscriptionId) {
      try {
        const accessToken = await getPayPalAccessToken();
        await fetch(
          `${PAYPAL_API_URL}/v1/billing/subscriptions/${subscription.paypalSubscriptionId}/cancel`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              reason: "Customer requested cancellation",
            }),
          }
        );
      } catch (error) {
        console.error("Error canceling PayPal subscription:", error);
        // Continue with local cancellation even if PayPal fails
      }
    }

    // Update subscription to free plan at period end
    const updatedSubscription = await prisma.subscription.update({
      where: { organizationId: token.organizationId },
      data: {
        cancelAtPeriodEnd: true,
      },
    });

    // Create subscription event
    await prisma.subscriptionEvent.create({
      data: {
        organizationId: token.organizationId,
        eventType: "subscription_canceled",
        oldPlan: subscription.plan,
        newPlan: Plan.FREE,
      },
    });

    return NextResponse.json({ subscription: updatedSubscription });
  } catch (error) {
    console.error("Error canceling subscription:", error);
    return NextResponse.json(
      { error: "Failed to cancel subscription" },
      { status: 500 }
    );
  }
}
