const userModel = require("../models/user.model")
const jwt = require("jsonwebtoken")
const tokenBlackListModel = require("../models/blacklist.model")
const { getToken } = require("../utils/token")

// Builds both middlewares, so the token checks exist in only one place
function requireAuth({ systemOnly = false } = {}) {
  return async function (req, res, next) {
    const token = getToken(req)
    if (!token) {
      return res.status(401).json({ message: "Unauthorized access, token is missing" })
    }

    let decoded
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET)
    } catch {
      return res.status(401).json({ message: "Unauthorized access, invalid token" })
    }

    // Database errors are not auth errors: they fall through to the error handler
    if (await tokenBlackListModel.exists({ token })) {
      return res.status(401).json({ message: "Unauthorized access, token is invalid" })
    }

    const user = await userModel.findById(decoded.userId).select("+systemUser")
    if (!user) {
      return res.status(401).json({ message: "Unauthorized access, user not found" })
    }
    if (systemOnly && !user.systemUser) {
      return res.status(403).json({ message: "Forbidden access, not a system user" })
    }

    req.user = user
    return next()
  }
}

module.exports = {
  authMiddleware: requireAuth(),
  authSystemUserMiddleware: requireAuth({ systemOnly: true })
}
