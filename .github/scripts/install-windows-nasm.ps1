# SPDX-License-Identifier: BSD-3-Clause
$ErrorActionPreference = 'Stop'
$directory = Join-Path $env:RUNNER_TEMP 'crispbasic-nasm-2.16.03'
New-Item -ItemType Directory -Force -Path $directory | Out-Null
$archive = Join-Path $directory 'nasm.zip'
Invoke-WebRequest -Uri 'https://www.nasm.us/pub/nasm/releasebuilds/2.16.03/win64/nasm-2.16.03-win64.zip' -OutFile $archive
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne '3ee4782247bcb874378d02f7eab4e294a84d3d15f3f6ee2de2f47a46aa7226e6') {
    throw 'NASM archive differs from the pinned official release'
}
Expand-Archive -LiteralPath $archive -DestinationPath $directory -Force
$assembler = Join-Path $directory 'nasm-2.16.03/nasm.exe'
if (-not (Test-Path -LiteralPath $assembler -PathType Leaf)) { throw 'NASM executable missing' }
"NASM=$assembler" | Out-File -FilePath $env:GITHUB_ENV -Encoding utf8 -Append
& $assembler -v
if ($LASTEXITCODE -ne 0) { throw 'NASM failed to execute' }
