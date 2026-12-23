# Formsmith

Forms and surveys people enjoy filling in, like Typeform / Tally: one question at a time (or a classic page), 17 question types (including ranking and **payments** through the owner's own Stripe), quizzes with a score at the end, password-protected forms, jump logic, six themes, templates, a share link and embed code, a summary of answers (charts, averages, NPS), a table of all answers, CSV export, and a Pro plan through Stripe.

Zero dependencies, Node 18+. `node server.js`, data in `DATA_DIR/db.json` (use a persistent disk).

| Setting | What it does |
| --- | --- |
| `PUBLIC_URL` | public address, e.g. `https://formsmith.shipvolta.com` |
| `STRIPE_SECRET_KEY` | turns on the Pro plan (Stripe Checkout, monthly) · `CURRENCY` (default usd) · `PRO_PRICE` (default 19) |
| `RESEND_API_KEY`, `MAIL_FROM` | email the form owner on every new answer |

Plans: Free = 3 forms, 100 answers a month. Pro = unlimited forms, 10,000 answers a month, no "Made with Formsmith", email on every answer.

Test: `DATA_DIR=/tmp/fsd PORT=3991 node server.js` then `python3 tools/ui-test.py`. Ranking, quiz, password and payments: `python3 tools/new-test.py` (own server + fake Stripe).
