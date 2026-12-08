const express = require("express");
const router = express.Router();
const { calculateOrder } = require("../services/cobolService");

const products = [
  {
    id: "instax-30",
    name: "Instax Prints",
    category: "PHOTO PRINTS",
    description: "Your favorite memories, printed with a classic instant-film look.",
    price: 98,
    stock: 20,
    unit: "set of 30"
  },
  {
    id: "acrylic-keychain",
    name: "Acrylic Keychain",
    category: "PERSONALIZED GIFTS",
    description: "A little keepsake you can bring everywhere.",
    price: 49,
    stock: 30,
    unit: "piece"
  },
  {
    id: "photostrips",
    name: "Photostrips",
    category: "PHOTO PRINTS",
    description: "Tiny photo strips filled with big memories.",
    price: 35,
    stock: 25,
    unit: "set"
  },
  {
    id: "photo-tiles",
    name: "Photo Tiles",
    category: "WALL DECOR",
    description: "Turn your favorite photographs into wall-worthy memories.",
    price: 120,
    stock: 15,
    unit: "piece"
  }
];

let orderCounter = 1001;
const orders = [];

function prepareItems(requestItems) {
  if (!Array.isArray(requestItems) ||
      requestItems.length === 0 ||
      requestItems.length > 10) {
    throw new Error("Please select between 1 and 10 products.");
  }

  const combined = new Map();

  for (const item of requestItems) {
    const product = products.find(p => p.id === item.productId);

    if (!product) {
      throw new Error("Invalid product selected.");
    }

    if (!Number.isSafeInteger(item.quantity) ||
        item.quantity <= 0) {
      throw new Error("Quantity must be a positive whole number.");
    }

    combined.set(
      product.id,
      (combined.get(product.id) || 0) + item.quantity
    );
  }

  return Array.from(combined, ([id, quantity]) => {
    const product = products.find(p => p.id === id);
    return { ...product, quantity };
  });
}

function getPublicProducts() {
  return products.map(({ id, name, category, description, price, stock, unit }) => ({
    id, name, category, description, price, stock, unit
  }));
}

// GET /api/products
router.get("/products", (req, res) => {
  res.json({
    success: true,
    products: getPublicProducts()
  });
});

// POST /api/orders/calculate
router.post("/orders/calculate", async (req, res) => {
  try {
    const items = prepareItems(req.body.items);

    const result = await calculateOrder(items);

    const summary = items.map((item, index) => ({
      productId: item.id,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      subtotal: result.items[index].subtotal
    }));

    res.json({
      success: true,
      calculationEngine: "GnuCOBOL",
      items: summary,
      total: result.total,
      currency: "PHP"
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// POST /api/orders
router.post("/orders", async (req, res) => {
  try {
    const customer = req.body.customer || {};
    const name = String(customer.name || "").trim();
    const email = String(customer.email || "").trim();

    if (!name || name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid customer name."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address."
      });
    }

    const items = prepareItems(req.body.items);

    // Check and calculate through COBOL before changing inventory.
    const result = await calculateOrder(items);

    // Update stock only after successful COBOL validation.
    for (const item of items) {
      const product = products.find(p => p.id === item.id);
      product.stock -= item.quantity;
    }

    const order = {
      orderId: `CP-${orderCounter++}`,
      customer: { name, email },
      items: items.map((item, index) => ({
        productId: item.id,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        subtotal: result.items[index].subtotal
      })),
      total: result.total,
      status: "Confirmed",
      calculationEngine: "GnuCOBOL",
      createdAt: new Date().toISOString()
    };

    orders.push(order);

    res.status(201).json({
      success: true,
      message: "Your order has been placed successfully!",
      order
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// GET /api/orders (demo order history)
router.get("/orders", (req, res) => {
  res.json({ success: true, orders });
});

module.exports = router;
