const bridge = window.iqdwsDesktop;
const runtime = document.getElementById("runtime");
runtime.textContent = bridge
  ? `${bridge.application} | نسخه ${bridge.version} | ${bridge.platform}`
  : "پل امن دسکتاپ در دسترس نیست";
