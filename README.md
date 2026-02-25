# TaskFlow - Complete SaaS Task Management Platform

TaskFlow is a comprehensive, production-ready SaaS task management platform built with Next.js 14, TypeScript, Prisma, PostgreSQL, and NextAuth.js v5. It features a multi-tier subscription system with PayPal integration, role-based access control, real-time collaboration, and advanced features like time tracking and reporting.

## 🚀 Features

### Core Features (All Plans)
- **Organizations**: Multi-tenant architecture with isolated data
- **Projects**: Create and manage projects within organizations
- **Tasks**: Full CRUD with title, description, status, priority, assignee, due date
- **Task Comments**: Threaded discussions on tasks
- **Activity Log**: Track all changes with timestamps and user attribution
- **File Attachments**: Upload and manage files with storage limits
- **Real-time Messaging**: Chat within tasks

### Plan System

| Feature | Free | Starter ($9/mo) | Pro ($29/mo) | Business ($99/mo) |
|---------|------|-----------------|--------------|-------------------|
| Max Tasks | 4 | Unlimited | Unlimited | Unlimited |
| Max Members | 3 | Unlimited | Unlimited | Unlimited |
| Storage | 100MB | 1GB | 10GB | 100GB |
| Recurring Tasks | ❌ | ✅ | ✅ | ✅ |
| Task Timer | ❌ | ❌ | ✅ | ✅ |
| Categories/Labels | ❌ | ❌ | ✅ | ✅ |
| Custom Roles | ❌ | ❌ | ❌ | ✅ |
| API Access | ❌ | ❌ | ❌ | ✅ |
| Advanced Reporting | ❌ | ❌ | ❌ | ✅ |
| Webhooks | ❌ | ❌ | ❌ | ✅ |

## 🛠️ Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS + shadcn/ui
- **Database**: PostgreSQL
- **ORM**: Prisma
- **Authentication**: NextAuth.js v5 (Auth.js)
- **Payments**: PayPal
- **Background Jobs**: Inngest
- **Real-time**: Pusher
- **File Storage**: Local filesystem (configurable for S3)

## 📁 Project Structure

```
taskflow/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── api/               # API routes
│   │   ├── auth/              # Authentication pages
│   │   ├── dashboard/         # Dashboard pages
│   │   └── settings/          # Settings pages
│   ├── components/            # React components
│   │   ├── ui/               # shadcn/ui components
│   │   ├── tasks/            # Task-related components
│   │   ├── billing/          # Billing components
│   │   └── reports/          # Reporting components
│   ├── lib/                   # Utility functions
│   ├── middleware/            # Next.js middleware
│   └── hooks/                 # Custom React hooks
├── prisma/
│   └── schema.prisma         # Database schema
├── docker/                    # Docker configuration
├── docker-compose.yml        # Docker Compose setup
└── package.json
```

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Docker (optional)
- PayPal Developer Account
- Google OAuth Credentials (optional)

### 1. Clone and Install

```bash
git clone <repository-url>
cd taskflow
npm install
```

### 2. Environment Setup

Copy the example environment file:

```bash
cp .env.example .env
```

Fill in the required environment variables:

```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/taskflow"

# NextAuth
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="your-secret-key"

# OAuth (Optional)
GOOGLE_CLIENT_ID="your-google-client-id"
GOOGLE_CLIENT_SECRET="your-google-client-secret"

# PayPal
PAYPAL_CLIENT_ID="your-paypal-client-id"
PAYPAL_CLIENT_SECRET="your-paypal-client-secret"
PAYPAL_WEBHOOK_ID="your-paypal-webhook-id"
PAYPAL_ENVIRONMENT=sandbox

# Inngest
INNGEST_SIGNING_KEY="your-inngest-signing-key"
INNGEST_EVENT_KEY="your-inngest-event-key"
```

### 3. Database Setup

Using Docker (recommended):

```bash
docker-compose up -d postgres
```

Or use your local PostgreSQL instance.

Run migrations:

```bash
npx prisma migrate dev
npx prisma generate
```

### 4. Run Development Server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000)

### 5. Run Background Jobs (Inngest)

```bash
npm run inngest:dev
```

## 🐳 Docker Deployment

### Full Stack with Docker Compose

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f app

