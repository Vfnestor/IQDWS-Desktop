(() => {
'use strict';
const api = window.iqdwsDesktop;
const el = (tag, value, className) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
};
const button = (label, callback) => {
  const node = el('button', label);
  node.type = 'button';
  node.addEventListener('click', callback);
  return node;
};
const field = (parent, label, type = 'text', value = '') => {
  const wrapper = el('label', label);
  const input = el('input');
  input.type = type;
  input.value = value ?? '';
  wrapper.append(input);
  parent.append(wrapper);
  return input;
};
const area = (parent, label, value = '') => {
  const wrapper = el('label', label);
  const input = el('textarea');
  input.rows = 3;
  input.value = value ?? '';
  wrapper.append(input);
  parent.append(wrapper);
  return input;
};
const statusLabel = value => ({
  draft: 'پیش‌نویس', in_review: 'در بازبینی', action_planned: 'اقدام برنامه‌ریزی‌شده',
  implemented: 'اجراشده', verified: 'راستی‌آزمایی‌شده', approved: 'تأیید نهایی'
})[value] || value || 'نامشخص';

function mount() {
  const grants = window.iqdwsDesktopUser?.moduleAccess;
  if (Array.isArray(grants) && !grants.includes('fmea')) return;
  const nav = document.querySelector('.nav');
  const view = document.querySelector('#view');
  if (!nav || !view || nav.querySelector('[data-fmea]')) return;
  const item = button('FMEA و ریسک فرایند', renderPage);
  item.dataset.fmea = '1';
  nav.append(item);
}

async function renderPage() {
  const view = document.querySelector('#view');
  if (!view) return;
  view.replaceChildren(el('h2', 'تحلیل ریسک فرایند (FMEA)'));
  const filter = el('section', undefined, 'panel form');
  const site = field(filter, 'شناسه سایت', 'text', document.querySelector('.scope input')?.value || '');
  filter.append(button('بارگذاری', () => loadList(view, site.value)));
  view.append(filter);

  const form = el('form', undefined, 'panel form');
  form.append(el('h3', 'ثبت تحلیل ریسک جدید'));
  const process = field(form, 'فرایند');
  const operation = field(form, 'عملیات');
  const failureMode = area(form, 'حالت خرابی');
  const effect = area(form, 'اثر خرابی');
  const cause = area(form, 'علت خرابی');
  const prevention = area(form, 'کنترل پیشگیرانه');
  const detectionControl = area(form, 'کنترل کشف');
  const severity = field(form, 'شدت (۱ تا ۱۰)', 'number', '5');
  const occurrence = field(form, 'وقوع (۱ تا ۱۰)', 'number', '5');
  const detection = field(form, 'کشف (۱ تا ۱۰)', 'number', '5');
  const recommendedAction = area(form, 'اقدام پیشنهادی');
  for (const input of [severity, occurrence, detection]) {
    input.min = '1'; input.max = '10'; input.step = '1'; input.required = true;
  }
  for (const input of [process, operation, failureMode, effect, cause]) input.required = true;
  const submit = el('button', 'ثبت FMEA'); submit.type = 'submit'; form.append(submit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!site.value.trim()) return alert('شناسه سایت الزامی است.');
    const result = await api.createFmea({
      siteId: site.value.trim(), process: process.value, operation: operation.value,
      failureMode: failureMode.value, effect: effect.value, cause: cause.value,
      controlsPrevention: prevention.value, controlsDetection: detectionControl.value,
      severity: Number(severity.value), occurrence: Number(occurrence.value),
      detection: Number(detection.value), recommendedAction: recommendedAction.value
    });
    if (!result.ok) return alert(`خطا در ثبت FMEA: ${result.code}`);
    form.reset();
    await loadList(view, site.value);
  });
  view.append(form);
  await loadList(view, site.value);
}

