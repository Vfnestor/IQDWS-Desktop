'use strict';
(() => {
  const api = window.iqdwsDesktop;
  if (!api?.getSyncStatus) return;
  const el = (tag, value, cls) => { const n = document.createElement(tag); if (value !== undefined) n.textContent = value; if (cls) n.className = cls; return n; };
  const STATES = { pending: 'در انتظار ارسال', sending: 'در حال ارسال', ambiguous: 'نتیجه نامشخص؛ در حال استعلام', needs_review: 'نیازمند بررسی مدیر', failed: 'ناموفق', succeeded: 'تأیید شده' };
  const bar = el('aside', undefined, 'sync-bar');
  bar.hidden = true;
  document.body.append(bar);
  let open = false, last = '';
  function button(label, handler) {
    const b = el('button', label); b.type = 'button';
    b.onclick = async () => { b.disabled = true; try { await handler(); } finally { b.disabled = false; await refresh(true); } };
    return b;
  }
  async function refresh(force) {
    const s = await api.getSyncStatus();
    bar.hidden = !s.ok; // Hidden while signed out, so one user never sees another's queue.
    if (!s.ok) { bar.replaceChildren(); last = ''; return; }
    const snapshot = JSON.stringify(s);
    if (!force && snapshot === last) return;
    last = snapshot;
    const head = el('div', undefined, 'inline');
    head.append(
      el('strong', s.online === null ? 'وضعیت اتصال: نامشخص' : s.online ? 'متصل' : 'قطع ارتباط', s.online === false ? 'error' : 'notice'),
      el('span', `در صف: ${s.pending.toLocaleString('fa-IR')} · ناموفق: ${s.failed.toLocaleString('fa-IR')}`),
      el('span', `آخرین همگام‌سازی: ${s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString('fa-IR') : '—'}`),
      button('همگام‌سازی', () => api.syncNow()),
      button(open ? 'بستن فهرست' : 'نمایش عملیات', async () => { open = !open; })
    );
    bar.replaceChildren(head);
    if (s.warning) bar.append(el('p', 'فایل صف آسیب دیده بود. نسخه آسیب‌دیده نگه داشته شده است؛ با مدیر سیستم تماس بگیرید و سوابق ثبت‌شده را بررسی کنید.', 'error'));
    if (!open) return;
    for (const item of [...s.items].reverse()) {
      const row = el('div', undefined, 'row');
      row.append(el('span', `${item.label} · ${item.summary} · ${STATES[item.state]}${item.error ? ` (${item.error})` : ''} · ${new Date(item.createdAt).toLocaleString('fa-IR')}`));
      if (item.state === 'failed') row.append(button('تلاش مجدد', () => api.retrySync(item.id)));
      if (item.state === 'failed' || (item.state === 'pending' && item.attempts === 0)) row.append(button('حذف از صف', () => api.discardSync(item.id)));
      bar.append(row);
    }
  }
  setInterval(() => { refresh().catch(() => {}); }, 3000);
})();
