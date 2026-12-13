'use strict';

const bridge = window.iqdwsDesktop;
const runtimeElement = document.getElementById('runtime');
const healthButton = document.getElementById('health-button');
const healthStatus = document.getElementById('health-status');

function setStatus(element, message, state) {
  element.textContent = message;
  element.dataset.state = state;
}

async function initialize() {
  if (!bridge) {
    setStatus(runtimeElement, 'پل امن دسکتاپ در دسترس نیست.', 'error');
    healthButton.disabled = true;
    return;
  }

  try {
    const info = await bridge.getRuntime();
    setStatus(runtimeElement, `${info.application} | نسخه ${info.version} | ${info.platform}`, 'ready');
  } catch {
    setStatus(runtimeElement, 'دریافت اطلاعات محیط اجرا ناموفق بود.', 'error');
  }
}

healthButton.addEventListener('click', async () => {
  healthButton.disabled = true;
  setStatus(healthStatus, 'در حال بررسی...', 'pending');
  try {
    const result = await bridge.checkApiHealth();
    if (result.ok) {
      setStatus(healthStatus, `ارتباط برقرار است؛ API ${result.apiVersion}`, 'success');
    } else {
      setStatus(healthStatus, `سرور در دسترس نیست (${result.code}).`, 'error');
    }
  } catch {
    setStatus(healthStatus, 'خطا در ارتباط با سرور.', 'error');
  } finally {
    healthButton.disabled = false;
  }
});

initialize();
