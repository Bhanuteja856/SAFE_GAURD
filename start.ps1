# One-command setup & start for SafeGuard (Windows PowerShell)
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "Backend")

if (-not (Test-Path ".env")) {
    Write-Host "Creating Backend/.env template — please add your MONGO_URI!" -ForegroundColor Yellow
    @(
        "PORT=5000"
        "MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/<db>?retryWrites=true&w=majority"
        "AUTH_SECRET=change_me_to_a_random_secret"
        "ADMIN_SETUP_KEY=change_me_to_a_random_hex_key"
        "MODERATOR_KEY=change_me_to_a_moderator_key"
    ) | Set-Content ".env"
}

if (-not (Test-Path "node_modules")) {
    Write-Host "Installing backend dependencies..." -ForegroundColor Cyan
    npm install
}

Write-Host "Running automated tests..." -ForegroundColor Cyan
npm test

Write-Host "Starting SafeGuard on http://localhost:5000 ..." -ForegroundColor Green
npm start
