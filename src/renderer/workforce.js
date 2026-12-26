'use strict';
(() => {
  const api = window.iqdwsDesktop;
  const el = (tag, value, cls) => { const n = document.createElement(tag); if (value !== undefined) n.textContent = value; if (cls) n.className = cls; return n; };
  const field = (parent, label, type = 'text', value = '') => { const l = el('label', label), i = el('input'); i.type = type; i.value = value ?? ''; l.append(i); parent.append(l); return i; };
  const button = (label, fn) => { const b = el('button', label); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const msg = (p, t, bad = false) => p.append(el('p', t, bad ? 'error' : 'notice'));
  function mount() {
    const grants = window.iqdwsDesktopUser?.moduleAccess;
    if (Array.isArray(grants) && !grants.includes('workforce')) return;
    const nav = document.querySelector('.nav'), view = document.querySelector('#view');
    if (!nav || !view || nav.querySelector('[data-workforce]')) return;
    const b = button('نیروی انسانی و شایستگی', page); b.dataset.workforce = '1'; nav.append(b);
  }
  async function page() {
    const view = document.querySelector('#view'); if (!view) return;
    view.replaceChildren(el('h2', 'مدیریت نیروی انسانی و شایستگی‌ها'));
    const site = document.querySelector('.scope input')?.value?.trim() || '';
    if (!site) return msg(view, 'ابتدا شناسه سایت را در نوار بالای برنامه وارد کنید.', true);
    const form = el('form', undefined, 'panel form'); form.append(el('h3', 'ثبت پرونده کارمند'));
    const code = field(form, 'کد پرسنلی'), name = field(form, 'نام و نام خانوادگی'), dept = field(form, 'واحد سازمانی'), pos = field(form, 'سمت');
    const submit = el('button', 'ثبت کارمند'); submit.type = 'submit'; form.append(submit);
    form.addEventListener('submit', async e => { e.preventDefault(); submit.disabled = true;
      const r = await api.createWorkforce({ siteId: site, employeeCode: code.value.trim(), fullName: name.value.trim(), department: dept.value.trim(), position: pos.value.trim() });
      submit.disabled = false; msg(form, r.ok ? 'پرونده کارمند ثبت شد.' : `ثبت ناموفق: ${r.code}`, !r.ok); if (r.ok) await load();
    });
    view.append(form); await load();
    async function load() {
      view.querySelector('.workforce-list')?.remove();
      const r = await api.listWorkforce({ siteId: site, limit: 100 });
      const box = el('section', undefined, 'panel workforce-list'); box.append(el('h3', 'فهرست کارکنان'));
      if (!r.ok) msg(box, `دریافت اطلاعات ناموفق: ${r.code}`, true);
      else for (const employee of r.data.items || []) {
        const row = el('article', undefined, 'row');
        row.append(el('strong', `${employee.employeeCode} · ${employee.fullName}`), el('span', `${employee.department} · ${employee.position} · نسخه ${employee.version}`), el('span', `وضعیت: ${employee.employmentStatus}`));
        row.append(button('ثبت شایستگی', async () => {
          const c = prompt('کد شایستگی (مثلاً WELDING)'); if (!c) return;
          const n = prompt('عنوان شایستگی'); if (!n) return;
          const level = Number(prompt('سطح مهارت از 0 تا 5', '1'));
          if (!Number.isInteger(level) || level < 0 || level > 5) return msg(row, 'سطح مهارت نامعتبر است.', true);
          const x = await api.addWorkforceCompetency(employee._id, { code: c, name: n, level, expectedVersion: employee.version });
          msg(row, x.ok ? 'شایستگی ثبت شد؛ فهرست را تازه‌سازی کنید.' : `خطا: ${x.code}`, !x.ok); if (x.ok) await load();
        }));
        row.append(button('ثبت آموزش', async () => {
          const courseCode = prompt('کد دوره'); if (!courseCode) return;
          const title = prompt('عنوان دوره'); if (!title) return;
          const completedAt = prompt('تاریخ اتمام (ISO؛ نمونه 2026-12-26)', new Date().toISOString().slice(0, 10)); if (!completedAt) return;
          const expiresAt = prompt('تاریخ انقضا (اختیاری، ISO)') || null;
          const x = await api.recordWorkforceTraining(employee._id, { courseCode, title, completedAt, expiresAt, expectedVersion: employee.version });
          msg(row, x.ok ? 'آموزش ثبت شد.' : `خطا: ${x.code}`, !x.ok); if (x.ok) await load();
        }));
        row.append(button('تاریخچه', async () => { const x = await api.getWorkforceHistory(employee._id); if (!x.ok) return msg(row, `خطا: ${x.code}`, true); for (const ev of x.data.items || []) row.append(el('p', `${new Date(ev.occurredAt).toLocaleString('fa-IR')} · ${ev.eventType} · نسخه ${ev.version}`)); }));
        box.append(row);
      }
      view.append(box);
    }
  }
  const observer = new MutationObserver(mount); observer.observe(document.documentElement, { childList: true, subtree: true }); mount();
})();
