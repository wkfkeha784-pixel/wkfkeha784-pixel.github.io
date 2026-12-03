# Run from any working directory. Downloads a verified portable Hugo into a temporary folder.
$ErrorActionPreference = 'Stop'
$version = '0.171.0'
$sha = 'dfb3ce650476a9dd310f3a0a46af48e57842c7f19460bf2d5d17e023fe12b21f'
$root = Split-Path -Parent $PSScriptRoot
$py = Get-Command py.exe -ErrorAction SilentlyContinue
if (-not $py) { throw 'Python 3 launcher not found. Use Codex or CI instead.' }
& $py.Source -3 --version
if ($LASTEXITCODE -ne 0) { throw 'Python 3 unavailable.' }
$temp = Join-Path ([IO.Path]::GetTempPath()) ('archive-hugo-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $temp | Out-Null
try {
    $zip = Join-Path $temp 'hugo.zip'
    $url = "https://github.com/gohugoio/hugo/releases/download/v$version/hugo_${version}_windows-amd64.zip"
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant() -ne $sha) { throw 'Hugo SHA256 mismatch.' }
    Write-Host 'PASS: Hugo SHA256 matches official release digest.'
    Expand-Archive -LiteralPath $zip -DestinationPath $temp
    & $py.Source -3 (Join-Path $root 'scripts\verify_site.py') --hugo (Join-Path $temp 'hugo.exe')
    if ($LASTEXITCODE -ne 0) { throw "Hugo QA failed (exit $LASTEXITCODE)." }
} finally {
    Remove-Item -LiteralPath $temp -Recurse -Force
}
