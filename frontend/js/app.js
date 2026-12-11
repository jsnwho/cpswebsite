const API = "/api";

const cart = new Map();
let products = [];
let currentQuote = null;
let activePhotoIndex = 0;
let replacingPhotoIndex = null;
let personalizationDraft = null;

const grid = document.getElementById("product-grid");
const cartItems = document.getElementById("cart-items");
const cartCount = document.getElementById("cart-count");
const summaryCount = document.getElementById("summary-count");
const summaryTotal = document.getElementById("summary-total");
const calculateButton = document.getElementById("calculate-button");
const quoteResult = document.getElementById("quote-result");
const checkoutForm = document.getElementById("checkout-form");
const orderResult = document.getElementById("order-result");

const personalizer = document.getElementById("personalizer");
const formatOptions = document.getElementById("format-options");
const photoUpload = document.getElementById("photo-upload");
const replacePhoto = document.getElementById("replace-photo");
const photoList = document.getElementById("photo-list");
const uploadError = document.getElementById("upload-error");
const borderStyle = document.getElementById("border-style");
const copiesInput = document.getElementById("copies-per-photo");
const physicalCount = document.getElementById("physical-count");
const printPreview = document.getElementById("print-preview");
const personalizationSummary = document.getElementById("personalization-summary");

const money = amount =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP"
  }).format(amount);

function getDraftProduct() {
  return products.find(product => product.id === personalizationDraft.formatId);
}

function createDraft(formatId) {
  return {
    formatId: formatId || (products[0] && products[0].id),
    border: "classic-white",
    copiesPerPhoto: 1,
    photos: []
  };
}

function getPhysicalQuantity() {
  if (!personalizationDraft) return 0;
  return personalizationDraft.photos.length * personalizationDraft.copiesPerPhoto;
}

function getEstimatedSubtotal() {
  return Array.from(cart.values()).reduce((total, entry) => {
    if (entry.kind === "personalized") {
      const product = products.find(item => item.id === entry.productId);
      return total + (product ? product.price * entry.quantity : 0);
    }
    const product = products.find(item => item.id === entry.productId);
    return total + (product ? product.price * entry.quantity : 0);
  }, 0);
}

function invalidateQuote() {
  currentQuote = null;
  quoteResult.innerHTML = "";
  checkoutForm.hidden = true;
  orderResult.innerHTML = "";
  summaryTotal.textContent = cart.size
    ? `${money(getEstimatedSubtotal())} estimated`
    : "No items yet";
}

function renderProducts() {
  grid.innerHTML = products.map(product => {
    const directEntry = cart.get(`standard:${product.id}`);
    const quantity = directEntry ? directEntry.quantity : 0;
    const outOfStock = product.stock <= 0;

    return `
      <article class="product-card">
        <div class="product-art"><img src="${product.image}" alt="${product.name}"></div>
        <div class="product-info">
          <h3>${product.name}</h3>
          <p class="product-description">${product.description}</p>
          <p class="product-size">${product.size}</p>
          <p class="product-price">${money(product.price)} / ${product.unit}</p>
          <p class="stock-note">${outOfStock ? "Out of stock" : `${product.stock} available`}</p>
          <button type="button" class="add-button" data-add-id="${product.id}" ${outOfStock || quantity >= product.stock ? "disabled" : ""}>
            <span class="button-icon bag-icon" aria-hidden="true"></span>
            ${quantity > 0 ? `ADD ANOTHER · ${quantity} IN BAG` : "ADD TO CART"}
          </button>
        </div>
      </article>
    `;
  }).join("");
}

