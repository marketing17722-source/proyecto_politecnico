// ===================== CONFIGURACIÓN (CAMBIAR) =====================
const SUPABASE_URL = 'https://TU-PROYECTO.supabase.co';
const SUPABASE_KEY = 'TU_CLAVE_PUBLICA_ANON'; // nunca pongas la clave "service_role"
const CORREO_ADMIN = 'admin@ejemplo.com';     // el mismo que pongas en supabase.sql
// ===================================================================

const $ = (id) => document.getElementById(id);

const configurado = !SUPABASE_URL.includes('TU-PROYECTO');
const db = configurado && window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

let avisos = [];
let esAdmin = false;

$('anio').textContent = new Date().getFullYear();

/* ---------- Menú lateral ---------- */
function abrirMenu(abrir) {
  $('menu').classList.toggle('abierto', abrir);
  $('fondoMenu').classList.toggle('abierto', abrir);
  $('btnMenu').setAttribute('aria-expanded', abrir);
}
$('btnMenu').addEventListener('click', () => abrirMenu(true));
$('fondoMenu').addEventListener('click', () => abrirMenu(false));
document.querySelectorAll('.menu a').forEach((a) => a.addEventListener('click', () => abrirMenu(false)));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') abrirMenu(false); });

/* ---------- Animación al bajar ---------- */
if ('IntersectionObserver' in window) {
  document.documentElement.classList.add('js');
  const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add('visible');
        observador.unobserve(e.target);
      }
    });
  }, { threshold: 0.1 });
  document.querySelectorAll('.revelar').forEach((el) => observador.observe(el));
}

/* ---------- Sesión ---------- */
function actualizarSesion(session) {
  const correo = session?.user?.email?.toLowerCase();
  esAdmin = correo === CORREO_ADMIN.toLowerCase();
  $('panelAdmin').hidden = !esAdmin;
  $('btnLogin').textContent = session ? 'Cerrar sesión' : 'Iniciar sesión';
}

$('btnLogin').addEventListener('click', async () => {
  if (!db) return alert('Primero configura Supabase en script.js');
  const { data } = await db.auth.getSession();
  if (data.session) await db.auth.signOut();
  else $('modalLogin').showModal();
});

$('cerrarModal').addEventListener('click', () => $('modalLogin').close());

$('formLogin').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('errorLogin').textContent = '';
  const email = $('correo').value.trim().toLowerCase();

  if (email !== CORREO_ADMIN.toLowerCase()) {
    $('errorLogin').textContent = 'Este correo no tiene acceso de administrador.';
    return;
  }
  const { error } = await db.auth.signInWithPassword({ email, password: $('clave').value });
  if (error) {
    $('errorLogin').textContent = 'Correo o contraseña incorrectos.';
    return;
  }
  e.target.reset();
  $('modalLogin').close();
});

/* ---------- Avisos ---------- */
function crear(etiqueta, texto, clase) {
  const el = document.createElement(etiqueta);
  el.textContent = texto; // textContent evita que se inyecte código
  if (clase) el.className = clase;
  return el;
}

function mostrarAvisos(mensaje) {
  const lista = $('listaAvisos');
  lista.replaceChildren();
  if (!avisos.length) {
    lista.append(crear('p', mensaje || 'No hay avisos por el momento.', 'vacio'));
    return;
  }
  avisos.forEach((a) => {
    const tarjeta = crear('article', '', 'aviso');
    tarjeta.append(
      crear('small', a.fecha.split('-').reverse().join('/')),
      crear('h3', a.titulo),
      crear('p', a.contenido)
    );
    lista.append(tarjeta);
  });
}

async function cargarAvisos() {
  if (!db) return mostrarAvisos('Configura Supabase para ver los avisos.');
  const { data, error } = await db.from('avisos').select('*').order('fecha', { ascending: false });
  if (error) {
    console.error(error);
    return mostrarAvisos('No se pudieron cargar los avisos.');
  }
  avisos = data;
  mostrarAvisos();
}

/* ---------- CSV ---------- */
const COLUMNAS = ['id', 'titulo', 'contenido', 'fecha'];

function aCSV(filas) {
  const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [COLUMNAS.join(','), ...filas.map((f) => COLUMNAS.map((c) => celda(f[c])).join(','))].join('\r\n');
}

// Lee CSV separado por coma o punto y coma (Excel usa cualquiera según la región)
function leerCSV(texto) {
  texto = texto.replace(/^\uFEFF/, '');
  const sep = texto.split(/\r?\n/)[0].includes(';') ? ';' : ',';
  const filas = [];
  let fila = [], celda = '', comillas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { celda += '"'; i++; }
      else if (c === '"') comillas = false;
      else celda += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { fila.push(celda); celda = ''; }
    else if (c === '\n') { fila.push(celda); filas.push(fila); fila = []; celda = ''; }
    else if (c !== '\r') celda += c;
  }
  if (celda || fila.length) { fila.push(celda); filas.push(fila); }

  const cabecera = (filas.shift() || []).map((h) => h.trim().toLowerCase());
  return filas
    .filter((f) => f.some((v) => v.trim()))
    .map((f) => Object.fromEntries(cabecera.map((h, i) => [h, (f[i] || '').trim()])));
}

// Acepta AAAA-MM-DD o DD/MM/AAAA
function normalizarFecha(valor) {
  if (!valor) return new Date().toLocaleDateString('en-CA');
  const m = valor.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : valor;
}

function descargar(nombre, contenido) {
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob(['\uFEFF' + contenido], { type: 'text/csv;charset=utf-8' }));
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

$('btnExportar').addEventListener('click', () => {
  if (esAdmin) descargar('avisos.csv', aCSV(avisos));
});

$('btnPlantilla').addEventListener('click', () => {
  descargar('plantilla-avisos.csv', aCSV([
    { titulo: 'Reunión de padres', contenido: 'Viernes a las 9:00 a.m.', fecha: '2027-01-15' }
  ]));
});

$('archivo').addEventListener('change', async (e) => {
  const archivo = e.target.files[0];
  if (!archivo || !esAdmin) return;
  try {
    const filas = leerCSV(await archivo.text()).map((f) => ({
      id: f.id || crypto.randomUUID(), // con id actualiza; sin id crea uno nuevo
      titulo: f.titulo,
      contenido: f.contenido,
      fecha: normalizarFecha(f.fecha)
    }));
    if (!filas.length || filas.some((f) => !f.titulo || !f.contenido)) {
      throw new Error('Cada fila necesita "titulo" y "contenido".');
    }
    const { error } = await db.from('avisos').upsert(filas);
    if (error) throw error;
    await cargarAvisos();
    alert(`Se importaron ${filas.length} avisos.`);
  } catch (err) {
    alert('No se pudo importar: ' + err.message);
  } finally {
    e.target.value = '';
  }
});

/* ---------- Inicio ---------- */
if (db) db.auth.onAuthStateChange((_evento, session) => actualizarSesion(session));
cargarAvisos();
