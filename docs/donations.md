# Donations (Stripe test mode)

A developer sets a funding goal on their game. Players back the game through Stripe Checkout in **test mode**, so no real money moves. The game page shows the goal, the amount raised and a progress bar. Donations also appear on `/developer/analytics`.

## How it works

1. The developer opens their game page and selects **Set a funding goal** (`PUT /games/{id}/funding-goal`).
2. A signed-in player picks an amount and selects **Donate**. The API creates a Stripe Checkout session and a `pending` row in `donations` (`POST /games/{id}/donations/checkout`). The browser goes to Stripe's hosted Checkout page.
3. Stripe sends the player back to `/game/{id}?donation=success&session_id=...`. The page calls `POST /donations/confirm`. The API asks Stripe for the session, and marks the row `completed` if it is paid.
4. If a webhook secret is set, Stripe also calls `POST /donations/webhook` (`checkout.session.completed`). Steps 3 and 4 are idempotent, so either one or both can arrive.

Only `completed` rows count toward the amount raised. The frontend needs no Stripe key, because Checkout is a redirect.

## Local setup

All Stripe settings are optional. Without `STRIPE_SECRET_KEY` the app starts as normal, and the donate button is disabled with a message.

1. Get a **test** secret key (`sk_test_...`) from the Stripe dashboard (Developers → API keys, test mode on). Live keys are ignored.
2. Put it in `backend/.env` as `STRIPE_SECRET_KEY`. Never commit it.
3. Optional: forward webhooks with the Stripe CLI and copy the `whsec_...` secret it prints into `STRIPE_WEBHOOK_SECRET`.

   ```bash
   stripe listen --forward-to localhost:8000/donations/webhook
   ```

4. Restart the API. Donate with the test card `4242 4242 4242 4242`, any future expiry date, and any CVC.

## Data

- `games.funding_goal_cents` (nullable integer). Null means no goal.
- `donations`: `game_id`, `donor_id`, `amount_cents`, `currency`, `stripe_session_id` (unique), `status` (`pending` or `completed`), `created_at`, `completed_at`.

Both are added by `backend/db/migrations.py`. The migration only adds a column and a table.

## Tests

`backend/tests/test_donations.py` replaces the functions in `backend/services/payments.py` with fakes. No test calls Stripe, and no real key is used.
