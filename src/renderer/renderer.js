'use strict';

const bridge = window.iqdwsDesktop;
const root = document.querySelector('main');

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function showMessage(container, message, isError = false) {
  const node = element('p', message, isError ? 'auth-message error' : 'auth-message');
  node.setAttribute('role', 'status');
  container.append(node);
}
function errorText(code) {
  return ({
    INVALID_CREDENTIALS: 'ایمیل یا گذرواژه صحیح نیست.', ACCOUNT_TEMPORARILY_LOCKED: 'ورود این حساب موقتاً مسدود شده است.',
    RATE_LIMITED: 'تعداد تلاش‌ها بیش از حد مجاز است؛ بعداً دوباره تلاش کنید.', FORBIDDEN: 'این حساب مجوز استفاده از برنامه را ندارد.',
    OS_CREDENTIAL_ENCRYPTION_UNAVAILABLE: 'رمزنگاری امن سیستم‌عامل در دسترس نیست.', AUTH_UNAVAILABLE: 'سرویس احراز هویت در دسترس نیست.',
    SESSION_EXPIRED: 'نشست منقضی شده است؛ دوباره وارد شوید.', CURRENT_PASSWORD_INVALID: 'گذرواژه فعلی صحیح نیست.',
    PASSWORD_POLICY: 'گذرواژه جدید باید بین ۱۲ تا ۱۲۸ نویسه باشد.', PASSWORD_MUST_BE_DIFFERENT: 'گذرواژه جدید باید با گذرواژه فعلی متفاوت باشد.'
  })[code] || 'عملیات ناموفق بود. اطلاعات را بررسی کنید.';
}
function renderLogin(message) {
  const panel = element('section', undefined, 'panel auth-panel');
  panel.append(element('p', 'CORE APPLICATION · PHASE 3', 'eyebrow'));
  panel.append(element('h1', 'ورود به IQDWS Desktop'));
  panel.append(element('p', 'برای دسترسی به سامانه، اطلاعات حساب کاربری را وارد کنید.'));
  const form = element('form', undefined, 'auth-form');
  const emailLabel = element('label', 'ایمیل');
  const email = element('input'); email.type = 'email'; email.name = 'email'; email.autocomplete = 'username'; email.required = true; email.maxLength = 254;
  const passwordLabel = element('label', 'گذرواژه');
  const password = element('input'); password.type = 'password'; password.name = 'password'; password.autocomplete = 'current-password'; password.required = true; password.maxLength = 128;
  const submit = element('button', 'ورود'); submit.type = 'submit';
  emailLabel.append(email); passwordLabel.append(password); form.append(emailLabel, passwordLabel, submit);
  if (message) showMessage(form, message, true);
  form.addEventListener('submit', async event => {
    event.preventDefault(); submit.disabled = true;
    try {
      const result = await bridge.login({ email: email.value.trim(), password: password.value });
      if (!result.ok) { renderLogin(errorText(result.code)); return; }
      renderAuthenticated(result.user);
    } catch { renderLogin('خطا در برقراری ارتباط با سرویس احراز هویت.'); }
  });
  panel.append(form); root.replaceChildren(panel); email.focus();
}
function renderPasswordChange(user, message) {
  const panel = element('section', undefined, 'panel auth-panel');
  panel.append(element('p', 'ACCOUNT SECURITY · REQUIRED ACTION', 'eyebrow'));
  panel.append(element('h1', 'تغییر گذرواژه الزامی است'));
  panel.append(element('p', `برای ادامه کار، گذرواژه حساب ${user.email} را تغییر دهید.`));
  const form = element('form', undefined, 'auth-form');
  const currentLabel = element('label', 'گذرواژه فعلی');
  const current = element('input'); current.type = 'password'; current.autocomplete = 'current-password'; current.required = true; current.maxLength = 128;
  const nextLabel = element('label', 'گذرواژه جدید');
  const next = element('input'); next.type = 'password'; next.autocomplete = 'new-password'; next.required = true; next.minLength = 12; next.maxLength = 128;
  const confirmLabel = element('label', 'تکرار گذرواژه جدید');
  const confirm = element('input'); confirm.type = 'password'; confirm.autocomplete = 'new-password'; confirm.required = true; confirm.minLength = 12; confirm.maxLength = 128;
  const submit = element('button', 'ثبت گذرواژه جدید'); submit.type = 'submit';
  currentLabel.append(current); nextLabel.append(next); confirmLabel.append(confirm);
  form.append(currentLabel, nextLabel, confirmLabel, submit);
  if (message) showMessage(form, message, true);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (next.value !== confirm.value) { showMessage(form, 'تکرار گذرواژه با مقدار جدید یکسان نیست.', true); return; }
    submit.disabled = true;
    const result = await bridge.changePassword({ currentPassword: current.value, newPassword: next.value });
    if (!result.ok) { renderPasswordChange(user, errorText(result.code)); return; }
    renderDashboard(result.user || { ...user, passwordChangeRequired: false });
  });
  const logout = element('button', 'خروج از حساب');
  logout.addEventListener('click', async () => { await bridge.logout(); renderLogin(); });
  panel.append(form, logout); root.replaceChildren(panel); current.focus();
}
function renderAuthenticated(user) {
  if (user.passwordChangeRequired) renderPasswordChange(user);
  else renderDashboard(user);
}
function renderDashboard(user) {
  const panel = element('section', undefined, 'panel auth-panel');
  panel.append(element('p', 'CORE APPLICATION · PHASE 3', 'eyebrow'));
  panel.append(element('h1', 'ورود موفق بود'));
  panel.append(element('p', `کاربر: ${user.email}`));
  panel.append(element('p', `سطح دسترسی: ${user.role === 'system_admin' ? 'مدیر سیستم' : 'کاربر'}`));
  panel.append(element('p', 'نشست شما از طریق Backend مرکزی اعتبارسنجی می‌شود. ماژول‌های عملیاتی در فازهای بعدی اضافه می‌شوند.'));
  const logout = element('button', 'خروج از حساب');
  logout.addEventListener('click', async () => { logout.disabled = true; await bridge.logout(); renderLogin(); });
  panel.append(logout); root.replaceChildren(panel);
}
async function initialize() {
  try {
    const result = await bridge.restoreSession();
    if (result.ok) renderAuthenticated(result.user);
    else renderLogin(result.code === 'NO_SESSION' ? '' : errorText(result.code));
  } catch { renderLogin(''); }
}
if (!bridge) renderLogin('پل امن دسکتاپ در دسترس نیست.'); else initialize();
