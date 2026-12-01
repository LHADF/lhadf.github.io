# bajar-breviarium.ps1  (version 2)
# Descarga dirigida de Breviarium.info (con autorizacion del autor).
# Para cada dia entre -Desde y -Hasta baja todas las horas que el sitio ofrece
# ese dia, siguiendo sus propios enlaces: horas normales, celebraciones
# alternativas (k), I Visperas, Completas tras I Visperas y vigilias.
# Se puede cortar y volver a correr: saltea lo que ya esta bajado.

param(
    [string]$Desde   = "2026-11-29",   # I Domingo de Adviento 2026
    [string]$Hasta   = "2029-12-01",   # vispera del I Domingo de Adviento 2029 (3 ciclos)
    [string]$Destino = "C:\My Web Sites\Breviarium-dias",
    [double]$Pausa   = 1.0,            # segundos entre pedidos, para no cargar el servidor
    [string]$Sitio   = "https://breviarium.info/"   # o "http://breviarium.op.cz/" (espejo)
)

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'
$base     = $Sitio
# 1 invit., 2 of. lectura, 3 laudes, 4 tercia, 5 sexta, 6 nona, 7 visperas,
# 8 completas, 9 I visperas, 12 vigilias   (10 = laudes combinadas: se omite)
$horasOk  = @(1,2,3,4,5,6,7,8,9,12)
$log      = Join-Path $Destino "registro.txt"
New-Item -ItemType Directory -Force -Path $Destino | Out-Null

function Bajar([string]$url, [string]$archivo) {
    if ((Test-Path $archivo) -and ((Get-Item $archivo).Length -gt 2000)) { return $true }
    for ($i = 1; $i -le 3; $i++) {
        try {
            Invoke-WebRequest -Uri $url -OutFile $archivo -UseBasicParsing -TimeoutSec 60 `
                -UserAgent "LHADF-descarga-autorizada (Ad Fontes)"
            Start-Sleep -Milliseconds ([int]($Pausa * 1000))
            return $true
        } catch {
            Start-Sleep -Seconds (5 * $i)
        }
    }
    Add-Content $log "ERROR`t$url"
    return $false
}

$d   = [datetime]::ParseExact($Desde, "yyyy-MM-dd", $null)
$fin = [datetime]::ParseExact($Hasta, "yyyy-MM-dd", $null)
$total = ($fin - $d).Days + 1
$n = 0

while ($d -le $fin) {
    $n++
    $f   = $d.ToString("yyyy-MM-dd")
    $dir = Join-Path $Destino $d.ToString("yyyy")
    New-Item -ItemType Directory -Force -Path $dir | Out-Null

    # Cola de paginas del dia: empieza por las horas basicas sin celebracion elegida
    $cola  = New-Object System.Collections.Queue
    $vistos = @{}
    foreach ($a in 1..8) { $cola.Enqueue(@($a, "")); $vistos["$a|"] = $true }

    $paginas = 0
    while ($cola.Count -gt 0) {
        $par = $cola.Dequeue(); $a = $par[0]; $k = $par[1]
        $archivo = Join-Path $dir ("{0}_a{1}_k{2}.html" -f $f, $a, $k)
        if (-not (Bajar "${base}?a=$a&datum=$f&k=$k" $archivo)) { continue }
        $paginas++
        # Seguir los enlaces del mismo dia que lleven a otras horas o celebraciones
        $html = Get-Content $archivo -Raw -Encoding UTF8
        $pat  = "\?a=(\d+)&(?:amp;)?datum=$f(?:&(?:amp;)?k=([0-9A-Za-z_]*))?([^\s'`">]*)"
        foreach ($m in [regex]::Matches($html, $pat)) {
            $na = [int]$m.Groups[1].Value
            $nk = $m.Groups[2].Value
            if ($m.Groups[3].Value -ne "") { continue }      # dopln, chyba, SpolecneTextyPamatek...
            if ($horasOk -notcontains $na) { continue }
            $clave = "$na|$nk"
            if (-not $vistos.ContainsKey($clave)) {
                $vistos[$clave] = $true
                $cola.Enqueue(@($na, $nk))
                # Si la lista de celebraciones del dia (enlaces a=2) ofrece otra, pedir todas sus horas
                if ($na -eq 2 -and $nk -ne "" -and $nk -notmatch '^\d+$') {
                    foreach ($h in 1..8) {
                        if (-not $vistos.ContainsKey("$h|$nk")) { $vistos["$h|$nk"] = $true; $cola.Enqueue(@($h, $nk)) }
                    }
                }
            }
        }
    }
    Write-Host ("[{0}/{1}] {2}  ({3} paginas)" -f $n, $total, $f, $paginas)
    $d = $d.AddDays(1)
}

# Salmodia complementaria (tercia, sexta, nona): basta con un dia
foreach ($a in 4..6) {
    Bajar "${base}?a=$a&datum=$Desde&k=&dopln=1" (Join-Path $Destino "complementaria_a$a.html") | Out-Null
}

Write-Host "Listo. Errores (si hubo) en $log"
