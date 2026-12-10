import { safeFlowMessage } from './flowValidation';
window.addEventListener('message', event => {
  if (event.source !== window || event.origin !== 'https://flow.google.com' || location.origin !== event.origin) return;
  const result = safeFlowMessage(event.data);
  if (result) void chrome.runtime.sendMessage({ type: 'flow_result', ...result }).catch(() => {});
});
