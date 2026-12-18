chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.runtime.openOptionsPage();
});

chrome.runtime.onMessage.addListener(({ type }, sender, reply) => {
  if (type === "openDashboard") {
    chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
  }
  if (type === "startRefresh") chrome.runtime.openOptionsPage();
  reply({ ok: true, running: false });
});
