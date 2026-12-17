require("dotenv").config()
const app = require("./src/app")
const connectToDB = require("./src/config/db")

async function start() {
  // Fail at startup, not on the first request
  const missing = ["MONGO_URI", "JWT_SECRET"].filter((key) => !process.env[key])
  if (missing.length) {
    console.error(`Missing environment variables: ${missing.join(", ")}`)
    process.exit(1)
  }

  await connectToDB()

  const port = process.env.PORT || 3000
  app.listen(port, (error) => {
    if (error) throw error
    console.log(`Server is running on port ${port}`)
  })
}

start()
