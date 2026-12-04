// SW-088: pantalla de acceso web del personal (diseño Mando): mapa con lema a la izquierda y formulario a la
// derecha. HTML puro; todo texto dinámico pasa por escapeHtml. Las cuentas del personal las crea el administrador; un ayuntamiento nuevo solo pide acceso (SW-122) y Master Admin lo aprueba.
import { escapeHtml as e } from './button.js';

const G_LOGO = '<span class="sw-login__glogo" aria-hidden="true">G</span>';

// Calles del mapa (viewBox 640x700). Las rutas solo avanzan por estas calles y giran en las esquinas.
export const LOGIN_GRID = {
  horizontal: [[[-20, 170], [700, 150]], [[-20, 330], [700, 318]], [[-20, 480], [700, 456]]],
  vertical: [[[60, -20], [110, 720]], [[210, -20], [250, 720]], [[360, -20], [400, 720]], [[590, -20], [620, 720]]],
};
const [H0, H1, H2] = LOGIN_GRID.horizontal;
const [V0, V1, V2, V3] = LOGIN_GRID.vertical;
// Esquina donde se cruzan una calle horizontal y una vertical.
function corner(h, v) {
  const [[hx1, hy1], [hx2, hy2]] = h; const [[vx1, vy1], [vx2, vy2]] = v;
  const hm = (hy2 - hy1) / (hx2 - hx1); const vm = (vx2 - vx1) / (vy2 - vy1);
  // y = hy1 + hm (x - hx1) ; x = vx1 + vm (y - vy1)
  const y = (hy1 + hm * (vx1 - vm * vy1 - hx1)) / (1 - hm * vm);
  const x = vx1 + vm * (y - vy1);
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}
// Punto sobre una calle a la altura/posición dada (por x en horizontales, por y en verticales).
const onH = (h, x) => [x, Math.round((h[0][1] + ((h[1][1] - h[0][1]) / (h[1][0] - h[0][0])) * (x - h[0][0])) * 10) / 10];
const onV = (v, y) => [Math.round((v[0][0] + ((v[1][0] - v[0][0]) / (v[1][1] - v[0][1])) * (y - v[0][1])) * 10) / 10, y];
const pts = (list) => list.map(([x, y]) => `${x},${y}`).join(' ');
const mid = ([x1, y1], [x2, y2], t = 0.5) => [Math.round((x1 + (x2 - x1) * t) * 10) / 10, Math.round((y1 + (y2 - y1) * t) * 10) / 10];

const C = {
  h0v0: corner(H0, V0), h0v1: corner(H0, V1), h0v2: corner(H0, V2), h0v3: corner(H0, V3),
  h1v0: corner(H1, V0), h1v1: corner(H1, V1), h1v2: corner(H1, V2), h1v3: corner(H1, V3),
  h2v0: corner(H2, V0), h2v1: corner(H2, V1), h2v2: corner(H2, V2), h2v3: corner(H2, V3),
};
export const LOGIN_ROUTE_POINTS = {
  mapa: [onH(H2, 20), C.h2v0, C.h2v1, C.h2v2, C.h1v2, C.h1v3],
  mapaB: [onV(V0, -20), C.h0v0, C.h0v1],
  mapaDash: [C.h1v3, onH(H1, 700)],
  rutas: [C.h2v0, C.h2v1, C.h1v1, C.h1v2, C.h0v2, C.h0v3],
  alertas: [onH(H2, 20), C.h2v0, C.h2v1, C.h1v1],
  alertasDash: [C.h1v1, C.h1v2, C.h1v3, onH(H1, 700)],
  ciudadania: [C.h0v0, C.h0v1, onH(H0, 470)],
  ciudadaniaDash: [onH(H0, 470), C.h0v3, onH(H0, 700)],
};

const SVG_OPEN = '<svg class="sw-login__svg" viewBox="0 0 640 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">';
const line = ([[x1, y1], [x2, y2]]) => `<path d="M${x1} ${y1} L${x2} ${y2}"/>`;
const STREETS = `<g class="sw-login__streets">${[...LOGIN_GRID.horizontal, ...LOGIN_GRID.vertical].map(line).join('')}</g>`;
const route = (name, extra = '') => `<polyline class="sw-login__route${extra}" points="${pts(LOGIN_ROUTE_POINTS[name])}"/>`;

