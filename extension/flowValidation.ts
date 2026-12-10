export function safeFlowMessage(value: unknown): { data?: { remainingCredits: number }; error?: string } | undefined {
  if (!value || typeof value !== 'object') return;
  const message = value as { source?: unknown; result?: { data?: unknown; error?: unknown } };
  if (message.source !== 'quota-flow-observer' || !message.result || typeof message.result !== 'object') return;
  if (typeof message.result.error === 'string') return { error: message.result.error.slice(0, 300) };
  if (typeof message.result.data !== 'string' || message.result.data.length > 512) return;
  try { const data = JSON.parse(message.result.data); if (Number.isSafeInteger(data?.remainingCredits) && data.remainingCredits >= 0) return { data: { remainingCredits: data.remainingCredits } }; } catch { /* Reject malformed page messages. */ }
}
