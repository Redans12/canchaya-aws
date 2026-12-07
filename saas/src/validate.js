// Validacion del lado servidor. Si algo falla se responde 400 y NO se toca la BD.
class ValidationError extends Error {}

function texto(v, campo, { min = 1, max = 100 } = {}) {
  if (typeof v !== 'string') throw new ValidationError(`${campo} debe ser texto`);
  const s = v.trim();
  if (s.length < min || s.length > max) throw new ValidationError(`${campo} debe tener entre ${min} y ${max} caracteres`);
  return s;
}

function opcion(v, campo, opciones) {
  if (!opciones.includes(v)) throw new ValidationError(`${campo} debe ser uno de: ${opciones.join(', ')}`);
  return v;
}

function numero(v, campo, { min = 0, max = 100000 } = {}) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new ValidationError(`${campo} debe ser un numero entre ${min} y ${max}`);
  return n;
}

function entero(v, campo) {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ValidationError(`${campo} invalido`);
  return n;
}

function fecha(v, campo) {
  const d = new Date(v);
  if (typeof v !== 'string' || Number.isNaN(d.getTime())) throw new ValidationError(`${campo} debe ser una fecha ISO`);
  return d;
}

module.exports = { ValidationError, texto, opcion, numero, entero, fecha };
