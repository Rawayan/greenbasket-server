
# GreenBasket Backend API

Backend API for the GreenBasket Smart Grocery Marketplace & Delivery System.

## Live Links

- Live Website: https://greenbasket-client-bice.vercel.app
- Backend API: https://greenbasket-server-two.vercel.app

## Problems This Project Solves

- Grocery shopping takes time and travel. GreenBasket lets customers order groceries online and get them delivered to their door.
- Customers often cannot compare prices, check stock, or find products across many stores. GreenBasket puts products from multiple stores in one place.
- Store owners struggle to track inventory and orders. The manager dashboard gives them tools to manage products, stock, and incoming orders.
- Manual order and payment tracking is slow and error-prone. GreenBasket handles orders, payments, and status updates in one system.
- Customers need help choosing products. The AI Grocery Assistant gives recommendations, alternatives, and shopping lists.
- Administrators need a clear view of the whole platform. The admin dashboard shows users, stores, products, orders, and revenue.

## Technology Stack

- Node.js 22.12+
- Express
- MongoDB
- Mongoose
- JWT
- Google Identity Services
- Stripe
- Cloudinary
- Google Gemini API

## Installation

```bash
npm install
```

Create `.env` from `.env.example`.

Configure the following required environment variables:

```dotenv
PORT=5000
NODE_ENV=development
TRUST_PROXY=false

CLIENT_URL=http://localhost:5173
SERVER_URL=http://localhost:5000

MONGODB_URI=

JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=

GOOGLE_CLIENT_ID=

STRIPE_SECRET_KEY=
STRIPE_PUBLISHABLE_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_CURRENCY=bdt

GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.8-flash

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=

ADMIN_NAME=GreenBasket Admin
ADMIN_EMAIL=
ADMIN_PASSWORD=

DELIVERY_FEE=0
```

## Start Development Server

```bash
npm run dev
```

## Start Production Server

```bash
npm start
```

## Database Seeding

Seed initial categories:

```bash
npm run db:seed
```

Create the initial admin account:

```bash
npm run seed:admin
```

The admin email and password must be configured in the environment.

## API Health

```text
GET /api/v1/health
```

## Main API Modules

| Module | Base URL |
|---|---|
| Authentication | `/api/v1/auth` |
| Products | `/api/v1/products` |
| Categories | `/api/v1/categories` |
| Stores | `/api/v1/stores` |
| Cart | `/api/v1/cart` |
| Orders | `/api/v1/orders` |
| Payments | `/api/v1/payments` |
| Analytics | `/api/v1/analytics` |
| AI Assistant | `/api/v1/assistant` |
| Users | `/api/v1/users` |

## AI Assistant API

All AI Assistant routes require customer authentication.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/assistant/chat` | Grocery chat |
| POST | `/assistant/recommendations` | Product recommendations |
| POST | `/assistant/alternatives` | Product alternatives |
| POST | `/assistant/weekly-list` | Weekly shopping list |
| POST | `/assistant/meal-suggestions` | Meal grocery suggestions |

Request examples:

```json
{
  "message": "Suggest healthy groceries for my family."
}
```

```json
{
  "preferences": "Affordable groceries for a family of four."
}
```

```json
{
  "productName": "Milk"
}
```

```json
{
  "mealDetails": "Ingredients for chicken biryani."
}
```

AI usage is restricted by the configured rate limits.

The daily usage counter currently uses in-memory storage. It resets when the server restarts and is not shared between multiple server instances. A distributed production setup should use Redis or another shared counter.

## Stripe Production Webhook

After deploying the backend, create a production webhook endpoint in Stripe:

```text
https://YOUR-BACKEND-DOMAIN/api/v1/payments/webhook
```

Configure the events required by the backend:

- checkout.session.completed
- checkout.session.expired
- checkout.session.async_payment_succeeded
- checkout.session.async_payment_failed
- payment_intent.payment_failed

Copy the production webhook signing secret into:

```dotenv
STRIPE_WEBHOOK_SECRET=
```

Keep all Stripe secret credentials on the backend.

## Render Deployment

The included `render.yaml` configures the backend service.

1. Import the server repository into Render.
2. Use the repository root as the service root.
3. Configure the environment variables marked `sync: false`.
4. Set `MONGODB_URI` to the MongoDB Atlas connection string.
5. Set `CLIENT_URL` to the deployed frontend origin.
6. Deploy the service.

Render provides the `PORT` environment variable automatically.

After deployment, the health endpoint should be available at:

```text
https://YOUR-BACKEND-DOMAIN/api/v1/health
```

## Production Admin Setup

After configuring the production environment, run these commands once from the Render Shell:

```bash
npm run db:seed
npm run seed:admin
```

Use a strong admin password. Do not share the credentials publicly.

## Security

- Never commit `.env`.
- Never expose JWT secrets.
- Never expose Stripe secret keys.
- Never expose the Gemini API key.
- Configure CORS with the real frontend URL.
- Use HTTPS in production.
- Keep production credentials separate from development credentials.

## Project Structure

```text
server/
├── src/
│   ├── config/
│   ├── controllers/
│   ├── middlewares/
│   ├── models/
│   ├── routes/
│   ├── seed/
│   ├── services/
│   ├── utils/
│   └── validators/
├── .env.example
├── render.yaml
└── package.json
```

## License

Academic project — Assignment 10.
