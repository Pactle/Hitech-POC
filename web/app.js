const TRAILER_CAPACITY_12M = {
  63: 900,
  75: 800,
  90: 700,
  110: 500,
  125: 330,
  140: 280,
  160: 200,
  180: 150,
  200: 130,
  225: 100,
  250: 81,
  280: 64,
  315: 48,
  355: 40,
  400: 35,
  450: 18,
  500: 20,
  560: 16,
  630: 12,
  710: 9,
  800: 9,
  900: 6,
  1000: 5,
  1200: 4,
};

const TRUCK_CAPACITY_6M = {
  20: 60,
  25: 60,
  40: 16,
  50: 16,
  63: 1200,
  75: 1000,
  90: 700,
  110: 500,
  125: 380,
  140: 315,
  160: 230,
  180: 160,
  200: 135,
  225: 115,
  250: 85,
  280: 75,
  315: 45,
  355: 35,
  400: 25,
  450: 18,
  500: 16,
  560: 16,
  630: 12,
  710: 9,
  800: 5,
  900: 5,
  1000: 4,
  1200: 2,
};

const TRANSPORT_MODES = {
  trailer: {
    label: "Trailer",
    pipeLengthMtr: 12,
    capacity: TRAILER_CAPACITY_12M,
  },
  truck: {
    label: "Truck",
    pipeLengthMtr: 6,
    capacity: TRUCK_CAPACITY_6M,
  },
};

const PN_TO_NESTING = {
  PN4: "1_down",
  PN6: "1_down",
  PN8: "1_down",
  PN10: "1_down",
  "PN12.5": "2_down",
  PN16: "2_down",
  PN20: "2_down",
};

const PN_MAX_DN = {
  PN4: 1200,
  PN6: 1200,
  PN8: 1200,
  PN10: 1200,
  "PN12.5": 1200,
  PN16: 1000,
  PN20: 900,
};

const ONE_DOWN_CHAINS = [
  [1200, 900, 710, 560, 450, 355, 280, 225, 180, 140, 110],
  [1000, 800, 630, 500, 400, 315, 250, 200, 160, 125, 90],
];

const TWO_DOWN_CHAINS = [
  [1200, 800, 560, 400, 280, 200, 140, 90],
  [1000, 710, 500, 355, 250, 180, 125],
  [900, 630, 450, 315, 225, 160, 110],
];

const SAMPLE_ORDERS = [
  ["PE100 PN6 DN90", "6", "Rmt", 13834],
  ["PE100 PN6 DN110", "6", "Rmt", 68888],
  ["PE100 PN6 DN125", "6", "Rmt", 15530],
  ["PE100 PN6 DN140", "6", "Rmt", 24955],
  ["PE100 PN6 DN160", "6", "Rmt", 18292],
  ["PE100 PN6 DN180", "6", "Rmt", 15816],
  ["PE100 PN6 DN200", "6", "Rmt", 8719],
  ["PE100 PN6 DN225", "6", "Rmt", 10631],
  ["PE100 PN6 DN250", "6", "Rmt", 9983],
  ["PE100 PN6 DN280", "6", "Rmt", 10231],
  ["PE100 PN6 DN315", "6", "Rmt", 5816],
  ["PE100 PN6 DN355", "6", "Rmt", 7987],
  ["PE100 PN6 DN400", "6", "Rmt", 13712],
  ["PE100 PN6 DN450", "6", "Rmt", 7137],
  ["PE100 PN6 DN500", "6", "Rmt", 4057],
  ["PE100 PN6 DN560", "6", "Rmt", 525],
  ["PE100 PN6 DN630", "6", "Rmt", 1158],
  ["PE100 PN6 DN710", "6", "Rmt", 1578],
  ["PE100 PN6 DN800", "6", "Rmt", 834],
  ["PE100 PN6 DN900", "6", "Rmt", 2242],
  ["PE100 PN6 DN1000", "6", "Rmt", 1943],
];

const familyClasses = ["family-red", "family-green", "family-blue"];

