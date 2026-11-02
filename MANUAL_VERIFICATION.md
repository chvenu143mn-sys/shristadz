# Manual Verification for Atomic Pending Clear Migration

## Prerequisite: Migration Must Be Applied

Before verification, ensure the SQL migration was run via Supabase SQL editor:

```sql
-- Run: supabase/migrations/202610180001_atomic_subscription_pending_clear.sql
```

---

## Verification Steps

### Option 1: Verify via Supabase SQL Editor

1. **Open Supabase Dashboard → SQL Editor**

2. **Run this verification query:**

```sql
-- Check function exists
SELECT 
  proname as function_name,
  pg_get_function_arguments(p.oid) as arguments,
  pg_get_function_result(p.oid) as return_type
FROM pg_proc p 
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE p.proname = 'apply_subscription_event_with_pending_clear' 
  AND n.nspname = 'public';
```

**Expected Result:** The function should appear with these arguments:
`p_user_id text, p_event text, p_to_plan text default null, p_to_status text default null, ...`

---

### Option 2: Test Atomic Behavior (SQL)

**⚠️ RUN THIS IN A TEST DATABASE - it creates and deletes test data**

```sql
DO $$
declare
  test_user_id text := 'verify_' || extract(epoch from now())::text;
begin
  -- Create test user with pending state
  insert into "User" (id, username, email, "role", plan, "planStatus", 
                       pendingSubscriptionId, pendingPlanId, pendingSinceAt)
  values (test_user_id, 'verify_' || test_user_id, 'verify@test.com', 
          'CREATOR', 'FREE', 'NONE', 'sub_verify_test', 'PRO', now());
  
  -- Apply atomic function
  perform apply_subscription_event_with_pending_clear(
    test_user_id, 'ACTIVATED', 'PRO', 'ACTIVE', 'verification_test', 'manual', 
    'sub_verify_test', '{}'::jsonb
  );
  
  -- Verify both operations succeeded atomically
  assert (select "plan" from "User" where id = test_user_id) = 'PRO', 'Plan should be PRO';
  assert (select "planStatus" from "User" where id = test_user_id) = 'ACTIVE', 'Status should be ACTIVE';
  assert (select "pendingSubscriptionId" from "User" where id = test_user_id) is null, 'pendingSubscriptionId should be null';
  assert (select "pendingPlanId" from "User" where id = test_user_id) is null, 'pendingPlanId should be null';
  assert (select count(*) from "PlanEvent" where "userId" = test_user_id and event = 'ACTIVATED') > 0, 'PlanEvent should exist';
  
  -- Cleanup
  delete from "PlanEvent" where "userId" = test_user_id;
  delete from "User" where id = test_user_id;
  
  raise notice '✓ VERIFICATION PASSED: Atomic transaction verified';
end;
$$;
```

**Expected Result:** `NOTICE: ✓ VERIFICATION PASSED: Atomic transaction verified`

---

### Option 3: Webhook Simulation

If you have access to test webhooks:

1. Create a test user via `/api/auth` or admin panel
2. Initiate a test checkout for PRO monthly plan
3. Verify `pendingSubscriptionId` is set on the User row
4. Simulate Razorpay webhook delivery:
```sql
-- Run this to simulate what the webhook handler does:
select apply_subscription_event_with_pending_clear(
  '<user-id>',  -- replace with actual user id
  'ACTIVATED', 
  'PRO',
  'ACTIVE',
  'webhook_test',
  'manual_verification',
  '<subscription-id>',
  '{}'
);
```
5. Verify: User.plan = 'PRO', User.planStatus = 'ACTIVE', pendingSubscriptionId = NULL

---

### Option 4: Monitor in Production

After deploying the code changes:

1. **Watch the logs:**
   - Look for `[razorpay]` log entries
   - Verify no `[razorpay] pending-plan-change clear failed` errors

2. **Check admin console:**
   - Go to admin.getnayi.com → Dashboard
   - View subscription events
   - Verify no users have stale pending checkout states

3. **Query directly:**
```sql
-- Check for any stale pending states
SELECT id, "pendingSubscriptionId", "pendingSinceAt"
FROM "User"
WHERE "pendingSubscriptionId" IS NOT NULL 
  AND "pendingSinceAt" < now() - interval '24 hours';
```

**Expected Result:** 0 rows (or very few truly stale records)

---

## Rollback Instructions

If issues arise, run this in Supabase SQL editor:

```sql
drop function if exists public.apply_subscription_event_with_pending_clear(text, text, text, text, text, text, text, jsonb);
```

Then revert the code changes to use `applyPlanEvent()` with separate pending clearing.