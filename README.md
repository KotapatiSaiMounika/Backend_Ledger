# 🏦 Bank Transaction System

A production-style banking backend built with **Node.js**, **Express**, and **MongoDB** — featuring secure auth, real-world transaction flows, idempotency handling, and ledger-based balance tracking.

🔗 **Live Demo:** [https://backend-ledger-7e5z.onrender.com](https://backend-ledger-7e5z.onrender.com)

📖 **Try the API in your browser:** [API docs](https://backend-ledger-7e5z.onrender.com/docs)

---

## ✨ Features

- JWT-based authentication with HTTP-only cookies
- Email notifications via Nodemailer (registration + transactions)
- Ledger-based balance — computed via MongoDB aggregation, never stored
- Idempotency keys, so a retried request never pays twice
- Atomic MongoDB transactions, safe against concurrent double spending
- Account status checks before every transaction
- Token blacklisting for secure logout

---

## 🛠️ Tech Stack

`Node.js` `Express.js` `MongoDB Atlas` `Mongoose` `JWT` `bcrypt` `Nodemailer`

---

## 📁 Project Structure

```
├── server.js
├── src/
│   ├── app.js
│   ├── config/       # DB connection
│   ├── controllers/  # Request handling
│   ├── docs/         # OpenAPI spec for /docs
│   ├── middleware/   # Auth and error handling
│   ├── models/       # User, Account, Transaction, Ledger, Blacklist
│   ├── routes/
│   ├── services/     # Money transfer logic, email
│   └── utils/        # Validation, tokens
└── test/
```

---

## 🚀 Getting Started

Requires Node.js 20.19+ and MongoDB running as a replica set (MongoDB Atlas already is one).

```bash
git clone https://github.com/your-username/bank-transaction-system.git
cd bank-transaction-system
npm install
cp .env.example .env   # then fill in the values
npm run dev
```

In production set `NODE_ENV=production`, so the auth cookie is only sent over HTTPS.

Run the tests (the first run downloads a temporary MongoDB server):

```bash
npm test
```

### Creating the system user

Initial funds can only be added by a system user. The flag cannot be set through the API:

1. Register a normal user and create an account for it.
2. In MongoDB (Atlas or `mongosh`) set the flag:

```js
db.users.updateOne({ email: "system@example.com" }, { $set: { systemUser: true } })
```

---

## 📬 API Endpoints

Auth is a `token` cookie or an `Authorization: Bearer <token>` header.

| Method | Endpoint | Body | Auth |
|--------|----------|------|------|
| POST | `/api/auth/register` | `name`, `email`, `password` | No |
| POST | `/api/auth/login` | `email`, `password` | No |
| POST | `/api/auth/logout` | | Token |
| POST | `/api/accounts` | | Token |
| GET | `/api/accounts` | | Token |
| GET | `/api/accounts/balance/:accountId` | | Token (owner) |
| POST | `/api/transactions` | `fromAccount`, `toAccount`, `amount`, `idempotencyKey` | Token (owner of `fromAccount`) |
| POST | `/api/transactions/system/initial-funds` | `toAccount`, `amount`, `idempotencyKey` | System user |

`amount` is a JSON number with at most 2 decimal places.

---

## 💡 Key Design Decisions

**Ledger-based balance**: the balance is always computed from ledger entries, never stored.

**Atomic transfers**: the transaction and both ledger entries are written in one MongoDB transaction. Each transfer also writes to both accounts, so two transfers on the same account cannot run on the same old balance.

**Idempotency keys**: repeating a request returns the original transaction. Reusing a key with different details returns `409`. A failed transfer writes nothing, so it can be retried with the same key.

**JWT blacklisting**: logout stores the token until it would have expired anyway.
