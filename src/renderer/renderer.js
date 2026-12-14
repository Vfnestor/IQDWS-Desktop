'use strict';
const bridge = window.iqdwsDesktop; const root = document.querySelector('#app');
function el(tag, text, cls) { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; }
function msg(parent, text, error = false) { const n = el('p', text, error ? 'auth-message error' : 'auth-message'); n.setAttribute('role', 'status'); parent.append(n); }
function errorText(code) { return ({ INVALID_CREDENTIALS: 'ایمیل یا گذرواژه صحیح نیست.', ACCOUNT_TEMPORARILY_LOCKED: 'ورود این حساب موقتاً مسدود شده است.', RATE_LIMITED: 'تعداد تلاش‌ها بیش از حد مجاز است؛ بعداً دوباره تلاش کنید.', FORBIDDEN: 'این حساب مجوز استفاده از برنامه را ندارد.', OS_CREDENTIAL_ENCRYPTION_UNAVAILABLE: 'رمزنگاری امن سیستم‌عامل در دسترس نیست.', AUTH_UNAVAILABLE: 'سرویس احراز هویت در دسترس نیست.', SESSION_EXPIRED: 'نشست منقضی شده است؛ دوباره وارد شوید.', CURRENT_PASSWORD_INVALID: 'گذرواژه فعلی صحیح نیست.', PASSWORD_POLICY: 'گذرواژه جدید باید بین ۱۲ تا ۱۲۸ نویسه باشد.', PASSWORD_MUST_BE_DIFFERENT: 'گذرواژه جدید باید با گذرواژه فعلی متفاوت باشد.', DASHBOARD_SCOPE_FORBIDDEN: 'برای محدوده انتخاب‌شده مجوز ندارید.', DASHBOARD_SCOPE_INVALID: 'محدوده انتخاب‌شده معتبر نیست.' })[code] || 'عملیات ناموفق بود. اطلاعات و اتصال سرور را بررسی کنید.'; }
function renderLogin(error = '') {
  const panel = el('section', undefined, 'panel auth-panel'); panel.append(el('p', 'CORE APPLICATION · PHASE 5', 'eyebrow'), el('h1', 'ورود به IQDWS Desktop'), el('p', 'برای دسترسی به سامانه، اطلاعات حساب کاربری را وارد کنید.'));
  const form = el('form', undefined, 'auth-form'); const emailLabel = el('label', 'ایمیل'); const email = el('input'); email.type = 'email'; email.autocomplete = 'username'; email.required = true; email.maxLength = 254;
  const passLabel = el('label', 'گذرواژه'); const pass = el('input'); pass.type = 'password'; pass.autocomplete = 'current-password'; pass.required = true; pass.maxLength = 128;
  const submit = el('button', 'ورود'); submit.type = 'submit'; emailLabel.append(email); passLabel.append(pass); form.append(emailLabel, passLabel, submit); if (error) msg(form, error, true);
  form.addEventListener('submit', async e => { e.preventDefault(); submit.disabled = true; try { const result = await bridge.login({ email: email.value.trim(), password: pass.value }); if (!result.ok) return renderLogin(errorText(result.code)); renderAuthenticated(result.user); } catch { renderLogin('خطا در برقراری ارتباط با سرویس احراز هویت.'); } });
  panel.append(form); root.replaceChildren(panel); email.focus();
}
function renderPasswordChange(user, error = '') {
  const panel = el('section', undefined, 'panel auth-panel'); panel.append(el('p', 'ACCOUNT SECURITY · REQUIRED ACTION', 'eyebrow'), el('h1', 'تغییر گذرواژه الزامی است'), el('p', `برای ادامه کار، گذرواژه حساب ${user.email} را تغییر دهید.`));
  const form = el('form', undefined, 'auth-form'); const fields = [['گذرواژه فعلی', 'current-password', 0], ['گذرواژه جدید', 'new-password', 12], ['تکرار گذرواژه جدید', 'new-password', 12]].map(([label, autocomplete, min]) => { const w = el('label', label); const i = el('input'); i.type = 'password'; i.autocomplete = autocomplete; i.required = true; i.minLength = min; i.maxLength = 128; w.append(i); form.append(w); return i; });
  const submit = el('button', 'ثبت گذرواژه جدید'); submit.type = 'submit'; form.append(submit); if (error) msg(form, error, true);
  form.addEventListener('submit', async e => { e.preventDefault(); if (fields[1].value !== fields[2].value) return msg(form, 'تکرار گذرواژه با مقدار جدید یکسان نیست.', true); submit.disabled = true; const r = await bridge.changePassword({ currentPassword: fields[0].value, newPassword: fields[1].value }); if (!r.ok) return renderPasswordChange(user, errorText(r.code)); renderDashboard(r.user || { ...user, passwordChangeRequired: false }); });
  const logout = el('button', 'خروج از حساب'); logout.addEventListener('click', async () => { await bridge.logout(); renderLogin(); }); panel.append(form, logout); root.replaceChildren(panel);
}
function renderAuthenticated(user) { if (user.passwordChangeRequired) renderPasswordChange(user); else renderDashboard(user); }
function renderDashboard(user) {
  const shell = el('section', undefined, 'dashboard-shell'); const head = el('div', undefined, 'dashboard-head');
  head.append(el('div', undefined, 'dashboard-title')); head.firstChild.append(el('p', 'CORE APPLICATION · PHASE 5', 'eyebrow'), el('h1', 'داشبورد کیفیت IQDWS'), el('p', `کاربر: ${user.email} · نقش: ${user.role === 'system_admin' ? 'مدیر سیستم' : 'کاربر سازمانی'}`));
  const logout = el('button', 'خروج از حساب'); logout.addEventListener('click', async () => { logout.disabled = true; await bridge.logout(); renderLogin(); }); head.append(logout); shell.append(head);
  const filters = el('form', undefined, 'dashboard-filters'); const fromLabel = el('label', 'از تاریخ'); const from = el('input'); from.type = 'date'; fromLabel.append(from); const toLabel = el('label', 'تا تاریخ'); const to = el('input'); to.type = 'date'; toLabel.append(to); const refresh = el('button', 'اعمال بازه'); refresh.type = 'submit'; filters.append(fromLabel, toLabel, refresh); shell.append(filters);
  const status = el('p', 'در حال دریافت شاخص‌ها...', 'dashboard-status'); const cards = el('div', undefined, 'metric-grid'); const lower = el('div', undefined, 'dashboard-lower'); shell.append(status, cards, lower); root.replaceChildren(shell);
  async function load() { refresh.disabled = true; cards.replaceChildren(); lower.replaceChildren(); status.textContent = 'در حال دریافت شاخص‌ها...'; const result = await bridge.getDashboard({ from: from.value || undefined, to: to.value || undefined }); refresh.disabled = false;
    if (!result.ok) { status.textContent = errorText(result.code); return; } const data = result.data;
    for (const item of data.cards || []) { const card = el('article', undefined, 'metric-card'); card.append(el('span', item.label, 'metric-label'), el('strong', Number(item.value).toLocaleString('fa-IR'), 'metric-value'), el('small', item.unit || '')); cards.append(card); }
    const kpiPanel = el('section', undefined, 'panel dashboard-panel'); kpiPanel.append(el('h2', 'KPIهای محاسبه‌شده'));
    if (!data.kpis?.length) kpiPanel.append(el('p', 'KPI محاسباتی فعال در این محدوده تعریف نشده است.'));
    else for (const k of data.kpis) { const row = el('div', undefined, 'data-row'); row.append(el('strong', k.name), el('span', k.unavailable ? 'غیرقابل محاسبه' : `${Number(k.value).toLocaleString('fa-IR')} ${k.unit || ''}`), el('small', `نسخه ${k.definitionVersion || '-'}`)); kpiPanel.append(row); }
    const obsPanel = el('section', undefined, 'panel dashboard-panel'); obsPanel.append(el('h2', 'مقادیر دوره‌ای KPI'));
    if (!data.observations?.length) obsPanel.append(el('p', 'برای این محدوده داده دوره‌ای ثبت نشده است.'));
    else for (const o of data.observations) { const row = el('div', undefined, 'data-row'); row.append(el('strong', o.name), el('span', `${Number(o.value).toLocaleString('fa-IR')} ${o.unit}`), el('small', `${new Date(o.periodStart).toLocaleDateString('fa-IR')} تا ${new Date(o.periodEnd).toLocaleDateString('fa-IR')} · ${o.scopeType} · ${o.sourceRef}`)); obsPanel.append(row); }
    lower.append(kpiPanel, obsPanel);
    if (data.recentAudit?.length) { const audit = el('section', undefined, 'panel dashboard-panel audit-panel'); audit.append(el('h2', 'آخرین تغییرات مدیریتی')); for (const a of data.recentAudit) audit.append(el('p', `${a.action} · ${a.actor} · ${new Date(a.createdAt).toLocaleString('fa-IR')}`)); lower.append(audit); }
    status.textContent = `محدوده: ${data.scope.type} · بروزرسانی: ${new Date(data.freshness.generatedAt).toLocaleString('fa-IR')} · بازه: ${new Date(data.period.from).toLocaleDateString('fa-IR')} تا ${new Date(data.period.to).toLocaleDateString('fa-IR')}`;
  }
  filters.addEventListener('submit', e => { e.preventDefault(); load(); }); load();
}
async function initialize() { try { const r = await bridge.restoreSession(); if (r.ok) renderAuthenticated(r.user); else renderLogin(r.code === 'NO_SESSION' ? '' : errorText(r.code)); } catch { renderLogin(''); } }
if (!bridge) renderLogin('پل امن دسکتاپ در دسترس نیست.'); else initialize();
