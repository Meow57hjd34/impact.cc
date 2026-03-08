// Cloudflare Worker: server-side order verification + stock tracking + CAPTCHA validation

const DEFAULT_STOCK = 83;
const PRODUCT_ID = 'impact-cc';
const CURRENCY = 'USD';
const PRICE = 10.0;

async function getStock(env) {
  if (!env.PRODUCT_STOCK) return DEFAULT_STOCK;
  const value = await env.PRODUCT_STOCK.get(PRODUCT_ID);
  if (!value) return DEFAULT_STOCK;
  return parseInt(value, 10) || DEFAULT_STOCK;
}

async function setStock(env, value) {
  if (!env.PRODUCT_STOCK) return;
  await env.PRODUCT_STOCK.put(PRODUCT_ID, String(value));
}

async function verifyRecaptcha(token, env) {
  if (!token) return false;
  if (!env.RECAPTCHA_SECRET) return false;

  const params = new URLSearchParams();
  params.append('secret', env.RECAPTCHA_SECRET);
  params.append('response', token);

  const resp = await fetch('https://www.google.com/recaptcha/api/siteverify', {
    method: 'POST',
    body: params,
  });
  const data = await resp.json();
  return data.success === true;
}

async function getPayPalAccessToken(env) {
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_SECRET) {
    throw new Error('PayPal credentials not configured');
  }

  const tokenResp = await fetch('https://api-m.sandbox.paypal.com/v1/oauth2/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_SECRET}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  if (!tokenResp.ok) {
    throw new Error('Unable to fetch PayPal access token');
  }

  const tokenData = await tokenResp.json();
  return tokenData.access_token;
}

async function createPayPalOrder(env) {
  const accessToken = await getPayPalAccessToken(env);
  const orderResp = await fetch('https://api-m.sandbox.paypal.com/v2/checkout/orders', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          amount: {
            currency_code: CURRENCY,
            value: PRICE.toFixed(2),
          },
          description: 'impact.cc access',
        },
      ],
    }),
  });

  if (!orderResp.ok) {
    const err = await orderResp.text();
    throw new Error(`PayPal order creation failed: ${err}`);
  }

  const orderData = await orderResp.json();
  return orderData.id;
}

async function capturePayPalOrder(env, orderId) {
  const accessToken = await getPayPalAccessToken(env);
  const captureResp = await fetch(`https://api-m.sandbox.paypal.com/v2/checkout/orders/${orderId}/capture`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (!captureResp.ok) {
    const err = await captureResp.text();
    throw new Error(`PayPal capture failed: ${err}`);
  }

  const captureData = await captureResp.json();
  return captureData;
}

async function handleApi(req, env) {
  const url = new URL(req.url);

  if (url.pathname === '/api/stock' && req.method === 'GET') {
    const stock = await getStock(env);
    return new Response(JSON.stringify({ stock }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  if (url.pathname === '/api/create-order' && req.method === 'POST') {
    const body = await req.json();
    const { captchaToken } = body;

    if (!(await verifyRecaptcha(captchaToken, env))) {
      return new Response(JSON.stringify({ error: 'CAPTCHA verification failed' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    const stock = await getStock(env);
    if (stock < 1) {
      return new Response(JSON.stringify({ error: 'Out of stock' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    const orderId = await createPayPalOrder(env);
    return new Response(JSON.stringify({ orderId, stock }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  if (url.pathname === '/api/capture-order' && req.method === 'POST') {
    const body = await req.json();
    const { orderId } = body;

    if (!orderId) {
      return new Response(JSON.stringify({ error: 'Missing orderId' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    const capture = await capturePayPalOrder(env, orderId);
    const status = capture?.status;
    if (status !== 'COMPLETED' && status !== 'COMPLETED') {
      return new Response(JSON.stringify({ error: 'Payment not completed' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    const stock = await getStock(env);
    const nextStock = Math.max(0, stock - 1);
    await setStock(env, nextStock);

    return new Response(JSON.stringify({ success: true, stock: nextStock }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  return new Response('Not found', { status: 404 });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApi(req, env);
    }

    // Default: respond with static files (in Cloudflare Pages this is handled automatically)
    return new Response('Not found', { status: 404 });
  },
};