// Mapa en vivo: la flota avanza por las calles; el camión C-02 va a mitad de una cuadra.
const truckA = mid(C.h2v2, C.h1v2, 0.5);
const MAP = `${SVG_OPEN}${STREETS}
  ${route('mapaB', ' sw-login__route--b')}
  ${route('mapa')}
  ${route('mapaDash', ' sw-login__route--dash')}
  <circle class="sw-login__truck" cx="${truckA[0]}" cy="${truckA[1]}" r="8"/><text class="sw-login__tag" x="${truckA[0] + 16}" y="${truckA[1] + 4}">C-02</text>
  <circle class="sw-login__truck" cx="${C.h1v3[0]}" cy="${C.h1v3[1]}" r="8"/>
</svg>`;

// Rutas: recorrido por las calles con paradas numeradas en las esquinas.
const stopsAt = [C.h2v0, C.h2v1, C.h1v1, C.h1v2, C.h0v2, C.h0v3];
const ROUTES = `${SVG_OPEN}${STREETS}
  ${route('rutas')}
  <g class="sw-login__stops">${stopsAt.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="15"/>`).join('')}</g>
  <g class="sw-login__stoptxt">${stopsAt.map(([x, y], i) => `<text x="${x}" y="${y + 5}" text-anchor="middle">${i + 1}</text>`).join('')}</g>
</svg>`;

// App del conductor: celular con la siguiente parada; la mini-ruta también sigue calles (en ángulo recto).
const DRIVER = `${SVG_OPEN}${STREETS}
  <g class="sw-login__phone"><rect x="200" y="80" width="240" height="400" rx="30"/><rect x="222" y="112" width="196" height="150" rx="14" class="sw-login__phone-map"/></g>
  <g class="sw-login__streets sw-login__streets--mini"><path d="M236 150 H404"/><path d="M236 244 H404"/><path d="M300 120 V256"/><path d="M372 120 V256"/></g>
  <polyline class="sw-login__route sw-login__route--mini" points="236,244 300,244 300,150 372,150 372,130"/>
  <circle class="sw-login__truck" cx="300" cy="200" r="8"/>
  <g class="sw-login__phone-card"><rect x="222" y="278" width="196" height="78" rx="14"/><rect x="238" y="294" width="96" height="10" rx="5" class="sw-login__bar"/><rect x="238" y="316" width="150" height="8" rx="4" class="sw-login__line"/><rect x="238" y="332" width="110" height="8" rx="4" class="sw-login__line"/></g>
  <rect x="222" y="370" width="196" height="40" rx="14" class="sw-login__bar"/><rect x="222" y="422" width="196" height="40" rx="14" class="sw-login__phone-card-rect"/>
</svg>`;

// Alertas: el camión se detuvo en una esquina; la lista de avisos queda sobre el resto de la calle.
const ALERTS = `${SVG_OPEN}${STREETS}
  ${route('alertas')}
  ${route('alertasDash', ' sw-login__route--dash')}
  <circle class="sw-login__warn" cx="${C.h1v1[0]}" cy="${C.h1v1[1]}" r="22"/><text x="${C.h1v1[0]}" y="${C.h1v1[1] + 9}" text-anchor="middle" class="sw-login__warntxt">!</text>
  <g class="sw-login__list"><rect x="330" y="400" width="270" height="62" rx="12"/><rect x="330" y="474" width="270" height="62" rx="12"/><rect x="330" y="548" width="270" height="62" rx="12"/></g>
  <circle class="sw-login__warn" cx="358" cy="431" r="8"/><circle class="sw-login__truck" cx="358" cy="505" r="8"/><circle class="sw-login__dot-b" cx="358" cy="579" r="8"/>
  <rect x="380" y="424" width="150" height="10" rx="5" class="sw-login__line"/><rect x="380" y="498" width="120" height="10" rx="5" class="sw-login__line"/><rect x="380" y="572" width="170" height="10" rx="5" class="sw-login__line"/>
</svg>`;

// Impacto y ahorro: barras por semana y tendencia.
const IMPACT = `${SVG_OPEN}
  <g class="sw-login__list"><rect x="70" y="120" width="500" height="380" rx="20"/></g>
  <g class="sw-login__axis"><path d="M110 460 H530"/><path d="M110 400 H530"/><path d="M110 340 H530"/><path d="M110 280 H530"/></g>
  <rect class="sw-login__bar" x="130" y="380" width="46" height="80" rx="6"/><rect class="sw-login__bar" x="210" y="340" width="46" height="120" rx="6"/><rect class="sw-login__bar" x="290" y="300" width="46" height="160" rx="6"/><rect class="sw-login__bar" x="370" y="270" width="46" height="190" rx="6"/><rect class="sw-login__bar sw-login__bar--b" x="450" y="220" width="46" height="240" rx="6"/>
  <polyline class="sw-login__route sw-login__route--b" points="153,350 233,318 313,270 393,236 473,190"/>
