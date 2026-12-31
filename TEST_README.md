# Testing Guide

This project includes comprehensive tests for Stripe checkout, webhooks, and anti-fraud functionality.

## Setup

### 1. Install Dependencies

The testing dependencies are already added to `package.json`. Rebuild your Docker containers:

```bash
docker compose -f docker-compose.dev.yml down
docker compose -f docker-compose.dev.yml up --build -d
```

**Important:** The `jest.config.js` is already mounted in `docker-compose.dev.yml`:
```yaml
volumes:
  - ./jest.config.js:/app/jest.config.js:ro
```

If tests fail with "Cannot use import statement outside a module", ensure the `jest.config.js` is properly mounted and restart containers with `down` then `up` (not just `restart`).

### 2. Environment Setup

Make sure your `.env` file includes:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/warehouse"
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
JWT_SECRET="your-jwt-secret"
```

## Running Tests

### Run All Tests

```bash
# Inside Docker container
docker compose -f docker-compose.dev.yml exec api npm test

# Or locally
npm test
```

### Watch Mode (Development)

```bash
# Inside Docker container
docker compose -f docker-compose.dev.yml exec api npm run test:watch

# Or locally
npm run test:watch
```

### Coverage Report

```bash
# Inside Docker container
docker compose -f docker-compose.dev.yml exec api npm run test:coverage

# Or locally
npm run test:coverage
```

Coverage report will be generated in the `coverage/` directory.

## Test Structure

```
src/
├── __tests__/
│   └── setup.ts                          # Global test setup & mocks
├── server/
    ├── controllers/
    │   └── __tests__/
    │       └── paymentController.test.ts  # Checkout endpoint tests
    └── services/
        └── __tests__/
            ├── antiFraudService.test.ts   # Anti-fraud logic tests
            └── paymentService.test.ts     # Webhook handler tests
```

## What's Tested

### ✅ Anti-Fraud Service
- Velocity limits (5 attempts/hour per user)
- IP rate limiting (10 attempts/hour per IP)
- Time-based expiration (attempts older than 1 hour)
- Logging checkout attempts

### ✅ Payment Controller
- Successful checkout creation
- Fraud check blocking (429 response)
- Input validation (userId, items)
- IP address extraction from headers

### ✅ Payment Service (Webhooks)
- `payment_intent.succeeded` → Order PAID
- `payment_intent.payment_failed` → Order FAILED
- `charge.refunded` → Order REFUNDED
- Idempotency handling (duplicate events)
- Payment record creation

## Test Database

Tests use the same database as development but clean up after each test:

- After each test: Cleans up `CheckoutAttempt`, `OrderItem`, `Payment`, `Order`
- After all tests: Disconnects Prisma client

## Mocking

- **Stripe API**: Fully mocked using Jest mocks
- **Database**: Uses real Prisma client with test cleanup
- **Services**: Can be mocked individually for unit testing

## Example Test Run

```bash
$ npm test

PASS  src/server/services/__tests__/antiFraudService.test.ts
  AntiFraudService
    checkVelocityLimits
      ✓ should allow first checkout attempt (25ms)
      ✓ should block user after 5 attempts in an hour (45ms)
      ✓ should block IP after 10 attempts in an hour (52ms)
      ✓ should allow attempts older than 1 hour (28ms)
      ✓ should allow different user from different IP (48ms)
    logAttempt
      ✓ should log checkout attempt (18ms)

PASS  src/server/controllers/__tests__/paymentController.test.ts
  PaymentController - createCheckout
    ✓ should successfully create checkout session (42ms)
    ✓ should block checkout when fraud check fails (15ms)
    ✓ should validate missing userId (12ms)
    ✓ should validate empty items array (10ms)
    ✓ should validate item structure (11ms)
    ✓ should extract IP from x-forwarded-for header (14ms)

PASS  src/server/services/__tests__/paymentService.test.ts
  PaymentService - handleWebhookEvent
    payment_intent.succeeded
      ✓ should update order to PAID and create payment record (58ms)
      ✓ should handle duplicate payment_intent.succeeded (35ms)
    payment_intent.payment_failed
      ✓ should update order to FAILED (32ms)
    charge.refunded
      ✓ should update order to REFUNDED (38ms)
      ✓ should not refund order that is not PAID (29ms)

Test Suites: 3 passed, 3 total
Tests:       17 passed, 17 total
Snapshots:   0 total
Time:        5.234s
```

## Troubleshooting

### Database Connection Issues

Make sure PostgreSQL is running:

```bash
docker compose -f docker-compose.dev.yml ps
```

### Prisma Client Issues

Regenerate the Prisma client:

```bash
docker compose -f docker-compose.dev.yml exec api npx prisma generate
```

### Test Timeout

If tests timeout, increase the timeout in `jest.config.js`:

```javascript
testTimeout: 30000, // 30 seconds
```

## CI/CD Integration

Add to your CI pipeline (e.g., GitHub Actions):

```yaml
- name: Run tests
  run: |
    docker compose -f docker-compose.dev.yml up -d
    docker compose -f docker-compose.dev.yml exec -T api npm test
```

## Next Steps

- Add integration tests for full checkout flow
- Add E2E tests using Playwright/Cypress
- Add performance/load testing for anti-fraud limits
- Add mutation testing to verify test quality

