const express = require("express");
const path = require("path");
const orderRoutes = require("./routes/orders");
const personalizationRoutes = require("./routes/personalizations");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    application: "Printastic",
    status: "Running"
  });
});

app.use("/api", orderRoutes);
app.use("/api", personalizationRoutes);

// Serve the customer-facing storefront.
app.use(express.static(path.join(__dirname, "../frontend")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("-----------------------------------");
  console.log(" PRINTASTIC");
  console.log(` API: http://localhost:${PORT}`);
  console.log(" COBOL: GnuCOBOL calculation engine");
  console.log("-----------------------------------");
});
