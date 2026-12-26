(() => {
'use strict';
const api = window.iqdwsDesktop;
const el = (tag, value, cls) => { const node = document.createElement(tag); if (value !== undefined) node.textContent = value; if (cls) node.className = cls; return node; };
const btn = (value, fn) => { const node = el('button', value); node.type = 'button'; node.addEventListener('click', fn); return node; };
const input = (parent, label, type = 'text', value = '') => { const wrap = el('label', label), node = el('input'); node.type = type; node.value = value ?? ''; wrap.append(node); parent.append(wrap); return node; };
const area = (parent, label, value = '') => { const wrap = el('label', label), node = el('textarea'); node.rows = 3; node.value = value ?? ''; wrap.append(node); parent.append(wrap); return node; };
const notify = (parent, message, bad = false) => parent.append(el('p', message, bad ? 'error' : 'notice'));
function mount() { const grants = window.iqdwsDesktopUser?.moduleAccess; if (Array.isArray(grants) && !grants.includes('apqp')) return; const nav = document.querySelector('.nav'); if (!nav || nav.querySelector('[data-apqp]')) return; const node = btn('APQP / PPAP / تغییر مهندسی', page); node.dataset.apqp = '1'; nav.append(node); }
async function page() {
  const view = document.querySelector('#view'); if (!view) return;
  view.replaceChildren(el('h2', 'APQP · PPAP · ECR'));
  const scope = el('section', undefined, 'panel form'); const site = input(scope, 'شناسه سایت'); scope.append(btn('بارگذاری', () => refresh(view, site.value))); view.append(scope);
  const projectForm = el('form', undefined, 'panel form'); projectForm.append(el('h3', 'ایجاد پروژه APQP'));
  const title = input(projectForm, 'عنوان پروژه'), product = input(projectForm, 'کد محصول'), customer = input(projectForm, 'مشتری'), launch = input(projectForm, 'تاریخ هدف عرضه', 'date');
  const create = el('button', 'ایجاد پروژه'); create.type = 'submit'; projectForm.append(create);
  projectForm.addEventListener('submit', async event => { event.preventDefault(); const result = await api.createApqpProject({ siteId: site.value.trim(), title: title.value, productCode: product.value, customer: customer.value, targetLaunchDate: launch.value || null }); if (!result.ok) return notify(projectForm, `ثبت پروژه ناموفق: ${result.code}`, true); projectForm.reset(); await refresh(view, site.value); }); view.append(projectForm);
  const pp = el('form', undefined, 'panel form'); pp.append(el('h3', 'ایجاد پرونده PPAP (پیش‌نویس)'));
  const project = input(pp, 'شناسه پروژه APQP'), ppProduct = input(pp, 'کد محصول'), level = input(pp, 'سطح PPAP (۱ تا ۵)', 'number', '3'), reason = area(pp, 'دلیل ارائه'), docs = area(pp, 'مراجع مدارک (هر خط: کد | شناسه/مسیر مدرک)');
  const ppCreate = el('button', 'ایجاد پیش‌نویس PPAP'); ppCreate.type = 'submit'; pp.append(ppCreate);
  pp.addEventListener('submit', async event => { event.preventDefault(); const documents = docs.value.split('\n').filter(Boolean).map(line => { const [code, ...ref] = line.split('|'); return { code: code.trim(), reference: ref.join('|').trim() }; }); const result = await api.createPpap({ apqpProjectId: project.value.trim(), productCode: ppProduct.value, level: Number(level.value), reason: reason.value, documents }); if (!result.ok) return notify(pp, `ثبت PPAP ناموفق: ${result.code}`, true); pp.reset(); await refresh(view, site.value); }); view.append(pp);
  const ef = el('form', undefined, 'panel form'); ef.append(el('h3', 'درخواست تغییر مهندسی (ECR)'));
  const et = input(ef, 'عنوان تغییر'), kind = input(ef, 'نوع تغییر (product/process/material/software/document)'), description = area(ef, 'شرح تغییر'), why = area(ef, 'علت تغییر'), impact = area(ef, 'تحلیل اثر بر کیفیت، تولید، تأمین و مشتری'), affected = area(ef, 'اقلام متأثر (هر خط یک کد)');
  const eCreate = el('button', 'ایجاد پیش‌نویس ECR'); eCreate.type = 'submit'; ef.append(eCreate);
  ef.addEventListener('submit', async event => { event.preventDefault(); const result = await api.createEcr({ siteId: site.value.trim(), title: et.value, changeType: kind.value, description: description.value, reason: why.value, impact: impact.value, affectedItems: affected.value.split('\n').map(x => x.trim()).filter(Boolean) }); if (!result.ok) return notify(ef, `ثبت ECR ناموفق: ${result.code}`, true); ef.reset(); await refresh(view, site.value); }); view.append(ef);
  await refresh(view, site.value);
}
async function refresh(view, siteId) {
  view.querySelector('.apqp-lists')?.remove(); const box = el('section', undefined, 'panel apqp-lists'); box.append(el('h3', 'پروژه‌های APQP'));
  if (!siteId.trim()) { notify(box, 'شناسه سایت را وارد کنید.'); view.append(box); return; }
  const [projects, ppaps, ecrs] = await Promise.all([api.listApqpProjects({ siteId: siteId.trim(), limit: 100 }), api.listPpap({ siteId: siteId.trim(), limit: 100 }), api.listEcr({ siteId: siteId.trim(), limit: 100 })]);
  if (!projects.ok || !ppaps.ok || !ecrs.ok) { notify(box, `خطا در دریافت اطلاعات: ${projects.code || ppaps.code || ecrs.code}`, true); view.append(box); return; }
  for (const project of projects.data.items || []) {
    const row = el('article', undefined, 'row'); row.append(el('strong', `${project.number} · ${project.title} · ${project.productCode}`), el('p', `وضعیت: ${project.status} | نسخه: ${project.version}`));
    for (const gate of project.gates || []) { const line = el('div', undefined, 'inline'); line.append(el('span', `${gate.code}: ${gate.status}`)); if (gate.status !== 'passed') line.append(btn('ارسال برای تأیید Gate', async () => { const evidence = (prompt('مرجع شواهد Gate (الزامی)') || '').trim(); if (!evidence) return notify(row, 'ثبت شواهد برای عبور Gate الزامی است.', true); const result = await api.reviewApqpGate(project._id, { expectedVersion: project.version, code: gate.code, decision: 'passed', evidence }); if (!result.ok) return notify(row, `تأیید Gate ناموفق: ${result.code}`, true); await refresh(view, siteId); })); row.append(line); }
    row.append(btn('تاریخچه پروژه', () => showHistory(row, 'projects', project._id)));
    box.append(row);
  }
  box.append(el('h3', 'پرونده‌های PPAP'));
  for (const item of ppaps.data.items || []) { const row = el('article', undefined, 'row'); row.append(el('strong', `${item.number} · ${item.productCode} · سطح ${item.level}`), el('span', `وضعیت: ${item.status}`));
    for (const document of item.documents || []) { const drow = el('div', undefined, 'inline'); drow.append(el('span', `${document.code}: ${document.verified ? 'تأییدشده' : 'در انتظار تأیید'}`)); if (item.status === 'draft' && !document.verified) drow.append(btn('تأیید مدرک', async () => { const comment = prompt('توضیح تأیید مدرک (اختیاری)') || ''; const result = await api.verifyPpapDocument(item._id, { expectedVersion: item.version, code: document.code, verified: true, comment }); if (!result.ok) return notify(row, `تأیید مدرک ناموفق: ${result.code}`, true); await refresh(view, siteId); })); row.append(drow); }
    if (item.status === 'draft') row.append(btn('ارسال PPAP برای بررسی', async () => { const result = await api.submitPpap(item._id, { expectedVersion: item.version }); if (!result.ok) return notify(row, `ارسال ناموفق: ${result.code}`, true); await refresh(view, siteId); }));
    row.append(btn('تاریخچه PPAP', () => showHistory(row, 'ppap', item._id)));
    if (['submitted', 'under_review'].includes(item.status)) row.append(btn('تأیید PPAP', () => reviewPpap(view, siteId, item, 'approved')), btn('رد PPAP', () => reviewPpap(view, siteId, item, 'rejected')), btn('تأیید موقت', () => reviewPpap(view, siteId, item, 'interim'))); box.append(row);
  }
  box.append(el('h3', 'درخواست‌های تغییر مهندسی'));
  for (const item of ecrs.data.items || []) { const row = el('article', undefined, 'row'); row.append(el('strong', `${item.number} · ${item.title}`), el('p', `${item.changeType} · ${item.status}`), el('small', item.impact));
    if (item.status === 'draft') row.append(btn('ارسال ECR برای بررسی', async () => { const result = await api.submitEcr(item._id, { expectedVersion: item.version }); if (!result.ok) return notify(row, `ارسال ناموفق: ${result.code}`, true); await refresh(view, siteId); }));
    if (['submitted', 'in_review'].includes(item.status)) row.append(btn('تأیید تغییر', () => decideEcr(view, siteId, item, 'approved')), btn('رد تغییر', () => decideEcr(view, siteId, item, 'rejected')));
    if (item.status === 'approved') row.append(btn('ثبت اجرای تغییر', async () => { const evidence = (prompt('شواهد اجرای تغییر (الزامی)') || '').trim(); if (!evidence) return notify(row, 'شواهد اجرای تغییر الزامی است.', true); const result = await api.implementEcr(item._id, { expectedVersion: item.version, evidence }); if (!result.ok) return notify(row, `ثبت اجرا ناموفق: ${result.code}`, true); await refresh(view, siteId); }));
    if (item.status === 'implemented') row.append(btn('تأیید اثربخشی', async () => { const evidence = (prompt('شواهد تأیید اثربخشی (الزامی)') || '').trim(); if (!evidence) return notify(row, 'شواهد تأیید اثربخشی الزامی است.', true); const result = await api.verifyEcr(item._id, { expectedVersion: item.version, evidence }); if (!result.ok) return notify(row, `تأیید اثربخشی ناموفق: ${result.code}`, true); await refresh(view, siteId); }));
    row.append(btn('تاریخچه ECR', () => showHistory(row, 'ecr', item._id))); box.append(row);
  }
  view.append(box);
}

async function showHistory(parent, type, id) {
  const old = parent.querySelector('.history-panel'); if (old) { old.remove(); return; }
  const panel = el('section', undefined, 'panel history-panel'); panel.append(el('strong', 'تاریخچه تغییرات'));
  const result = await api.getApqpHistory(type, id);
  if (!result.ok) notify(panel, `دریافت تاریخچه ناموفق: ${result.code}`, true);
  else for (const event of result.data.items || []) panel.append(el('p', `${event.action} · ${event.fromStatus || '-'} ← ${event.toStatus || '-'} · نسخه ${event.version} · ${new Date(event.createdAt).toLocaleString('fa-IR')}`));
  parent.append(panel);
}

async function reviewPpap(view, siteId, item, decision) { const comment = prompt('توضیح بررسی (اختیاری)') || ''; const result = await api.reviewPpap(item._id, { expectedVersion: item.version, decision, comment }); if (!result.ok) return alert(`بررسی PPAP ناموفق: ${result.code}`); await refresh(view, siteId); }
async function decideEcr(view, siteId, item, decision) { const comment = prompt('توضیح تصمیم (اختیاری)') || ''; const result = await api.decideEcr(item._id, { expectedVersion: item.version, decision, comment }); if (!result.ok) return alert(`تصمیم ECR ناموفق: ${result.code}`); await refresh(view, siteId); }
const observer = new MutationObserver(mount); observer.observe(document.documentElement, { childList: true, subtree: true }); mount();
})();
