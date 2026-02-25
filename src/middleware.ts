import { NextResponse } from "next/server";
import { withAuth } from "next-auth/middleware";

// Define route patterns and their required roles
const routePatterns = {
  // Public routes that don't require authentication
  public: ["/auth/login", "/auth/register", "/auth/error", "/auth/verify-request", "/api/auth"],
  
  // Admin only routes
  admin: [
    "/settings/billing",
    "/settings/organization",
    "/api/billing",
    "/api/organizations/members",
  ],
  
  // API routes that need plan checks
  planProtected: {
    task: ["/api/tasks", "/api/projects/:id/tasks"],
    member: ["/api/organizations/members"],
    storage: ["/api/upload"],
    feature: {
      recurringTasks: ["/api/tasks/:id/reminders"],
      taskTimer: ["/api/tasks/:id/timer"],
      categories: ["/api/categories"],
      apiAccess: ["/api/v1"],
      advancedReporting: ["/api/reports"],
    },
  },
};

export default withAuth(
  async function middleware(req) {
    const { pathname } = req.nextUrl;
    const token = req.nextauth.token;

    // Check if route is public
    if (routePatterns.public.some((route) => pathname.startsWith(route))) {
      return NextResponse.next();
    }

    // Check if user is authenticated
    if (!token) {
      const loginUrl = new URL("/auth/login", req.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }

    // Check admin routes
    if (routePatterns.admin.some((route) => pathname.startsWith(route))) {
      if (token.role !== "ADMIN") {
        return NextResponse.redirect(new URL("/dashboard", req.url));
      }
    }

    // Add user info to headers for API routes
    if (pathname.startsWith("/api/")) {
      const requestHeaders = new Headers(req.headers);
      requestHeaders.set("X-User-Id", token.id as string);
      requestHeaders.set("X-User-Role", token.role as string);
      requestHeaders.set("X-User-Plan", token.plan as string);
      
      if (token.organizationId) {
        requestHeaders.set("X-Organization-Id", token.organizationId);
      }

      return NextResponse.next({
        request: {
          headers: requestHeaders,
        },
      });
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      authorized({ req, token }) {
        // Allow public routes
        const { pathname } = req.nextUrl;
        if (routePatterns.public.some((route) => pathname.startsWith(route))) {
          return true;
        }
        return token !== null;
      },
    },
  }
);

export const config = {
  matcher: [
    // Protected routes
    "/dashboard/:path*",
    "/settings/:path*",
    "/projects/:path*",
    "/tasks/:path*",
    "/api/:path*",
    // Exclude static files and images
    "/((?!_next/static|_next/image|favicon.ico|public/).*)",
  ],
};
