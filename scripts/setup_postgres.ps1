# Safe, idempotent local PostgreSQL setup script for HireProof AI.
# - Reads DATABASE_URL from d:\new_project\.env (never prints passwords or secrets)
# - Prompts securely for your local `postgres` superuser password
# - Verifies connection, exit codes, and existing roles/databases before creating anything
# - Never drops, alters, or overwrites existing roles, databases, or data
# - Runs Alembic migrations and checks exit codes after every step

$ErrorActionPreference = "Stop"

$envPath = "d:\new_project\.env"
if (-not (Test-Path $envPath)) {
    throw "Missing $envPath. Create .env first."
}

$dbUrlLine = Get-Content $envPath | Where-Object { $_ -match "^DATABASE_URL=" } | Select-Object -First 1
if (-not $dbUrlLine) {
    throw "DATABASE_URL not found in $envPath."
}
$dbUrl = ($dbUrlLine -replace "^DATABASE_URL=", "").Trim()
if ($dbUrl -notmatch "^postgresql(\+asyncpg|\+psycopg)?://([^:]+):([^@]+)@([^:/]+)(?::(\d+))?/(.+)$") {
    throw "Could not parse DATABASE_URL format."
}
$appUser = $Matches[2]
$appPass = $Matches[3]
$dbHost = $Matches[4]
$dbPort = if ($Matches[5]) { $Matches[5] } else { "5432" }
$appDb = $Matches[6].Split("?")[0]
$testDb = "${appDb}_test"

foreach ($ident in @($appUser, $appDb, $testDb)) {
    if ($ident -notmatch "^[A-Za-z_][A-Za-z0-9_]*$") {
        throw "Unsafe PostgreSQL identifier '$ident'. Use only letters, numbers, and underscores."
    }
}

$psql = Get-ChildItem "C:\Program Files\PostgreSQL" -Recurse -Filter "psql.exe" -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -like "*\bin\psql.exe" } |
    Select-Object -First 1 -ExpandProperty FullName
if (-not $psql) {
    throw "psql.exe not found under C:\Program Files\PostgreSQL."
}

function Invoke-PsqlScalar {
    param(
        [Parameter(Mandatory = $true)][string]$Sql,
        [Parameter(Mandatory = $true)][string]$ActionLabel
    )
    # In Windows PowerShell 5.1, stderr + 2>&1 throws under ErrorActionPreference=Stop
    # before $LASTEXITCODE is checked. Scope Continue strictly to this native call.
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $rawOutput = & $psql -h $dbHost -p $dbPort -U postgres -d postgres -w -v ON_ERROR_STOP=1 -tAc $Sql 2>&1
        $exitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevEap
    }
    $text = ""
    if ($null -ne $rawOutput) {
        $text = (($rawOutput | ForEach-Object { [string]$_ }) -join "`n").Trim()
    }
    if ($exitCode -ne 0) {
        # Never expose passwords; sanitize accidental password echo just in case.
        $safeMsg = $text
        if ($appPass) { $safeMsg = $safeMsg.Replace($appPass, "[REDACTED]") }
        if ($env:PGPASSWORD) { $safeMsg = $safeMsg.Replace($env:PGPASSWORD, "[REDACTED]") }
        if ($safeMsg -match "password authentication failed|fe_sendauth") {
            throw "PostgreSQL authentication failed while trying to $ActionLabel. Verify your 'postgres' password and re-run."
        }
        throw "PostgreSQL query failed (exit code $exitCode) while trying to $ActionLabel.`nDetail: $safeMsg"
    }
    return $text
}

function Invoke-PsqlCommand {
    param(
        [Parameter(Mandatory = $true)][string]$Sql,
        [Parameter(Mandatory = $true)][string]$ActionLabel
    )
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $rawOutput = & $psql -h $dbHost -p $dbPort -U postgres -d postgres -w -v ON_ERROR_STOP=1 -c $Sql 2>&1
        $exitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevEap
    }
    if ($exitCode -ne 0) {
        $text = ""
        if ($null -ne $rawOutput) {
            $text = (($rawOutput | ForEach-Object { [string]$_ }) -join "`n").Trim()
        }
        if ($appPass) { $text = $text.Replace($appPass, "[REDACTED]") }
        if ($env:PGPASSWORD) { $text = $text.Replace($env:PGPASSWORD, "[REDACTED]") }
        throw "PostgreSQL command failed (exit code $exitCode) while trying to $ActionLabel.`nDetail: $text"
    }
}

