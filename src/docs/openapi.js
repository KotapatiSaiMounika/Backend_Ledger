// OpenAPI description of the API. Swagger UI turns this into the /docs page.
const json = (properties) => ({
  required: true,
  content: {
    "application/json": {
      schema: { type: "object", required: Object.keys(properties), properties }
    }
  }
})

const text = (example) => ({ type: "string", example })
const amount = { type: "number", example: 100, description: "At most 2 decimal places" }

const secured = [{ bearerAuth: [] }, { cookieAuth: [] }]

// { 200: "OK" } -> { 200: { description: "OK" } }
const responses = (list) =>
  Object.fromEntries(Object.entries(list).map(([code, description]) => [code, { description }]))

const route = (tag, summary, results, extra = {}) =>
  ({ tags: [tag], summary, responses: responses(results), ...extra })

const protectedRoute = (tag, summary, results, extra = {}) =>
  route(tag, summary, { ...results, 401: "Missing or invalid token" }, { security: secured, ...extra })

module.exports = {
  openapi: "3.0.3",
  info: {
    title: "Backend Ledger API",
    version: "1.0.0",
    description: [
      "Banking backend with a ledger, atomic transfers and idempotency keys.",
      "",
      "**Try it:**",
      "1. Call *register* with your own email (use a made-up password). This also logs you in.",
      "2. Call *create account* and copy the `_id`.",
      "3. Call *balance* with that id.",
      "",
      "New accounts start at 0. Only a system user can add funds, so a transfer from a new account returns *Insufficient balance*."
    ].join("\n")
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      cookieAuth: { type: "apiKey", in: "cookie", name: "token" }
    }
  },
  paths: {
    "/api/auth/register": {
      post: route("Auth", "Register a new user",
        { 201: "Registered and logged in", 400: "Invalid input", 422: "Email already registered" },
        {
          requestBody: json({
            name: text("Asha"),
            email: text("asha@example.com"),
            password: { type: "string", format: "password", minLength: 6, maxLength: 72, example: "made-up-password" }
          })
        })
    },
    "/api/auth/login": {
      post: route("Auth", "Log in",
        { 200: "Logged in, token cookie set", 400: "Invalid input", 401: "Wrong email or password" },
        {
          requestBody: json({
            email: text("asha@example.com"),
            password: { type: "string", format: "password", example: "made-up-password" }
          })
        })
    },
    "/api/auth/logout": {
      post: route("Auth", "Log out and invalidate the token", { 200: "Logged out" })
    },
    "/api/accounts": {
      post: protectedRoute("Accounts", "Create account", { 201: "Account created" }),
      get: protectedRoute("Accounts", "List my accounts", { 200: "Your accounts" })
    },
    "/api/accounts/balance/{accountId}": {
      get: protectedRoute("Accounts", "Balance, computed from the ledger",
        { 200: "Balance", 400: "Invalid account id", 404: "Account not found" },
        { parameters: [{ name: "accountId", in: "path", required: true, schema: { type: "string" } }] })
    },
    "/api/transactions": {
      post: protectedRoute("Transactions", "Transfer money from your account",
        {
          200: "Already processed (same idempotency key)",
          201: "Transfer completed",
          400: "Invalid input, inactive account or insufficient balance",
          404: "fromAccount is not yours",
          409: "Idempotency key already used with different details"
        },
        {
          requestBody: json({
            fromAccount: text("your account id"),
            toAccount: text("receiver account id"),
            amount,
            idempotencyKey: text("a-new-unique-value-per-transfer")
          })
        })
    },
    "/api/transactions/system/initial-funds": {
      post: protectedRoute("Transactions", "Add funds (system users only)",
        { 200: "Already processed", 201: "Funds added", 400: "Invalid input", 403: "Not a system user", 409: "Idempotency key conflict" },
        {
          requestBody: json({
            toAccount: text("receiver account id"),
            amount,
            idempotencyKey: text("a-new-unique-value-per-deposit")
          })
        })
    }
  }
}