async function editRisk(view, siteId, item) {
  const old = view.querySelector('.fmea-edit');
  if (old) old.remove();
  const form = el('form', undefined, 'panel form fmea-edit');
  form.append(el('h3', `ویرایش ${item.number} · نسخه ${item.version}`));
  const process = field(form, 'فرایند', 'text', item.process);
  const operation = field(form, 'عملیات', 'text', item.operation);
  const failureMode = area(form, 'حالت خرابی', item.failureMode);
  const effect = area(form, 'اثر خرابی', item.effect);
  const cause = area(form, 'علت خرابی', item.cause);
  const prevention = area(form, 'کنترل پیشگیرانه', item.controlsPrevention);
  const detectionControl = area(form, 'کنترل کشف', item.controlsDetection);
  const severity = field(form, 'شدت', 'number', String(item.severity));
  const occurrence = field(form, 'وقوع', 'number', String(item.occurrence));
  const detection = field(form, 'کشف', 'number', String(item.detection));
  const action = area(form, 'اقدام پیشنهادی', item.recommendedAction);
  const owner = field(form, 'شناسه مسئول اقدام (اختیاری)', 'text', item.actionOwner?._id || item.actionOwner || '');
  const due = field(form, 'مهلت اقدام', 'date', item.dueDate ? new Date(item.dueDate).toISOString().slice(0, 10) : '');
  for (const input of [severity, occurrence, detection]) { input.min = '1'; input.max = '10'; input.step = '1'; input.required = true; }
  const save = el('button', 'ذخیره تغییرات'); save.type = 'submit';
  form.append(save, button('بستن فرم', () => form.remove()));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const payload = {
      expectedVersion: item.version, process: process.value, operation: operation.value,
      failureMode: failureMode.value, effect: effect.value, cause: cause.value,
      controlsPrevention: prevention.value, controlsDetection: detectionControl.value,
      severity: Number(severity.value), occurrence: Number(occurrence.value),
      detection: Number(detection.value), recommendedAction: action.value,
      actionOwner: owner.value.trim() || null, dueDate: due.value || null
    };
    save.disabled = true;
    const result = await api.updateFmea(item._id, payload);
    save.disabled = false;
    if (!result.ok) return alert(`ذخیره ناموفق: ${result.code}`);
    form.remove(); await loadList(view, siteId);
  });
  view.append(form);
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function transitionRisk(view, siteId, item, nextStatus) {
  const result = await api.updateFmea(item._id, { expectedVersion: item.version, status: nextStatus });
  if (!result.ok) return alert(`تغییر وضعیت ناموفق: ${result.code}`);
  await loadList(view, siteId);
}

async function showHistory(parent, item) {
  const old = parent.querySelector('.fmea-history');
  if (old) old.remove();
  const box = el('section', undefined, 'panel fmea-history');
  box.append(el('h4', `تاریخچه ${item.number}`));
  const result = await api.getFmeaHistory(item._id);
  if (!result.ok) box.append(el('p', `دریافت تاریخچه ناموفق: ${result.code}`, 'error'));
  else if (!(result.data.items || []).length) box.append(el('p', 'رخدادی ثبت نشده است.'));
  else for (const event of result.data.items) {
    box.append(el('p', `${new Date(event.occurredAt).toLocaleString('fa-IR')} · ${event.eventType} · کاربر: ${event.actorId?.email || 'نامشخص'} · نسخه ${event.version} · ${statusLabel(event.fromStatus)} ← ${statusLabel(event.toStatus)}`));
  }
  box.append(button('بستن تاریخچه', () => box.remove()));
  parent.append(box);
}

async function loadList(view, siteId) {
  const previous = view.querySelector('.fmea-list');
  if (previous) previous.remove();
  const panel = el('section', undefined, 'panel fmea-list');
  panel.append(el('h3', 'فهرست ریسک‌ها'));
  if (!siteId.trim()) {
    panel.append(el('p', 'شناسه سایت را وارد کنید.'));
    view.append(panel); return;
  }
  const result = await api.listFmea({ siteId: siteId.trim(), limit: 100 });
  if (!result.ok) {
    panel.append(el('p', `دریافت اطلاعات ناموفق: ${result.code}`, 'error'));
    view.append(panel); return;
  }
  for (const item of result.data.items || []) {
    const row = el('article', undefined, 'row');
    row.append(
      el('strong', `${item.number} · ${item.process} / ${item.operation}`),
      el('span', `RPN: ${item.rpn} · وضعیت: ${statusLabel(item.status)} · نسخه: ${item.version}`),
      el('p', item.failureMode),
      el('small', `اثر: ${item.effect} | علت: ${item.cause}`)
    );
    if (!['verified', 'approved'].includes(item.status)) {
      row.append(button('ویرایش تحلیل', () => editRisk(view, siteId, item)));
      const next = { draft: 'in_review', in_review: 'action_planned', action_planned: 'implemented', implemented: 'verified' }[item.status];
      if (next) row.append(button(`انتقال به ${statusLabel(next)}`, () => transitionRisk(view, siteId, item, next)));
    }
    if (item.status === 'verified') row.append(button('تأیید نهایی', async () => {
      if (!confirm('تأیید نهایی FMEA انجام شود؟ تأییدکننده نباید ایجادکننده سند باشد.')) return;
      const approved = await api.approveFmea(item._id, { expectedVersion: item.version });
      if (!approved.ok) return alert(`تأیید ناموفق: ${approved.code}`);
      await loadList(view, siteId);
    }));
    row.append(button('تاریخچه', () => showHistory(row, item)));
    panel.append(row);
  }
  view.append(panel);
}

const observer = new MutationObserver(mount);
observer.observe(document.documentElement, { childList: true, subtree: true });
mount();
})();
