const fs = require('fs');

const filePath = 'apps/admin/src/types/database.types.ts';
const content = fs.readFileSync(filePath, 'utf8');

// Normalize to LF
const normalized = content.replace(/\r\n/g, '\n');
const lines = normalized.split('\n');

// Find apply_plan_event line
const applyPlanEventIdx = lines.findIndex(l => l.includes('"apply_plan_event":'));

if (applyPlanEventIdx === -1) {
  console.log('apply_plan_event not found');
  process.exit(1);
}

// Find the closing }, after apply_plan_event
const closingIdx = lines.findIndex((l, i) => i > applyPlanEventIdx && l.trim() === '},');

if (closingIdx === -1) {
  console.log('Closing }, not found after apply_plan_event');
  process.exit(1);
}

console.log('Found apply_plan_event at line', applyPlanEventIdx);
console.log('Found closing }, at line', closingIdx);

// Insert the new RPC after the closing },
const newRpcLines = [
  '"apply_subscription_event_with_pending_clear":',
  '{ Args: { "p_actor"?: string,"p_event": string,"p_meta"?: Json,"p_provider_ref"?: string,"p_reason"?: string,"p_to_plan"?: string,"p_to_status"?: string,"p_user_id": string }; Returns: Json',
  '                            },'
];

lines.splice(closingIdx + 1, 0, ...newRpcLines);

// Write back with CRLF
fs.writeFileSync(filePath, lines.join('\r\n'), 'utf8');
console.log('Updated:', filePath);