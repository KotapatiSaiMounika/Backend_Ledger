// Runs against a temporary in-memory MongoDB replica set (transactions need one)
const { test, before, after } = require("node:test")
const assert = require("node:assert/strict")
const mongoose = require("mongoose")
const { MongoMemoryReplSet } = require("mongodb-memory-server-core")

process.env.JWT_SECRET = "test-secret"

const app = require("../src/app")
const userModel = require("../src/models/user.model")
const accountModel = require("../src/models/account.model")
const ledgerModel = require("../src/models/ledger.model")
const transactionModel = require("../src/models/transaction.model")

let db, server, base, alice, bob, system

async function api(path, { body, token, method = body ? "POST" : "GET", raw } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token && { authorization: `Bearer ${token}` })
    },
    body: raw ?? (body && JSON.stringify(body))
  })
  return { status: res.status, body: await res.json(), headers: res.headers }
}

async function createUser(name) {
  const res = await api("/auth/register", {
    body: { name, email: `${name}@test.com`, password: "secret123" }
  })
  assert.equal(res.status, 201)
  const { token, user } = res.body
  const account = (await api("/accounts", { token, method: "POST" })).body.account
  return { token, id: user._id, account: account._id }
}

const balanceOf = async (user) =>
  (await api(`/accounts/balance/${user.account}`, { token: user.token })).body.balance

let keys = 0
const send = (from, to, amount, extra = {}) => api("/transactions", {
  token: from.token,
  body: { fromAccount: from.account, toAccount: to.account, amount, idempotencyKey: `key-${++keys}`, ...extra }
})

const fund = (user, amount, idempotencyKey = `fund-${++keys}`) =>
  api("/transactions/system/initial-funds", {
    token: system.token,
    body: { toAccount: user.account, amount, idempotencyKey }
  })

before(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  await mongoose.connect(db.getUri())
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()))
  server = app.listen(0)
  base = `http://127.0.0.1:${server.address().port}/api`

  alice = await createUser("alice")
  bob = await createUser("bob")
  system = await createUser("system")
  // systemUser is immutable through Mongoose, so set it directly
  await userModel.collection.updateOne(
    { email: "system@test.com" }, { $set: { systemUser: true } })
  assert.equal((await fund(alice, 1000)).status, 201)
})

after(async () => {
  server?.close()
  await mongoose.disconnect()
  await db?.stop()
})

test("register and login reject bad input", async () => {
  assert.equal((await api("/auth/register", { body: {} })).status, 400)
  assert.equal((await api("/auth/register", {
    body: { name: "x", email: "a".repeat(100) + "!", password: "secret123" } })).status, 400)
  assert.equal((await api("/auth/register", {
    body: { name: "x", email: "ALICE@test.com", password: "secret123" } })).status, 422)
  assert.equal((await api("/auth/login", { body: { email: { $ne: null }, password: "x" } })).status, 400)
  assert.equal((await api("/auth/login", { body: { email: "alice@test.com" } })).status, 400)
  assert.equal((await api("/auth/login", {
    body: { email: "alice@test.com", password: "wrong-password" } })).status, 401)
})

test("login sets an HTTP-only cookie", async () => {
  const res = await api("/auth/login", { body: { email: "alice@test.com", password: "secret123" } })
  assert.equal(res.status, 200)
  assert.match(res.headers.get("set-cookie"), /HttpOnly/)
})

test("errors are returned as JSON with the right status", async () => {
  assert.equal((await api("/auth/login", { raw: "{bad", method: "POST" })).status, 400)
  assert.equal((await api("/nothing")).status, 404)
  assert.equal((await api("/accounts/balance/abc", { token: alice.token })).status, 400)
})

test("a user cannot spend or read another user's account", async () => {
  const theft = await api("/transactions", {
    token: bob.token,
    body: { fromAccount: alice.account, toAccount: bob.account, amount: 10, idempotencyKey: "theft" }
  })
  assert.equal(theft.status, 404)
  assert.equal((await api(`/accounts/balance/${alice.account}`, { token: bob.token })).status, 404)
})

