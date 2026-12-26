# Secure local launcher to bootstrap your first HireProof AI admin account.
# Passwords are entered privately via hidden prompt and never stored or printed.

$ErrorActionPreference = "Stop"
Push-Location "d:\new_project\backend"
try {
    .\.venv\Scripts\python.exe scripts\bootstrap_admin.py
} finally {
    Pop-Location
}
