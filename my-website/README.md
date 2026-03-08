# My Cloudflare Website

This project is a **static site** with a **Cloudflare Worker backend** that handles:

- ✅ PayPal order creation + capture (server-side verification)
- ✅ reCAPTCHA v2 verification (server-side validation)
- ✅ Stock tracking using Cloudflare KV
- ✅ Cart support + checkout modal

---

## Local Development (Cloudflare Workers)

1. Install Wrangler (Cloudflare CLI):
   ```bash
   npm install -g wrangler
   ```

2. Configure `wrangler.toml`:
   - Set your `account_id`
   - Set `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET`, `RECAPTCHA_SECRET`
   - Set `PRODUCT_STOCK` KV namespace ID

3. Publish or run locally:
   ```bash
   wrangler dev
   ```

---

## Deployment

If you want to deploy to Cloudflare Pages + Functions:

1. Connect your GitHub repo to Cloudflare Pages.
2. Set the build output directory to `./` (or keep it as-is if you serve static from root).
3. Use `worker.js` as a Function entry point and bind `PRODUCT_STOCK` KV.
4. Add environment variables in Pages:
   - `PAYPAL_CLIENT_ID`
   - `PAYPAL_SECRET`
   - `RECAPTCHA_SECRET`

---

## Notes

- The UI uses a **sandbox PayPal client ID** (`sb`) inside `index.html`. Replace it with your live PayPal client ID for production.
- Update `YOUR_RECAPTCHA_SITE_KEY` in `index.html` when you have your reCAPTCHA key.

