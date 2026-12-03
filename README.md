# Assignment-2-Backend

EventHive – Event & Ticket Booking Platform backend: community events, seat-count inventory, ticket bookings, and role-based event organization.

- **Live URL:** https://eventhive-api.onrender.com  <!-- replace with your deployment -->
- **GitHub:** https://github.com/rifadhossainrabbi/Assignment-2-Backend
- **Interview video:** https://drive.google.com/...  <!-- replace -->

## Tech Stack

Node.js 22+, TypeScript (`strict: true`), Express 5, PostgreSQL via native `pg` Pool (raw parameterized SQL, no ORM), `bcryptjs` (10 salt rounds), `jsonwebtoken`, `cors`, and custom TypeScript request validation middleware.

## Architecture

Feature-based modules, layered as **route → controller → service**:

```
src/
├── app.ts                  Express app, route mounting, error handlers
├── server.ts               Starts the server after DB init
├── config/index.ts         Environment configuration
├── db/index.ts             PostgreSQL Pool, transactions, table creation
├── middleware/             auth.ts (JWT + RBAC), globalErrorHandler.ts, index.d.ts
├── types/index.ts          Role constants and AuthUser type
├── utils/                  AppError.ts, sendResponse.ts, validation.ts
└── modules/
    ├── auth/               signup, login
    ├── event/              create, list/search, get, update, delete
    └── booking/            book, list own bookings, cancel
```

Key decisions:

- **Parameterized queries only** (`$1, $2, ...`). The dynamic `UPDATE ... SET` uses a hard-coded column whitelist; values are always parameters.
- **Transactions + row locks** (`SELECT ... FOR UPDATE`) for booking, cancelling, updating, and deleting events, so seats can never be oversold under concurrent requests.
- **DB-level integrity**: `CHECK`, `UNIQUE`, `NOT NULL`, foreign keys, `ON DELETE CASCADE` for `bookings.event_id`.
- `total_price` is computed in SQL with `NUMERIC` math (no floating point errors). `price` / `total_price` are returned as strings with 2 decimals (e.g. `"1500.00"`).
- Tables are created automatically on startup (`CREATE TABLE IF NOT EXISTS`).

## Setup

```bash
npm install
cp .env.example .env     # then fill in the values
npm run dev              # development (tsx watch)

npm run build            # compile to dist/
npm start                # run compiled build
```

### `.env.example`

```env
PORT=5000
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require
JWT_SECRET=replace-with-a-long-random-string
JWT_EXPIRES_IN=7d
```

## Deployment

1. Create a PostgreSQL database on Neon / Supabase / Aiven and copy its connection string into `DATABASE_URL`.
2. On Render (or Railway): Build command `npm install && npm run build`, Start command `npm start`.
3. Add the four environment variables above. Tables are created on first start.

## Response Format

Success: `{ "success": true, "message": "...", "data": ... }`

Error: `{ "success": false, "message": "...", "errors": [{ "field": "...", "message": "..." }] }` (`errors` appears on validation failures).

## Authentication

Protected endpoints accept `Authorization: Bearer <JWT_TOKEN>` or `Authorization: <JWT_TOKEN>`. JWT payload: `{ "id": <user id>, "role": "<role>" }`.
Missing / malformed / expired token → `401`. Valid token, wrong role → `403`.

## API Endpoints

| # | Method | Path | Access |
|---|--------|------|--------|
| 1 | POST | `/api/v1/auth/signup` | Public |
| 2 | POST | `/api/v1/auth/login` | Public |
| 3 | POST | `/api/v1/events` | Organizer |
| 4 | GET | `/api/v1/events?search=` | Public |
| 5 | GET | `/api/v1/events/:id` | Public |
| 6 | PATCH | `/api/v1/events/:id` | Organizer (owner) |
| 7 | DELETE | `/api/v1/events/:id` | Organizer (owner) |
| 8 | POST | `/api/v1/bookings` | Authenticated |
| 9 | GET | `/api/v1/bookings` | Authenticated |
| 10 | PATCH | `/api/v1/bookings/:id/cancel` | Authenticated (booking owner) |

### 1. POST `/api/v1/auth/signup`
Body: `{ "name", "email", "password", "role"? }` (`role`: `attendee` (default) or `organizer`; password 6–72 chars).
`201` user without password · `400` validation · `409` email already registered.

### 2. POST `/api/v1/auth/login`
Body: `{ "email", "password" }`.
`200` `{ token, user: { id, name, email, role } }` · `400` validation · `401` "Invalid email or password" (same message for both cases).

### 3. POST `/api/v1/events`
Body: `{ "title", "description", "category", "date", "location", "total_seats", "price" }`.
`organizer_id` comes from the token; `available_seats = total_seats`.
`201` · `400` · `401` · `403` not an organizer.

### 4. GET `/api/v1/events`
Optional `search`: case-insensitive partial match on title or description. Newest first. Empty result → `200` with `[]`.

### 5. GET `/api/v1/events/:id`
Event with nested `organizer: { id, name, email }`. `400` invalid id · `404`.

### 6. PATCH `/api/v1/events/:id`
Any of `title, description, category, date, location, total_seats, price` (at least one). If `total_seats` changes: `available_seats = new_total - confirmed tickets sold`; negative → `400`.
`200` · `400` · `401` · `403` not the owner · `404`.

### 7. DELETE `/api/v1/events/:id`
`400` if the event has confirmed bookings. Cancelled bookings are removed with the event.
`200` `data: null` · `401` · `403` · `404`.

### 8. POST `/api/v1/bookings`
Body: `{ "event_id", "tickets_booked" }`. Checks in order: event exists (404) → not own event (403) → event not passed (400) → enough seats (400). Then seats are decremented and a `confirmed` booking is created with `total_price = price * tickets_booked`.

### 9. GET `/api/v1/bookings`
Own bookings, newest first, each with nested `event: { id, title, date, location }`.

### 10. PATCH `/api/v1/bookings/:id/cancel`
Checks in order: exists (404) → owner (403) → not already cancelled (409) → event not started (400). Sets status `cancelled` and returns the seats.

## Status Codes

`200` OK · `201` Created · `400` validation / business rule · `401` auth · `403` forbidden · `404` not found · `409` conflict · `500` unexpected error (no stack traces or SQL errors exposed).
