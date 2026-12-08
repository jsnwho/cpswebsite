const { spawn } = require("child_process");
const path = require("path");

const executable = path.resolve(
  __dirname,
  "../../cobol/order-calculator"
);

function calculateOrder(items) {
  return new Promise((resolve, reject) => {
    const inputLines = [String(items.length)];

    for (const item of items) {
      inputLines.push(
        Number(item.price).toFixed(2),
        String(item.quantity),
        String(item.stock)
      );
    }

    const child = spawn(executable);
    let stdout = "";
    let stderr = "";
    let settled = false;

    function fail(error) {
      if (settled) return;
      settled = true;
      reject(error);
    }

    child.stdout.on("data", data => {
      stdout += data.toString();
    });

    child.stderr.on("data", data => {
      stderr += data.toString();
    });

    child.on("error", error => {
      fail(new Error(`COBOL execution failed: ${error.message}`));
    });

    child.on("close", code => {
      if (settled) return;

      const lines = stdout
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);

      const errorLine = lines.find(line =>
        line.startsWith("ERROR|")
      );

      if (errorLine) {
        return fail(new Error(errorLine.split("|")[1]));
      }

      if (code !== 0) {
        return fail(new Error(stderr || "COBOL process failed"));
      }

      const itemResults = lines
        .filter(line => line.startsWith("ITEM|"))
        .map(line => {
          const [, index, amount] = line.split("|");
          return {
            index: Number(index),
            subtotal: Number(amount.replace(/,/g, "").trim())
          };
        });

      const totalLine = lines.find(line =>
        line.startsWith("TOTAL|")
      );

      const success = lines.includes("STATUS|SUCCESS");

      if (!success || !totalLine ||
          itemResults.length !== items.length) {
        return fail(new Error("Invalid COBOL response"));
      }

      const total = Number(
        totalLine.split("|")[1].replace(/,/g, "").trim()
      );

      if (!Number.isFinite(total) ||
          itemResults.some(item => !Number.isFinite(item.subtotal))) {
        return fail(new Error("Invalid numeric COBOL result"));
      }

      settled = true;
      resolve({ items: itemResults, total });
    });

    child.stdin.on("error", error => {
      fail(new Error(`COBOL input failed: ${error.message}`));
    });

    child.stdin.end(inputLines.join("\n") + "\n");
  });
}

module.exports = { calculateOrder };
