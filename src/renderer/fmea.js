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
const field = (parent, label, type = 'text') => {
  const wrapper = el('label', label);
  const input = el('input');
  input.type = type;
  wrapper.append(input);
  parent.append(wrapper);
  return input;
};
const area = (parent, label) => {
  const wrapper = el('label', label);
  const input = el('textarea');
  input.rows = 3;
  wrapper.append(input);
  parent.append(wrapper);
  return input;
};

function mount() {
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
  const site = field(filter, 'شناسه سایت');
  site.value = document.querySelector('.scope input')?.value || '';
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
  const severity = field(form, 'شدت (۱ تا ۱۰)', 'number');
  const occurrence = field(form, 'وقوع (۱ تا ۱۰)', 'number');
  const detection = field(form, 'کشف (۱ تا ۱۰)', 'number');
  const recommendedAction = area(form, 'اقدام پیشنهادی');
  for (const input of [severity, occurrence, detection]) {
    input.min = '1'; input.max = '10'; input.step = '1'; input.required = true; input.value = '5';
  }
  for (const input of [process, operation, failureMode, effect, cause]) input.required = true;
  const submit = el('button', 'ثبت FMEA');
  submit.type = 'submit';
  form.append(submit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const result = await api.createFmea({
      siteId: site.value.trim(), process: process.value, operation: operation.value,
      failureMode: failureMode.value, effect: effect.value, cause: cause.value,
      controlsPrevention: prevention.value, controlsDetection: detectionControl.value,
      severity: Number(severity.value), occurrence: Number(occurrence.value),
      detection: Number(detection.value), recommendedAction: recommendedAction.value
    });
    if (!result.ok) return alert(`خطا در ثبت FMEA: ${result.code}`);
    alert('تحلیل FMEA ثبت شد.');
    await loadList(view, site.value);
  });
  view.append(form);
  await loadList(view, site.value);
}

async function loadList(view, siteId) {
  const previous = view.querySelector('.fmea-list');
  if (previous) previous.remove();
  const panel = el('section', undefined, 'panel fmea-list');
  panel.append(el('h3', 'فهرست ریسک‌ها'));
  if (!siteId.trim()) {
    panel.append(el('p', 'شناسه سایت را وارد کنید.'));
    view.append(panel);
    return;
  }
  const result = await api.listFmea({ siteId: siteId.trim(), limit: 100 });
  if (!result.ok) {
    panel.append(el('p', `دریافت اطلاعات ناموفق: ${result.code}`, 'error'));
    view.append(panel);
    return;
  }
  for (const item of result.data.items || []) {
    const row = el('article', undefined, 'row');
    row.append(
      el('strong', `${item.number} · ${item.process} / ${item.operation}`),
      el('span', `RPN: ${item.rpn} · وضعیت: ${item.status} · نسخه: ${item.version}`),
      el('p', item.failureMode)
    );
    row.append(button('تاریخچه', async () => {
      const history = await api.getFmeaHistory(item._id);
      if (!history.ok) return alert(history.code);
      const lines = (history.data.items || []).map(event =>
        `${event.eventType} | ${event.actorId?.email || 'نامشخص'} | نسخه ${event.version}`
      );
      alert(lines.join('\n') || 'رخدادی ثبت نشده است.');
    }));
    panel.append(row);
  }
  view.append(panel);
}

const observer = new MutationObserver(mount);
observer.observe(document.documentElement, { childList: true, subtree: true });
mount();
})();
