/**
 * ¿Quién quiere ser peregrino? — servidor (Google Apps Script + Google Sheets)
 *
 * Instalación: ver SETUP.md. El script se crea desde la hoja de cálculo
 * (Extensiones > Apps Script) para que getActiveSpreadsheet() funcione.
 *
 * Regla central: las respuestas correctas solo viven en la hoja "preguntas".
 * El navegador recibe enunciado y opciones, nunca la clave de respuestas.
 */

const SEMANA_MS = 7 * 24 * 3600 * 1000;
// Puntos por respuesta correcta según la dificultad (posición) de la pregunta:
// 1 a 3 = 10 pts (fácil), 4 a 6 = 20 pts (media), 7 = 30 pts (alta). Máximo por nivel: 120 pts.
const PUNTOS = d => (d <= 3 ? 10 : (d <= 6 ? 20 : 30));
const INICIO_DEFECTO = Date.parse('2026-12-12T10:00:00-05:00'); // Sábado 10:00 a. m. (Colombia)
const MINISTERIOS_DEFAULT = ['Años dorados', 'Damas', 'PEC', 'Mayo - Juventudes', 'Parejas', 'Mic', 'Rayces'];

// Columnas de cada hoja (la fila 1 es la cabecera)
const HOJAS = {
  config: ['clave', 'valor'],
  jugadores: ['telefono', 'nombre', 'ministerio', 'creado', 'consentimiento'],
  sesiones: ['token', 'telefono', 'creado'],
  preguntas: ['nivel', 'dificultad', 'tipo', 'enunciado', 'op1', 'op2', 'op3', 'op4', 'correcta', 'referencia', 'fuente_url'],
  intentos: ['clave', 'telefono', 'nivel', 'estado', 'inicio', 'fin', 'puntos', 'ms', 'respuestas'],
  cortes: ['nivel', 'fecha', 'filas']
};

/* ---------- Acceso a hojas ---------- */

function hojaActiva_(nombre) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombre);
  if (!sh) throw new Error('Falta la hoja "' + nombre + '". Ejecuta setup() una vez.');
  return sh;
}

// Devuelve las filas como objetos con las cabeceras como claves; _fila es el número de fila real
function filas_(nombre) {
  const v = hojaActiva_(nombre).getDataRange().getValues();
  const cab = v[0];
  const out = [];
  for (let i = 1; i < v.length; i++) {
    if (v[i][0] === '' || v[i][0] === null) continue;
    const o = { _fila: i + 1 };
    cab.forEach((c, j) => { o[c] = v[i][j]; });
    out.push(o);
  }
  return out;
}

// Convierte un objeto en la fila de la hoja según HOJAS; NaN y undefined quedan vacíos
function celdas_(nombre, obj) {
  return HOJAS[nombre].map(c => {
    const v = obj[c];
    if (v === undefined || v === null || (typeof v === 'number' && isNaN(v))) return '';
    return v;
  });
}

function anadirFila_(nombre, obj) {
  hojaActiva_(nombre).appendRow(celdas_(nombre, obj));
}

function escribirFila_(nombre, fila, obj) {
  hojaActiva_(nombre).getRange(fila, 1, 1, HOJAS[nombre].length).setValues([celdas_(nombre, obj)]);
}

function vaciarHoja_(nombre) {
  const sh = hojaActiva_(nombre);
  const n = sh.getLastRow();
  if (n > 1) sh.deleteRows(2, n - 1);
}

/* ---------- Configuración ---------- */

function config_() {
  const c = { inicio: INICIO_DEFECTO, ministerios: MINISTERIOS_DEFAULT };
  filas_('config').forEach(r => {
    if (r.clave === 'inicio') c.inicio = Number(r.valor);
    if (r.clave === 'ministerios') c.ministerios = JSON.parse(String(r.valor));
  });
  return c;
}

function setConfig_(clave, valor) {
  const f = filas_('config').find(r => r.clave === clave);
  if (f) hojaActiva_('config').getRange(f._fila, 2).setValue(String(valor));
  else anadirFila_('config', { clave: clave, valor: String(valor) });
}