const ordersBody = document.querySelector("#ordersBody");
const auditBody = document.querySelector("#auditBody");
const orderForm = document.querySelector("#orderForm");
const message = document.querySelector("#message");
const rawFraction = document.querySelector("#rawFraction");
const totalLoads = document.querySelector("#totalLoads");
const loadTypeLabel = document.querySelector("#loadTypeLabel");
const qtyTotal = document.querySelector("#qtyTotal");
const transportMode = document.querySelector("#transportMode");
const rounding = document.querySelector("#rounding");
const resultNote = document.querySelector("#resultNote");

function normalizePn(rawPn) {
  const value = String(rawPn || "").trim().toUpperCase().replaceAll(" ", "");
  const rawNumber = value.startsWith("PN") ? value.slice(2) : value;
  const number = Number(rawNumber);

  if (!Number.isFinite(number)) {
    throw new Error(`Bad PN: ${rawPn}`);
  }

  return Number.isInteger(number) ? `PN${number}` : `PN${number}`;
}

function parseOrder(row) {
  const quantityMtr = Number(row.quantity_mtr);
  let pn = row.pn ? normalizePn(row.pn) : "";
  let dn = null;

  const match = String(row.description || "").match(/PN\s*(12\.5|\d+(?:\.\d+)?)\s+DN\s*(\d+)/i);
  if (match) {
    pn = normalizePn(match[1]);
    dn = Number(match[2]);
  } else {
    const dnMatch = String(row.description || "").match(/DN\s*(\d+)/i);
    if (dnMatch) dn = Number(dnMatch[1]);
  }

  if (!pn || !PN_TO_NESTING[pn]) throw new Error(`Unsupported PN in: ${row.description}`);
  if (!Number.isFinite(dn)) throw new Error(`Missing DN in: ${row.description}`);
  if (!Number.isFinite(quantityMtr) || quantityMtr < 0) throw new Error(`Bad quantity for DN${dn}`);
  if (dn > PN_MAX_DN[pn]) throw new Error(`DN${dn} is not allowed for ${pn}`);

  return { pn, dn, quantityMtr };
}

function metersToPipePieces(quantityMtr, pipeLengthMtr, roundingMode) {
  const exact = quantityMtr / pipeLengthMtr;
  if (roundingMode === "ceil") return Math.ceil(exact);
  if (roundingMode === "nearest") return Math.floor(exact + 0.5);
  if (roundingMode === "exact_fraction") return exact;
  throw new Error("Bad rounding mode");
}

function getChainsForPn(pn) {
  const chains = PN_TO_NESTING[pn] === "1_down" ? ONE_DOWN_CHAINS : TWO_DOWN_CHAINS;
  return chains.map((chain) => chain.filter((dn) => dn <= PN_MAX_DN[pn]));
}

function calculateLoads(orders, modeKey, roundingMode) {
  const mode = TRANSPORT_MODES[modeKey];
  const grouped = new Map();

  orders.forEach((row) => {
    const parsed = parseOrder(row);
    const capacity = mode.capacity[parsed.dn];
    if (!capacity) throw new Error(`${mode.label} capacity missing for DN${parsed.dn}`);

    const key = `${parsed.pn}|${parsed.dn}`;
    const pieces = metersToPipePieces(parsed.quantityMtr, mode.pipeLengthMtr, roundingMode);
    grouped.set(key, (grouped.get(key) || 0) + pieces);
  });

  const auditRows = [];
  let rawLoadFraction = 0;
  const pns = [...new Set([...grouped.keys()].map((key) => key.split("|")[0]))].sort();

  pns.forEach((pn) => {
    const assignedDns = new Set();
    getChainsForPn(pn).forEach((chain, chainIndex) => {
      let previousQty = 0;

      chain.forEach((dn) => {
        assignedDns.add(dn);
        const qty = grouped.get(`${pn}|${dn}`) || 0;
        if (qty <= 0 && previousQty <= 0) return;

        const nestedQty = Math.min(qty, previousQty);
        const outerQty = qty - nestedQty;
        const capacity = mode.capacity[dn];
        const loadFraction = outerQty > 0 ? outerQty / capacity : 0;
        rawLoadFraction += loadFraction;

        auditRows.push({
          pn,
          nesting: PN_TO_NESTING[pn],
          chain: chainIndex + 1,
          dn,
          inputPipePieces: qty,
          nestedQty,
          outerQty,
          capacity,
          loadFraction,
        });

        previousQty = qty;
      });
    });

    [...grouped.keys()]
      .filter((key) => key.startsWith(`${pn}|`))
      .map((key) => Number(key.split("|")[1]))
      .filter((dn) => !assignedDns.has(dn))
      .sort((a, b) => b - a)
      .forEach((dn) => {
        const qty = grouped.get(`${pn}|${dn}`);
        const capacity = mode.capacity[dn];
        const loadFraction = qty / capacity;
        rawLoadFraction += loadFraction;
        auditRows.push({
          pn,
          nesting: "standalone",
          chain: "-",
          dn,
          inputPipePieces: qty,
          nestedQty: 0,
          outerQty: qty,
          capacity,
          loadFraction,
        });
      });
  });

  return {
    mode,
    rawLoadFraction,
    totalLoads: Math.ceil(rawLoadFraction),
    auditRows,
  };
}

