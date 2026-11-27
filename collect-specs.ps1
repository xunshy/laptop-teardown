# Collects this machine's hardware configuration and writes specs.js next to index.html.
# Usage:  pwsh -File collect-specs.ps1    (Windows PowerShell 5.1 works too)
# No serial numbers, user names or computer names are collected.
# Partition labels are left out by default because the site is published publicly;
# add -IncludeVolumeLabels to keep them.
param([switch]$IncludeVolumeLabels)

$ErrorActionPreference = 'SilentlyContinue'

function Format-Str([string]$s) { if ($null -eq $s) { return $null }; return ($s -replace '\s+', ' ').Trim() }

$cs    = Get-CimInstance Win32_ComputerSystem
$osI   = Get-CimInstance Win32_OperatingSystem
$cur   = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
$cpu   = Get-CimInstance Win32_Processor | Select-Object -First 1
$board = Get-CimInstance Win32_BaseBoard
$bios  = Get-CimInstance Win32_BIOS

# --- GPUs (physical PCI devices only; virtual display adapters are skipped) ---
$classKey = 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}'
$regGpus = @(Get-ChildItem $classKey | Where-Object { $_.PSChildName -match '^\d{4}$' } | ForEach-Object {
    $p = Get-ItemProperty $_.PSPath
    [pscustomobject]@{ desc = $p.DriverDesc; mem = $p.'HardwareInformation.qwMemorySize' }
})
$gpus = @(Get-CimInstance Win32_VideoController | Where-Object { $_.PNPDeviceID -like 'PCI\*' } | ForEach-Object {
    $name = Format-Str $_.Name
    $reg = $regGpus | Where-Object { (Format-Str $_.desc) -eq $name } | Select-Object -First 1
    $vram = if ($reg -and $reg.mem) { [int64]$reg.mem } else { [int64]$_.AdapterRAM }
    [ordered]@{
        name    = $name
        vendor  = if ($name -match 'NVIDIA') { 'NVIDIA' } elseif ($name -match 'AMD|Radeon') { 'AMD' } elseif ($name -match 'Intel') { 'Intel' } else { '' }
        vramBytes = $vram
        driver  = $_.DriverVersion
        width   = $_.CurrentHorizontalResolution
        height  = $_.CurrentVerticalResolution
        refresh = $_.CurrentRefreshRate
    }
})
# nvidia-smi gives exact VRAM and power limit when present
$smi = Get-Command nvidia-smi -ErrorAction SilentlyContinue
if ($smi) {
    $line = & nvidia-smi --query-gpu=name,memory.total,power.max_limit --format=csv,noheader,nounits 2>$null | Select-Object -First 1
    if ($line) {
        $f = $line -split ',\s*'
        foreach ($g in $gpus) { if ($g.vendor -eq 'NVIDIA') {
            $g.vramBytes = [int64]$f[1] * 1MB
            if ($f[2] -match '^[\d.]+$') { $g.powerLimitW = [double]$f[2] }
        } }
    }
}

# --- Memory ---
$memTypes = @{ 20='DDR'; 21='DDR2'; 24='DDR3'; 26='DDR4'; 27='LPDDR'; 28='LPDDR2'; 29='LPDDR3'; 30='LPDDR4'; 34='DDR5'; 35='LPDDR5' }
$modules = @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object {
    [ordered]@{
        manufacturer = Format-Str $_.Manufacturer
        partNumber   = Format-Str $_.PartNumber
        capacity     = [int64]$_.Capacity
        speed        = $_.Speed
        configuredSpeed = $_.ConfiguredClockSpeed
        slot         = Format-Str $_.DeviceLocator
        bank         = Format-Str $_.BankLabel
        type         = $memTypes[[int]$_.SMBIOSMemoryType]
    }
})

# --- Disks with their volumes ---
$disks = @(Get-PhysicalDisk | Sort-Object { [int]$_.DeviceId } | ForEach-Object {
    $n = [int]$_.DeviceId
    $vols = @(Get-Partition -DiskNumber $n | Where-Object DriveLetter | ForEach-Object {
        $v = Get-Volume -DriveLetter $_.DriveLetter
        [ordered]@{ letter = [string]$_.DriveLetter; label = $(if ($IncludeVolumeLabels) { $v.FileSystemLabel } else { '' }); fs = $v.FileSystem; size = [int64]$v.Size; free = [int64]$v.SizeRemaining }
    } | Sort-Object { $_.letter })
    [ordered]@{ number = $n; name = Format-Str $_.FriendlyName; bus = [string]$_.BusType; media = [string]$_.MediaType; size = [int64]$_.Size; volumes = $vols }
})

