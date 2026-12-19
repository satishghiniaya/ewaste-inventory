const DB_NAME = "EWasteInventoryDB";
const STORE_NAME = "equipment";

let database;
let scanner = null;
let scannerRunning = false;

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
      <p><b>Barcode / QR:</b> ${escapeHTML(record.barcode)}</p>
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

// Save inventory form
document.getElementById("inventoryForm").addEventListener("submit", async event => {
  event.preventDefault();

  const record = {
    category: document.getElementById("category").value,
    barcode: document.getElementById("barcode").value.trim(),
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


// Barcode and QR scanner

// Barcode and QR scanner
async function startScanner() {
  const container = document.getElementById("scannerContainer");
  const status = document.getElementById("scannerStatus");

  if (!window.Html5Qrcode || !window.Html5QrcodeSupportedFormats) {
    status.textContent =
      "Scanner library not loaded. Check internet connection and reload.";
    container.style.display = "block";
    console.error("html5-qrcode library is unavailable.");
    return;
  }

  if (scannerRunning) return;

  container.style.display = "block";
  status.textContent = "Starting camera...";

  let scanHandled = false;

  const formats = [
    Html5QrcodeSupportedFormats.QR_CODE,
    Html5QrcodeSupportedFormats.EAN_13,
    Html5QrcodeSupportedFormats.EAN_8,
    Html5QrcodeSupportedFormats.UPC_A,
    Html5QrcodeSupportedFormats.UPC_E,
    Html5QrcodeSupportedFormats.CODE_128,
    Html5QrcodeSupportedFormats.CODE_39,
    Html5QrcodeSupportedFormats.CODE_93,
    Html5QrcodeSupportedFormats.DATA_MATRIX,
    Html5QrcodeSupportedFormats.PDF_417,
    Html5QrcodeSupportedFormats.AZTEC,
    Html5QrcodeSupportedFormats.ITF
  ];

  const currentScanner = new Html5Qrcode("reader", {
    formatsToSupport: formats,
    verbose: false
  });

  scanner = currentScanner;
  scannerRunning = true;

  // No qrbox restriction: scan the entire camera frame.
  const config = {
    fps: 10,
    disableFlip: false
  };

  try {
    await currentScanner.start(
      { facingMode: "environment" },
      config,

      async decodedText => {
        if (scanHandled) return;
        scanHandled = true;

        const barcodeInput = document.getElementById("barcode");

        barcodeInput.value = decodedText;

        barcodeInput.dispatchEvent(
          new Event("input", { bubbles: true })
        );

        barcodeInput.dispatchEvent(
          new Event("change", { bubbles: true })
        );

        status.textContent = "Code detected. Stopping camera...";

        await stopScanner(false);

        status.textContent =
          "SUCCESS: Code scanned and populated in the form.";

        barcodeInput.focus();
      },

      errorMessage => {
        // Normal: most camera frames do not contain a readable code.
      }
    );

    if (!scanHandled && scanner === currentScanner) {
      status.textContent =
        "Camera active. Position the complete barcode or QR code inside the camera view.";
    }

  } catch (error) {
    console.error("Scanner initialization error:", error);

    if (scanner === currentScanner) {
      scanner = null;
    }

    scannerRunning = false;

    status.textContent = "Camera failed: " + error;

    try {
      await currentScanner.clear();
    } catch (clearError) {
      console.warn("Scanner cleanup:", clearError);
    }
  }
}


// Stop camera
async function stopScanner(hideContainer = true) {
  const currentScanner = scanner;

  scanner = null;
  scannerRunning = false;

  if (currentScanner) {
    try {
      await currentScanner.stop();
    } catch (error) {
      console.warn("Camera stop:", error);
    }

    try {
      await currentScanner.clear();
    } catch (error) {
      console.warn("Scanner clear:", error);
    }
  }

  if (hideContainer) {
    document.getElementById("scannerContainer").style.display = "none";
  }
}


// Scanner buttons
document.getElementById("startScanner")
  .addEventListener("click", startScanner);

document.getElementById("stopScanner")
  .addEventListener("click", () => stopScanner(true));



// File download utility
function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Export CSV for Excel
document.getElementById("csvButton").addEventListener("click", async () => {
  const records = await getAllRecords();

  if (records.length === 0) {
    alert("There are no records to export.");
    return;
  }

  const columns = [
    "id", "category", "barcode", "manufacturer", "model",
    "serial", "condition", "working", "location", "remarks", "date"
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

// Export JSON backup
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
