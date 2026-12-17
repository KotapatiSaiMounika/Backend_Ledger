const express = require("express")
const cookieParser = require("cookie-parser")
const swaggerUi = require("swagger-ui-express")
const openapi = require("./docs/openapi")

const authRouter = require("./routes/auth.routes")
const accountRouter = require('./routes/account.routes')
const transactionRoutes = require('./routes/transaction.routes')
const { notFound, errorHandler } = require("./middleware/error.middleware")

const app = express()
app.disable("x-powered-by")
app.use(cookieParser())
app.use(express.json({ limit: "10kb" }))

app.get("/", (req, res) => {
  res.send('Backend Ledger API is running. <a href="/docs">API docs</a>')
})
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: "Backend Ledger API docs" }))
app.use("/api/auth", authRouter)
app.use("/api/accounts", accountRouter)
app.use("/api/transactions", transactionRoutes)

// Must be registered after all routes
app.use(notFound)
app.use(errorHandler)

module.exports = app
