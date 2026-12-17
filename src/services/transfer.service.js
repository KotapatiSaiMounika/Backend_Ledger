const mongoose = require("mongoose")
const accountModel = require("../models/account.model")
const transactionModel = require("../models/transaction.model")
const ledgerModel = require("../models/ledger.model")

class TransferError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// Same key + same details = replay of an earlier request.
// Same key + different details = a client bug (or someone else's key).
function replay(existing, { fromAccount, toAccount, amount }) {
  const sameRequest =
    existing.fromAccount.equals(fromAccount) &&
    existing.toAccount.equals(toAccount) &&
    existing.amount === amount

  if (!sameRequest || existing.status !== "COMPLETED") {
    throw new TransferError(409, "This idempotency key was already used, send a new one")
  }
  return { transaction: existing, replayed: true }
}

// Moves money atomically: either all three documents are written, or none.
async function transfer({ fromAccount, toAccount, amount, idempotencyKey, checkBalance }) {
  const request = { fromAccount, toAccount, amount }

  const existing = await transactionModel.findOne({ idempotencyKey })
  if (existing) return replay(existing, request)

  const session = await mongoose.startSession()
  try {
    let transaction

    // withTransaction commits, rolls back on errors and retries write conflicts
    await session.withTransaction(async () => {
      // Writing to both accounts "locks" them. A second transfer touching either
      // one conflicts and retries, so it sees the new balance (no double spend).
      // Fixed order avoids two opposite transfers blocking each other.
      const locked = new Map()
      for (const id of [fromAccount, toAccount].sort()) {
        const account = await accountModel.findByIdAndUpdate(
          id, { $inc: { lockVersion: 1 } }, { session, returnDocument: "after" }
        )
        if (!account) throw new TransferError(400, "Invalid fromAccount or toAccount")
        locked.set(id, account)
      }
      const from = locked.get(fromAccount)
      const to = locked.get(toAccount)

      if (from.status !== "ACTIVE" || to.status !== "ACTIVE") {
        throw new TransferError(400, "Both fromAccount and toAccount must be ACTIVE to process transaction")
      }
      if (from.currency !== to.currency) {
        throw new TransferError(400, "Both accounts must use the same currency")
      }
      if (checkBalance) {
        const balance = await from.getBalance(session)
        if (balance < amount) {
          throw new TransferError(400,
            `Insufficient balance. Current balance is ${balance}. Request amount is ${amount}`)
        }
      }

      [transaction] = await transactionModel.create(
        [{ ...request, idempotencyKey, status: "COMPLETED" }], { session })

      await ledgerModel.create(
        [
          { account: fromAccount, amount, transaction: transaction._id, type: "DEBIT" },
          { account: toAccount, amount, transaction: transaction._id, type: "CREDIT" }
        ],
        { session, ordered: true }
      )
    })

    return { transaction, replayed: false }
  } catch (error) {
    // Two requests with the same key arrived together and the other one won
    if (error.code === 11000) {
      const winner = await transactionModel.findOne({ idempotencyKey })
      if (winner) return replay(winner, request)
    }
    throw error
  } finally {
    await session.endSession()
  }
}

module.exports = { transfer, TransferError }