/* ---------- Tiempo: niveles semanales ---------- */

const inicioNivel_ = (c, k) => c.inicio + (k - 1) * SEMANA_MS;
const cierreNivel_ = (c, k) => inicioNivel_(c, k + 1);

// 0 antes del inicio; 1..7 nivel en curso; 8 = todo cerrado
function nivelEn_(c, t) {
  if (t < c.inicio) return 0;
  return Math.min(Math.floor((t - c.inicio) / SEMANA_MS) + 1, 8);
}

/* ---------- Utilidades ---------- */

const num_ = v => (v === '' || v === null || v === undefined) ? NaN : Number(v);
const soloDigitos_ = v => String(v === null || v === undefined ? '' : v).replace(/\D/g, '');
const error_ = msg => ({ ok: false, error: msg });

function norm_(t) {
  return String(t === null || t === undefined ? '' : t)
    .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

/* ---------- Banco de preguntas ---------- */

// Normaliza preguntas (de la hoja o del admin) a una forma única
function sanitizarBanco_(arr) {
  if (!Array.isArray(arr)) return null;
  return arr.filter(Boolean).map(q => ({
    nivel: num_(q.nivel),
    dificultad: num_(q.dificultad),
    tipo: String(q.tipo || ''),
    enunciado: String(q.enunciado || ''),
    opciones: Array.isArray(q.opciones) ? q.opciones.map(o => String(o === null || o === undefined ? '' : o)) : [],
    correcta: num_(q.correcta),
    referencia: q.referencia ? String(q.referencia) : '',
    fuente_url: q.fuente_url ? String(q.fuente_url) : ''
  }));
}

function bancoLeer_() {
  return sanitizarBanco_(filas_('preguntas').map(r => ({
    nivel: r.nivel, dificultad: r.dificultad, tipo: r.tipo, enunciado: r.enunciado,
    opciones: [r.op1, r.op2, r.op3, r.op4], correcta: r.correcta,
    referencia: r.referencia, fuente_url: r.fuente_url
  })));
}

function escribirBanco_(qs) {
  vaciarHoja_('preguntas');
  qs.forEach(q => anadirFila_('preguntas', {
    nivel: q.nivel, dificultad: q.dificultad, tipo: q.tipo, enunciado: q.enunciado,
    op1: q.opciones[0], op2: q.opciones[1], op3: q.opciones[2], op4: q.opciones[3],
    correcta: q.correcta, referencia: q.referencia, fuente_url: q.fuente_url
  }));
}

// Misma validación que el prototipo: 7 preguntas por nivel, dificultades 1 a 7, máximo 2 externas
function validarBanco_(qs) {
  const err = [], vistos = {};
  for (let k = 1; k <= 7; k++) {
    const lv = qs.filter(q => q.nivel === k);
    if (!lv.length) continue;
    if (lv.length !== 7) err.push('Nivel ' + k + ': debe tener 7 preguntas (tiene ' + lv.length + ').');
    const ext = lv.filter(q => q.tipo === 'externa').length;
    if (ext > 2) err.push('Nivel ' + k + ': máximo 2 preguntas externas (tiene ' + ext + ').');
    const difs = lv.map(q => q.dificultad).sort((a, b) => a - b).join(',');
    if (difs !== '1,2,3,4,5,6,7') err.push('Nivel ' + k + ': las dificultades deben ser 1 a 7 sin repetir.');
    lv.forEach((q, i) => {
      const p = 'Nivel ' + k + ', pregunta ' + (i + 1) + ':';
      if (!q.enunciado) err.push(p + ' falta el enunciado.');
      if (q.opciones.length !== 4 || q.opciones.some(o => !o.trim())) err.push(p + ' debe tener exactamente 4 opciones no vacías.');
      if (!(Number.isInteger(q.correcta) && q.correcta >= 0 && q.correcta <= 3)) err.push(p + ' la respuesta correcta debe ser 0, 1, 2 o 3.');
      if (q.tipo === 'biblica') { if (!q.referencia) err.push(p + ' falta la referencia bíblica.'); }
      else if (q.tipo === 'externa') { if (!q.fuente_url.startsWith('https://')) err.push(p + ' la pregunta externa necesita un enlace https de fuente.'); }
      else err.push(p + ' el tipo debe ser "biblica" o "externa".');
      const n = norm_(q.enunciado);
      if (n) {
        if (vistos[n]) err.push('Pregunta repetida: "' + q.enunciado + '" (niveles ' + vistos[n] + ' y ' + k + ').');
        else vistos[n] = k;
      }
    });
  }
  return err;
}

// Un nivel está listo si tiene 7 preguntas y ningún error propio ni de repetición
function nivelListo_(banco, k, errores) {
  if (banco.filter(q => q.nivel === k).length !== 7) return false;
  return errores.every(e => !e.startsWith('Nivel ' + k + ',') && !e.startsWith('Nivel ' + k + ':') && !e.startsWith('Pregunta repetida'));
}

// Orden fijo del nivel: por dificultad. Calificar y mostrar usan este mismo orden.
function ordenNivel_(banco, k) {
  return banco.filter(q => q.nivel === k).sort((a, b) => a.dificultad - b.dificultad);
}

// Lo que ve el navegador: nunca "correcta" ni "referencia"
function preguntasCliente_(banco, k) {
  return ordenNivel_(banco, k).map(q => ({ dificultad: q.dificultad, enunciado: q.enunciado, opciones: q.opciones }));
}

const SEMILLA_NIVEL_1 = [
  { nivel: 1, dificultad: 1, tipo: 'biblica', enunciado: 'Según Génesis 12:1, ¿a dónde llamó Dios a Abraham a ir?', opciones: ['A la tierra que Dios le mostraría', 'A Egipto', 'A Babilonia', 'A Jerusalén'], correcta: 0, referencia: 'Génesis 12:1', fuente_url: '' },
  { nivel: 1, dificultad: 2, tipo: 'biblica', enunciado: 'Según la promesa de Génesis 15:18, ¿qué río marca el límite norte de la tierra dada a la descendencia de Abraham?', opciones: ['El Jordán', 'El Éufrates', 'El Nilo', 'El Tigris'], correcta: 1, referencia: 'Génesis 15:18', fuente_url: '' },
  { nivel: 1, dificultad: 3, tipo: 'biblica', enunciado: '¿Qué nombre dio Jacob al lugar donde tuvo el sueño de la escalera, que significa "casa de Dios"?', opciones: ['Peniel', 'Bet-el', 'Mahanaim', 'Siquem'], correcta: 1, referencia: 'Génesis 28:19', fuente_url: '' },
  { nivel: 1, dificultad: 4, tipo: 'biblica', enunciado: 'Al conquistar Jerusalén, ¿qué fortaleza tomó David, la cual la Biblia llama también "la ciudad de David"?', opciones: ['La fortaleza de Sion', 'La fortaleza de Meguido', 'La fortaleza de Samaria', 'La fortaleza de Hebrón'], correcta: 0, referencia: '2 Samuel 5:7', fuente_url: '' },
  { nivel: 1, dificultad: 5, tipo: 'biblica', enunciado: '¿En qué año de su reinado comenzó Salomón a edificar la casa de Jehová?', opciones: ['El primero', 'El segundo', 'El cuarto', 'El séptimo'], correcta: 2, referencia: '1 Reyes 6:1', fuente_url: '' },
  { nivel: 1, dificultad: 6, tipo: 'biblica', enunciado: 'Según Isaías 2:3, ¿de qué ciudad saldrá la palabra de Jehová?', opciones: ['Belén', 'Jerusalén', 'Hebrón', 'Samaria'], correcta: 1, referencia: 'Isaías 2:3', fuente_url: '' },
  { nivel: 1, dificultad: 7, tipo: 'biblica', enunciado: 'Según Hechos 1:8, ¿en qué orden serían testigos los discípulos?', opciones: ['Samaria, Judea, Jerusalén y los confines de la tierra', 'Jerusalén, Judea, Samaria y hasta lo último de la tierra', 'Judea, Galilea, Jerusalén y Roma', 'Jerusalén, Galilea, Samaria y Antioquía'], correcta: 1, referencia: 'Hechos 1:8', fuente_url: '' }
];

/* ---------- Jugadores y sesiones ---------- */

function jugador_(tel) {
  return filas_('jugadores').find(r => soloDigitos_(r.telefono) === tel) || null;
}

function sesion_(token) {
  if (!token) return null;
  const s = filas_('sesiones').find(r => String(r.token) === String(token));
  if (!s) return null;
  const tel = soloDigitos_(s.telefono);
  const j = jugador_(tel);
  return j ? { tel: tel, jugador: j } : null;
}

function nuevaSesion_(tel) {
  const token = Utilities.getUuid();
  anadirFila_('sesiones', { token: token, telefono: tel, creado: Date.now() });
  return token;
}

function registrar_(c, b) {
  const nombre = String(b.nombre || '').trim();
  const tel = soloDigitos_(b.telefono);
  let min = String(b.ministerio || '');
  if (min === 'Otro') min = String(b.otro || '').trim() || 'Otro';
  else if (c.ministerios.indexOf(min) < 0) return error_('Elige un ministerio de la lista.');
  if (nombre.length < 3) return error_('Escribe tu nombre completo.');
  if (tel.length < 7 || tel.length > 15) return error_('Teléfono no válido.');
  if (b.consentimiento !== true) return error_('Debes autorizar el tratamiento de datos.');
  if (jugador_(tel)) return error_('Este teléfono ya está registrado: usa Ingresar.');
  anadirFila_('jugadores', { telefono: tel, nombre: nombre, ministerio: min, creado: Date.now(), consentimiento: 'sí' });
  return { ok: true, token: nuevaSesion_(tel), nombre: nombre, ministerio: min };
}

// Nota: como en el prototipo, teléfono + nombre bastan para ingresar (sin código por SMS)
function ingresar_(c, b) {
  const tel = soloDigitos_(b.telefono);
  const p = jugador_(tel);
  if (!p || norm_(p.nombre) !== norm_(b.nombre)) return error_('El teléfono o el nombre no coinciden.');
  return { ok: true, token: nuevaSesion_(tel), nombre: String(p.nombre), ministerio: String(p.ministerio) };
}

/* ---------- Intentos y ranking ---------- */

function intentos_() {
  return filas_('intentos').map(r => ({
    _fila: r._fila,
    clave: String(r.clave),
    telefono: soloDigitos_(r.telefono),
    nivel: num_(r.nivel),
    estado: String(r.estado || ''),
    inicio: num_(r.inicio) || 0,
    fin: num_(r.fin) || 0,
    puntos: num_(r.puntos) || 0,
    ms: num_(r.ms) || 0,
    respuestas: String(r.respuestas || '')
  }));
}

function escribirIntento_(a, cambios) {
  const obj = {
    clave: a.clave, telefono: a.telefono, nivel: a.nivel, estado: a.estado,
    inicio: a.inicio, fin: a.fin, puntos: a.puntos, ms: a.ms, respuestas: a.respuestas
  };
  Object.keys(cambios).forEach(k => { obj[k] = cambios[k]; });
  escribirFila_('intentos', a._fila, obj);
}

// Estado de un intento en el instante T. Un intento "en_curso" cuya semana ya cerró cuenta como abandonado.
// Devuelve null si todavía no cuenta (sigue en curso dentro de su semana).
function efectivo_(a, c, T) {
  if (a.estado === 'enviado' || a.estado === 'abandonado') return a.fin <= T ? a : null;
  if (a.estado === 'en_curso') {
    const cierre = cierreNivel_(c, a.nivel);
    if (cierre <= T) return { estado: 'abandonado', puntos: 0, ms: 0, fin: cierre, nivel: a.nivel, telefono: a.telefono };
  }
  return null;
}

// Ranking acumulado hasta T (orden: puntos, tiempo, nombre)
function tabla_(c, T) {
  const f = {};
  filas_('jugadores').forEach(p => {
    const tel = soloDigitos_(p.telefono);
    f[tel] = { telefono: tel, nombre: String(p.nombre), ministerio: String(p.ministerio), puntos: 0, ms: 0, enviados: 0, abandonados: 0 };
  });
  intentos_().forEach(a => {
    const e = efectivo_(a, c, T);
    if (!e || !f[a.telefono]) return;
    const x = f[a.telefono];
    if (e.estado === 'enviado') { x.puntos += e.puntos; x.ms += e.ms; x.enviados++; }
    else x.abandonados++;
  });
  return Object.keys(f).map(k => f[k]).sort((a, b) =>
    b.puntos - a.puntos || a.ms - b.ms || a.nombre.localeCompare(b.nombre));
}

// Crea el corte de cada semana cerrada (una sola vez; después queda congelado)
function mantenimiento_(c) {
  const t = Date.now();
  const hechos = filas_('cortes').map(r => num_(r.nivel));
  for (let k = 1; k <= 7; k++) {
    const T = cierreNivel_(c, k);
    if (t >= T && hechos.indexOf(k) < 0) {
      anadirFila_('cortes', { nivel: k, fecha: T, filas: JSON.stringify(tabla_(c, T)) });
    }
  }
}

/* ---------- Acciones del participante ---------- */

function estado_(c, b) {
  const t = Date.now();
  const banco = bancoLeer_();
  const errores = validarBanco_(banco);
  const en = nivelEn_(c, t);
  const niveles = [];
  for (let k = 1; k <= 7; k++) {
    niveles.push({
      k: k,
      estado: k < en ? 'cerrado' : (k === en ? 'abierto' : 'proximo'),
      apertura: inicioNivel_(c, k),
      cierre: cierreNivel_(c, k),
      listo: nivelListo_(banco, k, errores)
    });
  }
  let yo = null;
  const s = sesion_(b.token);
  if (s) {
    const intentos = intentos_().filter(a => a.telefono === s.tel).map(a => {
      const e = efectivo_(a, c, t) || { estado: 'en_curso', puntos: 0, ms: 0 };
      return { nivel: a.nivel, estado: e.estado, puntos: e.puntos, ms: e.ms };
    });
    yo = { nombre: String(s.jugador.nombre), ministerio: String(s.jugador.ministerio), intentos: intentos };
  }
  return { ok: true, ahora: t, inicio: c.inicio, ministerios: c.ministerios, niveles: niveles, yo: yo };
}

function iniciarNivel_(c, b) {
  const s = sesion_(b.token);
  if (!s) return error_('Tu sesión venció. Ingresa de nuevo.');
  const k = num_(b.nivel);
  const t = Date.now();
  if (nivelEn_(c, t) !== k) return error_('Este nivel no está abierto.');
  const banco = bancoLeer_();
  if (!nivelListo_(banco, k, validarBanco_(banco))) return error_('Este nivel todavía no tiene preguntas listas.');
  const clave = s.tel + '|' + k;
  const previo = intentos_().find(a => a.clave === clave);
  let inicio = t;
  if (previo) {
    if (previo.estado !== 'en_curso') return error_('Ya participaste en este nivel.');
    inicio = previo.inicio; // retomar: el tiempo sigue contando desde el inicio original
  } else {
    anadirFila_('intentos', { clave: clave, telefono: s.tel, nivel: k, estado: 'en_curso', inicio: t });
  }
  return { ok: true, inicio: inicio, cierre: cierreNivel_(c, k), preguntas: preguntasCliente_(banco, k) };
}

function enviarNivel_(c, b) {
  const s = sesion_(b.token);
  if (!s) return error_('Tu sesión venció. Ingresa de nuevo.');
  const k = num_(b.nivel);
  const t = Date.now();
  const a = intentos_().find(x => x.clave === s.tel + '|' + k);
  if (!a || a.estado !== 'en_curso') return error_('No tienes un nivel en curso para enviar.');
  if (t >= cierreNivel_(c, k)) {
    escribirIntento_(a, { estado: 'abandonado', fin: cierreNivel_(c, k), puntos: 0, ms: 0 });
    return error_('El nivel ya cerró. Quedó registrado como abandonado.');
  }
  const r = Array.isArray(b.respuestas) ? b.respuestas : [];
  if (r.length !== 7 || r.some(x => x !== null && !(Number.isInteger(x) && x >= 0 && x <= 3))) {
    return error_('Respuestas no válidas.');
  }
  const qs = ordenNivel_(bancoLeer_(), k);
  if (qs.length !== 7) return error_('Este nivel no tiene 7 preguntas.');
  let pts = 0;
  qs.forEach((q, i) => { if (r[i] === q.correcta) pts += PUNTOS(q.dificultad); });
  const ms = t - a.inicio;
  escribirIntento_(a, { estado: 'enviado', fin: t, puntos: pts, ms: ms, respuestas: JSON.stringify(r) });
  return { ok: true, puntos: pts, ms: ms };
}

function abandonarNivel_(c, b) {
  const s = sesion_(b.token);
  if (!s) return error_('Tu sesión venció. Ingresa de nuevo.');
  const k = num_(b.nivel);
  const a = intentos_().find(x => x.clave === s.tel + '|' + k);
  if (a && a.estado === 'en_curso') escribirIntento_(a, { estado: 'abandonado', fin: Date.now(), puntos: 0, ms: 0 });
  return { ok: true };
}

/* ---------- Administrador (protegido por PIN en Propiedades del script) ---------- */

function pinOk_(b) {
  const pin = PropertiesService.getScriptProperties().getProperty('ADMIN_PIN');
  return !!pin && String(b.pin || '') === pin;
}

function adminResumen_(c, b) {
  const t = Date.now();
  const en = nivelEn_(c, t);
  const total = filas_('jugadores').length;
  const intentos = intentos_();
  const banco = bancoLeer_();
  const errores = validarBanco_(banco);
  const participacion = [];
  for (let k = 1; k <= 7; k++) {
    const e = intentos.filter(a => a.nivel === k).map(a => efectivo_(a, c, t) || { estado: 'en_curso' });
    participacion.push({
      nivel: k,
      estado: k < en ? 'Cerrado' : (k === en ? 'Abierto' : 'Próximo'),
      jugaron: e.length,
      enviaron: e.filter(x => x.estado === 'enviado').length,
      abandonaron: e.filter(x => x.estado === 'abandonado').length,
      enCurso: e.filter(x => x.estado === 'en_curso').length,
      noParticiparon: en >= k ? total - e.length : null
    });
  }
  const cortes = filas_('cortes').map(r => ({
    nivel: num_(r.nivel), fecha: num_(r.fecha), filas: JSON.parse(String(r.filas || '[]'))
  })).sort((x, y) => x.nivel - y.nivel);
  const listos = [1, 2, 3, 4, 5, 6, 7].map(k => nivelListo_(banco, k, errores));
  return {
    ok: true, ahora: t, inicio: c.inicio, ministerios: c.ministerios,
    participacion: participacion, vivo: tabla_(c, t), cortes: cortes,
    banco: banco, errores: errores, listos: listos, jugadores: total
  };
}

function adminInicio_(c, b) {
  const v = num_(b.inicio);
  if (!v || isNaN(v)) return error_('Fecha no válida.');
  setConfig_('inicio', v);
  vaciarHoja_('cortes'); // los cortes se recalculan con la nueva fecha
  mantenimiento_(config_());
  return { ok: true };
}

function adminMinisterios_(b) {
  const lista = Array.isArray(b.ministerios) ? b.ministerios.map(x => String(x).trim()).filter(Boolean) : [];
  if (!lista.length) return error_('Escribe al menos un ministerio.');
  setConfig_('ministerios', JSON.stringify(lista));
  return { ok: true };
}

function adminValidarBanco_(b) {
  const arr = sanitizarBanco_(b.preguntas);
  if (!arr) return error_('El banco debe ser una lista de preguntas.');
  return { ok: true, errores: validarBanco_(arr) };
}

// Guarda aunque haya errores (como el prototipo); los niveles con errores no se activan
function adminBanco_(b) {
  const arr = sanitizarBanco_(b.preguntas);
  if (!arr) return error_('El banco debe ser una lista de preguntas.');
  escribirBanco_(arr);
  return { ok: true, errores: validarBanco_(arr) };
}

function adminBorrar_(b) {
  if (b.confirmar !== 'BORRAR') return error_('Escribe BORRAR para confirmar.');
  vaciarHoja_('jugadores');
  vaciarHoja_('sesiones');
  vaciarHoja_('intentos');
  vaciarHoja_('cortes');
  return { ok: true };
}

/* ---------- Entrada HTTP ---------- */

function despachar_(b) {
  const c = config_();
  mantenimiento_(c);
  const accion = String(b.action || '');
  if (accion === 'estado') return estado_(c, b);
  if (accion === 'registrar') return registrar_(c, b);
  if (accion === 'ingresar') return ingresar_(c, b);
  if (accion === 'iniciarNivel') return iniciarNivel_(c, b);
  if (accion === 'enviarNivel') return enviarNivel_(c, b);
  if (accion === 'abandonarNivel') return abandonarNivel_(c, b);
  if (accion.indexOf('admin') === 0) {
    if (!pinOk_(b)) return error_('PIN incorrecto.');
    if (accion === 'adminResumen') return adminResumen_(c, b);
    if (accion === 'adminInicio') return adminInicio_(c, b);
    if (accion === 'adminMinisterios') return adminMinisterios_(b);
    if (accion === 'adminValidarBanco') return adminValidarBanco_(b);
    if (accion === 'adminBanco') return adminBanco_(b);
    if (accion === 'adminBorrar') return adminBorrar_(b);
  }
  return error_('Acción no reconocida.');
}

function respuesta_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  let b;
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return respuesta_(error_('Solicitud no válida.')); }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000); // un solo proceso escribe a la vez
    return respuesta_(despachar_(b));
  } catch (err) {
    return respuesta_(error_('Error del servidor: ' + err.message));
  } finally {
    try { lock.releaseLock(); } catch (_) { /* no había bloqueo */ }
  }
}

