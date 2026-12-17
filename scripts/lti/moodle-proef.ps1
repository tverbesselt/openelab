# Zet de lokale LTI-proef met Moodle 5.1 klaar, van nul tot een geregistreerde tool.
# Alleen voor de eigen pc, nooit voor productie. Draai vanuit de projectmap:
#
#   powershell -ExecutionPolicy Bypass -File scripts/lti/moodle-proef.ps1
#
# Daarna: emulators en Open E-lab op poort 3020 starten (zie docs/MOODLE_KOPPELING.md, "Lokaal
# testen"), en proefmateriaal zetten met scripts/lti/proefmateriaal.mjs.
$ErrorActionPreference = "Stop"
$compose = "scripts/lti/moodle/docker-compose.yml"

docker compose -f $compose up -d
if ($LASTEXITCODE -ne 0) { throw "Docker Desktop draait niet of de compose faalde." }

Write-Host "Wachten tot Moodle op http://localhost:9081 antwoordt (eerste keer: enkele minuten) ..."
$klaar = $false
for ($i = 0; $i -lt 120; $i++) {
  try {
    $r = Invoke-WebRequest -Uri "http://localhost:9081/login/index.php" -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 5
    if ($r.StatusCode -eq 200) { $klaar = $true; break }
  } catch { }
  Start-Sleep -Seconds 5
}
if (-not $klaar) { throw "Moodle antwoordt niet. Kijk naar: docker logs moodle51" }

# Eigen sleutel van de tool; maak er een als ze nog niet bestaat.
New-Item -ItemType Directory -Force .lti-lokaal | Out-Null
if (-not (Test-Path .lti-lokaal/lti-tool.pem)) {
  node -e "const {generateKeyPairSync}=require('crypto');const k=generateKeyPairSync('rsa',{modulusLength:2048});require('fs').writeFileSync('.lti-lokaal/lti-tool.pem',k.privateKey.export({type:'pkcs8',format:'pem'}));require('fs').writeFileSync('.lti-lokaal/lti-tool.pub.pem',k.publicKey.export({type:'spki',format:'pem'}))"
}

docker cp .lti-lokaal/lti-tool.pub.pem moodle51:/tmp/lti-tool.pub.pem
docker cp scripts/lti/moodle-registreer.php moodle51:/tmp/r.php
$uit = docker exec moodle51 php /tmp/r.php
$clientId = ($uit | Select-String "^CLIENT_ID=(.+)$").Matches[0].Groups[1].Value
$deploymentId = ($uit | Select-String "^DEPLOYMENT_ID=(.+)$").Matches[0].Groups[1].Value
if (-not $clientId) { throw "Registratie mislukt:`n$uit" }

@{ clientId = $clientId; deploymentId = $deploymentId } | ConvertTo-Json | Set-Content -Encoding utf8 .lti-lokaal/lti-env.json
docker exec moodle51 cat /tmp/lti-proef.txt | Set-Content -Encoding utf8 .lti-lokaal/moodle-proef.txt

Write-Host "Klaar. Tool geregistreerd (deployment $deploymentId), proefcursus LTIPROEF aangemaakt."
Write-Host "Aanmeldgegevens van de proefleraar en -cursist: .lti-lokaal/moodle-proef.txt"