function renderCart() {
  const entries = Array.from(cart.entries());
  const count = entries.reduce((total, [, entry]) => total + entry.quantity, 0);

  cartCount.textContent = count;
  summaryCount.textContent = count;
  calculateButton.disabled = entries.length === 0;

  if (!entries.length) {
    cartItems.innerHTML = '<p class="empty-cart">Your bag is currently empty. Let\'s find something lovely.</p>';
  } else {
    cartItems.innerHTML = entries.map(([cartKey, entry], index) => {
      const product = products.find(item => item.id === entry.productId);
      const quotedItem = currentQuote ? currentQuote.items[index] : null;
      const subtotal = quotedItem ? quotedItem.subtotal : product.price * entry.quantity;

      if (entry.kind === "personalized") {
        const personalizations = entry.personalization;
        const detailText = personalizations.photos.map((photo, photoIndex) =>
          `<div>Photo ${photoIndex + 1}: ${photo.caption || "No caption"}${photo.date ? ` · ${photo.date}` : ""}</div>`
        ).join("");

        return `
          <div class="cart-row" data-cart-index="${index}">
            <div class="cart-product">
              <h3>${product.name} · Personalized</h3>
              <p>${personalizations.photos.length} unique photos · ${entry.quantity} physical prints</p>
              <div class="cart-personalization-details">${detailText}</div>
              <strong class="line-subtotal">${money(subtotal)}</strong>
            </div>
            <button type="button" class="remove-button" data-action="review-personalized" data-cart-key="${cartKey}">Review</button>
            <button type="button" class="remove-button" data-action="remove" data-cart-key="${cartKey}">Remove</button>
          </div>
        `;
      }

      return `
        <div class="cart-row" data-cart-index="${index}">
          <div class="cart-product">
            <h3>${product.name}</h3>
            <p>${money(product.price)} / ${product.unit}</p>
            <strong class="line-subtotal">${money(subtotal)}</strong>
          </div>
          <div class="quantity-control" aria-label="Quantity for ${product.name}">
            <button type="button" data-action="minus" data-cart-key="${cartKey}" aria-label="Decrease ${product.name} quantity">−</button>
            <input class="quantity-input" type="number" min="1" max="${product.stock}" step="1" value="${entry.quantity}" data-action="quantity" data-cart-key="${cartKey}" aria-label="Quantity for ${product.name}">
            <button type="button" data-action="plus" data-cart-key="${cartKey}" ${entry.quantity >= product.stock ? "disabled" : ""} aria-label="Increase ${product.name} quantity">+</button>
          </div>
          <button type="button" class="remove-button" data-action="remove" data-cart-key="${cartKey}" aria-label="Remove ${product.name}">Remove</button>
        </div>
      `;
    }).join("");
  }

  invalidateQuote();
}

function getOrderItems() {
  return Array.from(cart.values()).map(entry => {
    if (entry.kind === "personalized") {
      const personalization = entry.personalization;
      return {
        productId: entry.productId,
        quantity: entry.quantity,
        personalization: {
          formatId: personalization.formatId,
          border: personalization.border,
          copiesPerPhoto: personalization.copiesPerPhoto,
          photos: personalization.photos.map(photo => ({
            reference: photo.reference,
            caption: photo.caption || "",
            date: photo.date || "",
            message: photo.message || "",
            border: photo.border || personalization.border,
            zoom: Number(photo.zoom),
            positionX: Number(photo.positionX),
            positionY: Number(photo.positionY)
          }))
        }
      };
    }
    return { productId: entry.productId, quantity: entry.quantity };
  });
}

grid.addEventListener("click", event => {
  const button = event.target.closest("[data-add-id]");
  if (!button) return;
  const productId = button.dataset.addId;
  const product = products.find(item => item.id === productId);
  const cartKey = `standard:${productId}`;
  const entry = cart.get(cartKey) || { kind: "standard", productId, quantity: 0 };
  if (entry.quantity >= product.stock) return;
  entry.quantity += 1;
  cart.set(cartKey, entry);
  renderProducts();
  renderCart();
});

cartItems.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action, cartKey } = button.dataset;
  const entry = cart.get(cartKey);

  if (action === "remove") {
    cart.delete(cartKey);
  } else if (action === "review-personalized" && entry) {
    personalizationDraft = JSON.parse(JSON.stringify(entry.personalization));
    openPersonalizer();
  } else if (entry && action === "plus") {
    const product = products.find(item => item.id === entry.productId);
    if (entry.quantity < product.stock) entry.quantity += 1;
  } else if (entry && action === "minus") {
    entry.quantity -= 1;
    if (entry.quantity <= 0) cart.delete(cartKey);
  }
  renderCart();
  renderProducts();
});

cartItems.addEventListener("change", event => {
  const input = event.target.closest("input[data-action='quantity']");
  if (!input) return;
  const entry = cart.get(input.dataset.cartKey);
  if (!entry) return;
  const product = products.find(item => item.id === entry.productId);
  const quantity = Number(input.value);
  if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > product.stock) {
    input.value = entry.quantity;
    quoteResult.innerHTML = `<p class="error-message">${quantity > product.stock ? `Only ${product.stock} prints are available.` : "Quantity must be a positive whole number."}</p>`;
    return;
  }
  entry.quantity = quantity;
  renderCart();
  renderProducts();
});

