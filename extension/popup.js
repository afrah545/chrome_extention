// ── CONFIG ──────────────────────────────────────────────────────
// CHANGE THIS to your deployed Django backend URL
const BACKEND_URL = "https://your-backend.com/api/improve/";

// Free usage limit per day
const FREE_LIMIT = 10;

// ── STATE ────────────────────────────────────────────────────────
let selectedAction = null;

// ── ON LOAD ──────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {

  // Load any selected text from the current page
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.getSelection().toString().trim()
    });
    if (results[0]?.result) {
      document.getElementById("inputText").value = results[0].result.substring(0, 1000);
      updateCharCount();
    }
  } catch (e) { /* Some pages block scripting, that's okay */ }

  // Load usage count
  updateUsageDisplay();

  // Char count on input
  document.getElementById("inputText").addEventListener("input", updateCharCount);

  // Action buttons
  document.querySelectorAll(".action-btn").forEach(btn => {
    btn.addEventListener("click", () => handleAction(btn));
  });

  // Copy button
  document.getElementById("copyBtn").addEventListener("click", copyResult);
});

// ── HANDLE ACTION ─────────────────────────────────────────────────
async function handleAction(btn) {
  const text = document.getElementById("inputText").value.trim();

  if (!text) {
    showError("Please enter or paste some text first.");
    return;
  }

  if (text.length > 1000) {
    showError("Text too long. Max 1000 characters.");
    return;
  }

  // Check usage limit
  const usage = await getUsageCount();
  if (usage >= FREE_LIMIT) {
    showError("Daily free limit reached! Upgrade for unlimited use.");
    return;
  }

  // Set active button
  document.querySelectorAll(".action-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  selectedAction = btn.dataset.action;

  // Show loading
  showLoading(true);
  hideError();
  hideOutput();

  try {
    const result = await callBackend(text, selectedAction);
    showOutput(result);
    await incrementUsage();
    updateUsageDisplay();
  } catch (err) {
    showError(err.message || "Failed to connect. Check your internet.");
  } finally {
    showLoading(false);
    btn.classList.remove("active");
  }
}

// ── CALL BACKEND ──────────────────────────────────────────────────
async function callBackend(text, action) {
  const response = await fetch(BACKEND_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, action })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || `Server error: ${response.status}`);
  }

  const data = await response.json();
  return data.result;
}

// ── USAGE TRACKING ────────────────────────────────────────────────
async function getUsageCount() {
  return new Promise(resolve => {
    const today = new Date().toDateString();
    chrome.storage.local.get(["usageDate", "usageCount"], (data) => {
      if (data.usageDate !== today) {
        resolve(0); // New day, reset
      } else {
        resolve(data.usageCount || 0);
      }
    });
  });
}

async function incrementUsage() {
  const today = new Date().toDateString();
  const current = await getUsageCount();
  chrome.storage.local.set({ usageDate: today, usageCount: current + 1 });
}

async function updateUsageDisplay() {
  const used = await getUsageCount();
  const remaining = Math.max(0, FREE_LIMIT - used);
  document.getElementById("usageCount").textContent = remaining;
}

// ── UI HELPERS ────────────────────────────────────────────────────
function showLoading(show) {
  document.getElementById("loading").style.display = show ? "flex" : "none";
}

function showOutput(text) {
  document.getElementById("outputText").textContent = text;
  document.getElementById("outputSection").style.display = "flex";
}

function hideOutput() {
  document.getElementById("outputSection").style.display = "none";
}

function showError(msg) {
  document.getElementById("errorMsg").textContent = msg;
  document.getElementById("errorBox").style.display = "block";
}

function hideError() {
  document.getElementById("errorBox").style.display = "none";
}

function updateCharCount() {
  const len = document.getElementById("inputText").value.length;
  document.getElementById("charCount").textContent = `${len} / 1000`;
}

async function copyResult() {
  const text = document.getElementById("outputText").textContent;
  await navigator.clipboard.writeText(text);
  const btn = document.getElementById("copyBtn");
  btn.textContent = "Copied! ✓";
  btn.classList.add("copied");
  setTimeout(() => {
    btn.textContent = "Copy ✦";
    btn.classList.remove("copied");
  }, 2000);
}
