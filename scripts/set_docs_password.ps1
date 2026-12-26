# Securely configure HTTP Basic Auth credentials for HireProof AI API Docs (/docs, /redoc, /openapi.json).
# Your password is entered privately (hidden input) and saved only in d:\new_project\.env.

$ErrorActionPreference = "Stop"
$envPath = "d:\new_project\.env"

Write-Host "=== HireProof AI — Lock API Docs (/docs, /redoc, /openapi.json) ==="
$username = Read-Host "Docs username (press Enter for 'admin')"
if ([string]::IsNullOrWhiteSpace($username)) {
    $username = "admin"
}

$sec1 = Read-Host -AsSecureString "Enter new API Docs password (min 10 chars, hidden)"
$bstr1 = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec1)
try {
    $pw1 = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr1)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr1)
}

if ([string]::IsNullOrEmpty($pw1) -or $pw1.Length -lt 10) {
    Write-Host "Error: Password must be at least 10 characters." -ForegroundColor Red
    exit 1
}

$sec2 = Read-Host -AsSecureString "Confirm API Docs password (hidden)"
$bstr2 = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec2)
try {
    $pw2 = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr2)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr2)
}

if ($pw1 -ne $pw2) {
    Write-Host "Error: Passwords do not match." -ForegroundColor Red
    exit 1
}

$lines = @()
if (Test-Path $envPath) {
    $lines = Get-Content $envPath
}

$updated = $lines | Where-Object {
    $_ -notmatch '^DOCS_AUTH_ENABLED=' -and
    $_ -notmatch '^DOCS_USERNAME=' -and
    $_ -notmatch '^DOCS_PASSWORD='
}

$updated += ""
$updated += "# API Docs HTTP Basic Auth lock"
$updated += "DOCS_AUTH_ENABLED=true"
$updated += "DOCS_USERNAME=$username"
$updated += "DOCS_PASSWORD=$pw1"

[System.IO.File]::WriteAllLines($envPath, $updated, [System.Text.UTF8Encoding]::new($false))
Write-Host "SUCCESS: API Docs locked with username '$username'. Restart the backend server to activate." -ForegroundColor Green
