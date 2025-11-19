Param()

$projectRoot = Resolve-Path "$PSScriptRoot/.."
$serverPath = Join-Path $projectRoot "server"
$resetToken = $env:ADMIN_RESET_TOKEN
if (-not $resetToken -or $resetToken.Trim().Length -eq 0) {
    $resetToken = "local-reset"
}
$env:ADMIN_RESET_TOKEN = $resetToken

function Start-Window {
    param (
        [string]$Command,
        [string]$WorkingDirectory
    )

    $escapedDir = $WorkingDirectory.Replace('"', '`"')
    $escapedCmd = $Command.Replace('"', '`"')
    Start-Process -FilePath "powershell" -ArgumentList "-NoExit", "-Command", "cd `"$escapedDir`"; $escapedCmd" -WindowStyle Normal | Out-Null
}

function Wait-ForPort {
    param(
        [string]$HostName,
        [int]$Port,
        [int]$TimeoutSeconds = 30
    )

    $stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
    while ($stopwatch.Elapsed.TotalSeconds -lt $TimeoutSeconds) {
        try {
            $client = New-Object System.Net.Sockets.TcpClient
            $async = $client.BeginConnect($HostName, $Port, $null, $null)
            $wait = $async.AsyncWaitHandle.WaitOne(500)
            if ($wait -and $client.Connected) {
                $client.EndConnect($async)
                $client.Close()
                return $true
            }
            $client.Close()
        } catch {
            Start-Sleep -Milliseconds 250
        }
        Start-Sleep -Milliseconds 250
    }
    return $false
}

Write-Host "Iniciando entorno local (sin Cloudflare)..." -ForegroundColor Cyan

# Matar procesos de Node.js que puedan estar corriendo en el puerto 8081
Write-Host "Limpiando procesos anteriores..." -ForegroundColor Yellow
try {
    $existingProcesses = Get-NetTCPConnection -LocalPort 8081 -ErrorAction SilentlyContinue | ForEach-Object { Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue } | Where-Object { $_.ProcessName -eq 'node' } | Select-Object -Unique
    if ($existingProcesses) {
        $existingProcesses | ForEach-Object {
            Write-Host "  Deteniendo proceso Node.js PID $($_.Id)..." -ForegroundColor Yellow
            Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
        }
        Start-Sleep -Seconds 1
    }
} catch {
    Write-Warning "No se pudieron limpiar procesos anteriores: $_"
}

Write-Host "Abriendo ventana para el servidor WebSocket..." -ForegroundColor Cyan
# Limpiar caché de Node.js antes de iniciar
Push-Location $serverPath
try {
    # Limpiar caché de módulos si existe
    if (Test-Path ".node_modules") {
        Remove-Item -Recurse -Force ".node_modules" -ErrorAction SilentlyContinue
    }
} catch {
    # Ignore
}
Pop-Location

Start-Window -Command "npm start" -WorkingDirectory $serverPath

Write-Host "Esperando a que el servidor responda en ws://localhost:8081 ..." -ForegroundColor Yellow
if (Wait-ForPort -HostName "localhost" -Port 8081 -TimeoutSeconds 30) {
    Write-Host "Servidor listo. Reiniciando mesa para empezar limpio..." -ForegroundColor Green
    Start-Sleep -Seconds 3  # Dar tiempo al servidor para inicializar completamente y ejecutar el reset automático
    
    # Ejecutar reset adicional por si acaso
    try {
        Push-Location $serverPath
        $env:ADMIN_RESET_TOKEN = $resetToken
        Write-Host "  Ejecutando reset adicional..." -ForegroundColor Yellow
        $resetResult = npm run reset 2>&1 | Out-String
        if ($LASTEXITCODE -eq 0) {
            Write-Host "  Mesa reiniciada correctamente." -ForegroundColor Green
        } else {
            Write-Warning "  El comando reset terminó con código $LASTEXITCODE"
            if ($resetResult) {
                Write-Host $resetResult
            }
        }
        Start-Sleep -Seconds 1  # Esperar un momento después del reset
    } catch {
        Write-Warning "No se pudo ejecutar reset adicional: $_"
    } finally {
        Pop-Location
    }
} else {
    Write-Warning "No se pudo confirmar la disponibilidad del servidor WebSocket después de 30 segundos."
    Write-Warning "El servidor debería haber reiniciado la mesa automáticamente al iniciar."
}

Write-Host "Compilando y sirviendo el frontend en http://localhost:4200 ..."
Start-Window -Command "npm run start:http" -WorkingDirectory $projectRoot

$ipAddress = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1 -ExpandProperty IPAddress)

Write-Host ""  # línea en blanco
Write-Host "Todo está levantado." -ForegroundColor Green
Write-Host "Accesos disponibles:" -ForegroundColor Cyan
Write-Host "  • Desde esta máquina: http://localhost:4200/"
if ($ipAddress) {
    Write-Host "  • Desde tu red local: http://$ipAddress:4200/"
}
Write-Host "Detén cada ventana cuando termines la partida." -ForegroundColor Yellow
