# SPDX-License-Identifier: BSD-3-Clause
# Immutable upstream release asset and its published GitHub SHA-256 digest.
# This compiler is a build tool, not a component of generated applications.
$ErrorActionPreference = 'Stop'
$version = '20261117'
$archiveName = "llvm-mingw-$version-ucrt-aarch64.zip"
$digest = 'c7f56de1d7aca15196c19083a799205390397b8b87a825aec3485e1e4f3c2cdd'
$directory = Join-Path $env:RUNNER_TEMP 'crispbasic-native-arm64-toolchain'
New-Item -ItemType Directory -Force -Path $directory | Out-Null
$archive = Join-Path $directory $archiveName
Invoke-WebRequest -Uri "https://github.com/mstorsjo/llvm-mingw/releases/download/$version/$archiveName" -OutFile $archive
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $digest) {
    throw 'LLVM-MinGW archive SHA-256 differs from the pinned upstream release'
}
Expand-Archive -LiteralPath $archive -DestinationPath $directory -Force
$bin = Join-Path $directory "llvm-mingw-$version-ucrt-aarch64/bin"
$compiler = Join-Path $bin 'aarch64-w64-mingw32-clang.exe'
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) { throw 'Native ARM64 C compiler is missing' }
"CC=$compiler" | Out-File -FilePath $env:GITHUB_ENV -Encoding utf8 -Append
$bin | Out-File -FilePath $env:GITHUB_PATH -Encoding utf8 -Append
& $compiler --version
if ($LASTEXITCODE -ne 0) { throw 'Native ARM64 compiler did not execute' }