</svg>`;

// Portal ciudadano: el camión se acerca por la calle y el calendario muestra cuándo pasa.
const truckC = onH(H0, 470);
const CITIZEN = `${SVG_OPEN}${STREETS}
  ${route('ciudadania')}
  ${route('ciudadaniaDash', ' sw-login__route--dash')}
  <circle class="sw-login__truck" cx="${truckC[0]}" cy="${truckC[1]}" r="10"/>
  <g class="sw-login__list"><rect x="110" y="250" width="420" height="300" rx="20"/></g>
  <g class="sw-login__cells"><rect x="140" y="320" width="48" height="40" rx="8"/><rect x="204" y="320" width="48" height="40" rx="8"/><rect x="268" y="320" width="48" height="40" rx="8" class="sw-login__cell-on"/><rect x="332" y="320" width="48" height="40" rx="8"/><rect x="396" y="320" width="48" height="40" rx="8"/><rect x="460" y="320" width="48" height="40" rx="8"/><rect x="140" y="376" width="48" height="40" rx="8"/><rect x="204" y="376" width="48" height="40" rx="8"/><rect x="268" y="376" width="48" height="40" rx="8"/><rect x="332" y="376" width="48" height="40" rx="8" class="sw-login__cell-on"/><rect x="396" y="376" width="48" height="40" rx="8"/><rect x="460" y="376" width="48" height="40" rx="8"/><rect x="140" y="432" width="48" height="40" rx="8"/><rect x="204" y="432" width="48" height="40" rx="8"/><rect x="268" y="432" width="48" height="40" rx="8"/><rect x="332" y="432" width="48" height="40" rx="8"/><rect x="396" y="432" width="48" height="40" rx="8" class="sw-login__cell-on"/><rect x="460" y="432" width="48" height="40" rx="8"/></g>
  <rect x="140" y="278" width="150" height="12" rx="6" class="sw-login__line"/>
