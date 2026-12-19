const DB_NAME = "EWasteInventoryDB";
const STORE_NAME = "equipment";

let database;

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, {
          keyPath: "id",
          autoIncrement: true
        });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getAllRecords() {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).getAll();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function saveRecord(record) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const request = transaction.objectStore(STORE_NAME).add(record);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function deleteRecord(id) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const request = transaction.objectStore(STORE_NAME).delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

async function displayRecords() {
  const records = await getAllRecords();
  const container = document.getElementById("records");

  document.getElementById("recordCount").textContent =
    `${records.length} records saved`;

  if (records.length === 0) {
    container.textContent = "No equipment records added yet.";
    return;
  }

  container.innerHTML = records.map(record => `
    <div class="record">
      <h3>${escapeHTML(record.category)}</h3>
      <p><b>Manufacturer:</b> ${escapeHTML(record.manufacturer)}</p>
      <p><b>Model:</b> ${escapeHTML(record.model)}</p>
      <p><b>Serial:</b> ${escapeHTML(record.serial)}</p>
      <p><b>Condition:</b> ${escapeHTML(record.condition)}</p>
      <p><b>Working status:</b> ${escapeHTML(record.working)}</p>
      <p><b>Location:</b> ${escapeHTML(record.location)}</p>
      <p><b>Remarks:</b> ${escapeHTML(record.remarks)}</p>
      <p><b>Recorded:</b> ${escapeHTML(record.date)}</p>
      <button class="delete-button" data-id="${record.id}">
        Delete record
      </button>
    </div>
  `).join("");

  container.querySelectorAll(".delete-button").forEach(button => {
    button.addEventListener("click", async () => {
      const id = Number(button.dataset.id);

      if (confirm("Delete this inventory record?")) {
        await deleteRecord(id);
        await displayRecords();
      }
    });
  });
}

document.getElementById("inventoryForm").addEventListener("submit", async event => {
  event.preventDefault();

  const record = {
    category: document.getElementById("category").value,
    manufacturer: document.getElementById("manufacturer").value.trim(),
    model: document.getElementById("model").value.trim(),
    serial: document.getElementById("serial").value.trim(),
    condition: document.getElementById("condition").value,
    working: document.getElementById("working").value,
    location: document.getElementById("location").value.trim(),
    remarks: document.getElementById("remarks").value.trim(),
    date: new Date().toISOString()
  };

  try {
    await saveRecord(record);
    event.target.reset();
    await displayRecords();
    alert("Equipment record saved on this device.");
  } catch (error) {
    alert("Could not save record: " + error.message);
  }
});

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.getElementById("csvButton").addEventListener("click", async () => {
  const records = await getAllRecords();

  if (records.length === 0) {
    alert("There are no records to export.");
    return;
  }

  const columns = [
    "id", "category", "manufacturer", "model", "serial",
    "condition", "working", "location", "remarks", "date"
  ];

  const quote = value =>
    '"' + String(value ?? "").replace(/"/g, '""') + '"';

  const csv = [
    columns.join(","),
    ...records.map(record =>
      columns.map(column => quote(record[column])).join(",")
    )
  ].join("\r\n");

  downloadFile(
    "\uFEFF" + csv,
    "ewaste_inventory.csv",
    "text/csv;charset=utf-8"
  );
});

document.getElementById("jsonButton").addEventListener("click", async () => {
  const records = await getAllRecords();

  if (records.length === 0) {
    alert("There are no records to back up.");
    return;
  }

  const backup = {
    application: "E-Waste Inventory",
    exportDate: new Date().toISOString(),
    records
  };

  downloadFile(
    JSON.stringify(backup, null, 2),
    "ewaste_inventory_backup.json",
    "application/json"
  );
});

function updateConnectionStatus() {
  document.getElementById("connection").textContent =
    navigator.onLine ? "Online" : "Offline mode";
}

window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);

async function startApplication() {
  updateConnectionStatus();

  database = await openDatabase();
  await displayRecords();

  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("./sw.js");
    } catch (error) {
      console.error("Service worker registration failed:", error);
    }
  }
}

startApplication().catch(error => {
  console.error(error);
  alert("Application initialization failed. Please reload the page.");
});
