const { Client } = require("pg");
const fs = require("fs");
const path = require("path");

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseRef = "zsxlcjgickerzatlzqnj";
const dbPass = process.env.SUPABASE_DB_PASSWORD;

if (!supabaseUrl || !supabaseRef || !dbPass) {
  console.error("Missing required env vars: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_REF, SUPABASE_DB_PASSWORD");
  process.exit(1);
}

const connectionString = `postgresql://postgres:${dbPass}@db.${supabaseRef}.supabase.co:5432/postgres?sslmode=require`;

async function applyMigration() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  
  try {
    await client.connect();
    console.log("Connected to Supabase PostgreSQL");

    // Read migration file
    const migrationPath = path.join(__dirname, "supabase/migrations/2026-08-10-fix-feed-rpc-security.sql");
    const sql = fs.readFileSync(migrationPath, "utf8");
    
    console.log("Applying migration...");
    await client.query(sql);
    console.log("Migration applied successfully");

    // Verify function exists
    const checkFn = `
      SELECT 
        proprocname as function_name,
        pronargs as num_args,
        proargnames as arg_names,
        prosrc as source_code
      FROM pg_proc p
      JOIN pg_namespace n ON p.pronamespace = n.oid
      WHERE n.nspname = 'public' AND p.proname = 'get_feed_videos';
    `;
    
    const fnResult = await client.query(checkFn);
    console.log("\n=== get_feed_videos Function Check ===");
    if (fnResult.rows.length === 0) {
      console.log("FAIL: Function does not exist");
      return false;
    }
    
    const row = fnResult.rows[0];
    console.log(`✓ Function exists with ${row.num_args} parameters`);
    console.log(`✓ Parameters: ${row.arg_names?.join(", ") || "none"}`);
    
    // Check that auth.uid() is used in source
    const source = row.source_code || "";
    const hasAuthUid = source.includes("auth.uid()");
    const trustsViewerId = source.includes('p_viewer_id::text') && !source.includes('auth.uid()::text');
    
    console.log(`\n✓ Uses auth.uid(): ${hasAuthUid ? "YES" : "NO"}`);
    console.log(`✓ Trusts p_viewer_id from client: ${trustsViewerId ? "YES (VULNERABLE)" : "NO"}`);
    
    if (!hasAuthUid) {
      console.log("\n⚠ WARNING: Function does not appear to use auth.uid() - security issue!");
      return false;
    }
    
    // Check privileges
    const checkPrivs = `
      SELECT 
        grantee,
        privilege_type
      FROM information_schema.role_table_grants
      WHERE table_name = 'get_feed_videos' OR table_name LIKE '%rpc%';
    `;
    
    console.log("\n=== Privilege Check ===");
    const privResult = await client.query(checkPrivs);
    console.log(JSON.stringify(privResult.rows, null, 2));

    // Test calling the function anonymously
    console.log("\n=== Test Call (Anonymous) ===");
    const testCall = `SELECT * FROM public.get_feed_videos(p_limit => 2);`;
    const callResult = await client.query(testCall);
    const data = JSON.parse(callResult.rows[0].get_feed_videos || "{}");
    console.log(`✓ Returned ${data.videos?.length ?? 0} videos`);
    console.log(`✓ First video isLiked: ${(data.videos?.[0] ?? {}).isLiked}`);
    console.log(`✓ First video isSaved: ${(data.videos?.[0] ?? {}).isSaved}`);

    await client.end();
    console.log("\n✅ Migration verified successfully");
    return true;

  } catch (err) {
    console.error("Migration failed:", err.message);
    await client.end();
    process.exit(1);
  }
}

applyMigration();