# Stop services
docker-compose down
```

### Services

- **app**: Next.js application (port 3000)
- **postgres**: PostgreSQL database (port 5432)
- **redis**: Redis cache (port 6379)
- **inngest**: Background job processor (port 8288)
- **clamav**: Virus scanning (port 3310)

## 💳 PayPal Configuration

1. Create a PayPal Developer account at [developer.paypal.com](https://developer.paypal.com)
2. Create a new app to get Client ID and Secret
3. Set up webhooks for subscription events
4. Configure webhook URL: `https://your-domain.com/api/billing/webhook`
5. Add webhook events:
   - `BILLING.SUBSCRIPTION.CREATED`
   - `BILLING.SUBSCRIPTION.ACTIVATED`
   - `BILLING.SUBSCRIPTION.UPDATED`
   - `BILLING.SUBSCRIPTION.CANCELLED`
   - `BILLING.SUBSCRIPTION.PAYMENT.FAILED`
   - `PAYMENT.SALE.COMPLETED`

## 📊 Database Schema

### Core Models

- **User**: Authentication and profile data
- **Organization**: Multi-tenant isolation
- **OrganizationMember**: User roles within organizations
- **Project**: Task containers
- **Task**: Core task entity with status, priority, due date
- **Comment**: Task discussions
- **ActivityLog**: Audit trail of all changes
- **FileAttachment**: Task file uploads
- **TimerSession**: Time tracking sessions
- **Category**: Task labels (Pro+)
- **CustomRole**: Custom permissions (Business)
- **ApiToken**: API authentication (Business)
- **Subscription**: Plan and billing status
- **SubscriptionEvent**: Plan change history
- **Invoice**: Payment records

## 🔐 Authentication

### Email/Password
- bcrypt password hashing (12 rounds)
- JWT session strategy
- 30-day session expiry

### Google OAuth
- One-click sign-in
- Automatic organization creation
- Account linking support

## 🛡️ Security Features

- Role-based access control (RBAC)
- Plan-based feature gates
- API rate limiting
- File upload virus scanning (ClamAV)
- CSRF protection
- Secure session management
- API token encryption

## 📈 API Documentation

### REST API (Business Plan)

Authentication: Bearer token in Authorization header

#### Endpoints

```
GET    /api/v1/tasks          # List tasks
POST   /api/v1/tasks          # Create task
GET    /api/v1/tasks/:id      # Get task
PATCH  /api/v1/tasks/:id      # Update task
DELETE /api/v1/tasks/:id      # Delete task

GET    /api/v1/projects       # List projects
POST   /api/v1/projects       # Create project

GET    /api/v1/members        # List members
```

Rate Limit: 1000 requests/hour per token

## 🔄 Background Jobs

### Inngest Functions

1. **Recurring Reminders** (Every 6 hours)
   - Sends daily/weekly reminders for Starter+ plans

2. **Due Date Notifications** (Daily at 9 AM)
   - Alerts for tasks due tomorrow
   - Overdue task warnings

3. **Storage Quota Warnings** (Daily)
   - 80% usage warning
   - 95% critical warning

4. **Failed Payment Retry** (Every 12 hours)
   - Notifies admins of failed payments

5. **Activity Summary** (Daily at 5 PM)
   - Sends daily digest to team members

## 🧪 Testing

```bash
# Run tests
npm test

# Type checking
npm run type-check

# Linting
npm run lint
```

## 📦 Building for Production

```bash
# Build application
npm run build

# Start production server
npm start
```

## 🚀 Deployment

### Vercel (Recommended)

1. Push to GitHub
2. Import to Vercel
3. Configure environment variables
4. Add PostgreSQL database
5. Deploy

### Docker Production

```bash
# Build image
docker build -t taskflow .

# Run container
docker run -p 3000:3000 --env-file .env taskflow
```

## 📝 Environment Variables Reference

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `NEXTAUTH_SECRET` | JWT signing secret | Yes |
| `NEXTAUTH_URL` | Application URL | Yes |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | No |
| `GOOGLE_CLIENT_SECRET` | Google OAuth secret | No |
| `PAYPAL_CLIENT_ID` | PayPal client ID | Yes |
| `PAYPAL_CLIENT_SECRET` | PayPal secret | Yes |
| `PAYPAL_WEBHOOK_ID` | PayPal webhook ID | Yes |
| `INNGEST_SIGNING_KEY` | Inngest signing key | Yes |
| `INNGEST_EVENT_KEY` | Inngest event key | Yes |
| `SMTP_HOST` | Email server host | No |
| `SMTP_USER` | Email username | No |
| `SMTP_PASSWORD` | Email password | No |

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## 📄 License

MIT License - see LICENSE file for details

## 🆘 Support

For support, email support@taskflow.com or open an issue on GitHub.

---

Built with ❤️ using Next.js, TypeScript, and Prisma.
#   t a s k f l o w  
 