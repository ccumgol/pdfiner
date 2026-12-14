# Packs the built Windows programs into one .msixbundle for the Microsoft Store
# (x64 and ARM64). Tauri builds only .exe/.msi installers, so this puts the
# program, the tile icons and src-tauri/msix/AppxManifest.xml together and
# runs the Windows SDK tools on them. The Store signs the package itself.
#
#   pwsh scripts/pack-msix.ps1 -Out dist-msix
#
# The package identity comes from Partner Center (Product identity) through
# the MSSTORE_IDENTITY_NAME, MSSTORE_PUBLISHER and MSSTORE_PUBLISHER_DISPLAY_NAME
# environment variables. Without -RequireStoreIdentity, test values stand in.
param(
  [string]$Out = "dist-msix",
  [switch]$RequireStoreIdentity
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

$Targets = @(
  @{ Arch = "x64"; Triple = "x86_64-pc-windows-msvc" },
  @{ Arch = "arm64"; Triple = "aarch64-pc-windows-msvc" }
)
$Icons = "Square44x44Logo.png", "Square71x71Logo.png", "Square150x150Logo.png",
  "Square310x310Logo.png", "Wide310x150Logo.png", "StoreLogo.png"

function Find-SdkTool([string]$name) {
  $found = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\$name" -ErrorAction SilentlyContinue |
    Sort-Object FullName | Select-Object -Last 1
  if (-not $found) { throw "$name not found: install the Windows 10/11 SDK" }
  $found.FullName
}

function Get-Identity {
  $identity = @{
    IDENTITY_NAME = $env:MSSTORE_IDENTITY_NAME
    PUBLISHER = $env:MSSTORE_PUBLISHER
    PUBLISHER_DISPLAY_NAME = $env:MSSTORE_PUBLISHER_DISPLAY_NAME
  }
  $missing = @($identity.Keys | Where-Object { -not $identity[$_] })
  if ($missing.Count -eq 0) { return $identity }
  if ($RequireStoreIdentity) {
    throw "Missing Store identity: set the GitHub variables MSSTORE_$($missing -join ', MSSTORE_') (docs/RELEASING.md)"
  }
  Write-Warning "No Store identity set; packing with test values (not for upload)."
  @{ IDENTITY_NAME = "PDFiner.Test"; PUBLISHER = "CN=PDFiner Test"; PUBLISHER_DISPLAY_NAME = "PDFiner" }
}

# The Store wants four numbers with the last one 0: 1.2.3 becomes 1.2.3.0.
function Get-PackageVersion {
  $version = (Get-Content "$root\src-tauri\tauri.conf.json" -Raw | ConvertFrom-Json).version
  if ($version -notmatch '^\d+\.\d+\.\d+$') { throw "Version '$version' must look like 1.2.3 for the Store" }
  "$version.0"
}

function New-ArchPackage($target, $fields, [string]$dest, $tools) {
  $exe = "$root\src-tauri\target\$($target.Triple)\release\pdfiner.exe"
  if (-not (Test-Path $exe)) { throw "Build it first: $exe is missing" }
  $temp = if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { [IO.Path]::GetTempPath() }
  $stage = Join-Path $temp "msix-$($target.Arch)"
  Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
  New-Item -ItemType Directory "$stage\icons" | Out-Null
  Copy-Item $exe "$stage\pdfiner.exe"
  Copy-Item "$root\LICENSE" "$stage\LICENSE.txt"
  foreach ($icon in $Icons) { Copy-Item "$root\src-tauri\icons\$icon" "$stage\icons\$icon" }

  $manifest = Get-Content "$root\src-tauri\msix\AppxManifest.xml" -Raw
  $all = $fields + @{ ARCH = $target.Arch }
  foreach ($key in $all.Keys) { $manifest = $manifest.Replace("{{$key}}", [Security.SecurityElement]::Escape($all[$key])) }
  if ($manifest -match '\{\{\w+\}\}') { throw "Manifest still has a blank: $($Matches[0])" }
  Set-Content "$stage\AppxManifest.xml" $manifest -Encoding utf8

  $config = Join-Path $stage "..\priconfig-$($target.Arch).xml"
  & $tools.MakePri createconfig /cf $config /dq en-US_ko-KR /o | Out-Null
  if ($LASTEXITCODE) { throw "makepri createconfig failed" }
  & $tools.MakePri new /pr $stage /cf $config /mn "$stage\AppxManifest.xml" /of "$stage\resources.pri" /o | Out-Null
  if ($LASTEXITCODE) { throw "makepri new failed" }
  & $tools.MakeAppx pack /d $stage /p "$dest\PDFiner_$($fields.VERSION)_$($target.Arch).msix" /o
  if ($LASTEXITCODE) { throw "makeappx pack failed for $($target.Arch)" }
}

$tools = @{ MakeAppx = Find-SdkTool "makeappx.exe"; MakePri = Find-SdkTool "makepri.exe" }
$fields = (Get-Identity) + @{ VERSION = Get-PackageVersion }
$parts = Join-Path $Out "parts"
New-Item -ItemType Directory $parts -Force | Out-Null
foreach ($target in $Targets) { New-ArchPackage $target $fields $parts $tools }

$bundle = Join-Path $Out "PDFiner_$($fields.VERSION).msixbundle"
& $tools.MakeAppx bundle /d $parts /p $bundle /bv $fields.VERSION /o
if ($LASTEXITCODE) { throw "makeappx bundle failed" }
Write-Host "Store package: $bundle"
