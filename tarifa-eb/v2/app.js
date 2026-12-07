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
  if (!Number.isFinite(horas) || horas <= 0 || horas > 4) return 'horas debe estar entre 0.5 y 4';
  if (!Number.isFinite(tarifa) || tarifa <= 0 || tarifa > 5000) return 'tarifa debe estar entre 1 y 5000';
  if (!Number.isInteger(hora) || hora < 6 || hora > 22) return 'hora de inicio debe ser un entero entre 6 y 22';
  return { horas, tarifa, hora };
}

const pagina = (cuerpo) => `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Tarifa CanchaYa</title>
<style>body{font-family:system-ui;max-width:520px;margin:40px auto}input,button{padding:8px;margin:4px 0;width:100%}
.v{background:#14532d;color:#fff;padding:2px 8px;border-radius:6px}.err{color:#b91c1c}</style></head><body>
<h1>Calculadora de tarifa <span class="v">${VERSION}</span></h1>
<form action="/calcular"><label>Horas<input name="horas" value="2"></label>
<label>Tarifa por hora ($)<input name="tarifa" value="400"></label>
<label>Hora de inicio (6-22)<input name="hora" value="20"></label><button>Calcular</button></form>${cuerpo}</body></html>`;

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
    if (typeof v === 'string') return res.end(pagina(`<p class="err">Error: ${v}</p>`));
    const r = calcular(v.horas, v.tarifa, v.hora);
    return res.end(pagina(`<h2>Total: $${r.total.toFixed(2)}</h2><p>Subtotal $${r.subtotal.toFixed(2)} · Recargo $${r.recargo.toFixed(2)} · Versión ${VERSION}</p>`));
  }
  if (url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(pagina(''));
  }
  res.writeHead(404); res.end('No encontrado');
}).listen(process.env.PORT || 8080);