# --- Built-in display (EDID) ---
$display = $null
$mid = Get-CimInstance -Namespace root\wmi WmiMonitorID | Where-Object Active | Select-Object -First 1
if ($mid) {
    $par = Get-CimInstance -Namespace root\wmi WmiMonitorBasicDisplayParams | Where-Object { $_.InstanceName -eq $mid.InstanceName }
    $display = [ordered]@{
        maker    = (-join ($mid.ManufacturerName | Where-Object { $_ -ne 0 } | ForEach-Object { [char]$_ }))
        name     = (-join ($mid.UserFriendlyName | Where-Object { $_ -ne 0 } | ForEach-Object { [char]$_ }))
        widthCm  = $par.MaxHorizontalImageSize
        heightCm = $par.MaxVerticalImageSize
    }
}

# --- Network / audio ---
$network = @(Get-NetAdapter -Physical | ForEach-Object {
    [ordered]@{
        name = $_.Name; description = Format-Str $_.InterfaceDescription; linkSpeed = $_.LinkSpeed; status = [string]$_.Status
        kind = if ($_.InterfaceDescription -match 'Wireless|Wi-?Fi|WLAN|802\.11') { 'wifi' } elseif ($_.InterfaceDescription -match 'Bluetooth') { 'bluetooth' } else { 'ethernet' }
    }
})
$audio = @(Get-CimInstance Win32_SoundDevice | Where-Object { $_.PNPDeviceID -match '^(HDAUDIO|PCI|USB|INTELAUDIO)\\' } | ForEach-Object { Format-Str $_.Name })

# --- Battery ---
$battery = $null
$wb = Get-CimInstance Win32_Battery | Select-Object -First 1
if ($wb) {
    $st = Get-CimInstance -Namespace root\wmi BatteryStaticData | Select-Object -First 1
    $fc = Get-CimInstance -Namespace root\wmi BatteryFullChargedCapacity | Select-Object -First 1
    $battery = [ordered]@{
        name      = Format-Str $wb.Name
        designWh  = if ($st.DesignedCapacity) { [math]::Round($st.DesignedCapacity / 1000, 1) } else { $null }
        fullWh    = if ($fc.FullChargedCapacity) { [math]::Round($fc.FullChargedCapacity / 1000, 1) } else { $null }
        chargePct = $wb.EstimatedChargeRemaining
        charging  = ($wb.BatteryStatus -eq 2 -or $wb.BatteryStatus -ge 6)
    }
}

$specs = [ordered]@{
    collectedAt = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ss')
    system = [ordered]@{ manufacturer = Format-Str $cs.Manufacturer; model = Format-Str $cs.Model; systemType = $cs.SystemType }
    os     = [ordered]@{ caption = Format-Str $osI.Caption; version = $osI.Version; displayVersion = $cur.DisplayVersion; build = "$($cur.CurrentBuild).$($cur.UBR)"; arch = $osI.OSArchitecture }
    board  = [ordered]@{ manufacturer = Format-Str $board.Manufacturer; product = Format-Str $board.Product }
    bios   = [ordered]@{ vendor = Format-Str $bios.Manufacturer; version = Format-Str $bios.SMBIOSBIOSVersion; date = if ($bios.ReleaseDate) { $bios.ReleaseDate.ToString('yyyy-MM-dd') } else { $null } }
    cpu    = [ordered]@{ name = Format-Str $cpu.Name; cores = $cpu.NumberOfCores; threads = $cpu.NumberOfLogicalProcessors; maxMHz = $cpu.MaxClockSpeed; l2KB = $cpu.L2CacheSize; l3KB = $cpu.L3CacheSize; socket = Format-Str $cpu.SocketDesignation }
    gpus   = $gpus
    memory = [ordered]@{ totalBytes = [int64]$cs.TotalPhysicalMemory; installedBytes = [int64](($modules | ForEach-Object { $_.capacity } | Measure-Object -Sum).Sum); modules = $modules }
    disks  = $disks
    display = $display
    network = $network
    audio   = $audio
    battery = $battery
}

$json = $specs | ConvertTo-Json -Depth 8
$out = Join-Path $PSScriptRoot 'specs.js'
"// Generated by collect-specs.ps1 - rerun it to refresh.`nwindow.SPECS = $json;`n" | Set-Content -Path $out -Encoding UTF8
Write-Host "Wrote $out"