test("only system users can add funds", async () => {
  const res = await api("/transactions/system/initial-funds", {
    token: bob.token, body: { toAccount: bob.account, amount: 5, idempotencyKey: "nope" }
  })
  assert.equal(res.status, 403)
})

test("invalid amounts and self-transfers are rejected", async () => {
  for (const amount of [-5, 0, "10", 1.001, null, 1e12]) {
    assert.equal((await send(alice, bob, amount)).status, 400, `amount ${amount}`)
  }
  assert.equal((await send(alice, alice, 1)).status, 400)
})

test("a transfer moves money and writes a matching ledger pair", async () => {
  const [a, b] = [await balanceOf(alice), await balanceOf(bob)]
  const res = await send(alice, bob, 100.1)
  assert.equal(res.status, 201)
  assert.equal(await balanceOf(alice), Math.round((a - 100.1) * 100) / 100)
  assert.equal(await balanceOf(bob), Math.round((b + 100.1) * 100) / 100)

  const entries = await ledgerModel.find({ transaction: res.body.transaction._id })
  assert.deepEqual(entries.map((e) => e.type).sort(), ["CREDIT", "DEBIT"])
})

test("retrying with the same idempotency key does not pay twice", async () => {
  const before = await balanceOf(alice)
  const first = await send(alice, bob, 10, { idempotencyKey: "retry" })
  const second = await send(alice, bob, 10, { idempotencyKey: "retry" })
  assert.equal(first.status, 201)
  assert.equal(second.status, 200)
  assert.equal(second.body.transaction._id, first.body.transaction._id)
  assert.equal((await send(alice, bob, 20, { idempotencyKey: "retry" })).status, 409)
  assert.equal(await balanceOf(alice), Math.round((before - 10) * 100) / 100)
})

test("parallel requests with one key create one transaction", async () => {
  const results = await Promise.all(
    Array.from({ length: 5 }, () => send(alice, bob, 1, { idempotencyKey: "parallel" })))
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 200, 200, 200, 201])
  assert.equal(await transactionModel.countDocuments({ idempotencyKey: "parallel" }), 1)
})

test("parallel transfers cannot overdraw an account", async () => {
  const carol = await createUser("carol")
  await fund(carol, 100)
  const results = await Promise.all(Array.from({ length: 8 }, () => send(carol, bob, 30)))
  assert.equal(results.filter((r) => r.status === 201).length, 3)
  assert.equal(results.filter((r) => r.status === 400).length, 5)
  assert.equal(await balanceOf(carol), 10)
})

test("frozen accounts cannot send or receive", async () => {
  const dave = await createUser("dave")
  await accountModel.findByIdAndUpdate(dave.account, { status: "FROZEN" })
  assert.equal((await send(alice, dave, 1)).status, 400)
  assert.equal((await fund(dave, 1)).status, 400)
})

test("ledger entries cannot be changed or deleted", async () => {
  const entry = await ledgerModel.findOne()
  entry.type = entry.type === "DEBIT" ? "CREDIT" : "DEBIT"
  await assert.rejects(entry.save(), /cannot be modified/)
  await assert.rejects(ledgerModel.updateOne({ _id: entry._id }, {}), /cannot be modified/)
  await assert.rejects(ledgerModel.deleteMany({}), /cannot be modified/)
})

test("logout invalidates the token and can be repeated", async () => {
  const eve = await createUser("eve")
  for (let i = 0; i < 2; i++) {
    assert.equal((await api("/auth/logout", { token: eve.token, method: "POST" })).status, 200)
  }
  assert.equal((await api("/accounts", { token: eve.token })).status, 401)
})

test("the docs page loads and documents every endpoint", async () => {
  const root = base.replace("/api", "")
  const page = await fetch(`${root}/docs/`)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /swagger-ui/)

  const { paths } = require("../src/docs/openapi")
  const documented = Object.entries(paths)
    .flatMap(([path, methods]) => Object.keys(methods).map((m) => `${m} ${path}`))
  assert.equal(documented.length, 8)
})
