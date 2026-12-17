const accountModel = require("../models/account.model")
const emailService = require("../services/email.service")
const { transfer } = require("../services/transfer.service")
const { isObjectId, isNonEmptyString, isValidAmount } = require("../utils/validate")

const AMOUNT_MESSAGE = "amount must be a positive number with at most 2 decimal places"

// POST /api/transactions
async function createTransaction(req, res) {
  const { fromAccount, toAccount, amount, idempotencyKey } = req.body ?? {}

  if (!isObjectId(fromAccount) || !isObjectId(toAccount) || !isNonEmptyString(idempotencyKey)) {
    return res.status(400).json({
      message: "Valid fromAccount, toAccount and idempotencyKey are required"
    })
  }
  if (!isValidAmount(amount)) {
    return res.status(400).json({ message: AMOUNT_MESSAGE })
  }
  if (fromAccount.toLowerCase() === toAccount.toLowerCase()) {
    return res.status(400).json({ message: "fromAccount and toAccount must be different" })
  }

  // You can only send money from an account that you own
  if (!(await accountModel.exists({ _id: fromAccount, user: req.user._id }))) {
    return res.status(404).json({ message: "fromAccount not found" })
  }

  const { transaction, replayed } = await transfer({
    fromAccount: fromAccount.toLowerCase(),
    toAccount: toAccount.toLowerCase(),
    amount,
    idempotencyKey,
    checkBalance: true
  })

  if (replayed) {
    return res.status(200).json({ message: "Transaction already processed", transaction })
  }

  res.status(201).json({ message: "Transaction completed successfully", transaction })
  emailService.sendTransactionEmail(req.user.email, req.user.name, amount, toAccount)
}

// POST /api/transactions/system/initial-funds  (system users only)
async function createInitialFundsTransaction(req, res) {
  const { toAccount, amount, idempotencyKey } = req.body ?? {}

  if (!isObjectId(toAccount) || !isNonEmptyString(idempotencyKey)) {
    return res.status(400).json({ message: "Valid toAccount and idempotencyKey are required" })
  }
  if (!isValidAmount(amount)) {
    return res.status(400).json({ message: AMOUNT_MESSAGE })
  }

  const systemAccount = await accountModel
    .findOne({ user: req.user._id, status: "ACTIVE" })
    .sort({ createdAt: 1 })
  if (!systemAccount) {
    return res.status(400).json({ message: "System user account not found" })
  }
  if (systemAccount._id.equals(toAccount)) {
    return res.status(400).json({ message: "toAccount must not be the system account" })
  }

  // No balance check: the system account is where money enters the ledger,
  // so its balance is meant to be negative
  const { transaction, replayed } = await transfer({
    fromAccount: systemAccount._id.toString(),
    toAccount: toAccount.toLowerCase(),
    amount,
    idempotencyKey,
    checkBalance: false
  })

  res.status(replayed ? 200 : 201).json({
    message: replayed ? "Transaction already processed" : "Initial funds transaction completed successfully",
    transaction
  })
}

module.exports = {
  createTransaction,
  createInitialFundsTransaction
}
