const COST_CENTERS = ["HRDGA", "Operasional & network development", "Legal", "Finance & Accounting"];
const LOCATIONS = ["Head Office", "Lw. Liang 1", "Lw. Liang 2", "Lw. Liang 3", "Cianjur 1", "Cianjur 2", "Cigudeg 1", "Cigudeg 2", "Jasinga 1", "Jasinga 2", "Dadali", "Cimanggu", "Kemang", "Pasir Angin 1", "Cipayung", "Cibogo", "Cigombong", "Cijeruk", "Rumpin 1", "Rumpin 2", "Klapanunggal 1", "Klapanunggal 2", "Tanjungsari 1", "Tanjungsari 2", "Sukamakmur", "Tanjungkerta", "Kuningan 1", "Kuningan 2", "Muara Sanding 1", "Muara Sanding 2", "Cabang Bungin 1", "Cabang Bungin 2"];
const RANKS = ["Worker", "Staff", "Supervisor", "Manager", "General Manager", "Direksi"];
const CURRENCIES = ["IDR", "USD", "SGD", "EUR", "JPY"];
const CAR_TYPES = ["Vendor", "Uang Muka", "Reimburse"];
const DEPARTMENT_CODES = {
  "HRDGA": "HRDGA",
  "Operasional & network development": "OPNET",
  "Legal": "LEGAL",
  "Finance & Accounting": "FINAC"
};
const DEPARTMENT_HEADS = {
  "HRDGA": "Khaona Rachmanda",
  "Operasional & network development": "Fabyan Al Razby S.",
  "Legal": "Sakti Teguh Alfianto",
  "Finance & Accounting": "Ernie"
};
const FIXED_SIGNERS = {
  finance: "Mujahidin",
  generalManager: "Marchyandi Rayi",
  director: "Henry Tjahjadi"
};
const APPROVAL_STEPS = [
  { key: "deptHead", label: "Department Head" },
  { key: "finance", label: "Finance" },
  { key: "generalManager", label: "General Manager" }
];
const APPROVAL_STATUS_LABELS = {
  pending_deptHead: "Menunggu Department Head",
  pending_finance: "Menunggu Finance",
  pending_generalManager: "Menunggu General Manager",
  approved: "Approved",
  rejected: "Rejected",
  revised: "Revise"
};
const FORM_TITLES = {
  PO: "Purchase Order",
  SPK: "Surat Perintah Kerja",
  CAR: "Cash Advance Request",
  SPPD: "Surat Perintah Perjalanan Dinas",
  PR: "Request for Payment",
  CAC: "Cash Advance Completion"
};
const TRANSACTION_TYPES = ["PO", "SPK", "CAR", "SPPD", "PR", "CAC"];
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const STORAGE_KEY = "ppp-procurement-system-v1";
const DRAFT_KEY = "ppp-procurement-drafts-v1";
const STORAGE_BACKUP_KEY = "ppp-procurement-system-v1-last-backup";

let state = loadState();
let activePrintId = null;
let activeVendorTarget = null;
let cloudReady = false;
let appStarted = false;
let currentUser = { email: "", role: "guest" };

const REQUIRED_FIELDS = {
  PO: [
    ["date", "Tanggal"],
    ["requestor", "Yang mengajukan"],
    ["rank", "Rank"],
    ["costCenter", "Cost center"],
    ["department", "Departemen"],
    ["location", "Lokasi"],
    ["vendor", "Vendor"],
    ["description", "Keterangan pengajuan"]
  ],
  CAR: [
    ["date", "Tanggal"],
    ["requestor", "Yang mengajukan"],
    ["rank", "Rank"],
    ["costCenter", "Cost center"],
    ["department", "Departemen"],
    ["location", "Lokasi"],
    ["carType", "Tipe"],
    ["purpose", "Tujuan penggunaan dana"],
    ["description", "Keterangan pengajuan"],
    ["startDate", "Start date"],
    ["closeDate", "Close date"]
  ],
  PR: [
    ["date", "Tanggal"],
    ["requestor", "Yang mengajukan"],
    ["rank", "Rank"],
    ["costCenter", "Cost center"],
    ["department", "Departemen"],
    ["location", "Lokasi"],
    ["payee", "Payee"],
    ["bank", "Bank"],
    ["account", "No rekening"],
    ["description", "Keterangan pengajuan"]
  ],
  SPPD: [
    ["date", "Tanggal"],
    ["requestor", "Nama karyawan"],
    ["rank", "Jabatan"],
    ["costCenter", "Cost center"],
    ["department", "Departemen"],
    ["location", "Unit kerja / lokasi"],
    ["employeeName", "Nama karyawan dinas"],
    ["tripDestination", "Tujuan"],
    ["description", "Keperluan SPPD"],
    ["tripDuration", "Lama perjalanan"],
    ["departureDate", "Tanggal berangkat"],
    ["returnDate", "Tanggal pulang"],
    ["transportType", "Jenis kendaraan"]
  ]
};

function loadState() {
  const fallback = { records: [], sequence: {}, vendors: [] };
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)) || fallback;
    return { records: stored.records || [], sequence: stored.sequence || {}, vendors: stored.vendors || [] };
  } catch {
    return fallback;
  }
}

function saveState() {
  backupLocalState();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  renderMonthFilters();
  renderDashboard();
  renderRecords();
  renderVendors();
  updateCloudStatus(cloudReady ? "Menyimpan online..." : "Mode lokal");
  if (window.ProcurementCloud?.enabled()) {
    window.ProcurementCloud.save(state)
      .then(saved => updateCloudStatus(saved ? "Tersimpan online" : "Mode lokal"))
      .catch(() => updateCloudStatus("Cloud gagal menyimpan, data lokal aman"));
  }
}

function backupLocalState() {
  const current = localStorage.getItem(STORAGE_KEY);
  if (!current) return;
  localStorage.setItem(STORAGE_BACKUP_KEY, JSON.stringify({
    backedUpAt: new Date().toISOString(),
    data: JSON.parse(current)
  }));
}

function updateCloudStatus(text) {
  const target = byId("cloudStatus");
  if (target) target.textContent = text;
}

function normalizeState(input) {
  return {
    records: input?.records || [],
    sequence: input?.sequence || {},
    vendors: input?.vendors || []
  };
}

function mergeById(localItems = [], cloudItems = []) {
  const merged = new Map();
  [...cloudItems, ...localItems].forEach(item => {
    if (!item) return;
    const id = item.id || `${item.name || item.register || "item"}-${item.createdAt || ""}`;
    const existing = merged.get(id);
    if (!existing) {
      merged.set(id, item);
      return;
    }
    const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
    const itemTime = new Date(item.updatedAt || item.createdAt || 0).getTime();
    merged.set(id, itemTime >= existingTime ? item : existing);
  });
  return [...merged.values()];
}

function mergeSequence(localSequence = {}, cloudSequence = {}) {
  const merged = { ...cloudSequence };
  Object.entries(localSequence).forEach(([key, value]) => {
    merged[key] = Math.max(Number(merged[key] || 0), Number(value || 0));
  });
  return merged;
}

function mergeStates(localState, cloudState) {
  const local = normalizeState(localState);
  const cloud = normalizeState(cloudState);
  return {
    records: mergeById(local.records, cloud.records).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)),
    sequence: mergeSequence(local.sequence, cloud.sequence),
    vendors: mergeById(local.vendors, cloud.vendors).sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
  };
}

async function loadCloudState() {
  if (!window.ProcurementCloud?.enabled()) {
    updateCloudStatus("Mode lokal");
    return;
  }
  updateCloudStatus("Memuat data online...");
  try {
    const cloudState = await window.ProcurementCloud.load();
    if (cloudState) {
      const localState = loadState();
      state = mergeStates(localState, cloudState);
      backupLocalState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      await window.ProcurementCloud.persist(state);
      updateCloudStatus("Data lokal dan online digabung");
    } else {
      await window.ProcurementCloud.persist(state);
      updateCloudStatus("Cloud aktif, data lokal diunggah");
    }
    cloudReady = true;
  } catch {
    cloudReady = false;
    updateCloudStatus("Cloud tidak tersambung, memakai data lokal");
  }
}

function setLoginMessage(message, isError = true) {
  const target = byId("loginMessage");
  if (!target) return;
  target.textContent = message || "";
  target.style.color = isError ? "var(--danger)" : "var(--accent)";
}

function setPasswordMessage(message, isError = true) {
  const target = byId("passwordMessage");
  if (!target) return;
  target.textContent = message || "";
  target.style.color = isError ? "var(--danger)" : "var(--accent)";
}

function showLogin() {
  byId("loginScreen").classList.remove("auth-hidden");
  byId("appShell").classList.add("auth-hidden");
}

function showApp(session) {
  byId("loginScreen").classList.add("auth-hidden");
  byId("appShell").classList.remove("auth-hidden");
  const user = session?.user?.email || "";
  currentUser = {
    email: user,
    role: window.ProcurementCloud?.roleForSession?.(session) || (user ? "user" : "admin")
  };
  if (byId("adminUser")) {
    const label = currentUser.role === "admin" ? "Administrator" : currentUser.role === "approver" ? "Approver" : "User";
    byId("adminUser").textContent = user ? `${label}: ${user}` : "";
  }
  document.body.classList.toggle("is-admin", currentUser.role === "admin");
  document.body.classList.toggle("is-approver", currentUser.role === "approver");
  if (currentUser.role === "approver") showView("dashboard");
}

function authIsRequired() {
  return Boolean(window.ProcurementCloud?.enabled() && window.ProcurementCloud?.authRequired());
}

async function startApp(session = window.ProcurementCloud?.getSession?.()) {
  if (appStarted) {
    showApp(session);
    rebuildReferenceForms();
    renderMonthFilters();
    renderDashboard();
    renderRecords();
    renderVendors();
    return;
  }
  appStarted = true;
  showApp(session);
  await loadCloudState();
  initForms();
  renderMonthFilters();
  renderDashboard();
  renderRecords();
  renderVendors();
}

async function handleLogin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;
  setLoginMessage("Memeriksa login...", false);
  try {
    const session = await window.ProcurementCloud.signIn(email, password);
    setLoginMessage("");
    form.reset();
    await startApp(session);
  } catch (error) {
    setLoginMessage(error.message || "Login gagal.");
  }
}

function handleLogout() {
  window.ProcurementCloud?.signOut?.();
  cloudReady = false;
  currentUser = { email: "", role: "guest" };
  document.body.classList.remove("is-admin");
  document.body.classList.remove("is-approver");
  showLogin();
  updateCloudStatus("Silakan login");
}

function openPasswordModal() {
  if (!byId("passwordModal") || !byId("passwordForm")) return;
  byId("passwordForm").reset();
  setPasswordMessage("");
  byId("passwordModal").classList.add("open");
  byId("passwordModal").setAttribute("aria-hidden", "false");
  byId("passwordForm").elements.password.focus();
}

function closePasswordModal() {
  byId("passwordModal").classList.remove("open");
  byId("passwordModal").setAttribute("aria-hidden", "true");
}

async function handlePasswordChange(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const password = form.elements.password.value;
  const confirmPassword = form.elements.confirmPassword.value;
  if (password !== confirmPassword) {
    setPasswordMessage("Konfirmasi password tidak sama.");
    return;
  }
  if (password.length < 6) {
    setPasswordMessage("Password minimal 6 karakter.");
    return;
  }
  setPasswordMessage("Menyimpan password baru...", false);
  try {
    await window.ProcurementCloud.updatePassword(password);
    setPasswordMessage("Password berhasil diganti.", false);
    setTimeout(closePasswordModal, 900);
  } catch (error) {
    setPasswordMessage(error.message || "Gagal mengganti password.");
  }
}