Write-Host "Using psql: $psql" -ForegroundColor Cyan
Write-Host "Target: host=$dbHost port=$dbPort user=$appUser db=$appDb test_db=$testDb" -ForegroundColor Cyan

$secPass = Read-Host -Prompt "Enter your local PostgreSQL 'postgres' superuser password" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPass)
try {
    $plainSuperPass = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
    if ([string]::IsNullOrEmpty($plainSuperPass)) {
        throw "Empty password entered. Please re-run and enter your 'postgres' superuser password."
    }
    $env:PGPASSWORD = $plainSuperPass

    # 0. Verify connectivity & authentication explicitly BEFORE any checks or writes
    $ping = Invoke-PsqlScalar -Sql "SELECT 1;" -ActionLabel "verify PostgreSQL connectivity and password"
    if ($ping -ne "1") {
        throw "Unexpected connectivity probe response from PostgreSQL (expected '1')."
    }
    Write-Host "Connected to PostgreSQL successfully." -ForegroundColor Green

    # 1. Check / create role safely (empty result ONLY means missing when exit code == 0)
    $roleExists = Invoke-PsqlScalar -Sql "SELECT 1 FROM pg_roles WHERE rolname='$appUser';" -ActionLabel "check if role '$appUser' exists"
    if ($roleExists -eq "1") {
        Write-Host "Role '$appUser' already exists (leaving unchanged)." -ForegroundColor Green
    } elseif ($roleExists -eq "") {
        Write-Host "Creating role '$appUser'..." -ForegroundColor Yellow
        $escapedPass = $appPass.Replace("'", "''")
        Invoke-PsqlCommand -Sql "CREATE ROLE `"$appUser`" WITH LOGIN PASSWORD '$escapedPass';" -ActionLabel "create role '$appUser'"
        Write-Host "Role '$appUser' created." -ForegroundColor Green
    } else {
        throw "Unexpected result while checking role '$appUser': '$roleExists'"
    }

    # 2. Check / create main database safely
    $dbExists = Invoke-PsqlScalar -Sql "SELECT 1 FROM pg_database WHERE datname='$appDb';" -ActionLabel "check if database '$appDb' exists"
    if ($dbExists -eq "1") {
        Write-Host "Database '$appDb' already exists (leaving unchanged)." -ForegroundColor Green
    } elseif ($dbExists -eq "") {
        Write-Host "Creating database '$appDb' owned by '$appUser'..." -ForegroundColor Yellow
        Invoke-PsqlCommand -Sql "CREATE DATABASE `"$appDb`" OWNER `"$appUser`";" -ActionLabel "create database '$appDb'"
        Write-Host "Database '$appDb' created." -ForegroundColor Green
    } else {
        throw "Unexpected result while checking database '$appDb': '$dbExists'"
    }

    # 3. Check / create test database safely
    $testExists = Invoke-PsqlScalar -Sql "SELECT 1 FROM pg_database WHERE datname='$testDb';" -ActionLabel "check if database '$testDb' exists"
    if ($testExists -eq "1") {
        Write-Host "Database '$testDb' already exists (leaving unchanged)." -ForegroundColor Green
    } elseif ($testExists -eq "") {
        Write-Host "Creating database '$testDb' owned by '$appUser'..." -ForegroundColor Yellow
        Invoke-PsqlCommand -Sql "CREATE DATABASE `"$testDb`" OWNER `"$appUser`";" -ActionLabel "create database '$testDb'"
        Write-Host "Database '$testDb' created." -ForegroundColor Green
    } else {
        throw "Unexpected result while checking database '$testDb': '$testExists'"
    }
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
    if ($bstr -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
    $plainSuperPass = $null
}

Write-Host "`nApplying Alembic migrations to '$appDb'..." -ForegroundColor Cyan
Push-Location "d:\new_project\backend"
$prevAlembicEap = $ErrorActionPreference
$ErrorActionPreference = "Continue"
try {
    .\.venv\Scripts\alembic.exe upgrade head
    if ($LASTEXITCODE -ne 0) { throw "alembic upgrade head failed (exit code $LASTEXITCODE)." }

    .\.venv\Scripts\alembic.exe current
    if ($LASTEXITCODE -ne 0) { throw "alembic current failed (exit code $LASTEXITCODE)." }

    .\.venv\Scripts\alembic.exe check
    if ($LASTEXITCODE -ne 0) { throw "alembic check reported pending schema drift (exit code $LASTEXITCODE)." }
} finally {
    $ErrorActionPreference = $prevAlembicEap
    Pop-Location
}

Write-Host "`nSUCCESS! Check http://127.0.0.1:8000/api/v1/health/ready" -ForegroundColor Green
