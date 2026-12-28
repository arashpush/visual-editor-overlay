chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id || !tab.url || /^(chrome|edge|about|devtools):/i.test(tab.url)) return;

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: 'VISUALAI_PING' });
    if (response?.mounted) {
      await chrome.tabs.sendMessage(tab.id, { type: 'VISUALAI_TOGGLE' });
      return;
    }
  } catch {
    // Not injected yet
  }

  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['content.js'],
  });
});
