const jwt = require("jsonwebtoken")

const TOKEN_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000

const cookieOptions = () => ({
  httpOnly: true, // page JavaScript cannot read the token
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production" // HTTPS only in production
})

const signToken = (userId) => jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "7d" })

const setTokenCookie = (res, token) =>
  res.cookie("token", token, { ...cookieOptions(), maxAge: TOKEN_LIFETIME_MS })

// Token from the cookie, or from "Authorization: Bearer <token>"
function getToken(req) {
  if (req.cookies.token) return req.cookies.token
  const [scheme, token] = req.headers.authorization?.split(" ") ?? []
  return scheme === "Bearer" ? token : undefined
}

module.exports = { signToken, setTokenCookie, getToken, cookieOptions }
