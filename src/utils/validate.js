// Request bodies are untrusted: always check the TYPE, not just "is it there".
// Without this, a client can send { "$ne": null } where a string is expected.
const MAX_AMOUNT = 1_000_000_000

const isObjectId = (v) => typeof v === "string" && /^[a-f\d]{24}$/i.test(v)

const isNonEmptyString = (v, max = 128) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max

// A positive number with at most 2 decimal places (rupees and paise)
const isValidAmount = (v) =>
  typeof v === "number" && Number.isFinite(v) && v > 0 && v <= MAX_AMOUNT &&
  Number(v.toFixed(2)) === v

// Deliberately simple: the old nested-quantifier regex could freeze the server
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const isEmail = (v) => typeof v === "string" && v.length <= 254 && EMAIL_REGEX.test(v.trim())

module.exports = { isObjectId, isNonEmptyString, isValidAmount, isEmail, EMAIL_REGEX }
