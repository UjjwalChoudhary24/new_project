# Secure local launcher to reset an existing HireProof AI admin account password.
# Passwords are entered privately via hidden prompt and never stored or printed.

$ErrorActionPreference = "Stop"
Push-Location "d:\new_project\backend"
try {
    .\.venv\Scripts\python.exe scripts\reset_admin_password.py
} finally {
    Pop-Location
}
