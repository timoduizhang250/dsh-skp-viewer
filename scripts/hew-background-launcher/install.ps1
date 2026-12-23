#requires -Version 5.1
[CmdletBinding()]
param(
    [string]$HewExe,
    [string]$InstallDir
)

$ErrorActionPreference = 'Stop'

if (-not $HewExe) {
    $repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
    $HewExe = Join-Path $repoRoot 'vendor\hew\win-x64\hew.exe'
}
if (-not (Test-Path -LiteralPath $HewExe -PathType Leaf)) {
    throw "Hew executable not found: $HewExe"
}
$HewExe = (Resolve-Path -LiteralPath $HewExe).Path

if (-not $InstallDir) {
    $InstallDir = Join-Path $env:USERPROFILE '.dsh\hew-launcher'
}
if (-not (Test-Path -LiteralPath $InstallDir)) {
    New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
}
$InstallDir = (Resolve-Path -LiteralPath $InstallDir).Path

$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $csc)) {
    throw "The .NET Framework C# compiler was not found: $csc"
}

$source = Join-Path $PSScriptRoot 'HewBackgroundLauncher.cs'
$out = Join-Path $InstallDir 'hew-background.exe'
& $csc /nologo /optimize+ /target:winexe "/out:$out" $source
if ($LASTEXITCODE -ne 0) {
    throw "Compiling the background launcher failed (csc exit code $LASTEXITCODE)."
}

Set-Content -LiteralPath (Join-Path $InstallDir 'hew-background.target') -Value $HewExe -Encoding ASCII

Write-Host "Installed: $out"
Write-Host "Target:    $HewExe"
Write-Host ''
Write-Host 'For the DSH Hew MCP connector (custom-hew), set:'
Write-Host '  args: mcp --live --launch'
Write-Host "  env:  HEW_APP=$out"
Write-Host 'When DSH connects/reconnects and no Hew instance exists, the wrapper starts Hew with its window hidden.'