function formatNumber(value, digits = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "0";
  return number.toLocaleString("en-IN", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function addOrderRow(order = {}, options = {}) {
  const row = document.createElement("tr");
  const usePlaceholders = options.placeholders === true;
  row.innerHTML = `
    <td class="serial"></td>
    <td><input class="description-input" value="${escapeHtml(order.description || "")}" placeholder="${usePlaceholders ? "PE100 PN6 DN90" : ""}"></td>
    <td><input class="pn-input" value="${escapeHtml(order.pn || "")}" placeholder="${usePlaceholders ? "6" : ""}"></td>
    <td><input class="uom-input" value="${escapeHtml(order.uom || "")}" placeholder="${usePlaceholders ? "Rmt" : ""}"></td>
    <td><input class="quantity-input" type="number" min="0" step="0.01" value="${order.quantity_mtr ?? ""}"></td>
    <td><button class="delete-row" type="button" title="Delete row">X</button></td>
  `;

  row.querySelector(".delete-row").addEventListener("click", () => {
    row.remove();
    if (!ordersBody.children.length) addOrderRow();
    renumberRows();
    updateQtyTotal();
  });

  row.querySelectorAll("input").forEach((input) => {
    input.addEventListener("input", updateQtyTotal);
    input.addEventListener("paste", handlePaste);
  });

  ordersBody.appendChild(row);
  renumberRows();
  updateQtyTotal();
}

function renumberRows() {
  [...ordersBody.querySelectorAll("tr")].forEach((row, index) => {
    row.querySelector(".serial").textContent = index + 1;
  });
}

function collectOrders() {
  return [...ordersBody.querySelectorAll("tr")]
    .map((row) => ({
      description: row.querySelector(".description-input").value.trim(),
      pn: row.querySelector(".pn-input").value.trim(),
      uom: row.querySelector(".uom-input").value.trim(),
      quantity_mtr: Number(row.querySelector(".quantity-input").value),
    }))
    .filter((order) => order.description || order.quantity_mtr);
}

function updateQtyTotal() {
  const total = collectOrders().reduce((sum, order) => sum + (Number(order.quantity_mtr) || 0), 0);
  qtyTotal.textContent = formatNumber(total);
}

function loadSampleOrders() {
  ordersBody.replaceChildren();
  SAMPLE_ORDERS.forEach(([description, pn, uom, quantity_mtr]) => {
    addOrderRow({ description, pn, uom, quantity_mtr }, { placeholders: true });
  });
  calculateAndRender();
}

function handlePaste(event) {
  const text = event.clipboardData?.getData("text/plain") || "";
  if (!text.includes("\t") && !text.includes("\n")) return;

  event.preventDefault();
  const rows = text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split("\t").map((cell) => cell.trim()))
    .filter((cells) => cells.length >= 4);

  if (!rows.length) return;

  ordersBody.replaceChildren();
  rows.forEach((cells) => {
    const offset = Number(cells[0]) ? 1 : 0;
    addOrderRow({
      description: cells[offset] || "",
      pn: cells[offset + 1] || "",
      uom: cells[offset + 2] || "Rmt",
      quantity_mtr: Number(String(cells[offset + 3] || "").replaceAll(",", "")) || "",
    });
  });
}

function renderChains(containerId, chains) {
  const container = document.querySelector(containerId);
  container.replaceChildren();

  chains.forEach((chain, index) => {
    const row = document.createElement("div");
    row.className = "chain-row";
    row.innerHTML = `<span class="chain-label">Family ${index + 1}</span>`;

    chain.forEach((dn, dnIndex) => {
      const pipe = document.createElement("span");
      pipe.className = `pipe-pill ${familyClasses[index]}`;
      pipe.textContent = dn;
      row.appendChild(pipe);

      if (dnIndex < chain.length - 1) {
        const arrow = document.createElement("span");
        arrow.className = "chain-arrow";
        arrow.textContent = ">";
        row.appendChild(arrow);
      }
    });

    container.appendChild(row);
  });
}

function renderAudit(result) {
  auditBody.replaceChildren();

  result.auditRows.forEach((item) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${item.pn}</td>
      <td>${item.nesting}</td>
      <td>${item.chain}</td>
      <td>${item.dn}</td>
      <td>${formatNumber(item.inputPipePieces, 2)}</td>
      <td>${formatNumber(item.nestedQty, 2)}</td>
      <td>${formatNumber(item.outerQty, 2)}</td>
      <td>${formatNumber(item.capacity)}</td>
      <td>${formatNumber(item.loadFraction, 4)}</td>
    `;
    auditBody.appendChild(row);
  });

  loadTypeLabel.textContent = result.mode.label;
  rawFraction.textContent = formatNumber(result.rawLoadFraction, 2);
  totalLoads.textContent = formatNumber(result.totalLoads);
  resultNote.textContent = `${result.mode.label} mode uses ${result.mode.pipeLengthMtr}-meter pipe pieces. Only leftover outer pipes consume load capacity.`;
}

function renderCapacityTable(containerId, capacity, pipeLengthMtr) {
  const rows = Object.entries(capacity)
    .map(([dn, pieces]) => ({
      dn: Number(dn),
      pieces,
      meters: Number(pieces) * pipeLengthMtr,
    }))
    .sort((a, b) => a.dn - b.dn);

  const table = document.createElement("table");
  table.innerHTML = `
    <thead>
      <tr>
        <th>Pipe Diameter</th>
        <th>Qty in Pipe</th>
        <th>Qty in Mtrs</th>
      </tr>
    </thead>
    <tbody>
      ${rows
        .map(
          (row) => `
            <tr>
              <td>${row.dn}</td>
              <td>${formatNumber(row.pieces)}</td>
              <td>${formatNumber(row.meters)}</td>
            </tr>
          `,
        )
        .join("")}
    </tbody>
  `;

  const container = document.querySelector(containerId);
  container.replaceChildren(table);
}

function calculateAndRender() {
  try {
    const result = calculateLoads(collectOrders(), transportMode.value, rounding.value);
    renderAudit(result);
    message.textContent = "Calculated.";
  } catch (error) {
    auditBody.replaceChildren();
    rawFraction.textContent = "0.00";
    totalLoads.textContent = "0";
    message.textContent = error.message;
  }
}

function init() {
  renderChains("#oneDownVisual", ONE_DOWN_CHAINS);
  renderChains("#twoDownVisual", TWO_DOWN_CHAINS);
  renderCapacityTable("#truckCapacity", TRUCK_CAPACITY_6M, 6);
  renderCapacityTable("#trailerCapacity", TRAILER_CAPACITY_12M, 12);
  loadSampleOrders();
}

document.querySelector("#addRowBtn").addEventListener("click", () => addOrderRow());
document.querySelector("#sampleBtn").addEventListener("click", loadSampleOrders);
document.querySelector("#clearBtn").addEventListener("click", () => {
  ordersBody.replaceChildren();
  addOrderRow();
  calculateAndRender();
});

orderForm.addEventListener("submit", (event) => {
  event.preventDefault();
  calculateAndRender();
});

transportMode.addEventListener("change", calculateAndRender);
rounding.addEventListener("change", calculateAndRender);

init();



