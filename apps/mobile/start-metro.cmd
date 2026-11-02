@echo off
setlocal
set "EXPO_NO_TELEMETRY=1"
for /f "tokens=1,* delims==" %%a in ('findstr /b "NEXT_PUBLIC_SUPABASE_URL=" "..\..\.env.local"') do set "EXPO_PUBLIC_SUPABASE_URL=%%b"
for /f "tokens=1,* delims==" %%a in ('findstr /b "NEXT_PUBLIC_SUPABASE_ANON_KEY=" "..\..\.env.local"') do set "EXPO_PUBLIC_SUPABASE_ANON_KEY=%%b"
npx expo start --port 8081
