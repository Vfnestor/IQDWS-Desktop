'use strict';
(() => {
  const api = window.iqdwsDesktop;
  const el = (tag, value, cls) => {
    const node = document.createElement(tag);
    if (value !== undefined && value !== null) node.textContent = String(value);
    if (cls) node.className = cls;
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
  const button = (label, fn) => {
    const control = el('button', label);
    control.type = 'button';
    control.addEventListener('click', fn);
    return control;
  };
  const msg = (parent, text, bad = false) => {
    parent.append(el('p', text, bad ? 'error' : 'notice'));
  };
  const dateText = value => {
    if (!value) return 'بدون تاریخ انقضا';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'تاریخ نامعتبر' : date.toLocaleDateString('fa-IR');
  };
  function mount() {
    const grants = window.iqdwsDesktopUser?.moduleAccess;
    if (Array.isArray(grants) && !grants.includes('workforce')) return;
    const nav = document.querySelector('.nav');
    const view = document.querySelector('#view');
    if (!nav || !view || nav.querySelector('[data-workforce]')) return;
    const control = button('نیروی انسانی و شایستگی', page);
    control.dataset.workforce = '1';
    nav.append(control);
  }

  async function page() {
    const view = document.querySelector('#view');
    if (!view) return;
    view.replaceChildren(el('h2', 'مدیریت نیروی انسانی و شایستگی‌ها'));
    const siteId = document.querySelector('.scope input')?.value?.trim() || '';
    if (!siteId) {
      msg(view, 'ابتدا شناسه سایت را در نوار بالای برنامه وارد کنید.', true);
      return;
    }

    const form = el('form', undefined, 'panel form');
    form.append(el('h3', 'ثبت پرونده کارمند'));
    const code = field(form, 'کد پرسنلی');
    const name = field(form, 'نام و نام خانوادگی');
    const department = field(form, 'واحد سازمانی');
    const position = field(form, 'سمت');
    const submit = el('button', 'ثبت کارمند');
    submit.type = 'submit';
    form.append(submit);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      submit.disabled = true;
      const result = await api.createWorkforce({
        siteId,
        employeeCode: code.value.trim(),
        fullName: name.value.trim(),
        department: department.value.trim(),
        position: position.value.trim()
      });
      submit.disabled = false;
      msg(form, result.ok ? 'پرونده کارمند ثبت شد.' : `ثبت ناموفق: ${result.code}`, !result.ok);
      if (result.ok) await load();
    });
    view.append(form);
    await load();

    async function load() {
      view.querySelector('.workforce-list')?.remove();
      const result = await api.listWorkforce({ siteId, limit: 100 });
      const box = el('section', undefined, 'panel workforce-list');
      box.append(el('h3', 'فهرست کارکنان'));
      if (!result.ok) {
        msg(box, `دریافت اطلاعات ناموفق: ${result.code}`, true);
        view.append(box);
        return;
      }

      const employees = result.data?.items || [];
      if (!employees.length) msg(box, 'برای این سایت پرونده کارمندی ثبت نشده است.');
      for (const employee of employees) {
        const row = el('article', undefined, 'row');
        row.append(
          el('strong', `${employee.employeeCode} · ${employee.fullName}`),
          el('span', `${employee.department} · ${employee.position} · نسخه ${employee.version}`),
          el('span', `وضعیت اشتغال: ${employee.employmentStatus}`)
        );

        const competencies = employee.competencies || [];
        const competencyBox = el('section', undefined, 'workforce-competencies');
        competencyBox.append(el('strong', 'شایستگی‌ها'));
        if (!competencies.length) msg(competencyBox, 'شایستگی ثبت‌شده‌ای وجود ندارد.');
        for (const competency of competencies) {
          competencyBox.append(el('p', `${competency.code} · ${competency.name} · سطح ${competency.level} از ۵`));
        }
        row.append(competencyBox);

        const trainingBox = el('section', undefined, 'workforce-training');
        trainingBox.append(el('strong', 'سوابق آموزش و اثربخشی'));
        const trainings = employee.trainingRecords || [];
        if (!trainings.length) msg(trainingBox, 'سابقه آموزشی ثبت نشده است.');
        for (const training of trainings) {
          const trainingRow = el('article', undefined, 'row');
          trainingRow.append(
            el('strong', `${training.courseCode} · ${training.title}`),
            el('span', `تاریخ اتمام: ${dateText(training.completedAt)} · انقضا: ${dateText(training.expiresAt)}`),
            el('span', `اثربخشی: ${training.effectiveness === 'effective' ? 'موثر' : training.effectiveness === 'ineffective' ? 'غیرموثر' : 'در انتظار ارزیابی'}`)
          );
          if (training.assessedAt) {
            trainingRow.append(el('small', `تاریخ ارزیابی: ${dateText(training.assessedAt)}${training.assessmentNote ? ` · توضیح: ${training.assessmentNote}` : ''}`));
          }
          if (training.effectiveness === 'pending') {
            trainingRow.append(button('ارزیابی اثربخشی', async () => {
              const choice = prompt('نتیجه ارزیابی را وارد کنید: effective یا ineffective', 'effective');
              if (choice === null) return;
              const effectiveness = choice.trim().toLowerCase();
              if (!['effective', 'ineffective'].includes(effectiveness)) {
                msg(trainingRow, 'مقدار نامعتبر است؛ فقط effective یا ineffective پذیرفته می‌شود.', true);
                return;
              }
              const note = prompt('توضیح ارزیابی (اختیاری)') || '';
              const assessButton = trainingRow.querySelector('button');
              if (assessButton) assessButton.disabled = true;
              const assessed = await api.assessWorkforceTraining(employee._id, training._id, {
                expectedVersion: employee.version,
                effectiveness,
                note
              });
              if (!assessed.ok) {
                if (assessButton) assessButton.disabled = false;
                msg(trainingRow, `ثبت ارزیابی ناموفق: ${assessed.code}`, true);
                return;
              }
              await load();
            }));
          }
          trainingBox.append(trainingRow);
        }
        row.append(trainingBox);

        row.append(button('ثبت شایستگی', async () => {
          const competencyCode = prompt('کد شایستگی (مثلاً WELDING)');
          if (!competencyCode) return;
          const competencyName = prompt('عنوان شایستگی');
          if (!competencyName) return;
          const level = Number(prompt('سطح مهارت از 0 تا 5', '1'));
          if (!Number.isInteger(level) || level < 0 || level > 5) {
            msg(row, 'سطح مهارت نامعتبر است.', true);
            return;
          }
          const saved = await api.addWorkforceCompetency(employee._id, {
            code: competencyCode.trim(),
            name: competencyName.trim(),
            level,
            expectedVersion: employee.version
          });
          if (!saved.ok) msg(row, `ثبت شایستگی ناموفق: ${saved.code}`, true);
          else await load();
        }));

        row.append(button('ثبت آموزش', async () => {
          const courseCode = prompt('کد دوره');
          if (!courseCode) return;
          const title = prompt('عنوان دوره');
          if (!title) return;
          const completedAt = prompt('تاریخ اتمام (ISO؛ نمونه 2026-12-26)', new Date().toISOString().slice(0, 10));
          if (!completedAt) return;
          const expiresAt = prompt('تاریخ انقضا (اختیاری، ISO)') || null;
          const saved = await api.recordWorkforceTraining(employee._id, {
            courseCode: courseCode.trim(),
            title: title.trim(),
            completedAt,
            expiresAt,
            expectedVersion: employee.version
          });
          if (!saved.ok) msg(row, `ثبت آموزش ناموفق: ${saved.code}`, true);
          else await load();
        }));

        row.append(button('تاریخچه رویدادها', async () => {
          row.querySelector('.workforce-history')?.remove();
          const historyBox = el('section', undefined, 'workforce-history');
          historyBox.append(el('strong', 'تاریخچه تغییرات'));
          const history = await api.getWorkforceHistory(employee._id);
          if (!history.ok) msg(historyBox, `دریافت تاریخچه ناموفق: ${history.code}`, true);
          else if (!(history.data?.items || []).length) msg(historyBox, 'رویدادی ثبت نشده است.');
          else for (const event of history.data.items) {
            historyBox.append(el('p', `${dateText(event.occurredAt)} · ${event.eventType} · نسخه ${event.version}`));
          }
          row.append(historyBox);
        }));
        box.append(row);
      }
      view.append(box);
    }
  }

  const observer = new MutationObserver(mount);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
