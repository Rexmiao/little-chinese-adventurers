[CmdletBinding()]
param(
    [string]$Voice = 'Microsoft Yaoyao',
    [string]$RobotVoice = 'Microsoft Kangkang',
    [string]$DinoVoice = '',
    [ValidateRange(-3, 2)][int]$Rate = -1,
    [ValidateRange(1, 100)][int]$Volume = 90,
    [switch]$SampleVoices,
    [switch]$PlanOnly
)

$ErrorActionPreference = 'Stop'
# Modern installed Mandarin voices are visible to System.Speech in PowerShell 7.
# Keep the documented Windows PowerShell entry point usable without registry edits.
if ($PSVersionTable.PSVersion.Major -lt 7 -and
    ($Voice -notlike '* Desktop' -or ($RobotVoice -and $RobotVoice -notlike '* Desktop') -or
    ($DinoVoice -and $DinoVoice -notlike '* Desktop'))) {
    $modernShell = Get-Command pwsh -ErrorAction SilentlyContinue
    if (-not $modernShell) {
        throw 'PowerShell 7 is needed for Yaoyao/Kangkang. Use installed Desktop voices explicitly if PowerShell 7 is unavailable.'
    }
    $forwardArgs = @('-NoProfile', '-File', $PSCommandPath, '-Voice', $Voice, '-Rate', $Rate, '-Volume', $Volume)
    if ($RobotVoice) { $forwardArgs += @('-RobotVoice', $RobotVoice) }
    if ($DinoVoice) { $forwardArgs += @('-DinoVoice', $DinoVoice) }
    if ($SampleVoices) { $forwardArgs += '-SampleVoices' }
    if ($PlanOnly) { $forwardArgs += '-PlanOnly' }
    & $modernShell.Source @forwardArgs
    if ($LASTEXITCODE -ne 0) { throw 'Audio generation in PowerShell 7 failed.' }
    return
}

