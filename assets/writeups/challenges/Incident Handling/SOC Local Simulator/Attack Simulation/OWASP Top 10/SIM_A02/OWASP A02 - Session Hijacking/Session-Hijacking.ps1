<#
 Simulation: OWASP A07:2025 Authentication Failures - Session Hijacking and Replay
 Generates synthetic log data only. Nothing malicious is executed.
 Log sources used follow Architecture_Layer2.md section D (logging map).
#>
param(
  [string]$EsUrl = "http://localhost:9200",
  [string]$User  = "elastic",
  [string]$Pass  = "changeme123",
  [ValidateRange(0.1,100.0)][double]$Speed = 1.0,     # 2 = twice as fast, 0.5 = half speed
  [switch]$DryRun,          # count events without sending
  [string]$KibanaUrl = "http://localhost:5601"
)
$ScenarioName = "OWASP A07 - Session Hijacking and Replay"
$IndexName = "sim-session-hijacking-$(Get-Date -Format 'yyyyMMdd-HHmmss')-$([Guid]::NewGuid().ToString('N').Substring(0,8))"
$LogUrl = "$EsUrl/$IndexName/_doc"
$AlertUrl = "$EsUrl/soc-alerts/_doc"
$Auth = @{ Authorization = "Basic " + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("${User}:${Pass}")) }
$script:AlertSeq = 3000
$script:Sent = 0
$script:Alerts = 0
$script:Failed = 0
$script:Step = 0
$TotalSteps = 8

