const mongoose = require("mongoose")

async function connectToDB() {
  try {
    await mongoose.connect(process.env.MONGO_URI)
    console.log("Server is connected to the database")
  } catch (error) {
    console.error("Database connection error:", error.message)
    process.exit(1)
  }
}

module.exports = connectToDB
