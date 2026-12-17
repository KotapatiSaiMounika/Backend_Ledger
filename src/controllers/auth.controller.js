const userModel = require("../models/user.model")
const jwt = require("jsonwebtoken")
const emailService = require("../services/email.service")
const tokenBlackListModel = require("../models/blacklist.model")
const { isEmail, isNonEmptyString } = require("../utils/validate")
const { signToken, setTokenCookie, getToken, cookieOptions } = require("../utils/token")

const publicUser = (user) => ({ _id: user._id, email: user.email, name: user.name })

const badCredentials = (res) =>
  res.status(401).json({ message: "Email or password is incorrect", status: "Failed" })

// POST /api/auth/register
async function userRegisterController(req, res) {
  const { email, password, name } = req.body ?? {}

  // bcrypt only reads the first 72 bytes of a password
  if (!isEmail(email) || !isNonEmptyString(name, 100) ||
      typeof password !== "string" || password.length < 6 || Buffer.byteLength(password) > 72) {
    return res.status(400).json({
      message: "A valid email, a name and a password of 6 to 72 characters are required",
      status: "Failed"
    })
  }

  if (await userModel.exists({ email: email.trim().toLowerCase() })) {
    return res.status(422).json({ message: "User already exists with email", status: "Failed" })
  }

  const user = await userModel.create({ email, password, name: name.trim() })

  const token = signToken(user._id)
  setTokenCookie(res, token)
  res.status(201).json({ user: publicUser(user), token })

  // Not awaited: a slow mail server must not hold up the request.
  // sendEmail handles its own errors.
  emailService.sendRegistrationEmail(user.email, user.name)
}

// POST /api/auth/login
async function userLoginController(req, res) {
  const { email, password } = req.body ?? {}
  if (!isEmail(email) || typeof password !== "string" || !password) {
    return res.status(400).json({ message: "Email and password are required", status: "Failed" })
  }

  const user = await userModel.findOne({ email: email.trim().toLowerCase() }).select("+password")
  if (!user || !(await user.comparePassword(password))) {
    return badCredentials(res)
  }

  const token = signToken(user._id)
  setTokenCookie(res, token)
  res.status(200).json({ user: publicUser(user), token })
}

// POST /api/auth/logout
async function userLogoutController(req, res) {
  const token = getToken(req)
  res.clearCookie("token", cookieOptions())

  if (token) {
    let decoded
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET)
    } catch {
      // Invalid or expired tokens are useless already, so nothing to store
    }
    if (decoded) {
      // Upsert, so logging out twice is not an error.
      // The entry lives exactly as long as the token would have.
      await tokenBlackListModel.updateOne(
        { token },
        { $setOnInsert: { token, expiresAt: new Date(decoded.exp * 1000) } },
        { upsert: true }
      )
    }
  }

  res.status(200).json({ message: "User logged out successfully" })
}

module.exports = {
  userRegisterController,
  userLoginController,
  userLogoutController
}