function Get-Ts { (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ") }   # real UTC
function Pause-Sim([double]$Seconds) {
  if ($DryRun) { return }
  Start-Sleep -Milliseconds ([int](($Seconds * 1000) / $Speed))
}
function Send-Doc([string]$Url, [hashtable]$Doc) {
  if ($DryRun) { $script:Sent++; return }
  $body = $Doc | ConvertTo-Json -Depth 8 -Compress
  try {
    Invoke-RestMethod -Uri $Url -Method Post -Body $body -Headers $Auth -ContentType "application/json" -TimeoutSec 10 -ErrorAction Stop | Out-Null
    $script:Sent++
  } catch { $script:Failed++; throw "Telemetry ingestion failed: $($_.Exception.Message)" }
}
function Send-Raw([hashtable]$Doc) { $Doc["@timestamp"] = Get-Ts; Send-Doc $LogUrl $Doc }
function Send-SocAlert {
  param($Rule, $Severity, $Type, $HostName, $SrcIp, $SrcPort, $DstIp, $DstPort, $ProcId, $ParentId, $Cmd, $Summary)
  $script:AlertSeq++
   $script:Alerts++
  Send-Doc "${AlertUrl}?refresh=true" @{
    "@timestamp" = Get-Ts; id = $script:AlertSeq; rule = $Rule; severity = $Severity; type = $Type
    host = $HostName; scenario = $ScenarioName; src_ip = $SrcIp; src_port = $SrcPort
    dst_ip = $DstIp; dst_port = $DstPort; pid = $ProcId; ppid = $ParentId; cmd = $Cmd; summary = $Summary
  }
}
function Show-Progress { $script:Step++; Write-Host "[$($script:Step)/$TotalSteps] Simulation running..." }

if (-not $DryRun) {
  foreach ($url in @($EsUrl,$KibanaUrl)) {
    $uri = [Uri]$url
    if ($uri.Scheme -notin @('http','https') -or $uri.Host -notin @('localhost','127.0.0.1','::1','[::1]')) { throw "Use loopback-only Elasticsearch and Kibana URLs." }
  }
  try { Invoke-RestMethod -Uri $EsUrl -Headers $Auth -TimeoutSec 5 | Out-Null }
  catch { Write-Host "Cannot reach Elasticsearch at $EsUrl. Is the Docker stack running?" -ForegroundColor Red; exit 1 }
}

# Isolated run index; no existing indexes or alerts are deleted.
if (-not $DryRun) {
  $mapping = @{ settings = @{ number_of_shards = 1; number_of_replicas = 0 }; mappings = @{
    dynamic_templates = @(@{ strings = @{ match_mapping_type = "string"; mapping = @{ type = "keyword"; ignore_above = 4096 } } })
    properties = @{ "@timestamp" = @{ type = "date" }; source = @{ properties = @{ ip = @{ type = "ip" }; port = @{ type = "integer" }; nat = @{ properties = @{ ip = @{ type = "ip" } } } } }; destination = @{ properties = @{ ip = @{ type = "ip" }; port = @{ type = "integer" }; nat = @{ properties = @{ ip = @{ type = "ip" } } } } }; user = @{ properties = @{ ip = @{ type = "ip" } } }; network = @{ properties = @{ bytes = @{ type = "long" } } } }
  } } | ConvertTo-Json -Depth 15
  Invoke-RestMethod -Uri "$EsUrl/$IndexName" -Method Put -Headers $Auth -ContentType "application/json" -Body $mapping -ErrorAction Stop | Out-Null
  try {
    $kh = @{ Authorization = $Auth.Authorization; "kbn-xsrf" = "true" }
    $dv = @{ data_view = @{ id = $IndexName; title = $IndexName; name = "Sim: $ScenarioName ($IndexName)"; timeFieldName = "@timestamp" } } | ConvertTo-Json -Depth 5
    Invoke-RestMethod -Uri "$KibanaUrl/api/data_views/data_view" -Method Post -Headers $kh -ContentType "application/json" -Body $dv -ErrorAction Stop | Out-Null
  } catch { Write-Warning "Create a Kibana data view manually for $IndexName." }
  Write-Host "Simulation index: $IndexName"
}

# Asset registry (Architecture revision 2.0 + Architecture_Layer2.md)
$Assets = @{
  FW  = @{ host = "CORP-FW-01";       ip = "10.90.1.1";   mac = "00:50:56:A1:B2:C3"; vlan = 90 }
  FW2 = @{ host = "CORP-FW-02"; ip = "10.10.1.3"; mac = "00:50:56:A1:B2:F6"; vlan = 10 }
  VPN = @{ host = "CORP-VPN-01"; ip = "10.80.1.20"; pub = "203.0.113.6"; mac = "00:50:56:C3:D4:F6"; vlan = 80 }
  IPS = @{ host = "CORP-IPS-SNORT";   ip = "10.10.1.2";   mac = "00:50:56:A1:B2:D4"; vlan = 10 }
  RTR = @{ host = "CORP-RTR-01";      ip = "10.10.1.254"; mac = "00:50:56:A1:B2:E5"; vlan = 10 }
  SRV = @{ host = "CORP-SRV-APP01";   ip = "10.20.1.10";  mac = "00:50:56:B2:C3:D4"; vlan = 20 }
  PRX = @{ host = "DMZ-PROXY-NGINX";  ip = "10.70.1.10";  pub = "203.0.113.5"; mac = "00:50:56:C3:D4:E5"; vlan = 70 }
}

# Noise profiles (users from Architecture.md; none are intern laptops)
$NoiseProfiles = @(
  @{ host = "DEV-SR01-D";  user = "d2.srdev";      ip = "10.60.1.20";   vpn = $false; fin = $false },
  @{ host = "DEV-EMP01-D"; user = "d3.developer";  ip = "10.60.1.30";   vpn = $false; fin = $false },
  @{ host = "FIN-ACCT-L";  user = "f2.accountant"; ip = "10.40.1.20";   vpn = $false; fin = $true },
  @{ host = "FIN-HEAD-L";  user = "f1.head";       ip = "172.16.40.10"; vpn = $true;  fin = $true },
  @{ host = "IT-SUP-D";    user = "it3.support";   ip = "10.50.1.30";   vpn = $false; fin = $false },
  @{ host = "IT-HEAD-D";   user = "it1.head";      ip = "10.50.1.10";   vpn = $false; fin = $false },
  @{ host = "MGMT-EXEC-L"; user = "executive";     ip = "10.30.1.11"; vpn = $false;  fin = $true }
)
$PublicSites = @("192.0.2.70", "198.51.100.70", "203.0.113.70")
$VisitorIps  = @("198.51.100.77", "198.51.100.140", "203.0.113.88", "192.0.2.45")
$EdgeUa      = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 Edg/124.0"
$BrowserUas  = @(
  $EdgeUa,
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"
)

# Separate observer records describe a connection; they are not packet captures.
function Send-Flow($Asset, [string]$Src, [string]$Dst, [int]$Port, [int]$SrcPort, [string]$NatDst = "", [string]$NatSrc = "") {
  $source = @{ ip = $Src; port = $SrcPort }; $destination = @{ ip = $Dst; port = $Port }
  if ($NatDst) { $destination.nat = @{ ip = $NatDst; port = $Port } }
  if ($NatSrc) { $source.nat = @{ ip = $NatSrc; port = $SrcPort } }
  $kind = if ($Asset.host -eq $Assets.RTR.host) { "forwarded_traffic" } else { "connection" }
  Send-Raw @{ host = @{ name = $Asset.host }; observer = @{ name = $Asset.host }; source = $source; destination = $destination; event = @{ category = "network"; type = $kind; outcome = "success"; action = "allow" }; network = @{ transport = "tcp" } }
}
function Send-Log([hashtable]$Doc) {
  $src = $Doc.source.ip; $dst = $Doc.destination.ip
  if ($src -and $dst -and $Doc.destination.port -and $Doc.event.category -in @("network","web")) {
    $dp = [int]$Doc.destination.port; $sp = [int]$Doc.source.port
    if ($Doc.host.name -eq $Assets.PRX.host -and $dst -eq $Assets.PRX.pub) {
      Send-Flow $Assets.FW $src $dst $dp $sp $Assets.PRX.ip
    } elseif ($src -eq $Assets.PRX.ip -or $src -like "172.16.*") {
      Send-Flow $Assets.FW2 $src $dst $dp $sp
      Send-Flow $Assets.RTR $src $dst $dp $sp
    } elseif ($src -like "10.*" -and $dst -eq $Assets.SRV.ip) {
      Send-Flow $Assets.RTR $src $dst $dp $sp
    } elseif ($src -like "10.*" -and $dst -notlike "10.*" -and $dst -notlike "172.16.*") {
      Send-Flow $Assets.RTR $src $dst $dp $sp
      Send-Flow $Assets.FW2 $src $dst $dp $sp
      Send-Flow $Assets.FW $src $dst $dp $sp "" "203.0.113.2"
    }
  }
  Send-Raw $Doc
}
function Start-VpnSession($Account, $Wan, $Assigned) {
  $sp = Get-Random -Minimum 49152 -Maximum 65535
  Send-Flow $Assets.FW $Wan $Assets.VPN.pub 443 $sp $Assets.VPN.ip
  Pause-Sim 1
  Send-Raw @{ host = @{ name = $Assets.VPN.host }; user = @{ name = $Account; domain = "CORP"; ip = $Assigned }; source = @{ ip = $Wan; port = $sp }; destination = @{ ip = $Assets.VPN.ip; port = 443 }; event = @{ category = "authentication"; type = "start"; action = "vpn-login"; outcome = "success" } }
}

# Web request as logged by the DMZ Nginx proxy (has user_agent, no username, no cookie)
function Send-Web([string]$SrcIp, [string]$Method, [string]$Path, [string]$Query, [int]$Status, [int]$Bytes, [string]$Ua, [int]$DurMs) {
  $orig = $Path
  if ($Query) { $orig = "$Path`?$Query" }
  $outcome = "success"
  if ($Status -ge 400) { $outcome = "failure" }
  $url = @{ path = $Path; original = $orig }
  if ($Query) { $url["query"] = $Query }
  Send-Log @{ host = @{ name = $Assets.PRX.host }
    event = @{ category = "web"; type = "access"; outcome = $outcome; action = "http-request"; duration = $DurMs }
    source = @{ ip = $SrcIp; port = (Get-Random -Minimum 49152 -Maximum 65535) }
    destination = @{ ip = $Assets.PRX.pub; port = 443 }
    http = @{ request = @{ method = $Method }; response = @{ status_code = $Status; bytes = $Bytes } }
    url = $url; user_agent = @{ original = $Ua }
    network = @{ transport = "tcp"; protocol = "https"; bytes = $Bytes } }
}

# Request as logged by IIS on the app server (http.* and url.* only: no user, no cookie, no user agent)
function Send-Iis([string]$SrcIp, [string]$Path, [string]$Query, [int]$Status, [int]$Bytes) {
  $orig = $Path
  if ($Query) { $orig = "$Path`?$Query" }
  $outcome = "success"
  if ($Status -ge 400) { $outcome = "failure" }
  $url = @{ path = $Path; original = $orig }
  if ($Query) { $url["query"] = $Query }
  Send-Log @{ host = @{ name = $Assets.SRV.host }
    event = @{ category = "web"; type = "access"; outcome = $outcome; action = "http-request" }
    source = @{ ip = $SrcIp; port = (Get-Random -Minimum 49152 -Maximum 65535) }
    destination = @{ ip = $Assets.SRV.ip; port = 443 }
    http = @{ request = @{ method = "GET" }; response = @{ status_code = $Status; bytes = $Bytes } }
    url = $url
    network = @{ transport = "tcp"; protocol = "https"; bytes = $Bytes } }
}

# A portal request that arrives through the proxy: proxy log first, then IIS sees it from the proxy address
function Send-Portal([string]$ClientIp, [string]$Path, [string]$Query, [int]$Status, [int]$Bytes, [string]$Ua) {
  Send-Web $ClientIp "GET" $Path $Query $Status $Bytes $Ua (Get-Random -Minimum 30 -Maximum 260)
  Send-Iis $Assets.PRX.ip $Path $Query $Status $Bytes
}

function Send-Noise([int]$Count = 6) {
  1..$Count | ForEach-Object {
    $p = $NoiseProfiles | Get-Random
    $roll = Get-Random -Maximum 100
    $port = Get-Random -Minimum 49152 -Maximum 65535
    if ($roll -lt 30) {
      Send-Log @{ host = @{ name = $p.host }; user = @{ name = $p.user; ip = $p.ip }; source = @{ ip = $p.ip; port = $port }
        event = @{ category = "network"; type = "connection"; outcome = "success" }
        destination = @{ ip = $Assets.SRV.ip; port = (Get-Random -InputObject 445, 443) }
        network = @{ transport = "tcp"; bytes = (Get-Random -Minimum 900 -Maximum 40000) } }
    } elseif ($roll -lt 48 -and -not $p.vpn) {
      Send-Log @{ host = @{ name = $p.host }; user = @{ name = $p.user; ip = $p.ip }; source = @{ ip = $p.ip; port = $port }
        process = @{ name = "msedge.exe" }
        event = @{ category = "network"; type = "connection"; outcome = "success" }
        destination = @{ ip = ($PublicSites | Get-Random); port = 443 }
        network = @{ transport = "tcp"; bytes = (Get-Random -Minimum 2000 -Maximum 90000) } }
    } elseif ($roll -lt 70) {
      # Everyday intranet portal use, straight to IIS from office or VPN addresses
      $paths = @("/portal/home", "/portal/api/v1/users/me")
      if ($p.fin) { $paths += "/portal/finance" }
      Send-Iis $p.ip ($paths | Get-Random) "" 200 (Get-Random -Minimum 600 -Maximum 30000)
    } else {
      $path = Get-Random -InputObject "/", "/products", "/pricing", "/login", "/static/app.js", "/contact"
      Send-Web ($VisitorIps | Get-Random) "GET" $path "" 200 (Get-Random -Minimum 1200 -Maximum 24000) ($BrowserUas | Get-Random) (Get-Random -Minimum 20 -Maximum 380)
    }
    Pause-Sim (Get-Random -Minimum 0.08 -Maximum 0.4)
  }
}

# Endpoint events from a full-telemetry workstation
function Send-Proc($HostName, $Account, $Ip, $Name, $ProcId, $ParentId, $ParentName, $Cmd, $Exe, $Hash) {
  $doc = @{ host = @{ name = $HostName }; user = @{ name = $Account; domain = "CORP"; ip = $Ip }
    event = @{ category = "process"; type = "start"; outcome = "success"; action = "start" }
    process = @{ name = $Name; pid = $ProcId; parent = @{ pid = $ParentId; name = $ParentName }; command_line = $Cmd; executable = $Exe } }
  if ($Hash) { $doc.process["hash"] = @{ sha256 = $Hash } }
  Send-Log $doc
}
function Send-File($HostName, $Account, $Ip, $ProcName, $ProcId, $FileName, $FilePath, $Ext) {
  Send-Log @{ host = @{ name = $HostName }; user = @{ name = $Account; domain = "CORP"; ip = $Ip }
    event = @{ category = "file"; type = "creation"; outcome = "success"; action = "creation" }
    process = @{ name = $ProcName; pid = $ProcId }
    file = @{ name = $FileName; path = $FilePath; extension = $Ext } }
}

# Fixed values for the story
$Victim   = @{ host = "FIN-ACCT-L"; user = "f2.accountant"; ip = "10.40.1.20" }
$Attacker = @{ ip = "192.0.2.188"; ua = "Mozilla/5.0 (X11; Linux x86_64; rv:115.0) Gecko/20100101 Firefox/115.0" }
$DropPath = "C:\Users\f2.accountant\Downloads\Invoice_Q4_Review.exe"
$DropHash = "c41e7a92d05b38f6e9a1074b5c8d2e63f90a1b47d6e8c2350f9b7a14d3e60c85"
$TempFile = "C:\Users\f2.accountant\AppData\Local\Temp\cks.tmp"

# ---------------- Stage 1: baseline ----------------
Show-Progress
Start-VpnSession "f1.head" "203.0.113.50" "172.16.40.10"
Pause-Sim 6
1..14 | ForEach-Object {
  Send-Noise 7
  Pause-Sim (Get-Random -Minimum 5 -Maximum 9)
}

# ---------------- Stage 2: benign look-alike ----------------
Show-Progress
Send-Noise 5
$homeIp = "203.0.113.50"   # f1.head home router (Architecture.md)
Send-Portal $homeIp "/portal/login" "" 302 0 $EdgeUa
Pause-Sim 1.5
Send-Portal $homeIp "/portal/home" "" 200 9841 $EdgeUa
Pause-Sim 2
Send-Portal $homeIp "/portal/finance" "view=summary" 200 84210 $EdgeUa
Send-SocAlert -Rule "Portal access from external address" -Severity "Low" -Type "Network" -HostName $Assets.PRX.host `
  -SrcIp $homeIp -SrcPort 0 -DstIp $Assets.PRX.pub -DstPort 443 -ProcId 0 -ParentId 0 -Cmd "" `
  -Summary "Intranet portal pages were requested through the proxy from 203.0.113.50."
Pause-Sim 4
Send-Noise 6
Pause-Sim 6

# ---------------- Stage 3: victim's normal session ----------------
Show-Progress
Send-Iis $Victim.ip "/portal/login" "" 302 0
Pause-Sim 1.5
Send-Iis $Victim.ip "/portal/home" "" 200 9841
Pause-Sim 2
Send-Iis $Victim.ip "/portal/finance" "view=summary" 200 84210
Send-Noise 6
Pause-Sim 8
Send-Noise 6
Pause-Sim 5

# ---------------- Stage 4: victim endpoint ----------------
Show-Progress
Send-File $Victim.host $Victim.user $Victim.ip "msedge.exe" 5120 "Invoice_Q4_Review.exe" $DropPath "exe"
Pause-Sim 3
Send-Noise 5
Send-Proc $Victim.host $Victim.user $Victim.ip "Invoice_Q4_Review.exe" 6420 3988 "explorer.exe" $DropPath $DropPath $DropHash
Send-SocAlert -Rule "Executable started from Downloads folder" -Severity "Medium" -Type "Process" -HostName $Victim.host `
  -SrcIp $Victim.ip -SrcPort 0 -DstIp "" -DstPort 0 -ProcId 6420 -ParentId 3988 -Cmd $DropPath `
  -Summary "Invoice_Q4_Review.exe was started from the Downloads folder of f2.accountant on FIN-ACCT-L."
Pause-Sim 2
Send-File $Victim.host $Victim.user $Victim.ip "Invoice_Q4_Review.exe" 6420 "cks.tmp" $TempFile "tmp"
Pause-Sim 2
Send-Log @{ host = @{ name = $Victim.host }; user = @{ name = $Victim.user; domain = "CORP"; ip = $Victim.ip }
  process = @{ name = "Invoice_Q4_Review.exe"; pid = 6420; executable = $DropPath }
  event = @{ category = "network"; type = "connection"; outcome = "success" }
  source = @{ ip = $Victim.ip; port = 50244 }; destination = @{ ip = $Attacker.ip; port = 443 }
  network = @{ transport = "tcp"; bytes = 61240 } }
Send-SocAlert -Rule "Rare external connection right after new executable" -Severity "Medium" -Type "Network" -HostName $Victim.host `
  -SrcIp $Victim.ip -SrcPort 50244 -DstIp $Attacker.ip -DstPort 443 -ProcId 6420 -ParentId 3988 -Cmd $DropPath `
  -Summary "Invoice_Q4_Review.exe sent about 60 KB to an external address never contacted before."
Pause-Sim 4
Send-Noise 6
Pause-Sim 4

# ---------------- Stage 5: replay through the proxy ----------------
Show-Progress
Send-Portal $Attacker.ip "/portal/api/v1/users/me" "" 200 612 $Attacker.ua
Pause-Sim 1.5
Send-Portal $Attacker.ip "/portal/home" "" 200 9841 $Attacker.ua
Pause-Sim 2
Send-Portal $Attacker.ip "/portal/finance" "view=summary" 200 84210 $Attacker.ua
Send-SocAlert -Rule "Finance dashboard requested by address with no prior login" -Severity "High" -Type "Network" -HostName $Assets.PRX.host `
  -SrcIp $Attacker.ip -SrcPort 0 -DstIp $Assets.PRX.pub -DstPort 443 -ProcId 0 -ParentId 0 -Cmd "" `
  -Summary "192.0.2.188 requested /portal/finance through the proxy without any /portal/login request from that address."
Send-Noise 5
Pause-Sim 2
Send-Portal $Attacker.ip "/portal/finance" "view=payables" 200 61877 $Attacker.ua
Pause-Sim 2
Send-Noise 4
Pause-Sim 3

# The real user signs out of the workstation; the stolen session keeps working
Send-Log @{ host = @{ name = $Victim.host }
  event = @{ category = "authentication"; type = "end"; outcome = "success"; action = "logoff"; code = "4634" }
  user = @{ name = $Victim.user; domain = "CORP"; ip = $Victim.ip }
  source = @{ ip = $Victim.ip }; winlog = @{ event_data = @{ LogonType = "2" } } }
Pause-Sim 3
Send-Portal $Attacker.ip "/portal/finance" "view=receivables" 200 93422 $Attacker.ua
Pause-Sim 2
Send-Noise 5
Send-Portal $Attacker.ip "/portal/hr" "" 403 312 $Attacker.ua
Pause-Sim 1.2
Send-Portal $Attacker.ip "/portal/admin" "" 403 312 $Attacker.ua
Send-SocAlert -Rule "Application authorization failure on restricted paths" -Severity "Medium" -Type "Network" -HostName $Assets.SRV.host `
  -SrcIp $Assets.PRX.ip -SrcPort 0 -DstIp $Assets.SRV.ip -DstPort 443 -ProcId 0 -ParentId 0 -Cmd "" `
  -Summary "IIS returned HTTP 403 on restricted paths; this is an application response, not a firewall block."
Pause-Sim 4
Send-Noise 6
Pause-Sim 4

# ---------------- Stage 6 ----------------
Show-Progress
Send-Noise 6
Send-Portal $Attacker.ip "/portal/finance" "view=payroll" 200 71204 $Attacker.ua
Pause-Sim 4
Send-Noise 6
Pause-Sim 5

# ---------------- Stage 7: quiet gap, session still alive ----------------
Show-Progress
1..6 | ForEach-Object {
  Send-Noise 6
  Pause-Sim (Get-Random -Minimum 5 -Maximum 8)
}

# ---------------- Stage 8: late reuse of the same session ----------------
Show-Progress
Send-Portal $Attacker.ip "/portal/api/v1/users/me" "" 200 612 $Attacker.ua
Pause-Sim 2
Send-Noise 4
Send-Portal $Attacker.ip "/portal/finance" "view=payables" 200 61877 $Attacker.ua
Pause-Sim 4

# Post-attack noise
1..4 | ForEach-Object {
  Send-Noise 6
  Pause-Sim (Get-Random -Minimum 3 -Maximum 6)
}

if ($DryRun) { Write-Host "Dry run complete: $($script:Sent - $script:Alerts) telemetry documents and $script:Alerts alerts counted. No network calls made." } else { Write-Host "Done. $($script:Sent - $script:Alerts) telemetry documents and $script:Alerts alerts sent. Open the SOC console and Kibana." }
