# Use the hashes printed by media-webp.mjs on the same source and candidate.
# By default only preflight runs. Use -Write to apply, -Rollback -Write to restore.
[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$LiveCard,
  [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$SourceSHA256,
  [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$CandidateSHA256,
  [string]$Candidate,
  [switch]$Rollback,
  [switch]$Write
)

$ErrorActionPreference = 'Stop'
function Assert-MediaHash([string]$File, [string]$Expected) {
  if ((Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash -ne $Expected) {
    throw "Hash mismatch, preserve the current version: $File"
  }
}
$live = Get-Item -LiteralPath $LiveCard
if ($live.Extension -ne '.png' -or $live.LinkType -or $live.Directory.Name -ne 'characters' -or $SourceSHA256 -eq $CandidateSHA256) {
  throw 'Expected a non-linked PNG under characters and two distinct SHA-256 values.'
}
$key = $SourceSHA256.Substring(0,16) + '-' + $CandidateSHA256.Substring(0,16)
$dir = Join-Path $live.Directory.Parent.FullName ('backups/media-' + $key.ToLowerInvariant())
$original = Join-Path $dir 'before.png'
if ($Rollback) {
  $incoming = $original
  $prior = $CandidateSHA256
  $next = $SourceSHA256
  $backup = Join-Path $dir 'before-rollback.png'
} else {
  if (-not $Candidate) { throw 'A candidate PNG is required to install.' }
  $incoming = (Get-Item -LiteralPath $Candidate).FullName
  $prior = $SourceSHA256
  $next = $CandidateSHA256
  $backup = $original
}
if (Test-Path -LiteralPath $backup) { throw "Backup already exists: $backup" }
Assert-MediaHash $live.FullName $prior
Assert-MediaHash $incoming $next
if ($Write) {
  [void][IO.Directory]::CreateDirectory($dir)
  $pending = Join-Path $dir ([IO.Path]::GetRandomFileName())
  [IO.File]::Copy($incoming, $pending, $false)
  [IO.File]::SetLastWriteTimeUtc($pending, [DateTime]::UtcNow)
  Assert-MediaHash $pending $next
  Assert-MediaHash $live.FullName $prior
  [IO.File]::Replace($pending, $live.FullName, $backup)
  Assert-MediaHash $backup $prior
  Assert-MediaHash $live.FullName $next
}
[pscustomobject]@{ Write = $Write.IsPresent; Rollback = $Rollback.IsPresent; Backup = $backup; NextSHA256 = $next }
