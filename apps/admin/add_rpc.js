const fs = require('fs');

const filePath = 'src/types/database.types.ts';
let content = fs.readFileSync(filePath, 'utf8');
let lines = content.split('\n');

// Find the line with apply_plan_event
let insertIndex = -1;
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('"apply_plan_event":')) {
    // Find the closing }, after this definition
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].includes('},')) {
        insertIndex = j;
        break;
      }
    }
    break;
  }
}

if (insertIndex !== -1) {
  const rpcDefinition = `"apply_subscription_event_with_pending_clear":
{ Args: { "p_actor"?: string,"p_event": string,"p_meta"?: Json,"p_provider_ref"?: string,"p_reason"?: string,"p_to_plan"?: string,"p_to_status"?: string,"p_user_id": string }; Returns: Json`;
  
  lines.splice(insertIndex + 1, 0, rpcDefinition);
  
  fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
  console.log('Added RPC definition at line', insertIndex + 2);
} else {
  console.log('Could not find insertion point');
}