// Toolbar button and the panel's gear button open the settings page.
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.op === 'options') chrome.runtime.openOptionsPage();
  if (msg && msg.op === 'welcome') chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
});

// First install: open the welcome page with a 3-step guide.
chrome.runtime.onInstalled.addListener((d) => {
  if (d.reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
});