</svg>`;

// Funciones que muestra el carrusel del acceso. Solo lo que SmartWaste ya hace hoy.
export const LOGIN_SLIDES = [
  { id: 'mapa', title: 'Cada camión, cada ruta, en un solo mapa.', text: 'Ve tu flota en vivo, con su estado y su recorrido.', svg: MAP },
  { id: 'rutas', title: 'Rutas con paradas claras.', text: 'Planifica los recorridos por sector, con horario y repetición semanal.', svg: ROUTES },
  { id: 'conductor', title: 'La app del conductor.', text: 'Cada chofer ve su ruta y su siguiente parada desde el celular.', svg: DRIVER },
  { id: 'alertas', title: 'Alertas e incidencias.', text: 'Detecta camiones detenidos o sin señal y atiende los reportes a tiempo.', svg: ALERTS },
  { id: 'impacto', title: 'Impacto y ahorro.', text: 'Reportes de combustible, kilómetros y ahorro para tu ayuntamiento.', svg: IMPACT },
  { id: 'ciudadania', title: 'Portal para tus ciudadanos.', text: 'Tus vecinos ven dónde va el camión y cuándo pasa por su sector.', svg: CITIZEN },
];

// Índice siguiente/anterior, con vuelta al otro extremo.
export function nextSlideIndex(current, count, step = 1) {
  if (!(count > 0)) return 0;
  return (((current + step) % count) + count) % count;
}

function renderCarousel() {
  const slides = LOGIN_SLIDES.map((sl, i) => `<figure class="sw-login__slide" data-login-slide="${i}"${i === 0 ? ' data-active' : ''} aria-hidden="${i === 0 ? 'false' : 'true'}">${sl.svg}
      <figcaption class="sw-login__tagline"><p>${e(sl.title)}</p><small>${e(sl.text)}</small></figcaption></figure>`).join('');
  const dots = LOGIN_SLIDES.map((sl, i) => `<button type="button" class="sw-login__dot" data-login-go="${i}" aria-label="${e(sl.title)}"${i === 0 ? ' aria-current="true"' : ''}></button>`).join('');
  return `<div class="sw-login__slides" data-login-carousel aria-roledescription="carrusel" aria-label="Funciones de SmartWaste">${slides}</div>
      <div class="sw-login__dots">${dots}</div>`;
}

// Activa el carrusel: avanza solo cada `intervalMs` y se detiene al pasar el cursor o enfocar un punto.
// Con "reducir movimiento" no avanza solo. Se apaga cuando el acceso ya no está en pantalla.
export function initLoginCarousel(root, { intervalMs = 6000, reducedMotion = false, setIntervalFn = setInterval, clearIntervalFn = clearInterval } = {}) {
  const slides = [...(root?.querySelectorAll?.('[data-login-slide]') ?? [])];
  const dots = [...(root?.querySelectorAll?.('[data-login-go]') ?? [])];
  if (slides.length < 2) return { stop() {}, go() {} };
  let current = 0; let timer = null; let paused = false;
  const show = (index) => {
    current = nextSlideIndex(index, slides.length, 0);
    slides.forEach((sl, i) => { if (i === current) sl.setAttribute('data-active', ''); else sl.removeAttribute('data-active'); sl.setAttribute('aria-hidden', i === current ? 'false' : 'true'); });
    dots.forEach((d, i) => { if (i === current) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
  };
  const stop = () => { if (timer !== null) { clearIntervalFn(timer); timer = null; } };
  const start = () => {
    if (reducedMotion || timer !== null) return;
    timer = setIntervalFn(() => { if (root.isConnected === false) { stop(); return; } if (!paused) show(nextSlideIndex(current, slides.length)); }, intervalMs);
  };
  dots.forEach((d, i) => d.addEventListener('click', () => show(i)));
  for (const el of [root.querySelector('[data-login-carousel]'), ...dots]) {
    el?.addEventListener('mouseenter', () => { paused = true; });
    el?.addEventListener('mouseleave', () => { paused = false; });
    el?.addEventListener('focusin', () => { paused = true; });
    el?.addEventListener('focusout', () => { paused = false; });
  }
  start();
  return { stop, go: show };
}

export function renderStaffLogin({ demo = false, googleEnabled = false, errorMessage = '' } = {}) {
  const sub = demo ? 'Gestión de residuos para tu ayuntamiento. Datos de ejemplo.' : 'Gestión de residuos para tu ayuntamiento.';
  const google = googleEnabled
    ? `<button type="button" class="sw-login__google" data-staff-google>${G_LOGO}<span>Continuar con Google</span></button><p class="sw-login__or"><span>o con tu correo</span></p>`
    : '';
  const note = googleEnabled ? '<p class="sw-login__note">Con Google no guardamos tu contraseña. Solo recibimos tu nombre y tu correo.</p>' : '';
  return `<section class="sw-login" aria-label="Acceso a SmartWaste">
    <div class="sw-login__side">${renderCarousel()}
      <div class="sw-login__brand"><span class="sw-login__logo" aria-hidden="true">SW</span><span>SmartWaste</span></div>
      <p class="sw-login__lead">${e(sub)}</p>
    </div>
    <div class="sw-login__panel">
      <div class="sw-login__card">
        <div class="sw-login__brand sw-login__brand--mobile"><span class="sw-login__logo" aria-hidden="true">SW</span><span>SmartWaste</span></div>
        ${demo ? '<p class="demo sw-login__demo">Datos demo · no producción</p>' : ''}
        <h1>Bienvenido de nuevo</h1>
        <p class="sw-login__sub">Entra para ver tus rutas y camiones.</p>
        ${google}
        <form id="authForm" class="sw-login__form" novalidate>
          <label for="authEmail">Correo</label>
          <input id="authEmail" name="email" type="email" autocomplete="username" placeholder="nombre@ejemplo.do" required>
          <label for="authPassword">Contraseña</label>
          <input id="authPassword" name="password" type="password" autocomplete="current-password" placeholder="Mínimo 8 caracteres" required>
          <button type="button" class="sw-login__link" data-staff-forgot>¿Olvidaste tu contraseña?</button>
          <p id="authError" class="sw-login__error" role="alert">${e(errorMessage)}</p>
          <button type="submit" class="sw-login__cta">Entrar</button>
        </form>
        ${note}
        <p class="sw-login__foot">Si ya eres parte de un ayuntamiento, pídele a tu administrador que te cree la cuenta.</p>
        <p class="sw-login__foot">¿Tu ayuntamiento aún no usa SmartWaste? <a href="/solicitar-acceso">Solicitar acceso</a></p>
      </div>
    </div>
  </section>`;
}