$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$audioRoot = [System.IO.Path]::GetFullPath((Join-Path $projectRoot 'dist\audio'))
$projectPrefix = $projectRoot.TrimEnd('\') + '\'
if (-not $audioRoot.StartsWith($projectPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'Audio output must stay inside the project directory.'
}

# Reject junctions/symlinks, while allowing Dropbox cloud-placeholder attributes.
foreach ($directory in @((Join-Path $projectRoot 'dist'), $audioRoot)) {
    if (Test-Path -LiteralPath $directory) {
        $item = Get-Item -LiteralPath $directory -Force
        if (-not $item.PSIsContainer -or $item.LinkType -or @($item.Target | Where-Object { $_ }).Count -gt 0) {
            throw "Output directory is not an ordinary directory: $directory"
        }
    }
}
New-Item -ItemType Directory -Path $audioRoot -Force | Out-Null

function Assert-SafeOutput([string]$Path, [switch]$Directory, [string]$AllowedRoot = $audioRoot) {
    $absolute = [System.IO.Path]::GetFullPath($Path)
    $allowedAbsolute = [System.IO.Path]::GetFullPath($AllowedRoot)
    if (-not $allowedAbsolute.StartsWith($projectPrefix, [System.StringComparison]::OrdinalIgnoreCase) -or
        -not $absolute.StartsWith($allowedAbsolute.TrimEnd('\') + '\', [System.StringComparison]::OrdinalIgnoreCase)) {
        throw 'Generated file is outside its expected project directory.'
    }
    if (Test-Path -LiteralPath $absolute) {
        $existing = Get-Item -LiteralPath $absolute -Force
        if ($existing.PSIsContainer -ne [bool]$Directory -or $existing.LinkType -or @($existing.Target | Where-Object { $_ }).Count -gt 0) {
            throw "Output file is not an ordinary file: $absolute"
        }
    }
    return $absolute
}

function Read-WaveInfo([string]$Path) {
    $stream = [System.IO.File]::OpenRead($Path)
    $reader = New-Object System.IO.BinaryReader($stream)
    try {
        if ($stream.Length -le 44) { throw "Empty or truncated WAV: $Path" }
        $riff = [System.Text.Encoding]::ASCII.GetString($reader.ReadBytes(4))
        $riffBytes = $reader.ReadUInt32()
        $wave = [System.Text.Encoding]::ASCII.GetString($reader.ReadBytes(4))
        if ($riff -ne 'RIFF' -or $wave -ne 'WAVE' -or $riffBytes -ne ($stream.Length - 8)) {
            throw "Invalid RIFF/WAVE header: $Path"
        }
        $hasFormat = $false
        $dataBytes = 0L
        while ($stream.Position + 8 -le $stream.Length) {
            $chunk = [System.Text.Encoding]::ASCII.GetString($reader.ReadBytes(4))
            $chunkBytes = $reader.ReadUInt32()
            $chunkEnd = $stream.Position + $chunkBytes
            if ($chunkEnd -gt $stream.Length) { throw "Truncated WAV chunk: $Path" }
            if ($chunk -eq 'fmt ') {
                if ($chunkBytes -lt 16) { throw "Invalid WAV format chunk: $Path" }
                $format = $reader.ReadUInt16()
                $channels = $reader.ReadUInt16()
                $sampleRate = $reader.ReadUInt32()
                $byteRate = $reader.ReadUInt32()
                $blockAlign = $reader.ReadUInt16()
                $bits = $reader.ReadUInt16()
                if ($format -ne 1 -or $channels -ne 1 -or $sampleRate -ne 22050 -or
                    $byteRate -ne 44100 -or $blockAlign -ne 2 -or $bits -ne 16) {
                    throw "Unexpected WAV format (expected 22050 Hz, PCM16, mono): $Path"
                }
                $hasFormat = $true
            }
            if ($chunk -eq 'data') { $dataBytes += $chunkBytes }
            $stream.Position = $chunkEnd + ($chunkBytes % 2)
        }
        if (-not $hasFormat -or $dataBytes -lt 2205) { throw "WAV has no usable speech data: $Path" }
        return [PSCustomObject]@{
            bytes = $stream.Length
            durationSeconds = [Math]::Round($dataBytes / 44100.0, 3)
        }
    }
    finally {
        $reader.Dispose()
        $stream.Dispose()
    }
}

function Speak-Clip($Synthesizer, [string]$Text) {
    # A short extra pause between full sentences helps a child follow narration.
    # Keep words and short option labels together; do not change pitch.
    if ($Text.Length -gt 30) {
        $escaped = [System.Security.SecurityElement]::Escape($Text)
        $body = [System.Text.RegularExpressions.Regex]::Replace($escaped, '([。！？!?；;])(?=.)', '$1<break time="180ms"/>')
        $ssml = '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-CN">' + $body + '</speak>'
        $Synthesizer.SpeakSsml($ssml)
    }
    else { $Synthesizer.Speak($Text) }
}

function Publish-GeneratedFile([string]$Source, [string]$Destination, [string]$SourceRoot = $audioRoot, [string]$DestinationRoot = $audioRoot) {
    $safeSource = Assert-SafeOutput $Source -AllowedRoot $SourceRoot
    $safeDestination = Assert-SafeOutput $Destination -AllowedRoot $DestinationRoot
    for ($attempt = 0; $attempt -lt 5; $attempt++) {
        try {
            # Overwriting with CopyFile works for Dropbox placeholders where
            # Move-Item -Force can remove a destination and then fail to rename.
            [System.IO.File]::Copy($safeSource, $safeDestination, $true)
            if ((Get-Item -LiteralPath $safeSource).Length -ne (Get-Item -LiteralPath $safeDestination).Length) {
                throw 'Published file size does not match the verified source.'
            }
            return
        }
        catch {
            if ($attempt -eq 4) { throw }
            Start-Sleep -Milliseconds 150
        }
    }
}

function Get-MetadataValue($Object, [string]$Name, $Fallback) {
    if ($null -ne $Object) {
        $property = $Object.PSObject.Properties[$Name]
        if ($null -ne $property -and $null -ne $property.Value) { return $property.Value }
    }
    return $Fallback
}

function Get-SynthesisKey([string]$Text, [string]$VoiceName, [int]$SpeechRate, [int]$SpeechVolume, [int]$Pause = 180) {
    $payload = ConvertTo-Json -InputObject @('tts-v1', $Text, $VoiceName, $SpeechRate, $SpeechVolume, 22050, 16, 1, $Pause) -Compress
    $hasher = [System.Security.Cryptography.SHA256]::Create()
    try {
        $hash = $hasher.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($payload))
        return [BitConverter]::ToString($hash).Replace('-', '').ToLowerInvariant()
    }
    finally { $hasher.Dispose() }
}

Add-Type -AssemblyName System.Speech
$synth = $null
$sourceCacheRoot = [System.IO.Path]::GetFullPath((Join-Path $projectRoot '.cache\audio-source'))
foreach ($cacheDirectory in @((Join-Path $projectRoot '.cache'), $sourceCacheRoot)) {
    if (Test-Path -LiteralPath $cacheDirectory) {
        $cacheItem = Get-Item -LiteralPath $cacheDirectory -Force
        if (-not $cacheItem.PSIsContainer -or $cacheItem.LinkType -or @($cacheItem.Target | Where-Object { $_ }).Count -gt 0) {
            throw "Audio source cache is not an ordinary project directory: $cacheDirectory"
        }
    }
}
New-Item -ItemType Directory -Path $sourceCacheRoot -Force | Out-Null
$sourcePath = Assert-SafeOutput (Join-Path $sourceCacheRoot '.build-source.json') -AllowedRoot $sourceCacheRoot
try {
    $format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
        22050,
        [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
        [System.Speech.AudioFormat.AudioChannel]::Mono
    )

    if ($SampleVoices) {
        $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
        $synth.SelectVoice($Voice)
        if ($synth.Voice.Culture.Name -ne 'zh-CN') { throw 'Select an installed zh-CN Mandarin voice.' }
        $sampleCacheRoot = [System.IO.Path]::GetFullPath((Join-Path $projectRoot '.cache\audio-source'))
        foreach ($cacheDirectory in @((Join-Path $projectRoot '.cache'), $sampleCacheRoot, (Join-Path $sampleCacheRoot 'samples'))) {
            if (Test-Path -LiteralPath $cacheDirectory) {
                $cacheItem = Get-Item -LiteralPath $cacheDirectory -Force
                if (-not $cacheItem.PSIsContainer -or $cacheItem.LinkType -or @($cacheItem.Target | Where-Object { $_ }).Count -gt 0) {
                    throw "Voice samples cache is not an ordinary project directory: $cacheDirectory"
                }
            }
        }
        $sampleRoot = Assert-SafeOutput (Join-Path $sampleCacheRoot 'samples') -Directory -AllowedRoot $sampleCacheRoot
        New-Item -ItemType Directory -Path $sampleRoot -Force | Out-Null
        $samples = @()
        $voiceNames = @('Microsoft Huihui Desktop', 'Microsoft Huihui', 'Microsoft Yaoyao', 'Microsoft Kangkang')
        $installed = @($synth.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'zh-CN' })
        foreach ($name in $voiceNames) {
            $sampleSynth = New-Object System.Speech.Synthesis.SpeechSynthesizer
            $fileName = 'voice-' + ($name.ToLowerInvariant() -replace '^microsoft ', '' -replace '[^a-z0-9]+', '-') + '.wav'
            $samplePath = Assert-SafeOutput (Join-Path $sampleRoot $fileName) -AllowedRoot $sampleCacheRoot
            try {
                if (-not ($installed | Where-Object { $_.VoiceInfo.Name -eq $name })) { throw 'Voice is not available in this PowerShell runtime.' }
                $sampleSynth.SelectVoice($name)
                $sampleSynth.Rate = $Rate
                $sampleSynth.Volume = $Volume
                $sampleSynth.SetOutputToWaveFile($samplePath, $format)
                $sampleSynth.Speak('你好，小探险家。我是你的好朋友。小恐龙想喝水，你愿意帮帮它吗？我们一起找找吧。')
                $sampleSynth.SetOutputToNull()
                $sampleInfo = Read-WaveInfo $samplePath
                $samples += [PSCustomObject]@{ voice = $name; available = $true; file = '.cache/audio-source/samples/' + $fileName; bytes = $sampleInfo.bytes; durationSeconds = $sampleInfo.durationSeconds }
            }
            catch {
                $samples += [PSCustomObject]@{ voice = $name; available = $false; error = $_.Exception.Message }
            }
            finally { $sampleSynth.Dispose() }
        }
        $sampleJson = $samples | ConvertTo-Json -Depth 4
        $sampleManifestPath = Assert-SafeOutput (Join-Path $sampleRoot 'voices.json') -AllowedRoot $sampleCacheRoot
        [System.IO.File]::WriteAllText($sampleManifestPath, $sampleJson, (New-Object System.Text.UTF8Encoding($false)))
        $samples | Format-Table voice, available, durationSeconds -AutoSize
        return
    }

    # Node writes UTF-8 directly, avoiding Windows PowerShell console encodings.
    $exportCode = @'
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
const [modulePath, outputPath] = process.argv.slice(1);
const { getAudioClips } = await import(pathToFileURL(modulePath));
writeFileSync(outputPath, JSON.stringify(getAudioClips()), 'utf8');
'@
    & node --input-type=module -e $exportCode (Join-Path $projectRoot 'dist\audio-catalog.js') $sourcePath
    if ($LASTEXITCODE -ne 0) { throw 'Could not export the full audio catalog.' }
    $clips = @(Get-Content -LiteralPath $sourcePath -Raw -Encoding UTF8 | ConvertFrom-Json)
    if ($clips.Count -lt 37) { throw 'The full catalog must include the original lesson recordings.' }
    $existingManifestPath = Assert-SafeOutput (Join-Path $audioRoot 'manifest.json')
    $previousManifest = $null
    if (Test-Path -LiteralPath $existingManifestPath) {
        $previousManifest = Get-Content -LiteralPath $existingManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
    }
    $plan = New-Object System.Collections.Generic.List[object]
    $seenIds = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($clip in $clips) {
        if ($clip.id -notmatch '^[a-z0-9]+(?:-[a-z0-9]+)*$' -or
            [string]::IsNullOrWhiteSpace($clip.text) -or -not $seenIds.Add($clip.id)) {
            throw 'Invalid or duplicated speech clip.'
        }
        $clipVoice = $Voice
        if ($clip.role -eq 'robot' -and $RobotVoice) { $clipVoice = $RobotVoice }
        if ($clip.role -eq 'dino' -and $DinoVoice) { $clipVoice = $DinoVoice }
        $key = Get-SynthesisKey $clip.text $clipVoice $Rate $Volume
        $cachedWav = Assert-SafeOutput (Join-Path $sourceCacheRoot ($clip.id + '.wav')) -AllowedRoot $sourceCacheRoot
        $old = Get-MetadataValue (Get-MetadataValue $previousManifest 'clips' $null) $clip.id $null
        $oldKey = Get-MetadataValue $old 'synthesisKey' ''
        if ($old -and -not $oldKey) {
            # Backfill legacy keys from the exact settings used for the original
            # recordings instead of re-synthesizing all existing clips once.
            $oldRate = Get-MetadataValue $old 'rate' (Get-MetadataValue $previousManifest 'rate' -1)
            $oldVolume = Get-MetadataValue $old 'volume' (Get-MetadataValue $previousManifest 'volume' 90)
            $oldPause = Get-MetadataValue $old 'sentencePauseMilliseconds' (Get-MetadataValue $previousManifest 'sentencePauseMilliseconds' 180)
            $oldKey = Get-SynthesisKey $old.text $old.voice $oldRate $oldVolume $oldPause
        }
        $canReuse = $old -and $oldKey -eq $key -and (Test-Path -LiteralPath $cachedWav)
        $sourceHash = $null
        if ($canReuse) {
            $sourceHash = (Get-FileHash -LiteralPath $cachedWav -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($old.sourceSha256 -and $sourceHash -ne $old.sourceSha256) { $canReuse = $false }
        }
        $plan.Add([PSCustomObject]@{
            clip = $clip; voice = $clipVoice; key = $key; cachedWav = $cachedWav
            old = $old; reuse = [bool]$canReuse; sourceHash = $sourceHash
        })
    }
    $changed = @($plan | Where-Object { -not $_.reuse })
    if ($PlanOnly) {
        [PSCustomObject]@{
            total = $plan.Count
            synthesize = $changed.Count
            reuse = $plan.Count - $changed.Count
            changedIds = @($changed | ForEach-Object { $_.clip.id })
        } | ConvertTo-Json -Depth 4
        return
    }

    $stagingRoot = Assert-SafeOutput (Join-Path $sourceCacheRoot ('.tts-' + [Guid]::NewGuid().ToString('N'))) -Directory -AllowedRoot $sourceCacheRoot
    New-Item -ItemType Directory -Path $stagingRoot | Out-Null
    if ($changed.Count -gt 0) {
        $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
        $synth.Rate = $Rate
        $synth.Volume = $Volume
        foreach ($requiredVoice in @($changed | ForEach-Object { $_.voice } | Select-Object -Unique)) {
            $synth.SelectVoice($requiredVoice)
            if ($synth.Voice.Culture.Name -ne 'zh-CN') { throw "Voice is not zh-CN: $requiredVoice" }
        }
    }
    $manifestClips = [ordered]@{}
    $totalBytes = 0L
    $totalSeconds = 0.0
    foreach ($item in $plan) {
        $clip = $item.clip
        $record = [ordered]@{}
        if ($item.reuse) {
            $info = Read-WaveInfo $item.cachedWav
            foreach ($property in $item.old.PSObject.Properties) { $record[$property.Name] = $property.Value }
            $publishedMp3 = Assert-SafeOutput (Join-Path $audioRoot ($clip.id + '.mp3'))
            $validMp3 = $item.old.format -eq 'mp3' -and (Test-Path -LiteralPath $publishedMp3)
            if ($validMp3) {
                $validMp3 = (Get-FileHash -LiteralPath $publishedMp3 -Algorithm SHA256).Hash.ToLowerInvariant() -eq $item.old.sha256
            }
            if (-not $validMp3) {
                # A missing/corrupt MP3 can be repaired from its cached WAV.
                $record['file'] = 'audio/' + $clip.id + '.wav'
                $record['format'] = 'wav'
                $record['bytes'] = $info.bytes
            }
            $record['sourceSha256'] = $item.sourceHash
        }
        else {
            if ($synth.Voice.Name -ne $item.voice) { $synth.SelectVoice($item.voice) }
            $outputPath = Assert-SafeOutput (Join-Path $stagingRoot ($clip.id + '.wav')) -AllowedRoot $sourceCacheRoot
            $synth.SetOutputToWaveFile($outputPath, $format)
            Speak-Clip $synth $clip.text
            $synth.SetOutputToNull()
            $info = Read-WaveInfo $outputPath
            $record['file'] = 'audio/' + $clip.id + '.wav'
            $record['format'] = 'wav'
            $record['bytes'] = $info.bytes
            $record['durationSeconds'] = $info.durationSeconds
            $record['sourceSha256'] = (Get-FileHash -LiteralPath $outputPath -Algorithm SHA256).Hash.ToLowerInvariant()
        }
        $record['text'] = $clip.text
        $record['voice'] = $item.voice
        $record['role'] = $clip.role
        $record['synthesisKey'] = $item.key
        $record['rate'] = $Rate
        $record['volume'] = $Volume
        $record['sentencePauseMilliseconds'] = 180
        $manifestClips[$clip.id] = $record
        $totalBytes += $info.bytes
        $totalSeconds += $info.durationSeconds
    }

    # All changed WAVs are validated before cached sources or the manifest change.
    foreach ($item in $changed) {
        $source = Assert-SafeOutput (Join-Path $stagingRoot ($item.clip.id + '.wav')) -AllowedRoot $sourceCacheRoot
        Publish-GeneratedFile $source $item.cachedWav $sourceCacheRoot $sourceCacheRoot
    }

    $manifest = [ordered]@{
        version = 3
        generatedAt = $(if ($changed.Count -gt 0) { [DateTime]::UtcNow.ToString('o') } else { Get-MetadataValue $previousManifest 'generatedAt' ([DateTime]::UtcNow.ToString('o')) })
        voice = $Voice
        robotVoice = $RobotVoice
        locale = 'zh-CN'
        rate = $Rate
        sampleRate = 22050
        channels = 1
        volume = $Volume
        sentencePauseMilliseconds = 180
        format = $(if (@($manifestClips.Values | Where-Object { $_.format -eq 'wav' }).Count) { 'mixed' } else { 'mp3' })
        compressedAt = Get-MetadataValue $previousManifest 'compressedAt' $null
        clips = $manifestClips
    }
    $manifestPath = Assert-SafeOutput (Join-Path $stagingRoot 'manifest.json') -AllowedRoot $sourceCacheRoot
    $manifestJson = $manifest | ConvertTo-Json -Depth 8
    [System.IO.File]::WriteAllText($manifestPath, $manifestJson, (New-Object System.Text.UTF8Encoding($false)))
    $finalManifest = Assert-SafeOutput (Join-Path $audioRoot 'manifest.json')
    Publish-GeneratedFile $manifestPath $finalManifest $sourceCacheRoot $audioRoot
    foreach ($stagedFile in Get-ChildItem -LiteralPath $stagingRoot -File -Force) {
        $safeStagedFile = Assert-SafeOutput $stagedFile.FullName -AllowedRoot $sourceCacheRoot
        Remove-Item -LiteralPath $safeStagedFile -Force -ErrorAction SilentlyContinue
    }
    # Dropbox can briefly retain an open handle after the last move. An empty
    # staging-directory cleanup must not mark a fully published audio set failed.
    for ($cleanupAttempt = 0; $cleanupAttempt -lt 3 -and (Test-Path -LiteralPath $stagingRoot); $cleanupAttempt++) {
        if (@(Get-ChildItem -LiteralPath $stagingRoot -Force).Count -ne 0) { break }
        Remove-Item -LiteralPath $stagingRoot -ErrorAction SilentlyContinue
        if (Test-Path -LiteralPath $stagingRoot) { Start-Sleep -Milliseconds 150 }
    }
    Write-Output ('Incremental Mandarin audio: {0} synthesized, {1} reused, {2} total; {3:N1} seconds. Narrator: {4}; robot: {5}.' -f
        $changed.Count, ($plan.Count - $changed.Count), $plan.Count, $totalSeconds, $Voice, $RobotVoice)
}
finally {
    if ($null -ne $synth) { $synth.Dispose() }
    if (Test-Path -LiteralPath $sourcePath) { Remove-Item -LiteralPath $sourcePath -Force }
}

# Keep production downloads small; the lossless WAVs are retained in .cache.
& node (Join-Path $projectRoot 'tools\compress-audio.mjs')
if ($LASTEXITCODE -ne 0) { throw 'WAV generation succeeded, but MP3 compression failed. See the compression error above.' }
