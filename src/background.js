// Toolbar button and the panel's gear button open the settings page.
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.op === 'options') chrome.runtime.openOptionsPage();
});
