const { api, escapeHtml, formatDate, notify, state } = window.CanvasApp;

function renderBilling(items) {
  const list = document.querySelector("#admin-billing-list");
  list.innerHTML = items.length ? items.map(item => `
    <article class="admin-request">
      <div class="admin-request-head"><strong>${escapeHtml(item.user?.name || "Unknown account")} · ${escapeHtml(item.plan)} · ₹${item.amountINR}</strong><span class="billing-status ${item.status}">${escapeHtml(item.status)}</span></div>
      <p>${escapeHtml(item.user?.email || "")}<br>UPI reference: <strong>${escapeHtml(item.upiReference)}</strong><br>Submitted ${formatDate(item.createdAt)}</p>
      ${item.adminNote ? `<small>Admin note: ${escapeHtml(item.adminNote)}</small>` : ""}
      ${item.status === "pending" ? `<div class="admin-request-actions"><button class="mini-button" data-review-billing="${escapeHtml(item._id)}" data-action="approve">Approve after verification</button><button class="mini-button danger" data-review-billing="${escapeHtml(item._id)}" data-action="reject">Reject</button></div>` : ""}
    </article>`).join("") : '<div class="empty-state">No payment requests for this status.</div>';
}

async function loadUsers() {
  const query = document.querySelector("#admin-user-search").value.trim();
  try {
    const data = await api(`/api/admin/users?q=${encodeURIComponent(query)}`);
    const tableRows = data.items.map(user => `
      <tr><td>${escapeHtml(user.name)}<br><span class="muted">${escapeHtml(user.email)}</span></td><td>${escapeHtml(user.plan)}</td><td>${user.monthlyUsage || 0}</td><td>${escapeHtml(user.role)}</td></tr>`).join("");
    document.querySelector("#admin-user-list").innerHTML = data.items.length
      ? `<table class="admin-users-table"><thead><tr><th>Account</th><th>Plan</th><th>Used this month</th><th>Role</th></tr></thead><tbody>${tableRows}</tbody></table><p class="muted">${data.total} total accounts</p>`
      : '<div class="empty-state">No accounts found.</div>';
  } catch (error) {
    document.querySelector("#admin-user-list").innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
  }
}

async function loadAdmin() {
  try {
    const [overview, settings, billing] = await Promise.all([
      api("/api/admin/overview"),
      api("/api/admin/payment-settings"),
      api(`/api/admin/billing?status=${encodeURIComponent(document.querySelector("#admin-billing-filter").value)}`)
    ]);
    document.querySelector("#admin-users").textContent = overview.stats.users;
    document.querySelector("#admin-content").textContent = overview.stats.content;
    document.querySelector("#admin-active").textContent = overview.stats.activeSubscriptions;
    document.querySelector("#admin-pending").textContent = overview.stats.pendingPayments;
    const form = document.querySelector("#admin-settings-form");
    for (const field of ["upiId", "payeeName", "freeMonthlyQuota", "proMonthlyQuota", "businessMonthlyQuota", "proMonthlyPrice", "businessMonthlyPrice"]) {
      form.elements[field].value = settings.payment[field];
    }
    document.querySelector("#admin-qr-preview").innerHTML = settings.payment.qrDataUrl
      ? `<img src="${escapeHtml(settings.payment.qrDataUrl)}" alt="Current UPI QR code"><span>Customers see this QR on Plans & usage.</span>`
      : "<span>Set a UPI ID and payee name to generate a QR code.</span>";
    renderBilling(billing.items);
    await loadUsers();
  } catch (error) {
    notify(error.message);
  }
}

document.querySelector("#admin-settings-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector("#admin-settings-error");
  error.textContent = "";
  const body = Object.fromEntries(new FormData(form));
  for (const field of ["freeMonthlyQuota", "proMonthlyQuota", "businessMonthlyQuota", "proMonthlyPrice", "businessMonthlyPrice"]) {
    body[field] = Number(body[field]);
  }
  try {
    await api("/api/admin/payment-settings", { method: "PUT", body: JSON.stringify(body) });
    notify("UPI and plan settings saved.");
    await loadAdmin();
  } catch (failure) {
    error.textContent = failure.message;
  }
});

document.querySelector("#admin-billing-filter").addEventListener("change", loadAdmin);
document.querySelector("#admin-user-search").addEventListener("input", () => {
  clearTimeout(state.adminSearchTimer);
  state.adminSearchTimer = setTimeout(loadUsers, 250);
});
document.querySelector("#admin-billing-list").addEventListener("click", async event => {
  const button = event.target.closest("[data-review-billing]");
  if (!button) return;
  const action = button.dataset.action;
  if (!window.confirm(`${action === "approve" ? "Approve" : "Reject"} this UPI request? Verify the transaction in your payment app first.`)) return;
  button.disabled = true;
  try {
    await api(`/api/admin/billing/${button.dataset.reviewBilling}`, {
      method: "PATCH",
      body: JSON.stringify({ action })
    });
    notify(action === "approve" ? "Payment approved; plan activated." : "Payment request rejected.");
    await loadAdmin();
  } catch (error) {
    notify(error.message);
  } finally {
    button.disabled = false;
  }
});

window.CanvasAdmin = { load: loadAdmin };
