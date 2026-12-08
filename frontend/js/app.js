const API = "/api";

const cart = new Map();
let products = [];
let currentQuote = null;

const grid = document.getElementById("product-grid");
const cartItems = document.getElementById("cart-items");
const cartCount = document.getElementById("cart-count");
const summaryCount = document.getElementById("summary-count");
const summaryTotal = document.getElementById("summary-total");
const calculateButton = document.getElementById("calculate-button");
const quoteResult = document.getElementById("quote-result");
const checkoutForm = document.getElementById("checkout-form");
const orderResult = document.getElementById("order-result");

const money = amount =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP"
  }).format(amount);

function invalidateQuote() {
  currentQuote = null;
  quoteResult.innerHTML = "";
  checkoutForm.hidden = true;
  orderResult.innerHTML = "";
  summaryTotal.textContent = "Calculate first";
}

function renderProducts() {
  grid.innerHTML = products.map((product, index) => `
    <article class="product-card">
      <div class="product-art art-${index % 4}">
        ${["▧", "♡", "▤", "✿"][index % 4]}
        <small>CRISTENE PRINTS</small>
      </div>
      <div class="product-info">
        <span class="product-category">${product.category}</span>
        <h3>${product.name}</h3>
        <p class="product-description">${product.description}</p>
        <div class="product-bottom">
          <strong>${money(product.price)}</strong>
          <button class="add-button" data-add="${product.id}"
            ${product.stock <= 0 ? "disabled" : ""}>
            ${product.stock > 0 ? "ADD TO BAG +" : "SOLD OUT"}
          </button>
        </div>
        <p class="stock-note">${product.stock} ${product.unit} available</p>
      </div>
    </article>
  `).join("");
}

function renderCart() {
  const entries = Array.from(cart.entries());
  const count = entries.reduce((sum, [, quantity]) => sum + quantity, 0);

  cartCount.textContent = count;
  summaryCount.textContent = count;
  calculateButton.disabled = count === 0;

  if (!entries.length) {
    cartItems.innerHTML =
      '<p class="empty-cart">Your bag is currently empty. Let\\'s find something lovely.</p>';
  } else {
    cartItems.innerHTML = entries.map(([id, quantity]) => {
      const product = products.find(p => p.id === id);

      return `
        <div class="cart-row">
          <div>
            <h3>${product.name}</h3>
            <p>${money(product.price)} · ${product.unit}</p>
          </div>
          <div class="quantity-control">
            <button data-action="minus" data-id="${id}">−</button>
            <span>${quantity}</span>
            <button data-action="plus" data-id="${id}"
              ${quantity >= product.stock ? "disabled" : ""}>+</button>
          </div>
          <button class="remove-button" data-action="remove" data-id="${id}">×</button>
        </div>
      `;
    }).join("");
  }

  invalidateQuote();
}

function getOrderItems() {
  return Array.from(cart.entries()).map(([productId, quantity]) => ({
    productId,
    quantity
  }));
}

grid.addEventListener("click", event => {
  const button = event.target.closest("[data-add]");
  if (!button) return;

  const id = button.dataset.add;
  const product = products.find(p => p.id === id);
  if (!product) return;

  const quantity = cart.get(id) || 0;

  if (quantity >= product.stock) {
    alert("You've reached the available stock limit.");
    return;
  }

  cart.set(id, quantity + 1);
  renderCart();
});

cartItems.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const { action, id } = button.dataset;
  const current = cart.get(id) || 0;
  const product = products.find(p => p.id === id);

  if (action === "plus" && product && current < product.stock) {
    cart.set(id, current + 1);
  } else if (action === "minus") {
    if (current <= 1) cart.delete(id);
    else cart.set(id, current - 1);
  } else if (action === "remove") {
    cart.delete(id);
  }

  renderCart();
});

// Ask the API to invoke COBOL and calculate the order.
calculateButton.addEventListener("click", async () => {
  calculateButton.disabled = true;
  calculateButton.textContent = "Calculating...";

  try {
    const response = await fetch(`${API}/orders/calculate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: getOrderItems() })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message);

    currentQuote = data;
    summaryTotal.textContent = money(data.total);

    quoteResult.innerHTML = `
      <p class="success-message">✓ Calculated by ${data.calculationEngine}</p>
      ${data.items.map(item => `
        <div class="summary-line">
          <span>${item.name} × ${item.quantity}</span>
          <strong>${money(item.subtotal)}</strong>
        </div>
      `).join("")}
      <p class="quote-total">Total: ${money(data.total)}</p>
    `;

    checkoutForm.hidden = false;
  } catch (error) {
    currentQuote = null;
    quoteResult.innerHTML =
      `<p class="error-message">${error.message}</p>`;
    checkoutForm.hidden = true;
  } finally {
    calculateButton.disabled = cart.size === 0;
    calculateButton.textContent = "Calculate my order";
  }
});

// Submit the order. The API runs COBOL again before deducting stock.
checkoutForm.addEventListener("submit", async event => {
  event.preventDefault();

  if (!currentQuote) {
    alert("Please calculate your order first.");
    return;
  }

  const customer = {
    name: document.getElementById("customer-name").value.trim(),
    email: document.getElementById("customer-email").value.trim()
  };

  const submitButton = checkoutForm.querySelector("button");
  submitButton.disabled = true;
  submitButton.textContent = "Placing order...";

  try {
    const response = await fetch(`${API}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer,
        items: getOrderItems()
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.message);

    orderResult.innerHTML = `
      <div class="success-message">
        <h3>Thank you, ${data.order.customer.name}!</h3>
        <p>Your order has been confirmed.</p>
        <p>Order reference: <strong>${data.order.orderId}</strong></p>
        <p>Total: <strong>${money(data.order.total)}</strong></p>
        <p>Calculation engine: ${data.order.calculationEngine}</p>
        <p><small>Demo checkout only — no real payment was collected.</small></p>
      </div>
    `;

    cart.clear();
    currentQuote = null;
    checkoutForm.hidden = true;
    checkoutForm.reset();
    renderCart();
    await loadProducts();

  } catch (error) {
    orderResult.innerHTML =
      `<p class="error-message">${error.message}</p>`;
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Place my order";
  }
});

async function loadProducts() {
  const response = await fetch(`${API}/products`);
  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error("Unable to load products.");
  }

  products = data.products;
  renderProducts();
}

async function initialize() {
  try {
    await loadProducts();
    renderCart();
  } catch (error) {
    grid.innerHTML = `<p class="error-message">${error.message}</p>`;
  }
}

initialize();
