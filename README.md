# Solana Token Launchpad — Backend API

A database-backed REST API for a Solana token launchpad platform built with **Express.js**, **PostgreSQL**, **Prisma**, and **JWT** auth.

---

## Tech Stack

| Layer       | Technology              |
|-------------|-------------------------|
| Runtime     | Node.js + TypeScript    |
| Framework   | Express.js              |
| Database    | PostgreSQL               |
| ORM         | Prisma                  |
| Auth        | JWT + bcryptjs          |

---

## Project Structure

```
src/
├── index.ts                    # App entry point, server bootstrap
├── db/
│   └── client.ts               # Prisma client singleton
├── middleware/
│   └── auth.ts                 # JWT auth middleware + AuthRequest type
├── controllers/
│   ├── auth.controller.ts      # register, login
│   ├── launch.controller.ts    # CRUD + computeStatus, launchWithStatus
│   ├── whitelist.controller.ts # add, get, remove whitelist entries
│   ├── referral.controller.ts  # create, list referral codes
│   ├── purchase.controller.ts  # create (tiered pricing, sybil), list purchases
│   └── vesting.controller.ts   # vesting schedule calculation
└── router/
    ├── auth.router.ts          # /api/auth routes
    └── launch.router.ts        # /api/launches routes
prisma/
└── schema.prisma               # Database schema
```

---

## Environment Variables

Create a `.env` file in the project root (or it will be injected automatically):

```env
DATABASE_URL=postgresql://user:password@localhost:5432/testdb
JWT_SECRET=test-jwt-secret-for-contest
```

---

## Setup & Run

```bash
# 1. Install dependencies
npm install

# 2. Load environment variables
source .env

# 3. Generate Prisma client
npx prisma generate

# 4. Push schema to database
npx prisma db push

# 5. Start the server
npm start
```

Server listens on **port 3000**.

---

## Database Schema

```
User          — id, email, password, name
Launch        — id, creatorId, name, symbol, totalSupply, pricePerToken, startsAt, endsAt, maxPerWallet, description
Tier          — id, launchId, minAmount, maxAmount, pricePerToken
Vesting       — id, launchId, cliffDays, vestingDays, tgePercent
WhitelistEntry— id, launchId, address
ReferralCode  — id, launchId, code, discountPercent, maxUses, usedCount
Purchase      — id, launchId, userId, walletAddress, amount, totalCost, txSignature, referralCodeId
```

---

## Computed Launch Status

Every launch response includes a `status` field computed in real-time:

| Status     | Condition                                   |
|------------|---------------------------------------------|
| `SOLD_OUT` | total purchased >= totalSupply              |
| `UPCOMING` | current time < startsAt                     |
| `ENDED`    | current time > endsAt                       |
| `ACTIVE`   | between startsAt and endsAt, not sold out   |

---

## Business Rules

- **Tiered Pricing** — tiers are filled in order by capacity (`maxAmount - minAmount`). Overflow beyond all tiers uses the flat `pricePerToken`.
- **Referral Discount** — applied as a percentage off total cost. `usedCount` is incremented atomically.
- **Sybil Protection** — `maxPerWallet` is enforced per `userId` (not per wallet address) across all wallets.
- **Whitelist** — if any addresses are added, only those wallets can purchase. Empty whitelist = open to all.
- **Vesting** — `tgeAmount = floor(totalPurchased * tgePercent / 100)`, then linear vesting over `vestingDays` after cliff.

---

## API Overview

See [API.md](./API.md) for full request/response details.

| Method | Endpoint                                  | Auth     | Description                  |
|--------|-------------------------------------------|----------|------------------------------|
| GET    | /api/health                               | No       | Health check                 |
| POST   | /api/auth/register                        | No       | Register user                |
| POST   | /api/auth/login                           | No       | Login                        |
| POST   | /api/launches                             | Required | Create launch                |
| GET    | /api/launches                             | No       | List launches                |
| GET    | /api/launches/:id                         | No       | Get launch                   |
| PUT    | /api/launches/:id                         | Required | Update launch                |
| POST   | /api/launches/:id/whitelist               | Required | Add whitelist addresses      |
| GET    | /api/launches/:id/whitelist               | Required | Get whitelist                |
| DELETE | /api/launches/:id/whitelist/:address      | Required | Remove whitelist address     |
| POST   | /api/launches/:id/referrals               | Required | Create referral code         |
| GET    | /api/launches/:id/referrals               | Required | List referral codes          |
| POST   | /api/launches/:id/purchase                | Required | Purchase tokens              |
| GET    | /api/launches/:id/purchases               | Required | List purchases               |
| GET    | /api/launches/:id/vesting                 | Required | Get vesting schedule         |
