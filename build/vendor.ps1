$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$root=Split-Path $PSScriptRoot -Parent
$out=Join-Path $root 'vendor'
$tmp=Join-Path ([IO.Path]::GetTempPath()) ('monkey-vendor-'+[guid]::NewGuid())
New-Item -ItemType Directory -Force $out,$tmp | Out-Null
try {
 $zip=Join-Path $tmp 'rclone.zip'
 Invoke-WebRequest 'https://github.com/rclone/rclone/releases/download/v1.76.1/rclone-v1.76.1-windows-amd64.zip' -OutFile $zip
 if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'dd427474e0cdb8bf1461c742340c893f153ec7bede92e5c1c80659248ec1dfa8') {throw 'Hash Rclone inválido'}
 Expand-Archive $zip (Join-Path $tmp 'rclone')
 $exe=Get-ChildItem (Join-Path $tmp 'rclone') -Recurse -Filter rclone.exe | Select-Object -First 1
 if (!$exe) {throw 'Rclone ausente'}
 Copy-Item $exe.FullName (Join-Path $out 'rclone.exe') -Force
 Copy-Item (Join-Path $PSScriptRoot 'LICENSE-rclone.txt') (Join-Path $out 'LICENSE-rclone.txt') -Force
 'Rclone: https://github.com/rclone/rclone/tree/v1.76.1' | Set-Content (Join-Path $out 'THIRD-PARTY.txt')
 Add-Type -AssemblyName System.Drawing
 $source=[Drawing.Image]::FromFile((Join-Path $root 'src/desktop/monkey.png'))
 $bitmap=[Drawing.Bitmap]::new(256,256)
 $g=[Drawing.Graphics]::FromImage($bitmap)
 $g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
 $g.DrawImage($source,0,0,256,256)
 $stream=[IO.MemoryStream]::new()
 $bitmap.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
 $bytes=$stream.ToArray()
 $writer=[IO.BinaryWriter]::new([IO.File]::Create((Join-Path $PSScriptRoot 'icon.ico')))
 try {
 $writer.Write([uint16]0);$writer.Write([uint16]1);$writer.Write([uint16]1)
 $writer.Write([byte]0);$writer.Write([byte]0);$writer.Write([byte]0);$writer.Write([byte]0)
 $writer.Write([uint16]1);$writer.Write([uint16]32);$writer.Write([uint32]$bytes.Length);$writer.Write([uint32]22);$writer.Write($bytes)
 } finally {$writer.Dispose();$stream.Dispose();$g.Dispose();$bitmap.Dispose();$source.Dispose()}
 Copy-Item (Join-Path $PSScriptRoot 'icon.ico') (Join-Path $out 'monkey.ico') -Force
} finally {Remove-Item $tmp -Recurse -Force}
