// Frontend de CanchaYa. Llama a la API en la misma URL (/api), servida por CloudFront.
const $ = (s) => document.querySelector(s);
let token = sessionStorage.getItem('token');
let yo = null;

function msg(texto, error = false) {
  const m = $('#msg');
  m.textContent = texto;
  m.className = error ? 'error' : 'ok';
  setTimeout(() => (m.textContent = ''), 4000);
}

async function api(ruta, opciones = {}) {
  const res = await fetch('/api' + ruta, {
    ...opciones,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status}: ${data.error || 'error'}`);
  return data;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const puedeEscribir = () => ['admin', 'capturista'].includes(yo.rol);

async function cargar() {
  yo = await api('/me');
  $('#login').hidden = true; $('#app').hidden = false; $('#sesion').hidden = false;
  $('#quien').textContent = `${yo.nombre} (${yo.rol})`;
  $('#org').textContent = yo.organizacion;
  document.querySelectorAll('.escritura').forEach((f) => (f.hidden = !puedeEscribir()));

  const canchas = await api('/canchas');
  $('#canchas').innerHTML = canchas.map((c) => `
    <tr><td>${c.id}</td><td>${esc(c.nombre)}</td><td>${c.deporte}</td><td>$${c.tarifa_hora}</td>
    <td>${c.activa ? 'activa' : 'baja'}</td>
    <td><button class="sec" onclick="verHistorial(${c.id})">Historial</button>
    ${puedeEscribir() && c.activa ? `<button class="sec" onclick="bajaCancha(${c.id})">Baja</button>` : ''}</td></tr>`).join('');
  $('#sel-cancha').innerHTML = canchas.filter((c) => c.activa).map((c) => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('');

  const reservas = await api('/reservas');
  $('#reservas').innerHTML = reservas.map((r) => `
    <tr><td>${r.id}</td><td>${esc(r.cancha)}</td><td>${esc(r.cliente)}</td>
    <td>${new Date(r.inicio).toLocaleString()}</td><td>${new Date(r.fin).toLocaleString()}</td><td>${r.estado}</td>
    <td>${puedeEscribir() && r.estado === 'confirmada' ? `<button class="sec" onclick="cancelar(${r.id})">Cancelar</button>` : ''}</td></tr>`).join('');

  $('#panel-miembros').hidden = yo.rol !== 'admin';
  if (yo.rol === 'admin') {
    const miembros = await api('/miembros');
    $('#miembros').innerHTML = miembros.map((m) => `<tr><td>${m.id}</td><td>${esc(m.nombre)}</td><td>${esc(m.email)}</td><td>${m.rol}</td></tr>`).join('');
  }
}

window.verHistorial = async (id) => {
  try {
    const eventos = await api(`/canchas/${id}/historial`);
    $('#hist-id').textContent = id;
    $('#historial').innerHTML = eventos.map((e) => `<li><b>${e.tipo}</b> — ${new Date(e.fecha).toLocaleString()} — usuario ${e.usuarioId}</li>`).join('') || '<li>Sin eventos</li>';
    $('#panel-historial').hidden = false;
  } catch (e) { msg(e.message, true); }
};
window.bajaCancha = async (id) => { try { await api(`/canchas/${id}`, { method: 'DELETE' }); msg('Cancha dada de baja'); cargar(); } catch (e) { msg(e.message, true); } };
window.cancelar = async (id) => { try { await api(`/reservas/${id}/cancelar`, { method: 'PUT' }); msg('Reserva cancelada'); cargar(); } catch (e) { msg(e.message, true); } };

$('#form-login').onsubmit = async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  try {
    const r = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: f.get('email'), password: f.get('password') }) });
    token = r.token; sessionStorage.setItem('token', token);
    await cargar();
  } catch (e) { msg(e.message, true); }
};

$('#form-cancha').onsubmit = async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  try {
    await api('/canchas', { method: 'POST', body: JSON.stringify({ nombre: f.get('nombre'), deporte: f.get('deporte'), tarifa_hora: Number(f.get('tarifa_hora')) }) });
    ev.target.reset(); msg('Cancha creada'); cargar();
  } catch (e) { msg(e.message, true); }
};

$('#form-reserva').onsubmit = async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  try {
    await api('/reservas', { method: 'POST', body: JSON.stringify({
      cancha_id: Number(f.get('cancha_id')), cliente: f.get('cliente'),
      inicio: new Date(f.get('inicio')).toISOString(), fin: new Date(f.get('fin')).toISOString() }) });
    ev.target.reset(); msg('Reserva creada'); cargar();
  } catch (e) { msg(e.message, true); }
};

$('#salir').onclick = () => { sessionStorage.removeItem('token'); location.reload(); };

if (token) cargar().catch(() => { sessionStorage.removeItem('token'); token = null; });
