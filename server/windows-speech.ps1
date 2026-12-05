$ErrorActionPreference = "Stop"
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Speech
$speaker = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$audio = [IO.MemoryStream]::new()
try {
    $speaker.SelectVoice("Microsoft Zira Desktop")
    $format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(24000, "Sixteen", "Mono")
    $speaker.SetOutputToAudioStream($audio, $format)
    $speaker.Speak([Console]::In.ReadToEnd())
    $speaker.SetOutputToNull()
    $audio.Position = 0
    $audio.CopyTo([Console]::OpenStandardOutput())
} finally {
    $speaker.Dispose()
    $audio.Dispose()
}

