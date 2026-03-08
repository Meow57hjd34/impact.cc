const panels = document.querySelectorAll('[data-panel]');
const navLinks = document.querySelectorAll('.nav__link');
const loginForm = document.getElementById('loginForm');
const loginHint = document.getElementById('loginHint');
const loginStatus = document.getElementById('loginStatus');
const logoutBtn = document.getElementById('logoutBtn');

function setActivePanel(id) {
  panels.forEach((panel) => {
    panel.hidden = panel.id !== id;
  });

  navLinks.forEach((link) => {
    link.classList.toggle('active', link.dataset.target === id);
  });
}

function getStoredUser() {
  try {
    const raw = localStorage.getItem('cloudflare-demo-user');
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

function setStoredUser(user) {
  localStorage.setItem('cloudflare-demo-user', JSON.stringify(user));
}

function clearStoredUser() {
  localStorage.removeItem('cloudflare-demo-user');
}

function updateLoginDisplay() {
  const user = getStoredUser();
  if (user && user.email) {
    loginStatus.textContent = `Signed in as ${user.email}`;
    logoutBtn.hidden = false;
    loginHint.textContent = '';
  } else {
    loginStatus.textContent = 'Not signed in';
    logoutBtn.hidden = true;
  }
}

function handleNavClick(event) {
  const target = event.currentTarget.dataset.target;
  if (!target) return;
  setActivePanel(target);
  window.history.replaceState(null, '', `#${target}`);
}

function handleLogin(event) {
  event.preventDefault();
  const email = loginForm.email.value.trim();
  if (!email) {
    loginHint.textContent = 'Enter a valid email address.';
    return;
  }

  // Simulated login flow.
  const user = { email, loggedAt: new Date().toISOString() };
  setStoredUser(user);
  updateLoginDisplay();
  loginHint.textContent = 'Logged in successfully! You can navigate to other pages now.';
  setActivePanel('home');
  window.history.replaceState(null, '', '#home');
}

function handleLogout() {
  clearStoredUser();
  updateLoginDisplay();
  loginHint.textContent = 'You are now signed out.';
}

let captchaAnswer = null;
let paypalInitialized = false;

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function createCaptcha() {
  const a = randomInt(1, 16);
  const b = randomInt(1, 16);
  captchaAnswer = a + b;
  return `${a} + ${b} = ?`;
}

function loadCart() {
  try {
    const raw = localStorage.getItem('cloudflare-cart');
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem('cloudflare-cart', JSON.stringify(cart));
}

function updateCartUI() {
  const cart = loadCart();
  const cartContainer = document.getElementById('cart');
  const cartItems = document.getElementById('cartItems');
  const cartTotal = document.getElementById('cartTotal');

  if (!cartContainer || !cartItems || !cartTotal) return;

  if (cart.length === 0) {
    cartContainer.hidden = true;
    cartItems.innerHTML = '';
    cartTotal.textContent = '$0.00';
    return;
  }

  cartContainer.hidden = false;
  cartItems.innerHTML = '';

  let total = 0;
  cart.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'cart__item';
    row.innerHTML = `<span>${item.name} × ${item.qty}</span><span>$${(item.price * item.qty).toFixed(2)}</span>`;
    cartItems.appendChild(row);
    total += item.price * item.qty;
  });

  cartTotal.textContent = `$${total.toFixed(2)}`;
}

function addToCart(product) {
  const cart = loadCart();
  const existing = cart.find((item) => item.id === product.id);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({ ...product, qty: 1 });
  }
  saveCart(cart);
  updateCartUI();
}

function clearCart() {
  saveCart([]);
  updateCartUI();
}

function openCheckout() {
  const modal = document.getElementById('checkoutModal');
  const captchaQuestion = document.getElementById('captchaQuestion');
  const captchaInput = document.getElementById('captchaAnswer');
  const captchaHint = document.getElementById('captchaHint');
  const paypalContainer = document.getElementById('paypalContainer');
  const paypalHint = document.getElementById('paypalHint');

  if (!modal || !captchaQuestion || !captchaInput) return;

  captchaQuestion.textContent = createCaptcha();
  captchaInput.value = '';
  captchaHint.textContent = 'Answer this to enable PayPal.';
  paypalContainer.hidden = true;
  paypalHint.textContent = '';
  modal.hidden = false;
  captchaInput.focus();
}

function closeCheckout() {
  const modal = document.getElementById('checkoutModal');
  if (modal) modal.hidden = true;
}

async function verifyCaptcha() {
  const answerInput = document.getElementById('captchaAnswer');
  const captchaHint = document.getElementById('captchaHint');
  const paypalContainer = document.getElementById('paypalContainer');

  if (!answerInput || !captchaHint || !paypalContainer) return;

  const value = parseInt(answerInput.value.trim(), 10);
  if (Number.isNaN(value)) {
    captchaHint.textContent = 'Please enter a number.';
    return;
  }

  if (value !== captchaAnswer) {
    captchaHint.textContent = 'Not quite right — try again.';
    return;
  }

  const recaptchaToken = window.grecaptcha?.getResponse();
  if (!recaptchaToken) {
    captchaHint.textContent = 'Please complete the reCAPTCHA widget.';
    return;
  }

  captchaHint.textContent = 'Verifying…';

  try {
    const resp = await fetch('/api/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ captchaToken: recaptchaToken }),
    });

    const data = await resp.json();
    if (!resp.ok) {
      captchaHint.textContent = data.error || 'Unable to create order.';
      return;
    }

    captchaHint.textContent = 'Verified! Complete the payment below.';
    updateStockUI(data.stock);

    paypalContainer.hidden = false;
    renderPayPalButton(data.orderId);
  } catch (err) {
    captchaHint.textContent = 'Unable to reach server. Try again.';
    // eslint-disable-next-line no-console
    console.error(err);
  } finally {
    window.grecaptcha?.reset();
  }
}