function nextRegister(type, dateValue) {
  const date = dateValue ? new Date(dateValue) : new Date();
  const year = date.getFullYear();
  const month = date.getMonth();
  const department = document.querySelector(`form[data-type="${type}"] [name="department"]`)?.value || "HRDGA";
  const departmentCode = DEPARTMENT_CODES[department] || "HRDGA";
  const key = `${type}-${departmentCode}-${year}`;
  state.sequence[key] = (state.sequence[key] || 0) + 1;
  return `${String(state.sequence[key]).padStart(6, "0")}/${departmentCode}-PPP/${type}/${ROMAN[month]}/${year}`;
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

function money(value) {
  const number = Number(value || 0);
  return number.toLocaleString("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
}

function formatCurrencyValue(value, currency = "IDR") {
  const maximumFractionDigits = currency === "IDR" || currency === "JPY" ? 0 : 2;
  return Number(value || 0).toLocaleString("id-ID", { style: "currency", currency, maximumFractionDigits });
}

function parseMoney(value) {
  const cleaned = String(value || "").replace(/[^\d,-]/g, "").replace(/\./g, "").replace(",", ".");
  return Number(cleaned || 0);
}

function formatMoneyInput(input) {
  const number = parseMoney(input.value);
  input.value = number ? plainNumber(number) : "";
}

function plainNumber(value) {
  return Number(value || 0).toLocaleString("id-ID");
}

function monthKey(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(key) {
  if (!key) return "";
  const [year, month] = key.split("-");
  return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" });
}

function availableMonths() {
  const keys = new Set(state.records.map(record => monthKey(record.date)).filter(Boolean));
  keys.add(monthKey(new Date().toISOString()));
  return [...keys].sort().reverse();
}

function monthOptions(selected) {
  return `<option value="ALL">Semua Bulan</option>${availableMonths().map(key => `<option value="${key}" ${key === selected ? "selected" : ""}>${escapeHtml(monthLabel(key))}</option>`).join("")}`;
}

function filterByMonth(records, selectedMonth) {
  if (!selectedMonth || selectedMonth === "ALL") return records;
  return records.filter(record => monthKey(record.date) === selectedMonth);
}

function isAdmin() {
  return currentUser.role === "admin";
}

function isApprover() {
  return currentUser.role === "approver";
}

function cleanEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function approverConfig() {
  return window.PROCUREMENT_CLOUD_CONFIG?.approverEmails || {};
}

function approvalEmailsFor(record, key) {
  const config = approverConfig();
  if (key === "deptHead") {
    const deptEmails = config.deptHead || {};
    const list = Array.isArray(deptEmails) ? deptEmails : deptEmails[record.department] || [];
    return list.map(cleanEmail).filter(Boolean);
  }
  return (config[key] || []).map(cleanEmail).filter(Boolean);
}

function currentEmailMatches(list) {
  const email = cleanEmail(currentUser.email);
  return Boolean(email && list.includes(email));
}

function isCurrentApproverForStep(record, stepKey) {
  if (!record || record.type !== "PR") return false;
  return currentEmailMatches(approvalEmailsFor(record, stepKey));
}

function isCurrentPendingApprover(record) {
  const step = nextApprovalStep(record);
  return Boolean(step && isCurrentApproverForStep(record, step.key));
}

function hasApprovedByCurrentUser(record) {
  if (!record?.approval?.steps?.length || !currentUser.email) return false;
  const email = cleanEmail(currentUser.email);
  return record.approval.steps.some(step => step.status === "approved" && cleanEmail(step.approvedByEmail) === email);
}

function hasHandledByCurrentUser(record) {
  if (!record?.approval?.steps?.length || !currentUser.email) return false;
  const email = cleanEmail(currentUser.email);
  return record.approval.steps.some(step => cleanEmail(step.approvedByEmail) === email);
}

function canSeeRecord(record) {
  if (isAdmin()) return true;
  if (record.type === "PR" && (isCurrentPendingApprover(record) || hasHandledByCurrentUser(record))) return true;
  if (isApprover()) return false;
  if (!currentUser.email || !record.createdByEmail) return false;
  return cleanEmail(record.createdByEmail) === cleanEmail(currentUser.email);
}

function canEditRecord(record) {
  if (isAdmin()) return true;
  if (isApprover()) return false;
  return canSeeRecord(record);
}

function visibleRecords() {
  return state.records.filter(canSeeRecord);
}

function exportableState() {
  if (isAdmin()) return state;
  return {
    records: visibleRecords(),
    sequence: state.sequence,
    vendors: state.vendors
  };
}

function renderMonthFilters() {
  const dashboardMonth = byId("dashboardMonth");
  const recordMonth = byId("recordMonth");
  const recordLocation = byId("recordLocation");
  if (dashboardMonth) {
    const selected = dashboardMonth.value || "ALL";
    dashboardMonth.innerHTML = monthOptions(selected);
    dashboardMonth.value = [...dashboardMonth.options].some(option => option.value === selected) ? selected : "ALL";
  }
  if (recordMonth) {
    const selected = recordMonth.value || "ALL";
    recordMonth.innerHTML = monthOptions(selected);
    recordMonth.value = [...recordMonth.options].some(option => option.value === selected) ? selected : "ALL";
  }
  if (recordLocation) {
    const selected = recordLocation.value || "ALL";
    recordLocation.innerHTML = `<option value="ALL">Semua Lokasi</option>${LOCATIONS.map(location => `<option value="${escapeHtml(location)}">${escapeHtml(location)}</option>`).join("")}`;
    recordLocation.value = [...recordLocation.options].some(option => option.value === selected) ? selected : "ALL";
  }
}

function departmentPrintLabel(department) {
  return department === "Operasional & network development" ? "OND" : department;
}

function byId(id) {
  return document.getElementById(id);
}

function makeId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return `rec-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function optionList(items, selected = "") {
  return items.map(item => `<option value="${escapeHtml(item)}" ${item === selected ? "selected" : ""}>${escapeHtml(item)}</option>`).join("");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

function totalItems(items, mode = "normal") {
  return items.reduce((sum, item) => {
    const price = Number(item.price || item.payment || 0);
    const qty = Number(item.qty || 0);
    const people = Number(item.people || 1);
    const realization = Number(item.realization || 0);
    if (mode === "completion") return sum + (price - realization);
    if (mode === "sppd") return sum + (price * qty * people);
    return sum + (price * qty);
  }, 0);
}

function completionSummary(items) {
  return (items || []).reduce((summary, item) => {
    summary.payment += Number(item.payment || 0);
    summary.realization += Number(item.realization || 0);
    return summary;
  }, { payment: 0, realization: 0 });
}

function settlementFromItems(items) {
  const summary = completionSummary(items);
  if (summary.payment > summary.realization) return "Kelebihan";
  if (summary.payment < summary.realization) return "Kekurangan";
  return "Sesuai";
}

function paymentRequestAmount(item) {
  if (item.payment) return Number(item.payment || 0);
  return Number(item.price || 0) * Number(item.qty || 1) * Number(item.people || 1);
}

function signerNameForStep(record, key) {
  if (key === "deptHead") return record.deptHead || DEPARTMENT_HEADS[record.department] || "";
  if (key === "finance") return record.finance || FIXED_SIGNERS.finance;
  if (key === "generalManager") return record.generalManager || FIXED_SIGNERS.generalManager;
  return "";
}

function createApproval(record, existingApproval) {
  if (record.type !== "PR") return null;
  if (existingApproval?.steps?.length && existingApproval.status !== "revised") {
    return {
      ...existingApproval,
      steps: APPROVAL_STEPS.map(step => {
        const existingStep = existingApproval.steps.find(item => item.key === step.key) || {};
        return {
          key: step.key,
          label: step.label,
          name: signerNameForStep(record, step.key),
          status: existingStep.status || "pending",
          approvedAt: existingStep.approvedAt || "",
          approvedByEmail: existingStep.approvedByEmail || ""
        };
      }),
      status: existingApproval.status || "pending_deptHead"
    };
  }
  return {
    status: "pending_deptHead",
    steps: APPROVAL_STEPS.map(step => ({
      key: step.key,
      label: step.label,
      name: signerNameForStep(record, step.key),
      status: "pending",
      approvedAt: "",
      approvedByEmail: ""
    }))
  };
}

function resetApprovalForResubmission(record) {
  return createApproval({ ...record, approval: null }, null);
}

function approvalLabel(record) {
  if (record.type !== "PR") return "";
  const approval = record.approval || createApproval(record);
  return APPROVAL_STATUS_LABELS[approval.status] || "Menunggu Approval";
}

function nextApprovalStep(record) {
  const approval = record.approval || createApproval(record);
  if (["approved", "rejected", "revised"].includes(approval?.status)) return null;
  return approval?.steps?.find(step => step.status !== "approved") || null;
}

function canApproveRecord(record) {
  const step = nextApprovalStep(record);
  if (!record || record.type !== "PR" || !step) return false;
  return isAdmin() || isCurrentApproverForStep(record, step.key);
}

function shortageAmountFromCompletion(record) {
  const summary = completionSummary(record.items || []);
  return Math.max(0, summary.realization - summary.payment);
}

function taxSummary(record) {
  const subtotal = totalItems(record.items || [], record.type === "CAC" ? "completion" : "normal");
  const ppn = Number(record.ppn || 0);
  const pph = Number(record.pph || 0);
  return { subtotal, ppn, pph, total: subtotal + ppn - pph };
}

function terbilang(value) {
  const angka = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
  const n = Math.abs(Math.floor(Number(value || 0)));
  function spell(num) {
    if (num < 12) return angka[num];
    if (num < 20) return `${spell(num - 10)} belas`;
    if (num < 100) return `${spell(Math.floor(num / 10))} puluh ${spell(num % 10)}`.trim();
    if (num < 200) return `seratus ${spell(num - 100)}`.trim();
    if (num < 1000) return `${spell(Math.floor(num / 100))} ratus ${spell(num % 100)}`.trim();
    if (num < 2000) return `seribu ${spell(num - 1000)}`.trim();
    if (num < 1000000) return `${spell(Math.floor(num / 1000))} ribu ${spell(num % 1000)}`.trim();
    if (num < 1000000000) return `${spell(Math.floor(num / 1000000))} juta ${spell(num % 1000000)}`.trim();
    return `${spell(Math.floor(num / 1000000000))} miliar ${spell(num % 1000000000)}`.trim();
  }
  if (n === 0) return "Nol rupiah";
  const text = `${value < 0 ? "Minus " : ""}${spell(n)} rupiah`;
  return text.charAt(0).toUpperCase() + text.slice(1).replace(/\s+/g, " ");
}

function baseForm(type, config) {
  const target = byId(type.toLowerCase());
  const viewId = type.toLowerCase();
  const formHtml = `
    <form class="panel request-form transaction-form is-hidden" data-type="${type}">
      <div class="panel-head">
        <h2>${config.heading}</h2>
        <span class="mini">Nomor dibuat otomatis saat disimpan</span>
      </div>
      <div class="form-grid">
        <div class="field">
          <label>Tanggal</label>
          <input name="date" type="date" required value="${new Date().toISOString().slice(0, 10)}">
        </div>
        <div class="field">
          <label>Yang Mengajukan</label>
          <input name="requestor" required placeholder="Nama user">
        </div>
        <div class="field">
          <label>Rank</label>
          <select name="rank" required>${optionList(RANKS, "Staff")}</select>
        </div>
        <div class="field">
          <label>Cost Center</label>
          <select name="costCenter" required>${optionList(COST_CENTERS, "HRDGA")}</select>
        </div>
        <div class="field">
          <label>Departemen</label>
          <select name="department" required>${optionList(COST_CENTERS, "HRDGA")}</select>
        </div>
        <div class="field">
          <label>Lokasi</label>
          <select name="location" required>${optionList(LOCATIONS, "Head Office")}</select>
        </div>
        <div class="field">
          <label>Mata Uang</label>
          <select name="currency">${optionList(CURRENCIES, "IDR")}</select>
        </div>
        <div class="field">
          <label>Kurs</label>
          <input name="exchangeRate" class="money-input" data-money value="1" placeholder="Kurs">
        </div>
        ${config.extra || ""}
        <div class="field full">
          <label>Keterangan</label>
          <textarea name="description" placeholder="Keterangan pengajuan"></textarea>
        </div>
      </div>
      ${config.reference || ""}
      ${config.locationBlock || ""}
      ${itemEditor(config.itemMode || "normal")}
      <div class="form-grid">
        <div class="field">
          <label>PPN</label>
          <input name="ppn" class="money-input" data-money placeholder="Opsional">
        </div>
        <div class="field">
          <label>PPh</label>
          <input name="pph" class="money-input" data-money placeholder="Opsional">
        </div>
      </div>
      <div class="form-grid">
        <div class="field">
          <label>Department Head</label>
          <input name="deptHead" value="${DEPARTMENT_HEADS.HRDGA}" readonly>
        </div>
        <div class="field">
          <label>Finance</label>
          <input name="finance" value="${FIXED_SIGNERS.finance}" readonly required>
        </div>
        <div class="field">
          <label>Direktur</label>
          <input name="generalManager" value="${FIXED_SIGNERS.generalManager}" readonly>
        </div>
        <div class="field">
          <label>Direktur Utama</label>
          <input name="director" value="${FIXED_SIGNERS.director}" readonly>
        </div>
      </div>
      <div class="form-actions">
        <button type="reset" class="ghost">Kosongkan</button>
        <button type="submit" class="primary">Simpan Pengajuan</button>
      </div>
    </form>
  `;
  target.innerHTML = transactionShell(type, config.heading, formHtml, viewId);
}

function transactionShell(type, heading, formHtml, viewId) {
  return `
    <div class="transaction-toolbar panel">
      <button type="button" class="ghost transaction-new" data-type="${type}">New</button>
      <button type="button" class="ghost transaction-save" data-type="${type}">Save</button>
      <button type="button" class="primary transaction-submit" data-type="${type}">Submit</button>
      <button type="button" class="secondary transaction-close-order" data-type="${type}">Close Order</button>
    </div>
    <div class="panel transaction-home" data-type="${type}">
      <div class="panel-head">
        <h2>${heading}</h2>
        <span class="mini">Cari transaksi ${FORM_TITLES[type]} yang sudah terecord.</span>
      </div>
      <div class="transaction-filter form-grid">
        <div class="field">
          <label>Lokasi</label>
          <select id="${viewId}SearchLocation">
            <option value="ALL">Semua Lokasi</option>
            ${LOCATIONS.map(location => `<option value="${escapeHtml(location)}">${escapeHtml(location)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Departemen</label>
          <select id="${viewId}SearchDepartment">
            <option value="ALL">Semua Departemen</option>
            ${COST_CENTERS.map(department => `<option value="${escapeHtml(department)}">${escapeHtml(department)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Mulai Tanggal</label>
          <input id="${viewId}SearchStart" type="date">
        </div>
        <div class="field">
          <label>Sampai Tanggal</label>
          <input id="${viewId}SearchEnd" type="date">
        </div>
        <div class="field search-action-field">
          <label>&nbsp;</label>
          <button type="button" class="primary transaction-search" data-type="${type}">Search</button>
        </div>
      </div>
      <div id="${viewId}SearchResults" class="record-list transaction-results">
        <div class="empty">Klik Search untuk menampilkan transaksi ${FORM_TITLES[type]}.</div>
      </div>
    </div>
    ${formHtml}
  `;
}

function itemEditor(mode) {
  const headers = mode === "sppd"
    ? ["Detail Biaya", "Keterangan", "Orang", "Qty", "@ Biaya"]
    : mode === "completion"
    ? ["Transaksi", "Payment Request", "Realisasi"]
    : ["Item / Transaksi", "Harga", "Qty"];
  const tableHead = mode === "sppd" ? `
            <tr>
              <th style="width:48px">No</th>
              <th>Detail Biaya</th>
              <th style="width:160px">Keterangan</th>
              <th style="width:90px">Orang</th>
              <th style="width:90px">Qty</th>
              <th style="width:160px">@ Biaya</th>
              <th style="width:72px"></th>
            </tr>` : `
            <tr>
              <th style="width:48px">No</th>
              <th>${headers[0]}</th>
              <th style="width:180px">${headers[1]}</th>
              <th style="width:140px">${headers[2]}</th>
              <th style="width:72px"></th>
            </tr>`;
  return `
    <div class="panel nested-panel">
      <div class="panel-head">
        <h2>Rincian</h2>
        <button type="button" class="ghost add-row">Tambah Baris</button>
      </div>
      <div class="table-wrap">
        <table class="entry-table item-table" data-mode="${mode}">
          <thead>
            ${tableHead}
          </thead>
          <tbody></tbody>
        </table>
      </div>
      <p class="mini table-total">Total: Rp0</p>
    </div>
  `;
}

function locationBlock() {
  return `
    <div class="panel nested-panel">
      <div class="panel-head">
        <h2>Lokasi dan Jadwal</h2>
      </div>
      <div class="form-grid">
        <div class="field">
          <label>Start Date</label>
          <input name="startDate" type="date">
        </div>
        <div class="field">
          <label>Close Date</label>
          <input name="closeDate" type="date">
        </div>
        <div class="field">
          <label>Remark</label>
          <input name="remark" placeholder="Catatan lokasi/jadwal">
        </div>
      </div>
    </div>
  `;
}

function companionEditor() {
  return `
    <div class="field full companion-editor">
      <div class="panel nested-panel compact-nested">
        <div class="panel-head">
          <h2>Karyawan Pengikut</h2>
          <button type="button" class="ghost add-companion">Tambah Pengikut</button>
        </div>
        <div class="companion-list"></div>
      </div>
    </div>
  `;
}

function referenceSelect(label, name, types) {
  const records = referenceRecords(types);
  return `
    <div class="panel nested-panel">
      <div class="panel-head"><h2>Referensi</h2></div>
      <div class="form-grid">
        <div class="field full">
          <label>${label}</label>
          <select name="${name}">
            <option value="">Tanpa referensi</option>
            ${records.map(record => `<option value="${record.id}">${escapeHtml(referenceLabel(record))}</option>`).join("")}
          </select>
        </div>
      </div>
    </div>
  `;
}

function referenceRecords(types) {
  const records = visibleRecords();
  if (types.includes("CAC_SOURCE")) {
    const completedPrIds = new Set(state.records.filter(record => record.type === "CAC" && record.sourceId).map(record => record.sourceId));
    return records.filter(record => {
      if (record.type !== "PR") return false;
      if (completedPrIds.has(record.id)) return false;
      const source = state.records.find(item => item.id === record.sourceId);
      return (source?.type === "CAR" && source.carType === "Uang Muka") || source?.type === "SPPD";
    });
  }
  const usedSourceIds = new Set(state.records.filter(record => record.type === "PR" && record.sourceId).map(record => record.sourceId));
  return records.filter(record => {
    if (record.type === "CAC") return record.settlementType === "Kekurangan" && !usedSourceIds.has(record.id);
    return types.includes(record.type) && !usedSourceIds.has(record.id);
  });
}

function referenceLabel(record) {
  const base = `${record.register} - ${record.subject || record.description || FORM_TITLES[record.type]}`;
  if (record.type === "CAC" && record.settlementType === "Kekurangan") {
    return `${base} - Kekurangan ${formatCurrencyValue(shortageAmountFromCompletion(record), record.currency || "IDR")}`;
  }
  return base;
}

function applySigners(form) {
  const department = form.elements.department?.value || "HRDGA";
  if (form.elements.deptHead) form.elements.deptHead.value = DEPARTMENT_HEADS[department] || "";
  if (form.elements.finance) form.elements.finance.value = FIXED_SIGNERS.finance;
  if (form.elements.generalManager) form.elements.generalManager.value = FIXED_SIGNERS.generalManager;
  if (form.elements.director) form.elements.director.value = FIXED_SIGNERS.director;
}

function syncLinkedPaymentRequests(sourceRecord) {
  if (!sourceRecord || !["PO", "CAR", "SPK"].includes(sourceRecord.type)) return false;
  let changed = false;
  state.records.forEach(record => {
    if (record.type !== "PR" || record.sourceId !== sourceRecord.id) return;
    record.requestor = sourceRecord.requestor || record.requestor;
    record.rank = sourceRecord.rank || record.rank;
    record.costCenter = sourceRecord.costCenter || record.costCenter;
    record.department = sourceRecord.department || record.department;
    record.location = sourceRecord.location || record.location;
    record.currency = sourceRecord.currency || record.currency;
    record.exchangeRate = sourceRecord.exchangeRate || 1;
    record.description = sourceRecord.description || record.description;
    record.subject = sourceRecord.subject || sourceRecord.description || record.subject;
    record.vendor = sourceRecord.vendor || record.vendor;
    if (sourceRecord.vendor) {
      record.payee = sourceRecord.vendor;
      const vendor = state.vendors.find(item => item.name === sourceRecord.vendor);
      if (vendor) {
        record.bank = vendor.bank || record.bank;
        record.account = vendor.account || record.account;
      }
    }
    record.ppn = Number(sourceRecord.ppn || 0);
    record.pph = Number(sourceRecord.pph || 0);
    record.items = (sourceRecord.items || []).map(item => ({
      ...item,
      payment: paymentRequestAmount(item),
      realization: undefined
    }));
    record.total = totalItems(record.items, "normal") + record.ppn - record.pph;
    record.sourceRegister = sourceRecord.register;
    record.updatedAt = new Date().toISOString();
    changed = true;
  });
  return changed;
}

function vendorPickerField(name, label, placeholder) {
  return `
    <div class="field">
      <label>${label}</label>
      <div class="input-with-button">
        <input name="${name}" placeholder="${placeholder}" autocomplete="off">
        <button type="button" class="pick-button open-vendor-picker" data-target="${name}">...</button>
      </div>
    </div>
  `;
}

function initForms() {
  baseForm("PO", {
    heading: "Pengajuan Purchase Order",
    extra: `
      <div class="field">
        <label>Jenis PO</label>
        <select name="poType"><option>Reguler</option><option>Emergency</option></select>
      </div>
      <div class="field">
        <label>No PR Ref</label>
        <input name="prRef" placeholder="Opsional">
      </div>
      ${vendorPickerField("vendor", "Vendor", "Pilih atau ketik vendor")}`
  });
  baseForm("SPK", {
    heading: "Pengajuan Surat Perintah Kerja",
    locationBlock: locationBlock(),
    extra: `
      <div class="field">
        <label>Perihal</label>
        <input name="subject" placeholder="Perihal pekerjaan">
      </div>
      <div class="field">
        <label>Nama Pengawas</label>
        <input name="supervisor" placeholder="Nama pengawas">
      </div>
      <div class="field">
        <label>Penerima Pekerjaan</label>
        <input name="contractor" placeholder="Vendor/pelaksana">
      </div>`
  });
  baseForm("CAR", {
    heading: "Pengajuan Cash Advance Request",
    locationBlock: locationBlock(),
    extra: `
      <div class="field">
        <label>Tipe</label>
        <select name="carType">${optionList(CAR_TYPES, "Uang Muka")}</select>
      </div>
      <div class="field">
        <label>Tujuan</label>
        <input name="purpose" placeholder="Tujuan penggunaan dana">
      </div>
      <div class="field">
        <label>No Payment Ref</label>
        <input name="paymentRef" placeholder="Opsional">
      </div>`
  });
  baseForm("SPPD", {
    heading: "Pengajuan Surat Perintah Perjalanan Dinas",
    itemMode: "sppd",
    extra: `
      <div class="field">
        <label>Nama Karyawan Dinas</label>
        <input name="employeeName" placeholder="Nama karyawan yang dinas">
      </div>
      <div class="field">
        <label>Tujuan</label>
        <input name="tripDestination" placeholder="Kota / lokasi tujuan">
      </div>
      <div class="field">
        <label>Lama Perjalanan</label>
        <input name="tripDuration" placeholder="Contoh: 2 hari">
      </div>
      <div class="field">
        <label>Tanggal Berangkat</label>
        <input name="departureDate" type="date">
      </div>
      <div class="field">
        <label>Tanggal Pulang</label>
        <input name="returnDate" type="date">
      </div>
      <div class="field">
        <label>Jenis Kendaraan</label>
        <input name="transportType" placeholder="Pesawat / mobil / kereta">
      </div>
      ${companionEditor()}`
  });
  baseForm("PR", {
    heading: "Pengajuan Payment Request",
    reference: referenceSelect("Referensi PO/CAR/SPK/SPPD atau Kekurangan CAC", "sourceId", ["PO", "CAR", "SPK", "SPPD", "CAC"]),
    extra: `
      ${vendorPickerField("payee", "Payee", "Pilih atau ketik payee")}
      <div class="field">
        <label>Bank</label>
        <input name="bank" placeholder="Nama bank">
      </div>
      <div class="field">
        <label>No Rekening</label>
        <input name="account" placeholder="Nomor rekening">
      </div>`
  });
  baseForm("CAC", {
    heading: "Pertanggungjawaban Cash Advance Completion",
    itemMode: "completion",
    reference: referenceSelect("Referensi Uang Muka untuk Pertanggungjawaban", "sourceId", ["CAC_SOURCE"]),
    locationBlock: locationBlock(),
    extra: `
      <div class="field">
        <label>No Permintaan</label>
        <input name="requestNumber" placeholder="Nomor CAR/PR">
      </div>
      <div class="field">
        <label>Tanggal Permintaan</label>
        <input name="requestDate" type="date">
      </div>
      <div class="field">
        <label>Status Selisih</label>
        <input name="settlementType" value="Sesuai" readonly>
      </div>`
  });

  document.querySelectorAll(".request-form").forEach(form => {
    addItemRow(form.querySelector(".item-table"));
    const companionList = form.querySelector(".companion-list");
    if (companionList) addCompanionRow(companionList);
    form.addEventListener("click", event => {
      if (event.target.classList.contains("add-row")) addItemRow(form.querySelector(".item-table"));
      if (event.target.classList.contains("remove-row")) {
        event.target.closest("tr").remove();
        renumberRows(form.querySelector(".item-table"));
      }
      if (event.target.classList.contains("add-companion")) addCompanionRow(form.querySelector(".companion-list"));
      if (event.target.classList.contains("remove-companion")) {
        event.target.closest(".companion-row").remove();
        if (!form.querySelectorAll(".companion-row").length) addCompanionRow(form.querySelector(".companion-list"));
      }
    });
    form.addEventListener("input", event => {
      if (event.target.name === "costCenter") {
        form.elements.department.value = event.target.value;
        applySigners(form);
      }
      if (event.target.name === "department") applySigners(form);
      if (event.target.matches("[data-money]")) formatMoneyInput(event.target);
      updateFormTotal(form);
    });
    form.addEventListener("change", event => {
      if (event.target.name === "sourceId") fillFromReference(form, event.target.value);
      if (event.target.name === "payee") fillVendorBankByName(form, event.target.value);
      if (event.target.name === "costCenter") {
        form.elements.department.value = event.target.value;
        applySigners(form);
      }
      if (event.target.name === "department") applySigners(form);
    });
    form.addEventListener("submit", handleSubmit);
    form.addEventListener("reset", () => {
      delete form.dataset.editId;
      const hint = form.querySelector(".panel-head .mini");
      const submit = form.querySelector('button[type="submit"]');
      setTimeout(() => {
        if (hint) hint.textContent = "Nomor dibuat otomatis saat disimpan";
        if (submit) submit.textContent = "Simpan Pengajuan";
        form.querySelector(".item-table tbody").innerHTML = "";
        addItemRow(form.querySelector(".item-table"));
        const companions = form.querySelector(".companion-list");
        if (companions) {
          companions.innerHTML = "";
          addCompanionRow(companions);
        }
        applySigners(form);
      }, 0);
    });
  });
}

function addCompanionRow(list, value = "") {
  if (!list) return;
  const row = document.createElement("div");
  row.className = "companion-row";
  row.innerHTML = `
    <input name="companionName" value="${escapeHtml(value || "")}" placeholder="Nama karyawan pengikut">
    <button type="button" class="danger remove-companion">Hapus</button>
  `;
  list.appendChild(row);
}

function addItemRow(table, data = {}) {
  const mode = table.dataset.mode;
  const tbody = table.querySelector("tbody");
  const row = document.createElement("tr");
  row.innerHTML = mode === "sppd" ? `
    <td class="row-num"></td>
    <td><input name="itemName" value="${escapeHtml(data.name || "")}" placeholder="Detail biaya"></td>
    <td><input name="itemNote" value="${escapeHtml(data.note || "")}" placeholder="SK Perjadin / Aktual"></td>
    <td><input name="itemPeople" type="number" min="0" value="${data.people || 1}" placeholder="1"></td>
    <td><input name="itemQty" type="number" min="0" value="${data.qty || 1}" placeholder="1"></td>
    <td><input name="itemPrice" class="money-input" data-money value="${data.price ? plainNumber(data.price) : ""}" placeholder="0"></td>
    <td><button type="button" class="danger remove-row">Hapus</button></td>
  ` : mode === "completion" ? `
    <td class="row-num"></td>
    <td><input name="itemName" value="${escapeHtml(data.name || "")}" placeholder="Transaksi"></td>
    <td><input name="itemPayment" class="money-input" data-money value="${data.payment ? plainNumber(data.payment) : data.price ? plainNumber(data.price) : ""}" placeholder="0"></td>
    <td><input name="itemRealization" class="money-input" data-money value="${data.realization ? plainNumber(data.realization) : ""}" placeholder="0"></td>
    <td><button type="button" class="danger remove-row">Hapus</button></td>
  ` : `
    <td class="row-num"></td>
    <td><input name="itemName" value="${escapeHtml(data.name || "")}" placeholder="Nama item / transaksi"></td>
    <td><input name="itemPrice" class="money-input" data-money value="${data.price ? plainNumber(data.price) : ""}" placeholder="0"></td>
    <td><input name="itemQty" type="number" min="0" value="${data.qty || 1}" placeholder="1"></td>
    <td><button type="button" class="danger remove-row">Hapus</button></td>
  `;
  tbody.appendChild(row);
  renumberRows(table);
}

function renumberRows(table) {
  table.querySelectorAll("tbody tr").forEach((row, index) => row.querySelector(".row-num").textContent = index + 1);
  updateFormTotal(table.closest("form"));
}

function collectItems(form) {
  const mode = form.querySelector(".item-table").dataset.mode;
  return [...form.querySelectorAll(".item-table tbody tr")].map(row => {
    const get = name => row.querySelector(`[name="${name}"]`)?.value || "";
    if (mode === "sppd") {
      return {
        name: get("itemName"),
        note: get("itemNote"),
        people: Number(get("itemPeople") || 0),
        qty: Number(get("itemQty") || 0),
        price: parseMoney(get("itemPrice"))
      };
    }
    if (mode === "completion") {
      return {
        name: get("itemName"),
        payment: parseMoney(get("itemPayment")),
        realization: parseMoney(get("itemRealization")),
        qty: 1
      };
    }
    return {
      name: get("itemName"),
      price: parseMoney(get("itemPrice")),
      qty: Number(get("itemQty") || 0)
    };
  }).filter(item => item.name || item.price || item.payment || item.realization);
}

function collectCompanions(form) {
  return [...form.querySelectorAll('[name="companionName"]')]
    .map(input => input.value.trim())
    .filter(Boolean);
}

function validateRequiredForm(form, items) {
  const type = form.dataset.type;
  const missing = [];
  (REQUIRED_FIELDS[type] || []).forEach(([name, label]) => {
    const value = form.elements[name]?.value;
    if (!String(value || "").trim()) missing.push(label);
  });

  if (["PO", "CAR", "PR", "SPPD"].includes(type)) {
    const tableRows = [...form.querySelectorAll(".item-table tbody tr")];
    const usedRows = tableRows.filter(row => {
      const name = row.querySelector('[name="itemName"]')?.value?.trim();
      const price = parseMoney(row.querySelector('[name="itemPrice"]')?.value);
      return name || price;
    });
    if (!usedRows.length) {
      missing.push("Item / transaksi");
      missing.push("Harga");
    } else {
      const invalidRow = usedRows.find(row => {
        const name = row.querySelector('[name="itemName"]')?.value?.trim();
        const price = parseMoney(row.querySelector('[name="itemPrice"]')?.value);
        return !name || price <= 0;
      });
      if (invalidRow) missing.push("Item / transaksi dan harga harus terisi di setiap baris yang dipakai");
    }
  }

  if (missing.length) {
    alert(`Mohon lengkapi field wajib:\n- ${[...new Set(missing)].join("\n- ")}`);
    return false;
  }
  return true;
}

function updateFormTotal(form) {
  const items = collectItems(form);
  const mode = form.querySelector(".item-table").dataset.mode;
  const subtotal = totalItems(items, mode);
  const ppn = parseMoney(form.elements.ppn?.value);
  const pph = parseMoney(form.elements.pph?.value);
  const total = subtotal + ppn - pph;
  const currency = form.elements.currency?.value || "IDR";
  const label = form.querySelector(".table-total");
  if (label) label.textContent = `Subtotal: ${formatCurrencyValue(subtotal, currency)} | PPN: ${formatCurrencyValue(ppn, currency)} | PPh: ${formatCurrencyValue(pph, currency)} | Total: ${formatCurrencyValue(total, currency)}`;
  updateSettlementType(form);
}

function updateSettlementType(form) {
  if (form.dataset.type !== "CAC" || !form.elements.settlementType) return;
  form.elements.settlementType.value = settlementFromItems(collectItems(form));
}

function fillFromReference(form, sourceId) {
  const source = state.records.find(record => record.id === sourceId);
  if (!source) return;
  form.elements.requestor.value = source.requestor || "";
  form.elements.rank.value = source.rank || "Staff";
  form.elements.costCenter.value = source.costCenter || "HRDGA";
  form.elements.department.value = source.department || source.costCenter || "HRDGA";
  form.elements.location.value = source.location || "Head Office";
  form.elements.description.value = source.description || source.subject || "";
  if (form.dataset.type === "PR" && form.elements.payee) {
    form.elements.payee.value = source.vendor || source.payee || "";
    fillVendorBankByName(form, form.elements.payee.value);
  }
  if (form.elements.currency) form.elements.currency.value = source.currency || "IDR";
  if (form.elements.exchangeRate) form.elements.exchangeRate.value = source.exchangeRate ? plainNumber(source.exchangeRate) : "1";
  if (form.elements.ppn) form.elements.ppn.value = source.ppn ? plainNumber(source.ppn) : "";
  if (form.elements.pph) form.elements.pph.value = source.pph ? plainNumber(source.pph) : "";
  if (form.elements.requestNumber) form.elements.requestNumber.value = source.register;
  if (form.elements.requestDate) form.elements.requestDate.value = source.date || "";
  applySigners(form);
  const table = form.querySelector(".item-table");
  table.querySelector("tbody").innerHTML = "";
  if (form.dataset.type === "PR" && source.type === "CAC" && source.settlementType === "Kekurangan") {
    addItemRow(table, {
      name: `Pembayaran kekurangan ${source.sourceRegister || source.register}`,
      price: shortageAmountFromCompletion(source),
      qty: 1
    });
    form.elements.description.value = `Pembayaran kekurangan realisasi ${source.sourceRegister || source.register}`;
  } else if (form.dataset.type === "PR" && source.type === "SPPD") {
    source.items.forEach(item => addItemRow(table, {
      name: item.name,
      price: paymentRequestAmount(item),
      qty: 1
    }));
  } else {
    source.items.forEach(item => addItemRow(table, form.dataset.type === "CAC" && source.type === "PR" ? {
      ...item,
      payment: paymentRequestAmount(item)
    } : item));
  }
  updateFormTotal(form);
}

function handleSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const type = form.dataset.type;
  const items = collectItems(form);
  if (!validateRequiredForm(form, items)) return;
  if (!items.length) {
    alert("Tambahkan minimal satu rincian item/transaksi.");
    return;
  }
  const editId = form.dataset.editId;
  const existingRecord = editId ? state.records.find(item => item.id === editId) : null;
  const record = {
    id: existingRecord?.id || makeId(),
    type,
    register: existingRecord?.register || nextRegister(type, data.date),
    createdAt: existingRecord?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    createdByEmail: existingRecord?.createdByEmail || currentUser.email || "",
    createdByRole: existingRecord?.createdByRole || currentUser.role || "user",
    items,
    ...data
  };
  const source = data.sourceId ? state.records.find(item => item.id === data.sourceId) : null;
  record.sourceRegister = source?.register || "";
  record.exchangeRate = parseMoney(data.exchangeRate || 1) || 1;
  record.ppn = parseMoney(data.ppn);
  record.pph = parseMoney(data.pph);
  record.total = totalItems(items, type === "CAC" ? "completion" : type === "SPPD" ? "sppd" : "normal") + record.ppn - record.pph;
  if (type === "CAC") {
    record.settlementType = settlementFromItems(items);
    record.shortageAmount = shortageAmountFromCompletion(record);
  }
  if (type === "SPPD") {
    record.companions = collectCompanions(form);
  }
  record.subject = data.subject || data.purpose || data.carType || data.description || FORM_TITLES[type];
  if (type === "PR") {
    record.payee = payeeNameForRecord(record, source);
    record.approval = existingRecord?.approval?.status === "revised"
      ? resetApprovalForResubmission(record)
      : createApproval(record, existingRecord?.approval);
  }
  if (existingRecord) {
    state.records = state.records.map(item => item.id === existingRecord.id ? record : item);
  } else {
    state.records.unshift(record);
  }
  syncLinkedPaymentRequests(record);

  saveState();
  rebuildReferenceForms();
  byId("printArea").innerHTML = "";
  byId("printArea").style.display = "none";
  form.reset();
  delete form.dataset.editId;
  form.querySelector(".item-table tbody").innerHTML = "";
  addItemRow(form.querySelector(".item-table"));
  clearTransactionDraft(type);
  hideTransactionForm(type);
  showView(type.toLowerCase());
  renderTransactionResults(type);
}

function draftState() {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY)) || {};
  } catch {
    return {};
  }
}

function saveDraftState(drafts) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(drafts || {}));
}

function clearTransactionDraft(type) {
  const drafts = draftState();
  delete drafts[type];
  saveDraftState(drafts);
}

function transactionForm(type) {
  return byId(type.toLowerCase())?.querySelector("form.request-form") || null;
}

function collectFormDraft(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  return {
    ...data,
    items: collectItems(form),
    companions: form.dataset.type === "SPPD" ? collectCompanions(form) : []
  };
}

function applyFormDraft(form, draft) {
  if (!form || !draft) return;
  Object.entries(draft).forEach(([key, value]) => {
    if (["items", "companions"].includes(key)) return;
    setElementValue(form, key, value);
  });
  const table = form.querySelector(".item-table");
  if (table) {
    table.querySelector("tbody").innerHTML = "";
    (draft.items?.length ? draft.items : [{}]).forEach(item => addItemRow(table, item));
  }
  const companions = form.querySelector(".companion-list");
  if (companions) {
    companions.innerHTML = "";
    (draft.companions?.length ? draft.companions : [""]).forEach(name => addCompanionRow(companions, name));
  }
  applySigners(form);
  updateFormTotal(form);
}

function showTransactionForm(type, useDraft = true) {
  const form = transactionForm(type);
  if (!form) return;
  form.classList.remove("is-hidden");
  form.scrollIntoView({ behavior: "smooth", block: "start" });
  if (!form.dataset.editId && useDraft) {
    const draft = draftState()[type];
    if (draft) applyFormDraft(form, draft);
  }
}

function hideTransactionForm(type) {
  const form = transactionForm(type);
  if (form) form.classList.add("is-hidden");
}

function newTransaction(type) {
  const form = transactionForm(type);
  if (!form) return;
  form.reset();
  delete form.dataset.editId;
  setTimeout(() => {
    const hint = form.querySelector(".panel-head .mini");
    const submit = form.querySelector('button[type="submit"]');
    if (hint) hint.textContent = "Nomor dibuat otomatis saat disimpan";
    if (submit) submit.textContent = "Simpan Pengajuan";
    showTransactionForm(type);
  }, 0);
}

function saveTransactionDraft(type) {
  const form = transactionForm(type);
  if (!form || form.classList.contains("is-hidden")) {
    alert("Klik New terlebih dahulu untuk membuka form.");
    return;
  }
  const drafts = draftState();
  drafts[type] = collectFormDraft(form);
  saveDraftState(drafts);
  alert("Draft tersimpan di browser ini.");
}

function submitTransaction(type) {
  const form = transactionForm(type);
  if (!form || form.classList.contains("is-hidden")) {
    alert("Klik New terlebih dahulu untuk membuka form.");
    return;
  }
  form.requestSubmit();
}

function recordDateInRange(record, start, end) {
  const date = String(record.date || "").slice(0, 10);
  if (!date) return false;
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}

function renderTransactionResults(type) {
  const viewId = type.toLowerCase();
  const results = byId(`${viewId}SearchResults`);
  if (!results) return;
  const location = byId(`${viewId}SearchLocation`)?.value || "ALL";
  const department = byId(`${viewId}SearchDepartment`)?.value || "ALL";
  const start = byId(`${viewId}SearchStart`)?.value || "";
  const end = byId(`${viewId}SearchEnd`)?.value || "";
  const records = visibleRecords().filter(record => {
    if (record.type !== type) return false;
    if (location !== "ALL" && record.location !== location) return false;
    if (department !== "ALL" && record.department !== department) return false;
    return recordDateInRange(record, start, end);
  });
  results.innerHTML = recordCards(records, {
    selectable: true,
    selectName: `${viewId}SelectedRecord`
  });
}

function closeSelectedTransaction(type) {
  const view = byId(type.toLowerCase());
  const selected = view?.querySelector(".transaction-record-select:checked");
  if (!selected) {
    alert("Pilih dokumen transaksi dari hasil search terlebih dahulu.");
    return;
  }
  const record = visibleRecords().find(item => item.id === selected.value);
  if (!record) return;
  if (!confirm(`Close Order akan menghapus ${record.register}. Lanjutkan?`)) return;
  state.records = state.records.filter(item => item.id !== selected.value);
  saveState();
  rebuildReferenceForms();
  showView(type.toLowerCase());
  renderTransactionResults(type);
}

function rebuildReferenceForms() {
  const currentView = document.querySelector(".view.active")?.id || "dashboard";
  initForms();
  showView(currentView);
}

function vendorCards(vendors, forPicker = false) {
  if (!vendors.length) return `<div class="empty">Belum ada vendor atau payee.</div>`;
  return vendors.map(vendor => `
    <article class="record-card">
      <div>
        <strong>${escapeHtml(vendor.name)}</strong>
        <div class="record-meta">${escapeHtml(vendor.bank || "-")} | ${escapeHtml(vendor.account || "-")} | ${escapeHtml(vendor.phone || "-")}</div>
        <div class="record-meta">${escapeHtml(vendor.address || "")}${vendor.npwp ? ` | NPWP: ${escapeHtml(vendor.npwp)}` : ""}</div>
      </div>
      <div class="record-actions">
        ${forPicker ? `<button class="primary choose-vendor" data-id="${vendor.id}" type="button">Pilih</button>` : `<button class="ghost edit-vendor" data-id="${vendor.id}" type="button">Edit</button><button class="danger delete-vendor" data-id="${vendor.id}" type="button">Hapus</button>`}
      </div>
    </article>
  `).join("");
}

function renderVendors() {
  const list = byId("vendorList");
  const search = (byId("vendorListSearch")?.value || "").toLowerCase();
  const vendors = (state.vendors || []).filter(vendor => {
    const haystack = `${vendor.name} ${vendor.bank} ${vendor.account} ${vendor.phone} ${vendor.address} ${vendor.npwp}`.toLowerCase();
    return haystack.includes(search);
  });
  if (list) list.innerHTML = vendorCards(vendors);
  renderVendorChoices();
}

function renderVendorChoices() {
  const choices = byId("vendorChoices");
  const search = (byId("vendorSearch")?.value || "").toLowerCase();
  if (!choices) return;
  const vendors = (state.vendors || []).filter(vendor => {
    const haystack = `${vendor.name} ${vendor.bank} ${vendor.account} ${vendor.phone} ${vendor.npwp}`.toLowerCase();
    return haystack.includes(search);
  });
  choices.innerHTML = vendorCards(vendors, true);
}

function openVendorModal(targetName) {
  activeVendorTarget = targetName;
  byId("vendorSearch").value = "";
  renderVendorChoices();
  byId("vendorModal").classList.add("open");
  byId("vendorModal").setAttribute("aria-hidden", "false");
  byId("vendorSearch").focus();
}

function closeVendorModal() {
  byId("vendorModal").classList.remove("open");
  byId("vendorModal").setAttribute("aria-hidden", "true");
  activeVendorTarget = null;
}

function applyVendorToActiveForm(vendorId) {
  const vendor = state.vendors.find(item => item.id === vendorId);
  const form = document.querySelector(".view.active form.request-form");
  if (!vendor || !form || !activeVendorTarget) return;
  if (form.elements[activeVendorTarget]) form.elements[activeVendorTarget].value = vendor.name || "";
  if (activeVendorTarget === "payee") {
    if (form.elements.bank) form.elements.bank.value = vendor.bank || "";
    if (form.elements.account) form.elements.account.value = vendor.account || "";
  }
  if (activeVendorTarget === "vendor") {
    if (form.elements.bank && !form.elements.bank.value) form.elements.bank.value = vendor.bank || "";
    if (form.elements.account && !form.elements.account.value) form.elements.account.value = vendor.account || "";
  }
  closeVendorModal();
}

function fillVendorBankByName(form, name) {
  const vendor = state.vendors.find(item => item.name === name);
  if (!vendor) return;
  if (form.elements.bank) form.elements.bank.value = vendor.bank || "";
  if (form.elements.account) form.elements.account.value = vendor.account || "";
}

function vendorNameByPaymentInfo(bank, account) {
  const clean = value => String(value || "").replace(/\s+/g, "").toLowerCase();
  const targetAccount = clean(account);
  const targetBank = clean(bank);
  const vendor = state.vendors.find(item => {
    const sameAccount = targetAccount && clean(item.account) === targetAccount;
    const sameBank = !targetBank || clean(item.bank) === targetBank;
    return sameAccount && sameBank;
  });
  return vendor?.name || "";
}

function payeeNameForRecord(record, source) {
  return record.payee
    || vendorNameByPaymentInfo(record.bank, record.account)
    || source?.vendor
    || source?.payee
    || "";
}

function handleVendorSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const vendor = {
    id: data.id || makeId(),
    name: data.name,
    phone: data.phone,
    address: data.address,
    account: data.account,
    bank: data.bank,
    npwp: data.npwp
  };
  const index = state.vendors.findIndex(item => item.id === vendor.id);
  if (index >= 0) state.vendors[index] = vendor;
  else state.vendors.unshift(vendor);
  form.reset();
  saveState();
}

function renderDashboard() {
  const month = byId("dashboardMonth")?.value || "ALL";
  const dashboardRecords = filterByMonth(visibleRecords(), month);
  const count = type => dashboardRecords.filter(record => record.type === type).length;
  const prPaymentTotal = dashboardRecords
    .filter(record => record.type === "PR")
    .reduce((sum, record) => sum + Number(record.total || 0), 0);
  const approvalRecords = filterByMonth(state.records.filter(record => record.type === "PR"), month);
  const pendingApproval = approvalRecords.filter(record => {
    const step = nextApprovalStep(record);
    if (!step) return false;
    return isAdmin() || isCurrentApproverForStep(record, step.key);
  }).length;
  const doneApproval = approvalRecords.filter(record => {
    if (isAdmin()) return record.approval?.status === "approved";
    return hasApprovedByCurrentUser(record);
  }).length;
  byId("metricTotal").textContent = dashboardRecords.length;
  byId("metricPO").textContent = count("PO");
  byId("metricCAR").textContent = count("CAR");
  byId("metricSPPD").textContent = count("SPPD");
  byId("metricPR").textContent = count("PR");
  byId("metricPRTotal").textContent = formatCurrencyValue(prPaymentTotal, "IDR");
  byId("metricApprovalPending").textContent = pendingApproval;
  byId("metricApprovalDone").textContent = doneApproval;
}

function renderRecords() {
  const filter = byId("recordFilter")?.value || "ALL";
  const selectedMonth = byId("recordMonth")?.value || "ALL";
  const selectedDepartment = byId("recordDepartment")?.value || "ALL";
  const selectedLocation = byId("recordLocation")?.value || "ALL";
  const baseRecords = visibleRecords();
  const byForm = filter === "ALL" ? baseRecords : baseRecords.filter(record => record.type === filter);
  const byDepartment = selectedDepartment === "ALL" ? byForm : byForm.filter(record => record.department === selectedDepartment);
  const byLocation = selectedLocation === "ALL" ? byDepartment : byDepartment.filter(record => record.location === selectedLocation);
  const records = filterByMonth(byLocation, selectedMonth);
  byId("allRecords").innerHTML = recordCards(records);
}

function approvalSummary(record) {
  if (record.type !== "PR") return "";
  const approval = record.approval || createApproval(record);
  const badgeClass = approval.status === "approved" ? "done" : approval.status === "rejected" ? "rejected" : approval.status === "revised" ? "revised" : "";
  return `
    <div class="approval-box">
      <span class="approval-badge ${badgeClass}">${escapeHtml(approvalLabel(record))}</span>
      <div class="approval-steps">
        ${approval.steps.map(step => `
          <span class="approval-step ${step.status === "approved" ? "done" : step.status === "rejected" ? "rejected" : step.status === "revised" ? "revised" : ""}">
            ${escapeHtml(step.label)}: ${escapeHtml(step.status === "approved" ? `Approved ${formatDate(step.approvedAt)} ${step.approvedByEmail ? `oleh ${step.approvedByEmail}` : ""}` : step.status === "rejected" ? `Rejected ${formatDate(step.approvedAt)} ${step.approvedByEmail ? `oleh ${step.approvedByEmail}` : ""}` : step.status === "revised" ? `Revise ${formatDate(step.approvedAt)} ${step.approvedByEmail ? `oleh ${step.approvedByEmail}` : ""}` : "Pending")}
          </span>
        `).join("")}
      </div>
    </div>
  `;
}

function approvalAction(record) {
  const step = nextApprovalStep(record);
  if (!canApproveRecord(record) || !step) return "";
  return `
    <button class="primary approve-record" data-id="${record.id}" type="button">Approve ${escapeHtml(step.label)}</button>
    <button class="danger reject-record" data-id="${record.id}" type="button">Reject</button>
    <button class="secondary revise-record" data-id="${record.id}" type="button">Revise</button>
  `;
}

function recordCards(records, options = {}) {
  if (!records.length) return `<div class="empty">Belum ada record.</div>`;
  return records.map(record => `
    <article class="record-card">
      <div>
        ${options.selectable ? `<label class="record-select-line"><input class="transaction-record-select" type="radio" name="${escapeHtml(options.selectName || "selectedRecord")}" value="${escapeHtml(record.id)}"> Pilih dokumen</label>` : ""}
        <strong>${escapeHtml(FORM_TITLES[record.type])} - ${escapeHtml(record.register)}</strong>
        <div class="record-meta">${escapeHtml(formatDate(record.date))} | ${escapeHtml(record.requestor || "-")} | ${escapeHtml(record.location || "-")} | ${formatCurrencyValue(record.total, record.currency || "IDR")}</div>
        ${isAdmin() && record.createdByEmail ? `<div class="record-meta">Dibuat oleh: ${escapeHtml(record.createdByEmail)}</div>` : ""}
        ${isAdmin() && !record.createdByEmail ? `<div class="record-meta">Data lama: belum ada pemilik user</div>` : ""}
        <div class="record-meta">${escapeHtml(record.subject || record.description || "")}</div>
        ${approvalSummary(record)}
      </div>
      <div class="record-actions">
        ${approvalAction(record)}
        ${canEditRecord(record) ? `<button class="ghost edit-record" data-id="${record.id}">Edit</button>` : ""}
        <button class="ghost preview-record" data-id="${record.id}">Preview</button>
        <button class="secondary print-record" data-id="${record.id}">Print / PDF</button>
      </div>
    </article>
  `).join("");
}

function approveRecord(id) {
  const record = state.records.find(item => item.id === id);
  if (!record || record.type !== "PR") return;
  record.approval = createApproval(record, record.approval);
  const step = nextApprovalStep(record);
  if (!step) return;
  if (!canApproveRecord(record)) {
    alert("Dokumen ini belum berada pada tahap approval akun Anda.");
    return;
  }
  step.status = "approved";
  step.approvedAt = new Date().toISOString();
  step.approvedByEmail = currentUser.email || "administrator";
  const upcoming = nextApprovalStep(record);
  record.approval.status = upcoming ? `pending_${upcoming.key}` : "approved";
  record.updatedAt = new Date().toISOString();
  saveState();
}

function setApprovalDecision(id, decision) {
  const record = state.records.find(item => item.id === id);
  if (!record || record.type !== "PR") return;
  record.approval = createApproval(record, record.approval);
  const step = nextApprovalStep(record);
  if (!step || !canApproveRecord(record)) {
    alert("Dokumen ini belum berada pada tahap approval akun Anda.");
    return;
  }
  const label = decision === "rejected" ? "reject" : "revise";
  if (!confirm(`Yakin ingin ${label} pengajuan ini?`)) return;
  step.status = decision;
  step.approvedAt = new Date().toISOString();
  step.approvedByEmail = currentUser.email || "administrator";
  record.approval.status = decision;
  record.approval.decisionAt = new Date().toISOString();
  record.approval.decisionByEmail = currentUser.email || "administrator";
  record.updatedAt = new Date().toISOString();
  saveState();
}

function renderPrint(id, targetId = "printArea") {
  const record = visibleRecords().find(item => item.id === id);
  if (!record) return;
  activePrintId = id;
  byId(targetId).innerHTML = printTemplate(record);
}

function openPreviewModal(id) {
  renderPrint(id, "previewContent");
  byId("previewModal").classList.add("open");
  byId("previewModal").setAttribute("aria-hidden", "false");
}

function closePreviewModal() {
  byId("previewModal").classList.remove("open");
  byId("previewModal").setAttribute("aria-hidden", "true");
  byId("previewContent").innerHTML = "";
}

function printRecord(id) {
  renderPrint(id);
  byId("printArea").style.display = "block";
  requestAnimationFrame(() => {
    requestAnimationFrame(() => window.print());
  });
}

function setElementValue(form, name, value) {
  if (!form.elements[name]) return;
  form.elements[name].value = value ?? "";
}

function populateFormForEdit(record) {
  const viewId = record.type.toLowerCase();
  if (!byId(viewId)) return;
  showView(viewId);
  const form = byId(viewId).querySelector("form.request-form");
  if (!form) return;
  showTransactionForm(record.type, false);
  form.dataset.editId = record.id;
  form.querySelector(".panel-head .mini").textContent = `Mode edit: ${record.register}`;
  form.querySelector('button[type="submit"]').textContent = "Update Pengajuan";

  if (record.sourceId && form.elements.sourceId && ![...form.elements.sourceId.options].some(option => option.value === record.sourceId)) {
    const source = state.records.find(item => item.id === record.sourceId);
    const option = document.createElement("option");
    option.value = record.sourceId;
    option.textContent = source ? referenceLabel(source) : record.sourceRegister || "Referensi lama";
    form.elements.sourceId.appendChild(option);
  }

  Object.entries(record).forEach(([key, value]) => {
    if (["items", "ppn", "pph", "exchangeRate", "companions"].includes(key)) return;
    setElementValue(form, key, value);
  });
  setElementValue(form, "exchangeRate", record.exchangeRate ? plainNumber(record.exchangeRate) : "1");
  setElementValue(form, "ppn", record.ppn ? plainNumber(record.ppn) : "");
  setElementValue(form, "pph", record.pph ? plainNumber(record.pph) : "");
  applySigners(form);

  const table = form.querySelector(".item-table");
  table.querySelector("tbody").innerHTML = "";
  (record.items || []).forEach(item => addItemRow(table, item));
  if (!record.items?.length) addItemRow(table);
  const companions = form.querySelector(".companion-list");
  if (companions) {
    companions.innerHTML = "";
    const companionValues = Array.isArray(record.companions)
      ? record.companions
      : String(record.companions || "").split(",").map(item => item.trim()).filter(Boolean);
    (companionValues.length ? companionValues : [""]).forEach(name => addCompanionRow(companions, name));
  }
  updateFormTotal(form);
  form.scrollIntoView({ behavior: "smooth" });
}

function metaRow(label, value) {
  return `<tr><td>${escapeHtml(label)}</td><td>: ${escapeHtml(value || "")}</td></tr>`;
}

function printTemplate(record) {
  if (record.type === "PO") return poPrintTemplate(record);
  if (record.type === "CAR") return carPrintTemplate(record);
  if (record.type === "SPPD") return sppdPrintTemplate(record);
  if (record.type === "PR") return prPrintTemplate(record);
  return genericPrintTemplate(record);
}

function printHeaderBlock() {
  return `
    <div class="print-header">
      <img class="print-logo" src="assets/logo-puri.jpg" onerror="this.onerror=null;this.src='Logo%20Puri.jpg';" alt="">
      <div class="company-detail">
        <div class="company-name">PT. Puri Prima Persada</div>
        <div>SEQUIS TOWER Lt. 6, Jalan Jendral Sudirman Kav. 71, Jakarta</div>
        <div>Phone: (021) 2524073 | Email: puriprimapersada@gmail.com</div>
        <div>NPWP: 22.499.417.8-012.000</div>
      </div>
    </div>
  `;
}

function printFooterBlock() {
  return `
    <div class="print-footer">
      <strong>PT. PURI PRIMA PERSADA</strong><br>
      SEQUIS TOWER Lt. 6, Jalan Jendral Sudirman Kav. 71, Jakarta<br>
      Phone: (021) 2524073 | Email: puriprimapersada@gmail.com
    </div>
  `;
}

function approvalPrintBlock(record) {
  if (record.type !== "PR") return "";
  const approval = record.approval || createApproval(record);
  const printStatus = status => {
    if (status === "approved") return "Approved";
    if (status === "rejected") return "Rejected";
    if (status === "revised") return "Revise";
    return "Pending";
  };
  return `
    <div class="section-label">Approval Status</div>
    <table class="print-table approval-print-table">
      <thead>
        <tr>
          <th>Tahap</th>
          <th>Nama</th>
          <th>Status</th>
          <th>Tanggal</th>
        </tr>
      </thead>
      <tbody>
        ${approval.steps.map(step => `
          <tr>
            <td>${escapeHtml(step.label)}</td>
            <td>${escapeHtml(step.name || "")}</td>
            <td>${escapeHtml(printStatus(step.status))}</td>
            <td>${escapeHtml(step.approvedAt ? formatDate(step.approvedAt) : "-")}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function poPrintTemplate(record) {
  const tax = taxSummary(record);
  return `
    <div class="print-sheet po-sheet">
      ${printHeaderBlock()}
      <div class="po-title-row">
        <div>
          <div class="print-title left-title">Purchase Order</div>
          <div class="mini">Dokumen pemesanan barang atau jasa</div>
        </div>
        <table class="meta-table po-number-box">
          ${metaRow("No. PO", record.register)}
          ${metaRow("Tanggal", formatDate(record.date))}
          ${metaRow("Jenis PO", record.poType)}
          ${metaRow("No PR Ref", record.prRef || "-")}
        </table>
      </div>
      <div class="po-party-grid">
        <div class="border-box">
          <strong>Vendor</strong>
          <div>${escapeHtml(record.vendor || "-")}</div>
        </div>
        <div class="border-box">
          <strong>Pengajuan</strong>
          <div>${escapeHtml(record.requestor || "-")} | ${escapeHtml(record.department || "-")}</div>
          <div>${escapeHtml(record.location || "-")}</div>
          <div>${escapeHtml(record.currency || "IDR")} | Kurs ${plainNumber(record.exchangeRate || 1)}</div>
        </div>
      </div>
      ${poItemTable(record)}
      <div class="section-label">Catatan</div>
      <div class="note-box">${escapeHtml(record.description || "")}</div>
      ${taxLines(record, tax)}
      ${signatureBlock(record)}
      ${printFooterBlock()}
    </div>
  `;
}

function carPrintTemplate(record) {
  const tax = taxSummary(record);
  return `
    <div class="print-sheet car-sheet">
      <div class="car-title">Cash Advance Request</div>
      <div class="car-subtitle">PT. Puri Prima Persada</div>
      <div class="car-meta-grid">
        <table class="meta-table">
          ${metaRow("Tipe", record.carType)}
          ${metaRow("Tujuan", record.purpose)}
          ${metaRow("Keterangan", record.description)}
          ${metaRow("Total Permintaan", formatCurrencyValue(tax.total, record.currency || "IDR"))}
        </table>
        <table class="meta-table">
          ${metaRow("No. Permintaan", record.register)}
          ${metaRow("Tanggal Permintaan", formatDate(record.date))}
          ${metaRow("Yang Mengajukan", record.requestor)}
          ${metaRow("Rank", record.rank)}
          ${metaRow("Departement", record.department)}
        </table>
      </div>
      ${scheduleTable(record)}
      ${carTransactionTable(record)}
      ${taxLines(record, tax)}
      ${signatureBlock(record)}
      ${printFooterBlock()}
    </div>
  `;
}

function sppdPrintTemplate(record) {
  const total = totalItems(record.items || [], "sppd");
  const companions = Array.isArray(record.companions)
    ? record.companions.join(", ")
    : record.companions || "Nihil";
  return `
    <div class="print-sheet sppd-sheet">
      <div class="sppd-top">
        <img class="print-logo" src="assets/logo-puri.jpg" onerror="this.onerror=null;this.src='Logo%20Puri.jpg';" alt="">
        <table class="meta-table sppd-number-box">
          ${metaRow("Nomor Surat", record.register)}
          ${metaRow("Tanggal", formatDate(record.date))}
        </table>
      </div>
      <div class="sppd-title-band">
        <div>BIAYA PERJALANAN DINAS (SPPD) KARYAWAN</div>
        <div>PT. PURI PRIMA PERSADA</div>
      </div>
      <table class="meta-table sppd-info-table">
        ${metaRow("Nama Karyawan Dinas", record.employeeName || record.requestor)}
        ${metaRow("Jabatan", record.rank)}
        ${metaRow("Unit Kerja (HO / Operation)", record.location)}
        ${metaRow("Tujuan", record.tripDestination)}
        ${metaRow("Keperluan SPPD", record.description)}
        ${metaRow("Lama Perjalanan", record.tripDuration)}
        ${metaRow("Tanggal Berangkat", formatDate(record.departureDate))}
        ${metaRow("Tanggal Pulang", formatDate(record.returnDate))}
        ${metaRow("Jenis Kendaraan", record.transportType)}
        ${metaRow("Karyawan Pengikut", companions || "Nihil")}
      </table>
      <div class="sppd-intro">Dengan ini mengajukan Biaya Perjalanan Dinas dengan rincian sebagai berikut:</div>
      ${sppdItemTable(record)}
      <table class="print-table sppd-total-table">
        <tbody>
          <tr>
            <td>Total Perjalanan Dinas:</td>
            <td class="money">${formatCurrencyValue(total, record.currency || "IDR")}</td>
          </tr>
          <tr class="sppd-red-row">
            <td>Total Yang Diterima:</td>
            <td class="money">${formatCurrencyValue(total, record.currency || "IDR")}</td>
          </tr>
        </tbody>
      </table>
      ${signatureBlock(record)}
      ${printFooterBlock()}
    </div>
  `;
}

function prPrintTemplate(record) {
  const tax = taxSummary(record);
  const source = record.sourceId ? state.records.find(item => item.id === record.sourceId) : null;
  const payeeName = payeeNameForRecord(record, source);
  return `
    <div class="print-sheet pr-sheet">
      <div class="pr-heading">
        <div>
          <div class="print-title left-title">Request for Payment</div>
          <div class="mini">Please attach all relevant supporting documents</div>
        </div>
        <table class="meta-table pr-number-box">
          ${metaRow("Form No", record.register)}
          ${metaRow("Date", formatDate(record.date))}
          ${metaRow("Reference", source?.register || record.sourceRegister || "-")}
        </table>
      </div>
      <div class="pr-payee-box">
        <table class="meta-table">
          ${metaRow("Payee", payeeName)}
          ${metaRow("Bank", record.bank)}
          ${metaRow("No Rekening", record.account)}
          ${metaRow("Currency", record.currency || "IDR")}
          ${metaRow("Kurs", plainNumber(record.exchangeRate || 1))}
        </table>
        <table class="meta-table">
          ${metaRow("Requestor", record.requestor)}
          ${metaRow("Department", record.department)}
          ${metaRow("Cost Center", record.costCenter)}
          ${metaRow("Location", record.location)}
          ${metaRow("Description", record.description)}
        </table>
      </div>
      ${prPaymentTable(record)}
      ${taxLines(record, tax)}
      ${approvalPrintBlock(record)}
      ${signatureBlock(record)}
      ${printFooterBlock()}
    </div>
  `;
}

function genericPrintTemplate(record) {
  const tax = taxSummary(record);
  const source = record.sourceId ? state.records.find(item => item.id === record.sourceId) : null;
  return `
    <div class="print-sheet">
      ${printHeaderBlock()}
      <div class="print-title">${escapeHtml(FORM_TITLES[record.type])}</div>
      <div class="print-meta">
        <table class="meta-table">
          ${metaRow(record.type === "CAC" ? "Nama" : "Yang Mengajukan", record.requestor)}
          ${metaRow("Rank", record.rank)}
          ${metaRow("Cost Center", record.costCenter)}
          ${metaRow("Departemen", record.department)}
          ${metaRow("Lokasi", record.location)}
          ${metaRow("Mata Uang", record.currency || "IDR")}
          ${metaRow("Kurs", plainNumber(record.exchangeRate || 1))}
          ${record.type === "SPK" ? metaRow("Perihal", record.subject) : ""}
          ${record.type === "PO" ? metaRow("Jenis PO", record.poType) : ""}
          ${record.type === "CAR" ? metaRow("Tipe", record.carType) + metaRow("Tujuan", record.purpose) : ""}
          ${record.type === "PR" ? metaRow("Payee", record.payee) + metaRow("Bank", record.bank) + metaRow("No Rekening", record.account) : ""}
        </table>
        <table class="meta-table">
          ${metaRow(`No. ${record.type === "CAC" ? "Pengembalian" : "Register"}`, record.register)}
          ${metaRow("Tanggal", formatDate(record.date))}
          ${metaRow("Referensi", source?.register || record.sourceRegister || record.prRef || record.paymentRef || record.requestNumber || "")}
          ${record.requestDate ? metaRow("Tanggal Permintaan", formatDate(record.requestDate)) : ""}
          ${record.startDate ? metaRow("Start Date", formatDate(record.startDate)) : ""}
          ${record.closeDate ? metaRow("Close Date", formatDate(record.closeDate)) : ""}
          ${record.remark ? metaRow("Remark", record.remark) : ""}
        </table>
      </div>
      <div class="section-label">Keterangan</div>
      <div class="note-box">${escapeHtml(record.description || record.subject || "")}</div>
      ${record.type === "SPK" ? spkDetail(record) : itemTable(record)}
      ${taxLines(record, tax)}
      ${signatureBlock(record)}
      ${printFooterBlock()}
    </div>
  `;
}

function sppdItemTable(record) {
  return `
    <table class="print-table sppd-cost-table">
      <thead>
        <tr>
          <th style="width:34px">No</th>
          <th>Detail Biaya</th>
          <th style="width:160px">Keterangan</th>
          <th style="width:54px">x Orang</th>
          <th style="width:54px">x Qty</th>
          <th style="width:120px">@ Biaya</th>
          <th style="width:130px">Total Biaya</th>
        </tr>
      </thead>
      <tbody>
        ${(record.items || []).map((item, index) => {
          const total = paymentRequestAmount(item);
          return `<tr>
            <td class="num">${index + 1}</td>
            <td>${escapeHtml(item.name || "")}</td>
            <td>${escapeHtml(item.note || "")}</td>
            <td class="num">${plainNumber(item.people || 1)}</td>
            <td class="num">${plainNumber(item.qty || 1)}</td>
            <td class="money">${formatCurrencyValue(item.price, record.currency || "IDR")}</td>
            <td class="money">${formatCurrencyValue(total, record.currency || "IDR")}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
  `;
}

function poItemTable(record) {
  return `
    <div class="section-label">Rincian Purchase Order</div>
    <table class="print-table po-item-table">
      <thead>
        <tr>
          <th style="width:34px">No</th>
          <th style="width:120px">Kode Barang/Jasa</th>
          <th>Nama Barang/Jasa</th>
          <th style="width:70px">Qty</th>
          <th style="width:115px">Harga</th>
          <th style="width:125px">Jumlah</th>
        </tr>
      </thead>
      <tbody>
        ${record.items.map((item, index) => {
          const total = Number(item.price || 0) * Number(item.qty || 0);
          return `<tr>
            <td class="num">${index + 1}</td>
            <td></td>
            <td>${escapeHtml(item.name)}</td>
            <td class="num">${plainNumber(item.qty)}</td>
            <td class="money">${formatCurrencyValue(item.price, record.currency || "IDR")}</td>
            <td class="money">${formatCurrencyValue(total, record.currency || "IDR")}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
  `;
}

function scheduleTable(record) {
  return `
    <div class="section-label">Lokasi dan Jadwal</div>
    <table class="print-table schedule-table">
      <thead>
        <tr>
          <th>Lokasi</th>
          <th style="width:110px">Start Date</th>
          <th style="width:110px">Close Date</th>
          <th>Remark</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>${escapeHtml(record.location || "")}</td>
          <td>${escapeHtml(formatDate(record.startDate))}</td>
          <td>${escapeHtml(formatDate(record.closeDate))}</td>
          <td>${escapeHtml(record.remark || record.description || "")}</td>
        </tr>
      </tbody>
    </table>
  `;
}

function carTransactionTable(record) {
  return `
    <div class="section-label">Rincian Cash Advance</div>
    <table class="print-table car-transaction-table">
      <thead>
        <tr>
          <th style="width:34px">No</th>
          <th>Transaksi</th>
          <th style="width:125px">Harga</th>
          <th style="width:70px">Qty</th>
          <th style="width:130px">Total</th>
        </tr>
      </thead>
      <tbody>
        ${record.items.map((item, index) => {
          const total = Number(item.price || 0) * Number(item.qty || 0);
          return `<tr>
            <td class="num">${index + 1}</td>
            <td>${escapeHtml(item.name)}</td>
            <td class="money">${formatCurrencyValue(item.price, record.currency || "IDR")}</td>
            <td class="num">${plainNumber(item.qty)}</td>
            <td class="money">${formatCurrencyValue(total, record.currency || "IDR")}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
  `;
}

function prPaymentTable(record) {
  return `
    <div class="section-label">Payment Detail</div>
    <table class="print-table pr-payment-table">
      <thead>
        <tr>
          <th style="width:34px">No</th>
          <th>Description</th>
          <th style="width:135px">Amount</th>
          <th style="width:70px">Qty</th>
          <th style="width:135px">Payment Request</th>
        </tr>
      </thead>
      <tbody>
        ${record.items.map((item, index) => {
          const total = Number(item.price || 0) * Number(item.qty || 0);
          return `<tr>
            <td class="num">${index + 1}</td>
            <td>${escapeHtml(item.name)}</td>
            <td class="money">${formatCurrencyValue(item.price, record.currency || "IDR")}</td>
            <td class="num">${plainNumber(item.qty)}</td>
            <td class="money">${formatCurrencyValue(total, record.currency || "IDR")}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
  `;
}

function itemTable(record) {
  const isCompletion = record.type === "CAC";
  return `
    <div class="section-label">${isCompletion ? "Rincian Pertanggungjawaban" : "Rincian Pengajuan"}</div>
    <table class="print-table">
      <thead>
        <tr>
          <th style="width:36px">No</th>
          <th>${isCompletion ? "Transaction" : "Nama Barang / Transaksi"}</th>
          <th style="width:110px">${isCompletion ? "Payment Request" : "Harga"}</th>
          <th style="width:90px">${isCompletion ? "Realization" : "Qty"}</th>
          <th style="width:120px">Total</th>
        </tr>
      </thead>
      <tbody>
        ${record.items.map((item, index) => {
          const total = isCompletion ? Number(item.payment || 0) - Number(item.realization || 0) : Number(item.price || 0) * Number(item.qty || 0);
          return `<tr>
            <td class="num">${index + 1}</td>
            <td>${escapeHtml(item.name)}</td>
            <td class="money">${formatCurrencyValue(isCompletion ? item.payment : item.price, record.currency || "IDR")}</td>
            <td class="money">${isCompletion ? formatCurrencyValue(item.realization, record.currency || "IDR") : plainNumber(item.qty)}</td>
            <td class="money">${formatCurrencyValue(total, record.currency || "IDR")}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
  `;
}

function spkDetail(record) {
  return `
    <div class="section-label">Detail Pekerjaan</div>
    <table class="print-table">
      <thead><tr><th style="width:36px">No</th><th>Deskripsi Pekerjaan</th><th style="width:150px">Jumlah</th></tr></thead>
      <tbody>
        ${record.items.map((item, index) => `<tr>
          <td class="num">${index + 1}</td>
          <td>${escapeHtml(item.name)}</td>
          <td class="money">${formatCurrencyValue(Number(item.price || 0) * Number(item.qty || 0), record.currency || "IDR")}</td>
        </tr>`).join("")}
      </tbody>
    </table>
    <div class="section-label">Ketentuan</div>
    <div class="note-box">Pembayaran dilakukan setelah pekerjaan selesai dan dokumen pendukung diterima lengkap.</div>
  `;
}

function taxLines(record, tax) {
  const currency = record.currency || "IDR";
  return `
    <table class="print-table tax-table">
      <tbody>
        <tr><td>Subtotal</td><td class="money">${formatCurrencyValue(tax.subtotal, currency)}</td></tr>
        <tr><td>PPN</td><td class="money">${tax.ppn ? formatCurrencyValue(tax.ppn, currency) : "-"}</td></tr>
        <tr><td>PPh</td><td class="money">${tax.pph ? `(${formatCurrencyValue(tax.pph, currency)})` : "-"}</td></tr>
        <tr><th>Total</th><th class="money">${formatCurrencyValue(tax.total, currency)}</th></tr>
      </tbody>
    </table>
    <div class="total-line">
      <div>Terbilang: ${escapeHtml(terbilang(tax.total))}</div>
      <div class="money">${formatCurrencyValue(tax.total, currency)}</div>
    </div>
  `;
}

function signatureBlock(record) {
  const departmentLabel = departmentPrintLabel(record.department || "");
  const approval = record.type === "PR" ? record.approval || createApproval(record) : null;
  const stepStatus = key => approval?.steps?.find(step => step.key === key)?.status || "";
  const stampForStatus = status => {
    if (status === "approved") return `<span class="approval-stamp approve-stamp">APPROVE</span>`;
    if (status === "rejected") return `<span class="approval-stamp rejected-stamp">REJECTED</span>`;
    return "";
  };
  const signatures = [
    ["User yang Mengajukan", record.requestor, record.rank, ""],
    [`Department Head ${departmentLabel}`, record.deptHead || DEPARTMENT_HEADS[record.department] || "", departmentLabel, stepStatus("deptHead")],
    ["Finance", record.finance || FIXED_SIGNERS.finance, "Finance", stepStatus("finance")],
    ["Direktur", record.generalManager, "Direktur", stepStatus("generalManager")],
    ["Direktur Utama", record.director, "Direktur Utama", ""]
  ];
  return `<div class="signature-grid">
    ${signatures.map(([role, name, rank, status]) => `
      <div class="signature-box">
        <div class="role">${escapeHtml(role)}</div>
        <div>${stampForStatus(status)}</div>
        <div class="name">${escapeHtml(name || "")}</div>
        <div class="rank">${escapeHtml(rank || "")}</div>
      </div>`).join("")}
  </div>`;
}

function showView(id) {
  document.querySelectorAll(".view").forEach(view => view.classList.toggle("active", view.id === id));
  document.querySelectorAll(".nav-button").forEach(button => button.classList.toggle("active", button.dataset.view === id));
  const transactionType = TRANSACTION_TYPES.find(type => type.toLowerCase() === id);
  if (transactionType) hideTransactionForm(transactionType);
  if (id !== "records") {
    byId("printArea").innerHTML = "";
    byId("printArea").style.display = "none";
  }
}

document.addEventListener("click", event => {
  const nav = event.target.closest("[data-view]");
  if (nav) showView(nav.dataset.view);

  const jump = event.target.closest("[data-view-jump]");
  if (jump) showView(jump.dataset.viewJump);

  const transactionNew = event.target.closest(".transaction-new");
  if (transactionNew) newTransaction(transactionNew.dataset.type);

  const transactionSave = event.target.closest(".transaction-save");
  if (transactionSave) saveTransactionDraft(transactionSave.dataset.type);

  const transactionSubmit = event.target.closest(".transaction-submit");
  if (transactionSubmit) submitTransaction(transactionSubmit.dataset.type);

  const transactionSearch = event.target.closest(".transaction-search");
  if (transactionSearch) renderTransactionResults(transactionSearch.dataset.type);

  const transactionCloseOrder = event.target.closest(".transaction-close-order");
  if (transactionCloseOrder) closeSelectedTransaction(transactionCloseOrder.dataset.type);

  const preview = event.target.closest(".preview-record");
  if (preview) {
    openPreviewModal(preview.dataset.id);
  }

  const print = event.target.closest(".print-record");
  if (print) {
    printRecord(print.dataset.id);
  }

  const approve = event.target.closest(".approve-record");
  if (approve) {
    approveRecord(approve.dataset.id);
  }

  const reject = event.target.closest(".reject-record");
  if (reject) {
    setApprovalDecision(reject.dataset.id, "rejected");
  }

  const revise = event.target.closest(".revise-record");
  if (revise) {
    setApprovalDecision(revise.dataset.id, "revised");
  }

  const editRecord = event.target.closest(".edit-record");
  if (editRecord) {
    const record = visibleRecords().find(item => item.id === editRecord.dataset.id);
    if (record && canEditRecord(record)) populateFormForEdit(record);
    else alert("Dokumen hanya bisa diedit jika status pengajuan sudah Revise.");
  }

  const picker = event.target.closest(".open-vendor-picker");
  if (picker) openVendorModal(picker.dataset.target);

  const chooseVendor = event.target.closest(".choose-vendor");
  if (chooseVendor) applyVendorToActiveForm(chooseVendor.dataset.id);

  const editVendor = event.target.closest(".edit-vendor");
  if (editVendor) {
    const vendor = state.vendors.find(item => item.id === editVendor.dataset.id);
    const form = byId("vendorForm");
    if (vendor && form) {
      form.elements.id.value = vendor.id;
      form.elements.name.value = vendor.name || "";
      form.elements.phone.value = vendor.phone || "";
      form.elements.address.value = vendor.address || "";
      form.elements.account.value = vendor.account || "";
      form.elements.bank.value = vendor.bank || "";
      form.elements.npwp.value = vendor.npwp || "";
      form.scrollIntoView({ behavior: "smooth" });
    }
  }

  const deleteVendor = event.target.closest(".delete-vendor");
  if (deleteVendor && confirm("Hapus vendor/payee ini?")) {
    state.vendors = state.vendors.filter(item => item.id !== deleteVendor.dataset.id);
    saveState();
  }

  const changePassword = event.target.closest("#changePasswordButton");
  if (changePassword) {
    event.preventDefault();
    openPasswordModal();
  }

  const closePassword = event.target.closest("#closePasswordModal");
  if (closePassword) {
    event.preventDefault();
    closePasswordModal();
  }

  const closePreview = event.target.closest("#closePreviewModal");
  if (closePreview) {
    event.preventDefault();
    closePreviewModal();
  }

  const printPreview = event.target.closest("#printPreviewModal");
  if (printPreview && activePrintId) {
    printRecord(activePrintId);
  }
});

byId("recordFilter").addEventListener("change", renderRecords);
byId("recordMonth").addEventListener("change", renderRecords);
byId("recordDepartment").addEventListener("change", renderRecords);
byId("recordLocation").addEventListener("change", renderRecords);
byId("dashboardMonth").addEventListener("change", renderDashboard);
byId("vendorForm").addEventListener("submit", handleVendorSubmit);
byId("vendorListSearch").addEventListener("input", renderVendors);
byId("vendorSearch").addEventListener("input", renderVendorChoices);
byId("closeVendorModal").addEventListener("click", closeVendorModal);
byId("vendorModal").addEventListener("click", event => {
  if (event.target.id === "vendorModal") closeVendorModal();
});
byId("loginForm").addEventListener("submit", handleLogin);
byId("logoutButton").addEventListener("click", handleLogout);
byId("changePasswordButton")?.addEventListener("click", openPasswordModal);
byId("closePasswordModal")?.addEventListener("click", closePasswordModal);
byId("passwordForm")?.addEventListener("submit", handlePasswordChange);
byId("passwordModal")?.addEventListener("click", event => {
  if (event.target.id === "passwordModal") closePasswordModal();
});
byId("previewModal")?.addEventListener("click", event => {
  if (event.target.id === "previewModal") closePreviewModal();
});

window.addEventListener("afterprint", () => {
  byId("printArea").innerHTML = "";
  byId("printArea").style.display = "none";
});

byId("exportData").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(exportableState(), null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `backup-procurement-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
});

byId("importData").addEventListener("change", event => {
  if (!isAdmin()) {
    alert("Restore data hanya bisa dilakukan oleh administrator.");
    event.target.value = "";
    return;
  }
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const incoming = JSON.parse(reader.result);
      if (!incoming.records || !incoming.sequence) throw new Error("Format tidak sesuai");
      state = { records: incoming.records || [], sequence: incoming.sequence || {}, vendors: incoming.vendors || [] };
      saveState();
      rebuildReferenceForms();
      alert("Data berhasil direstore.");
    } catch {
      alert("File backup tidak dapat dibaca.");
    }
  };
  reader.readAsText(file);
});

async function boot() {
  if (authIsRequired()) {
    const session = window.ProcurementCloud.getSession();
    if (!session) {
      showLogin();
      updateCloudStatus("Silakan login");
      return;
    }
    await startApp(session);
    return;
  }
  byId("loginScreen").classList.add("auth-hidden");
  await startApp();
}

boot();
