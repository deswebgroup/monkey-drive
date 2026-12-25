$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Join-Path $PSScriptRoot '..'
$out = Join-Path $root 'vendor'
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('monkey-vendor-'+[guid]::NewGuid())
New-Item -ItemType Directory -Force $out,$tmp | Out-Null
function Fetch($url,$file,$sha) {
  Invoke-WebRequest -Uri $url -OutFile $file
  if ((Get-FileHash $file -Algorithm SHA256).Hash.ToLowerInvariant() -ne $sha) { throw "SHA256 no coincide" }
}
try {
  $zip = Join-Path $tmp 'rclone.zip'
  Fetch 'https://github.com/rclone/rclone/releases/download/v1.76.1/rclone-v1.76.1-windows-amd64.zip' $zip 'dd427474e0cdb8bf1461c742340c893f153ec7bede92e5c1c80659248ec1dfa8'
  Expand-Archive $zip (Join-Path $tmp 'rclone')
  $exe = Get-ChildItem (Join-Path $tmp 'rclone') -Recurse -Filter rclone.exe | Select-Object -First 1
  if (!$exe) { throw 'Rclone ausente' }
  Copy-Item $exe.FullName (Join-Path $out 'rclone.exe') -Force
  $license = Get-ChildItem $exe.DirectoryName -File | Where-Object Name -Match '^license' | Select-Object -First 1
  if (!$license) { throw 'Licencia Rclone ausente' }
  Copy-Item $license.FullName (Join-Path $out 'LICENSE-rclone.txt') -Force
  $msi = Join-Path $out 'winfsp.msi'
  Fetch 'https://github.com/winfsp/winfsp/releases/download/v2.2/winfsp-2.2.26323.msi' $msi '36ce01f9eedbbe6842b7fb4bedc79d7d4f71983e8aceb6877b46a07b331c7e19'
  $signature = Get-AuthenticodeSignature $msi
  if ($signature.Status -ne 'Valid') { throw 'Firma WinFsp inválida' }
  @('WinFsp: https://github.com/winfsp/winfsp/tree/v2.2','Código fuente y licencia: https://github.com/winfsp/winfsp/tree/v2.2','Rclone: https://github.com/rclone/rclone/tree/v1.76.1') | Set-Content (Join-Path $out 'THIRD-PARTY.txt')
} finally { Remove-Item $tmp -Recurse -Force }
