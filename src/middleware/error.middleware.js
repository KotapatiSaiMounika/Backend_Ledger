function notFound(req, res) {
  res.status(404).json({ message: "Route not found" })
}

// Express 5 sends errors from async handlers here automatically
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err)

  if (err.code === 11000) {
    return res.status(409).json({ message: "Duplicate value" })
  }
  if (err.name === "ValidationError" || err.name === "CastError") {
    return res.status(400).json({ message: "Invalid input" })
  }

  const status = err.status || 500
  if (status >= 500) console.error(err)

  // Never send internal error details to the client
  res.status(status).json({ message: status >= 500 ? "Something went wrong" : err.message })
}

module.exports = { notFound, errorHandler }