function updateStockUI(stock) {
  const stockValue = document.querySelector('.stock-value');
  const card = document.querySelector('.card[data-product-id="impact-cc"]');
  if (stockValue) {
    stockValue.textContent = String(stock);
  }
  if (card) {
    card.dataset.stock = String(stock);
  }
  const checkoutStock = document.getElementById('checkoutStock');
  if (checkoutStock) {
    checkoutStock.textContent = `Current stock: ${stock}`;
  }
}

function renderPayPalButton(orderId) {
  const paypalHint = document.getElementById('paypalHint');
  const container = document.getElementById('paypalButton');

  if (!container || !window.paypal) {
    if (paypalHint) {
      paypalHint.textContent = 'PayPal is not loaded yet. Refresh the page.';
    }
    return;
  }

  container.innerHTML = '';
  window.paypal
    .Buttons({
      style: {
        layout: 'vertical',
        color: 'blue',
        shape: 'rect',
        label: 'paypal',
      },
      createOrder: () => orderId,
      onApprove: async () => {
        try {
          const captureResp = await fetch('/api/capture-order', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId }),
          });
          const data = await captureResp.json();

          if (!captureResp.ok) {
            throw new Error(data.error || 'Capture failed');
          }

          updateStockUI(data.stock);
          clearCart();
          if (paypalHint) {
            paypalHint.textContent = 'Payment complete! Thank you for your purchase.';
          }
        } catch (err) {
          if (paypalHint) {
            paypalHint.textContent = 'Payment could not be completed. Try again later.';
          }
          // eslint-disable-next-line no-console
          console.error(err);
        }
      },
      onError: (err) => {
        if (paypalHint) {
          paypalHint.textContent = 'Payment could not be completed. Try again later.';
        }
        // eslint-disable-next-line no-console
        console.error('PayPal error:', err);
      },
    })
    .render('#paypalButton');
}

function initNavigation() {
  navLinks.forEach((link) => {
    link.addEventListener('click', handleNavClick);
  });

  const hash = window.location.hash.replace('#', '');
  if (hash && document.getElementById(hash)) {
    setActivePanel(hash);
  }

  updateLoginDisplay();
}

function createParticles(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;

  function resize() {
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.scale(dpr, dpr);
  }

  const particles = [];
  const colors = ['rgba(154,124,255,0.9)', 'rgba(124,242,255,0.9)', 'rgba(214,175,255,0.75)'];

  function createParticle() {
    const size = 1 + Math.random() * 2.5;
    return {
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: (Math.random() - 0.5) * 0.13,
      vy: (Math.random() - 0.2) * 0.13,
      size,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 0.4 + Math.random() * 0.6,
      twinkle: Math.random() * 0.03 + 0.01,
    };
  }

  function setup() {
    particles.length = 0;
    const count = Math.round((window.innerWidth * window.innerHeight) / 45000);
    for (let i = 0; i < count; i += 1) {
      particles.push(createParticle());
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'lighter';
    particles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.alpha += (Math.random() - 0.5) * p.twinkle;
      p.alpha = Math.max(0.05, Math.min(0.9, p.alpha));
      if (p.x < -20) p.x = window.innerWidth + 20;
      if (p.x > window.innerWidth + 20) p.x = -20;
      if (p.y < -20) p.y = window.innerHeight + 20;
      if (p.y > window.innerHeight + 20) p.y = -20;

      ctx.beginPath();
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });

    requestAnimationFrame(draw);
  }

  resize();
  setup();
  draw();

  window.addEventListener('resize', () => {
    resize();
    setup();
  });
}

function init() {
  initNavigation();
  const canvas = document.getElementById('particleCanvas');
  if (canvas) {
    createParticles(canvas);
  }

  loginForm.addEventListener('submit', handleLogin);
  logoutBtn.addEventListener('click', handleLogout);

  document.querySelectorAll('.add-to-cart-btn').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      const card = event.currentTarget.closest('.card');
      if (!card) return;

      const id = card.dataset.productId;
      const title = card.querySelector('h3')?.textContent || 'Product';
      const price = parseFloat(card.dataset.price) || 0;
      addToCart({ id, name: title, price });
    });
  });

  const checkoutBtn = document.getElementById('checkoutBtn');
  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', openCheckout);
  }

  const modalClose = document.querySelector('.modal__close');
  if (modalClose) {
    modalClose.addEventListener('click', closeCheckout);
  }

  const captchaVerify = document.getElementById('captchaVerify');
  if (captchaVerify) {
    captchaVerify.addEventListener('click', verifyCaptcha);
  }

  const modal = document.getElementById('checkoutModal');
  if (modal) {
    modal.addEventListener('click', (event) => {
      if (event.target === modal) {
        closeCheckout();
      }
    });
  }

  updateCartUI();
  fetch('/api/stock').then((res) => res.json()).then((data) => updateStockUI(data.stock)).catch(() => {});
}

document.addEventListener('DOMContentLoaded', init);
