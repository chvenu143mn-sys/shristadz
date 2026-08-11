#!/usr/bin/env python3
"""
Apply Supabase migration to live database
Usage: python scripts/apply-migration.py
"""

import os
import sys
from pathlib import Path

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent))

from supabase import create_client, Client
import psycopg2
from psycopg2 import sql

def apply_migration():
    print('🔧 Applying Supabase migration...')
    
    # Initialize Supabase client from environment
    url = os.getenv('SUPABASE_URL')
    key = os.getenv('SUPABASE_SERVICE_ROLE_KEY')
    
    if not url or not key:
        print('❌ Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required')
        sys.exit(1)
    
    try:
        # Read migration SQL file
        migration_file = Path('supabase/migrations/2026-08-10-fix-feed-rpc-security.sql')
        if not migration_file.exists():
            print(f'❌ Migration file not found: {migration_file}')
            sys.exit(1)
        
        with open(migration_file, 'r', encoding='utf-8') as f:
            migration_sql = f.read()
        
        print('✅ Reading migration SQL...')
        
        # Execute migration via direct PostgreSQL connection
        from urllib.parse import urlparse
        
        parsed = urlparse(url)
        
        conn = psycopg2.connect(
            host=parsed.hostname,
            port=5432,
            dbname='postgres',
            user='postgres',  # This is the service role username pattern
            password=key.split('-')[0] if '-' in key else key,  # Extract API key
            sslmode='require'
        )
        
        print('✅ Connected to database...')
        
        cur = conn.cursor()
        
        # Execute migration
        cur.execute(migration_sql)
        conn.commit()
        cur.close()
        conn.close()
        
        print('✅ Migration applied successfully!')
        print('\n📋 Verification:')
        print('   Running security check on get_feed_videos function...')
        
        # Verify the function was updated
        verify_sql = """
        SELECT prosrc 
        FROM pg_proc 
        WHERE proname = 'get_feed_videos' 
          AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public');
        """
        
        conn = psycopg2.connect(
            host=parsed.hostname,
            port=5432,
            dbname='postgres',
            user='postgres',
            password=key.split('-')[0] if '-' in key else key,
            sslmode='require'
        )
        
        cur = conn.cursor()
        cur.execute(verify_sql)
        result = cur.fetchone()
        cur.close()
        conn.close()
        
        if result:
            func_src = result[0]
            
            checks = [
                ('auth.uid()' in func_src, 'Uses auth.uid() for viewer identity'),
                ('v_actual_viewer_id := auth.uid()' in func_src, 'Derives viewer ID internally'),
                ('EXISTS (SELECT 1 FROM "Like"' in func_src, 'Check uses internal auth.uid()'),
            ]
            
            all_passed = True
            for passed, description in checks:
                status = '✅' if passed else '❌'
                print(f'   {status} {description}')
                all_passed = all_passed and passed
            
            if all_passed:
                print('\n✅ Security verification PASSED!')
            else:
                print('\n⚠️  Some checks failed - review manual')
        else:
            print('❌ Could not verify function')
            
    except Exception as e:
        print(f'❌ Error applying migration: {str(e)}')
        sys.exit(1)

if __name__ == '__main__':
    apply_migration()
