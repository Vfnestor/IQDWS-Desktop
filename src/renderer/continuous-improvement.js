'use strict';
(() => {
  const api = window.iqdwsDesktop;
  const el = (tag, value, cls) => { const n = document.createElement(tag); if (value !== undefined) n.textContent = value; if (cls) n.className = cls; return n; };
  const field = (p, label, type = 'text') => { const l = el('label', label), i = document.createElement('input'); i.type = type; l.append(i); p.append(l); return i; };
  const area = (p, label) => { const l = el('label', label), i = document.createElement('textarea'); i.rows = 3; l.append(i); p.append(l); return i; };
  const button = (label, fn) => { const b = el('button', label); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const msg = (p, t, bad = false) => p.append(el('p', t, bad ? 'error' : 'notice'));
  const labels = { submitted: 'ثبت‌شده', approved: 'تأییدشده', rejected: 'ردشده', in_progress: 'در حال اجرا', implemented: 'اجراشده', verified: 'راستی‌آزمایی‌شده' };
  function mount() {
    const grants = window.iqdwsDesktopUser?.moduleAccess;
    if (Array.isArray(grants) && !grants.includes('continuous_improvement')) return;
    const nav = document.querySelector('.nav'), view = document.querySelector('#view');
    if (!nav || !view || nav.querySelector('[data-ci]')) return;
    const b = button('بهبود مستمر', page); b.dataset.ci = '1'; nav.append(b);
  }
  async function page() {
    const view = document.querySelector('#view'); if (!view) return;
    view.replaceChildren(el('h2', 'پیشنهادها و پروژه‌های بهبود مستمر'));
    const site = document.querySelector('.scope input')?.value?.trim() || '';
    if (!site) return msg(view, 'ابتدا شناسه سایت را در نوار بالای برنامه وارد کنید.', true);
    const form = el('form', undefined, 'panel form'); form.append(el('h3', 'ثبت پیشنهاد بهبود'));
    const title = field(form, 'عنوان پیشنهاد'), category = field(form, 'دسته (quality/cost/delivery/safety/productivity/environment/other)');
    const problem = area(form, 'شرح مسئله'), solution = area(form, 'راهکار پیشنهادی'), benefit = area(form, 'منفعت مورد انتظار'), cost = field(form, 'هزینه تخمینی', 'number'); cost.value = '0'; cost.min = '0';
    const submit = el('button', 'ثبت پیشنهاد'); submit.type = 'submit'; form.append(submit);
    form.addEventListener('submit', async e => { e.preventDefault(); submit.disabled = true;
      const r = await api.createInitiative({ siteId: site, title: title.value.trim(), category: category.value.trim(), problem: problem.value.trim(), proposedSolution: solution.value.trim(), expectedBenefit: benefit.value.trim(), estimatedCost: Number(cost.value) });
      submit.disabled = false; msg(form, r.ok ? 'پیشنهاد ثبت شد.' : r.queued ? 'عملیات در صف ذخیره شد و هنوز توسط سرور تأیید نشده است.' : `ثبت ناموفق: ${r.code}`, !r.ok && !r.queued); if (r.ok) await load();
    });
    view.append(form); await load();
    async function load() {
      view.querySelector('.ci-list')?.remove();
      const r = await api.listInitiatives({ siteId: site, limit: 100 });
      const box = el('section', undefined, 'panel ci-list'); box.append(el('h3', 'فهرست پیشنهادها'));
      if (!r.ok) msg(box, `دریافت اطلاعات ناموفق: ${r.code}`, true);
      else for (const item of r.data.items || []) {
        const row = el('article', undefined, 'row'); row.append(el('strong', `${item.number} · ${item.title}`), el('span', `وضعیت: ${labels[item.status] || item.status} · نسخه ${item.version}`), el('p', item.expectedBenefit));
        const transition = async (label, method, payload) => { const x = await method(item._id, { expectedVersion: item.version, ...payload }); msg(row, x.ok ? 'وضعیت به‌روزرسانی شد.' : `عملیات ناموفق: ${x.code}`, !x.ok); if (x.ok) await load(); };
        if (item.status === 'submitted') row.append(button('بررسی و تصمیم', async () => { const decision = prompt('تصمیم: approved یا rejected', 'approved'); if (!['approved', 'rejected'].includes(decision)) return; const comment = decision === 'rejected' ? prompt('دلیل رد (الزامی)') : (prompt('توضیح بررسی (اختیاری)') || ''); if (decision === 'rejected' && !comment?.trim()) return; await transition('review', api.reviewInitiative, { decision, comment }); }));
        if (item.status === 'approved') row.append(button('شروع اجرا', () => transition('start', api.startInitiative, {})));
        if (item.status === 'in_progress') row.append(button('ثبت تکمیل اجرا', async () => { const actualBenefit = prompt('منفعت واقعی حاصل‌شده'); if (!actualBenefit?.trim()) return; const evidence = prompt('شواهد اجرا'); if (!evidence?.trim()) return; await transition('complete', api.completeInitiative, { actualBenefit, evidence }); }));
        if (item.status === 'implemented') row.append(button('راستی‌آزمایی مستقل', async () => { const comment = prompt('نتیجه راستی‌آزمایی'); if (!comment?.trim()) return; await transition('verify', api.verifyInitiative, { comment }); }));
        row.append(button('تاریخچه', async () => { const x = await api.getInitiativeHistory(item._id); if (!x.ok) return msg(row, `خطا: ${x.code}`, true); for (const ev of x.data.items || []) row.append(el('p', `${new Date(ev.occurredAt).toLocaleString('fa-IR')} · ${ev.eventType} · نسخه ${ev.version}`)); }));
        box.append(row);
      }
      view.append(box);
    }
  }
  const observer = new MutationObserver(mount); observer.observe(document.documentElement, { childList: true, subtree: true }); mount();
})();