function doGet() {
  return respuesta_({ ok: true, servicio: 'peregrino' });
}

/* ---------- Instalación (ejecutar una vez desde el editor) ---------- */

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HOJAS).forEach(nombre => {
    let sh = ss.getSheetByName(nombre);
    if (!sh) sh = ss.insertSheet(nombre);
    sh.getRange(1, 1, 1, HOJAS[nombre].length).setValues([HOJAS[nombre]]).setFontWeight('bold');
  });
  // Teléfonos como texto para que no pierdan dígitos
  const j = ss.getSheetByName('jugadores');
  j.getRange(2, 1, j.getMaxRows() - 1, 1).setNumberFormat('@');
  const s = ss.getSheetByName('sesiones');
  s.getRange(2, 2, s.getMaxRows() - 1, 1).setNumberFormat('@');
  const i = ss.getSheetByName('intentos');
  i.getRange(2, 2, i.getMaxRows() - 1, 1).setNumberFormat('@');
  if (!filas_('config').length) {
    setConfig_('inicio', INICIO_DEFECTO);
    setConfig_('ministerios', JSON.stringify(MINISTERIOS_DEFAULT));
  }
  if (!filas_('preguntas').length) escribirBanco_(sanitizarBanco_(SEMILLA_NIVEL_1));
  Logger.log('Listo. Define ADMIN_PIN en Propiedades del script y publica la aplicación web.');
}

// Opcional: revisa cortes cada hora aunque nadie entre al juego
function instalarDisparador() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'mantenimientoProgramado') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('mantenimientoProgramado').timeBased().everyHours(1).create();
}

function mantenimientoProgramado() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { mantenimiento_(config_()); } finally { lock.releaseLock(); }
}