calculateButton.addEventListener("click", async () => {
  calculateButton.disabled = true;
  calculateButton.textContent = "CALCULATING...";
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
    data.items.forEach((item, index) => {
      const subtotal = cartItems.querySelector(`[data-cart-index="${index}"] .line-subtotal`);
      if (subtotal) subtotal.textContent = money(item.subtotal);
    });
    quoteResult.innerHTML = `
      <p class="success-message">✓ Calculated by ${data.calculationEngine}</p>
      ${data.items.map(item => `
        <div class="summary-line"><span>${item.name} × ${item.quantity}</span><strong>${money(item.subtotal)}</strong></div>
      `).join("")}
      <p class="quote-total">Total: ${money(data.total)}</p>
    `;
    checkoutForm.hidden = false;
  } catch (error) {
    currentQuote = null;
    quoteResult.innerHTML = `<p class="error-message">${error.message}</p>`;
    checkoutForm.hidden = true;
  } finally {
    calculateButton.disabled = cart.size === 0;
    calculateButton.textContent = "CALCULATE ORDER";
  }
});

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
  submitButton.textContent = "PLACING PURCHASE...";
  try {
    const response = await fetch(`${API}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customer, items: getOrderItems() })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    orderResult.innerHTML = `
      <div class="success-message">
        <h3>Thank you, ${data.order.customer.name}!</h3>
        <p>Your purchase is confirmed.</p>
        <p>Order reference: <strong>${data.order.orderId}</strong></p>
        ${data.order.items.map(item => `<p>${item.name} × ${item.quantity}${item.personalization ? " personalized prints" : ""}</p>`).join("")}
        <p class="confirmation-total">Final total: <strong>${money(data.order.total)}</strong></p>
        <p>Calculated by ${data.order.calculationEngine}</p>
      </div>
    `;
    cart.clear();
    currentQuote = null;
    checkoutForm.hidden = true;
    checkoutForm.reset();
    renderCart();
    await loadProducts();
  } catch (error) {
    orderResult.innerHTML = `<p class="error-message">${error.message}</p>`;
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "PLACE PURCHASE";
  }
});

function renderFormats() {
  formatOptions.innerHTML = products.map(product => {
    const type = product.id === "square-instant" ? "square" : product.id === "mini-instant" ? "mini" : "wide";
    return `
      <button type="button" class="format-option ${personalizationDraft.formatId === product.id ? "selected" : ""}" data-format-id="${product.id}">
        <div class="format-example"><i class="${type}"></i></div>
        <strong>${product.name}</strong>
        <span>${product.size}</span>
        <span>${money(product.price)} / print</span>
      </button>
    `;
  }).join("");
}

function openPersonalizer() {
  if (!personalizationDraft) personalizationDraft = createDraft();
  personalizer.hidden = false;
  personalizationSummary.hidden = true;
  document.getElementById("personalizer-editor-actions").hidden = false;
  borderStyle.value = personalizationDraft.border;
  copiesInput.value = personalizationDraft.copiesPerPhoto;
  renderFormats();
  renderPhotoList();
  updatePreview();
  personalizer.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderPhotoList() {
  if (!personalizationDraft.photos.length) {
    photoList.innerHTML = '<p class="empty-cart">No photos uploaded yet.</p>';
    physicalCount.textContent = "0 unique photos · 0 physical prints";
    return;
  }

  photoList.innerHTML = personalizationDraft.photos.map((photo, index) => `
    <div class="photo-editor" data-photo-index="${index}">
      <img class="photo-editor-thumbnail" src="${photo.previewUrl}" alt="Uploaded photo ${index + 1}">
      <div class="photo-editor-fields">
        <input type="text" maxlength="40" data-field="caption" value="${escapeHtml(photo.caption)}" placeholder="Caption (40 chars)">
        <input type="text" maxlength="20" data-field="date" value="${escapeHtml(photo.date)}" placeholder="Date">
        <input type="text" maxlength="80" data-field="message" value="${escapeHtml(photo.message)}" placeholder="Name or special message">
        <div class="crop-controls">
          <label>Zoom</label><input type="range" min="1" max="3" step="0.1" data-field="zoom" value="${photo.zoom}">
          <label>Horizontal</label><input type="range" min="0" max="100" step="1" data-field="positionX" value="${photo.positionX}">
          <label>Vertical</label><input type="range" min="0" max="100" step="1" data-field="positionY" value="${photo.positionY}">
        </div>
      </div>
      <div class="photo-editor-actions">
        <button type="button" data-action="select-photo">Preview this photo</button>
        <button type="button" data-action="replace-photo">Replace</button>
        <button type="button" data-action="remove-photo">Remove</button>
      </div>
    </div>
  `).join("");

  physicalCount.textContent =
    `${personalizationDraft.photos.length} unique photo${personalizationDraft.photos.length === 1 ? "" : "s"} · ${getPhysicalQuantity()} physical print${getPhysicalQuantity() === 1 ? "" : "s"}`;
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function updatePreview() {
  if (!personalizationDraft) return;
  const product = getDraftProduct();
  if (!product) return;
  const photo = personalizationDraft.photos[activePhotoIndex] || personalizationDraft.photos[0];
  const format = personalizationDraft.formatId === "square-instant"
    ? "square"
    : personalizationDraft.formatId === "mini-instant"
      ? "mini"
      : "wide";
  const border = photo ? (photo.border || personalizationDraft.border) : personalizationDraft.border;
  const borderClass = border === "minimal-border"
    ? "minimal-border"
    : border === "full-photo"
      ? "full-photo"
      : "";
  const caption = photo
    ? [photo.caption, photo.date, photo.message].filter(Boolean).join("  ·  ")
    : "Your photo preview";

  printPreview.innerHTML = `
    <div class="print-preview-frame ${format} ${borderClass}">
      <div class="preview-image-wrap">
        ${photo
          ? `<img src="${photo.previewUrl}" alt="Personalized print preview" style="transform:scale(${photo.zoom});object-position:${photo.positionX}% ${photo.positionY}%">`
          : `<div style="display:grid;place-items:center;height:100%;color:#777466">Upload a photo</div>`}
      </div>
      <div class="preview-caption">${escapeHtml(caption)}</div>
    </div>
  `;
  if (!personalizationDraft.photos.length) {
    physicalCount.textContent = "0 unique photos · 0 physical prints";
  }
}

document.getElementById("open-personalizer").addEventListener("click", () => {
  if (!personalizationDraft) personalizationDraft = createDraft();
  openPersonalizer();
});

document.getElementById("close-personalizer").addEventListener("click", () => {
  personalizer.hidden = true;
});

formatOptions.addEventListener("click", event => {
  const button = event.target.closest("[data-format-id]");
  if (!button) return;
  personalizationDraft.formatId = button.dataset.formatId;
  renderFormats();
  updatePreview();
});

photoUpload.addEventListener("change", async event => {
  const files = Array.from(event.target.files || []);
  event.target.value = "";
  uploadError.textContent = "";
  if (!files.length) return;
  if (personalizationDraft.photos.length + files.length > 10) {
    uploadError.textContent = "You can upload a maximum of 10 photos.";
    return;
  }

  for (const file of files) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      uploadError.textContent = `${file.name} is not a supported JPG, PNG, or WebP image.`;
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      uploadError.textContent = `${file.name} is larger than 10 MB.`;
      return;
    }
  }

  const formData = new FormData();
  files.forEach(file => formData.append("photos", file));
  try {
    const response = await fetch(`${API}/personalizations/upload`, { method: "POST", body: formData });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    data.photos.forEach((uploaded, index) => {
      personalizationDraft.photos.push({
        reference: uploaded.reference,
        previewUrl: URL.createObjectURL(files[index]),
        caption: "",
        date: "",
        message: "",
        border: personalizationDraft.border,
        zoom: 1,
        positionX: 50,
        positionY: 50
      });
    });
    renderPhotoList();
    updatePreview();
  } catch (error) {
    uploadError.textContent = error.message;
  }
});

replacePhoto.addEventListener("change", async event => {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file || replacingPhotoIndex === null) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    uploadError.textContent = `${file.name} is not a supported JPG, PNG, or WebP image.`;
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    uploadError.textContent = `${file.name} is larger than 10 MB.`;
    return;
  }

  const formData = new FormData();
  formData.append("photos", file);
  try {
    const response = await fetch(`${API}/personalizations/upload`, { method: "POST", body: formData });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    const photo = personalizationDraft.photos[replacingPhotoIndex];
    URL.revokeObjectURL(photo.previewUrl);
    photo.reference = data.photos[0].reference;
    photo.previewUrl = URL.createObjectURL(file);
    renderPhotoList();
    updatePreview();
  } catch (error) {
    uploadError.textContent = error.message;
  } finally {
    replacingPhotoIndex = null;
  }
});

photoList.addEventListener("click", event => {
  const editor = event.target.closest("[data-photo-index]");
  if (!editor) return;
  const index = Number(editor.dataset.photoIndex);
  if (event.target.closest('[data-action="remove-photo"]')) {
    URL.revokeObjectURL(personalizationDraft.photos[index].previewUrl);
    personalizationDraft.photos.splice(index, 1);
    activePhotoIndex = Math.min(activePhotoIndex, Math.max(0, personalizationDraft.photos.length - 1));
  } else if (event.target.closest('[data-action="replace-photo"]')) {
    replacingPhotoIndex = index;
    replacePhoto.click();
  } else if (event.target.closest('[data-action="select-photo"]')) {
    activePhotoIndex = index;
  }
  renderPhotoList();
  updatePreview();
});

photoList.addEventListener("input", event => {
  const editor = event.target.closest("[data-photo-index]");
  if (!editor) return;
  const index = Number(editor.dataset.photoIndex);
  const photo = personalizationDraft.photos[index];
  const field = event.target.dataset.field;
  if (!field) return;
  photo[field] = field === "caption" || field === "date" || field === "message"
    ? event.target.value
    : Number(event.target.value);
  activePhotoIndex = index;
  updatePreview();
});

borderStyle.addEventListener("change", event => {
  personalizationDraft.border = event.target.value;
  personalizationDraft.photos.forEach(photo => { photo.border = event.target.value; });
  updatePreview();
});

copiesInput.addEventListener("change", event => {
  const quantity = Number(event.target.value);
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    event.target.value = personalizationDraft.copiesPerPhoto;
    uploadError.textContent = "Copies per photo must be a positive whole number.";
    return;
  }
  personalizationDraft.copiesPerPhoto = quantity;
  renderPhotoList();
  updatePreview();
});

document.getElementById("copies-minus").addEventListener("click", () => {
  personalizationDraft.copiesPerPhoto = Math.max(1, personalizationDraft.copiesPerPhoto - 1);
  copiesInput.value = personalizationDraft.copiesPerPhoto;
  renderPhotoList();
});

document.getElementById("copies-plus").addEventListener("click", () => {
  personalizationDraft.copiesPerPhoto = Math.min(100, personalizationDraft.copiesPerPhoto + 1);
  copiesInput.value = personalizationDraft.copiesPerPhoto;
  renderPhotoList();
});

document.getElementById("review-personalization").addEventListener("click", () => {
  if (!personalizationDraft.photos.length) {
    uploadError.textContent = "Upload at least one photo before reviewing.";
    return;
  }
  if (!personalizationDraft.formatId) return;
  const product = getDraftProduct();
  const photosText = personalizationDraft.photos.map((photo, index) =>
    `<div>Photo ${index + 1}: ${escapeHtml(photo.caption || "No caption")}${photo.date ? ` · ${escapeHtml(photo.date)}` : ""}</div>`
  ).join("");
  const physicalQuantity = getPhysicalQuantity();
  personalizationSummary.innerHTML = `
    <p class="eyebrow">PERSONALIZATION SUMMARY</p>
    <div class="personalization-summary-grid">
      <div><strong>Format</strong><br>${product.name} · ${product.size}</div>
      <div><strong>Unique photos</strong><br>${personalizationDraft.photos.length}</div>
      <div><strong>Copies per photo</strong><br>${personalizationDraft.copiesPerPhoto}</div>
      <div><strong>Physical prints</strong><br>${physicalQuantity}</div>
      <div><strong>Border style</strong><br>${borderStyle.options[borderStyle.selectedIndex].text}</div>
      <div><strong>Unit price</strong><br>${money(product.price)}</div>
    </div>
    <div class="cart-personalization">${photosText}</div>
    <p><strong>Subtotal:</strong> ${money(product.price * physicalQuantity)}</p>
    <div class="personalization-summary-actions">
      <button type="button" class="secondary-button" id="edit-personalization">Edit Personalization</button>
      <button type="button" class="primary-button" id="add-personalized-to-bag">Add to Shopping Bag</button>
    </div>
  `;
  personalizationSummary.hidden = false;
  document.getElementById("personalizer-editor-actions").hidden = true;
  personalizationSummary.scrollIntoView({ behavior: "smooth", block: "center" });
});

personalizationSummary.addEventListener("click", event => {
  if (event.target.closest("#edit-personalization")) {
    personalizationSummary.hidden = true;
    document.getElementById("personalizer-editor-actions").hidden = false;
  }
  if (event.target.closest("#add-personalized-to-bag")) {
    const product = getDraftProduct();
    const quantity = getPhysicalQuantity();
    if (!quantity) return;
    const cartKey = `personalized:${crypto.randomUUID()}`;
    cart.set(cartKey, {
      kind: "personalized",
      productId: product.id,
      quantity,
      personalization: JSON.parse(JSON.stringify(personalizationDraft))
    });
    personalizationDraft = createDraft();
    personalizationSummary.hidden = true;
    document.getElementById("personalizer-editor-actions").hidden = false;
    personalizer.hidden = true;
    renderCart();
    renderProducts();
  }
});

async function loadProducts() {
  const response = await fetch(`${API}/products`);
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error("Unable to load products.");
  products = data.products;
  renderProducts();
  if (!personalizationDraft) personalizationDraft = createDraft();
  renderFormats();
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
