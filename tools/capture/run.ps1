# Builds Cap.cs (or Blood.cs), starts STRAFTAT with only that mod, and puts save and settings back afterwards.
# Nothing is put in the game folder. Pictures and numbers end up in the folder given as -Out.
param([Parameter(Mandatory)][string]$Out, [string]$Script = 'Cap.cs', [int]$Minutes = 7, [string]$Game = 'C:\Program Files (x86)\Steam\steamapps\common\STRAFTAT')
if (Get-Process STRAFTAT -ErrorAction SilentlyContinue) { throw 'STRAFTAT is open. Close it first.' }
$w = Join-Path $env:TEMP 'aboubi-capture'; $saves = "$env:USERPROFILE\AppData\LocalLow\LemaitreBros"; $keep = "$w\keep"
New-Item -ItemType Directory -Force "$w\BepInEx\plugins", $Out, $keep | Out-Null; $Out = (Resolve-Path $Out).Path
Copy-Item "$Game\BepInEx\core" "$w\BepInEx" -Recurse -Force
$csc = (Get-ChildItem 'C:\Program Files\dotnet\sdk\*\Roslyn\bincore\csc.dll' | Select-Object -Last 1).FullName; $seen = @{}
$refs = @(Get-ChildItem "$Game\STRAFTAT_Data\Managed\*.dll") + @(Get-ChildItem "$Game\BepInEx\core\*.dll") | Where-Object { $_.Name -notmatch 'Mono\.Cecil|0Harmony20' -and -not $seen.ContainsKey($_.Name) } | ForEach-Object { $seen[$_.Name] = 1; "-r:$($_.FullName)" }
& dotnet $csc -nologo -target:library "-out:$w\BepInEx\plugins\Cap.dll" -nostdlib -langversion:10 -optimize+ -debug- '-nowarn:CS0436,CS1701,CS1702,CS0219' @refs "$PSScriptRoot\$Script"
if ($LASTEXITCODE) { throw "$Script did not build." }
Copy-Item $saves $keep -Recurse -Force; reg export 'HKCU\Software\LemaitreBros' "$keep\prefs.reg" /y | Out-Null
$env:CAP_OUT = $Out; $env:SteamAppId = $env:SteamGameId = '2386720'
$p = Start-Process "$Game\STRAFTAT.exe" -WorkingDirectory $Game -PassThru -ArgumentList '-screen-fullscreen', '0', '-screen-width', '640', '-screen-height', '360', '--doorstop-enabled', 'true', '--doorstop-target-assembly', "`"$w\BepInEx\core\BepInEx.Preloader.dll`""
if (-not $p.WaitForExit($Minutes * 60000)) { $p.Kill(); $p.WaitForExit() }
Copy-Item "$keep\LemaitreBros\*" $saves -Recurse -Force
Start-Process reg -ArgumentList 'import', "`"$keep\prefs.reg`"" -Wait -WindowStyle Hidden
if (Test-Path "$Out\error.txt") { Get-Content "$Out\error.txt" }
"$((Get-ChildItem $Out).Count) files in $Out"
Remove-Item $w -Recurse -Force
