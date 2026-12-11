// Calculadora de tarifa de renta de cancha - app PaaS para Elastic Beanstalk (sin dependencias)
const http = require('http');
const VERSION = 'v2';

// Regla de negocio v2: recargo nocturno del 20 % si la reserva inicia a las 19:00 o despues
function calcular(horas, tarifa, horaInicio) {
  const subtotal = horas * tarifa;
  const recargo = horaInicio >= 19 ? subtotal * 0.20 : 0;
  return { subtotal, recargo, total: subtotal + recargo };
}

function validar(q) {
  const horas = Number(q.get('horas')), tarifa = Number(q.get('tarifa')), hora = Number(q.get('hora'));
  if (!Number.isFinite(horas) || horas < 0.5 || horas > 4) return 'Las horas deben estar entre 0.5 y 4.';
  if (!Number.isFinite(tarifa) || tarifa < 1 || tarifa > 5000) return 'La tarifa debe estar entre $1 y $5,000.';
  if (!Number.isInteger(hora) || hora < 6 || hora > 22) return 'La hora de inicio debe ser un entero entre 6 y 22.';
  return { horas, tarifa, hora };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dinero = (n) => '$' + n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function pagina(q, resultado) {
  const val = (k, d) => esc(q ? (q.get(k) ?? d) : d);
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Tarifa CanchaYa ${VERSION}</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#0f2417;
background:radial-gradient(circle at 20% 10%,#22c55e33,transparent 40%),linear-gradient(160deg,#064e3b,#14532d 55%,#052e16);
display:flex;align-items:center;justify-content:center;padding:24px}
.card{width:100%;max-width:460px;background:#fff;border-radius:22px;box-shadow:0 25px 60px #0007;overflow:hidden}
.top{position:relative;padding:26px 28px 22px;color:#fff;background:linear-gradient(135deg,#16a34a,#15803d);overflow:hidden}
.top:after{content:"";position:absolute;right:-40px;top:-40px;width:150px;height:150px;border:3px solid #ffffff33;border-radius:50%}
.top h1{margin:0;font-size:1.45rem}.top p{margin:6px 0 0;opacity:.85;font-size:.92rem}
.badge{position:absolute;top:22px;right:24px;z-index:1;background:#fff;color:#15803d;font-weight:800;padding:4px 12px;border-radius:999px;font-size:.85rem}
form{padding:24px 28px 8px;display:grid;gap:14px}
label{font-size:.82rem;font-weight:600;color:#3f5a4a;display:grid;gap:6px}
input{font-size:1rem;padding:12px 14px;border:1.5px solid #d6e3db;border-radius:12px;outline:none;transition:.15s}
input:focus{border-color:#16a34a;box-shadow:0 0 0 4px #16a34a22}
.row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
button{margin-top:4px;padding:14px;font-size:1rem;font-weight:700;color:#fff;border:0;border-radius:12px;cursor:pointer;
background:linear-gradient(135deg,#22c55e,#15803d);box-shadow:0 8px 18px #16a34a55}
button:hover{filter:brightness(1.07)}
.res{margin:16px 28px 26px;padding:18px 20px;border-radius:16px;background:#f0fdf4;border:1px solid #bbf7d0}
.res .total{font-size:2.1rem;font-weight:800;color:#15803d;margin:2px 0 12px}
.res small{color:#3f5a4a;font-weight:600;text-transform:uppercase;letter-spacing:.06em;font-size:.72rem}
.linea{display:flex;justify-content:space-between;padding:6px 0;border-top:1px dashed #cfe9d8;font-size:.92rem}
.err{margin:16px 28px 26px;padding:14px 18px;border-radius:14px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-weight:600}
.pie{text-align:center;font-size:.75rem;color:#7a8f82;padding:0 0 18px}
</style></head><body><main class="card">
<div class="top"><span class="badge">${VERSION}</span><h1>⚽ Calculadora de tarifa</h1><p>CanchaYa · renta de canchas deportivas</p></div>
<form action="/calcular">
<div class="row"><label>Horas de juego<input name="horas" type="number" step="0.5" min="0.5" max="4" value="${val('horas', '2')}"></label>
<label>Hora de inicio<input name="hora" type="number" min="6" max="22" value="${val('hora', '20')}"></label></div>
<label>Tarifa por hora ($)<input name="tarifa" type="number" min="1" max="5000" value="${val('tarifa', '400')}"></label>
<button>Calcular total</button></form>
${resultado || ''}
<div class="pie">Versión ${VERSION} · AWS Elastic Beanstalk</div>
</main></body></html>`;
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const t0 = Date.now();
  res.on('finish', () => console.log(JSON.stringify({ ts: new Date().toISOString(), version: VERSION, ruta: url.pathname, estado: res.statusCode, ms: Date.now() - t0 })));

  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok' }));
  }
  if (url.pathname === '/calcular') {
    const v = validar(url.searchParams);
    res.writeHead(typeof v === 'string' ? 400 : 200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (typeof v === 'string') return res.end(pagina(url.searchParams, `<div class="err">⚠️ ${esc(v)}</div>`));
    const r = calcular(v.horas, v.tarifa, v.hora);
    return res.end(pagina(url.searchParams, `<div class="res"><small>Total a pagar</small><div class="total">${dinero(r.total)}</div>
<div class="linea"><span>${v.horas} h × ${dinero(v.tarifa)}</span><b>${dinero(r.subtotal)}</b></div>
<div class="linea"><span>Recargo nocturno (20 % desde 19:00)</span><b>${dinero(r.recargo)}</b></div></div>`));
  }
  if (url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(pagina(null, ''));
  }
  res.writeHead(404); res.end('No encontrado');
}).listen(process.env.PORT || 8080);
