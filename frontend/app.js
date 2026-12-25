import { demoNotice as rawDemoNotice, simulationNotice as rawSimulationNotice, pilotMunicipality, trucks, routes, sectors, drivers, incidents, notifications, municipalities, routeFlow, routePaths, stateLabels } from '../shared/demo-data.js';
import { operationsAdapter, resolveOperationsAdapter } from '../shared/operations-adapter.js';
import { DeviceSimulator, createDemoPositionHistory, createTelemetryIngestionAdapter } from '../shared/telemetry-simulator.js';
import { validateEvidenceFile } from '../shared/channel-contracts.js';
import { renderCitizenLiveDemo, renderLiveMarker, LIVE_ICONS } from './components/live-map.js';
import { mountLiveMap, createLiveFetchers } from './en-vivo.js';
import { createLiveControls } from './live-controls.js';
import { normalizeLiveFleet, describeVehicleStatus } from '../shared/live-fleet.js';
import { createDemoFolio, findSectorService, findIncidentStatus, submitCitizenReport, fetchRealSectors } from '../shared/citizen-portal.js';
import { generateRouteStopPoints, deriveStopStatus, haversineMeters, splitIntoTrips } from '../shared/route-engine.js';
import { fetchRoadRoute } from '../shared/osrm-routing.js';
import { fetchBuildingCount, estimateCollectionMinutes } from '../shared/overpass-buildings.js';
import { optimizeWaypointOrder } from '../shared/route-optimizer.js';
import { positionFromGeolocationEvent, shouldSendPosition } from '../shared/browser-geolocation.js';
import { isAccuracyAcceptable, shouldSendPhonePing, buildPhoneGpsPing } from '../shared/phone-gps.js';
import { suggestReoptimizedOrder } from '../shared/route-reoptimizer.js';
import { summarizeRouteRunsByRoute, summarizeRouteRunsByDriver, summarizeRouteRunsByVehicle, summarizeRouteRunsForMunicipality } from '../shared/route-run-stats.js';
import { calculateEnvironmentalImpact, countCompletedStops } from '../shared/environmental-impact.js';
import { routeReadinessStage, ROUTE_READINESS_LABELS } from '../shared/route-readiness.js';
import { IMPACT_DEMO_NOTICE, IMPACT_SCENARIO_NOTICE, defaultImpactAssumptions, metricReadiness, calculateImpactMetrics } from '../shared/impact-center.js';
import { COST_PARAMETER_KEYS, validateCostParameters, fetchCostParameters, saveCostParameters, createDemoCostParametersStore } from '../shared/cost-parameters.js';
import { aggregateRouteSavings } from '../shared/route-savings.js';
import { buildRealImpact } from '../shared/impact-real.js';
import { litersToGallons, kmPerLiterToKmPerGallon, kmPerGallonToKmPerLiter, pricePerLiterToPerGallon, pricePerGallonToPerLiter } from '../shared/fuel-units.js';
import { renderImpactReal } from './components/impact-real-screen.js';
import { fetchLicense, fetchAllLicenses, countVehicles, addTrucks, saveLicenseTerms, createLicense, registerPayment, setSuspended, markEventBilled } from '../shared/license-data.js';
import { licenseErrorMessage, validateTruckRequest, quoteText } from '../shared/license.js';
import { buildLicenseCardView, buildMasterLicenseView } from '../shared/license-view.js';
import { renderLicenseCard, renderMasterLicense, renderLicenseBanner } from './components/license-screens.js';
import { normalizeProfile, validateProfile, isProfileConfigured, displayName, fetchMunicipalityProfile, saveMunicipalityProfile, createDemoProfileStore, MAX_SIGNERS } from '../shared/municipality-profile.js';
import { resizeLogoFile, browserLogoDeps } from '../shared/logo-resize.js';
import { renderProfileForm } from './components/municipality-profile-screen.js';
import { buildChecklist } from '../shared/onboarding-checklist.js';
import { renderChecklist } from './components/onboarding-checklist-screen.js';
import { createMunicipalityAccount, credentialsMessage } from '../shared/municipality-onboarding.js';
import { renderNewMunicipality } from './components/municipality-onboarding-screen.js';
import { fetchSignupRequests, reviewSignupRequest } from '../shared/municipality-signup.js';
import { ONBOARDING_STEPS, currentOnboardingStep, validateOnboardingProfile, validateOnboardingCosts, friendlySaveError } from '../shared/onboarding-wizard.js';
import { renderOnboardingWizard } from './components/onboarding-wizard-screen.js';
import { driverAppLink, driverInviteMessage, whatsappInviteUrl } from '../shared/driver-app-invite.js';
import { renderSignupRequests } from './components/signup-screens.js';
import { renderMetricsReport, renderImpactReport } from '../shared/report-html.js';
import { printReport } from './report-print.js';
import { initAuthGate, readSupabaseConfig, getAuthClient, isDriverApp } from './auth-gate.js';
import { mountDriverApp } from './driver-app.js';
import { fetchInspectionSettings, saveInspectionSettings, fetchVehicleInspectionState, submitInspection } from '../shared/inspection-data.js';
import { normalizeInspectionSettings } from '../shared/inspection.js';
import { fetchDefectsBoard, setDefectStatus, summarizeDefects } from '../shared/vehicle-defects.js';
import { renderDefectsPanel } from './components/defects-screens.js';
import { fetchWasteReports, setWasteReportStatus, summarizeReports, projectPins, ageText } from '../shared/waste-reports.js';
import { fetchSaibotIntegration, generateSaibotKey, saveSaibotSettings, ingestEndpoint } from '../shared/saibot-integration.js';
import { renderWasteBoard, renderSaibotIntegration } from './components/waste-screens.js';
import { liveMapUrl, fetchMunicipalityPublicInfo } from '../shared/public-links.js';
import { DISPOSAL_UI, normalizeWasteSettings, isEnabled as wasteDisposalEnabled, summarizeDisposals, fetchWasteSettings, saveWasteSettings, fetchDisposalBoard, fetchDisposalHistory, fetchRunsByIds, saveDisposalSite, recordDisposal, voidDisposal } from '../shared/waste-disposal.js';
import { renderDisposalSettings, renderDisposalBoard } from './components/disposal-screens.js';
import { buildWasteTotals, buildToDate, summarizeWasteRange, scopeDisposals, GRANULARITIES as WASTE_GRANULARITIES, GRANULARITY_LABEL as WASTE_GRANULARITY_LABEL } from '../shared/waste-totals.js';
import { renderWasteTotals } from './components/waste-totals-screen.js';
import { formatKg as formatDisposalKg } from '../shared/waste-disposal.js';
import { createDriverTelemetrySession, createPersistentTelemetryQueue, flushInBatches } from '../shared/driver-app-telemetry.js';
import { createOfflineAssignmentAdapter } from '../shared/driver-offline-net.js';
import { parseFuelGallons, buildFuelEntry } from '../shared/fuel-entry.js';
import { connectionStatusText } from '../shared/driver-app-status.js';
import { createDriverBackgroundBridge, getOrCreateDriverDeviceId } from '../shared/driver-app-background.js';
import { demoOnly, isDemoUi } from './ui-mode.js';
import { mountShell } from './shell.js';
import { renderFleetList, mapTruckStatus } from './components/fleet-panel.js';
import { readMapLabels, saveMapLabels, applyMapLabels } from './map-prefs.js';
import { renderKpiBar, renderLiveChip } from './components/kpi-bar.js';
import { computeOpsKpis } from '../shared/ops-kpis.js';
import { FILTERS, buildRouteRows, filterRows, countByFilter, headerText } from '../shared/route-list.js';
import { addPoint, movePoint, undoPoint, clearPoints, validateDraft, previewDraft } from '../shared/route-draft.js';
import { buildRouteHistory } from '../shared/route-history.js';
import { canEditGeometry, initialEditValues, diffEdit, validateEdit, routeUpdatePayload } from '../shared/route-edit.js';
import { DAY_CHIPS, normalizeDays, normalizeStartTime, formatDays, formatTimeOfDay } from '../shared/route-schedule.js';
import { buildVehicleRows, buildDriverRows, fleetHeader, validateVehicleForm, validateDriverForm, validateFuelConfig } from '../shared/fleet-list.js';
import { buildMetricsView, formatNumber, formatKm, formatDuration } from '../shared/metrics-view.js';
import { buildWeeklySummary } from '../shared/weekly-summary.js';
import { createUpdateChecker } from '../shared/app-update.js';
import { renderHomeWeekly } from './components/summary-screens.js';
import { renderMetricsPage } from './components/metrics-screens.js';
import { renderFleetTabs, renderVehiclesTable, renderDriversTable, renderVehicleForm, renderDriverForm } from './components/fleet-screens.js';
import { renderRoutesTable, renderFilterChips, renderDayChips, renderHistory, renderDraftPreview } from './components/routes-screens.js';
// SW-082: en despliegues con hideDemo no se muestran avisos de demo/simulación.
const demoNotice = demoOnly(rawDemoNotice, readSupabaseConfig());
const simulationNotice = demoOnly(rawSimulationNotice, readSupabaseConfig());
const demoPrefix = demoNotice ? `${demoNotice} · ` : '';
// SW-112: despliegue real. Sin datos ni textos de demostración en pantalla.
const HIDE_DEMO = Boolean(readSupabaseConfig()?.hideDemo);
const simulationPrefix = simulationNotice ? `${simulationNotice} · ` : '';

const $ = (selector) => document.querySelector(selector);
const app = $('#app');
// SW-055: a recurring source of confusion this whole project — actions that DO work (completar
// ruta, asignar vehículo/chofer, iniciar recorrido) only ever showed their result as a silent
// re-render somewhere in the page, so it repeatedly looked like "nothing happened" even when it
// had. One small reusable toast instead of scattering ad-hoc status text everywhere: a fixed banner
// at the top of the viewport, auto-dismissed, reused by every mutating action below rather than
// each inventing its own feedback (or none at all). `type` picks the color (success/error); a
// second call while one is still showing replaces it rather than stacking multiple banners.
let toastTimer = null;
function showToast(message, { type = 'success' } = {}) {
  clearTimeout(toastTimer);
  let toast = document.getElementById('appToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'appToast';
    document.body.append(toast);
  }
  toast.className = `app-toast app-toast-${type} visible`;
  toast.textContent = message;
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3200);
}
// SW-044: a real municipality only starts genuinely demo-free the very first time it has zero
// real vehicles/drivers/routes (bootstrapRealBackend()'s "vacío real" branch, further down) — the
// moment any real record exists, later logins go back to showing the 5 bundled demo
// routes/trucks merged alongside real data (by design, rule 5 — never wipe real data). Confirmed
// with the Project Owner during SW-044 staging verification that the demo/real mix was making
// testing hard to follow. This is a deployment-level opt-in (SUPABASE_HIDE_DEMO, read from
// scripts/build-frontend-config.mjs's injected config — never the default, so a plain
// frontend/index.html or a deploy without this env var keeps showing the demo exactly as before,
// same as always), not a change to the demo itself — clears the bundled demo arrays before
// anything downstream (module-init seeding below, the initial render) ever reads them, so a
// deployment with this flag set stays demo-free permanently, regardless of how much real data
// accumulates.
if (readSupabaseConfig()?.hideDemo) { trucks.length = 0; routes.length = 0; drivers.length = 0; incidents.length = 0; sectors.length = 0; notifications.length = 0; municipalities.length = 0; } // SW-112: también sectores, avisos y municipios de la demo
const driverName = (id) => drivers.find((driver) => driver.id === id)?.name ?? 'Sin asignar';
const routeById = (id) => routes.find((route) => route.id === id);
const routeName = (id) => routeById(id)?.name ?? 'Sin ruta asignada';
// SW-044 fix: truck.routeId never got cleared once a route finished, so a vehicle stayed "busy"
// (excluded from every "vehículos disponibles" select) forever after its first route ever —
// blocking real fleet reuse, found while testing the new "Iniciar/Finalizar recorrido" flow with a
// real vehicle in staging. Keeps truck.routeId set for display purposes (routeName(), "Ver ruta
// completa", the map) instead of nulling it out — a truck only counts as available again once its
// current route actually reached a terminal state.
const isTruckAvailable = (truck) => !truck.routeId || ['completed', 'verified'].includes(routeById(truck.routeId)?.status);
const label = (state) => ROUTE_READINESS_LABELS[state] ?? stateLabels[state] ?? state;
const routePosition = (truck) => truck.position ?? routeGeometry(truck.routeId)[truck.positionIndex ?? 0] ?? pilotMunicipality.center;
// SW-044: only returns a value once both timestamps exist (see startRouteManually()/
// completeRouteManually()) — a route completed without ever being started, or a demo route that
// hasn't run through either yet, has no measured duration to show.
const routeMeasuredDurationMinutes = (route) => (route.started_at && route.completed_at)
  ? Math.max(0, Math.round((Date.parse(route.completed_at) - Date.parse(route.started_at)) / 60000))
  : null;
// SW-045: real GPS-derived distance for a completed run (route.real_distance_meters, stamped by
// transitionRouteRun() in shared/operations-adapter.js) — falls back to null (never a fake value)
// when there was no GPS trail to measure, same "medido vs. estimado" bias as duration above.
const routeMeasuredDistanceKm = (route) => route.real_distance_meters != null ? Math.round(route.real_distance_meters / 100) / 10 : null;
// Reuses the same fuel-efficiency assumption already configurable in Impacto y Ahorros ·
// Economía (shared/impact-center.js's defaultImpactAssumptions) rather than inventing a second,
// disconnected one — consumption itself is always an estimate (no fuel is actually measured
// anywhere in this system), whether the distance it's based on is real or estimated.
const estimateFuelLiters = (distanceKm, efficiencyKmPerLiter = defaultImpactAssumptions.fuelEfficiency) =>
  efficiencyKmPerLiter > 0 ? Math.round((distanceKm / efficiencyKmPerLiter) * 10) / 10 : null;
const formatMinutes = (minutes) => {
  if (minutes === null || minutes === undefined) return '—';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}h ${rest}min` : `${rest} min`;
};
let selectedTruckId = null;
let selectedRouteId = null;
// SW-049: browser-local operator preference, read once at module init — never blocks rendering if
// localStorage is unavailable (private browsing, sandboxed iframe), same "never break on a missing
// nice-to-have" bias as the rest of this file.
function readGuidedAssignmentPreference() {
  try { return localStorage.getItem('smartwaste.guidedAssignment') === 'true'; } catch { return false; }
}
function setGuidedAssignmentPreference(enabled) {
  guidedAssignmentEnabled = enabled;
  try { localStorage.setItem('smartwaste.guidedAssignment', enabled ? 'true' : 'false'); } catch { /* private browsing etc. — preference just won't survive reload */ }
}
let guidedAssignmentEnabled = readGuidedAssignmentPreference();
// Roadmap item 4 ("reoptimización dinámica" — suggestion only, docs/TECHNICAL_DEBT_REGISTER.md
// #21): holds the last computed reoptimization suggestion for one route at a time. Cleared when a
// different route is selected (see selectRoute()) so a stale suggestion never bleeds into another
// route's detail panel. Never written back to route_stops/route_paths — display only.
let routeReoptimizationPreview = null;
let selectedIncidentId = null;
// SW-034: `operationsAdapter` (imported above) stays bound to the in-memory demo instance for
// every existing synchronous read (routeGeometry(), drawMapLayers(), drawDriverPositions(), the
// seeding blocks below) — none of that changes. `realAdapter` is only set once Supabase is
// configured AND the signed-in session resolves a municipality_id (see bootstrapRealBackend() near
// the bottom of this file); mutation handlers (createVehicleFromForm/createDriverFromForm/
// finishCreateRoute) mirror their write to it, best-effort, after already doing their existing
// demo-adapter write. This keeps the entire rendering/simulation architecture untouched (rule 5 —
// never break the approved demo) while still persisting real writes when configured.
//
// Deliberately NOT in scope here: hydrating pre-existing real vehicles/drivers/routes into the
// running page. trucksWithRoute/simState/driverSimulators/initialTruckState/initialRouteProgress
// are all derived from trucks/routes exactly once at module load (below); overwriting
// trucks/routes/drivers with fetched data afterward would leave all of those stale and pointing at
// the wrong (demo) objects, which risks the simulation engine itself, not just what's displayed.
// Doing this properly means re-deriving that whole cascade on demand, which is a separate,
// larger refactor — tracked as a follow-up (SW-035), not force-fit into this change.
let realAdapter = null;
let backendMode = 'DEMO_ONLY';
// SW-058: real citizen reports (shared/citizen-portal.js's submitCitizenReport() writes them to
// Supabase already) that Supervisor can act on — see hydrateCitizenReports()/renderSupervisor()
// below. Unrelated to the demo `incidents` array (a separate, always-demo concept).
let realCitizenReports = [];
// SW-060: real sectors for the citizen report form's <select id="incidentSector"> — see
// hydrateRealCitizenSectors() below. Kept separate from the demo `sectors` import (shared/demo-
// data.js), which the "Consulta de recogida" select (#citizenSector) still uses unchanged (out of
// scope for this hito — see docs/OPERATIONAL_STRENGTH_ROADMAP.md's SW-060 section).
let realSectors = [];
// SW-030: cost parameters for the Centro de Impacto y Ahorros — shared/cost-parameters.js persists
// these per municipality_id (municipality_settings.settings.cost_parameters, real backend) or via
// costParametersStore below (demo). impactCostParameters starts as the plain defaults and gets
// overwritten once hydrateCostParameters() resolves (real fetch or demo store read) — every render
// in between just shows the same "estimado" defaults it always did (rule 5: no regression for an
// unconfigured municipality). impactRealData starts with both real-data comparisons "pendiente de
// datos" (null) — hydrateRealComparisonData() only ever populates them from actual route_runs/
// route_stops, never fabricates a placeholder number (rule 6).
let impactCostParameters = { ...defaultImpactAssumptions };
let impactCostParametersConfigured = false;
let impactRealData = { operational: null, routeSavings: null, environmental: null };
const costParametersStore = createDemoCostParametersStore();
// SW-030 (Codex review, PR #88, P1): real municipalities (real uuid `id`, from the `municipalities`
// table) Master Admin lista — see renderMasterMunicipalities()/
// hydrateMasterRealMunicipalities() below. Starts empty; only ever populated by a real fetch, never
// backfilled with the demo municipalities' slugs (those aren't valid municipality_settings.municipality_id
// values).
let masterRealMunicipalities = [];
let masterUsage = {}; // SW-116: consumo por municipio (camiones, rutas, corridas de 30 días)
// Roadmap item 3 ("GPS real"): the signed-in session's context (user_id/municipality_id, from
// initAuthGate()/bootstrapRealBackend() below), kept around so the driver GPS button can resolve
// "my own real vehicle" on demand. driverGpsWatchId is the navigator.geolocation.watchPosition()
// handle while GPS sharing is active, null otherwise.
let driverAuthContext = null;
let driverGpsWatchId = null;
let driverController = null; // SW-098: controlador de la app del conductor (recibe la posición del GPS nativo)
let driverBackgroundBridge = null;
let driverTelemetrySession = null;
let driverOfflineAssignment = null; // SW-095: camión y corrida de la ruta abierta; el GPS los usa si no hay red
let driverOnlineHandler = null;
let driverOfflineHandler = null;
// SW-030: which municipality's cost parameters the current session should read/write — the signed-
// in municipal session's own municipality_id when there is one, else whatever the deployment's
// static config points at (citizen-portal-only sessions), else the bundled demo municipality. Master
// Admin's per-municipality cost-parameter forms (renderMaster()) never call this — they always
// carry their own explicit municipality_id, since mt_superadmin has no single "own" municipality.
// SW-132: con sesión real manda el ayuntamiento de la cuenta; el del despliegue solo sirve a quien no ha iniciado sesión (portal anónimo).
function sessionMunicipalityId() { return driverAuthContext?.municipality_id ?? readSupabaseConfig()?.municipality_id ?? null; }
function currentMunicipalityId() { return driverAuthContext?.municipality_id ?? readSupabaseConfig()?.municipality_id ?? pilotMunicipality.id; }
// SW-062: completion must wait until every in-flight GPS insert has settled; otherwise the final
// sample can land after completeRoute() has already counted points and calculated distance.
const driverGpsPendingWrites = new Set();
// SW-029 fase 1: "Simulado" vs "GPS del teléfono" toggle in the driver's own view — see
// shared/phone-gps.js and docs/SW029_PHONE_GPS_FASE1.md. Independent of driverGpsWatchId/
// backendMode above (that's the dispatcher-facing, Supabase-writing "Compartir mi ubicación real"
// flow); this one works in DEMO_ONLY too, and never touches Supabase in this fase.
let driverGpsMode = 'simulado';
let phoneGpsWatchId = null;
let lastPhonePingAt = 0;
let phoneWakeLock = null;
// Vehicles currently in "GPS del teléfono" mode — tickDriverTelemetry() (below) skips advancing
// their DeviceSimulator while active, so simulated and real points never mix in the same trail.
const phoneGpsActiveVehicleIds = new Set();
// Onboarding en vacío (pedido del Project Owner): un municipio real recién conectado a Supabase, sin
// ningún vehículo/chofer/ruta real todavía, no debería ver los 5 datos demo como si fueran
// operación real — bootstrapRealBackend() (más abajo) detecta ese caso, vacía los arrays demo, y
// muestra este wizard de 2 pasos (vehículo, chofer) antes de entregar el control al flujo normal de
// "Crear ruta" ya existente para el tercer paso (la primera ruta real).
let needsOnboarding = false;
let onboardingVehicle = null;
let onboardingDriver = null;
// SW-036: the dispatcher-facing map's real-GPS overlay. realPositions is keyed by truck.real_id
// (vehicle_positions.vehicle_id is the Supabase-generated uuid, same key already used everywhere
// else a truck's real row needs matching — see hydrateVehiclesAndDrivers()/assignTruckToRoute()).
// opsGpsPollTimer follows the exact startDriverPolling()/stopDriverPolling() pair below.
let realPositions = {};
let opsGpsPollTimer = null;
let map;
let mapReady = false;
let routeLayers = [];
let truckMarkers = [];
let incidentMarkers = [];
// SW-043: which route's bounds the map last fitBounds()-ed to — lets drawMapLayers() tell "just
// focused this route, fit its full bounds" apart from "still focused on it, just follow the truck".
let mapFocusRouteId = null;
let simulationTimer = null;
let simulationSpeed = 1;
// Seeded per page load (not a fixed 1) so two concurrent demo sessions don't both hand out
// SW-FOLIO-3001 first — this has no backing store, so a random per-session start is the only way
// to keep the same low collision odds the previous Math.random()-per-submission version had
// (Codex review on PR #23).
let citizenFolioSequence = Math.floor(Math.random() * 5000) + 1;
const initialTruckState = Object.fromEntries(trucks.map((truck) => [truck.id, { index: truck.positionIndex ?? 0, progress: truck.progress, updatedAt: truck.updatedAt, sector: truck.sector }]));
// route.progress (not truck.progress) drives renderRouteDetail()'s % and drawMapLayers()'s solid/
// dashed split point — captured here so resetSimulation() can restore it once the tick loop below
// starts advancing it alongside its assigned truck.
const initialRouteProgress = Object.fromEntries(routes.map((route) => [route.id, route.progress]));
const simState = Object.fromEntries(trucks.map((truck) => [truck.id, { index: truck.positionIndex ?? 0, progress: truck.progress }]));

// Driver mobile view (vista móvil conductor): DeviceSimulator feeds a demo, in-memory stand-in for
// vehicle_positions (createDemoPositionHistory, shared/telemetry-simulator.js) — same shape/columns
// a real Supabase-backed history would have, just not persisted. Generation runs independently of
// whether the view is visible (mirrors trucks always reporting telemetry); the view itself only
// polls (Realtime is unresolved — docs/TECHNICAL_DEBT_REGISTER.md item #14) and only while visible.
const trucksWithRoute = trucks.filter((truck) => truck.routeId);
const positionHistory = createDemoPositionHistory();
const driverSimulators = Object.fromEntries(trucksWithRoute.map((truck) => {
  // getPath is called lazily (only once emit()/start() actually runs, well after the route_paths
  // seeding block below completes) — see shared/telemetry-simulator.js's DeviceSimulator for why
  // this replaces the old routePaths[routeId] runtime-mutation coupling (item 16).
  const simulator = new DeviceSimulator(truck.id, { getPath: () => routeGeometry(truck.routeId) });
  simulator.index = truck.positionIndex ?? 0; // start the trail aligned with the truck's current demo progress
  return [truck.id, simulator];
}));
// SW-044: trucks[0] used to be safe to assume (the 5 bundled demo trucks always existed at module
// init) — with SUPABASE_HIDE_DEMO=true (or a real municipality genuinely starting empty), trucks
// can now be [] at this exact point, and trucks[0].id threw synchronously, killing the whole
// module's evaluation before anything downstream (the click listeners, the initial render) ever
// ran — same failure shape as the earlier esm.sh/missing-shared/ bugs (SW-040): no login, no
// buttons, nothing but the static topbar, no visible error.
let driverVehicleId = trucksWithRoute[0]?.id ?? trucks[0]?.id ?? null;
let driverMap;
let driverMapReady = false;
let driverPlannedLayer = null;
let driverTrailLayer = null;
let driverCurrentMarker = null;
let driverPollTimer = null;
let driverStopsLayer = null;
// SW-029 fase 1: accuracy circle around the current point, only drawn in "GPS del teléfono" mode
// (simulated points have no meaningful accuracy to show).
let driverAccuracyLayer = null;
const DRIVER_POLL_INTERVAL_MS = 7000; // dentro del rango pedido de 5-10s
// SW-036: mismo orden de magnitud que DRIVER_POLL_INTERVAL_MS — Realtime queda descartado por no
// determinístico (ver docs/TECHNICAL_DEBT_REGISTER.md #14), así que el mapa del despachador también
// resuelve GPS real vía polling. REAL_GPS_FRESHNESS_MS es la ventana de frescura contra
// vehicle_positions.captured_at: sin esto, una posición real vieja (chofer cerró el navegador,
// perdió señal, nunca tocó "Detener GPS real") se mostraría como vigente para siempre — no hay
// ningún campo de estado "sigo compartiendo" persistido, por diseño (ver
// docs/NEXT_MILESTONE_RECOMMENDATION_SW036.md).
const OPS_GPS_POLL_INTERVAL_MS = 8000;
const REAL_GPS_FRESHNESS_MS = 30000;

// SW-027: "Crear ruta" — free-click drawing on its own Leaflet map (no street snapping/routing, no
// new mapping library). drawnRoutePoints is [[lat,lng], ...] in click order, same shape routePaths
// entries already have, so it can go straight into generateRouteStopPoints()/routePaths[id] once
// finished.
let drawnRoutePoints = [];
let fleetTab = 'camiones'; // SW-087: pestaña activa de Flotilla
let fleetSelectedVehicleId = null; // SW-090: camión abierto en el panel "Editar camión"
let rutasFocusId = null;
let routeFilter = 'todas'; // SW-086: filtro de la tabla de Rutas
let createRouteSaving = false;
let editingRouteId = null; let editingBefore = null; let createRouteLocked = false; // SW-086b: modo editar de la pantalla Nueva ruta
let draftDays = []; // SW-086: días marcados en la ruta nueva (vacío = todos los días)
let createRouteMap;
let createRouteMapReady = false;
let createRoutePolyline = null;
let createRouteMarkers = [];

// SW-026: generate + persist synthetic collection points (shared/route-engine.js) for every demo
// route with a routePath geometry, through the same in-memory operationsAdapter other writes here
// already go through. Guarded so re-running this module doesn't duplicate points against the same
// route_id. count:route.stops keeps the generated total consistent with the same number demo-
// data.js/the route list already display elsewhere (Codex review on PR #26 — a fixed meter spacing
// produced a different total per route). SW-027's "Crear ruta" UI (renderCreateRoute()/
// finishCreateRoute() below) calls the exact same generateRouteStopPoints()/saveRouteStops() for
// routes drawn at runtime, not a separate implementation.
routes.filter((route) => routePaths[route.id]).forEach((route) => {
  if (operationsAdapter.listRouteStops(route.id).length > 0) return;
  operationsAdapter.saveRouteStops(route.id, generateRouteStopPoints(route.id, { count: route.stops }));
});

// SW-033: route geometry used to only live in the in-memory routePaths dictionary (shared/
// demo-data.js), read directly by every consumer below and mutated at runtime by
// finishCreateRoute() for hand-drawn routes (docs/TECHNICAL_DEBT_REGISTER.md item 16) — that only
// works because everything runs in the same in-memory demo adapter; a real Supabase session
// wouldn't see a mutation to a plain JS dictionary from another session at all. Seeding it into the
// adapter here (same pattern as the route_stops seeding right above) means every consumer can read
// through operationsAdapter.listPathPoints() instead, same as route_stops already does.
routes.filter((route) => routePaths[route.id]).forEach((route) => {
  if (operationsAdapter.listPathPoints(route.id).length > 0) return;
  operationsAdapter.savePathPoints(route.id, routePaths[route.id].map(([latitude, longitude], index) => ({ sequence: index + 1, latitude, longitude })));
});
// [lat,lng] pairs sorted by sequence — the shape every consumer below expects, mirroring what
// routePaths[id] used to provide directly.
function routeGeometry(routeId) { return operationsAdapter.listPathPoints(routeId).map((point) => [point.latitude, point.longitude]); }

// SW-026 fix (Codex review on PR #26): a truck that starts partway through its route — or is
// already 'completed', like the demo's truck-04 — otherwise has no recorded history for the
// waypoints it already passed before this page loaded, so every stop before truck.positionIndex
// would show pendiente forever. Backfill the path prefix as historical trail, timestamped strictly
// before the "live" telemetry below, so deriveStopStatus() sees it as already-covered ground.
trucksWithRoute.forEach((truck) => {
  const path = routeGeometry(truck.routeId);
  const upToIndex = Math.min(truck.positionIndex ?? 0, path.length - 1);
  const backfillStart = Date.now() - (upToIndex + 1) * 1000;
  for (let i = 0; i <= upToIndex; i += 1) {
    const [latitude, longitude] = path[i];
    positionHistory.record({ vehicle_id: truck.id, latitude, longitude, captured_at: new Date(backfillStart + i * 1000).toISOString() });
  }
});

Object.values(driverSimulators).forEach((simulator) => positionHistory.record(simulator.start()));
function tickDriverTelemetry() {
  Object.entries(driverSimulators).forEach(([truckId, simulator]) => {
    const truck = trucks.find((item) => item.id === truckId);
    // Only 'active'/'delayed' trucks are actually moving — 'stopped' has speedKmh 0 by definition
    // (shared/demo-data.js), and 'offline'/'completed' aren't reporting either; advancing the
    // simulator for any of those would move a marker that's supposed to be stationary.
    if (!truck || (truck.state !== 'active' && truck.state !== 'delayed')) return;
    // SW-029 fase 1: this vehicle's own driver switched to "GPS del teléfono" — startPhoneGps()
    // records real pings into positionHistory directly; advancing the simulator too would mix
    // fake and real points into the same trail.
    if (phoneGpsActiveVehicleIds.has(truckId)) return;
    const path = routeGeometry(truck.routeId);
    // emit() reads path[index % path.length] then increments index, so index === path.length is the
    // first tick that would wrap back to the route's first point. Stop there — this still records
    // the true final point (index === path.length - 1) before capping, instead of stopping one
    // point short of the route's actual end.
    if (simulator.index >= path.length) return;
    positionHistory.record(simulator.emit());
  });
}
setInterval(tickDriverTelemetry, 4000);

// SW-058 (Codex review, PR #75, P1): citizen_reports.type/description are filled by anonymous
// citizens (submitCitizenReport(), shared/citizen-portal.js) with no RLS constraint on their
// content beyond a length check on description — interpolating them into innerHTML unescaped lets
// a report body carrying e.g. <img src=x onerror=...> execute in a supervisor's browser.
function escapeHtml(value) { return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function progress(value) { return `<div class="progress" aria-label="${value}% completado"><i style="width:${value}%"></i></div>`; }
function pill(state) { return `<span class="pill ${state}">${label(state)}</span>`; }
function routeStatus(route) { return route.status === 'completed' || route.status === 'verified' ? 'completed' : route.status; }
// Pedido del Project Owner: el marcador del mapa se veía como un círculo genérico (el estado
// 'completed' incluso lo fuerza a serlo vía CSS, .truck-icon.completed{border-radius:999px}), no
// reconocible como un vehículo. Reemplaza el símbolo unicode por una silueta de camión inline
// (sin depender de ningún CDN/ícono externo — misma lección de esm.sh de SW-040) mientras
// conserva el color/forma del contenedor por estado que ya codifica el estado del vehículo, así
// que sigue siendo igual de rápido de distinguir "detenido" vs "activo" de un vistazo.
const TRUCK_SILHOUETTE_SVG = `<svg viewBox="0 0 32 20" width="24" height="15" fill="none" aria-hidden="true"><rect x="1" y="3" width="18" height="11" rx="1.5" fill="currentColor"/><path d="M19 7h6l4 5v2H19V7z" fill="currentColor"/><rect x="21" y="8.5" width="4" height="3.2" fill="#fff" opacity=".85"/><circle cx="8" cy="16" r="2.6" fill="#1f2937"/><circle cx="24" cy="16" r="2.6" fill="#1f2937"/></svg>`;
function truckIcon(truck, isRealGps = false) {
  // SW-036: distinción visual obligatoria entre posición real y simulada (regla 6/7 de CLAUDE.md) —
  // sin esto, un camión con GPS real activo se ve idéntico a uno puramente simulado.
  const badge = isRealGps ? '<i class="gps-real-badge" title="Posición GPS real">●</i>' : '';
  return `<span class="truck-icon ${truck.state}" title="${label(truck.state)}">${badge}${TRUCK_SILHOUETTE_SVG}<small>${truck.unit.replace('SW-LS-', '')}</small></span>`;
}
// Fase 2 UX (auditoría SW-020): la app no tenía pantalla de aterrizaje — se llegaba directo a
// "Mapa" sin ningún resumen de qué necesita atención. Esta sección agrega esa vista, reutilizando
// los mismos filtros que ya usan renderMap()/renderSupervisor() (no se inventa ningún estado
// nuevo), y cada tarjeta es un link real a la sección correspondiente en vez de solo mostrar el
// número — mismo patrón del link "Municipal · Flota y personal" de la Fase 1.
// SW-093: resumen semanal compacto en Inicio, junto a los datos de rutas. Usa los mismos datos que
// Operaciones · Métricas (metrics.data); mientras llegan, dice que está cargando.
function homeWeeklyHtml() {
  if (!metrics.data) return '<section class="sw-summary sw-summary--home"><h3>Esta semana</h3><p class="demo">Cargando el resumen de la semana…</p></section>';
  const weekly = buildWeeklySummary(metrics.data);
  return renderHomeWeekly({ weekly: weekly.isEmpty ? null : weekly });
}
let resumenSemanaAt = 0;
async function refreshResumenSemana() {
  if (metrics.data && Date.now() - resumenSemanaAt < 30000) return; // refreshResumen() corre seguido; no pedir los datos cada vez
  resumenSemanaAt = Date.now();
  const data = await loadMetricsData();
  if (data) metrics.data = data;
  const box = document.getElementById('resumenSemana');
  if (box) box.innerHTML = homeWeeklyHtml();
}
// SW-121: primeros pasos del ayuntamiento nuevo (solo en producción; se marca solo con los datos reales).
function renderOnboardingSteps() {
  if (!HIDE_DEMO) return '';
  return renderChecklist(buildChecklist({ profileConfigured: Boolean(municipalityProfile.officialName), costConfigured: impactCostParametersConfigured, trucks, drivers, routes }));
}
function refreshOnboardingSteps() { const el = document.getElementById('onboardingSteps'); if (el) el.innerHTML = renderOnboardingSteps(); }
function renderSummary() {
  const activeRoutes = routes.filter((route) => route.status === 'in_progress' || route.status === 'delayed');
  const delayedRoutes = routes.filter((route) => route.status === 'delayed');
  const pendingVerification = routes.filter((route) => route.status === 'completed');
  const openIncidents = incidents.filter((incident) => incident.status !== 'Cerrada');
  const outOfServiceTrucks = trucks.filter((truck) => truck.state === 'maintenance' || truck.state === 'offline');
  const summaryCards = [
    { label: 'Rutas activas', value: activeRoutes.length, href: '#operaciones/mapa' },
    { label: 'Rutas retrasadas', value: delayedRoutes.length, href: '#operaciones/mapa', tone: delayedRoutes.length ? 'alert' : '' },
    { label: 'Incidencias abiertas', value: openIncidents.length, href: '#supervisor', tone: openIncidents.length ? 'alert' : '' },
    { label: 'Rutas por verificar', value: pendingVerification.length, href: '#supervisor', tone: pendingVerification.length ? 'attention' : '' },
    { label: 'Vehículos fuera de servicio', value: outOfServiceTrucks.length, href: '#operaciones/flota', scrollTo: 'fleetManagement', tone: outOfServiceTrucks.length ? 'attention' : '' }
  ];
  const defectSummary = defectsBoard.loaded && !defectsBoard.error ? summarizeDefects(defectsBoard.defects) : null;
  if (defectSummary) summaryCards.push({ label: 'Fallas de camiones abiertas', value: defectSummary.open, href: '#operaciones/flota', scrollTo: 'fleetDefects', tone: defectSummary.critical ? 'alert' : defectSummary.open ? 'attention' : '' });
  const cmp = defectSummary ? defectsBoard.compliance : null;
  const wasteOpen = wasteBoard.loaded && !wasteBoard.error ? summarizeReports(wasteBoard.reports).open : null;
  const disp7 = wasteDisposalEnabled(disposalSettings) && disposalUi.loaded && !disposalUi.error ? summarizeDisposals(disposalUi.disposals, { sinceMs: 7 * 86400000 }) : null;
  if (disp7) summaryCards.push({ label: 'Recogido en 7 días', value: disp7.count ? formatDisposalKg(disp7.totalKg) : '—', href: '#operaciones/descargas' });
  if (wasteOpen !== null) summaryCards.push({ label: 'Basura acumulada por atender', value: wasteOpen, href: '#operaciones/basura', tone: wasteOpen ? 'attention' : '' });
  const attentionItems = [
    ...delayedRoutes.map((route) => `<button class="row selectable" data-route="${route.id}"><span>🚨 Ruta retrasada: ${route.name}<br>${route.sectors.join(' · ')}</span>${pill('delayed')}</button>`),
    ...openIncidents.map((incident) => `<button class="row selectable" data-incident="${incident.code}"><span>⚠️ ${incident.type}<br>${incident.sector} · ${incident.priority}</span>${pill('open')}</button>`),
    ...(defectSummary?.critical ? [`<a class="row selectable" href="#operaciones/flota" data-scroll-to="fleetDefects"><span>🛠️ ${defectSummary.critical} falla${defectSummary.critical === 1 ? '' : 's'} crítica${defectSummary.critical === 1 ? '' : 's'} sin cerrar<br>Revisa la bandeja de fallas en Flotilla</span></a>`] : []),
    ...(wasteOpen ? [`<a class="row selectable" href="#operaciones/basura"><span>🗑️ ${wasteOpen} reporte${wasteOpen === 1 ? '' : 's'} de basura acumulada por atender<br>Llegan desde Saibot</span></a>`] : []),
    ...(cmp?.leftWithout?.length ? [`<a class="row selectable" href="#operaciones/flota" data-scroll-to="fleetDefects"><span>📋 Salieron sin chequeo: ${cmp.leftWithout.map(escapeHtmlText).join(', ')}<br>${cmp.checked} de ${cmp.total} camiones con chequeo hoy</span></a>`] : [])
  ];
  return `<section id="resumen" class="section card">
    <p class="eyebrow">${HIDE_DEMO ? 'SmartWaste' : pilotMunicipality.branding.label}</p>
    <h1>Resumen del día</h1>
    ${HIDE_DEMO ? `<div id="onboardingSteps">${renderOnboardingSteps()}</div>` : ''}
    <p class="demo">${HIDE_DEMO ? `${displayName(municipalityProfile, reportMunicipalityName())}, ${pilotMunicipality.country}` : `${demoPrefix}Municipio piloto: ${pilotMunicipality.name}, ${pilotMunicipality.country}`}</p>
    <div class="kpis summary-grid">${summaryCards.map((card) => `<a class="kpi${card.tone ? ` ${card.tone}` : ''}" href="${card.href}"${card.scrollTo ? ` data-scroll-to="${card.scrollTo}"` : ''}><strong>${card.value}</strong><br>${card.label}</a>`).join('')}</div>
    ${attentionItems.length
      ? `<div><h3>Necesita tu atención</h3><div class="list">${attentionItems.join('')}</div></div>`
      : '<p class="demo">Sin rutas retrasadas ni incidencias abiertas — todo en orden.</p>'}
    <div id="resumenSemana">${homeWeeklyHtml()}</div>
  </section>`;
}

// SW-043: was a truck selector with no wiring at all — selecting one did nothing (dead UI, "no hace
// nada"). Repurposed as a route selector: choosing one calls selectRoute() (frontend/app.js's
// click-a-route-row/click-a-route-polyline path), focusing the map on just that route's trajectory
// and truck — same effect, without needing to touch the map or leave "Operaciones · Mapa" to pick a
// route from the "Rutas" list first. Does not "start" anything: a real route's movement is driven
// entirely by the driver's own GPS, and a demo route's "Iniciar" button already runs the shared
// simulation for every demo truck at once (not scoped per-route) — this control only changes what's
// in view, matching frontend/auth-gate.js and the rest of this file's "never invent state that
// isn't backed by something real" bias.
function routeFocusSelect() {
  if (!routes.length) return '<select id="simVehicle" disabled><option>Sin rutas</option></select>';
  return `<select id="simVehicle"><option value="">Seleccionar ruta a monitorear…</option>${routes.map((route) => `<option value="${route.id}"${route.id === selectedRouteId ? ' selected' : ''}>${route.name}</option>`).join('')}</select>`;
}

// SW-054: only shown when a route is actually selected on the map AND ready to start (same
// truckId/status guard as renderRouteDetail()'s startAction) — reuses the existing
// [data-start-route] handler, no new wiring. Kept in its own function/container (#mapStartAction)
// so markSelection() can refresh it on every route selection change without re-rendering the whole
// map panel (which would tear down and rebuild the Leaflet map).
function mapStartAction() {
  const route = selectedRouteId ? routeById(selectedRouteId) : null;
  if (!route || !route.truckId || route.truckId === 'Sin asignar' || route.status !== 'assigned') return '';
  return `<button type="button" class="btn-primary" data-start-route="${route.id}">Iniciar ruta</button>`;
}
// SW-054: the Project Owner reported this panel felt "saturado" — 8 KPI tiles (operationalKpis(),
// removed) stacked above the map itself, duplicating numbers already on Resumen (renderSummary()),
// before ever reaching the map. Trimmed to just: route selector + start action + the map. Anything
// needing the broader operational KPIs is a click away on Resumen.
// SW-084: centro de control Mando. Mismos elementos e ids de antes (realMap, mapStartAction, #detail,
// data-sim, routeFocusSelect); cambia la composición: mapa a pantalla completa con paneles flotantes
// (flota + detalle, indicadores) y los controles de simulación en un menú que solo existe en modo demo.
function fleetRows() {
  return trucks.map((truck) => ({ id: truck.id, unit: truck.unit, state: truck.state, routeName: truck.routeId ? routeName(truck.routeId) : null, progress: truck.progress, updatedAt: truck.updatedAt }));
}
function controlCenterKpis() {
  let coverageRate = null;
  try { coverageRate = calculateImpactMetrics(currentImpactAssumptions(), {}, impactRealData).coverage.coverageRate; } catch { /* sin dato */ }
  const distanceKm = routes.length ? routes.reduce((total, route) => total + (Number(route.distanceKm) || 0), 0) : null;
  const vehicles = trucks.map((truck) => ({ id: truck.id, status: mapTruckStatus(truck.state).kpi, lastCapturedAt: truck.real_id ? realPositions[truck.real_id]?.capturedAt ?? null : null }));
  return computeOpsKpis({ vehicles, coverageRate, distanceKm, fuelLiters: null });
}
// SW-084: el detalle del camión va justo debajo de su fila en la lista (como en el diseño). Antes de
// volver a dibujar la lista se devuelve al final del panel para que no se borre con ella.
function placeDetail() {
  const detail = $('#detail'); const panel = document.querySelector('.sw-fleet');
  if (!detail || !panel) return;
  const row = selectedTruckId ? document.querySelector(`#swFleetList [data-truck="${selectedTruckId}"]`)?.closest('li') : null;
  if (row) row.appendChild(detail); else panel.appendChild(detail);
}
function refreshControlCenter() {
  const list = $('#swFleetList');
  if (!list) return;
  const panel = document.querySelector('.sw-fleet'); const detail = $('#detail');
  if (panel && detail) panel.appendChild(detail);
  list.innerHTML = renderFleetList({ trucks: fleetRows(), selectedId: selectedTruckId });
  const kpis = controlCenterKpis();
  const bar = $('#swKpis'); if (bar) bar.outerHTML = renderKpiBar(kpis);
  const live = $('#swLive'); if (live) live.outerHTML = renderLiveChip({ freshness: kpis.freshness, demo: isDemoUi(readSupabaseConfig()) });
  placeDetail();
}
function renderMapPanel() {
  const demoUi = isDemoUi(readSupabaseConfig());
  const kpis = controlCenterKpis();
  const sim = demoUi ? `<details class="sw-sim"><summary>Simulación</summary><div class="sim-controls" aria-label="Controles de simulación"><span>${simulationPrefix}fuente desacoplada: ${backendMode}</span><span class="demo">● = posición GPS real · el resto son camiones simulados</span><button class="btn-primary" data-sim="start">Iniciar</button><button data-sim="pause">Pausar</button><button data-sim="reset">Reiniciar</button><button class="btn-ghost" data-sim="speed">${simulationSpeed}×</button></div></details>` : '';
  return `<div class="map-card sw-control">
      <div id="realMap" class="real-map" role="application" aria-label="Mapa OpenStreetMap de Laguna Salada"><div class="map-fallback"><strong>Mapa externo no disponible.</strong><span>Fallback operativo demo: use listas, paneles y coordenadas simuladas.</span></div></div>
      <div class="map-header sw-control__top">
        <div class="sw-control__title"><h1 aria-label="Mapa operativo real de ${pilotMunicipality.name}">${pilotMunicipality.name}</h1></div>${renderLiveChip({ freshness: kpis.freshness, demo: demoUi })}
        <div class="sw-control__actions">${routeFocusSelect()}<span id="mapStartAction">${mapStartAction()}</span><button class="btn-ghost" data-sim="fullscreen">Pantalla completa</button>${sim}</div>
      </div>
      <section class="sw-fleet" aria-label="Flota">
        <div id="swFleetList">${renderFleetList({ trucks: fleetRows(), selectedId: selectedTruckId })}</div>
        <aside class="detail-drawer is-hidden" id="detail" aria-hidden="true"></aside>
      </section>
      ${renderKpiBar(kpis)}
    </div>`;
}

// SW-042 (docs/TECHNICAL_DEBT_REGISTER.md #24): there was no UI to assign a driver to a vehicle at
// all — a real vehicle's driver could only be linked by writing vehicle_assignments directly
// against Supabase (what scripts/seed-local.mjs/seed-remote.mjs do). Only offers drivers of the
// same kind as the truck (real drivers for a real/hydrated truck, demo drivers for a demo one) —
// a demo driver has no backing Supabase profile/auth account to assign to a real vehicle_id.
function driverAssignmentControl(truck) {
  const candidateDrivers = drivers.filter((driver) => Boolean(driver.real_id) === Boolean(truck.real_id) && driver.id !== truck.driverId);
  if (!candidateDrivers.length) return '<p class="demo">No hay choferes disponibles para asignar.</p>';
  return `<div class="controls"><select id="assignDriverSelect">${candidateDrivers.map((driver) => `<option value="${driver.id}">${driver.name}</option>`).join('')}</select><button type="button" class="btn-primary" data-assign-driver="${truck.id}">${truck.driverId ? 'Reasignar chofer' : 'Asignar chofer'}</button></div>`;
}

// SW-112: detalle del camión solo con datos reales (conductor, ruta y estado en vivo). Sin velocidad, carga ni próxima parada inventadas.
function realTruckGrid(truck) {
  const live = liveFleet?.vehicles.find((v) => v.code === truck.unit) ?? null;
  const status = live ? describeVehicleStatus(live, Date.now()) : 'Sin ruta en curso';
  const signal = live && Number.isFinite(live.ageSeconds) ? (live.ageSeconds < 5 ? 'ahora' : live.ageSeconds < 60 ? `hace ${live.ageSeconds} s` : `hace ${Math.floor(live.ageSeconds / 60)} min`) : '—';
  const efficiency = truck.fuel_efficiency_km_per_l ? `${String(Math.round(kmPerLiterToKmPerGallon(truck.fuel_efficiency_km_per_l) * 10) / 10).replace('.', ',')} km/gal` : 'Sin configurar';
  return `<div class="detail-grid"><p><b>Conductor</b><span>${escapeHtml(driverName(truck.driverId))}</span></p><p><b>Matrícula</b><span>${escapeHtml(truck.plate || '—')}</span></p><p><b>Ruta</b><span>${escapeHtml(routeName(truck.routeId))}</span></p><p><b>Estado</b><span>${escapeHtml(status)}</span></p><p><b>Última señal GPS</b><span>${signal}</span></p><p><b>Rendimiento</b><span>${escapeHtml(efficiency)}</span></p></div>`;
}
function renderTruckDetail(truck) {
  const route = routeById(truck.routeId);
  const relatedIncidents = route ? incidents.filter((incident) => route.incidents.includes(incident.code)) : [];
  return `<div class="drawer-head"><p class="eyebrow">Detalle del camión</p><h2>${truck.unit} · ${truck.name}</h2>${pill(truck.state)}</div>
    ${HIDE_DEMO ? realTruckGrid(truck) : `<div class="detail-grid"><p><b>Conductor</b><span>${driverName(truck.driverId)}</span></p><p><b>Matrícula demo</b><span>${truck.plate}</span></p><p><b>Ruta</b><span>${routeName(truck.routeId)}</span></p><p><b>Velocidad demo</b><span>${truck.speedKmh} km/h</span></p><p><b>Última actualización</b><span>${truck.updatedAt}</span></p><p><b>Sector actual</b><span>${truck.sector}</span></p><p><b>Próxima parada</b><span>${truck.nextStop}</span></p><p><b>Nivel de carga demo</b><span>${truck.loadLevel}%</span></p></div>`}
    ${driverAssignmentControl(truck)}
    ${progress(truck.progress)}<p><strong>${truck.progress}%</strong> completado${demoNotice ? ` · ${demoNotice}` : ''}</p>
    <h3>Incidencias</h3>${relatedIncidents.length ? relatedIncidents.map((incident) => `<button class="incident-row" data-incident="${incident.code}">${incident.type} · ${incident.priority}</button>`).join('') : '<p>Sin incidencias demo asociadas.</p>'}
    <div class="actions"><button data-route="${truck.routeId ?? ''}">Ver ruta completa</button>${HIDE_DEMO ? '' : `<button data-history="${truck.id}">Ver historial demo</button>`}</div>`;
}

function renderRouteDetail(route) {
  const relatedIncidents = incidents.filter((incident) => route.incidents.includes(incident.code));
  // Closing the crear->asignar->seguimiento->cerrar loop needed two actions that had no UI
  // anywhere: assigning a vehicle AFTER a route was created without one (only possible at creation
  // time before this, via "Crear ruta"'s own select), and marking a route completed (the simulation
  // tick caps progress at 99 — see startSimulation() — so nothing ever pushed a route into
  // Supervisor's "pendientes de verificación" queue without this).
  const availableTrucks = trucks.filter(isTruckAvailable);
  const assignAction = (!route.truckId || route.truckId === 'Sin asignar')
    ? (availableTrucks.length
      ? `<div class="controls"><select id="assignVehicleSelect">${availableTrucks.map((truck) => `<option value="${truck.id}">${truck.unit}</option>`).join('')}</select><button type="button" class="btn-primary" data-assign-vehicle="${route.id}">Asignar vehículo</button></div>`
      : '<p class="demo">No hay vehículos disponibles para asignar — <a href="#operaciones/flota" data-scroll-to="fleetManagement">registra uno en Operaciones · Flota</a>.</p>')
    : '';
  // SW-048: route.truckId is the assigned truck's *unit label* (a display string, set by
  // assignTruckToRoute()), not its id — the actual truck object (needed for driverId and for a
  // link to its own detail panel) is only reachable via the reverse foreign key truck.routeId,
  // same lookup previewRouteReoptimization() already uses.
  const assignedTruck = trucks.find((truck) => truck.routeId === route.id);
  // A driver is assigned to the TRUCK (assignDriverToTruck()), never to the route directly — before
  // this, this panel showed driverName(route.driverId), a field nothing ever set for a real/created
  // route (only the 5 bundled demo routes happen to have it pre-seeded), so a real route's
  // "Conductor" field silently stayed "Sin asignar" forever even after a driver was assigned.
  // Embedding driverAssignmentControl() (already used in Flota's truck detail) directly here closes
  // the UX gap that made assigning a driver a separate trip to another tab — reuses the exact same
  // function/handler (data-assign-driver, #assignDriverSelect), no new wiring needed.
  const driverAssignAction = (assignedTruck && !assignedTruck.driverId) ? driverAssignmentControl(assignedTruck) : '';
  const readinessStage = routeReadinessStage(route, assignedTruck);
  // SW-049 (opción E, confirmada con el Project Owner tras la reingeniería SW-048): un operador que
  // activó el flujo guiado en Configuración ve un solo formulario + un solo botón que encadena
  // asignar vehículo, asignar chofer e iniciar — en vez de los controles paso a paso de arriba.
  // Apagado por defecto (guidedAssignmentEnabled parte en false): sin tocar Configuración, esta
  // rama nunca se activa y el comportamiento es idéntico a SW-048.
  const guidedAction = (guidedAssignmentEnabled && readinessStage && readinessStage !== 'ready')
    ? renderGuidedPutInMotion(route, assignedTruck, readinessStage)
    : '';
  // SW-044: only offered once a vehicle is assigned (ROUTE_TRANSITIONS in shared/contracts.js only
  // allows assigned->started, never planned->started) and only before it's already started —
  // reachable here for admin/dispatcher, and from the driver's own Conductor view
  // (startAssignedRoute()) for the same route.
  const startAction = (route.truckId && route.truckId !== 'Sin asignar' && route.status === 'assigned')
    ? `<div class="controls"><button type="button" class="btn-primary" data-start-route="${route.id}">Iniciar ruta</button></div>`
    : '';
  const completeAction = (route.truckId && route.truckId !== 'Sin asignar' && route.status !== 'completed' && route.status !== 'verified')
    ? `<div class="controls"><button type="button" class="btn-primary" data-complete-route="${route.id}">Marcar como completada</button></div>`
    : '';
  // Roadmap item 4 ("reoptimización dinámica" — suggestion only): only offered for a route that's
  // actually underway with a truck assigned — reoptimizing a planned/completed/verified route's
  // stop order makes no sense (nothing is "in progress" to reroute around).
  const reoptimizeAction = ((route.status === 'in_progress' || route.status === 'delayed') && route.truckId && route.truckId !== 'Sin asignar')
    ? `<div class="controls"><button type="button" data-reoptimize-route="${route.id}">Reoptimizar ruta</button></div>`
    : '';
  const reoptimizationPreview = (routeReoptimizationPreview?.routeId === route.id)
    ? `<h3>Sugerencia de reoptimización</h3>
       ${routeReoptimizationPreview.order.length
         ? `<p>Ahorro estimado: ${Math.round(routeReoptimizationPreview.savedMeters)} m (${routeReoptimizationPreview.currentDistanceMeters > 0 ? Math.round(100 * routeReoptimizationPreview.savedMeters / routeReoptimizationPreview.currentDistanceMeters) : 0}%)</p>
           <ol>${routeReoptimizationPreview.order.map((stop) => `<li>${stop.label}</li>`).join('')}</ol>
           <p class="demo">Sugerencia de vista previa — no aplicada. Este orden no se guarda en la ruta.</p>`
         : '<p class="demo">No hay suficientes paradas pendientes para reoptimizar.</p>'}`
    : '';
  // Roadmap item 5 ("estimación de viviendas"): only rendered when the field exists — the 5
  // pre-built demo routes (shared/demo-data.js) don't have it, and a route created while the
  // Overpass estimate failed leaves it undefined too (rule 5, never break rendering).
  const householdEstimateRow = route.estimatedHouseholds !== undefined
    ? `<p><b>Viviendas estimadas (OSM)</b><span>${route.estimatedHouseholds} · ${route.estimatedMinutesRange ? `${route.estimatedMinutesRange.min}-${route.estimatedMinutesRange.max} min` : 'No disponible'}</span></p>`
    : '';
  // SW-044: prefers a real measured duration (started_at/completed_at, both set only once
  // startRouteManually()/completeRouteManually() actually ran) over the existing formula estimate
  // (shared/impact-center.js's "Uso" tab) — falls back to "estimado" when either timestamp is
  // missing, same "never invent a real-looking number" bias as the GPS-real vs. simulated badge on
  // the map (SW-036).
  const measuredMinutes = routeMeasuredDurationMinutes(route);
  const durationRow = measuredMinutes !== null
    ? `<p><b>Duración</b><span>${formatMinutes(measuredMinutes)} · medido</span></p>`
    : `<p><b>Duración</b><span>${route.estimatedMinutes === '—' ? '—' : `${route.estimatedMinutes} min`} · estimado</span></p>`;
  // SW-045: same medido/estimado split as duración, plus a consumo estimado derived from whichever
  // distance is showing (real when measured, the drawn trace's length otherwise) — consumo itself
  // is never "medido" (nothing tracks actual fuel loaded), so it's always labeled as an estimate.
  const measuredDistanceKm = routeMeasuredDistanceKm(route);
  const displayDistanceKm = measuredDistanceKm ?? route.distanceKm ?? null;
  const distanceRow = measuredDistanceKm !== null
    ? `<p><b>Distancia</b><span>${measuredDistanceKm} km · medido</span></p>`
    : `<p><b>Distancia</b><span>${route.distanceKm != null ? `${route.distanceKm} km` : '—'} · estimado</span></p>`;
  // SW-114: consumo estimado con el rendimiento configurado del camión de esta ruta (nunca un rendimiento genérico).
  const routeTruck = trucks.find((t) => t.routeId === route.id);
  const estimatedFuelLiters = displayDistanceKm != null && routeTruck?.fuel_efficiency_km_per_l ? estimateFuelLiters(displayDistanceKm, Number(routeTruck.fuel_efficiency_km_per_l)) : null;
  const fuelRow = `<p><b>Consumo estimado</b><span>${estimatedFuelLiters != null ? `${String(Math.round(litersToGallons(estimatedFuelLiters) * 10) / 10).replace('.', ',')} gal · rendimiento del camión` : 'Sin rendimiento del camión'}</span></p>`;
  const gpsEvidenceRow = route.gps_points_count != null
    ? `<p><b>Evidencia GPS</b><span>${route.gps_points_count} punto(s) reales guardados${route.gps_started_at && route.gps_ended_at ? ` · ${new Date(route.gps_started_at).toLocaleTimeString()}–${new Date(route.gps_ended_at).toLocaleTimeString()}` : ''}</span></p>`
    : '<p><b>Evidencia GPS</b><span>Sin métricas GPS cerradas</span></p>';
  // Only real/hydrated routes can have more than one corrida to compare (a demo route is always
  // "the same object", never a history of separate route_runs) — refreshRouteDurationHistory()
  // (called from selectRoute()) fills this in asynchronously since it's a network read.
  const durationHistoryPlaceholder = route.real_id ? `<h3>Historial de corridas</h3><div id="routeDurationHistory" class="sw-routes__historywrap">Cargando histórico de corridas…</div>` : '';
  return `<div class="drawer-head"><p class="eyebrow">Detalle de ruta</p><h2>${route.name}</h2>${pill(readinessStage ?? routeStatus(route))}</div>
    <div class="detail-grid"><p><b>Unidad asignada</b><span>${assignedTruck ? `<button type="button" class="row-link" data-truck="${assignedTruck.id}">${route.truckId}</button>` : route.truckId}</span></p><p><b>Conductor</b><span>${driverName(assignedTruck?.driverId)}</span></p><p><b>Paradas</b><span>${route.covered} completadas · ${route.pending} pendientes</span></p><p><b>Hora de inicio</b><span>${formatTimeOfDay(route.startTime) ?? '—'}</span></p><p><b>Días</b><span>${formatDays(route.days)}</span></p>${durationRow}${distanceRow}${fuelRow}${gpsEvidenceRow}</div>
    ${durationHistoryPlaceholder}
    ${guidedAction || `${assignAction}${driverAssignAction}`}${startAction}${completeAction}${reoptimizeAction}
    <details class="detail-more"><summary>Ver detalles técnicos</summary>
      <div class="detail-grid"><p><b>Sectores</b><span>${route.sectors.join(', ')}</span></p><p><b>Inicio</b><span>${route.started}</span></p><p><b>Programada</b><span>${route.scheduled}</span></p><p><b>Tiempo estimado</b><span>${route.estimatedMinutes} min</span></p><p><b>Distancia demo</b><span>${route.distanceKm} km</span></p>${householdEstimateRow}</div>
    </details>
    ${progress(route.progress)}<p><strong>${route.progress}%</strong> completado</p><h3>Incidencias</h3>${relatedIncidents.map((incident) => `<button class="incident-row" data-incident="${incident.code}">${incident.type} · ${incident.status}</button>`).join('') || '<p>Sin incidencias demo.</p>'}
    <h3>Timeline operativo</h3><div class="timeline">${routeFlow.map((step) => `<p>${step === route.status ? '●' : '○'} ${label(step)}</p>`).join('')}</div>
    ${reoptimizationPreview}`;
}
function renderIncidentDetail(incident) { return `<div class="drawer-head"><p class="eyebrow">${HIDE_DEMO ? 'Incidencia operativa' : 'Incidencia operativa demo'}</p><h2>${incident.type}</h2>${pill('open')}</div><p><b>Folio:</b> ${incident.id}</p><p><b>Sector:</b> ${incident.sector}</p><p><b>Prioridad:</b> ${incident.priority}</p><p><b>Estado:</b> ${incident.status}</p><p>${incident.detail}</p><p class="demo">${demoNotice}</p>`; }

// SW-054: "+ Nueva ruta" used to be the last thing in this panel, collapsed below the entire route
// list — the Project Owner reported it was "muy difícil de encontrar". Moved above the list, same
// collapsible <details> (no behavior change, just position), and the search bar got its own
// `.search-bar` class instead of the generic `.controls` (used everywhere from creation forms to
// route-detail actions) so it can have its own alignment without affecting every other `.controls`
// block in the app.
function renderRutasPanel() {
  return `<div class="sw-rutas" id="rutasView">
    <div class="sw-rutas__head"><div><h2>Rutas</h2><p class="sw-rutas__sub" id="routesHeaderText">${escapeHtmlText(routesHeaderLine())}</p>${HIDE_DEMO ? '' : `<p class="demo sw-rutas__demo">${demoPrefix}Municipio piloto configurable: ${pilotMunicipality.name}, ${pilotMunicipality.country}</p>`}</div>
      <button type="button" class="sw-rutas__new" data-route-new><span aria-hidden="true">+</span> Nueva ruta</button></div>
    <div class="sw-rutas__body">
      <div class="sw-rutas__main"><div id="routesChips">${renderRoutesChips()}</div><div class="sw-routes" id="routeList">${renderRoutes(routes)}</div></div>
      <aside class="sw-rutas__side"><div id="rutasMiniMap" class="sw-rutas__mini" aria-label="Trazo de la ruta seleccionada"></div><div id="rutasCard" class="sw-rutas__card">${renderRutasCard()}</div></aside>
    </div>
  </div>
  <div class="sw-newroute" id="newRouteView" hidden>${renderCreateRoute()}</div>`;
}
// SW-054: renamed "Flota" -> "Flotilla" (display label only, OPS_VIEW_LABELS above — the
// #operaciones/flota hash/ids are untouched so existing links keep working). Reordered so both
// vehicles and drivers now follow the same top-to-bottom pattern — creation forms first, lists
// after — instead of the old inconsistency (vehicle list rendered before any form; driver list
// rendered after its own form but vehicle form had none below it).
function fleetHeaderLine() {
  const count = fleetTab === 'conductores' ? drivers.length : trucks.length;
  return fleetHeader({ tab: fleetTab, count, demo: !realAdapter });
}
function renderFleetTable() {
  return fleetTab === 'conductores' ? renderDriversTable({ rows: buildDriverRows(drivers, trucks) }) : renderVehiclesTable({ rows: buildVehicleRows(trucks), selectedId: fleetSelectedVehicleId });
}
// SW-124: bandeja de fallas de los camiones (solo con backend real; la demo no tiene choferes con app).
let defectsBoard = { loaded: false, defects: [], vehicles: [], compliance: null, error: '', status: '', busyId: null };
function renderFleetDefects() { return renderDefectsPanel({ ...defectsBoard, now: new Date() }); }
function refreshDefectsViews() {
  const box = document.getElementById('fleetDefects'); if (box) { box.innerHTML = renderFleetDefects(); box.hidden = !defectsBoard.loaded; }
  if (document.getElementById('resumen')) refreshResumen();
}
async function hydrateDefectsBoard() {
  const client = getAuthClient(); if (!client || document.body.classList.contains('sw-driver-mode')) return;
  if (document.activeElement?.matches?.('[data-defect-note]')) return; // no borrar la nota que se está escribiendo
  const r = await fetchDefectsBoard(client);
  if (r.ok) defectsBoard = { ...defectsBoard, loaded: true, defects: r.defects, vehicles: r.vehicles, compliance: r.compliance, error: '' };
  else defectsBoard = { ...defectsBoard, loaded: true, error: r.message };
  refreshDefectsViews();
}
async function changeDefectStatus(button) {
  const client = getAuthClient(); if (!client) return;
  const id = button.dataset.defectId;
  const note = [...document.querySelectorAll('[data-defect-note]')].find((el) => el.dataset.defectNote === id)?.value ?? '';
  defectsBoard = { ...defectsBoard, busyId: id, status: '', error: '' }; refreshDefectsViews();
  const r = await setDefectStatus(client, { defectId: id, status: button.dataset.defectTo, note });
  defectsBoard = { ...defectsBoard, busyId: null, status: r.ok ? 'Falla actualizada.' : '', error: r.ok ? '' : r.message };
  if (r.ok) await hydrateDefectsBoard(); else refreshDefectsViews();
}
// SW-127: reportes de basura acumulada que llegan desde Saibot (solo con backend real) y ajustes de esa integración.
let wasteBoard = { loaded: false, reports: [], filter: 'open', selectedId: null, error: '', status: '', busyId: null };
function renderWastePanel() {
  if (!getAuthClient()) return '<h2>Basura acumulada</h2><p class="demo">Disponible cuando el ayuntamiento inicia sesión con su cuenta. Aquí llegan los reportes de basura acumulada que los ciudadanos hacen por Saibot.</p>';
  const reports = wasteBoard.reports;
  return renderWasteBoard({ ...wasteBoard, pins: projectPins(reports), counts: summarizeReports(reports), now: new Date() });
}
function refreshWasteViews() {
  const box = document.getElementById('wasteBoardRoot'); if (box) box.innerHTML = renderWastePanel();
  if (document.getElementById('resumen')) refreshResumen();
}
async function hydrateWasteBoard() {
  const client = getAuthClient(); if (!client || document.body.classList.contains('sw-driver-mode')) return;
  if (document.activeElement?.id === 'wasteNote') return; // no borrar la nota que se está escribiendo
  const r = await fetchWasteReports(client);
  if (r.ok) wasteBoard = { ...wasteBoard, loaded: true, reports: r.reports, error: '' };
  else wasteBoard = { ...wasteBoard, loaded: true, error: r.message };
  refreshWasteViews();
}
async function changeWasteStatus(button) {
  const client = getAuthClient(); if (!client) return;
  const id = button.dataset.wasteId;
  const note = document.getElementById('wasteNote')?.value ?? '';
  wasteBoard = { ...wasteBoard, busyId: id, status: '', error: '' }; refreshWasteViews();
  const r = await setWasteReportStatus(client, { reportId: id, status: button.dataset.wasteAct, note });
  wasteBoard = { ...wasteBoard, busyId: null, status: r.ok ? 'Reporte actualizado.' : '', error: r.ok ? '' : r.message };
  if (r.ok) await hydrateWasteBoard(); else refreshWasteViews();
}
function handleWasteClick(event) {
  const sel = event.target.closest('[data-waste-select]');
  if (sel) { wasteBoard = { ...wasteBoard, selectedId: sel.dataset.wasteSelect }; refreshWasteViews(); return; }
  const flt = event.target.closest('[data-waste-filter]');
  if (flt) { wasteBoard = { ...wasteBoard, filter: flt.dataset.wasteFilter, selectedId: null }; refreshWasteViews(); return; }
  const act = event.target.closest('[data-waste-act]');
  if (act) changeWasteStatus(act);
}
let saibotUi = { loading: true, configured: false, enabled: true, last4: '', lastUsedAt: null, callbackUrl: '', newKey: '', confirmRegen: false, error: '', status: '', busy: false };
function renderSaibotPanel() {
  if (!getAuthClient()) return '<p class="demo">Disponible cuando el ayuntamiento inicia sesión con su cuenta.</p>';
  const u = saibotUi;
  return renderSaibotIntegration({ ...u, endpoint: ingestEndpoint(readSupabaseConfig()?.url), lastUsedText: u.lastUsedAt ? ageText(u.lastUsedAt) : '' });
}
function refreshSaibotPanel() { const el = document.getElementById('configSaibot'); if (el) el.innerHTML = renderSaibotPanel(); }
async function hydrateSaibotIntegration() {
  const client = getAuthClient(); if (!client || document.body.classList.contains('sw-driver-mode')) return;
  const r = await fetchSaibotIntegration(client, currentMunicipalityId());
  if (r.ok) saibotUi = { ...saibotUi, loading: false, configured: r.configured, enabled: r.enabled, last4: r.last4, lastUsedAt: r.lastUsedAt, callbackUrl: r.callbackUrl, error: '' };
  else saibotUi = { ...saibotUi, loading: false, error: r.message };
  const tabs = document.getElementById('configTabs'); if (tabs) tabs.innerHTML = renderConfigTabs();
  refreshSaibotPanel();
}
async function handleSaibotClick(event) {
  const client = getAuthClient(); if (!client) return;
  const gen = event.target.closest('[data-saibot-gen]');
  if (gen) {
    const mode = gen.dataset.saibotGen;
    if (mode === 'ask') { saibotUi = { ...saibotUi, confirmRegen: true, error: '', status: '' }; refreshSaibotPanel(); return; }
    if (mode === 'cancel') { saibotUi = { ...saibotUi, confirmRegen: false }; refreshSaibotPanel(); return; }
    saibotUi = { ...saibotUi, busy: true, error: '', status: '' }; refreshSaibotPanel();
    const r = await generateSaibotKey(client, currentMunicipalityId());
    saibotUi = r.ok ? { ...saibotUi, busy: false, confirmRegen: false, configured: true, enabled: true, last4: r.last4, newKey: r.key, status: 'Clave generada.' } : { ...saibotUi, busy: false, confirmRegen: false, error: r.message };
    refreshSaibotPanel(); return;
  }
  const copy = event.target.closest('[data-saibot-copy]');
  if (copy) {
    const text = copy.dataset.saibotCopy === 'key' ? saibotUi.newKey : ingestEndpoint(readSupabaseConfig()?.url);
    try { await navigator.clipboard.writeText(text); saibotUi = { ...saibotUi, status: 'Copiado.', error: '' }; }
    catch { saibotUi = { ...saibotUi, status: '', error: 'Tu navegador no permitió copiar. Selecciona el texto y cópialo a mano.' }; }
    refreshSaibotPanel();
  }
}
async function toggleSaibotEnabled(checked) {
  const client = getAuthClient(); if (!client) return;
  saibotUi = { ...saibotUi, busy: true, error: '', status: '' }; refreshSaibotPanel();
  const r = await saveSaibotSettings(client, currentMunicipalityId(), { enabled: checked, callbackUrl: saibotUi.callbackUrl ?? '' });
  saibotUi = r.ok ? { ...saibotUi, busy: false, enabled: r.enabled, status: r.enabled ? 'Recepción activada.' : 'Recepción desactivada.' } : { ...saibotUi, busy: false, error: r.message };
  refreshSaibotPanel();
}
// SW-130: peso y destino de lo que se recoge (opcional por ayuntamiento; solo con backend real).
let disposalSettings = normalizeWasteSettings(null);
let disposalUi = { loaded: false, sites: [], disposals: [], voidingId: null, error: '', status: '', busy: false };

// SW-134: kilos y toneladas por semana, mes, trimestre y año, por camión y por ruta. El historial pesa más que el tablero de 30 días,
// así que se recarga cada 10 minutos o al registrar y anular descargas, no cada minuto.
let wasteTotalsUi = { loaded: false, at: 0, disposals: [], truncated: false, ctx: { runs: [], vehicles: [], routes: [] }, granularity: 'month', selectedKey: null, error: '' };
let wasteTotalsPromise = null;
const WASTE_TOTALS_UI = Object.freeze({ GRANULARITIES: WASTE_GRANULARITIES, GRANULARITY_LABEL: WASTE_GRANULARITY_LABEL });
const wasteTotalsInput = () => ({ disposals: wasteTotalsUi.disposals, ...wasteTotalsUi.ctx });
function renderWasteTotalsPanel() {
  if (wasteTotalsUi.error && !wasteTotalsUi.loaded) return `<p class="sw-waste__error" role="alert">${escapeHtml(wasteTotalsUi.error)}</p>`;
  if (!wasteTotalsUi.loaded) return '<p class="demo">Cargando el recogido por periodo…</p>';
  const totals = buildWasteTotals({ ...wasteTotalsInput(), granularity: wasteTotalsUi.granularity });
  const note = wasteTotalsUi.truncated ? '<p class="demo">Se leyeron solo las descargas más recientes; los totales de periodos muy antiguos pueden estar incompletos.</p>' : '';
  return renderWasteTotals({ ui: WASTE_TOTALS_UI, totals, granularity: totals.granularity, selectedKey: wasteTotalsUi.selectedKey }) + note;
}
function hydrateWasteTotals({ force = false } = {}) {
  const client = getAuthClient();
  if (!client || !wasteDisposalEnabled(disposalSettings)) return Promise.resolve();
  if (wasteTotalsPromise) return wasteTotalsPromise;
  if (!force && wasteTotalsUi.loaded && Date.now() - wasteTotalsUi.at < 600000) return Promise.resolve();
  wasteTotalsPromise = (async () => {
    const [h, ctx] = await Promise.all([fetchDisposalHistory(client), loadMetricsData()]);
    if (!h.ok) { wasteTotalsUi = { ...wasteTotalsUi, error: h.message }; }
    else {
      // La lista general de corridas viene recortada por el límite de filas: se piden completas las que las descargas referencian.
      const base = ctx ? { runs: ctx.runs, vehicles: ctx.vehicles, routes: ctx.routes } : wasteTotalsUi.ctx;
      const known = new Set(base.runs.map((r) => r.id));
      const missing = [...new Set(h.disposals.map((x) => x.route_run_id).filter((id) => id && !known.has(id)))];
      const extra = missing.length ? await fetchRunsByIds(client, missing) : { ok: true, runs: [] };
      wasteTotalsUi = { ...wasteTotalsUi, loaded: true, at: Date.now(), disposals: h.disposals, truncated: h.truncated || !extra.ok, error: '', ctx: { ...base, runs: [...base.runs, ...(extra.ok ? extra.runs : [])] } };
    }
    refreshDisposalViews();
  })().finally(() => { wasteTotalsPromise = null; });
  return wasteTotalsPromise;
}
document.addEventListener('click', (event) => {
  const g = event.target.closest?.('[data-waste-granularity]');
  if (g) { wasteTotalsUi = { ...wasteTotalsUi, granularity: g.dataset.wasteGranularity, selectedKey: null }; refreshDisposalViews(); return; }
  const b = event.target.closest?.('[data-waste-bucket]');
  if (b) { wasteTotalsUi = { ...wasteTotalsUi, selectedKey: b.dataset.wasteBucket }; refreshDisposalViews(); }
});
// Datos de kilos para los reportes PDF; null si el peso está apagado o no se pudo cargar (el reporte sale sin esa sección).
async function wasteForReport(days, { filters = {}, includeTests = false, scopeLabel = '' } = {}) {
  if (!getAuthClient() || !wasteDisposalEnabled(disposalSettings)) return null;
  await hydrateWasteTotals();
  if (!wasteTotalsUi.loaded) { showToast('No se pudieron cargar los kilos recogidos: el reporte sale sin esa sección.'); return null; }
  const input = { ...wasteTotalsInput(), includeTests }; const now = new Date();
  input.disposals = scopeDisposals({ disposals: input.disposals, runs: input.runs, filters });
  return { enabled: true, scopeLabel, range: summarizeWasteRange({ ...input, days, now }), toDate: buildToDate({ ...input, now }) };
}
function disposalVehicles() { return trucks.filter((t) => t.real_id).map((t) => ({ id: t.real_id, label: t.plate ? `${t.unit} · ${t.plate}` : String(t.unit) })); }
function renderDisposalBoardPanel() {
  if (!getAuthClient()) return '<h2>Peso y destino</h2><p class="demo">Disponible cuando el ayuntamiento inicia sesión con su cuenta.</p>';
  const now = new Date();
  const opts = { now, sites: disposalUi.sites };
  const board = renderDisposalBoard({ ui: DISPOSAL_UI, ...disposalUi, enabled: wasteDisposalEnabled(disposalSettings), mode: disposalSettings.mode, settings: disposalSettings, vehicles: disposalVehicles(),
    week: summarizeDisposals(disposalUi.disposals, { ...opts, sinceMs: 7 * 86400000 }), month: summarizeDisposals(disposalUi.disposals, { ...opts, sinceMs: 30 * 86400000 }) });
  return wasteDisposalEnabled(disposalSettings) ? board + renderWasteTotalsPanel() : board;
}
function refreshDisposalViews() {
  const box = document.getElementById('disposalBoardRoot'); if (box) box.innerHTML = renderDisposalBoardPanel();
  const cfg = document.getElementById('configDisposal'); if (cfg) cfg.innerHTML = renderDisposalSettings({ ui: DISPOSAL_UI, ...disposalUi, settings: disposalSettings });
  const wrap = document.getElementById('configDisposalWrap'); if (wrap) wrap.hidden = !getAuthClient();
  const tab = document.querySelector('[data-ops-nav="descargas"]'); if (tab) tab.hidden = !getAuthClient() || !wasteDisposalEnabled(disposalSettings);
  if (document.getElementById('resumen')) refreshResumen();
}
async function hydrateDisposals() {
  const client = getAuthClient(); if (!client || document.body.classList.contains('sw-driver-mode')) return;
  if (document.activeElement?.closest?.('#dispForm, #configDisposal')) return; // no borrar lo que se está escribiendo
  const s = await fetchWasteSettings(client, currentMunicipalityId());
  if (!s.ok) { disposalUi = { ...disposalUi, loaded: true, error: s.message }; refreshDisposalViews(); return; }
  disposalSettings = s.settings;
  if (!wasteDisposalEnabled(disposalSettings)) { disposalUi = { ...disposalUi, loaded: true, error: '' }; refreshDisposalViews(); return; }
  const r = await fetchDisposalBoard(client);
  disposalUi = r.ok ? { ...disposalUi, loaded: true, sites: r.sites, disposals: r.disposals, error: '' } : { ...disposalUi, loaded: true, error: r.message };
  refreshDisposalViews();
  hydrateWasteTotals();
}
async function changeDisposalSettings(next) {
  const client = getAuthClient(); if (!client) return;
  disposalUi = { ...disposalUi, busy: true, error: '', status: '' }; refreshDisposalViews();
  const r = await saveWasteSettings(client, currentMunicipalityId(), next);
  if (r.ok) disposalSettings = r.settings;
  disposalUi = { ...disposalUi, busy: false, status: r.ok ? 'Guardado.' : '', error: r.ok ? '' : r.message };
  refreshDisposalViews();
  if (r.ok && wasteDisposalEnabled(disposalSettings)) { const b = await fetchDisposalBoard(client); if (b.ok) { disposalUi = { ...disposalUi, sites: b.sites, disposals: b.disposals }; refreshDisposalViews(); } }
}
async function handleDisposalClick(event) {
  const client = getAuthClient(); if (!client) return;
  const cap = event.target.closest('[data-waste-capacity-save]');
  if (cap) { changeDisposalSettings({ ...disposalSettings, defaultCapacityKg: document.getElementById('wasteCapacity')?.value }); return; }
  const add = event.target.closest('[data-site-add]');
  const toggle = event.target.closest('[data-site-toggle]');
  if (add || toggle) {
    const site = toggle ? disposalUi.sites.find((x) => x.id === toggle.dataset.siteToggle) : null;
    disposalUi = { ...disposalUi, busy: true, error: '', status: '' }; refreshDisposalViews();
    const r = add
      ? await saveDisposalSite(client, currentMunicipalityId(), { name: document.getElementById('siteName')?.value, kind: document.getElementById('siteKind')?.value })
      : site ? await saveDisposalSite(client, currentMunicipalityId(), { id: site.id, name: site.name, kind: site.kind, active: toggle.dataset.siteActive !== '1' }) : { ok: false, message: 'Actualiza la lista.' };
    disposalUi = { ...disposalUi, busy: false, status: r.ok ? 'Guardado.' : '', error: r.ok ? '' : r.message };
    if (r.ok) { const b = await fetchDisposalBoard(client); if (b.ok) disposalUi = { ...disposalUi, sites: b.sites, disposals: b.disposals }; }
    refreshDisposalViews(); return;
  }
  const save = event.target.closest('[data-disp-save]');
  if (save) {
    const val = (id) => document.getElementById(id)?.value ?? '';
    disposalUi = { ...disposalUi, busy: true, error: '', status: '' }; refreshDisposalViews();
    const r = await recordDisposal(client, currentMunicipalityId(), { vehicleId: val('dispVehicle'), siteId: val('dispSite'), source: val('dispSource'), weightKg: val('dispWeight'), ticket: val('dispTicket'), fillLevel: val('dispFill'), note: val('dispNote') }, { mode: disposalSettings.mode, settings: disposalSettings });
    disposalUi = { ...disposalUi, busy: false, status: r.ok ? 'Descarga registrada.' : '', error: r.ok ? '' : r.message };
    if (r.ok) hydrateWasteTotals({ force: true });
    if (r.ok) { const b = await fetchDisposalBoard(client); if (b.ok) disposalUi = { ...disposalUi, sites: b.sites, disposals: b.disposals }; }
    refreshDisposalViews(); return;
  }
  const ask = event.target.closest('[data-disp-void]');
  if (ask) { disposalUi = { ...disposalUi, voidingId: ask.dataset.dispVoid, error: '', status: '' }; refreshDisposalViews(); return; }
  if (event.target.closest('[data-disp-void-cancel]')) { disposalUi = { ...disposalUi, voidingId: null }; refreshDisposalViews(); return; }
  const confirmVoid = event.target.closest('[data-disp-void-confirm]');
  if (confirmVoid) {
    const reason = document.getElementById('dispVoidReason')?.value ?? '';
    disposalUi = { ...disposalUi, busy: true, error: '', status: '' }; refreshDisposalViews();
    const r = await voidDisposal(client, { disposalId: confirmVoid.dataset.dispVoidConfirm, reason });
    disposalUi = { ...disposalUi, busy: false, voidingId: r.ok ? null : disposalUi.voidingId, status: r.ok ? 'Descarga anulada.' : '', error: r.ok ? '' : r.message };
    if (r.ok) hydrateWasteTotals({ force: true });
    if (r.ok) { const b = await fetchDisposalBoard(client); if (b.ok) disposalUi = { ...disposalUi, sites: b.sites, disposals: b.disposals }; }
    refreshDisposalViews();
  }
}
function syncDisposalSource() {
  const src = document.getElementById('dispSource')?.value;
  const w = document.getElementById('dispWeightBox'); if (w) w.hidden = src !== 'scale';
  const f = document.getElementById('dispFillBox'); if (f) f.hidden = src !== 'estimated';
}
function renderFlotaPanel() {
  return `<div class="sw-rutas__head"><div><h2>Flotilla</h2><p class="sw-rutas__sub" id="fleetHeaderText">${escapeHtmlText(fleetHeaderLine())}</p><p class="demo sw-rutas__demo">${demoNotice}</p></div></div>
    <div id="fleetDefects" hidden>${renderFleetDefects()}</div>
    <div id="fleetTabs">${renderFleetTabs({ tab: fleetTab })}</div>
    <div class="sw-rutas__body">
      <div class="sw-rutas__main" id="fleetTable">${renderFleetTable()}</div>
      <aside class="sw-rutas__side">${renderFleetManagement()}</aside>
    </div>`;
}
function renderIncidenciasPanel() {
  return `<h2>Incidencias</h2><p class="demo">${demoNotice}</p>
    <div class="list">${incidents.map((incident) => `<button class="row selectable${incident.code === selectedIncidentId ? ' selected' : ''}" data-incident="${incident.code}"><span>${incident.type}<br>${incident.sector}</span>${pill('open')}</button>`).join('')}</div>
    ${renderCitizenReportBlock()}`;
}
// SW-090: Métricas (reemplaza Estadísticas). Usa corridas completadas, litros del conductor y el rendimiento
// que digita el ayuntamiento. Sin rendimiento ni litros: "Sin datos" (nunca una cifra genérica).
const metrics = { weeklyText: '', period: 14, tab: 'camiones', filters: {}, selectedRunId: null, data: null, trace: null, traceFor: null };
const metricsFmt = { number: formatNumber, km: formatKm, duration: formatDuration };
function renderEstadisticasPanel() {
  return `<div id="metricsRoot"><p class="demo">Cargando métricas…</p></div>`;
}
async function loadMetricsData() {
  if (!realAdapter) return { runs: [], vehicles: trucks.map((t) => ({ id: t.id, code: t.unit, fuel_efficiency_km_per_l: t.fuel_efficiency_km_per_l ?? null, fuel_type: t.fuel_type ?? null })), routes: [], drivers: [], fuelLogs: [] };
  const [runs, vehicles, routesRes, driversRes, fuel] = await Promise.all([realAdapter.listRouteRuns(), realAdapter.listVehicles(), realAdapter.listRoutes(), realAdapter.listDrivers(), realAdapter.listFuelLogs()]);
  if (!runs.ok) return null;
  return { runs: runs.data, vehicles: vehicles.ok ? vehicles.data : [], routes: routesRes.ok ? routesRes.data : [], drivers: driversRes.ok ? driversRes.data : [], fuelLogs: fuel.ok ? fuel.data : [] };
}
function renderMetrics() {
  const root = document.getElementById('metricsRoot');
  if (!root || !metrics.data) return;
  const d = metrics.data;
  const view = buildMetricsView({ ...d, period: metrics.period, filters: metrics.filters });
  const options = { routes: d.routes, vehicles: d.vehicles.map((v) => ({ id: v.id, label: v.code ?? v.unit ?? '—' })), drivers: d.drivers.map((x) => ({ id: x.id, name: x.display_name ?? x.name ?? '—' })) };
  const weekly = buildWeeklySummary(d);
  metrics.weeklyText = weekly.text;
  root.innerHTML = renderMetricsPage({ weekly, view, period: metrics.period, tab: metrics.tab, filters: metrics.filters, options, selectedRunId: metrics.selectedRunId, trace: metrics.traceFor === (metrics.selectedRunId ?? view.runRows[0]?.id) ? metrics.trace : null, fmt: metricsFmt, demo: Boolean(demoNotice), municipalityName: displayName(municipalityProfile, reportMunicipalityName()) });
  if (metrics.tab === 'corridas') loadRunTrace(metrics.selectedRunId ?? view.runRows[0]?.id);
}
async function loadRunTrace(runId) {
  if (!realAdapter || !runId || metrics.traceFor === runId) return;
  const run = metrics.data?.runs.find((r) => r.id === runId);
  if (!run) return;
  const result = await realAdapter.listRunTrack(run);
  if (!result?.ok) return;
  metrics.trace = result.data; metrics.traceFor = runId;
  if (currentOpsView() === 'estadisticas' && metrics.tab === 'corridas') renderMetrics();
}
async function refreshEfficiencyDashboard() {
  const root = document.getElementById('metricsRoot');
  if (!root) return;
  if (metrics.data) renderMetrics(); // muestra lo último que se tenía mientras llegan los datos nuevos
  const data = await loadMetricsData();
  if (currentOpsView() !== 'estadisticas') return; // el usuario navegó a otra pestaña mientras esto estaba en vuelo
  if (!data) { if (!metrics.data) root.innerHTML = '<p class="demo">No se pudo cargar el histórico de corridas.</p>'; return; }
  metrics.data = data;
  renderMetrics();
}
async function setRunTestFlag(runId, value) {
  const status = document.getElementById('metricsRunStatus');
  if (realAdapter) {
    const result = await requireRealAdapter(realAdapter.markRouteRunTest(runId, value), status, (message) => `No se pudo marcar la corrida: ${message}`);
    if (!result.ok) return;
  }
  const run = metrics.data?.runs.find((r) => r.id === runId);
  if (run) run.is_test = value;
  renderMetrics();
}
// Copia el resumen como texto (para pegarlo en WhatsApp o un correo). Si el navegador no deja, lo dice.
async function copyWeeklySummary() {
  const status = document.getElementById('metricsCopyStatus');
  try {
    await navigator.clipboard.writeText(metrics.weeklyText);
    if (status) status.textContent = 'Resumen copiado.';
  } catch {
    if (status) status.textContent = 'Tu navegador no permitió copiar. Selecciona el texto del resumen y cópialo a mano.';
  }
}
function handleMetricsClick(event) {
  const period = event.target.closest('[data-metrics-period]');
  if (period) { metrics.period = Number(period.dataset.metricsPeriod); renderMetrics(); return; }
  const tab = event.target.closest('[data-metrics-tab]');
  if (tab) { metrics.tab = tab.dataset.metricsTab; renderMetrics(); return; }
  if (event.target.closest('[data-metrics-open-summary]')) { metrics.tab = 'resumen'; return; } // el link cambia el hash; la pestaña queda en Resumen
  if (event.target.closest('[data-metrics-copy]')) { copyWeeklySummary(); return; }
  const gotoRun = event.target.closest('[data-metrics-goto-run]');
  if (gotoRun) { metrics.tab = 'corridas'; metrics.selectedRunId = gotoRun.dataset.metricsGotoRun; renderMetrics(); return; }
  const runRow = event.target.closest('[data-metrics-run]');
  if (runRow) { metrics.selectedRunId = runRow.dataset.metricsRun; renderMetrics(); return; }
  const testBtn = event.target.closest('[data-metrics-test]');
  if (testBtn) { setRunTestFlag(testBtn.dataset.metricsTest, testBtn.dataset.metricsTestValue === 'true'); return; }
  const cfg = event.target.closest('[data-metrics-config]');
  if (cfg) { event.preventDefault(); location.hash = '#operaciones/flota'; }
}
document.addEventListener('change', (event) => {
  const id = event.target?.id;
  if (id === 'metricsRoute') metrics.filters.routeId = event.target.value || undefined;
  else if (id === 'metricsVehicle') metrics.filters.vehicleId = event.target.value || undefined;
  else if (id === 'metricsDriver') metrics.filters.driverId = event.target.value || undefined;
  else if (id === 'metricsIncludeTests') metrics.filters.includeTests = event.target.checked;
  else return;
  renderMetrics();
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  const row = event.target.closest?.('[data-metrics-run], [data-vehicle]');
  if (row) row.click();
});
// Tooltip de las gráficas (una sola instancia, sigue al cursor).
let metricsTip = null;
document.addEventListener('mousemove', (event) => {
  const target = event.target.closest?.('[data-tip]');
  if (!metricsTip) { metricsTip = document.createElement('div'); metricsTip.className = 'sw-metrics__tip'; metricsTip.setAttribute('role', 'tooltip'); document.body.appendChild(metricsTip); }
  if (target) { metricsTip.textContent = target.getAttribute('data-tip'); metricsTip.style.left = `${event.clientX + 12}px`; metricsTip.style.top = `${event.clientY - 34}px`; metricsTip.classList.add('on'); } else metricsTip.classList.remove('on');
});
// Fase 3 UX (auditoría SW-020): "Municipal" hacía 5 cosas a la vez en un solo scroll (buscar rutas/
// vehículos/incidencias, gestionar flota, crear rutas), y el mapa vivía en su propia pestaña de
// nivel superior aparte. Agrupa Mapa/Rutas/Flota/Incidencias bajo un único espacio "Operaciones"
// con sub-vistas locales (hash propio #operaciones/<vista>, no rompe deep-links existentes) —
// mismas funciones/estado que antes (renderRoutes(), renderVehicleList(), renderFleetManagement(),
// renderCreateRoute() sin cambios), solo reorganizado en paneles separados.
const OPS_VIEWS = ['mapa', 'rutas', 'flota', 'incidencias', 'basura', 'descargas', 'estadisticas'];
const OPS_VIEW_LABELS = { mapa: 'Mapa', rutas: 'Rutas', flota: 'Flotilla', incidencias: 'Incidencias', basura: 'Basura acumulada', descargas: 'Peso y destino', estadisticas: 'Métricas' };
function renderOperations() {
  return `<section id="operaciones" class="section">
    <div class="ops-nav" role="tablist" aria-label="Vistas de Operaciones">${OPS_VIEWS.map((view) => `<button type="button" class="ops-tab" data-ops-nav="${view}" role="tab">${OPS_VIEW_LABELS[view]}</button>`).join('')}</div>
    <div class="ops-panel operations-shell" data-ops-view="mapa">${renderMapPanel()}</div>
    <div class="ops-panel card" data-ops-view="rutas">${renderRutasPanel()}</div>
    <div class="ops-panel card" data-ops-view="flota">${renderFlotaPanel()}</div>
    <div class="ops-panel card" data-ops-view="incidencias">${renderIncidenciasPanel()}</div>
    <div class="ops-panel card" data-ops-view="basura"><div id="wasteBoardRoot">${renderWastePanel()}</div></div>
    <div class="ops-panel card" data-ops-view="descargas"><div id="disposalBoardRoot">${renderDisposalBoardPanel()}</div></div>
    <div class="ops-panel card" data-ops-view="estadisticas">${renderEstadisticasPanel()}</div>
  </section>`;
}
function renderVehicleList() { return trucks.map((truck) => `<button class="row selectable${truck.id === selectedTruckId ? ' selected' : ''}" data-truck="${truck.id}"><span>${truckIcon(truck)} ${truck.unit}<br>${driverName(truck.driverId)}</span>${pill(truck.state)}</button>`).join(''); }
// SW-032: the "Crear cuenta de acceso" button only makes sense once Supabase is configured (it
// calls a real Edge Function, see supabase/functions/create-driver-account) and only for a driver
// that has an email on file and no account yet — readSupabaseConfig() is the same opt-in check
// frontend/auth-gate.js already uses, reused here rather than reimplemented.
function renderDriverList() {
  const supabaseConfigured = Boolean(readSupabaseConfig());
  return drivers.map((driver) => {
    const canProvision = supabaseConfigured && driver.email && driver.real_id && !driver.profile_id;
    const accountButton = canProvision ? `<button type="button" class="btn-primary" data-fleet-driver-account="${driver.id}">Crear cuenta de acceso</button>` : '';
    // SW-050 (revisión): for a driver that already has an account, resets their password to a new
    // temporary one shown here on screen — no link/email involved, so nothing to lose or expire;
    // usable anytime the dispatcher needs to hand the driver working credentials again.
    const resendButton = (supabaseConfigured && driver.real_id && driver.profile_id)
      ? `<button type="button" data-fleet-driver-resend="${driver.id}">Restablecer contraseña</button>`
      : '';
    const accountPill = driver.profile_id ? pill('active') : '';
    return `<div class="row"><span>${driver.name}<br>${driver.phone || 'Sin teléfono'}</span>${pill(driver.status === 'Disponible' ? 'active' : 'assigned')}${accountPill}${accountButton}${resendButton}</div>`;
  }).join('');
}
// SW-031: fixes the original gap — there was no screen anywhere to register a new vehicle or
// driver; both were hardcoded arrays in shared/demo-data.js, so operationsAdapter.createVehicle/
// createDriver existed only on the Supabase adapter and had no demo equivalent at all. This
// registers against the adapter (for parity with how routes/route_stops are already written here)
// and mirrors the result into the imported trucks/drivers arrays, same dual-write pattern
// finishCreateRoute() already uses for routes (operationsAdapter.createRoute() + routes.push()) —
// every existing render function already reads trucks/drivers directly, not through the adapter.
// Driver login accounts are a separate, Supabase-only concern (see docs/TECHNICAL_DEBT_REGISTER.md);
// a driver created here has no access account yet, only a record.
// SW-054: driver list moved out to renderFlotaPanel() (now lives alongside the vehicle list, both
// below the forms) — this function is creation-only now, matching its own heading.
// SW-063 (encontrado probando el cutover en staging real): OPS_SUBVIEW_ROLES.flota (auth-gate.js)
// incluye a 'driver' para que pueda VER la flota (p. ej. su propio vehículo asignado), pero este
// formulario de alta no tenía ningún gating propio — se renderizaba igual para cualquier rol que
// viera la sub-vista. docs/ROLE_PERMISSION_MATRIX.md nunca le dio a 'driver' permiso de crear
// vehículos/choferes (eso es 'dispatcher'/'municipal_admin'), y con el cutover de SW-063 la base
// real ahora rechaza esa escritura con un error de RLS en vez de fallar en silencio — pero un
// chofer real segía viendo el botón como si pudiera usarlo. Con backend real conectado y rol
// 'driver', se oculta el formulario en vez de dejar que el usuario choque contra un error de
// permisos que la UI ya podía haber evitado. Sin backend real (demo/local) no cambia nada —
// driverAuthContext solo existe una vez que bootstrapRealBackend() resolvió una sesión real.
function renderFleetManagement() {
  if (driverAuthContext?.role === 'driver') {
    return `<div class="sw-fleet-form" id="fleetManagement"><h3>Solo lectura</h3><p class="sw-rutas__muted">Solo el despachador o el administrador municipal pueden dar de alta camiones o conductores.</p></div>`;
  }
  const selected = fleetTab === 'camiones' && fleetSelectedVehicleId ? buildVehicleRows(trucks).find((row) => row.id === fleetSelectedVehicleId) : null;
  return `<div id="fleetManagement">${fleetTab === 'conductores' ? renderDriverForm() : renderVehicleForm({ vehicle: selected ?? null })}</div>`;
}
function refreshFleetView() {
  const table = $('#fleetTable'); if (table) table.innerHTML = renderFleetTable();
  const head = $('#fleetHeaderText'); if (head) head.textContent = fleetHeaderLine();
  const tabs = $('#fleetTabs'); if (tabs) tabs.innerHTML = renderFleetTabs({ tab: fleetTab });
}
function refreshFleetSelects() {
  const createRouteVehicleSelect = $('#createRouteVehicle');
  if (createRouteVehicleSelect) createRouteVehicleSelect.innerHTML = `<option value="">Sin vehículo asignado (asignar después)</option>${trucks.filter(isTruckAvailable).map((truck) => `<option value="${truck.id}">${truck.unit}</option>`).join('')}`;
  refreshFleetView();
  // SW-043: routeFocusSelect()'s dropdown must pick up routes created/hydrated after page load —
  // outerHTML (not innerHTML) since routeFocusSelect() also decides whether the element is disabled.
  const simVehicleSelect = $('#simVehicle');
  if (simVehicleSelect) simVehicleSelect.outerHTML = routeFocusSelect();
  // SW-063 (bug encontrado probando en staging real): renderFlotaPanel()/renderFleetManagement()
  // solo corren UNA VEZ, al construir el HTML estático inicial — antes de que initAuthGate() resuelva
  // la sesión real. driverAuthContext todavía es null en ese momento, así que el gating por rol de
  // renderFleetManagement() (agregado más arriba) nunca se re-evaluaba después del login: un chofer
  // real seguía viendo el formulario de alta aunque el código ya "supiera" que debía ocultarlo.
  // refreshFleetSelects() ya se llama desde bootstrapRealBackend() tras resolver la sesión, así que
  // es el lugar correcto para también re-dibujar esta tarjeta con el rol ya conocido.
  // SW-087: solo se redibuja el panel de alta si cambió el rol (o la pestaña); si no, se conserva lo que el usuario está escribiendo.
  const fleetManagement = $('#fleetManagement');
  const readOnlyNow = driverAuthContext?.role === 'driver';
  if (fleetManagement && (fleetManagement.classList.contains('sw-fleet-form') !== readOnlyNow)) fleetManagement.outerHTML = renderFleetManagement();
}
// SW-063 (cutover a producción, ver docs/TECHNICAL_DEBT_REGISTER.md): cuando hay backend real
// configurado, deja de ser un espejo "mejor esfuerzo" — es la única fuente de verdad. Si la
// escritura real falla, el error se muestra al usuario y la función que llamó a esto NO debe crear
// ni actualizar ningún objeto demo como si hubiera funcionado. Devuelve { ok:true, data } o
// { ok:false }. Sin backend real configurado (demo/local), el comportamiento no cambia en absoluto
// — este helper directamente no se usa en ese camino, es decisión de cada caller.
async function requireRealAdapter(promise, status, failureMessage) {
  try {
    const result = await promise;
    if (!result?.ok) {
      const raw = result?.error?.message ?? 'error desconocido';
      if (status) status.textContent = licenseErrorMessage(raw) ?? failureMessage(raw);
      return { ok: false };
    }
    return { ok: true, data: result.data };
  } catch (error) {
    if (status) status.textContent = licenseErrorMessage(error.message) ?? failureMessage(error.message);
    return { ok: false };
  }
}
// Extraído de createVehicleFromForm/createDriverFromForm (antes duplicaban la escritura dual +
// real_id linking inline) para que el wizard de configuración inicial (renderOnboardingOverlay()
// más abajo) pueda crear el primer vehículo/chofer sin reimplementar esa lógica ni depender de los
// ids del formulario de Flota, que viven en otro panel del DOM.
async function createVehicle({ unit, plate = '', maxStops = DEFAULT_MAX_STOPS, efficiency = null, fuelType = 'diesel' }, status) {
  // SW-063: con backend real configurado, la base real manda — si falla, no se crea nada en
  // pantalla (antes: el objeto demo se creaba igual y el fallo del espejo era un texto chiquito).
  if (realAdapter) {
    const result = await requireRealAdapter(
      realAdapter.createVehicle({ code: unit, plate, max_stops: maxStops, fuel_efficiency_km_per_l: efficiency, fuel_type: fuelType }),
      status,
      (message) => `No se pudo crear el vehículo en la base real: ${message}`
    );
    if (!result.ok) return null;
    const created = operationsAdapter.createVehicle({ unit, name: unit, plate, max_stops: maxStops, fuel_efficiency_km_per_l: efficiency, fuel_type: fuelType });
    created.real_id = result.data.id;
    trucks.push(created);
    refreshFleetSelects();
    return created;
  }
  const created = operationsAdapter.createVehicle({ unit, name: unit, plate, max_stops: maxStops, fuel_efficiency_km_per_l: efficiency, fuel_type: fuelType });
  trucks.push(created);
  refreshFleetSelects();
  return created;
}
async function createDriver({ name, phone = '', email } = {}, status) {
  // SW-063: mismo cambio que createVehicle() — ver ese comentario. El id real sigue siendo
  // necesario para que createDriverAccount() pueda llamar a la Edge Function sobre una fila que
  // de verdad existe en Supabase (SW-050: el email también se persiste ahí, no solo en memoria).
  if (realAdapter) {
    // SW-087: el teléfono se guarda en drivers.phone. Si la migración aún no está aplicada, se guarda el
    // conductor sin teléfono y se avisa, en vez de fallar el alta.
    let result = await requireRealAdapter(
      realAdapter.createDriver({ display_name: name, email, ...(phone ? { phone } : {}) }),
      phone ? null : status,
      (message) => `No se pudo crear el chofer en la base real: ${message}`
    );
    if (!result.ok && phone) {
      result = await requireRealAdapter(realAdapter.createDriver({ display_name: name, email }), status, (message) => `No se pudo crear el chofer en la base real: ${message}`);
      if (result.ok && status) status.textContent = 'Conductor guardado, pero el teléfono no se pudo guardar todavía (falta aplicar la migración del teléfono).';
    }
    if (!result.ok) return null;
    const created = operationsAdapter.createDriver({ name, phone, email });
    created.real_id = result.data.id;
    drivers.push(created);
    refreshFleetSelects();
    return created;
  }
  const created = operationsAdapter.createDriver({ name, phone, email });
  drivers.push(created);
  refreshFleetSelects();
  return created;
}
async function createVehicleFromForm() {
  const status = $('#fleetVehicleStatus');
  const check = validateVehicleForm({ unit: $('#fleetVehicleUnit')?.value, plate: $('#fleetVehiclePlate')?.value, maxStops: $('#fleetVehicleMaxStops')?.value, efficiency: $('#fleetVehicleEfficiency')?.value, fuelType: $('#fleetVehicleFuelType')?.value });
  if (!check.ok) { if (status) status.textContent = check.message; return; }
  const created = await createVehicle(check.values, status);
  if (!created) return; // requireRealAdapter() ya puso el mensaje de error en `status`
  const unitInput = $('#fleetVehicleUnit'); const plateInput = $('#fleetVehiclePlate'); const maxStopsInput = $('#fleetVehicleMaxStops');
  if (unitInput) unitInput.value = ''; if (plateInput) plateInput.value = ''; if (maxStopsInput) maxStopsInput.value = '20';
  const effInput = $('#fleetVehicleEfficiency'); if (effInput) effInput.value = '';
  const done = $('#fleetVehicleStatus'); if (done) done.textContent = `Camión "${created.unit}" guardado.`;
}
// SW-090: el ayuntamiento digita rendimiento (km/L) y combustible; sin rendimiento no se calcula consumo.
async function updateVehicleFromForm(vehicleId) {
  const status = $('#fleetVehicleStatus');
  const truck = trucks.find((t) => t.id === vehicleId);
  if (!truck) { if (status) status.textContent = 'No se encontró el camión.'; return; }
  const check = validateVehicleForm({ unit: truck.unit, plate: $('#fleetVehiclePlate')?.value, maxStops: $('#fleetVehicleMaxStops')?.value, efficiency: $('#fleetVehicleEfficiency')?.value, fuelType: $('#fleetVehicleFuelType')?.value });
  if (!check.ok) { if (status) status.textContent = check.message; return; }
  const { plate, maxStops, efficiency, fuelType } = check.values;
  const patch = { plate, max_stops: maxStops, fuel_efficiency_km_per_l: efficiency, fuel_type: fuelType };
  if (realAdapter && truck.real_id) {
    const result = await requireRealAdapter(realAdapter.updateVehicle(truck.real_id, patch), status, (message) => `No se pudo guardar el camión en la base real: ${message}`);
    if (!result.ok) return;
  }
  Object.assign(truck, patch);
  refreshFleetView();
  const side = $('#fleetManagement'); if (side) side.outerHTML = renderFleetManagement();
  const done = $('#fleetVehicleStatus'); if (done) done.textContent = `Camión "${truck.unit}" actualizado.`;
}
async function createDriverFromForm() {
  const status = $('#fleetDriverStatus');
  const check = validateDriverForm({ name: $('#fleetDriverName')?.value, phone: $('#fleetDriverPhone')?.value, email: $('#fleetDriverEmail')?.value });
  if (!check.ok) { if (status) status.textContent = check.message; return; }
  const created = await createDriver(check.values, status);
  if (!created) return; // requireRealAdapter() ya puso el mensaje de error en `status`
  for (const id of ['#fleetDriverName', '#fleetDriverPhone', '#fleetDriverEmail']) { const el = $(id); if (el) el.value = ''; }
  const done = $('#fleetDriverStatus'); if (done) done.textContent = created.email ? `Conductor "${created.name}" guardado. Puede entrar a la app con Google usando ${created.email}.` : `Conductor "${created.name}" guardado (sin acceso a la app hasta que tenga correo).`;
}
// SW-134: arranque guiado en 5 pasos (ayuntamiento, costos, camión, chofer, primera ruta). Los datos del ayuntamiento y los
// costos se guardan igual que en Configuración; "Completar después" deja esos dos pasos para la lista de Primeros pasos.
let onboardingProfileDone = false;
let onboardingCostsDone = false;
let onboardingForm = {};
function onboardingStep() { return currentOnboardingStep({ profileDone: onboardingProfileDone, costsDone: onboardingCostsDone, vehicle: onboardingVehicle, driver: onboardingDriver }); }
function renderOnboardingOverlay(extra = {}) { return renderOnboardingWizard({ steps: ONBOARDING_STEPS, step: onboardingStep(), values: onboardingForm, vehicleUnit: onboardingVehicle?.unit ?? '', driverName: onboardingDriver?.name ?? '', ...extra }); }
function repaintOnboarding(extra) { const overlay = $('#onboardingOverlay'); if (overlay) overlay.outerHTML = renderOnboardingOverlay(extra); }
function showOnboardingOverlay() {
  if ($('#onboardingOverlay')) return;
  // Retomar lo ya guardado: si el ayuntamiento o los costos ya existen, no se vuelven a pedir ni se muestran en blanco.
  onboardingProfileDone = isProfileConfigured(municipalityProfile);
  onboardingCostsDone = impactCostParametersConfigured;
  onboardingForm = {};
  document.body.insertAdjacentHTML('beforeend', renderOnboardingOverlay());
}
const onboardValue = (id) => document.getElementById(id)?.value ?? '';
// Si el servicio devolvió un texto técnico se cambia por uno claro; los avisos que ya son claros (p. ej. límite de camiones) se dejan.
const onboardMessage = (raw) => (/^No se pudo crear|^No se pudo guardar/.test(raw) || !raw ? friendlySaveError(raw) : raw);
async function onboardAdvance(action) {
  if (action === 'skip') {
    if (onboardingStep() === 'ayuntamiento') onboardingProfileDone = true; else onboardingCostsDone = true;
    onboardingForm = {}; repaintOnboarding(); return;
  }
  const failWith = (error) => repaintOnboarding({ error });
  if (action === 'ayuntamiento') {
    onboardingForm = { officialName: onboardValue('onboardProfileName'), email: onboardValue('onboardProfileEmail'), phone: onboardValue('onboardProfilePhone'), address: onboardValue('onboardProfileAddress') };
    const check = validateOnboardingProfile(onboardingForm);
    if (!check.valid) return failWith(check.errors.join(' '));
    // Este formulario corto no edita logo ni firmantes: se conservan los que ya existan.
    check.profile = { ...check.profile, logo: municipalityProfile.logo, signers: municipalityProfile.signers };
    const municipalityId = currentMunicipalityId();
    const client = getAuthClient();
    const result = client ? await saveMunicipalityProfile(client, municipalityId, check.profile) : profileStore.save(municipalityId, check.profile);
    if (!result.ok) return failWith(friendlySaveError(result.error?.message));
    municipalityProfile = result.profile; profileDraft = normalizeProfile(result.profile);
    onboardingProfileDone = true; onboardingForm = {};
    refreshConfigProfile(); refreshResumen(); repaintOnboarding(); return;
  }
  if (action === 'costos') {
    onboardingForm = { fuelPricePerGallon: onboardValue('onboardFuelPrice'), operatingDays: onboardValue('onboardOperatingDays'), hourlyCost: onboardValue('onboardHourlyCost') };
    const check = validateOnboardingCosts(onboardingForm);
    if (!check.valid) return failWith(check.errors.join(' '));
    const municipalityId = currentMunicipalityId();
    const values = { ...impactCostParameters, ...check.values };
    const client = getAuthClient();
    const result = client ? await saveCostParameters(client, municipalityId, values) : costParametersStore.save(municipalityId, values);
    if (!result.ok) return failWith(friendlySaveError(result.error?.message));
    impactCostParameters = result.values; impactCostParametersConfigured = true;
    refreshImpactCenter(impactCostParameters); refreshConfigCostParameters();
    onboardingCostsDone = true; onboardingForm = {}; repaintOnboarding(); return;
  }
  if (action === 'camion') {
    onboardingForm = { unit: onboardValue('onboardVehicleUnit'), plate: onboardValue('onboardVehiclePlate'), efficiency: onboardValue('onboardVehicleEfficiency'), fuelType: onboardValue('onboardVehicleFuelType'), maxStops: onboardValue('onboardVehicleMaxStops') };
    const check = validateVehicleForm(onboardingForm);
    if (!check.ok) return failWith(check.message);
    const status = { textContent: '' };
    const created = await createVehicle(check.values, status);
    if (!created) return failWith(onboardMessage(status.textContent));
    onboardingVehicle = created; onboardingForm = {}; repaintOnboarding(); return;
  }
  if (action === 'chofer') {
    onboardingForm = { driverName: onboardValue('onboardDriverName'), driverPhone: onboardValue('onboardDriverPhone'), driverEmail: onboardValue('onboardDriverEmail') };
    const check = validateDriverForm({ name: onboardingForm.driverName, phone: onboardingForm.driverPhone, email: onboardingForm.driverEmail });
    if (!check.ok) return failWith(check.message);
    const status = { textContent: '' };
    // SW-044: el correo permite crear después la cuenta de acceso del chofer (renderDriverList() lo requiere).
    onboardingDriver = await createDriver(check.values, status);
    if (!onboardingDriver) return failWith(onboardMessage(status.textContent));
    onboardingForm = {}; repaintOnboarding(); return;
  }
  // Último paso: aquí el despachador puede mandarle la app al chofer antes de pasar al mapa.
  if (action === 'ruta') finishOnboardingHandoff();
}
// SW-137: mandar al chofer el enlace de descarga de la app (WhatsApp o copiar el mensaje).
async function shareDriverApp(driver, how) {
  if (!driver) return;
  const message = driverInviteMessage({ name: driver.name, email: driver.email, link: driverAppLink(globalThis.location?.origin ?? '') });
  if (how === 'whatsapp') { window.open(whatsappInviteUrl(driver.phone, message), '_blank', 'noopener'); return; }
  try { await navigator.clipboard.writeText(message); showToast('Mensaje copiado. Pégalo en WhatsApp o donde quieras.'); }
  catch { showToast('No se pudo copiar. Usa "Enviar por WhatsApp".', { type: 'error' }); }
}
// Cierra el wizard y entrega el control al flujo de "Crear ruta" que ya existe (mismo mapa/OSRM/
// generación de paradas que usa cualquier ruta creada a mano) — nada nuevo que mantener para el
// paso 3, solo lo dejamos abierto y con el vehículo recién creado ya seleccionado.
function finishOnboardingHandoff() {
  needsOnboarding = false;
  $('#onboardingOverlay')?.remove();
  location.hash = 'operaciones/rutas';
  requestAnimationFrame(() => {
    const toggle = $('#newRouteView');
    openNewRoute();
    const vehicleSelect = $('#createRouteVehicle');
    if (vehicleSelect && onboardingVehicle) vehicleSelect.value = onboardingVehicle.id;
    const status = $('#createRouteStatus');
    if (status) status.textContent = `Vehículo "${onboardingVehicle.unit}" y chofer "${onboardingDriver.name}" listos. Dibuja al menos 2 puntos en el mapa para tu primera ruta real.`;
    toggle?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
// SW-032/SW-034: calls the supabase/functions/create-driver-account Edge Function with the
// currently signed-in session (getAuthClient(), set by auth-gate.js) — never touches service_role
// from here. Only reachable in real Supabase mode (renderDriverList() only shows the button then).
// Note this operates on real Supabase driver rows specifically — a driver registered through the
// form above only gets one once its own createDriver mirror (just above) has succeeded.
async function createDriverAccount(driverId) {
  const status = $('#fleetDriverStatus');
  const client = getAuthClient();
  if (!client) { if (status) status.textContent = 'No hay sesión de Supabase activa.'; return; }
  const driver = drivers.find((item) => item.id === driverId);
  if (!driver) return;
  if (!driver.real_id) { if (status) status.textContent = `"${driver.name}" todavía no está sincronizado con Supabase — espera a que la sincronización termine e intenta de nuevo.`; return; }
  if (status) status.textContent = `Creando cuenta de acceso para "${driver.name}"...`;
  const { data, error } = await client.functions.invoke('create-driver-account', { body: { driver_id: driver.real_id, email: driver.email } });
  if (error) { if (status) status.textContent = `No se pudo crear la cuenta: ${error.message}`; return; }
  driver.profile_id = data.profile_id;
  // SW-050 (revisión): create-driver-account now returns a temporary_password (set directly via
  // auth.admin.createUser, email_confirm:true) instead of an invite link — Supabase's invite/
  // recovery links proved unreliable in staging (instant "invalid or expired", redirect config
  // dependent). The driver logs in with this password through the existing email+password form.
  if (status) status.textContent = data.temporary_password ? `Cuenta creada para "${driver.name}". Contraseña temporal: ${data.temporary_password} — compártela con el conductor para que inicie sesión con su email y esta contraseña.` : `Cuenta creada para "${driver.name}".`;
  refreshFleetSelects();
}
// SW-050 (revisión): calls the supabase/functions/resend-driver-invite Edge Function for a driver
// who already has an account (driver.profile_id set) — resets their password to a fresh temporary
// one shown here, instead of the earlier invite-link approach (same reliability issues as above).
async function resendDriverInvite(driverId) {
  const status = $('#fleetDriverStatus');
  const client = getAuthClient();
  if (!client) { if (status) status.textContent = 'No hay sesión de Supabase activa.'; return; }
  const driver = drivers.find((item) => item.id === driverId);
  if (!driver) return;
  if (!driver.real_id) return;
  if (status) status.textContent = `Restableciendo la contraseña de "${driver.name}"...`;
  const { data, error } = await client.functions.invoke('resend-driver-invite', { body: { driver_id: driver.real_id } });
  if (error) { if (status) status.textContent = `No se pudo restablecer la contraseña: ${error.message}`; return; }
  if (status) status.textContent = `Nueva contraseña temporal para "${driver.name}": ${data.temporary_password} — compártela para que inicie sesión con su email y esta contraseña.`;
}
// SW-027: municipal_admin/supervisor/dispatcher only in real Supabase (RLS: tenant_insert_staff on
// routes and, per 202607150009_sw027_route_paths.sql, on route_paths too — same 3 roles as
// route_stops writes). This demo UI has no live Supabase session/role gating (frontend/app.js has
// always used the in-memory operationsAdapter, never createSupabaseOperationsAdapter — see
// supabase/README.md), so there's nothing here to restrict by role client-side; the restriction is
// real once this UI is pointed at Supabase.
function renderCreateRoute() {
  const availableTrucks = trucks.filter(isTruckAvailable);
  const preview = previewDraft({ points: drawnRoutePoints });
  return `<section class="sw-newroute__panel" id="createRoute">
    <div><h2 id="createRouteTitle">Nueva ruta</h2><p class="sw-newroute__sub" id="createRouteSub">Dibuja el recorrido sobre el mapa.</p></div>
    <p id="createRouteNotice" class="sw-newroute__notice" role="status" hidden></p>
    <div class="sw-newroute__field"><label for="createRouteName">Nombre de la ruta</label><input id="createRouteName" autocomplete="off"></div>
    <div class="sw-newroute__field"><label for="createRouteVehicle">Camión <span>(opcional)</span></label><select id="createRouteVehicle"><option value="">Sin camión (asignar después)</option>${availableTrucks.map((t) => `<option value="${t.id}">${t.unit}${t.plate ? ` · ${t.plate}` : ''}</option>`).join('')}</select></div>
    <div class="sw-newroute__field"><label for="createRouteStart">Hora de inicio</label><input type="time" id="createRouteStart"></div>
    <div class="sw-newroute__field"><span class="sw-newroute__label">Días en que corre</span><div id="createRouteDays">${renderDayChips({ chips: DAY_CHIPS, selected: draftDays })}</div></div>
    <label class="sw-newroute__opt"><input type="checkbox" id="createRouteOptimize"><span><strong>Optimizar el orden de las paradas</strong><small>Reordena los puntos para recorrer menos distancia.</small></span></label>
    <div id="createRoutePreview">${renderDraftPreview(preview)}</div>
    <p id="createRouteStatus" class="sw-newroute__status" role="status"></p>
    <p id="createRouteTripPreview" class="sw-newroute__status"></p>
    <div class="sw-newroute__actions"><button type="button" class="sw-rutas__btn" data-create-route="cancel">Cancelar</button><button type="button" class="sw-rutas__btn sw-rutas__btn--primary" data-create-route="finish" id="createRouteFinish">Guardar ruta</button></div>
  </section>
  <section class="sw-newroute__mapwrap">
    <div id="createRouteMap" class="sw-newroute__map" role="application" aria-label="Dibujar trazo de ruta nueva"></div>
    <div class="sw-newroute__tools" role="toolbar" aria-label="Herramientas del trazo"><button type="button" aria-pressed="true" aria-label="Dibujar" class="sw-newroute__tool sw-newroute__tool--on">✎</button><button type="button" aria-label="Deshacer último punto" class="sw-newroute__tool" data-create-route="undo">↶</button><button type="button" aria-label="Borrar todo" class="sw-newroute__tool" data-create-route="clear">🗑</button></div>
    <p class="sw-newroute__hint">Toca el mapa para añadir un punto. Arrastra un punto para moverlo.</p>
  </section>`;
}
// SW-044 (revisión tras pruebas en staging): el flujo principal es 100% del chofer — "Iniciar
// recorrido" arranca la ruta Y prende el GPS real en un solo toque; "Finalizar recorrido" la
// completa Y apaga el GPS. Admin/dispatcher conservan sus propios botones en
// renderRouteDetail() (startAction/completeAction) como respaldo para una emergencia (chofer sin
// señal, celular sin batería) — esos NUNCA deben tocar el GPS de otra persona, por eso son
// atributos [data-driver-*] separados con sus propios handlers (driverStartRoute()/
// driverCompleteRoute() más abajo), no los mismos [data-start-route]/[data-complete-route] que usa
// el panel de admin.
function driverRouteLifecycleControl(truck) {
  const route = truck?.routeId ? routeById(truck.routeId) : null;
  if (!route) return '';
  if (route.status === 'assigned') return `<div class="controls"><button type="button" class="btn-primary" data-driver-start-route="${route.id}">Iniciar recorrido</button></div>`;
  if (['started', 'in_progress', 'delayed'].includes(route.status)) return `<div class="sw-field"><label class="sw-field__label" for="driverFuelLiters">Galones de combustible cargados (opcional)</label><input class="sw-field__control" id="driverFuelLiters" name="driverFuelLiters" type="text" inputmode="decimal" aria-describedby="driverFuelHint" autocomplete="off"><p class="sw-field__hint" id="driverFuelHint">Si cargaste combustible en este recorrido, escribe los galones. Ejemplo: 5,5</p></div><div class="controls"><button type="button" class="btn-primary" data-driver-complete-route="${route.id}">Finalizar recorrido</button></div>`;
  return '';
}
function renderDriverMobile() {
  const truck = trucks.find((item) => item.id === driverVehicleId);
  // Defensivo (Codex review PR #54): driverVehicleId puede quedar en null cuando el wizard de
  // onboarding vacía trucks para un municipio real recién conectado — sin esto, un truck.state
  // sobre undefined tumbaría esta vista si algo la volviera a invocar antes de que exista un
  // vehículo real.
  const routeInfoLine = truck ? `${pill(truck.state)} ${routeName(truck.routeId)} · ${truck.progress}% completado` : 'Sin vehículo real asignado todavía.';
  return `<div class="mobile" id="driverMobile">
    <select id="driverVehicleSelect" aria-label="Vehículo del conductor">${trucksWithRoute.map((t) => `<option value="${t.id}" ${t.id === driverVehicleId ? 'selected' : ''}>${t.unit}</option>`).join('')}</select>
    <p id="driverRouteInfo">${routeInfoLine}</p>
    <div id="driverRouteLifecycleControl">${driverRouteLifecycleControl(truck)}</div>
    <p id="driverConnectionStatus" role="status" class="sw-field__hint"></p>
    <p id="driverStopsProgress"></p>
    <div id="driverMap" class="real-map driver-map" role="application" aria-label="Posición y trazo del vehículo (demo)"></div>
    <p class="demo">${simulationPrefix}trazo histórico vía polling cada ${DRIVER_POLL_INTERVAL_MS / 1000}s (sin Realtime, ver docs/TECHNICAL_DEBT_REGISTER.md #14)</p>
    ${renderPhoneGpsModeControl()}
    ${backendMode !== 'DEMO_ONLY' ? renderDriverGpsControl() : ''}
  </div>`;
}
// SW-029 fase 1: available regardless of backendMode (unlike renderDriverGpsControl() below,
// gated to a real backend) — this toggle only ever touches the local demo positionHistory store,
// never Supabase, so it works the same in DEMO_ONLY. "Simulado" stays the default option/selected
// state on every render, so a page load/re-render never silently switches a driver into phone mode.
function renderPhoneGpsModeControl() {
  return `<div class="controls"><label>Posición <select id="driverGpsModeSelect" aria-label="Modo de posición del conductor">
    <option value="simulado" ${driverGpsMode === 'simulado' ? 'selected' : ''}>Simulado</option>
    <option value="phone" ${driverGpsMode === 'phone' ? 'selected' : ''}>GPS del teléfono</option>
  </select></label></div><p id="phoneGpsStatus" class="demo"></p>`;
}
function renderDriverGpsControl() {
  return `<div class="controls"><button type="button" class="btn-primary" data-driver-gps="${driverGpsWatchId ? 'stop' : 'start'}">${driverGpsWatchId ? 'Detener GPS' : 'Compartir mi ubicación real'}</button></div><p id="driverGpsStatus" class="demo"></p>`;
}
// Roadmap item 3 ("GPS real"): opt-in — only reachable via the button above, which only renders
// once a real backend is configured (backendMode !== 'DEMO_ONLY'). Persists the driver's own
// browser/phone location to Supabase (source: browser_geolocation); does not touch the simulation
// engine or any map rendering (drawDriverPositions/drawMapLayers stay demo-driven, by design —
// showing real GPS on a live map is a separate, later milestone).
// SW-083: estado de conexión visible (texto claro) con las posiciones pendientes de la cola.
async function refreshDriverConnectionStatus() {
  const el = $('#driverConnectionStatus');
  if (!el) return;
  const pending = driverTelemetrySession ? await driverTelemetrySession.pendingCount() : 0;
  el.textContent = connectionStatusText({ online: navigator.onLine !== false, pending });
}
async function startDriverGps() {
  const status = $('#driverGpsStatus');
  if (driverGpsWatchId != null || driverBackgroundBridge) return;
  const nativePlugin = globalThis.SmartWasteBackgroundGeolocation;
  if (nativePlugin) {
    if (!realAdapter || !driverAuthContext) { if (status) status.textContent = 'El GPS requiere una sesión conectada a Supabase.'; return; }
    let notificationPermission;
    try { notificationPermission = await globalThis.SmartWasteLocalNotifications?.requestPermissions?.(); }
    catch (error) { if (status) status.textContent = `No se pudo solicitar permiso de notificaciones: ${error.message}`; return; }
    if (notificationPermission && notificationPermission.display !== 'granted') {
      if (status) status.textContent = 'Activa las notificaciones de SmartWaste para registrar el recorrido en segundo plano.';
      return;
    }
    if (status) status.textContent = 'Buscando tu vehículo asignado…';
    const queue = createPersistentTelemetryQueue({ storage: localStorage });
    const deviceId = getOrCreateDriverDeviceId(localStorage);
    const telemetry = createTelemetryIngestionAdapter(getAuthClient(), { municipality_id: driverAuthContext.municipality_id });
    const session = await createDriverTelemetrySession({
      profileId: driverAuthContext.user_id,
      municipalityId: driverAuthContext.municipality_id,
      deviceId,
      operationsAdapter: createOfflineAssignmentAdapter(realAdapter, { getCached: () => driverOfflineAssignment, isOnline: () => navigator.onLine !== false }),
      ingestionAdapter: telemetry,
      batchAdapter: realAdapter, // SW-083: lotes a ingest_positions
      queue
    });
    if (!session.ok) { if (status) status.textContent = session.error.code === 'NO_ACTIVE_ROUTE_ASSIGNED' ? 'No tienes un vehículo asignado en una ruta activa. Contacta a tu supervisor.' : `No se pudo activar el GPS: ${session.error.message}`; return; }
    driverTelemetrySession = session;
    driverBackgroundBridge = createDriverBackgroundBridge({
      plugin: nativePlugin,
      onLocation: async (location) => {
        // SW-098: el punto del mapa sale del GPS nativo (el WebView a veces no entrega posiciones).
        const shown = location?.coords ?? location;
        driverController?.setPosition?.({ latitude: shown?.latitude, longitude: shown?.longitude, accuracy: shown?.accuracy });
        const result = await session.capture(location, { correlation_id: crypto.randomUUID() });
        if (result.ok && result.queued) await session.reconnect();
        refreshDriverConnectionStatus();
        const currentStatus = $('#driverGpsStatus');
        if (currentStatus) currentStatus.textContent = result.ok ? 'GPS activo · recorrido registrándose en segundo plano.' : `No se pudo guardar la ubicación: ${result.error?.message ?? 'error desconocido'}`;
      },
      onError: (error) => {
        const currentStatus = $('#driverGpsStatus');
        if (currentStatus) currentStatus.textContent = `No se pudo obtener tu ubicación: ${error.message ?? error.code ?? 'error desconocido'}`;
        if (error.code === 'NOT_AUTHORIZED') stopDriverGps();
      }
    });
    try {
      await session.reconnect();
      driverGpsWatchId = await driverBackgroundBridge.start();
      session.startHeartbeat(); // SW-083: latido cada 30 s aunque el camión esté quieto
    } catch (error) {
      await driverBackgroundBridge.stop();
      session.stop();
      driverBackgroundBridge = null;
      driverTelemetrySession = null;
      if (status) status.textContent = `No se pudo activar el GPS en segundo plano: ${error.message}`;
      return;
    }
    driverOnlineHandler = async () => { await driverTelemetrySession?.reconnect(); refreshDriverConnectionStatus(); };
    driverOfflineHandler = () => refreshDriverConnectionStatus();
    window.addEventListener('online', driverOnlineHandler);
    window.addEventListener('offline', driverOfflineHandler);
    refreshDriverConnectionStatus();
    if (status) status.textContent = 'GPS activo · recorrido registrándose en segundo plano.';
    const button = document.querySelector('[data-driver-gps]');
    if (button) { button.dataset.driverGps = 'stop'; button.textContent = 'Detener GPS'; }
    return;
  }
  if (!navigator.geolocation) { if (status) status.textContent = 'Este navegador no soporta geolocalización.'; return; }
  if (!realAdapter || !driverAuthContext) { if (status) status.textContent = 'GPS real requiere una sesión conectada a Supabase.'; return; }
  if (status) status.textContent = 'Buscando tu vehículo asignado…';
  const assignment = await realAdapter.findOwnVehicleAssignment(driverAuthContext.user_id);
  if (!assignment.ok) { if (status) status.textContent = `No se pudo activar el GPS real: ${assignment.error.message}`; return; }
  const vehicleId = assignment.data.vehicle_id;
  const routeRunId = assignment.data.route_run_id;
  const client = getAuthClient();
  const telemetry = createTelemetryIngestionAdapter(client, { municipality_id: driverAuthContext.municipality_id });
  let lastSentAt = 0;
  driverGpsWatchId = navigator.geolocation.watchPosition(async (geoPosition) => {
    const now = Date.now();
    if (!shouldSendPosition(lastSentAt, now)) return;
    lastSentAt = now;
    const position = positionFromGeolocationEvent(geoPosition, {
      vehicle_id: vehicleId,
      municipality_id: driverAuthContext.municipality_id,
      route_run_id: routeRunId
    });
    const write = telemetry.ingest(position);
    driverGpsPendingWrites.add(write);
    let result;
    try { result = await write; }
    finally { driverGpsPendingWrites.delete(write); }
    const currentStatus = $('#driverGpsStatus');
    if (currentStatus) currentStatus.textContent = result.ok ? `Última posición real enviada: ${new Date().toLocaleTimeString()}` : `No se pudo enviar la posición real: ${result.error?.message ?? 'error desconocido'}`;
  }, (error) => {
    const currentStatus = $('#driverGpsStatus');
    if (currentStatus) currentStatus.textContent = `No se pudo obtener tu ubicación: ${error.message}`;
    stopDriverGps();
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 });
  const button = document.querySelector('[data-driver-gps]');
  if (button) { button.dataset.driverGps = 'stop'; button.textContent = 'Detener GPS'; }
}
async function stopDriverGps({ flush = false } = {}) {
  if (driverBackgroundBridge) {
    await driverBackgroundBridge.stop({ flush });
    if (flush) await driverTelemetrySession?.reconnect();
    driverTelemetrySession?.stop();
    driverBackgroundBridge = null;
    driverTelemetrySession = null;
    if (driverOnlineHandler) window.removeEventListener('online', driverOnlineHandler);
    if (driverOfflineHandler) window.removeEventListener('offline', driverOfflineHandler);
    driverOnlineHandler = null;
    driverOfflineHandler = null;
  } else if (driverGpsWatchId != null) navigator.geolocation.clearWatch(driverGpsWatchId);
  driverGpsWatchId = null;
  if (flush && driverGpsPendingWrites.size) await Promise.allSettled([...driverGpsPendingWrites]);
  const button = document.querySelector('[data-driver-gps]');
  if (button) { button.dataset.driverGps = 'start'; button.textContent = 'Compartir mi ubicación real'; }
}
// SW-029 fase 1: best-effort Wake Lock while "GPS del teléfono" is active, so the phone's screen
// doesn't sleep mid-route and drop the watchPosition() callback. Feature-detected — silently no-ops
// on a browser without support (Safari/iOS as of this writing), never surfaced as an error to the
// driver (rule 5: this must never block the rest of the view).
async function requestPhoneWakeLock() {
  if (!('wakeLock' in navigator)) return;
  try { phoneWakeLock = await navigator.wakeLock.request('screen'); }
  catch { phoneWakeLock = null; }
}
async function releasePhoneWakeLock() {
  if (!phoneWakeLock) return;
  try { await phoneWakeLock.release(); } catch { /* already released (e.g. tab hidden) — fine */ }
  phoneWakeLock = null;
}
// SW-029 fase 1: "GPS del teléfono" for the driver's own map — see shared/phone-gps.js and
// docs/SW029_PHONE_GPS_FASE1.md. Unlike startDriverGps() above (dispatcher-facing, writes to
// Supabase), this only ever records into the local positionHistory demo store — same adapter path
// drawDriverPositions()/tickDriverTelemetry() already use for the simulated trail — so it works
// with no backend configured at all. Never persists to vehicle_positions in this fase (explicit,
// see point 9 of the fase-1 scope in docs/SW029_PHONE_GPS_FASE1.md).
function startPhoneGps() {
  const status = $('#phoneGpsStatus');
  const truck = trucks.find((item) => item.id === driverVehicleId);
  if (!truck) return;
  if (!navigator.geolocation) {
    if (status) status.textContent = 'Este navegador no soporta geolocalización — se mantiene el modo simulado.';
    driverGpsMode = 'simulado';
    syncDriverGpsModeSelect();
    return;
  }
  phoneGpsActiveVehicleIds.add(truck.id);
  requestPhoneWakeLock();
  if (status) status.textContent = 'Buscando señal GPS…';
  phoneGpsWatchId = navigator.geolocation.watchPosition((geoPosition) => {
    const currentStatus = $('#phoneGpsStatus');
    const accuracy = geoPosition.coords.accuracy;
    // Discard rather than draw a misleading position — the driver still sees why nothing moved.
    if (!isAccuracyAcceptable(accuracy)) {
      const detail = Number.isFinite(accuracy) ? `precisión ${Math.round(accuracy)}m` : 'sin dato de precisión';
      if (currentStatus) currentStatus.textContent = `Señal débil (${detail}) — esperando mejor señal…`;
      return;
    }
    const now = Date.now();
    if (!shouldSendPhonePing(lastPhonePingAt, now)) return;
    lastPhonePingAt = now;
    positionHistory.record(buildPhoneGpsPing(geoPosition, { vehicle_id: truck.id }));
    if (currentStatus) currentStatus.textContent = `GPS activo · precisión ${Math.round(accuracy)}m`;
    if (driverVehicleId === truck.id) drawDriverPositions();
  }, (error) => {
    const currentStatus = $('#phoneGpsStatus');
    if (!currentStatus) return;
    // Explicit per-case messages (point 3 of the fase-1 scope) instead of one generic failure —
    // these are the 3 standard GeolocationPositionError codes, same numbering the spec defines.
    if (error.code === 1) {
      currentStatus.textContent = 'Permiso de ubicación denegado. Habilitalo en la configuración del navegador para usar el GPS del teléfono.';
      // Codex review (PR #87, P2): PERMISSION_DENIED is terminal — the browser stops calling this
      // watch back at all once denied, so leaving driverGpsMode/phoneGpsActiveVehicleIds/the Wake
      // Lock as "active" would strand the simulator paused and the screen held awake for a watch
      // that can never produce another position, with the selector still claiming phone mode is on.
      // POSITION_UNAVAILABLE/TIMEOUT (below) aren't torn down: watchPosition keeps retrying those on
      // its own and can still recover.
      stopPhoneGps();
      driverGpsMode = 'simulado';
      syncDriverGpsModeSelect();
      drawDriverPositions();
    }
    else if (error.code === 2) currentStatus.textContent = 'GPS no disponible en este momento (sin señal).';
    else if (error.code === 3) currentStatus.textContent = 'Tiempo de espera agotado buscando señal GPS.';
    else currentStatus.textContent = `No se pudo obtener tu ubicación: ${error.message}`;
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 });
}
function stopPhoneGps() {
  if (phoneGpsWatchId != null) navigator.geolocation.clearWatch(phoneGpsWatchId);
  phoneGpsWatchId = null;
  phoneGpsActiveVehicleIds.clear();
  releasePhoneWakeLock();
  if (driverAccuracyLayer) { driverAccuracyLayer.remove(); driverAccuracyLayer = null; }
}
// A page re-render (e.g. switching driver vehicle) rebuilds #driverGpsModeSelect from
// driverGpsMode — this only matters for the one case where startPhoneGps() itself forces the mode
// back to 'simulado' (no geolocation support) without a full re-render already having happened.
function syncDriverGpsModeSelect() {
  const select = document.getElementById('driverGpsModeSelect');
  if (select) select.value = driverGpsMode;
}
function setDriverGpsMode(mode) {
  if (mode === driverGpsMode) return;
  stopPhoneGps();
  driverGpsMode = mode;
  if (mode === 'phone') startPhoneGps();
  const status = $('#phoneGpsStatus');
  if (mode === 'simulado' && status) status.textContent = '';
  drawDriverPositions(); // immediate redraw — marker color/accuracy circle shouldn't wait up to DRIVER_POLL_INTERVAL_MS
}
// Ítem #12 de docs/TECHNICAL_DEBT_REGISTER.md: la vista móvil del conductor vivía embebida como un
// <div class="mobile"> de unas pocas líneas dentro de renderMunicipal() — sin sección propia ni
// enlace de navegación propio, a pesar de que el README la promete como una vista dedicada. Ahora
// es su propia <section id="conductor">, con el mismo contenido (renderDriverMobile() sin cambios)
// solo movido a un lugar de primer nivel, gateado a los mismos roles que ya veían Municipal
// (municipal_admin/dispatcher/driver — frontend/auth-gate.js's SECTION_ROLES).
// SW-094: ya no se usa en la web (los choferes usan la app del celular). Queda como deuda técnica: renderDriverMobile() y el simulador.
function renderDriverSection() { return `<section id="conductor" class="section card"><h2>Vista móvil conductor</h2><p class="demo">${demoPrefix}Posición y trazo del vehículo asignado.</p>${renderDriverMobile()}</section>`; }
// SW-054: every route row shared the exact same flat background (only the currently-selected one
// stood out) — the Project Owner reported the list was hard to scan. `route-status-${status}` adds
// a left-border tint per status (CSS, `.list.compact .row[class*="route-status-"]`), reusing the
// same status keyword `pill()` already renders (no new vocabulary, just a second surface for it).
// SW-086: la tabla de Rutas del diseño Mando. Cada fila conserva data-route (selectRoute/markSelection) y se
// recalcula con el filtro activo; los items ya vienen filtrados por búsqueda/sector.
function routeListItem(route) {
  const truck = trucks.find((item) => item.routeId === route.id);
  const unit = truck?.unit ?? (route.truckId && route.truckId !== 'Sin asignar' ? route.truckId : null);
  return {
    id: route.id, name: route.name, status: route.status, unit,
    driverName: truck?.driverId ? driverName(truck.driverId) : null,
    stopsCount: route.stops, lengthMeters: route.distanceKm ? route.distanceKm * 1000 : 0,
    startTime: route.startTime ?? null, days: route.days ?? null, lastCompletedAt: route.lastCompletedAt ?? null
  };
}
function renderRoutes(items) {
  const rows = buildRouteRows(items.map(routeListItem));
  return renderRoutesTable({ rows: filterRows(rows, routeFilter), selectedId: rutasFocusRoute()?.id ?? null });
}
function routesHeaderLine() {
  const rows = buildRouteRows(routes.map(routeListItem));
  return headerText({ count: rows.length, municipality: pilotMunicipality.name, demo: !realAdapter });
}
function renderRoutesChips() {
  const rows = buildRouteRows(routes.map(routeListItem));
  return renderFilterChips({ filters: FILTERS, filter: routeFilter, counts: countByFilter(rows) });
}
// SW-086: tarjeta de la ruta seleccionada (junto al mini mapa). La fila que se ve marcada es la de rutasFocusId.
function rutasFocusRoute() { return routeById(rutasFocusId) ?? routes[0] ?? null; }
function renderRutasCard() {
  const route = rutasFocusRoute();
  if (!route) return '<p class="sw-rutas__muted">Selecciona una ruta para ver su resumen.</p>';
  const minutes = Number.isFinite(Number(route.estimatedMinutes)) && route.estimatedMinutes !== '' ? Number(route.estimatedMinutes) : Math.round((route.stops ?? 0) * 2.5);
  const km = route.distanceKm ? `${String(route.distanceKm).replace('.', ',')} km` : '—';
  const when = `${formatTimeOfDay(route.startTime) ?? 'Sin hora'} · ${formatDays(route.days)}`;
  return `<h3>${escapeHtmlText(route.name)}</h3><p class="sw-rutas__muted">${route.stops ?? 0} paradas · ${km} · tiempo estimado ${minutes ? `${minutes} min` : '—'}</p><p class="sw-rutas__muted">Sale: ${escapeHtmlText(when)}</p><div class="sw-rutas__actions"><button type="button" class="sw-rutas__btn" data-route-edit="${escapeHtmlText(route.id)}">Editar</button><button type="button" class="sw-rutas__btn" data-route-open="${escapeHtmlText(route.id)}">Asignar</button></div>`;
}
let rutasMiniMap = null; let rutasMiniLine = null;
function drawRutasMiniMap() {
  const el = $('#rutasMiniMap'); const route = rutasFocusRoute();
  if (!el || !route) return;
  loadLeaflet().then((L) => {
    if (!rutasMiniMap || rutasMiniMap.getContainer() !== el) {
      rutasMiniMap = L.map(el, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, keyboard: false }).setView(pilotMunicipality.center, pilotMunicipality.zoom);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(rutasMiniMap);
    }
    if (rutasMiniLine) rutasMiniLine.remove();
    const path = routeGeometry(route.id);
    rutasMiniLine = path.length > 1 ? L.polyline(path, { color: getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim() || '#0f7b4f', weight: 4 }).addTo(rutasMiniMap) : null;
    rutasMiniMap.invalidateSize();
    if (rutasMiniLine) rutasMiniMap.fitBounds(rutasMiniLine.getBounds(), { padding: [16, 16] });
  }).catch(() => { el.classList.add('fallback-active'); });
}
function focusRutasRoute(id) { rutasFocusId = id; refreshRoutesList(); }
function setCreateRouteMode(route) {
  editingRouteId = route ? route.id : null; editingBefore = null; createRouteLocked = false;
  const set = (id, text) => { const el = $(id); if (el) el.textContent = text; };
  set('#createRouteTitle', route ? 'Editar ruta' : 'Nueva ruta');
  set('#createRouteSub', route ? 'Cambia los datos o corrige el trazo sobre el mapa.' : 'Dibuja el recorrido sobre el mapa.');
  set('#createRouteFinish', route ? 'Guardar cambios' : 'Guardar ruta');
  const notice = $('#createRouteNotice'); if (notice) { notice.hidden = true; notice.textContent = ''; }
  $('#createRoute')?.classList.remove('sw-newroute__panel--locked');
  if (!route) resetCreateRouteForm();
}
// SW-086c: "Nueva ruta" siempre abre el formulario vacío, también después de editar o cancelar una edición.
function resetCreateRouteForm() {
  const nameEl = $('#createRouteName'); if (nameEl) nameEl.value = '';
  const startEl = $('#createRouteStart'); if (startEl) startEl.value = '';
  const optimizeEl = $('#createRouteOptimize'); if (optimizeEl) optimizeEl.checked = false;
  draftDays = [];
  const daysEl = $('#createRouteDays'); if (daysEl) daysEl.innerHTML = renderDayChips({ chips: DAY_CHIPS, selected: draftDays });
  const vehicleEl = $('#createRouteVehicle');
  if (vehicleEl) vehicleEl.innerHTML = `<option value="">Sin camión (asignar después)</option>${trucks.filter(isTruckAvailable).map((t) => `<option value="${t.id}">${t.unit}${t.plate ? ` · ${t.plate}` : ''}</option>`).join('')}`;
  drawnRoutePoints = clearPoints();
  redrawCreateRouteTrace();
  const status = $('#createRouteStatus'); if (status) status.textContent = '';
  const trip = $('#createRouteTripPreview'); if (trip) trip.textContent = '';
}
function openEditRoute(routeId) {
  const route = routeById(routeId); if (!route) return;
  openNewRoute();
  setCreateRouteMode(route);
  const geo = canEditGeometry(route);
  createRouteLocked = !geo.ok;
  const points = routeGeometry(route.id);
  const currentTruck = trucks.find((t) => t.id === route.truckId || t.unit === route.truckId || (route.truckId && t.routeId === route.id));
  editingBefore = initialEditValues(route, points, { vehicleId: currentTruck?.id ?? '' });
  const nameEl = $('#createRouteName'); if (nameEl) nameEl.value = editingBefore.name;
  const startEl = $('#createRouteStart'); if (startEl) startEl.value = editingBefore.startTime;
  draftDays = editingBefore.days.slice();
  const daysEl = $('#createRouteDays'); if (daysEl) daysEl.innerHTML = renderDayChips({ chips: DAY_CHIPS, selected: draftDays });
  const sel = $('#createRouteVehicle');
  if (sel) {
    const list = trucks.filter((t) => isTruckAvailable(t) || t.id === currentTruck?.id);
    sel.innerHTML = `<option value="">${currentTruck ? 'Sin cambios' : 'Sin camión (asignar después)'}</option>${list.map((t) => `<option value="${t.id}">${t.unit}${t.plate ? ` · ${t.plate}` : ''}</option>`).join('')}`;
    sel.value = currentTruck?.id ?? '';
  }
  drawnRoutePoints = points.map((p) => p.slice());
  if (createRouteLocked) {
    const notice = $('#createRouteNotice'); if (notice) { notice.textContent = geo.message; notice.hidden = false; }
    $('#createRoute')?.classList.add('sw-newroute__panel--locked');
  }
  redrawCreateRouteTrace();
  if (createRouteMapReady && drawnRoutePoints.length > 1) requestAnimationFrame(() => { createRouteMap.invalidateSize(); createRouteMap.fitBounds(drawnRoutePoints, { padding: [40, 40] }); });
}
function openNewRoute() { setCreateRouteMode(null); $('#rutasView')?.setAttribute('hidden', ''); const v = $('#newRouteView'); if (v) v.hidden = false; if (createRouteMapReady) requestAnimationFrame(() => createRouteMap.invalidateSize()); $('#createRouteName')?.focus(); }
function closeNewRoute() { setCreateRouteMode(null); const v = $('#newRouteView'); if (v) v.hidden = true; $('#rutasView')?.removeAttribute('hidden'); refreshRoutesList(); }
function escapeHtmlText(value) { return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function refreshRoutesList() {
  const list = $('#routeList'); if (list) list.innerHTML = renderRoutes(routes);
  const chips = $('#routesChips'); if (chips) chips.innerHTML = renderRoutesChips();
  const sub = $('#routesHeaderText'); if (sub) sub.textContent = routesHeaderLine();
  const card = $('#rutasCard'); if (card) card.innerHTML = renderRutasCard();
  drawRutasMiniMap();
}
// SW-058: real citizen reports get their own block (only ever populated when a real backend is
// connected — hydrateCitizenReports()) instead of being merged into the existing "Incidencias
// abiertas" block, which stays 100% demo (`incidents` array — an unrelated concept, see
// docs/TECHNICAL_DEBT_REGISTER.md #23). Keeps the demo path byte-identical (rule 5).
//
// Codex review (PR #75, P1): #supervisor is only ever visible to role 'supervisor'
// (frontend/auth-gate.js's SECTION_ROLES), but that's CSS-only gating — it doesn't stop
// hydrateCitizenReports() from fetching report data (description, folio) into a driver's or
// dispatcher's browser/module state regardless. The actual restriction has to live in
// hydrateCitizenReports() itself (role check before the fetch even happens), not here — this
// function only decides what to render *given* whatever realCitizenReports already holds. Always
// renders the wrapping div (even empty) so refreshCitizenReportsBlock() below always has an
// element to replace, regardless of backendMode/role at the time #supervisor was last built.
function renderCitizenReportsBlock() {
  if (backendMode === 'DEMO_ONLY') return '<div id="citizenReportsBlock"></div>';
  return `<div id="citizenReportsBlock"><h3>Reportes ciudadanos reales</h3>${realCitizenReports.length ? realCitizenReports.map((report) => `<article class="row"><div><strong>${escapeHtml(report.type)}</strong><br>Folio ${escapeHtml(report.folio)}${report.description ? ` · ${escapeHtml(report.description)}` : ''}</div><div>${pill('open')}<button class="btn-primary" data-resolve-citizen-report="${report.id}">Marcar resuelto</button></div></article>`).join('') : '<p>Sin reportes ciudadanos reales pendientes.</p>'}</div>`;
}
// Codex review (PR #75, P2): hydrateCitizenReports() only ran once, at login bootstrap — a report
// submitted afterward never appeared without a full page reload. Re-fetches + re-renders just this
// block (not the whole #supervisor section, which would re-trigger showSection() and risk a loop
// with the hook in showSection() below that calls this on every entry into "supervisor").
async function refreshCitizenReportsBlock() {
  await hydrateCitizenReports();
  const el = document.getElementById('citizenReportsBlock');
  if (el) el.outerHTML = renderCitizenReportsBlock();
}
function renderSupervisor() {
  const pendingVerification = routes.filter((route) => route.status === 'completed');
  const openIncidents = incidents.filter((incident) => incident.status !== 'Cerrada');
  return `<section id="supervisor" class="section card"><h2>Panel de supervisor</h2><p class="demo">${demoPrefix}Verificación de rutas completadas y gestión de incidencias. "Verificar" ruta escribe contra Supabase cuando hay backend real conectado; "Marcar resuelta" una incidencia demo sigue siendo solo local, pero los reportes ciudadanos reales (abajo) sí escriben contra Supabase.</p><div class="panel-grid">
    <div><h3>Rutas pendientes de verificación</h3>${pendingVerification.length ? pendingVerification.map((route) => `<article class="row"><div><strong>${route.name}</strong><br>${route.sectors.join(' · ')} · ${route.progress}% completado</div><div>${pill('completed')}<button class="btn-primary" data-verify-route="${route.id}">Verificar</button></div></article>`).join('') : '<p>No hay rutas completadas pendientes de verificación.</p>'}</div>
    <div><h3>Incidencias abiertas</h3>${openIncidents.length ? openIncidents.map((incident) => `<article class="row"><div><strong>${incident.type}</strong><br>${incident.sector} · ${incident.priority}</div><div>${pill('open')}<button class="btn-primary" data-resolve-incident="${incident.code}">Marcar resuelta</button></div></article>`).join('') : '<p>Sin incidencias abiertas.</p>'}</div>
    ${renderCitizenReportsBlock()}
  </div></section>`;
}
// SW-101: Ciudadanía es la vista a pantalla completa del mapa en vivo + calendario de rutas (los monta
// syncCitizenLive() al entrar). Reportar incidencia y consultar estado viven ahora en Incidencias.
function citizenLiveConfig() {
  const cfg = readSupabaseConfig();
  const municipality_id = sessionMunicipalityId();
  return cfg?.url && cfg?.anonKey && municipality_id ? { ...cfg, municipality_id } : null;
}
function renderCitizen() {
  // SW-112: en producción Ciudadanía es el mapa en vivo con el calendario real de rutas; sin consulta ni avisos de demostración.
  const info = HIDE_DEMO ? '' : `<div class="sw-citizen__info"><div><h3>Consulta de recogida</h3><select id="citizenSector">${sectors.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}</select><p id="pickupResult"></p></div><div><h3>Avisos municipales</h3>${notifications.map((n) => `<div class="row">🔔 ${n}</div>`).join('')}</div></div><p class="demo">${demoNotice}</p>`;
  return `<section id="ciudadania" class="section card sw-citizen"><div id="citizenLiveRoot">${citizenLiveConfig() ? '' : renderCitizenLiveDemo()}</div>${info}</section>`;
}
// SW-101: formulario de reporte ciudadano y consulta de folio, ahora dentro de Incidencias. Las opciones de sector salen de
// los sectores reales cuando ya cargaron (el panel se vuelve a pintar tras el login real).
function incidentSectorOptions() {
  return (realSectors.length ? realSectors : sectors).map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
}
function renderCitizenReportBlock() {
  return `<div class="sw-incident-intake"><form id="incidentForm"><h3>Reportar incidencia</h3><select name="type"><option>Basura no recogida</option><option>Vertedero improvisado</option></select><select name="sector" id="incidentSector">${incidentSectorOptions()}</select><textarea name="description" aria-label="${HIDE_DEMO ? 'Descripción' : 'Descripción demo'}" placeholder="${HIDE_DEMO ? 'Descripción' : 'Descripción demo'}"></textarea><input id="manualAddress" name="address" aria-label="Dirección manual si no usa GPS" placeholder="Dirección manual si no usa GPS"><button type="button" id="useGeo">Usar ubicación GPS del navegador</button><p id="geoStatus" class="demo">GPS requiere permiso del usuario.</p><input id="evidence" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" aria-label="${HIDE_DEMO ? 'Adjuntar evidencia' : 'Adjuntar evidencia demo'}"><p id="evidencePreview" class="demo">Evidencia local; no upload real verificado.</p><button class="btn-primary">Obtener folio</button><p id="folio"></p></form><div><h3>Consultar estado</h3><input id="folioSearch" value="${HIDE_DEMO ? '' : 'SW-FOLIO-1001'}" placeholder="${HIDE_DEMO ? 'Folio' : ''}"><button id="checkFolio">Consultar</button><p id="folioStatus"></p>${HIDE_DEMO ? '' : '<h3>Futura relación</h3><p>Preparado para Chatbot Municipal: preguntas frecuentes, folios y avisos por sector.</p>'}</div></div>`;
}

const money = (value) => `RD$ ${Number(value).toLocaleString('es-DO', { maximumFractionDigits: 0 })}`;
const num = (value, suffix = '') => `${Number(value).toLocaleString('es-DO', { maximumFractionDigits: 1 })}${suffix}`;
function bar(value, max = 100) { return `<span class="mini-bar"><i style="width:${Math.min(100, Math.max(0, (value / max) * 100))}%"></i></span>`; }
// UX cleanup (SW-037): Impacto y Ahorros dumped ~50 piezas de contenido (34 tarjetas KPI + 4
// artículos de resumen + supuestos + economía + gráficos + antes/después + lectura de sectores) en
// un solo scroll continuo — la mayor fuente de "demasiada data en pantalla". Reorganizado en 4
// pestañas de nivel superior (mismo patrón ops-nav/ops-tab que ya usa Operaciones) para que solo se
// vea una porción enfocada a la vez; los filtros quedan fuera de las pestañas porque afectan a las 4.
// impactTab/impactKpiGroup son estado de módulo (no del hash, a diferencia de las sub-vistas de
// Operaciones) porque esta sección no necesita enlaces profundos propios — mismo patrón que
// selectedRouteId.
const IMPACT_TABS = ['resumen', 'uso', 'metricas', 'economia', 'analisis'];
const IMPACT_TAB_LABELS = { resumen: 'Resumen', uso: 'Uso', metricas: 'Métricas', economia: 'Economía', analisis: 'Análisis' };
let impactTab = IMPACT_TABS[0];
const IMPACT_KPI_GROUPS = [
  { id: 'servicio', label: 'Servicio', build: (m) => [
    ['Rutas planificadas', m.routes.planned], ['Asignadas', m.routes.assigned], ['Iniciadas', m.routes.started], ['En progreso', m.routes.inProgress], ['Retrasadas', m.routes.delayed], ['Completadas', m.routes.completed], ['Verificadas', m.routes.verified], ['Cumplimiento', `${m.routes.complianceRate}%`], ['Puntualidad', `${m.routes.punctualityRate}%`], ['Progreso promedio', `${m.routes.progressAverage}%`],
    ['Sectores planificados', m.coverage.plannedSectors], ['Sectores atendidos', m.coverage.attendedSectors], ['Cobertura', `${m.coverage.coverageRate}%`], ['Pendientes', m.coverage.pendingSectors]
  ] },
  { id: 'flota', label: 'Flota', build: (m) => [
    ['Vehículos totales', m.fleet.total], ['Activos', m.fleet.active], ['Detenidos', m.fleet.stopped], ['Retrasados', m.fleet.delayed], ['Offline', m.fleet.offline], ['Mantenimiento', m.fleet.maintenance], ['Disponibilidad', `${m.fleet.availabilityRate}%`], ['Utilización', `${m.fleet.utilizationRate}%`]
  ] },
  { id: 'incidencias', label: 'Incidencias', build: (m) => [
    ['Incidencias abiertas', m.incidents.open], ['Incidencias resueltas', m.incidents.resolved], ['Resolución promedio', `${m.incidents.avgResolutionHours} h`], ['Reincidencias demo', m.incidents.recurrenceDemo]
  ] },
  { id: 'operacion', label: 'Operación', build: (m) => [
    ['Km recorridos', `${m.operation.distanceKm} km`], ['Km productivos est.', `${m.operation.productiveKm} km`], ['Km potencialmente evitados', `${m.operation.avoidedKm} km`], ['Horas operativas', `${m.operation.operatingHours} h`], ['Tiempo detenido', `${m.operation.stoppedHours} h`], ['Tiempo improductivo est.', `${m.operation.unproductiveHours} h`]
  ] }
];
let impactKpiGroup = IMPACT_KPI_GROUPS[0].id;
function renderImpactKpiCards(groupId, metrics) {
  const group = IMPACT_KPI_GROUPS.find((g) => g.id === groupId) ?? IMPACT_KPI_GROUPS[0];
  return group.build(metrics).map(([name, value]) => `<div class="kpi"><strong>${value}</strong><br>${name}</div>`).join('');
}
// Pedido del Project Owner: priorizar estadísticas de USO (paradas × min/parada + distancia/
// velocidad) por encima de "ahorro" — con eso las autoridades ya tienen con qué decidir cómo bajar
// costos, aunque todavía sea una estimación por fórmula (no un tiempo real medido — no hay
// timestamps de inicio/fin de ruta persistidos hoy, ver item #4 del debt register). La idea es
// empezar a recoger esta estimación corrida a corrida y afinar minutesPerStop/avgSpeedKmh con el
// tiempo, no reportar un número ya exacto — de ahí el aviso explícito abajo.
function renderUsagePanel(metrics) {
  const usage = metrics.usage;
  const vehicleRows = usage.byVehicle.map((v) => `<p><b>${trucks.find((t) => t.id === v.truckId)?.unit ?? v.truckId}</b><span>${v.routes} ruta(s) · ${v.totalMinutes} min (${v.totalHours} h) estimados</span></p>`).join('') || '<p>Sin vehículos con ruta asignada.</p>';
  const routeRows = usage.byRoute.map((r) => `<p><b>${r.name}</b><span>${r.stops} paradas · ${r.distanceKm} km · ${r.totalMinutes} min estimados (${r.stopMinutes} recolección + ${r.travelMinutes} traslado)</span></p>`).join('') || '<p>Sin rutas.</p>';
  return `<p class="impact-notice small">Estimado, no medido: paradas × minutos/parada + distancia ÷ velocidad promedio. Sirve para empezar a recoger uso por corrida y afinar los supuestos con el tiempo.</p>
    <div class="impact-grid">
      <article><h3>Supuestos de uso</h3><label>Minutos por parada <input id="minutesPerStop" type="number" step="0.1" min="0" value="${usage.minutesPerStop}"></label><label>Velocidad promedio km/h <input id="avgSpeedKmh" type="number" step="0.5" min="1" value="${usage.avgSpeedKmh}"></label></article>
      <article><h3>Uso total estimado hoy</h3><p><b>${usage.totalHours} h</b> de flota en uso estimadas · ${usage.byRoute.length} ruta(s) · ${usage.byVehicle.length} vehículo(s) con ruta.</p></article>
    </div>
    <div class="impact-grid"><article><h3>Por vehículo</h3><div class="comparison-table">${vehicleRows}</div></article><article><h3>Por ruta</h3><div class="comparison-table">${routeRows}</div></article></div>`;
}
// SW-030: UI labels/step for shared/cost-parameters.js's COST_PARAMETER_KEYS — kept here (not in
// the shared module) since it's presentation, not domain logic. Order matches the fields' order of
// appearance in the existing formula (shared/impact-center.js), not alphabetical.
const COST_PARAMETER_FIELD_META = [
  { key: 'fuelPrice', label: 'Precio combustible (RD$/galón)', step: 1, toDisplay: pricePerLiterToPerGallon, fromDisplay: pricePerGallonToPerLiter },
  { key: 'fuelEfficiency', label: 'Rendimiento de referencia (km/galón)', step: 0.1, toDisplay: kmPerLiterToKmPerGallon, fromDisplay: kmPerGallonToKmPerLiter },
  { key: 'operatingDays', label: 'Días operativos por mes', step: 1 },
  { key: 'hourlyCost', label: 'Costo operativo por hora (RD$)', step: 1 },
  { key: 'baseDistanceKm', label: 'Distancia base antes de SmartWaste (km)', step: 0.1 },
  { key: 'baselineOperatingHours', label: 'Horas operativas antes de SmartWaste', step: 0.1 },
  { key: 'operatingHours', label: 'Horas operativas actuales (jornada)', step: 0.1 },
  { key: 'incidentAvoidanceCost', label: 'Costo evitado por incidencia resuelta (RD$)', step: 1 },
  { key: 'minutesPerStop', label: 'Minutos estimados por parada', step: 0.5 },
  { key: 'avgSpeedKmh', label: 'Velocidad promedio estimada (km/h)', step: 1 }
];
// data-cost-param (not id): this form gets rendered more than once at a time (the municipal Economía
// tab, plus one per municipality in Master Admin) — an id would collide across them. Callers scope
// reads/writes to one form's own container (see readCostParameterFields()).
function renderCostParameterFields(values, keys = null) {
  // SW-114: precio y rendimiento se muestran por galón; se guardan por litro (como todo lo demás).
  return COST_PARAMETER_FIELD_META.filter(({ key }) => !keys || keys.includes(key)).map(({ key, label, step, toDisplay }) => `<label>${label} <input data-cost-param="${key}" type="number" step="${step}" min="0" value="${toDisplay ? Math.round(toDisplay(values[key]) * 100) / 100 : values[key]}"></label>`).join('');
}
function readCostParameterFields(container) {
  const values = {};
  COST_PARAMETER_FIELD_META.forEach(({ key, fromDisplay }) => {
    const input = container?.querySelector(`[data-cost-param="${key}"]`);
    const raw = input && input.value !== '' ? Number(input.value) : undefined;
    values[key] = raw !== undefined && fromDisplay ? fromDisplay(raw) : raw;
  });
  return values;
}
function renderRealOperationalComparison(m) {
  const c = m.realComparison.operational;
  if (!c) return '<p class="demo">Pendiente de datos operativos reales — todavía no hay corridas medidas para este municipio.</p>';
  // SW-030 (Codex review, PR #88, P1): distance/fuelLiters/fuelCost are now individually nullable
  // (a run can be measured — counts toward runsCount — without a recorded GPS distance), while hours
  // stays populated whenever runsCount > 0. Each missing sub-metric shows its own "pendiente de
  // datos" line instead of assuming the whole object is all-or-nothing.
  const rows = [c.hours, c.distance, c.fuelLiters, c.fuelCost].map((row) => row
    ? `<div class="row"><span>${row.label}</span><span>${num(row.before)} → ${num(row.after)} ${row.unit}</span></div>`
    : '').join('');
  const pendingNote = !c.distance ? '<p class="demo">Kilómetros/combustible pendientes — ninguna corrida medida tiene distancia GPS registrada todavía.</p>' : '';
  return `<p>${c.runsCount} corrida(s) medida(s).</p><div class="comparison-table">${rows}</div>${pendingNote}`;
}
function renderRouteSavingsComparison(m) {
  const c = m.realComparison.routeSavings;
  if (!c) return '<p class="demo">Pendiente de datos — no hay rutas reales con paradas suficientes para comparar (mínimo 3 paradas por ruta).</p>';
  // Codex review (PR #88, P2): "guardado" en vez de "manual" — el orden comparado es el que quedó
  // persistido en listRouteStops(), no necesariamente el trazo original sin ajustes de un despachador
  // (ver docs/SW030_COST_PARAMETERS.md, sección "Fuera de alcance / pendiente").
  return `<p>${c.routesCompared} ruta(s) real(es) comparada(s).</p><p><b>${num(c.savedKm, ' km')}</b> (${c.savedPercent}%) potencialmente evitados optimizando el orden de paradas · <b>${c.savedFuelLiters == null ? num(null, ' gal') : num(Math.round(c.savedFuelLiters / 3.785411784 * 100) / 100, ' gal')}</b> / <b>${money(c.savedFuelCost)}</b> potencial.</p><p class="demo">Orden guardado: ${num(c.manualDistanceKm, ' km')} · Optimizada: ${num(c.optimizedDistanceKm, ' km')}</p>`;
}
// SW-075: environmental estimate block. The assumptions used travel with the result and are always
// shown next to the numbers; null means "pendiente de datos", never a fabricated 0 (rule 6/7).
function renderEnvironmentalImpact(environmental) {
  if (!environmental) return '<p class="demo">Pendiente de datos operativos reales — todavía no hay corridas medidas para este municipio.</p>';
  const co2 = environmental.avoidedCo2Kg === null
    ? '<p class="demo">CO2 evitado: pendiente de datos — falta comparar rutas reales (mínimo 3 paradas por ruta).</p>'
    : `<p><b>${num(environmental.avoidedCo2Kg, ' kg')}</b> de CO2 potencialmente evitados (${environmental.avoidedLiters == null ? num(null, ' gal') : num(Math.round(environmental.avoidedLiters / 3.785411784 * 100) / 100, ' gal')} de combustible).</p>`;
  return `<p><b>${num(environmental.estimatedKg, ' kg')}</b> de residuos recolectados (estimado).</p>${co2}<p class="demo">Supuestos: ${environmental.assumptions.kgPerStop} kg por casa · ${environmental.assumptions.co2KgPerLiter} kg de CO2 por litro. ${environmental.notice}</p>`;
}
function renderImpactCenter(assumptions = defaultImpactAssumptions, filters = {}) {
  // SW-112: el Centro de Impacto se calcula con supuestos y datos de demostración; en producción no se muestra hasta que se alimente solo de corridas reales.
  if (HIDE_DEMO) return '<section id="impacto" class="section impact-center card"><div id="impactReal"><p class="demo">Cargando impacto…</p></div></section>';
  const metrics = calculateImpactMetrics(assumptions, filters, impactRealData);
  return `<section id="impacto" class="section impact-center card">
    <div class="impact-hero"><div><p class="eyebrow">Centro de Impacto Operacional</p><h2>Impacto y Ahorros</h2><p class="impact-notice">${IMPACT_DEMO_NOTICE}</p></div><div><strong>Ahorro potencial estimado mensual</strong><b>${money(metrics.economics.monthlyPotentialAvoided)}</b><span>Proyección anual demo: ${money(metrics.economics.annualProjectionDemo)}</span></div></div>
    <div class="impact-filters" aria-label="Filtros demo"><select id="impactPeriod"><option>Hoy</option><option>Últimos 7 días</option><option>Últimos 30 días</option><option>Trimestre</option><option>Año</option><option>Rango personalizado preparado</option></select><select id="impactSector"><option value="">Todos los sectores</option>${sectors.map((s)=>`<option>${s.name}</option>`).join('')}</select><select id="impactRoute"><option value="">Todas las rutas</option>${routes.map((r)=>`<option value="${r.id}">${r.name}</option>`).join('')}</select><select id="impactVehicle"><option value="">Todos los vehículos</option>${trucks.map((t)=>`<option value="${t.id}">${t.unit}</option>`).join('')}</select><select id="impactStatus"><option value="">Todos los estados</option>${['assigned','in_progress','delayed','completed','verified','active','stopped','offline'].map((st)=>`<option value="${st}">${label(st)}</option>`).join('')}</select></div>
    <div class="ops-nav" role="tablist" aria-label="Secciones de Impacto y Ahorros">${IMPACT_TABS.map((t) => `<button type="button" class="ops-tab${t === impactTab ? ' active' : ''}" data-impact-tab="${t}" role="tab">${IMPACT_TAB_LABELS[t]}</button>`).join('')}</div>
    <div class="impact-panel${impactTab === 'resumen' ? '' : ' hidden'}" data-impact-tab-panel="resumen">
      <div class="municipal-360"><article><h3>Servicio</h3><p>${metrics.routes.planned} rutas · ${metrics.coverage.coverageRate}% cobertura · ${metrics.routes.complianceRate}% cumplimiento · ${metrics.coverage.attendedSectors} sectores atendidos.</p></article><article><h3>Operación</h3><p>${metrics.fleet.total} vehículos · ${metrics.operation.distanceKm} km · ${metrics.routes.delayed} retrasos · ${metrics.incidents.open} incidencias abiertas.</p></article><article><h3>Eficiencia</h3><p>${metrics.efficiency.optimizedHours} h optimizadas · ${metrics.efficiency.avoidedKm} km potencialmente evitados · ${metrics.efficiency.fuelSavedLiters} L potencialmente optimizados.</p></article><article><h3>Impacto económico</h3><p>${money(metrics.economics.monthlyPotentialAvoided)} mensual potencial · ${money(metrics.economics.annualProjectionDemo)} anual demo · supuestos en la pestaña Economía.</p></article></div>
    </div>
    <div class="impact-panel${impactTab === 'uso' ? '' : ' hidden'}" data-impact-tab-panel="uso">
      ${renderUsagePanel(metrics)}
    </div>
    <div class="impact-panel${impactTab === 'metricas' ? '' : ' hidden'}" data-impact-tab-panel="metricas">
      <div class="ops-nav" role="tablist" aria-label="Categorías de métricas">${IMPACT_KPI_GROUPS.map((g) => `<button type="button" class="ops-tab${g.id === impactKpiGroup ? ' active' : ''}" data-impact-kpi-group="${g.id}" role="tab">${g.label}</button>`).join('')}</div>
      <div class="kpis impact-kpis" id="impactKpis">${renderImpactKpiCards(impactKpiGroup, metrics)}</div>
    </div>
    <div class="impact-panel${impactTab === 'economia' ? '' : ' hidden'}" data-impact-tab-panel="economia">
      <div class="impact-grid">
        <article class="cost-parameters-form" data-cost-parameters-form="municipal">
          <h3>Parámetros de costo</h3>
          <p class="demo">${impactCostParametersConfigured ? 'Guardados para tu municipio.' : 'Estimado, ajustá con tus datos reales — todavía no se configuró nada para este municipio.'}</p>
          ${renderCostParameterFields(metrics.assumptions)}
          <p class="demo">Distancia actual (real si hay filtro/ruta activa, si no la suma de rutas demo): ${metrics.assumptions.currentDistanceKm} km.</p>
          <div class="controls"><button type="button" class="btn-primary" data-save-cost-parameters="municipal">Guardar parámetros</button></div>
          <p id="costParametersStatus" class="demo"></p>
        </article>
        <article id="impactEconomics">${renderImpactEconomics(metrics)}</article>
      </div>
    </div>
    <div class="impact-panel${impactTab === 'analisis' ? '' : ' hidden'}" data-impact-tab-panel="analisis">
      <div class="impact-grid"><article><h3>Visualizaciones operativas</h3>${renderImpactBars(metrics)}</article><article><h3>Antes del sistema vs. con SmartWaste</h3><p class="impact-notice small">${IMPACT_SCENARIO_NOTICE}</p>${renderBeforeAfter(metrics)}</article></div>
      <div class="impact-grid"><article><h3>Antes vs. después — datos reales</h3><div id="impactRealOperational">${renderRealOperationalComparison(metrics)}</div></article><article><h3>Ruta optimizada vs. manual — datos reales</h3><div id="impactRealRouteSavings">${renderRouteSavingsComparison(metrics)}</div></article></div>
      <div class="impact-grid"><article><h3>Impacto ambiental — estimado</h3><div id="impactEnvironmental">${renderEnvironmentalImpact(impactRealData.environmental)}</div></article></div>
      <div class="impact-grid"><article><h3>Integración futura con datos reales</h3>${Object.entries(metricReadiness).map(([k,v])=>`<p><b>${k}</b>: ${v.join(', ')}</p>`).join('')}</article><article><h3>Incidencias y sectores</h3><p>Categorías: ${Object.entries(metrics.incidents.byCategory).map(([k,v])=>`${k} (${v})`).join(' · ')}</p><p>Sectores: ${Object.entries(metrics.incidents.bySector).map(([k,v])=>`${k} (${v})`).join(' · ')}</p><p>Zonas con más incidencias: ${metrics.coverage.topIncidentZones.map((z)=>`${z.name} (${z.incidents})`).join(' · ')}</p></article></div>
    </div>
  </section>`;
}
// SW-030: baseline is whatever was loaded/saved (impactCostParameters), not the hardcoded
// defaultImpactAssumptions — a municipality that configured its own values keeps seeing them across
// filter/tab changes, not just on the one render right after loading. Live, unsaved edits in the
// municipal Economía tab's own form (if it's currently in the DOM) override those on top, so typing
// updates the preview immediately without waiting for "Guardar".
function currentImpactAssumptions() {
  const container = document.querySelector('#impacto [data-cost-parameters-form="municipal"]');
  const liveEdits = container ? readCostParameterFields(container) : {};
  const values = { ...impactCostParameters };
  COST_PARAMETER_KEYS.forEach((key) => { if (liveEdits[key] !== undefined) values[key] = liveEdits[key]; });
  return values;
}
function currentImpactFilters(){ return { sector: $('#impactSector')?.value || '', route: $('#impactRoute')?.value || '', vehicle: $('#impactVehicle')?.value || '', status: $('#impactStatus')?.value || '', period: $('#impactPeriod')?.value || 'Hoy' }; }
function renderImpactEconomics(m){return `<h3>Impacto económico estimado</h3><p><b>${num(Math.round(m.efficiency.fuelSavedLiters / 3.785411784 * 100) / 100,' gal')}</b> combustible potencialmente optimizado.</p><p><b>${money(m.economics.monthlyPotentialAvoided)}</b> costo mensual potencialmente evitado.</p><p><b>${money(m.economics.annualProjectionDemo)}</b> proyección anual demo.</p><p><b>${num(m.efficiency.avoidedKm,' km')}</b> kilómetros potencialmente evitados · <b>${num(m.efficiency.optimizedHours,' h')}</b> horas operativas potencialmente optimizadas.</p><p><b>${money(m.economics.incidentCostAvoided)}</b> costo potencial por incidencias evitadas con supuesto configurable válido.</p><p class="demo">Ahorro potencial estimado; no es ahorro garantizado ni resultado real.</p>`}
function renderImpactBars(m){return [...m.coverage.bySector.map((s)=>`${s.name} cobertura ${s.coverage}% ${bar(s.coverage)}`),`Cumplimiento rutas ${m.routes.complianceRate}% ${bar(m.routes.complianceRate)}`,`Estado flota activa ${m.fleet.availabilityRate}% ${bar(m.fleet.availabilityRate)}`,`Kilómetros productivos ${m.operation.productiveKm}/${m.operation.distanceKm} ${bar(m.operation.productiveKm,m.operation.distanceKm)}`,`Combustible optimizado ${m.efficiency.fuelSavedLiters} L ${bar(m.efficiency.fuelSavedLiters,3)}`,`Ahorro mensual/anual ${money(m.economics.monthlyPotentialAvoided)} / ${money(m.economics.annualProjectionDemo)} ${bar(m.economics.monthlyPotentialAvoided,m.economics.annualProjectionDemo/6)}`].map(x=>`<p>${x}</p>`).join('')}
function renderBeforeAfter(m){return `<div class="comparison-table">${m.beforeAfter.map((r)=>`<p><b>${r.label}</b><span>Antes: ${r.before} ${r.unit} · SmartWaste: ${r.after} ${r.unit}</span><small>Diferencia: ${r.absolute} ${r.unit} · variación: ${r.variation}%${r.reduction!==null?` · reducción: ${r.reduction}%`:''}${r.points!==null?` · ${r.points} puntos porcentuales`:''}</small></p>`).join('')}</div>`}

// SW-117: licencia por camión. El administrador del ayuntamiento ve la suya en Configuración y Master Admin administra todas.
// Las reglas viven en la base (RLS, triggers y funciones); aquí solo se muestran y se llaman. Sin fila de licencia no hay límites.
let licenseState = { license: null, events: [], vehicles: null, panel: { open: false, trucks: 1 }, message: '' };
let masterLicenses = {}; // municipality_id → { license, events }
const masterLicenseMessages = {};
function renderConfigLicense() {
  return renderLicenseCard(buildLicenseCardView({ license: licenseState.license, vehicleCount: licenseState.vehicles ?? 0, events: licenseState.events, panel: licenseState.panel, message: licenseState.message }));
}
function refreshLicenseUi() {
  const wrap = document.getElementById('configLicenseWrap');
  if (wrap) wrap.hidden = !licenseState.license;
  const card = document.getElementById('configLicense');
  if (card) card.innerHTML = renderConfigLicense();
  const bar = document.getElementById('licenseBanner');
  if (bar) {
    const banner = licenseState.license ? buildLicenseCardView({ license: licenseState.license, vehicleCount: 0 })?.banner : null;
    bar.innerHTML = banner && banner.tone !== 'info' ? renderLicenseBanner(banner) : ''; // el aviso de "prueba" solo vive en Configuración
  }
}
async function hydrateLicense() {
  const client = getAuthClient();
  if (!client || !HIDE_DEMO) return;
  const municipalityId = currentMunicipalityId();
  const result = await fetchLicense(client, municipalityId);
  if (!result.ok) return;
  licenseState.license = result.license;
  licenseState.events = result.events;
  licenseState.vehicles = result.license ? await countVehicles(client, municipalityId) : null;
  refreshLicenseUi();
}
async function reloadMasterLicenses(municipalityId, message) {
  const client = getAuthClient();
  if (municipalityId) masterLicenseMessages[municipalityId] = message ?? '';
  if (client) { const all = await fetchAllLicenses(client); if (all.ok) masterLicenses = all.byMunicipality; }
  const el = document.getElementById('masterMunicipalities');
  if (el) el.innerHTML = renderMasterMunicipalities();
}
const licenseFailText = (error, prefix) => licenseErrorMessage(error?.message) ?? `${prefix}: ${error?.message ?? 'error desconocido'}`;
function readNamedFields(container) {
  const out = {};
  container?.querySelectorAll('[name]').forEach((el) => { out[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
  return out;
}
async function handleLicenseClick(el) {
  const client = getAuthClient();
  if (!client) return;
  const ds = el.dataset;
  // Administrador del ayuntamiento: agregar camiones
  if ('licenseOpen' in ds) { licenseState.panel = { open: true, trucks: 1 }; licenseState.message = ''; refreshLicenseUi(); return; }
  if ('licenseCancel' in ds) { licenseState.panel = { open: false, trucks: 1 }; refreshLicenseUi(); return; }
  if ('licenseConfirm' in ds) {
    const check = validateTruckRequest(licenseState.panel.trucks);
    if (!check.ok) { licenseState.message = check.error; refreshLicenseUi(); return; }
    el.disabled = true;
    const result = await addTrucks(client, currentMunicipalityId(), check.trucks);
    licenseState.panel = { open: false, trucks: 1 };
    licenseState.message = result.ok ? `Listo: ahora tienes ${result.data.contracted_trucks} camiones contratados.${result.data.amount === null ? '' : ` Cargo proporcional: ${result.data.currency === 'DOP' ? 'RD$' : 'US$'} ${Number(result.data.amount).toLocaleString('es-DO')}.`}` : licenseFailText(result.error, 'No se pudieron agregar los camiones');
    await hydrateLicense();
    refreshLicenseUi();
    return;
  }
  // Master Admin
  const id = ds.licenseCreate ?? ds.licenseSave ?? ds.licensePay ?? ds.licenseSuspend ?? ds.licenseReactivate;
  if (id && 'licenseCreate' in ds) {
    const r = await createLicense(client, id);
    await reloadMasterLicenses(id, r.ok ? 'Licencia creada: prueba de 60 días con 5 camiones y tarifa por definir.' : licenseFailText(r.error, 'No se pudo crear la licencia'));
    return;
  }
  if (id && 'licenseSave' in ds) {
    const prev = masterLicenses[id]?.license;
    const fields = readNamedFields(document.querySelector(`[data-license-terms="${CSS.escape(id)}"]`));
    const r = await saveLicenseTerms(client, id, { ...fields, notes: prev?.notes ?? '' });
    await reloadMasterLicenses(id, r.ok ? 'Condiciones guardadas.' : licenseFailText(r.error, 'No se pudieron guardar las condiciones'));
    return;
  }
  if (id && 'licensePay' in ds) {
    const fields = readNamedFields(document.querySelector(`[data-license-pay-form="${CSS.escape(id)}"]`));
    const r = await registerPayment(client, id, { amount: fields.amount, period: fields.period, reference: fields.reference });
    await reloadMasterLicenses(id, r.ok ? `Pago registrado. Vigencia hasta ${r.data?.valid_until ?? '—'}.` : licenseFailText(r.error, 'No se pudo registrar el pago'));
    return;
  }
  if (id && ('licenseSuspend' in ds || 'licenseReactivate' in ds)) {
    const suspend = 'licenseSuspend' in ds;
    const r = await setSuspended(client, id, suspend);
    await reloadMasterLicenses(id, r.ok ? (suspend ? 'Licencia suspendida.' : 'Licencia reactivada.') : licenseFailText(r.error, 'No se pudo cambiar el estado'));
    return;
  }
  if ('licenseBilled' in ds) {
    const owner = Object.keys(masterLicenses).find((key) => masterLicenses[key].events.some((e) => e.id === ds.licenseBilled));
    const r = await markEventBilled(client, ds.licenseBilled);
    await reloadMasterLicenses(owner, r.ok ? 'Marcado como facturado.' : licenseFailText(r.error, 'No se pudo marcar como facturado'));
  }
}
document.addEventListener('input', (event) => {
  if (!event.target.matches?.('[data-license-trucks]') || !licenseState.license) return;
  licenseState.panel.trucks = Number(event.target.value);
  const quote = document.querySelector('[data-license-quote]');
  if (quote) quote.textContent = quoteText(licenseState.license, licenseState.panel.trucks);
});

// SW-116: Master Admin (MT IT Services) ve la plataforma: municipios reales, su estado, suscripción y consumo.
// Los datos y parámetros de cada ayuntamiento (precio del combustible, días operativos, rendimiento de sus camiones)
// los administra cada ayuntamiento en su propia Configuración. Se lista desde la tabla real `municipalities`
// (mt_superadmin ya tiene política de lectura) y nunca con los slugs de la demo.
const MUNICIPALITY_STATUS = { onboarding: 'En instalación', active: 'Activo' };
// SW-120: alta de un ayuntamiento nuevo (ayuntamiento + administrador con contraseña temporal + licencia de prueba).
let masterNew = { open: false, busy: false, error: '', created: null, values: {} };
function renderMasterNewMunicipality() { return renderNewMunicipality(masterNew); }
// SW-122: solicitudes de acceso que llegan desde /solicitar-acceso. Aprobar genera un enlace de un solo uso (7 días) que se muestra una vez.
let masterSignupRequests = { items: [], link: null, busyId: '', message: '' };
function renderMasterSignupRequests() { return renderSignupRequests({ requests: masterSignupRequests.items, link: masterSignupRequests.link, busyId: masterSignupRequests.busyId, message: masterSignupRequests.message }); }
function refreshMasterSignupRequests() { const el = document.getElementById('masterSignupRequests'); if (el) el.innerHTML = renderMasterSignupRequests(); }
async function loadMasterSignupRequests() {
  const result = await fetchSignupRequests(getAuthClient());
  if (result.ok) masterSignupRequests = { ...masterSignupRequests, items: result.data };
  refreshMasterSignupRequests();
}
async function handleMasterSignupClick(target) {
  if (target.closest('[data-signup-copy]')) {
    const status = document.querySelector('[data-signup-copy-status]');
    try { await navigator.clipboard.writeText(masterSignupRequests.link?.url ?? ''); if (status) status.textContent = 'Enlace copiado.'; }
    catch { if (status) status.textContent = 'No se pudo copiar. Selecciona y copia el enlace de arriba.'; }
    return;
  }
  const approve = target.closest('[data-signup-approve]');
  const reject = target.closest('[data-signup-reject]');
  const requestId = approve?.dataset.signupApprove ?? reject?.dataset.signupReject;
  if (!requestId || masterSignupRequests.busyId) return;
  let note = '';
  if (reject) { note = window.prompt('Motivo del rechazo (opcional):', '') ?? null; if (note === null) return; }
  masterSignupRequests = { ...masterSignupRequests, busyId: requestId, message: '' }; refreshMasterSignupRequests();
  const result = await reviewSignupRequest(getAuthClient(), { requestId, action: approve ? 'approve' : 'reject', note, origin: window.location.origin });
  masterSignupRequests = { ...masterSignupRequests, busyId: '', message: result.ok ? (approve ? '' : 'Solicitud rechazada.') : result.message, link: result.ok && approve ? { requestId, url: result.link, expiresAt: result.expiresAt } : (result.ok ? null : masterSignupRequests.link) };
  await loadMasterSignupRequests();
}
function refreshMasterNewMunicipality() { const el = document.getElementById('masterNewMunicipality'); if (el) el.innerHTML = renderMasterNewMunicipality(); }
async function reloadMasterMunicipalities() {
  const client = getAuthClient();
  const result = await fetchRealMunicipalities(client);
  if (result.ok) masterRealMunicipalities = result.data;
  const licenses = client ? await fetchAllLicenses(client) : null;
  if (licenses?.ok) masterLicenses = licenses.byMunicipality;
  const el = document.getElementById('masterMunicipalities');
  if (el) el.innerHTML = renderMasterMunicipalities();
}
async function submitNewMunicipality(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  masterNew = { ...masterNew, values: data, error: '', busy: true };
  refreshMasterNewMunicipality();
  const result = await createMunicipalityAccount(getAuthClient(), data);
  if (!result.ok) { masterNew = { ...masterNew, busy: false, error: result.message }; refreshMasterNewMunicipality(); return; }
  masterNew = { open: false, busy: false, error: '', values: {}, created: result };
  refreshMasterNewMunicipality();
  reloadMasterMunicipalities();
}
async function handleMasterNewClick(target) {
  if (target.closest('[data-onboard-open]')) masterNew = { ...masterNew, open: true, error: '' };
  else if (target.closest('[data-onboard-cancel]')) masterNew = { open: false, busy: false, error: '', created: null, values: {} };
  else if (target.closest('[data-onboard-done]')) masterNew = { open: false, busy: false, error: '', created: null, values: {} };
  else if (target.closest('[data-onboard-copy]')) {
    const status = document.querySelector('[data-onboard-copy-status]');
    try { await navigator.clipboard.writeText(credentialsMessage({ ...masterNew.created, appUrl: window.location.origin })); if (status) status.textContent = 'Mensaje copiado.'; }
    catch { if (status) status.textContent = 'No se pudo copiar. Selecciona y copia la contraseña de arriba.'; }
    return;
  }
  refreshMasterNewMunicipality();
}
document.addEventListener('submit', (event) => { const form = event.target.closest?.('[data-onboard-form]'); if (form) { event.preventDefault(); submitNewMunicipality(form); } });
function renderMasterMunicipalities() {
  if (!masterRealMunicipalities.length) return '<p class="demo" id="masterMunicipalitiesEmpty">Sin municipios reales todavía. Aparecerán aquí cuando se instale el primero.</p>';
  return masterRealMunicipalities.map((m) => {
    const u = masterUsage[m.id];
    const usage = u ? `Camiones: ${u.vehicles ?? '—'} · Rutas: ${u.routes ?? '—'} · Corridas completadas (30 días): ${u.runs30 ?? '—'}` : 'Consumo: cargando…';
    return `<article class="card" data-master-municipality="${escapeHtml(m.id)}"><h3>${escapeHtml(m.name)}</h3><p>${escapeHtml(MUNICIPALITY_STATUS[m.status] ?? m.status ?? 'Sin estado')}</p>${renderMasterLicense(buildMasterLicenseView({ municipalityId: m.id, entry: masterLicenses[m.id], vehicleCount: u?.vehicles ?? null, message: masterLicenseMessages[m.id] ?? '' }))}<p><b>Consumo:</b> ${usage}</p></article>`;
  }).join('');
}
function renderMaster() {
  // SW-112: en producción solo se listan los municipios reales (parámetros de costo); sin tarjetas de demostración ni "arquitectura futura".
  if (HIDE_DEMO) return `<section id="master" class="section card"><h2>Master Admin MT IT Services</h2><p class="demo">Plataforma: municipios, suscripción y consumo. Los datos y parámetros de cada ayuntamiento los administra cada ayuntamiento en su Configuración.</p><h3>Solicitudes de acceso</h3><div id="masterSignupRequests">${renderMasterSignupRequests()}</div><h3>Nuevo ayuntamiento</h3><div id="masterNewMunicipality">${renderMasterNewMunicipality()}</div><h3>Municipios</h3><div class="panel-grid" id="masterMunicipalities">${renderMasterMunicipalities()}</div></section>`;
  return `<section id="master" class="section card"><h2>Master Admin MT IT Services</h2><p class="demo">${demoNotice}</p><div class="panel-grid">${municipalities.map((m) => `<article class="card"><h3>${m.name}</h3><p>Plan: ${m.plan}</p><p>Camiones: ${m.trucks} · Rutas: ${m.routes} · Usuarios: ${m.users}</p>${pill(m.status.toLowerCase().includes('operativo') ? 'active' : 'assigned')}<button class="btn-primary" data-onboarding="${m.id}">Onboarding demo</button><p class="demo" data-onboarding-status="${m.id}"></p></article>`).join('')}</div><h3>Solicitudes de acceso</h3><div id="masterSignupRequests">${renderMasterSignupRequests()}</div><h3>Municipios reales</h3><div class="panel-grid" id="masterMunicipalities">${renderMasterMunicipalities()}</div><h3>Arquitectura futura</h3><p>${pilotMunicipality.integrationsReady.join(' · ')}</p></section>`;
}

// SW-049 (roadmap SW-048's opción E, evaluada y confirmada con el Project Owner): preferencia de
// operador, no un dato del municipio — se guarda en localStorage del navegador, no en Supabase, así
// que cada despachador la elige para su propio equipo sin afectar a los demás. Apagada por defecto:
// sin tocar esto, el flujo de asignación de ruta se comporta exactamente igual que en SW-048.
function mapPrefStorage() { try { return localStorage; } catch { return null; } }
// SW-116: los parámetros de costo los administra cada ayuntamiento aquí (no Master Admin). En producción solo se piden los
// que usan Impacto y Ahorros y los reportes; el rendimiento de cada camión se escribe en Flota.
const MUNICIPAL_COST_KEYS = ['fuelPrice', 'operatingDays', 'hourlyCost'];
function renderConfigCostParameters() {
  const status = impactCostParametersConfigured ? 'Parámetros guardados para este ayuntamiento.' : 'Valores de referencia: todavía no se configuró nada. Ajústalos con los datos reales de tu ayuntamiento.';
  return `<p class="demo">${status}</p>${renderCostParameterFields(impactCostParameters, HIDE_DEMO ? MUNICIPAL_COST_KEYS : null)}<div class="controls"><button type="button" class="btn-primary" data-save-cost-parameters="municipal">Guardar parámetros</button></div><p class="demo" data-cost-params-save-status></p>`;
}
function refreshConfigCostParameters() {
  const el = document.getElementById('configCostParameters');
  if (el) el.innerHTML = renderConfigCostParameters();
}
// SW-119: datos del ayuntamiento (nombre oficial, logo, contacto, firmantes). Se guardan en municipality_settings.settings.profile.
const profileStore = createDemoProfileStore();
let municipalityProfile = normalizeProfile(null);
let realMunicipalityName = '';
let profileDraft = normalizeProfile(null);
let profileUi = { status: '', logoNote: '', error: '' };
function reportMunicipalityName() { return realMunicipalityName || pilotMunicipality.name; }
function renderConfigProfile() { return renderProfileForm({ draft: profileDraft, status: profileUi.status, logoNote: profileUi.logoNote, error: profileUi.error, maxSigners: MAX_SIGNERS }); }
function refreshConfigProfile() { const el = document.getElementById('configProfile'); if (el) el.innerHTML = renderConfigProfile(); }
// Lo escrito en pantalla pasa al borrador antes de volver a pintar (agregar/quitar firmante, logo), para no perder texto.
function readProfileDraftFromDom() {
  const root = document.getElementById('configProfile'); if (!root) return;
  const val = (sel) => root.querySelector(sel)?.value ?? '';
  const signers = [...root.querySelectorAll('[data-profile-signer-name]')].map((el) => ({ name: el.value, role: root.querySelector(`[data-profile-signer-role="${el.dataset.profileSignerName}"]`)?.value ?? '' }));
  profileDraft = { ...profileDraft, officialName: val('[data-profile-field="officialName"]'), address: val('[data-profile-field="address"]'), phone: val('[data-profile-field="phone"]'), email: val('[data-profile-field="email"]'), legalRepName: val('[data-profile-field="legalRepName"]'), legalRepRole: val('[data-profile-field="legalRepRole"]'), legalContact: val('[data-profile-field="legalContact"]'), signers };
}
// SW-132: enlace público del mapa en vivo de este ayuntamiento (cada uno tiene el suyo, con su slug).
let publicLinks = { slug: '', status: '' };
function renderPublicLinks() {
  const url = liveMapUrl(window.location.origin, publicLinks.slug);
  if (!getAuthClient()) return '<p class="demo">Disponible cuando el ayuntamiento inicia sesión con su cuenta.</p>';
  if (!url) return '<p class="demo">Cargando la dirección de tu ayuntamiento…</p>';
  return `<label class="sw-waste__label" for="publicLiveUrl">Mapa de camiones en vivo para tus ciudadanos</label>
    <input id="publicLiveUrl" class="sw-waste__input" type="text" readonly value="${escapeHtmlText(url)}">
    <div class="sw-waste__acts"><button type="button" class="sw-waste__btn" data-public-link-copy>Copiar dirección</button> <a class="sw-waste__btn" href="${escapeHtmlText(url)}" target="_blank" rel="noopener noreferrer">Abrir</a></div>
    <p class="demo">Esta dirección es solo de tu ayuntamiento: muestra únicamente tus camiones. Compártela en tus redes y en tu portal.</p>
    ${publicLinks.status ? `<p class="demo" role="status">${escapeHtmlText(publicLinks.status)}</p>` : ''}`;
}
function refreshPublicLinks() { const el = document.getElementById('configPublicLinks'); if (el) el.innerHTML = renderPublicLinks(); }
async function hydratePublicLinks() {
  const client = getAuthClient(); if (!client || document.body.classList.contains('sw-driver-mode')) return;
  const r = await fetchMunicipalityPublicInfo(client, currentMunicipalityId());
  if (r.ok) publicLinks = { ...publicLinks, slug: r.slug };
  refreshPublicLinks();
}
async function copyPublicLink() {
  try { await navigator.clipboard.writeText(liveMapUrl(window.location.origin, publicLinks.slug)); publicLinks = { ...publicLinks, status: 'Copiado.' }; }
  catch { publicLinks = { ...publicLinks, status: 'Tu navegador no permitió copiar. Selecciona la dirección y cópiala a mano.' }; }
  refreshPublicLinks();
}
async function hydrateMunicipalityProfile() {
  const municipalityId = currentMunicipalityId();
  const client = getAuthClient();
  const result = client ? await fetchMunicipalityProfile(client, municipalityId) : profileStore.get(municipalityId);
  if (result.ok) { municipalityProfile = result.profile; profileDraft = normalizeProfile(result.profile); }
  if (client) {
    const row = await client.from('municipalities').select('name').eq('id', municipalityId).maybeSingle();
    if (!row.error && row.data?.name) realMunicipalityName = row.data.name;
  }
  profileUi = { status: '', logoNote: '', error: '' };
  refreshConfigProfile();
  refreshResumen();
}
async function saveProfileFromForm() {
  readProfileDraftFromDom();
  const check = validateProfile(profileDraft);
  if (!check.valid) { profileUi = { ...profileUi, status: '', error: check.errors.join(' ') }; refreshConfigProfile(); return; }
  const municipalityId = currentMunicipalityId();
  const client = getAuthClient();
  const result = client ? await saveMunicipalityProfile(client, municipalityId, profileDraft) : profileStore.save(municipalityId, profileDraft);
  if (!result.ok) { profileUi = { ...profileUi, status: '', error: `No se pudo guardar: ${result.error.message}` }; refreshConfigProfile(); return; }
  municipalityProfile = result.profile; profileDraft = normalizeProfile(result.profile);
  profileUi = { status: 'Datos guardados. Los próximos reportes ya los usan.', logoNote: '', error: '' };
  refreshConfigProfile();
  refreshResumen();
}
async function handleProfileLogo(file) {
  readProfileDraftFromDom();
  const result = await resizeLogoFile(file, browserLogoDeps);
  if (!result.ok) { profileUi = { status: '', logoNote: '', error: result.message }; refreshConfigProfile(); return; }
  profileDraft = { ...profileDraft, logo: result.logo };
  profileUi = { status: '', logoNote: `Logo reducido a ${result.width}×${result.height} px (${result.kb} KB). Pulsa Guardar datos para aplicarlo.`, error: '' };
  refreshConfigProfile();
}
function handleProfileClick(target) {
  if (target.closest('[data-profile-save]')) { saveProfileFromForm(); return; }
  readProfileDraftFromDom();
  if (target.closest('[data-profile-add-signer]') && profileDraft.signers.length < MAX_SIGNERS) profileDraft = { ...profileDraft, signers: [...profileDraft.signers, { name: '', role: '' }] };
  const del = target.closest('[data-profile-del-signer]');
  if (del) profileDraft = { ...profileDraft, signers: profileDraft.signers.filter((_, i) => i !== Number(del.dataset.profileDelSigner)) };
  if (target.closest('[data-profile-logo-clear]')) { profileDraft = { ...profileDraft, logo: '' }; profileUi = { status: '', logoNote: 'Logo quitado. Pulsa Guardar datos para aplicarlo.', error: '' }; }
  else profileUi = { ...profileUi, status: '', error: '' };
  refreshConfigProfile();
}
// SW-123: el administrador decide si se pide el chequeo antes de salir y si un camión con falla crítica puede salir.
let inspectionSettings = normalizeInspectionSettings(null);
let inspectionUi = { status: '', error: '' };
function renderConfigInspection() {
  const st = inspectionSettings;
  return `<div class="controls"><label><input type="checkbox" data-inspection-toggle="required"${st.required ? ' checked' : ''}> Pedir el chequeo del camión antes de iniciar la ruta</label></div>
    <div class="controls"><label><input type="checkbox" data-inspection-toggle="allowCritical"${st.allowCritical ? ' checked' : ''}${st.required ? '' : ' disabled'}> Permitir salir con fallas críticas (se avisa al administrador y queda registrado)</label></div>
    <p class="demo">Con la segunda opción apagada, un camión con una falla crítica no puede iniciar la ruta. Se guarda al marcar. El chofer necesita conexión para hacer el chequeo.</p>
    ${inspectionUi.status ? `<p class="demo" role="status">${inspectionUi.status}</p>` : ''}${inspectionUi.error ? `<p class="demo" role="alert">${inspectionUi.error}</p>` : ''}`;
}
function refreshConfigInspection() { const el = document.getElementById('configInspection'); if (el) el.innerHTML = renderConfigInspection(); }
async function hydrateInspectionSettings() {
  const client = getAuthClient(); if (!client) return;
  const r = await fetchInspectionSettings(client, currentMunicipalityId());
  if (r.ok) { inspectionSettings = r.settings; refreshConfigInspection(); const wrap = document.getElementById('configInspectionWrap'); if (wrap) wrap.hidden = false; }
}
async function toggleInspectionSetting(key, value) {
  const client = getAuthClient(); if (!client) return;
  const next = normalizeInspectionSettings({ ...inspectionSettings, [key]: value });
  const r = await saveInspectionSettings(client, currentMunicipalityId(), next);
  if (!r.ok) { inspectionUi = { status: '', error: `No se pudo guardar: ${r.message}` }; refreshConfigInspection(); return; }
  inspectionSettings = r.settings; inspectionUi = { status: 'Guardado.', error: '' }; refreshConfigInspection();
}
// SW-126: Configuración ordenada por categorías (pestañas) en vez de una sola lista larga.
let configTab = 'ayuntamiento';
const CONFIG_TABS = [{ key: 'ayuntamiento', label: 'Ayuntamiento' }, { key: 'operacion', label: 'Operación' }, { key: 'costos', label: 'Costos' }, { key: 'integraciones', label: 'Integraciones' }, { key: 'navegador', label: 'Este navegador' }];
function renderConfigTabs() {
  return `<div class="sw-fleet-tabs" role="group" aria-label="Categorías de configuración">${CONFIG_TABS.filter((t) => t.key !== 'integraciones' || getAuthClient()).map((t) => `<button type="button" class="sw-fleet-tab" data-config-tab="${t.key}" aria-pressed="${t.key === configTab}">${t.label}</button>`).join('')}</div>`;
}
function showConfigTab(tab) {
  if (!CONFIG_TABS.some((t) => t.key === tab)) return;
  configTab = tab;
  const tabs = document.getElementById('configTabs'); if (tabs) tabs.innerHTML = renderConfigTabs();
  document.querySelectorAll('[data-config-panel]').forEach((el) => { el.hidden = el.dataset.configPanel !== tab; });
}
function renderConfiguracion() {
  const group = (title, hint, body, attrs = '') => `<section class="config-group"${attrs}><h3>${title}</h3>${hint ? `<p class="demo">${hint}</p>` : ''}${body}</section>`;
  const panel = (key, body) => `<div class="config-panel" data-config-panel="${key}"${key === configTab ? '' : ' hidden'}>${body}</div>`;
  return `<section id="configuracion" class="section card"><h2>Configuración</h2><div id="configTabs">${renderConfigTabs()}</div>
    ${panel('ayuntamiento',
      (HIDE_DEMO ? group('Tu suscripción', '', '<div id="configLicense"></div>', ' id="configLicenseWrap" hidden') : '')
      + group('Enlace público de tu ayuntamiento', 'Cada ayuntamiento tiene su propia dirección, independiente de los demás.', `<div id="configPublicLinks">${renderPublicLinks()}</div>`)
      + group('Datos del ayuntamiento', 'Aparecen en el encabezado, las firmas y el pie de los reportes PDF.', `<div id="configProfile">${renderConfigProfile()}</div>`))}
    ${panel('operacion', group('Peso y destino de lo que se recoge', 'Opcional. Elige cómo registra tu ayuntamiento lo que se descarga: con báscula, estimado o solo el viaje. Puedes dejarlo apagado.', '<div id="configDisposal">' + renderDisposalSettings({ ui: DISPOSAL_UI, ...disposalUi, settings: disposalSettings }) + '</div>', ' id="configDisposalWrap" hidden') + group('Chequeo del camión antes de salir', 'El chofer revisa su camión antes de iniciar la ruta. Tú decides si se pide y si puede salir con una falla crítica.', `<div id="configInspection">${renderConfigInspection()}</div>`, ' id="configInspectionWrap" hidden'))}
    ${panel('costos', group('Parámetros de costo del ayuntamiento', 'Los usan Impacto y Ahorros y los reportes. El rendimiento (km por galón) de cada camión se escribe en Flota.', `<div class="cost-parameters-form" id="configCostParameters" data-cost-parameters-form="municipal">${renderConfigCostParameters()}</div>`))}
    ${panel('integraciones', group('Saibot: reportes de basura acumulada', 'Saibot envía a SmartWaste los reportes de los ciudadanos. Solo el administrador del ayuntamiento puede generar la clave.', `<div id="configSaibot">${renderSaibotPanel()}</div>`))}
    ${panel('navegador', group('Preferencias de este navegador', `${demoPrefix}Solo afectan a este navegador y a quien lo usa, no al municipio.`, `<div class="controls"><label><input type="checkbox" id="mapLabelsToggle"${readMapLabels(mapPrefStorage()) ? ' checked' : ''}> Mostrar etiquetas en el mapa (número de camión y situaciones)</label></div>
      <p class="demo">Desactívalas para ver el mapa más despejado. Los camiones y las alertas siguen visibles; solo se oculta el texto.</p>
      <div class="controls"><label><input type="checkbox" id="guidedAssignmentToggle"${guidedAssignmentEnabled ? ' checked' : ''}> Activar flujo guiado "Poner en marcha" en el detalle de ruta</label></div>
      <p class="demo">Con esta opción activa, el detalle de una ruta sin vehículo o sin chofer muestra un solo formulario y un solo botón para asignar todo lo que falte e iniciarla de una vez, en vez de los pasos separados (asignar vehículo, luego asignar chofer, luego iniciar).</p>`))}
  </section>`;
}

app.innerHTML = `<div id="licenseBanner"></div>${renderSummary()}${renderOperations()}${renderSupervisor()}${renderCitizen()}${renderImpactCenter()}${renderConfiguracion()}${renderMaster()}`;
// SW-084: riel lateral Mando, selector de tema oscuro/claro y menú "Más" (frontend/shell.js).
mountShell({ document, window, storage: (() => { try { return window.localStorage; } catch { return undefined; } })(), hideDemo: Boolean(readSupabaseConfig()?.hideDemo), onThemeChange: () => { drawMapLayers(); } });
// SW-084: colores del tema para las capas del mapa (el CSS no llega a las polilíneas de Leaflet).
function themeColor(name, fallback) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; }

// initMap() and initDriverMap() both call this at page load, before window.L exists yet — without
// caching the in-flight promise, the second call would inject a second <script> tag, and whichever
// one resolves last silently replaces window.L out from under the map already built with the first
// instance (Leaflet ID collisions, layers detached from the visible map). Cache it so every caller
// awaits the same load.
let leafletLoadPromise = null;
function loadLeaflet() {
  if (leafletLoadPromise) return leafletLoadPromise;
  leafletLoadPromise = new Promise((resolve, reject) => {
    if (window.L) return resolve(window.L);
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.append(css);
    const script = document.createElement('script'); script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; script.onload = () => resolve(window.L); script.onerror = reject; document.head.append(script);
  }).catch((error) => { leafletLoadPromise = null; throw error; }); // allow a retry later instead of caching a permanent failure
  return leafletLoadPromise;
}
// SW-110: Operaciones · Mapa muestra la misma flota en vivo que ve el público (RPC public_live_fleet) y su selector.
// Con un camión elegido solo se ve ese camión, su recorrido y su ruta planificada; "todos" encuadra la flota.
const LIVE_ICON_KEY = 'smartwaste-live-icon';
let liveFleet = null;
let liveSelectedCode = null;
let liveFitPending = true;
let liveFocusCode = null;
let liveMarkers = [];
let liveControls = null;
let liveIcon = 'compactador';
try { const saved = window.localStorage?.getItem(LIVE_ICON_KEY); if (LIVE_ICONS.some((i) => i.id === saved)) liveIcon = saved; } catch { /* sin almacenamiento */ }
function liveVehicleRows() {
  const now = Date.now();
  return (liveFleet?.vehicles ?? []).map((v) => ({ ...v, statusText: describeVehicleStatus(v, now) }));
}
function renderLiveControlsAdmin() {
  if (!liveControls) return;
  liveControls.render({ vehicles: liveVehicleRows(), selectedCode: liveSelectedCode, icon: liveIcon, fullscreen: Boolean(document.fullscreenElement) });
}
async function refreshLiveFleet() {
  const cfg = citizenLiveConfig();
  if (!cfg) return;
  try {
    const payload = await createLiveFetchers({ cfg, municipalityId: cfg.municipality_id }).fetchFleet();
    liveFleet = normalizeLiveFleet(payload, Date.now());
    if (liveSelectedCode && !liveFleet.vehicles.some((v) => v.code === liveSelectedCode)) liveSelectedCode = null; // terminó su ruta
  } catch { /* se conserva la última flota conocida */ }
  renderLiveControlsAdmin();
}
function selectLiveVehicle(code) {
  liveFocusCode = null;
  if (!code) { liveSelectedCode = null; liveFitPending = true; closeDetail(); return; }
  const truck = trucks.find((item) => item.unit === code);
  if (truck) { selectTruck(truck.id); return; } // abre el detalle del camión y fija liveSelectedCode
  liveSelectedCode = code; drawMapLayers(); renderLiveControlsAdmin();
}
function setLiveIcon(next) {
  if (!LIVE_ICONS.some((i) => i.id === next)) return;
  liveIcon = next;
  try { window.localStorage?.setItem(LIVE_ICON_KEY, liveIcon); } catch { /* sin almacenamiento */ }
  drawMapLayers(); renderLiveControlsAdmin();
}
// Se monta una sola vez, cuando Leaflet ya creó el mapa: el selector vive dentro de #realMap y por eso también se ve en pantalla completa.
function mountLiveControlsAdmin() {
  if (liveControls || !citizenLiveConfig()) return;
  const host = document.createElement('div');
  host.className = 'live-controls-host';
  $('#realMap')?.append(host);
  liveControls = createLiveControls({ host, onSelect: selectLiveVehicle, onIcon: setLiveIcon, onFullscreen: toggleMapFullscreen });
  renderLiveControlsAdmin();
}
function initMap() {
  loadLeaflet().then((L) => {
    mapReady = true;
    const liveUi = Boolean(citizenLiveConfig());
    map = L.map('realMap', { zoomControl: !liveUi }).setView(pilotMunicipality.center, pilotMunicipality.zoom);
    if (liveUi) L.control.zoom({ position: 'bottomright' }).addTo(map); // el selector ocupa la esquina superior izquierda
    mountLiveControlsAdmin();
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
    drawMapLayers(L);
  }).catch(() => $('#realMap').classList.add('fallback-active'));
}
// When a route is selected (selectRoute()), the map focuses on just that route — its own polyline/
// stops, its assigned truck, and only the incidents tied to it — instead of the whole fleet.
// Selecting a truck/incident or closing the detail drawer clears selectedRouteId (see
// selectTruck()/selectIncident()/closeDetail() below) and returns to showing everything.
function drawMapLayers(L = window.L) {
  refreshControlCenter(); // SW-084: la lista de flota y los indicadores siguen el mismo ritmo que el mapa
  const colorPrimary = themeColor('--color-primary', '#0f7b4f'); const colorInfo = themeColor('--color-info', '#155eef');
  if (!mapReady) return;
  [...routeLayers, ...truckMarkers, ...incidentMarkers, ...liveMarkers].forEach((layer) => layer.remove()); routeLayers = []; truckMarkers = []; incidentMarkers = []; liveMarkers = [];
  const focusRoute = selectedRouteId ? routeById(selectedRouteId) : null;
  const liveVisible = (liveFleet?.vehicles ?? []).filter((v) => !liveSelectedCode || v.code === liveSelectedCode);
  const liveRoute = !focusRoute && liveSelectedCode ? routes.find((r) => r.name === liveVisible[0]?.routeName) : null;
  const visibleRoutes = focusRoute ? [focusRoute] : (liveRoute ? [liveRoute] : routes);
  // SW-110: el camión con posición en vivo se dibuja con el marcador público; con uno elegido se ocultan los demás.
  const liveCodes = new Set((liveFleet?.vehicles ?? []).map((v) => v.code));
  const baseTrucks = focusRoute ? trucks.filter((truck) => truck.routeId === focusRoute.id) : trucks;
  const visibleTrucks = liveSelectedCode ? [] : baseTrucks.filter((truck) => !liveCodes.has(truck.unit));
  const visibleIncidents = focusRoute ? incidents.filter((incident) => focusRoute.incidents.includes(incident.code)) : incidents;
  visibleRoutes.forEach((route) => {
    const path = routeGeometry(route.id); const cut = Math.max(1, Math.round((path.length - 1) * (route.progress / 100)));
    routeLayers.push(L.polyline(path.slice(0, cut + 1), { color: colorPrimary, weight: 7, opacity: .9 }).addTo(map));
    routeLayers.push(L.polyline(path.slice(cut), { color: colorInfo, weight: 6, opacity: .45, dashArray: '8 10' }).addTo(map).on('click', () => selectRoute(route.id)));
    routeLayers.push(...path.map((point, index) => L.circleMarker(point, { radius: index <= cut ? 5 : 4, color: index <= cut ? colorPrimary : colorInfo, fillOpacity: .85 }).addTo(map)));
  });
  let focusTruckPosition = null;
  visibleTrucks.forEach((truck) => {
    // SW-036: a fresh real GPS position (polled from vehicle_positions, see fetchRealPositions())
    // wins over the simulation entirely — bypasses simState/positionIndex, same "explicit position
    // beats derived one" priority routePosition() already gives truck.position. Stale (past
    // REAL_GPS_FRESHNESS_MS) or missing real data falls straight back to today's simulated path,
    // zero behavior change for every truck without real GPS active.
    const real = truck.real_id ? realPositions[truck.real_id] : null;
    const isFreshReal = Boolean(real && (Date.now() - real.capturedAt) < REAL_GPS_FRESHNESS_MS);
    const markerPosition = isFreshReal ? [real.latitude, real.longitude] : routePosition({ ...truck, positionIndex: simState[truck.id]?.index ?? truck.positionIndex });
    const marker = L.marker(markerPosition, { icon: L.divIcon({ className: 'leaflet-truck', html: truckIcon(truck, isFreshReal), iconSize: [44, 44], iconAnchor: [22, 22] }) }).addTo(map).on('click', () => selectTruck(truck.id));
    truckMarkers.push(marker);
    if (focusRoute) focusTruckPosition = markerPosition;
  });
  liveVisible.forEach((v) => {
    const statusColor = v.status === 'detenido' ? themeColor('--status-detenido', '#c0392b') : themeColor('--status-en-ruta', '#1d9b5f');
    if (v.path.length > 1) liveMarkers.push(L.polyline(v.path, { color: statusColor, weight: 4, opacity: .85 }).addTo(map));
    const divIcon = L.divIcon({ html: renderLiveMarker({ icon: liveIcon, status: v.status }), className: 'live-marker-wrap', iconSize: [34, 34], iconAnchor: [17, 17] });
    liveMarkers.push(L.marker([v.lat, v.lng], { icon: divIcon }).addTo(map).on('click', () => selectLiveVehicle(v.code)));
  });
  if (liveSelectedCode && liveVisible[0]) {
    const at = [liveVisible[0].lat, liveVisible[0].lng];
    if (liveFocusCode !== liveSelectedCode) { map.setView(at, Math.max(map.getZoom?.() ?? 0, 16)); liveFocusCode = liveSelectedCode; } else map.panTo(at, { animate: true });
  } else if (liveFitPending && !focusRoute && liveVisible.length) {
    liveFitPending = false;
    if (liveVisible.length === 1) map.setView([liveVisible[0].lat, liveVisible[0].lng], 16);
    else map.fitBounds(L.latLngBounds(liveVisible.map((v) => [v.lat, v.lng])), { padding: [40, 40], maxZoom: 16 });
  }
  visibleIncidents.forEach((incident) => { incidentMarkers.push(L.marker(incident.position, { icon: L.divIcon({ className: 'leaflet-incident', html: `<span>⚠<small>${incident.type}</small></span>`, iconSize: [90, 34] }) }).addTo(map).on('click', () => selectIncident(incident.code))); });
  // SW-043: keep the truck centered while a single route is focused, instead of re-fitting the
  // whole route's bounds on every redraw (which recenters on the path's static bounding box, not
  // where the truck actually is — most of a route's length is usually still ahead of it). fitBounds
  // once when a route is FIRST focused (so the initial zoom level shows the entire trajectory), then
  // panTo() the truck's live position on every subsequent redraw at that same zoom level — this
  // runs on every drawMapLayers() call, including the GPS polling tick (fetchRealPositions()), so a
  // real vehicle's marker stays centered as new positions arrive.
  if (focusRoute) {
    if (mapFocusRouteId !== focusRoute.id) { map.fitBounds(routeGeometry(focusRoute.id), { padding: [40, 40] }); mapFocusRouteId = focusRoute.id; }
    else if (focusTruckPosition) map.panTo(focusTruckPosition, { animate: true });
  } else {
    mapFocusRouteId = null;
  }
}

// Fullscreens #realMap itself (not the whole map-card), so the header/KPIs/detail drawer step
// aside and just the map fills the screen. Standard Fullscreen API — no library.
function toggleMapFullscreen() {
  const el = $('#realMap');
  if (!el) return;
  if (document.fullscreenElement) document.exitFullscreen?.();
  else el.requestFullscreen?.();
}
// Entering/exiting fullscreen resizes #realMap's actual pixel dimensions, which Leaflet doesn't
// pick up on its own — invalidateSize() makes it recalculate and re-tile correctly either way.
document.addEventListener('fullscreenchange', () => {
  if (mapReady) requestAnimationFrame(() => map.invalidateSize());
  const button = document.querySelector('[data-sim="fullscreen"]');
  if (button) button.textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa';
  renderLiveControlsAdmin();
});

function initDriverMap() {
  if (!document.getElementById('driverMap')) return; // SW-094: la web ya no tiene la vista del conductor (los choferes usan la app)
  loadLeaflet().then((L) => {
    driverMapReady = true;
    driverMap = L.map('driverMap', { zoomControl: false, attributionControl: false }).setView(pilotMunicipality.center, pilotMunicipality.zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(driverMap);
    drawDriverPositions();
  }).catch(() => { const el = $('#driverMap'); if (el) { el.classList.add('fallback-active'); el.innerHTML = '<div class="map-fallback"><strong>Mapa externo no disponible.</strong></div>'; } });
}
// Reads positionHistory (the demo stand-in for a `select * from vehicle_positions where
// vehicle_id=$1 order by captured_at` query) and redraws: planned route as a base line, the
// traveled trail as a solid line, and the most recent point as a distinct marker. Called on every
// poll tick and immediately on vehicle switch — cheap enough (a handful of points) to just redraw
// everything each time, same approach drawMapLayers() already uses for the main operational map.
function drawDriverPositions() {
  if (!driverMapReady) return;
  const L = window.L;
  const truck = trucks.find((item) => item.id === driverVehicleId);
  if (!truck?.routeId) return;
  // Keep the route/status text current on every poll, not just when the vehicle selector changes —
  // startSimulation() (the main operational map's simulation) mutates truck.progress/state on its
  // own timer, so a driver who stays on one vehicle would otherwise keep seeing a stale percentage.
  const routeInfo = $('#driverRouteInfo');
  if (routeInfo) routeInfo.innerHTML = `${pill(truck.state)} ${routeName(truck.routeId)} · ${truck.progress}% completado`;
  const startRouteControl = $('#driverRouteLifecycleControl');
  if (startRouteControl) startRouteControl.innerHTML = driverRouteLifecycleControl(truck);
  if (driverPlannedLayer) driverPlannedLayer.remove();
  driverPlannedLayer = L.polyline(routeGeometry(truck.routeId), { color: '#94a3b8', weight: 4, opacity: .6, dashArray: '6 8' }).addTo(driverMap);

  // Codex review (PR #87, P2): positionHistory accumulates both the simulator's seed/backfill/tick
  // points (source: 'simulator' or absent, see the module-init backfill loop) and real phone pings
  // (source: 'phone', buildPhoneGpsPing()) for the same vehicle — reading the raw array here drew
  // one mixed trail (a line jumping between the planned route and the handset) and derived stop
  // status from whichever points happened to exist, regardless of which mode is actually showing.
  // Filtering by source, not clearing/partitioning the store itself, keeps both histories intact so
  // switching modes back and forth never loses either one.
  const rawHistory = positionHistory.listPositions(driverVehicleId);
  const history = driverGpsMode === 'phone' ? rawHistory.filter((point) => point.source === 'phone') : rawHistory.filter((point) => point.source !== 'phone');
  const trail = history.map((point) => [point.latitude, point.longitude]);
  if (driverTrailLayer) driverTrailLayer.remove();
  driverTrailLayer = trail.length > 1 ? L.polyline(trail, { color: '#0f7b4f', weight: 5, opacity: .9 }).addTo(driverMap) : null;

  // SW-026: route_stops seeded at load time (top of this file) rendered as markers colored by
  // deriveStopStatus() against this same recorded trail (`history`, above) — no separate query or
  // refresh mechanism, reuses the polling this function is already called from.
  if (driverStopsLayer) driverStopsLayer.remove();
  const stopsWithStatus = operationsAdapter.listRouteStops(truck.routeId).map((stop) => ({ ...stop, status: deriveStopStatus(stop, history) }));
  driverStopsLayer = L.layerGroup(stopsWithStatus.map((stop) => L.circleMarker([stop.latitude, stop.longitude], {
    radius: 5,
    weight: 2,
    color: stop.status === 'recolectado' ? '#0f7b4f' : '#f59e0b',
    fillColor: stop.status === 'recolectado' ? '#0f7b4f' : '#f59e0b',
    fillOpacity: .85
  }).bindTooltip(`${stop.label} · ${stop.status}`))).addTo(driverMap);
  const stopsProgress = $('#driverStopsProgress');
  if (stopsProgress) {
    const collected = stopsWithStatus.filter((stop) => stop.status === 'recolectado').length;
    stopsProgress.textContent = stopsWithStatus.length ? `${collected}/${stopsWithStatus.length} recolectados` : '';
  }

  if (driverCurrentMarker) driverCurrentMarker.remove();
  if (driverAccuracyLayer) { driverAccuracyLayer.remove(); driverAccuracyLayer = null; }
  const last = history[history.length - 1];
  if (last) {
    // SW-029 fase 1: a real phone GPS point gets its own marker color (distinct from the simulated
    // blue) plus an accuracy circle — same trail/planned-route layers above already work for either
    // source, since both are just points in positionHistory.
    const isPhoneReal = driverGpsMode === 'phone' && last.source === 'phone';
    const markerColor = isPhoneReal ? '#dc2626' : '#155eef';
    driverCurrentMarker = L.circleMarker([last.latitude, last.longitude], { radius: 9, color: markerColor, weight: 3, fillColor: markerColor, fillOpacity: .9 }).addTo(driverMap);
    if (isPhoneReal && last.accuracy) {
      driverAccuracyLayer = L.circle([last.latitude, last.longitude], { radius: last.accuracy, color: markerColor, weight: 1, fillColor: markerColor, fillOpacity: .12 }).addTo(driverMap);
    }
    driverMap.panTo([last.latitude, last.longitude]);
  }
}
function startDriverPolling() { if (driverPollTimer) return; drawDriverPositions(); driverPollTimer = setInterval(drawDriverPositions, DRIVER_POLL_INTERVAL_MS); }
function stopDriverPolling() { clearInterval(driverPollTimer); driverPollTimer = null; }
// Every section is always in the DOM (single scrolling page, nav links just jump to an anchor —
// see frontend/index.html), so "navigate away from the view" means scrolled out of the viewport,
// not unmounted. IntersectionObserver starts/stops polling accordingly, so it doesn't run forever
// in the background once the driver never scrolls back to it.
function initDriverPolling() {
  const target = $('#driverMobile');
  if (!target) return;
  if (!('IntersectionObserver' in window)) { startDriverPolling(); return; }
  new IntersectionObserver((entries) => entries.forEach((entry) => (entry.isIntersecting ? startDriverPolling() : stopDriverPolling())), { threshold: .15 }).observe(target);
}
// SW-036: same start/stop/visibility-gated pattern as startDriverPolling()/stopDriverPolling()/
// initDriverPolling() just above, for the dispatcher's real-GPS overlay on the Operations map
// instead of the driver's own view. fetchRealPositions() is a safe no-op until realAdapter exists
// (Supabase configured and bootstrapRealBackend() resolved) — same guard every other real-adapter
// call in this file already uses, so this can start unconditionally at module init.
async function fetchRealPositions() {
  await refreshLiveFleet(); // SW-110: la flota en vivo se pide aunque aún no haya adaptador de datos reales
  if (!realAdapter) { if (mapReady && liveFleet) drawMapLayers(); return; }
  const result = await realAdapter.listLatestPositions();
  if (result.ok) {
    const next = {};
    result.data.forEach((row) => { next[row.vehicle_id] = { latitude: row.latitude, longitude: row.longitude, capturedAt: new Date(row.captured_at).getTime() }; });
    realPositions = next;
  }
  // Codex review on PR #52: freshness (REAL_GPS_FRESHNESS_MS) is only evaluated inside
  // drawMapLayers() itself — an already-rendered real-GPS marker never "ages out" on its own, it
  // only does so the next time it's redrawn. Redraw on every poll tick regardless of success/
  // failure (never blocks/breaks the map either way — rule 5), so a sustained Supabase outage
  // doesn't leave a stale position on screen still flagged as live GPS forever.
  if (mapReady) drawMapLayers();
}
function startOpsGpsPolling() { if (opsGpsPollTimer) return; fetchRealPositions(); opsGpsPollTimer = setInterval(fetchRealPositions, OPS_GPS_POLL_INTERVAL_MS); }
function stopOpsGpsPolling() { clearInterval(opsGpsPollTimer); opsGpsPollTimer = null; }
function initOpsGpsPolling() {
  const target = document.querySelector('[data-ops-view="mapa"]');
  if (!target) return;
  if (!('IntersectionObserver' in window)) { startOpsGpsPolling(); return; }
  new IntersectionObserver((entries) => entries.forEach((entry) => (entry.isIntersecting ? startOpsGpsPolling() : stopOpsGpsPolling())), { threshold: .15 }).observe(target);
}

// SW-027: registers a truck the driver view didn't know about at page load (one just assigned to a
// newly created route) — same DeviceSimulator/positionHistory machinery every other truck already
// goes through, just triggered later instead of at module load.
function registerDriverSimulator(truck) {
  if (driverSimulators[truck.id]) return;
  const simulator = new DeviceSimulator(truck.id, { getPath: () => routeGeometry(truck.routeId) });
  simulator.index = truck.positionIndex ?? 0;
  driverSimulators[truck.id] = simulator;
  if (!trucksWithRoute.some((item) => item.id === truck.id)) trucksWithRoute.push(truck);
  // SW-044: driverVehicleId is only ever picked once, at module init (line ~143) — with
  // SUPABASE_HIDE_DEMO=true or a real municipality starting empty, trucks is [] at that point, so
  // it starts out null. Nothing set it afterward when the first real vehicle-with-a-route showed
  // up: the <select> below re-renders with a real option and the browser defaults to showing it
  // (a <select> always visually shows its first option when none has the `selected` attribute),
  // but driverVehicleId itself stayed null — renderDriverMobile()'s trucks.find(...) then failed
  // to match, showing "Sin vehículo real asignado todavía." for a vehicle that was right there in
  // the dropdown. Only defaults when nothing is currently selected — never overrides an existing
  // (possibly user-chosen) selection.
  if (!driverVehicleId) driverVehicleId = truck.id;
  positionHistory.record(simulator.start());
  const select = $('#driverVehicleSelect');
  if (select) select.innerHTML = trucksWithRoute.map((item) => `<option value="${item.id}" ${item.id === driverVehicleId ? 'selected' : ''}>${item.unit}</option>`).join('');
  const routeInfo = $('#driverRouteInfo');
  if (routeInfo && driverVehicleId === truck.id) routeInfo.innerHTML = `${pill(truck.state)} ${routeName(truck.routeId)} · ${truck.progress}% completado`;
  const lifecycleControl = $('#driverRouteLifecycleControl');
  if (lifecycleControl && driverVehicleId === truck.id) lifecycleControl.innerHTML = driverRouteLifecycleControl(truck);
}
// Single place that assigns a vehicle to a route — used both by finishCreateRoute() (assignment at
// creation time) and assignVehicleToExistingRoute() (below, for a route created without one). Fixes
// a real bug found while adding the latter: route.truckId was never actually set on assignment
// (only truck.routeId was), so the detail panel always showed "Sin asignar" even for routes
// assigned at creation.
async function assignTruckToRoute(route, truck) {
  // Guard added alongside SW-042/044's equivalent fixes: operationsAdapter's own internal demo
  // state (a clone taken at module init) never learns about a route hydrated from Supabase after a
  // page reload — calling operationsAdapter.assignVehicle() for one throws "Route not found"
  // synchronously, uncaught here, silently killing this whole async function with nothing visible
  // to the user ("Asignar vehículo" does nothing). Same as assignDriverToTruck()/
  // startRouteManually()/completeRouteManually() already do.
  // SW-063: con vehículo real, la base real manda — se llama ANTES de mutar nada local, y si falla
  // no se asigna nada en pantalla (antes: se asignaba local siempre, el espejo al final era mudo).
  if (truck.real_id) {
    const realRouteId = route.real_id ?? route.id;
    try {
      const result = await realAdapter.assignVehicle(realRouteId, truck.real_id);
      if (!result?.ok) { showToast(`No se pudo asignar ${truck.unit} en la base real: ${result?.error?.message ?? 'error desconocido'}`, { type: 'error' }); return; }
    } catch (error) {
      showToast(`No se pudo asignar ${truck.unit} en la base real: ${error.message}`, { type: 'error' });
      return;
    }
  } else {
    operationsAdapter.assignVehicle(route.id, truck.id);
  }
  route.truckId = truck.unit;
  // SW-052: real routes repeat 2-3x/week with the same vehicle — the backend already opens a
  // brand-new route_run when one gets (re)assigned after the previous one finished
  // (findOrCreateActiveRouteRun, shared/operations-adapter.js), but this local route object only
  // ever advanced status forward (planned->assigned) and never reset when reassigning a vehicle to
  // an already-completed/verified route. Left alone, the UI kept showing the OLD corrida's
  // status/timing forever — no "Iniciar ruta" button, stale medido duration/distance — even though
  // a fresh route_run was correctly waiting server-side. Clearing these local fields is what makes
  // this read as a new corrida instead of a permanently "done" route.
  const isRepeat = route.status === 'completed' || route.status === 'verified';
  if (route.status === 'planned' || isRepeat) route.status = 'assigned';
  if (isRepeat) {
    route.started_at = undefined;
    route.completed_at = undefined;
    route.real_distance_meters = undefined;
    route.progress = 0;
  }
  truck.routeId = route.id; truck.state = 'active'; truck.positionIndex = 0; truck.progress = 0; truck.sector = route.sector ?? truck.sector; truck.updatedAt = 'Recién asignado';
  simState[truck.id] = { index: 0, progress: 0 };
  registerDriverSimulator(truck);
}
// Triggered from renderRouteDetail()'s "Asignar vehículo" action (route created without one).
async function assignVehicleToExistingRoute(routeId, vehicleId) {
  const route = routeById(routeId);
  const truck = trucks.find((item) => item.id === vehicleId);
  if (!route || !truck) return;
  await assignTruckToRoute(route, truck);
  showToast(`${truck.unit} asignado a "${route.name}".`);
  selectRoute(routeId); // re-render the detail panel so it reflects the new assignment immediately
  refreshRoutesList();
  refreshFleetSelects();
  // Codex review on PR #49: #resumen's counts (rutas activas, vehículos fuera de servicio) are a
  // snapshot taken at page load — without this they'd stay stale after every mutation that changes
  // them, same reason completeRouteManually()/the verify/resolve-incident handlers below already
  // re-render #supervisor on demand.
  refreshResumen();
}
// SW-049: the guided-mode form shown in renderRouteDetail() when the operator opted in from
// Configuración. Renders a single form covering whatever's actually missing (vehicle+driver, or
// just driver) instead of the two separate step-by-step controls (assignAction/driverAssignAction).
function renderGuidedPutInMotion(route, assignedTruck, stage) {
  if (stage === 'needs_vehicle') {
    const availableTrucks = trucks.filter(isTruckAvailable);
    if (!availableTrucks.length) return '<p class="demo">No hay vehículos disponibles para asignar — <a href="#operaciones/flota" data-scroll-to="fleetManagement">registra uno en Operaciones · Flota</a>.</p>';
    // Candidate drivers can't be filtered by the chosen vehicle's real_id yet (nothing is chosen
    // until the operator picks one) — same real-vs-demo kind filter driverAssignmentControl() uses,
    // applied against the route itself instead of a truck.
    const candidateDrivers = drivers.filter((driver) => Boolean(driver.real_id) === Boolean(route.real_id));
    if (!candidateDrivers.length) return '<p class="demo">No hay choferes disponibles para asignar — <a href="#operaciones/flota" data-scroll-to="fleetManagement">registra uno en Operaciones · Flota</a>.</p>';
    return `<div class="controls"><select id="guidedVehicleSelect">${availableTrucks.map((truck) => `<option value="${truck.id}">${truck.unit}</option>`).join('')}</select><select id="guidedDriverSelect">${candidateDrivers.map((driver) => `<option value="${driver.id}">${driver.name}</option>`).join('')}</select><button type="button" class="btn-primary" data-guided-start="${route.id}">Poner en marcha</button></div>
      <p class="demo">Modo guiado (Configuración): asigna vehículo, chofer e inicia la ruta en un solo paso.</p>`;
  }
  if (stage === 'needs_driver' && assignedTruck) {
    const candidateDrivers = drivers.filter((driver) => Boolean(driver.real_id) === Boolean(assignedTruck.real_id));
    if (!candidateDrivers.length) return '<p class="demo">No hay choferes disponibles para asignar.</p>';
    return `<div class="controls"><select id="guidedDriverSelect">${candidateDrivers.map((driver) => `<option value="${driver.id}">${driver.name}</option>`).join('')}</select><button type="button" class="btn-primary" data-guided-start="${route.id}">Poner en marcha</button></div>
      <p class="demo">Modo guiado (Configuración): asigna chofer e inicia la ruta en un solo paso.</p>`;
  }
  return '';
}
// SW-049: reads both selects' values BEFORE any await — each awaited step below (assignVehicleTo
// ExistingRoute/assignDriverToTruck) re-renders this exact detail panel via selectRoute(), which
// destroys and rebuilds #guidedVehicleSelect/#guidedDriverSelect with a different candidate list
// (or removes them entirely once no longer needed) — reading them after the first await would read
// a stale or missing element instead of the operator's actual choice.
async function putRouteInMotion(routeId) {
  const route = routeById(routeId);
  if (!route) return;
  const vehicleId = $('#guidedVehicleSelect')?.value ?? null;
  const driverId = $('#guidedDriverSelect')?.value ?? null;
  let truck = trucks.find((item) => item.routeId === routeId);
  if (!truck) {
    if (!vehicleId) return;
    await assignVehicleToExistingRoute(routeId, vehicleId);
    truck = trucks.find((item) => item.routeId === routeId);
  }
  if (!truck) return; // assignment failed upstream — nothing left to chain
  if (!truck.driverId) {
    if (!driverId) return;
    await assignDriverToTruck(truck.id, driverId);
  }
  const refreshedRoute = routeById(routeId);
  if (refreshedRoute?.status === 'assigned') await startRouteManually(routeId);
}
// Triggered from renderTruckDetail()'s "Asignar chofer"/"Reasignar chofer" action (SW-042). Unlike
// assignTruckToRoute() above, this never calls operationsAdapter.assignDriverToVehicle() for a
// real/hydrated truck: operationsAdapter's own internal demo state (a clone taken at module init,
// see shared/operations-adapter.js) never learns about vehicles hydrated from Supabase, so looking
// one up there would throw "Vehicle not found" — the local write for a real truck is just this
// function's own trucks[]/drivers[] mutation below, mirrored to Supabase separately.
async function assignDriverToTruck(vehicleId, driverId) {
  const truck = trucks.find((item) => item.id === vehicleId);
  const driver = drivers.find((item) => item.id === driverId);
  if (!truck || !driver) return;
  if (truck.real_id) {
    // SW-055: a real truck paired with a driver that hasn't finished syncing (no real_id yet) used
    // to silently skip the actual Supabase write here — the local assignment below would still look
    // successful forever. Now says so instead of looking identical to a real success.
    if (!driver.real_id) { showToast(`"${driver.name}" todavía no terminó de sincronizarse — no se puede asignar todavía.`, { type: 'error' }); return; }
    // SW-063: la base real manda ANTES de mutar nada local — si falla, no se asigna nada en
    // pantalla (antes: el espejo era mudo y la asignación local quedaba igual aunque fallara).
    try {
      const result = await realAdapter.assignDriverToVehicle(truck.real_id, driver.real_id);
      if (!result?.ok) { showToast(`No se pudo asignar ${driver.name} en la base real: ${result?.error?.message ?? 'error desconocido'}`, { type: 'error' }); return; }
    } catch (error) {
      showToast(`No se pudo asignar ${driver.name} en la base real: ${error.message}`, { type: 'error' });
      return;
    }
    showToast(`${driver.name} asignado a ${truck.unit}.`);
  } else {
    operationsAdapter.assignDriverToVehicle(truck.id, driver.id);
    showToast(`${driver.name} asignado a ${truck.unit}.`);
  }
  // A driver drives one truck at a time — clear them from wherever they were assigned before,
  // same constraint shared/operations-adapter.js's assignDriverToVehicle() enforces server-side.
  trucks.forEach((item) => { if (item.driverId === driver.id) item.driverId = null; });
  truck.driverId = driver.id;
  // SW-048: this is now also reachable from renderRouteDetail()'s embedded driverAssignAction —
  // re-render whichever detail panel is actually open (route or truck) instead of always jumping
  // to the truck's own panel, so assigning a driver from a route's detail keeps the dispatcher on
  // that route instead of yanking them over to Flota.
  if (selectedRouteId) selectRoute(selectedRouteId); else selectTruck(vehicleId);
  refreshFleetSelects();
}
// Triggered from renderRouteDetail()'s "Reoptimizar ruta" action (roadmap item 4, "reoptimización
// dinámica" — suggestion only, docs/TECHNICAL_DEBT_REGISTER.md #21). Computes and displays a
// suggested new order for the route's still-pending stops from the truck's current position; never
// writes to route_stops/route_paths. "Pending" is approximated as the tail of the sequence-ordered
// stop list beyond route.progress% — route.covered/route.pending are static counts never updated
// by the simulation tick, so they can't be used to know which stops are actually done.
function previewRouteReoptimization(routeId) {
  const route = routeById(routeId);
  const truck = trucks.find((item) => item.routeId === routeId);
  if (!route || !truck) return;
  // Codex review on PR #46: this used to approximate "pending" as the tail of the sequence-ordered
  // stop list beyond route.progress% — route.progress can disagree with which stops were actually
  // collected, so that slice could exclude uncollected stops or include already-collected ones.
  // Use the same real per-stop status the driver view already derives (drawDriverPositions(),
  // above) from positionHistory/deriveStopStatus() instead — populated for every truck with a
  // route (registerDriverSimulator(), called both at module init and for hydrated real routes),
  // not just the one currently shown in the driver view.
  const trail = positionHistory.listPositions(truck.id);
  // Codex review on PR #47: for a Supabase-hydrated route, hydrateRoutes() (above) already knows
  // the real per-stop status at hydration time (via listRouteStopsWithStatus()) but the trail it
  // seeds afterward is only a synthetic single point — deriving purely from that trail would forget
  // every collection recorded before this page loaded. hydrateRoutes() now also persists that
  // status onto the seeded stop (see its saveRouteStops() call), so treat 'recolectado' from either
  // source as authoritative — a stop already known collected must never be un-collected here.
  const stops = operationsAdapter.listRouteStops(routeId).map((stop) => {
    const derivedStatus = deriveStopStatus(stop, trail);
    const status = stop.status === 'recolectado' || derivedStatus === 'recolectado' ? 'recolectado' : 'pendiente';
    return { ...stop, status };
  });
  const pendingStops = stops.filter((stop) => stop.status !== 'recolectado');
  // Codex review on PR #47: this used to derive the truck's current position from simState (only
  // advanced while the map simulation is running), while pending stops above are derived from
  // positionHistory (advanced independently every 4s by tickDriverTelemetry()) — the two could
  // disagree about how far along the truck actually is. Anchor the optimization's starting point to
  // the same trail used for stop status, falling back to the simState-based position only when no
  // trail exists yet (e.g. a route just assigned, nothing emitted).
  const lastTrailPoint = trail[trail.length - 1];
  // Same pattern drawMapLayers() (above) uses for a truck's live marker position — truck.positionIndex
  // itself is never updated by the simulation tick, only simState[truck.id].index is.
  const currentPosition = lastTrailPoint
    ? [lastTrailPoint.latitude, lastTrailPoint.longitude]
    : routePosition({ ...truck, positionIndex: simState[truck.id]?.index ?? truck.positionIndex });
  routeReoptimizationPreview = { routeId, ...suggestReoptimizedOrder(currentPosition, pendingStops) };
  selectRoute(routeId);
}
// Triggered from renderRouteDetail()'s "Marcar como completada" action — startSimulation()'s tick
// caps progress at 99 (Math.min(99, ...)), so nothing else ever transitions a route to 'completed';
// without this, a route could run in the demo forever and never reach Supervisor's verification
// queue (renderSupervisor()'s pendingVerification list, gated on status === 'completed').
// SW-044: "Iniciar ruta" — previously nothing in the UI ever called operationsAdapter.startRoute()/
// realAdapter.startRoute() at all; a route jumped straight from "asignada" a "completada" sin
// ningún momento de arranque capturado, así que la duración nunca se podía medir (solo estimar por
// fórmula, ver shared/impact-center.js). Reachable both from the route detail panel (admin/
// dispatcher, renderRouteDetail() below) and from the driver's own Conductor view
// (startAssignedRoute(), further down) — either can start it, matching how either can already
// complete it (completeRouteManually()). Guards the operationsAdapter call by !route.real_id — a
// gap found while building SW-042: operationsAdapter's own internal demo state never learns about
// a route hydrated from Supabase, so calling it for one throws "Route not found"; only safe to call
// for a route this session actually created locally (no real_id yet, or a pure demo route).
async function startRouteManually(routeId) {
  const route = routeById(routeId);
  if (!route) return;
  // SW-063: con ruta real, la base real manda ANTES de mutar nada local — si falla, no se marca
  // "iniciada" en pantalla (antes: se marcaba igual, optimista, y el fallo del espejo solo avisaba
  // después sin revertir nada).
  let startedAt = route.started_at ?? new Date().toISOString();
  if (route.real_id) {
    try {
      const result = await realAdapter.startRoute(route.real_id);
      if (!result?.ok) { showToast(`No se pudo iniciar "${route.name}" en la base real: ${result?.error?.message ?? 'error desconocido'}`, { type: 'error' }); return; }
      if (result.data?.started_at) startedAt = result.data.started_at; // el timestamp real gana sobre el sello local optimista
    } catch (error) {
      showToast(`No se pudo iniciar "${route.name}" en la base real: ${error.message}`, { type: 'error' });
      return;
    }
  } else {
    operationsAdapter.startRoute(routeId);
  }
  route.status = 'started';
  if (!route.started_at) route.started_at = startedAt;
  showToast(`Ruta "${route.name}" iniciada.`);
  // Only re-opens the route detail drawer if it's already showing this route (admin/dispatcher
  // clicking "Iniciar ruta" there) — this is also reachable from the driver's own Conductor view
  // (driverRouteLifecycleControl(), via driverStartRoute() below), which must NOT get yanked into
  // the operations detail panel just because the chofer started their own route.
  if (selectedRouteId === routeId) selectRoute(routeId);
  const driverTruck = trucks.find((item) => item.id === driverVehicleId);
  const driverStartControl = $('#driverRouteLifecycleControl');
  if (driverStartControl && driverTruck?.routeId === routeId) driverStartControl.innerHTML = driverRouteLifecycleControl(driverTruck);
  refreshRoutesList();
  refreshResumen();
}
// SW-044 (revisión tras pruebas en staging): ties the driver's own route lifecycle buttons
// (driverRouteLifecycleControl()) to their GPS sharing automatically — one tap to start the route
// AND start broadcasting position, one tap to finish AND stop. Confirmed with the Project Owner as
// the primary workflow. Deliberately NOT reused by admin/dispatcher's plain [data-start-route]/
// [data-complete-route] buttons in renderRouteDetail() — those are a GPS-free backup path and must
// never toggle another person's (the driver's) GPS sharing state.
async function driverStartRoute(routeId) {
  await startRouteManually(routeId);
  await startDriverGps();
}
async function driverCompleteRoute(routeId) {
  // SW-083: el combustible se valida ANTES de apagar el GPS (un error de tecleo no debe costar el recorrido)
  // y se registra mientras la asignación del chofer sigue vigente. Es opcional: vacío = omitido.
  const fuel = parseFuelGallons($('#driverFuelLiters')?.value);
  if (!fuel.ok) { showToast(fuel.message, { type: 'error' }); $('#driverFuelLiters')?.focus(); return; }
  let fuelEntry = null;
  if (fuel.liters != null && realAdapter && driverAuthContext) {
    const assignment = driverTelemetrySession?.assignment ?? (await realAdapter.findOwnVehicleAssignment(driverAuthContext.user_id)).data;
    fuelEntry = buildFuelEntry({ liters: fuel.liters, assignment, municipalityId: driverAuthContext.municipality_id });
  }
  if (fuelEntry) {
    const saved = await realAdapter.logFuel(fuelEntry);
    if (!saved?.ok) showToast(`No se pudo guardar el combustible: ${saved?.error?.message ?? 'error desconocido'}. Avisa a tu supervisor.`, { type: 'error' });
    else { showToast(`Combustible guardado: ${fuel.gallons} galones.`); const fuelInput = $('#driverFuelLiters'); if (fuelInput) fuelInput.value = ''; /* evita duplicar si hay que reintentar */ }
  }
  // Stop producing samples, then wait for the last accepted browser event to reach Supabase before
  // completeRoute() calculates distance and stamps the final GPS metrics on route_runs.
  await stopDriverGps({ flush: true });
  // Codex review (PR #87, P2): this only stopped the real GPS-sharing watch above — a driver who
  // had switched to "GPS del teléfono" (SW-029, demo/tour mode) kept that watch, its Wake Lock, and
  // positionHistory recording running after finishing the route, with no way back to "Simulado"
  // short of manually toggling the selector.
  if (driverGpsMode === 'phone') { setDriverGpsMode('simulado'); syncDriverGpsModeSelect(); }
  await completeRouteManually(routeId);
}
async function completeRouteManually(routeId) {
  const route = routeById(routeId);
  if (!route) return;
  // SW-063: con ruta real, la base real manda ANTES de mutar nada local — si falla, no se marca
  // "completada" en pantalla. Como consecuencia, ya no hace falta re-renderizar el detalle dos
  // veces (antes: una vez optimista mientras la escritura real seguía en vuelo, y otra después para
  // corregir la carrera documentada en el bug de SW-045/staging — esa carrera ya no existe porque
  // ahora se espera la confirmación real antes de la única mutación/render local).
  let updated;
  if (route.real_id) {
    try {
      const result = await realAdapter.completeRoute(route.real_id);
      if (!result?.ok) { showToast(`No se pudo completar "${route.name}" en la base real: ${result?.error?.message ?? 'error desconocido'}`, { type: 'error' }); return; }
      updated = result.data;
    } catch (error) {
      showToast(`No se pudo completar "${route.name}" en la base real: ${error.message}`, { type: 'error' });
      return;
    }
  } else {
    operationsAdapter.completeRoute(routeId);
  }
  route.status = 'completed'; route.progress = 100;
  // SW-044: only stamps if this route was actually started via startRouteManually() above —
  // completing without starting first stays possible (unchanged from before this hito, e.g.
  // skipping straight to "Completar"), it just means no measured duration, same as any demo route.
  if (route.started_at && !route.completed_at) route.completed_at = updated?.completed_at ?? new Date().toISOString();
  // SW-045: distance_meters solo llega si hubo suficiente rastro de GPS real durante la corrida —
  // ausente para una ruta demo o una real sin GPS activo, y ahí se sigue mostrando la distancia
  // estimada del trazo dibujado (route.distanceKm), sin cambios.
  if (updated?.distance_meters != null) route.real_distance_meters = updated.distance_meters;
  if (updated?.gps_points_count != null) route.gps_points_count = updated.gps_points_count;
  if (updated?.gps_started_at) route.gps_started_at = updated.gps_started_at;
  if (updated?.gps_ended_at) route.gps_ended_at = updated.gps_ended_at;
  const truck = trucks.find((item) => item.routeId === routeId);
  if (truck) { truck.state = 'completed'; truck.progress = 100; }
  // SW-055: found repeatedly in staging — completing a route silently frees its vehicle
  // (isTruckAvailable() already treats a completed/verified route's truck as available again,
  // SW-044) but nothing ever said so, which is exactly what read as "los choferes no se liberan."
  showToast(truck ? `Ruta "${route.name}" completada — ${truck.unit} ya está disponible para asignar.` : `Ruta "${route.name}" completada.`);
  // SW-044: same guard as startRouteManually() — this is now also reachable from the driver's own
  // Conductor view (driverCompleteRoute() below), which must not get yanked into the operations
  // detail panel just because the chofer finished their own route.
  if (selectedRouteId === routeId) selectRoute(routeId);
  const driverTruck = trucks.find((item) => item.id === driverVehicleId);
  const driverLifecycleControl = $('#driverRouteLifecycleControl');
  if (driverLifecycleControl && driverTruck?.routeId === routeId) driverLifecycleControl.innerHTML = driverRouteLifecycleControl(driverTruck);
  refreshRoutesList();
  // Supervisor's "pendientes de verificación" queue is only re-rendered on demand (same as the
  // existing verify/resolve-incident handlers do) — without this it stays stale showing whatever
  // was true when #supervisor was last rendered, even though route.status just changed above.
  refreshSupervisor();
  refreshResumen();
}
// SW-039 audit: Supervisor's "Verificar" button used to only set route.status directly — it never
// even called the demo adapter's own verifyRoute(), let alone mirrored to a real backend, unlike
// every other route-status transition in this file (assignTruckToRoute()/completeRouteManually()
// above). Follows the exact same demo-then-mirror pattern as completeRouteManually().
async function verifyRouteManually(routeId) {
  const route = routeById(routeId);
  if (!route) return;
  // SW-063: con ruta real, la base real manda ANTES de mutar nada local — si falla, no se marca
  // "verificada" en pantalla.
  if (route.real_id) {
    try {
      const result = await realAdapter.verifyRoute(route.real_id);
      if (!result?.ok) { showToast(`No se pudo verificar "${route.name}" en la base real: ${result?.error?.message ?? 'error desconocido'}`, { type: 'error' }); return; }
    } catch (error) {
      showToast(`No se pudo verificar "${route.name}" en la base real: ${error.message}`, { type: 'error' });
      return;
    }
  } else {
    operationsAdapter.verifyRoute(routeId);
  }
  route.status = 'verified';
  refreshSupervisor();
  refreshResumen();
  showToast(`Ruta "${route.name}" verificada.`);
}
// SW-058: unlike the demo `incidents` "Marcar resuelta" handler (pure local mutation, no adapter),
// a real citizen report has no demo/local mirror at all — there's only ever the real write. No
// optimistic local update here for that reason; the row is removed from realCitizenReports once
// the server confirms it, not before.
async function resolveCitizenReportManually(reportId) {
  if (!realAdapter) return;
  const report = realCitizenReports.find((item) => item.id === reportId);
  if (!report) return;
  const result = await realAdapter.updateCitizenReportStatus(reportId, 'resolved');
  if (!result.ok) { showToast(`No se pudo marcar el reporte "${report.folio}" como resuelto: ${result.error.message}`, { type: 'error' }); return; }
  realCitizenReports = realCitizenReports.filter((item) => item.id !== reportId);
  refreshSupervisor();
  showToast(`Reporte "${report.folio}" marcado como resuelto.`);
}

function initCreateRouteMap() {
  loadLeaflet().then((L) => {
    createRouteMapReady = true;
    createRouteMap = L.map('createRouteMap', { zoomControl: false, attributionControl: false }).setView(pilotMunicipality.center, pilotMunicipality.zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(createRouteMap);
    // Free clicks only — no snapping to real streets/routing network, by design (out of scope).
    createRouteMap.on('click', (event) => { if (createRouteLocked) return; drawnRoutePoints = addPoint(drawnRoutePoints, [event.latlng.lat, event.latlng.lng]); redrawCreateRouteTrace(); });
  }).catch(() => { const el = $('#createRouteMap'); if (el) { el.classList.add('fallback-active'); el.innerHTML = '<div class="map-fallback"><strong>Mapa externo no disponible.</strong></div>'; } });
}
function redrawCreateRouteTrace() {
  if (!createRouteMapReady) return;
  const L = window.L;
  if (createRoutePolyline) createRoutePolyline.remove();
  createRoutePolyline = drawnRoutePoints.length > 1 ? L.polyline(drawnRoutePoints, { color: getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim() || '#0f7b4f', weight: 4 }).addTo(createRouteMap) : null;
  createRouteMarkers.forEach((marker) => marker.remove());
  // SW-086: los puntos se arrastran para corregir el trazo; al soltar, route-draft decide el nuevo arreglo.
  createRouteMarkers = drawnRoutePoints.map((point, index) => {
    const marker = L.marker(point, { draggable: !createRouteLocked, icon: L.divIcon({ className: 'sw-routes__pin', html: '<span></span>', iconSize: [22, 22], iconAnchor: [11, 11] }), keyboard: false }).bindTooltip(`Punto ${index + 1}`).addTo(createRouteMap);
    marker.on('drag', (event) => { const at = event.target.getLatLng(); const live = movePoint(drawnRoutePoints, index, [at.lat, at.lng]); if (createRoutePolyline) createRoutePolyline.setLatLngs(live); });
    marker.on('dragend', (event) => { const at = event.target.getLatLng(); drawnRoutePoints = movePoint(drawnRoutePoints, index, [at.lat, at.lng]); redrawCreateRouteTrace(); });
    return marker;
  });
  const previewEl = $('#createRoutePreview');
  if (previewEl) {
    const base = previewDraft({ points: drawnRoutePoints });
    // Tiempo estimado: 2,5 min por parada (promedio del rango 2-3 min que ya usa la app), no un dato medido.
    previewEl.innerHTML = renderDraftPreview(previewDraft({ points: drawnRoutePoints, durationSeconds: base.stopsCount * 150 }));
  }
  const status = $('#createRouteStatus');
  if (status) status.textContent = '';
  // Codex review on PR #31: a saved route's trip preview stayed visible while a new draft was
  // already being traced (or failed validation) — clear it as soon as the trace changes so it
  // can't be mistaken for the new draft's breakdown.
  const tripPreview = $('#createRouteTripPreview');
  if (tripPreview) tripPreview.textContent = '';
}

// SW-029: tab navigation — only one top-level section visible at a time, switched by the existing
// #hash nav links (frontend/index.html), so a reload/shared link on a specific tab still lands on
// it. Each renderXxx() call at the top of this file already produces one <section> as a direct
// child of #app, in a fixed order (resumen, operaciones, supervisor, ciudadania, impacto,
// master) — no change needed there, this only toggles which one has the existing `.hidden` class.
// Fase 3 UX extends this one level deeper for #operaciones: its hash can carry a sub-vista
// (#operaciones/mapa, #operaciones/rutas, ...), so section matching only looks at the part before
// the first "/".
const SECTION_IDS = Array.from(app.children).map((section) => section.id);
// Codex review on PR #49: 'mapa' and 'municipal' used to be their own top-level sections — any
// bookmarked/shared URL ending in one of those hashes must keep landing on the equivalent content
// instead of silently falling back to 'resumen'. 'municipal' held Rutas/Flota/Incidencias together;
// 'rutas' (its first, most prominent list) is the closest single sub-vista to redirect to.
const LEGACY_HASH_REDIRECTS = { mapa: 'operaciones/mapa', municipal: 'operaciones/rutas' };
// Rewrites a legacy hash to its new home; returns true if it did (caller should stop, since setting
// location.hash fires its own hashchange that will re-enter this whole flow with the new hash).
function redirectLegacyHash() {
  const id = location.hash.slice(1).split('/')[0];
  if (!LEGACY_HASH_REDIRECTS[id]) return false;
  location.hash = LEGACY_HASH_REDIRECTS[id];
  return true;
}
function sectionFromHash() {
  const id = location.hash.slice(1).split('/')[0];
  return SECTION_IDS.includes(id) ? id : SECTION_IDS[0];
}
function currentOpsView() {
  const [id, view] = location.hash.slice(1).split('/');
  return id === 'operaciones' && OPS_VIEWS.includes(view) ? view : OPS_VIEWS[0];
}
function showOpsView(view) {
  document.querySelectorAll('#operaciones [data-ops-view]').forEach((panel) => panel.classList.toggle('hidden', panel.dataset.opsView !== view));
  document.querySelectorAll('#operaciones [data-ops-nav]').forEach((tab) => tab.classList.toggle('active', tab.dataset.opsNav === view));
  // Same invalidateSize() rationale as showSection() below — a Leaflet map built while its
  // container was display:none (i.e. its ops-panel wasn't the active sub-vista yet) reports zero
  // size until told to recalculate.
  if (view === 'mapa' && mapReady) requestAnimationFrame(() => map.invalidateSize());
  if (view === 'rutas') requestAnimationFrame(() => { if (createRouteMapReady) createRouteMap.invalidateSize(); drawRutasMiniMap(); });
  if (view === 'estadisticas') refreshEfficiencyDashboard();
}
let citizenLive = null;
// SW-101: el mapa en vivo solo corre mientras Ciudadanía está visible (sondeo cada 15 s y Leaflet con tamaño correcto).
function syncCitizenLive(id) {
  const root = document.getElementById('citizenLiveRoot');
  if (id !== 'ciudadania' || !root) { citizenLive?.stop(); citizenLive = null; return; }
  if (citizenLive) return;
  const cfg = citizenLiveConfig();
  if (!cfg) return;
  citizenLive = mountLiveMap({ root, win: window, variant: 'section', municipalityId: cfg.municipality_id, loadLeaflet, ...createLiveFetchers({ cfg, municipalityId: cfg.municipality_id }) });
}
function showSection(id) {
  Array.from(app.children).forEach((section) => section.classList.toggle('hidden', section.id !== id));
  document.querySelectorAll('.topbar nav a').forEach((link) => link.classList.toggle('active', link.getAttribute('href') === `#${id}`));
  if (id === 'operaciones') showOpsView(currentOpsView());
  syncCitizenLive(id);
  // Codex review (PR #75, P2): re-fetches real citizen reports every time Supervisor is entered
  // (same "refetch on view entry" precedent as showOpsView()'s 'estadisticas' branch above) —
  // otherwise a report submitted after login bootstrap never appeared without a full page reload.
  // refreshCitizenReportsBlock() only patches its own div, never calls showSection() itself, so this
  // can't loop back into showSection('supervisor').
  if (id === 'supervisor') refreshCitizenReportsBlock();
  if (id === 'resumen') refreshOnboardingSteps();
  if (id === 'resumen' && realAdapter) refreshResumenSemana(); // SW-093: datos frescos al volver a Inicio
  // SW-030: same "refetch on tab entry" precedent as the Supervisor line above — a corrida real
  // recién medida, o una parada recién guardada, no debería requerir un reload completo para
  // aparecer en las comparaciones con datos reales.
  if (id === 'impacto') { if (HIDE_DEMO) loadImpactReal(); else hydrateRealComparisonData(); }
}
window.addEventListener('hashchange', () => { if (!redirectLegacyHash()) showSection(sectionFromHash()); });
// SW-036 fix: an outerHTML replace swaps in a brand-new element that never had the 'hidden' class
// showSection() toggles on/off — every $('#resumen').outerHTML = renderSummary()/$('#supervisor')
// .outerHTML = renderSupervisor() call site (refresh-on-mutation, added for the PR #49 Codex
// review) was silently un-hiding that section on top of whatever tab the user was actually on,
// found while verifying SW-036's polling target visibility. showSection(sectionFromHash()) after
// the replace is idempotent — it just re-applies the correct hidden state for every section.
function refreshResumen() { $('#resumen').outerHTML = renderSummary(); showSection(sectionFromHash()); }
function refreshSupervisor() { $('#supervisor').outerHTML = renderSupervisor(); showSection(sectionFromHash()); }
// Selecting a truck/route/incident updates #detail and the map, but both live inside the "mapa"
// sub-vista of #operaciones — invisible while the click came from another tab/sub-vista (e.g. the
// route list in "rutas"). Jumping to "operaciones/mapa" on selection is what actually shows the
// user the result of their click. Only called from the real click handler below, never from
// selectTruck()/selectRoute()/selectIncident() themselves, since the simulation loop re-calls those
// every tick just to refresh the open detail panel — doing it there would yank the user back to the
// map every ~2s even after they navigate away.
function goToMapTab() {
  const target = 'operaciones/mapa';
  if (location.hash.slice(1) === target) showSection('operaciones');
  else location.hash = target;
}
function undoLastRoutePoint() { if (createRouteLocked) return; drawnRoutePoints = undoPoint(drawnRoutePoints); redrawCreateRouteTrace(); }
function clearRoutePoints() { if (createRouteLocked) return; drawnRoutePoints = clearPoints(); redrawCreateRouteTrace(); }
// (a) createRoute() for the metadata, (b) persist the drawn geometry (route_paths), (c)
// generateRouteStopPoints()/saveRouteStops() — the exact same SW-025/026 functions used for the
// bundled demo routes, not reimplemented — over the freshly drawn path, so the new route gets
// collection points automatically. savePathPoints() (SW-033: no longer a routePaths[routeId] = path
// runtime mutation) is what plugs the new route into DeviceSimulator/routePosition/drawMapLayers/
// drawDriverPositions: they all read geometry through routeGeometry() (module init, above), which
// doesn't otherwise know or care whether a route is one of the 5 bundled demo ones or hand-drawn.
// SW-028: matches the default in supabase/migrations/202607150008_sw025_vehicle_capacity.sql
// (vehicles.max_stops default 20) — demo trucks (shared/demo-data.js) have no max_stops field at
// all, so this is the fallback when computing the trip preview below for a demo vehicle.
const DEFAULT_MAX_STOPS = 20;
// Pure formatting, no persistence: splitIntoTrips()'s grouping is purely informational here (see
// docs/TECHNICAL_DEBT_REGISTER.md and the architecture decision already made for SW-025/026 —
// trips are NOT their own persisted concept; route_runs remains the natural extension for that once
// there's real dispatch). Never touches route_stops/route_paths.
function formatTripPreview(trips) {
  if (trips.length <= 1) return `1 viaje, ${trips[0]?.length ?? 0} parada(s).`;
  return trips.map((trip, index) => `Viaje ${index + 1}: paradas ${trip[0].sequence}-${trip[trip.length - 1].sequence}`).join(' · ');
}
async function finishCreateRoute() {
  if (editingRouteId) return finishEditRoute();
  const status = $('#createRouteStatus');
  const tripPreview = $('#createRouteTripPreview');
  const nameInput = $('#createRouteName');
  const name = nameInput?.value.trim();
  if (tripPreview) tripPreview.textContent = '';
  const draftCheck = validateDraft({ name, points: drawnRoutePoints, saving: createRouteSaving });
  if (!draftCheck.ok) { if (status) status.textContent = draftCheck.message; return; }
  const startTime = normalizeStartTime($('#createRouteStart')?.value);
  const days = normalizeDays(draftDays).length ? normalizeDays(draftDays) : null;
  createRouteSaving = true;
  try {
    await finishCreateRouteSave({ name, startTime, days, status, tripPreview, nameInput });
  } finally { createRouteSaving = false; }
}
// SW-086b: guardar los cambios de una ruta existente. Con base real, la escritura manda: lo que falla no se aplica en pantalla.
async function finishEditRoute() {
  const status = $('#createRouteStatus');
  const route = routeById(editingRouteId);
  if (!route || !editingBefore) return;
  const name = $('#createRouteName')?.value.trim() ?? '';
  const check = validateEdit({ name, points: drawnRoutePoints, geometryAllowed: !createRouteLocked, saving: createRouteSaving });
  if (!check.ok) { if (status) status.textContent = check.message; return; }
  const startTime = normalizeStartTime($('#createRouteStart')?.value);
  const pickedVehicle = $('#createRouteVehicle')?.value || editingBefore.vehicleId;
  const after = { name, startTime: startTime ?? '', days: draftDays, vehicleId: pickedVehicle, points: createRouteLocked ? editingBefore.points : drawnRoutePoints };
  const diff = diffEdit(editingBefore, after);
  if (!diff.changed) { closeNewRoute(); showToast('No hay cambios que guardar.'); return; }
  createRouteSaving = true;
  const finishBtn = $('#createRouteFinish'); if (finishBtn) finishBtn.disabled = true;
  const problems = [];
  try {
    const realId = route.real_id ?? route.id;
    if (diff.geometry) {
      const optimize = $('#createRouteOptimize')?.checked ?? false;
      const ordered = optimize ? optimizeWaypointOrder(drawnRoutePoints.slice()) : drawnRoutePoints.slice();
      if (status) status.textContent = 'Calculando trazo sobre calles reales…';
      const road = await fetchRoadRoute(ordered);
      const path = road.ok ? road.path : ordered;
      const stopPoints = generateRouteStopPoints(path);
      const pathRows = path.map(([latitude, longitude], index) => ({ sequence: index + 1, latitude, longitude }));
      let saved = true;
      if (realAdapter) {
        try {
          const r = await realAdapter.replaceRouteGeometry(realId, pathRows, stopPoints);
          if (!r?.ok) { saved = false; problems.push(`el trazo: ${r?.error?.message ?? 'error desconocido'}`); }
        } catch (error) { saved = false; problems.push(`el trazo: ${error.message}`); }
      }
      if (saved) {
        operationsAdapter.replaceRouteGeometry(route.id, pathRows, stopPoints);
        route.stops = stopPoints.length; route.pending = stopPoints.length; route.covered = 0;
        route.distanceKm = Math.round((path.slice(1).reduce((t, p, i) => t + haversineMeters(path[i], p), 0) / 1000) * 10) / 10;
      }
    }
    if (diff.meta) {
      const payload = routeUpdatePayload({ name, startTime, days: draftDays });
      let saved = true;
      if (realAdapter) {
        try {
          const r = await realAdapter.updateRoute(realId, payload);
          if (!r?.ok) { saved = false; problems.push(`los datos: ${r?.error?.message ?? 'error desconocido'}`); }
        } catch (error) { saved = false; problems.push(`los datos: ${error.message}`); }
      }
      if (saved) { route.name = payload.name; route.startTime = payload.start_time; route.days = payload.days_of_week; }
    }
    if (diff.vehicle) {
      const truck = trucks.find((t) => t.id === pickedVehicle);
      if (truck) await assignTruckToRoute(route, truck);
    }
  } finally { createRouteSaving = false; if (finishBtn) finishBtn.disabled = false; }
  if (problems.length) { if (status) status.textContent = `No se pudo guardar ${problems.join(' · ')}. Revisa e intenta de nuevo.`; showToast('Algunos cambios no se guardaron.', { type: 'error' }); refreshRoutesList(); return; }
  rutasFocusId = route.id;
  closeNewRoute();
  refreshResumen();
  refreshFleetSelects();
  if (mapReady) drawMapLayers();
  showToast(`Ruta "${route.name}" actualizada.`);
}
async function finishCreateRouteSave({ name, startTime, days, status, tripPreview, nameInput }) {

  const routeId = `route-custom-${Date.now().toString(36)}`;
  // Roadmap item 2 ("optimización de orden de paradas"): opt-in via #createRouteOptimize,
  // unchecked by default so the default flow is byte-identical to before this feature. When
  // checked, reorders the clicked waypoints (keeping the first click fixed as the depot/start)
  // before they're sent to OSRM — the order must be decided first, since OSRM only snaps whatever
  // order it's given to real streets, it doesn't re-decide visiting order.
  const optimizeOrder = $('#createRouteOptimize')?.checked ?? false;
  const clickOrderPath = drawnRoutePoints.slice();
  // "Trazado inteligente" (roadmap item 1): try to snap the (possibly reordered) waypoints to real
  // street geometry via OSRM. Any failure (network, timeout, malformed response) falls back to the
  // straight-line path in that same order — this must never block route creation (rule 5).
  const straightPath = optimizeOrder ? optimizeWaypointOrder(clickOrderPath) : clickOrderPath;
  let path = straightPath;
  let usedRoadRouting = false;
  if (status) status.textContent = optimizeOrder ? 'Optimizando orden de paradas y calculando trazo sobre calles reales…' : 'Calculando trazo sobre calles reales…';
  const roadRoute = await fetchRoadRoute(straightPath);
  if (roadRoute.ok) { path = roadRoute.path; usedRoadRouting = true; }
  const stopPoints = generateRouteStopPoints(path);
  const distanceMeters = path.slice(1).reduce((total, point, index) => total + haversineMeters(path[index], point), 0);

  const vehicleSelect = $('#createRouteVehicle');
  const vehicleId = vehicleSelect?.value;
  const truck = vehicleId ? trucks.find((item) => item.id === vehicleId) : null;

  // SW-063: con backend real, la escritura a Supabase manda — si falla, no se crea nada en
  // pantalla (antes: se creaba la ruta local igual, y el espejo real podía fallar en silencio).
  // operationsAdapter.createRoute()/savePathPoints()/saveRouteStops() más abajo NO son parte de
  // este cutover: son el caché local que alimenta routeGeometry()/el mapa/el simulador para
  // CUALQUIER ruta, real o demo (SW-033, también usado por hydrateRoutes() para rutas hidratadas) —
  // se siguen llamando siempre, con el mismo routeId demo de siempre.
  let realRoute;
  if (realAdapter) {
    try {
      const createResult = await realAdapter.createRoute({ name, ...(startTime ? { start_time: startTime } : {}), ...(days ? { days_of_week: days } : {}) });
      if (!createResult?.ok) { if (status) status.textContent = `No se pudo crear la ruta en la base real: ${createResult?.error?.message ?? 'error desconocido'}`; return; }
      realRoute = createResult.data;
      const pathResult = await realAdapter.savePathPoints(realRoute.id, path.map(([latitude, longitude], index) => ({ sequence: index + 1, latitude, longitude })));
      if (!pathResult?.ok) { if (status) status.textContent = `No se pudo guardar el trazo en la base real: ${pathResult?.error?.message ?? 'error desconocido'}`; return; }
      const stopsResult = await realAdapter.saveRouteStops(realRoute.id, stopPoints);
      if (!stopsResult?.ok) { if (status) status.textContent = `No se pudieron guardar las paradas en la base real: ${stopsResult?.error?.message ?? 'error desconocido'}`; return; }
    } catch (error) {
      if (status) status.textContent = `No se pudo crear la ruta en la base real: ${error.message}`;
      return;
    }
  }

  operationsAdapter.createRoute({ id: routeId, name, municipality_id: pilotMunicipality.id, sectors: ['Ruta personalizada'], sector: 'Ruta personalizada' });
  operationsAdapter.savePathPoints(routeId, path.map(([latitude, longitude], index) => ({ sequence: index + 1, latitude, longitude })));
  operationsAdapter.saveRouteStops(routeId, stopPoints);

  const newRoute = {
    id: routeId, name, status: 'planned', sectors: ['Ruta personalizada'], sector: 'Ruta personalizada',
    truckId: 'Sin asignar', driverId: null, progress: 0, scheduled: '—', started: 'Pendiente', eta: '—',
    distanceKm: Math.round((distanceMeters / 1000) * 10) / 10, estimatedMinutes: '—',
    stops: stopPoints.length, covered: 0, pending: stopPoints.length, incidents: [],
    startTime, days
  };
  // Real route ids never match their demo counterparts (see createVehicleFromForm/
  // createDriverFromForm above) — set this before assignTruckToRoute() (below) needs it.
  if (realRoute) newRoute.real_id = realRoute.id;
  routes.push(newRoute);
  // Codex review on PR #32: initialRouteProgress was captured once at module load from the original
  // demo routes, so resetSimulation() silently skipped any route created afterward through here —
  // its truck reset to 0% but the route itself kept whatever progress the simulation had reached.
  initialRouteProgress[routeId] = 0;

  if (truck) await assignTruckToRoute(newRoute, truck);
  // UX cleanup (SW-037): a route created without a vehicle used to leave the Project Owner staring
  // at the Rutas list with no obvious next step — "Asignar vehículo" only lived in the route's own
  // detail drawer, which they'd have to know to open manually. Jump straight there, same navigation
  // (selectRoute()+goToMapTab()) already used when clicking a route row.
  rutasFocusId = routeId;

  drawnRoutePoints = clearPoints();
  redrawCreateRouteTrace();
  draftDays = [];
  const daysEl = $('#createRouteDays'); if (daysEl) daysEl.innerHTML = renderDayChips({ chips: DAY_CHIPS, selected: draftDays });
  const startEl = $('#createRouteStart'); if (startEl) startEl.value = '';
  if (nameInput) nameInput.value = '';
  if (vehicleSelect) vehicleSelect.innerHTML = `<option value="">Sin vehículo asignado (asignar después)</option>${trucks.filter(isTruckAvailable).map((item) => `<option value="${item.id}">${item.unit}</option>`).join('')}`;
  closeNewRoute();
  refreshResumen();
  refreshFleetSelects(); // SW-043: picks up the just-created route in routeFocusSelect()'s dropdown
  if (mapReady) drawMapLayers();
  const roadPart = usedRoadRouting
    ? 'trazado ajustado a calles reales (OSRM)'
    : 'trazo en línea recta — no se pudo calcular el ruteo por calles';
  const optimizePart = optimizeOrder ? ', orden de paradas optimizado' : '';
  const creationStatusText = `Ruta "${name}" creada con ${stopPoints.length} puntos de recolección, ${roadPart}${optimizePart}. Estimando viviendas (OpenStreetMap)…`;
  if (status) status.textContent = creationStatusText;
  if (tripPreview) tripPreview.textContent = truck ? formatTripPreview(splitIntoTrips(stopPoints, truck.max_stops ?? DEFAULT_MAX_STOPS)) : '';

  // Roadmap item 5 ("estimación de viviendas"): kept off the route-creation critical path (Codex
  // review on PR #50/#48) — the public Overpass instance has no SLA, and the route above is already
  // fully created/persisted/assigned by the time this call is even made, so a slow/unavailable
  // Overpass no longer adds up to 15s to route creation on top of the OSRM wait. Never throws (same
  // contract as fetchRoadRoute) — updates newRoute in place (routes.push() above already made it the
  // live array entry) and only touches UI that's still showing this route: the creation status line
  // (only if nothing else has overwritten it since) and the detail drawer, if still open on it.
  fetchBuildingCount(stopPoints.map((point) => [point.latitude, point.longitude])).then((buildingResult) => {
    const timeEstimate = buildingResult.ok ? estimateCollectionMinutes(buildingResult.buildingCount) : null;
    if (timeEstimate) newRoute.estimatedMinutes = timeEstimate.averageMinutes;
    newRoute.estimatedHouseholds = buildingResult.ok ? buildingResult.buildingCount : undefined;
    newRoute.estimatedMinutesRange = timeEstimate ? { min: timeEstimate.minMinutes, max: timeEstimate.maxMinutes } : undefined;
    const estimatePart = buildingResult.ok
      ? `~${buildingResult.buildingCount} viviendas estimadas (${timeEstimate.minMinutes}-${timeEstimate.maxMinutes} min, OSM)`
      : 'estimación de viviendas no disponible';
    const statusEl = $('#createRouteStatus');
    if (statusEl && statusEl.textContent === creationStatusText) statusEl.textContent = `Ruta "${name}": ${estimatePart}.`;
    if (selectedRouteId === routeId) selectRoute(routeId);
  });
}

function drawerContent(content) { return `<button class="drawer-close" data-close-detail aria-label="Cerrar detalle">✕ Cerrar</button><div class="drawer-scroll">${content}</div>`; }
function openDetail(content) { const detail = $('#detail'); detail.innerHTML = drawerContent(content); detail.classList.remove('is-hidden'); detail.setAttribute('aria-hidden', 'false'); placeDetail(); }
// Reflects the current selection on whatever [data-route]/[data-truck]/[data-incident] elements are
// in the DOM right now (list rows, map layers wired up later don't need this) — run on every
// selection change so a click gives visible feedback even though the row markup itself isn't re-rendered.
function markSelection() {
  document.querySelectorAll('[data-route]').forEach((el) => el.classList.toggle('selected', el.dataset.route === selectedRouteId));
  document.querySelectorAll('[data-truck]').forEach((el) => el.classList.toggle('selected', el.dataset.truck === selectedTruckId));
  document.querySelectorAll('[data-incident]').forEach((el) => el.classList.toggle('selected', el.dataset.incident === selectedIncidentId));
  // SW-043: keep routeFocusSelect()'s dropdown in sync when the route gets (de)selected some other
  // way — clicking its row in "Rutas", its polyline on the map, or closing the detail drawer.
  const simVehicleSelect = $('#simVehicle');
  if (simVehicleSelect) simVehicleSelect.value = selectedRouteId ?? '';
  // SW-054: mapStartAction() depends on the currently selected route — refresh it here too, same
  // trigger as the select above, so the button appears/disappears/updates without a full map re-render.
  const mapStartActionEl = $('#mapStartAction');
  if (mapStartActionEl) mapStartActionEl.innerHTML = mapStartAction();
}
function closeDetail() { const detail = $('#detail'); document.querySelector('.sw-fleet')?.appendChild(detail); detail.classList.add('is-hidden'); detail.setAttribute('aria-hidden', 'true'); detail.innerHTML = ''; selectedTruckId = null; selectedRouteId = null; selectedIncidentId = null; if (liveSelectedCode) { liveSelectedCode = null; liveFocusCode = null; liveFitPending = true; } drawMapLayers(); markSelection(); renderLiveControlsAdmin(); }
function selectTruck(id) { selectedTruckId = id; selectedRouteId = null; selectedIncidentId = null; const truck = trucks.find((item) => item.id === id); liveSelectedCode = liveFleet?.vehicles.some((v) => v.code === truck?.unit) ? truck.unit : null; openDetail(renderTruckDetail(truck)); drawMapLayers(); markSelection(); renderLiveControlsAdmin(); }
function selectRoute(id) { if (routeReoptimizationPreview?.routeId !== id) routeReoptimizationPreview = null; selectedRouteId = id; selectedTruckId = null; selectedIncidentId = null; liveSelectedCode = null; liveFocusCode = null; const route = routeById(id); openDetail(renderRouteDetail(route)); drawMapLayers(); markSelection(); refreshRouteDurationHistory(id); }
// SW-044: fills the #routeDurationHistory placeholder renderRouteDetail() leaves for a real/
// hydrated route — a network read (listRouteRuns()), so it can't run synchronously inside the
// render itself like the rest of the panel. Fire-and-forget from selectRoute(); a route switch
// before this resolves just means the stale fetch's result lands on a #routeDurationHistory that
// either doesn't exist anymore or belongs to the newly selected route — checked via the routeId
// still matching selectedRouteId before writing, same staleness guard pattern used elsewhere in
// this file for async UI updates.
async function refreshRouteDurationHistory(routeId) {
  const route = routeById(routeId);
  if (!route?.real_id || !realAdapter) return;
  const result = await realAdapter.listRouteRuns();
  if (selectedRouteId !== routeId) return; // user navigated away while this was in flight
  const el = document.getElementById('routeDurationHistory');
  if (!el) return;
  if (!result.ok) { el.textContent = 'No se pudo cargar el histórico de corridas.'; return; }
  // SW-086: el historial lo arma route-history (tiempo y km medidos por corrida, con promedio).
  const driverNames = new Map(drivers.filter((d) => d.real_id).map((d) => [d.real_id, d.name]));
  el.innerHTML = renderHistory(buildRouteHistory(result.data, route.real_id, { driverNames }));
}
function selectIncident(code) { selectedIncidentId = code; selectedTruckId = null; selectedRouteId = null; const incident = incidents.find((item) => item.code === code); openDetail(renderIncidentDetail(incident)); drawMapLayers(); markSelection(); }
function startSimulation() { if (simulationTimer) return; simulationTimer = setInterval(() => { trucks.filter((truck) => truck.routeId && truck.state !== 'offline' && truck.state !== 'completed').forEach((truck) => { const path = routeGeometry(truck.routeId); simState[truck.id].index = (simState[truck.id].index + 1) % path.length; simState[truck.id].progress = Math.min(99, simState[truck.id].progress + 3); truck.progress = simState[truck.id].progress; truck.updatedAt = 'Ahora (simulación)'; truck.sector = routeById(truck.routeId)?.sector ?? truck.sector; const route = routeById(truck.routeId); if (route) route.progress = truck.progress; }); drawMapLayers(); if (selectedTruckId) selectTruck(selectedTruckId); if (selectedRouteId) selectRoute(selectedRouteId); if (selectedIncidentId) selectIncident(selectedIncidentId); }, 1800 / simulationSpeed); }
function pauseSimulation() { clearInterval(simulationTimer); simulationTimer = null; }
function resetSimulation() { pauseSimulation(); trucks.forEach((truck) => { const original = initialTruckState[truck.id]; simState[truck.id] = { index: original.index, progress: original.progress }; truck.progress = original.progress; truck.updatedAt = original.updatedAt; truck.sector = original.sector; }); routes.forEach((route) => { if (initialRouteProgress[route.id] !== undefined) route.progress = initialRouteProgress[route.id]; }); drawMapLayers(); if (selectedTruckId) selectTruck(selectedTruckId); if (selectedRouteId) selectRoute(selectedRouteId); if (selectedIncidentId) selectIncident(selectedIncidentId); }

document.addEventListener('click', (event) => {
  if (event.target.matches('[data-close-detail]')) { closeDetail(); return; }
  const opsNavButton = event.target.closest('[data-ops-nav]');
  if (opsNavButton) location.hash = `operaciones/${opsNavButton.dataset.opsNav}`;
  const impactTabButton = event.target.closest('[data-impact-tab]');
  if (impactTabButton) {
    impactTab = impactTabButton.dataset.impactTab;
    document.querySelectorAll('#impacto [data-impact-tab]').forEach((tab) => tab.classList.toggle('active', tab.dataset.impactTab === impactTab));
    document.querySelectorAll('#impacto [data-impact-tab-panel]').forEach((panel) => panel.classList.toggle('hidden', panel.dataset.impactTabPanel !== impactTab));
  }
  const impactKpiGroupButton = event.target.closest('[data-impact-kpi-group]');
  if (impactKpiGroupButton) {
    impactKpiGroup = impactKpiGroupButton.dataset.impactKpiGroup;
    document.querySelectorAll('#impacto [data-impact-kpi-group]').forEach((tab) => tab.classList.toggle('active', tab.dataset.impactKpiGroup === impactKpiGroup));
    const kpisEl = $('#impactKpis');
    if (kpisEl) kpisEl.innerHTML = renderImpactKpiCards(impactKpiGroup, calculateImpactMetrics(currentImpactAssumptions(), currentImpactFilters(), impactRealData));
  }
  // Empty-state pointers like "registra uno en Municipal · Flota y personal" used to be plain
  // text — this makes them real links: switch tab via the normal hash nav, then scroll the
  // referenced panel into view once its section is visible (a hashchange handles the tab switch
  // itself, so this only needs to wait a frame for that to settle before scrolling).
  const scrollTarget = event.target.closest('[data-scroll-to]');
  if (scrollTarget) requestAnimationFrame(() => $(`#${scrollTarget.dataset.scrollTo}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  const fleetTabButton = event.target.closest('[data-fleet-tab]');
  if (fleetTabButton) { fleetTab = fleetTabButton.dataset.fleetTab; refreshFleetView(); const side = $('#fleetManagement'); if (side && !side.classList.contains('sw-fleet-form')) side.outerHTML = renderFleetManagement(); }
  const filterChip = event.target.closest('[data-route-filter]');
  if (filterChip) { routeFilter = filterChip.dataset.routeFilter; refreshRoutesList(); }
  const dayChip = event.target.closest('[data-day]');
  if (dayChip && dayChip.closest('#createRouteDays')) {
    const day = Number(dayChip.dataset.day);
    draftDays = draftDays.includes(day) ? draftDays.filter((d) => d !== day) : [...draftDays, day];
    $('#createRouteDays').innerHTML = renderDayChips({ chips: DAY_CHIPS, selected: draftDays });
  }
  const createRouteAction = event.target.closest('[data-create-route]')?.dataset.createRoute;
  if (createRouteAction === 'undo') undoLastRoutePoint();
  if (createRouteAction === 'clear') clearRoutePoints();
  if (createRouteAction === 'cancel') closeNewRoute();
  if (event.target.closest('[data-route-new]')) openNewRoute();
  const editBtn = event.target.closest('[data-route-edit]'); if (editBtn) openEditRoute(editBtn.dataset.routeEdit);
  const openBtn = event.target.closest('[data-route-open]'); if (openBtn) { selectRoute(openBtn.dataset.routeOpen); goToMapTab(); }
  const focusRow = event.target.closest('.sw-routes__row'); if (focusRow) focusRutasRoute(focusRow.dataset.route);
  if (createRouteAction === 'finish') finishCreateRoute();
  const fleetAction = event.target.closest('[data-fleet]')?.dataset.fleet;
  if (fleetAction === 'create-vehicle') createVehicleFromForm();
  if (fleetAction === 'update-vehicle') updateVehicleFromForm(event.target.closest('[data-fleet]').dataset.vehicleId);
  if (fleetAction === 'new-vehicle') { fleetSelectedVehicleId = null; refreshFleetView(); const side = $('#fleetManagement'); if (side) side.outerHTML = renderFleetManagement(); }
  const vehicleRow = event.target.closest('[data-vehicle]');
  if (vehicleRow) { fleetSelectedVehicleId = vehicleRow.dataset.vehicle; refreshFleetView(); const side = $('#fleetManagement'); if (side) side.outerHTML = renderFleetManagement(); }
  handleMetricsClick(event);
  if (fleetAction === 'create-driver') createDriverFromForm();
  const driverShareButton = event.target.closest('[data-fleet-driver-share], [data-driver-share]');
  if (driverShareButton) shareDriverApp(driverShareButton.dataset.driverShare ? onboardingDriver : drivers.find((d) => d.id === driverShareButton.dataset.driverId), driverShareButton.dataset.driverShare ?? driverShareButton.dataset.fleetDriverShare);
  const driverAccountButton = event.target.closest('[data-fleet-driver-account]');
  if (driverAccountButton) createDriverAccount(driverAccountButton.dataset.fleetDriverAccount);
  const driverResendButton = event.target.closest('[data-fleet-driver-resend]');
  if (driverResendButton) resendDriverInvite(driverResendButton.dataset.fleetDriverResend);
  const onboardAction = event.target.closest('[data-onboard]')?.dataset.onboard;
  if (onboardAction) onboardAdvance(onboardAction);
  const truckButton = event.target.closest('[data-truck]'); if (truckButton) { selectTruck(truckButton.dataset.truck); goToMapTab(); }
  const routeButton = event.target.closest('[data-route]'); if (routeButton?.dataset.route && !routeButton.closest('.sw-routes__row')) { selectRoute(routeButton.dataset.route); goToMapTab(); }
  const incidentButton = event.target.closest('[data-incident]'); if (incidentButton) { selectIncident(incidentButton.dataset.incident); goToMapTab(); }
  const verifyButton = event.target.closest('[data-verify-route]');
  if (verifyButton) verifyRouteManually(verifyButton.dataset.verifyRoute);
  const assignVehicleButton = event.target.closest('[data-assign-vehicle]');
  if (assignVehicleButton) { const vehicleId = $('#assignVehicleSelect')?.value; if (vehicleId) assignVehicleToExistingRoute(assignVehicleButton.dataset.assignVehicle, vehicleId); }
  const assignDriverButton = event.target.closest('[data-assign-driver]');
  if (assignDriverButton) { const driverId = $('#assignDriverSelect')?.value; if (driverId) assignDriverToTruck(assignDriverButton.dataset.assignDriver, driverId); }
  const guidedStartButton = event.target.closest('[data-guided-start]');
  if (guidedStartButton) putRouteInMotion(guidedStartButton.dataset.guidedStart);
  const startRouteButton = event.target.closest('[data-start-route]');
  if (startRouteButton) startRouteManually(startRouteButton.dataset.startRoute);
  const completeRouteButton = event.target.closest('[data-complete-route]');
  if (completeRouteButton) completeRouteManually(completeRouteButton.dataset.completeRoute);
  const driverStartRouteButton = event.target.closest('[data-driver-start-route]');
  if (driverStartRouteButton) driverStartRoute(driverStartRouteButton.dataset.driverStartRoute);
  const driverCompleteRouteButton = event.target.closest('[data-driver-complete-route]');
  if (driverCompleteRouteButton) driverCompleteRoute(driverCompleteRouteButton.dataset.driverCompleteRoute);
  const reoptimizeButton = event.target.closest('[data-reoptimize-route]');
  if (reoptimizeButton) previewRouteReoptimization(reoptimizeButton.dataset.reoptimizeRoute);
  const resolveButton = event.target.closest('[data-resolve-incident]');
  if (resolveButton) { const incident = incidents.find((item) => item.code === resolveButton.dataset.resolveIncident); if (incident) { incident.status = 'Cerrada'; refreshSupervisor(); refreshResumen(); } }
  const resolveReportButton = event.target.closest('[data-resolve-citizen-report]');
  if (resolveReportButton) resolveCitizenReportManually(resolveReportButton.dataset.resolveCitizenReport);
  const licenseButton = event.target.closest('[data-license-open], [data-license-cancel], [data-license-confirm], [data-license-create], [data-license-save], [data-license-pay], [data-license-suspend], [data-license-reactivate], [data-license-billed]');
  if (licenseButton) handleLicenseClick(licenseButton);
  if (event.target.closest('[data-onboard-open], [data-onboard-cancel], [data-onboard-done], [data-onboard-copy]')) handleMasterNewClick(event.target);
  if (event.target.closest('[data-signup-approve], [data-signup-reject], [data-signup-copy]')) handleMasterSignupClick(event.target);
  const cfgTab = event.target.closest('[data-config-tab]');
  if (cfgTab) showConfigTab(cfgTab.dataset.configTab);
  const defectBtn = event.target.closest('[data-defect-to]');
  if (defectBtn) changeDefectStatus(defectBtn);
  if (event.target.closest('[data-waste-select], [data-waste-filter], [data-waste-act]')) handleWasteClick(event);
  if (event.target.closest('[data-saibot-gen], [data-saibot-copy]')) handleSaibotClick(event);
  if (event.target.closest('[data-public-link-copy]')) copyPublicLink();
  if (event.target.closest('[data-waste-capacity-save], [data-site-add], [data-site-toggle], [data-disp-save], [data-disp-void], [data-disp-void-cancel], [data-disp-void-confirm]')) handleDisposalClick(event);
  if (event.target.closest('[data-profile-save], [data-profile-add-signer], [data-profile-del-signer], [data-profile-logo-clear]')) handleProfileClick(event.target);
  const saveCostParamsButton = event.target.closest('[data-save-cost-parameters]');
  if (saveCostParamsButton) saveCostParametersFromForm(saveCostParamsButton.dataset.saveCostParameters, saveCostParamsButton.closest('.cost-parameters-form'));
  const onboardButton = event.target.closest('[data-onboarding]');
  if (onboardButton) { const status = document.querySelector(`[data-onboarding-status="${onboardButton.dataset.onboarding}"]`); if (status) status.textContent = 'Onboarding demo iniciado — flujo completo en desarrollo.'; }
  if (event.target.id === 'useGeo') { requestGeolocation(); }
  const driverGpsAction = event.target.closest('[data-driver-gps]')?.dataset.driverGps;
  if (driverGpsAction === 'start') startDriverGps();
  if (driverGpsAction === 'stop') stopDriverGps();
  if (event.target.id === 'checkFolio') { const found = findIncidentStatus($('#folioSearch').value); $('#folioStatus').textContent = found ? `${found.type}: ${found.status}` : 'Folio demo no encontrado'; }
  const sim = event.target.dataset.sim; if (sim === 'start') startSimulation(); if (sim === 'pause') pauseSimulation(); if (sim === 'reset') resetSimulation(); if (sim === 'fullscreen') toggleMapFullscreen(); if (sim === 'speed') { simulationSpeed = simulationSpeed === 1 ? 2 : simulationSpeed === 2 ? 4 : 1; event.target.textContent = `${simulationSpeed}×`; if (simulationTimer) { pauseSimulation(); startSimulation(); } }
});
// Extendido a inputs numéricos (antes solo <select>) para que los supuestos configurables —
// incluyendo minutesPerStop/avgSpeedKmh de la pestaña Uso — recalculen al perder foco, no solo los
// filtros. 'change' (no 'input') ya evita recalcular en cada tecla.
document.addEventListener('change', (event) => { if (event.target.closest('#impacto') && event.target.matches('select, input[type="number"]')) { $('#impacto').outerHTML = renderImpactCenter(currentImpactAssumptions(), currentImpactFilters()); } });
// SW-043: routeFocusSelect()'s change handler — selecting a route from the sim-controls dropdown
// focuses the map on it exactly like clicking its row/polyline does. goToMapTab() so picking one
// while on a different Operaciones sub-vista (Rutas, Flota) actually switches to Mapa to show it.
document.addEventListener('change', (event) => { if (event.target.id === 'simVehicle' && event.target.value) { selectRoute(event.target.value); goToMapTab(); } });
// SW-049: no re-render needed here beyond the checkbox itself — the next time a route detail is
// opened/re-rendered, renderRouteDetail() reads the module-level guidedAssignmentEnabled fresh.
document.addEventListener('change', (event) => { if (event.target.matches?.('[data-saibot-toggle]')) toggleSaibotEnabled(event.target.checked); if (event.target.matches?.('[data-waste-mode]')) changeDisposalSettings({ ...disposalSettings, mode: event.target.value }); if (event.target.id === 'dispSource') syncDisposalSource(); });
document.addEventListener('change', (event) => { const tg = event.target.closest?.('[data-inspection-toggle]'); if (tg) toggleInspectionSetting(tg.dataset.inspectionToggle, tg.checked); if (event.target.matches?.('[data-profile-logo-file]') && event.target.files?.[0]) handleProfileLogo(event.target.files[0]); });
document.addEventListener('change', (event) => { if (event.target.id === 'mapLabelsToggle') { saveMapLabels(mapPrefStorage(), event.target.checked); applyMapLabels(document, event.target.checked); } });
applyMapLabels(document, readMapLabels(mapPrefStorage()));
document.addEventListener('change', (event) => { if (event.target.id === 'guidedAssignmentToggle') setGuidedAssignmentPreference(event.target.checked); });
// UX cleanup (SW-037): "Crear ruta" now lives collapsed behind a <details> ("+ Nueva ruta") instead
// of always taking up space in the Rutas panel. Its Leaflet map (#createRouteMap) is built once at
// module init regardless of visibility (see initCreateRouteMap() below), so — same as
// showOpsView()'s invalidateSize() call for the 'rutas' ops-tab — it needs an explicit
// invalidateSize() once the <details> actually opens, or it renders with zero size. The native
$('#search')?.addEventListener('input', (event) => { const term = event.target.value.toLowerCase(); $('#routeList').innerHTML = renderRoutes(routes.filter((route) => JSON.stringify(route).toLowerCase().includes(term))); });
$('#sectorFilter')?.addEventListener('change', (event) => { $('#routeList').innerHTML = renderRoutes(routes.filter((route) => !event.target.value || route.sectors.includes(event.target.value))); });
$('#citizenSector')?.addEventListener('change', (event) => { const service = findSectorService(event.target.value); $('#pickupResult').textContent = service ? `${service.pickupDay} · Estado: ${service.status}` : 'Sector demo no encontrado'; });
$('#citizenSector')?.dispatchEvent(new Event('change'));
// SW-039: real submission when a municipality-specific deployment is configured
// (SMARTWASTE_SUPABASE_CONFIG.municipality_id — see frontend/auth-gate.js's readSupabaseConfig()),
// demo folio otherwise (rule 5 — never breaks the approved demo when no real backend is set).
// SW-060: `sector_id` is now sent when hydrateRealCitizenSectors() (module init) actually swapped
// #incidentSector's options for real ones — checked against realSectors rather than assumed from
// backendMode/timing, so a selected value that's still one of the demo options (hydration never
// ran, failed, or came back empty) can never reach the FK as a bogus id; citizen_reports.sector_id
// stays nullable specifically for that fallback case.
// SW-101: delegado en document porque el formulario vive en Incidencias, cuyo panel se vuelve a pintar tras el login real.
document.addEventListener('submit', async (event) => {
  if (!event.target.matches?.('#incidentForm')) return;
  event.preventDefault();
  const client = getAuthClient();
  const folioEl = $('#folio');
  const reportMunicipalityId = sessionMunicipalityId();
  if (client && reportMunicipalityId) {
    if (folioEl) folioEl.textContent = 'Enviando reporte…';
    const form = event.target;
    const evidenceFile = $('#evidence')?.files?.[0] || null;
    const selectedSectorId = form.sector.value;
    const sector_id = realSectors.some((s) => s.id === selectedSectorId) ? selectedSectorId : null;
    const result = await submitCitizenReport(client, {
      municipality_id: reportMunicipalityId,
      sector_id,
      type: form.type.value,
      description: form.description.value,
      evidenceFile
    });
    if (folioEl) folioEl.textContent = result.ok ? `Folio generado: ${result.folio} (reporte real)` : `No se pudo enviar el reporte: ${result.error.message}`;
    if (result.ok) form.reset();
    return;
  }
  if (folioEl) folioEl.textContent = `Folio generado: ${createDemoFolio(citizenFolioSequence)} (demo · sin upload real)`;
  citizenFolioSequence += 1;
});
// SW-030: live preview while typing, before "Guardar parámetros" persists anything — replaces the
// old hardcoded 4-field listener (#fuelPrice/#fuelEfficiency/#operatingDays/#hourlyCost) now that
// there are 10 cost-parameter fields, none with an id (data-cost-param only, see
// renderCostParameterFields()'s comment on why: the same form also renders once per municipality in
// Master Admin, where an id would collide).
document.addEventListener('input', (event) => {
  if (event.target.closest('#impacto [data-cost-parameters-form="municipal"]') && event.target.matches('input[type="number"]')) {
    $('#impactEconomics').innerHTML = renderImpactEconomics(calculateImpactMetrics(currentImpactAssumptions(), currentImpactFilters(), impactRealData));
  }
});
// SW-039: the upload itself only happens on submit (submitCitizenReport, above) — this handler
// only validates + previews, so the note here just needs to say what will happen next.
document.addEventListener('change', (event) => {
  if (event.target.id !== 'evidence') return;
  const file = event.target.files?.[0];
  const result = validateEvidenceFile(file);
  const uploadNote = (getAuthClient() && sessionMunicipalityId()) ? 'se sube al enviar el formulario' : 'sin upload real (modo demo)';
  $('#evidencePreview').textContent = result.ok ? `${file?.name ?? 'Sin archivo'} · ${result.reason === 'no_file' ? 'sin archivo' : uploadNote}` : `Evidencia rechazada: ${result.reason}`;
});
$('#driverVehicleSelect')?.addEventListener('change', (event) => {
  // SW-029 fase 1: a phone GPS watch is tied to whichever vehicle was selected when it started —
  // switching vehicles while it's active would keep recording pings for the old one while the
  // driver looks at a different vehicle's trail. Reset to "Simulado" on every vehicle switch;
  // there's no legitimate reason to keep a real GPS watch pointed at a vehicle you've navigated
  // away from in the demo's vehicle picker.
  setDriverGpsMode('simulado');
  syncDriverGpsModeSelect();
  driverVehicleId = event.target.value;
  drawDriverPositions(); // also refreshes #driverRouteInfo for the newly selected vehicle
});
document.addEventListener('change', (event) => {
  if (event.target.id === 'driverGpsModeSelect') setDriverGpsMode(event.target.value);
});
function requestGeolocation() { const target = $('#geoStatus'); if (!navigator.geolocation) { target.textContent = 'Ubicación no disponible en este navegador.'; return; } target.textContent = 'Solicitando permiso de ubicación...'; navigator.geolocation.getCurrentPosition((pos) => { target.textContent = `Ubicación recibida localmente: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)} (no enviada)`; }, (err) => { target.textContent = `Permiso denegado, timeout o ubicación no disponible: ${err.message}`; }, { enableHighAccuracy:true, timeout:8000, maximumAge:60000 }); }
if (!redirectLegacyHash()) showSection(sectionFromHash());
initMap();
initDriverMap();
initDriverPolling();
initOpsGpsPolling();
initCreateRouteMap();
drawRutasMiniMap();
// SW-035 fase A: pulls vehicles/drivers that already existed in Supabase before this page loaded
// and appends them to trucks/drivers — additive, never replaces/clears those arrays, so
// simState/driverSimulators/trucksWithRoute (all derived once from trucks/routes at module load,
// see the comment on `let realAdapter` near the top of this file) stay exactly as valid as they
// were before. A hydrated vehicle/driver has no route yet (routeId: null), so none of that
// derived simulation state needs to know about it at all — it only needs to render in lists and
// selects, same shape createVehicleFromForm()/createDriverFromForm() already build for a
// freshly-created one, with `real_id` set to the row's actual Supabase id (idempotency key, and
// what assignVehicleToExistingRoute()/createDriverAccount() already use to reach the real row).
// Route hydration (with real vehicle/driver assignment and progress from route_runs) is a separate,
// larger follow-up (fase B, docs/TECHNICAL_DEBT_REGISTER.md item 17) — not attempted here.
// Devuelve si AMBAS lecturas realmente llegaron a Supabase (Codex review en PR #54, P1): un fallo
// transitorio de red/RLS deja vehiclesResult.ok/driversResult.ok en false sin agregar ningún
// real_id, lo cual antes era indistinguible de "este municipio no tiene nada todavía" — el caller
// (bootstrapRealBackend()) solo debe declarar el municipio vacío y activar el wizard cuando esto
// devuelve true, nunca cuando la lectura simplemente falló.
async function hydrateVehiclesAndDrivers() {
  if (!realAdapter) return false;
  const vehiclesResult = await realAdapter.listVehicles();
  if (vehiclesResult.ok) {
    vehiclesResult.data.forEach((row) => {
      if (trucks.some((truck) => truck.real_id === row.id)) return;
      trucks.push({
        id: row.id, real_id: row.id, unit: row.code, name: row.code, plate: row.plate ?? '',
        state: row.state ?? 'offline', driverId: null, routeId: null, progress: 0, speedKmh: 0,
        updatedAt: 'Sincronizado desde Supabase', sector: 'Sin asignar', nextStop: 'Sin asignar',
        loadLevel: 0, positionIndex: 0, max_stops: row.max_stops,
        fuel_efficiency_km_per_l: row.fuel_efficiency_km_per_l ?? null, fuel_type: row.fuel_type ?? null
      });
    });
  }
  const driversResult = await realAdapter.listDrivers();
  if (driversResult.ok) {
    const DRIVER_STATUS_LABELS = { available: 'Disponible', assigned: 'Asignado', off_duty: 'Fuera de turno', suspended: 'Suspendido' };
    driversResult.data.forEach((row) => {
      if (drivers.some((driver) => driver.real_id === row.id)) return;
      // SW-050: email now hydrates from the real row (supabase/migrations/
      // 202607150014_sw050_driver_email.sql) instead of only ever existing in the tab that created
      // it — this is what keeps "Crear cuenta de acceso" available across a page reload.
      drivers.push({ id: row.id, real_id: row.id, name: row.display_name, phone: row.phone ?? '', email: row.email ?? null, status: DRIVER_STATUS_LABELS[row.status] ?? row.status, profile_id: row.profile_id ?? null });
    });
  }
  // SW-042 (docs/TECHNICAL_DEBT_REGISTER.md #24): the two pushes above always hardcoded
  // driverId: null on a hydrated truck — vehicle_assignments (the actual link) was never
  // consulted, so the truck detail panel showed "Conductor: Sin asignar" even for a vehicle that
  // did have a driver assigned server-side. Cosmetic-only (findOwnVehicleAssignment(), used by the
  // driver's own GPS button, always read vehicle_assignments directly and was never affected), but
  // real enough to cause confusion during interactive testing — see SW-040's staging verification.
  const assignmentsResult = await realAdapter.listVehicleAssignments();
  if (assignmentsResult.ok) {
    assignmentsResult.data.forEach((assignment) => {
      const truck = trucks.find((item) => item.real_id === assignment.vehicle_id);
      const driver = drivers.find((item) => item.real_id === assignment.driver_id);
      if (truck && driver) truck.driverId = driver.id;
    });
  }
  refreshFleetSelects();
  return vehiclesResult.ok && driversResult.ok;
}
// SW-035 fase B: hydrates routes with their real assignment/progress. Must run AFTER
// hydrateVehiclesAndDrivers() (above) — matches a route's vehicle_id/driver_id (from route_runs,
// the only place that assignment actually lives — routes itself has no vehicle_id/driver_id/
// progress column, see the comment on assignVehicle() in shared/operations-adapter.js) against the
// already-hydrated trucks/drivers by real_id. Reuses the exact geometry/stops seeding pattern the
// module-init block above already uses for the 5 bundled demo routes (operationsAdapter.
// savePathPoints/saveRouteStops, guarded so it never duplicates) so routeGeometry()/drawMapLayers()/
// the driver view work for a hydrated route exactly like they do for a demo one. A hydrated route
// with an assigned vehicle also gets a driverSimulators entry (registerDriverSimulator(), same as
// finishCreateRoute() already does) and a simState entry, so it can participate in
// startSimulation()'s tick like every other route — additive, doesn't touch demo trucks/routes.
async function hydrateRoutes() {
  if (!realAdapter) return false;
  const routesResult = await realAdapter.listRoutes();
  if (!routesResult.ok) return false;
  const routeRunsResult = await realAdapter.listRouteRuns();
  const latestRunByRouteId = {};
  // Real bug found in staging during SW-044 verification: reassigning a vehicle from an old,
  // already-finished route to a brand new one, then reloading, kept showing the OLD route in the
  // driver's own Conductor view. Root cause was the `truck.routeId = row.id` assignment below —
  // routesResult.data is ordered oldest-first (listRoutes()'s own .order('created_at')), and that
  // assignment only checked "is this truck still unclaimed", not "is this route actually the
  // vehicle's most recent one" — so whichever route the vehicle had EVER been on first always won,
  // even a completed one from weeks ago. latestRunByVehicleId (new, below) tracks each vehicle's
  // truly most recent route_run across every route, so the assignment can check the right thing.
  const latestRunByVehicleId = {};
  // Ordered oldest-first by the adapter — overwriting as we iterate leaves the most recent
  // route_run per route_id/vehicle_id, same "most recent" intent transitionRouteRun() applies per-route.
  if (routeRunsResult.ok) routeRunsResult.data.forEach((run) => {
    latestRunByRouteId[run.route_id] = run;
    if (run.vehicle_id) latestRunByVehicleId[run.vehicle_id] = run;
  });

  for (const row of routesResult.data) {
    if (routes.some((route) => route.real_id === row.id)) continue;
    const run = latestRunByRouteId[row.id] ?? null;
    const truck = run?.vehicle_id ? trucks.find((item) => item.real_id === run.vehicle_id) : null;
    const driver = run?.driver_id ? drivers.find((item) => item.real_id === run.driver_id) : null;

    const stopsResult = truck ? await realAdapter.listRouteStopsWithStatus(row.id, truck.real_id) : await realAdapter.listRouteStops(row.id);
    const stopPoints = stopsResult.ok ? stopsResult.data : [];
    const covered = stopPoints.filter((stop) => stop.status === 'recolectado').length;

    // SW-044: routes.status only ever advances once, from 'planned' to 'assigned' (see
    // assignToRouteRun() in shared/operations-adapter.js) — every later transition (started,
    // in_progress, delayed, completed, verified) writes to route_runs.status only, never back to
    // routes. Reading row.status here (as this did before) left a hydrated already-started/
    // completed route stuck showing "Asignada" forever after a page reload, which would also have
    // hidden the new "Iniciar ruta" button behind the wrong condition. run.status wins whenever a
    // run exists; row.status only matters for the no-run-yet ('planned') case.
    const lastCompleted = (routeRunsResult.ok ? routeRunsResult.data : []).filter((r) => r.route_id === row.id && ['completed', 'verified'].includes(r.status) && r.completed_at).map((r) => r.completed_at).sort().pop() ?? null;
    const newRoute = {
      startTime: row.start_time ?? null, days: row.days_of_week ?? null, lastCompletedAt: lastCompleted,
      id: row.id, real_id: row.id, name: row.name, status: run?.status ?? row.status ?? 'planned',
      sectors: ['Sincronizado desde Supabase'], sector: 'Sincronizado desde Supabase',
      truckId: truck ? truck.unit : 'Sin asignar', driverId: driver ? driver.id : null,
      progress: run?.progress ?? 0, scheduled: '—', started: run ? 'Sincronizado' : 'Pendiente', eta: '—',
      distanceKm: 0, estimatedMinutes: '—', stops: stopPoints.length, covered, pending: stopPoints.length - covered, incidents: [],
      // SW-044: carries the real timestamps over so a route hydrated already-started/completed
      // shows a measured duration immediately, instead of looking exactly like a route that never
      // ran through startRouteManually()/completeRouteManually() this session.
      started_at: run?.started_at ?? null, completed_at: run?.completed_at ?? null,
      // SW-045: real GPS-derived distance for this run, if one was computed (transitionRouteRun()
      // in shared/operations-adapter.js, only on completion, only when there was a GPS trail).
      real_distance_meters: run?.distance_meters ?? null,
      gps_points_count: run?.gps_points_count ?? null,
      gps_started_at: run?.gps_started_at ?? null,
      gps_ended_at: run?.gps_ended_at ?? null
    };
    routes.push(newRoute);
    initialRouteProgress[row.id] = newRoute.progress;

    const pathResult = await realAdapter.listPathPoints(row.id);
    if (pathResult.ok && pathResult.data.length && operationsAdapter.listPathPoints(row.id).length === 0) {
      operationsAdapter.savePathPoints(row.id, pathResult.data.map((point) => ({ sequence: point.sequence, latitude: point.latitude, longitude: point.longitude })));
    }
    if (stopPoints.length && operationsAdapter.listRouteStops(row.id).length === 0) {
      // Codex review on PR #47: stopPoints.status here is the real per-stop status
      // listRouteStopsWithStatus() just resolved from actual recorded vehicle_positions — carry it
      // onto the seeded stop (the demo adapter's saveRouteStops() spreads extra fields through) so
      // previewRouteReoptimization() (below) has a real "already collected" floor for this route,
      // instead of only what the synthetic single-point trail registerDriverSimulator() seeds next
      // would derive on its own.
      operationsAdapter.saveRouteStops(row.id, stopPoints.map((stop) => ({ sequence: stop.sequence, label: stop.label, latitude: stop.latitude, longitude: stop.longitude, status: stop.status })));
    }

    // Only claims this route for the truck if it's truly the vehicle's most recent route_run
    // (see latestRunByVehicleId above) — not just "the first route in creation order this truck
    // happens to appear on and hasn't been claimed by yet".
    if (truck && !truck.routeId && latestRunByVehicleId[truck.real_id]?.route_id === row.id) {
      truck.routeId = row.id;
      truck.state = newRoute.status === 'completed' ? 'completed' : newRoute.status === 'delayed' ? 'delayed' : 'active';
      truck.progress = newRoute.progress;
      truck.positionIndex = 0;
      simState[truck.id] = { index: 0, progress: newRoute.progress };
      registerDriverSimulator(truck);
    }
  }
  refreshRoutesList();
  refreshFleetSelects();
  if (mapReady) drawMapLayers();
  return true;
}
// SW-034: once a real session resolves (municipality_id known), builds the real adapter that
// createVehicleFromForm/createDriverFromForm/finishCreateRoute mirror their writes to. Patches only
// the "fuente desacoplada" label directly (not a full section re-render) so the already-initialized
// Leaflet map instance is never touched by this.
// SW-058: brings real citizen_reports (still open/unresolved) into Supervisor — nothing did this
// before, so a real citizen report had no way to ever reach a dispatcher (see
// docs/TECHNICAL_DEBT_REGISTER.md #23). Same never-block-the-page posture as every other real
// hydrate call: a failed fetch just leaves the list empty rather than surfacing an error.
//
// Codex review (PR #75, P1): #supervisor is only ever visible to role 'supervisor'
// (SECTION_ROLES), but that's a CSS class, not a network boundary — without this check, a signed-in
// driver's or dispatcher's browser would still fetch and hold every citizen report's description/
// evidence_path in module state (and on the wire) even though they can never see the section that
// displays it. The `tenant_read` RLS policy itself stays broader (shared across 13 tables by
// migration 202607150004_sw014_auth_rls_policies.sql's role loop, not specific to citizen_reports)
// — narrowing that is a separate, pre-existing piece of schema work, out of scope here; this closes
// the concrete leak this hito introduced (an unconditional fetch), not the underlying RLS grant.
async function hydrateCitizenReports() {
  if (!realAdapter || driverAuthContext?.role !== 'supervisor') return;
  const result = await realAdapter.listCitizenReports();
  if (result.ok) realCitizenReports = result.data;
}
// SW-060: unlike hydrateCitizenReports() above, this must work with no session at all — the
// citizen portal is reachable by an anonymous visitor (frontend/auth-gate.js's skip-to-public
// path), so it can't wait for/depend on realAdapter or bootstrapRealBackend(ctx), which only ever
// run for a signed-in staff session. Same never-block-the-page posture as every other real hydrate
// call: a failed/empty fetch just leaves the citizen form's sector <select> on its demo options
// (submitCitizenReport()'s call site below only ever sends a sector_id that's actually in
// realSectors, so a stale demo option value can never violate citizen_reports.sector_id's FK).
async function hydrateRealCitizenSectors() {
  const client = getAuthClient();
  const municipality_id = sessionMunicipalityId();
  if (!client || !municipality_id) return;
  const result = await fetchRealSectors(client, municipality_id);
  if (!result.ok || !result.sectors.length) return;
  realSectors = result.sectors;
  const select = document.getElementById('incidentSector');
  if (select) select.innerHTML = realSectors.map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
}
// Same outerHTML-replace pitfall the SW-036 fix already documents on refreshResumen()/
// refreshSupervisor() below: a fresh <section id="impacto"> never had the 'hidden' class
// showSection() toggles, so this can silently un-hide Impacto on top of whatever section the user
// is actually looking at (this gets called from bootstrapRealBackend()/hydrateCostParameters(),
// unrelated to what's currently on screen) — showSection(sectionFromHash()) re-applies the correct
// state afterward, same as those two.
function refreshImpactCenter(assumptions = currentImpactAssumptions()) {
  const el = $('#impacto');
  if (el) el.outerHTML = renderImpactCenter(assumptions, currentImpactFilters());
  showSection(sectionFromHash());
}
// SW-030: reads the signed-in municipal session's own cost parameters (or the demo store's, in
// DEMO_ONLY/no-session contexts — see currentMunicipalityId()). Runs unconditionally after
// initAuthGate() resolves, same as hydrateRealCitizenSectors() above, since a municipality with no
// real backend at all must still be able to configure/see its own (demo-persisted) parameters —
// this is explicitly not gated behind realAdapter/bootstrapRealBackend(ctx) the way
// hydrateCitizenReports() is. Passes impactCostParameters explicitly to refreshImpactCenter()
// rather than relying on its currentImpactAssumptions() default, which would otherwise re-read the
// stale pre-hydration values still sitting in the DOM form at this exact moment.
async function hydrateCostParameters() {
  const municipalityId = currentMunicipalityId();
  const client = getAuthClient();
  const result = client ? await fetchCostParameters(client, municipalityId) : costParametersStore.get(municipalityId);
  if (result.ok) { impactCostParameters = result.values; impactCostParametersConfigured = result.configured; }
  refreshImpactCenter(impactCostParameters);
  refreshConfigCostParameters();
  refreshOnboardingSteps();
}
// SW-030: "antes vs. después" (3a) and "ruta optimizada vs. manual" (3b) with real data — only ever
// runs for a real, signed-in municipal session (realAdapter). Never fabricates a number: an empty/
// failed fetch leaves impactRealData's fields null, which shared/impact-center.js's
// buildRealComparison() renders as "pendiente de datos" (rule 6).
//
// Patches only its own two <div>s (#impactRealOperational/#impactRealRouteSavings), never the whole
// #impacto section — unlike refreshImpactCenter(), this gets called from showSection('impacto')
// (re-fetch on tab entry, same precedent as SW-058's refreshCitizenReportsBlock()/Supervisor); a
// full-section outerHTML replace there would need showSection(sectionFromHash()) to fix the
// resulting hidden-class state (see refreshImpactCenter()'s own comment), which would re-enter
// showSection('impacto') and call this function again — an infinite loop. Patching two known ids
// sidesteps that entirely.
// SW-113: Impacto y Ahorros con datos reales (despliegue sin demo). Todo sale de las corridas completadas que no son de prueba.
const impactReal = { period: 30, data: null, routeStops: {} };
function renderImpactRealScreen() {
  const root = document.getElementById('impactReal');
  if (!root || !impactReal.data) return;
  const d = impactReal.data;
  const model = buildRealImpact({ runs: d.runs, vehicles: d.vehicles, fuelLogs: d.fuelLogs, routes: d.routes, routeStops: impactReal.routeStops, costParameters: currentImpactAssumptions(), periodDays: impactReal.period });
  root.innerHTML = renderImpactReal({ model, period: impactReal.period, fmt: { number: formatNumber }, priceConfigured: impactCostParametersConfigured });
}
async function loadImpactReal() {
  const root = document.getElementById('impactReal');
  if (!root) return;
  if (impactReal.data) renderImpactRealScreen();
  const data = await loadMetricsData();
  if (!data) { if (!impactReal.data) root.innerHTML = '<p class="demo">No se pudo cargar el histórico de corridas.</p>'; return; }
  impactReal.data = data;
  if (realAdapter) {
    const results = await Promise.all(data.routes.map((route) => realAdapter.listRouteStops(route.id)));
    impactReal.routeStops = Object.fromEntries(data.routes.map((route, i) => [route.id, results[i].ok ? results[i].data : []]));
  }
  renderImpactRealScreen();
}
// SW-115: "Descargar reporte PDF" (Métricas e Impacto y Ahorros). Abre el diálogo de impresión con el reporte; ahí se elige "Guardar como PDF".
async function downloadReport(kind) {
  if (kind === 'metricas' && metrics.data) {
    const d = metrics.data;
    const view = buildMetricsView({ ...d, period: metrics.period, filters: metrics.filters });
    const f = metrics.filters ?? {};
    const scopeLabel = [f.vehicleId && `camión ${d.vehicles.find((v) => v.id === f.vehicleId)?.code ?? f.vehicleId}`, f.routeId && `ruta ${routeName(f.routeId)}`, f.driverId && `conductor ${driverName(f.driverId)}`, f.includeTests && 'incluye corridas de prueba'].filter(Boolean).join(' · ');
    const waste = await wasteForReport(metrics.period, { filters: f, includeTests: Boolean(f.includeTests), scopeLabel });
    printReport(renderMetricsReport({ view, period: metrics.period, municipalityName: reportMunicipalityName(), profile: municipalityProfile, rawRuns: d.runs, waste }));
  } else if (kind === 'impacto' && impactReal.data) {
    const d = impactReal.data;
    const model = buildRealImpact({ runs: d.runs, vehicles: d.vehicles, fuelLogs: d.fuelLogs, routes: d.routes, routeStops: impactReal.routeStops, costParameters: currentImpactAssumptions(), periodDays: impactReal.period });
    const waste = await wasteForReport(impactReal.period);
    printReport(renderImpactReport({ model, period: impactReal.period, municipalityName: reportMunicipalityName(), profile: municipalityProfile, priceConfigured: impactCostParametersConfigured, waste }));
  } else { showToast('Espera a que carguen los datos para descargar el reporte.'); }
}
document.addEventListener('click', (event) => {
  const dl = event.target.closest?.('[data-report-download]');
  if (dl) { downloadReport(dl.dataset.reportDownload); return; }
  const chip = event.target.closest?.('[data-impact-period]');
  if (!chip) return;
  impactReal.period = Number(chip.dataset.impactPeriod) || 30;
  renderImpactRealScreen();
});
async function hydrateRealComparisonData() {
  if (!realAdapter) { impactRealData = { operational: null, routeSavings: null, environmental: null }; return; }
  const runsResult = await realAdapter.listRouteRuns();
  const operational = runsResult.ok ? summarizeRouteRunsForMunicipality(runsResult.data) : null;
  // Only real (Supabase-backed) routes ever had saveRouteStops() called against a real backend — a
  // purely local/demo route's stops live only in the demo adapter's own in-memory clone, which
  // listRouteStops() below would read right back as "real" without this filter.
  const realRoutes = routes.filter((route) => route.real_id);
  const stopsResults = await Promise.all(realRoutes.map((route) => realAdapter.listRouteStops(route.real_id)));
  const stopsLists = stopsResults.filter((result) => result.ok).map((result) => result.data);
  const routeSavings = aggregateRouteSavings(stopsLists);
  // SW-075: environmental estimate (kg + CO2). route_runs does not record which stops were collected,
  // so a measured run counts all of its route's stops (see shared/environmental-impact.js). Stays null
  // ("pendiente de datos") until at least one measured run exists — never a fabricated number.
  const stopCountsByRouteId = {};
  realRoutes.forEach((route, index) => { if (stopsResults[index].ok) stopCountsByRouteId[route.real_id] = stopsResults[index].data.length; });
  const hasMeasuredRuns = Boolean(operational && operational.runsCount > 0);
  impactRealData = {
    operational: hasMeasuredRuns ? operational : null,
    routeSavings,
    environmental: hasMeasuredRuns
      ? calculateEnvironmentalImpact({
          completedStops: countCompletedStops(runsResult.data, stopCountsByRouteId),
          avoidedKm: routeSavings?.savedKm,
          fuelEfficiency: currentImpactAssumptions().fuelEfficiency
        })
      : null
  };
  const metrics = calculateImpactMetrics(currentImpactAssumptions(), currentImpactFilters(), impactRealData);
  const opEl = document.getElementById('impactRealOperational');
  if (opEl) opEl.innerHTML = renderRealOperationalComparison(metrics);
  const savingsEl = document.getElementById('impactRealRouteSavings');
  if (savingsEl) savingsEl.innerHTML = renderRouteSavingsComparison(metrics);
  const envEl = document.getElementById('impactEnvironmental');
  if (envEl) envEl.innerHTML = renderEnvironmentalImpact(impactRealData.environmental);
}
// SW-030/SW-116: guarda los parámetros de costo del ayuntamiento (token 'municipal', desde Configuración o la pestaña
// Economía de la demo). Master Admin ya no edita parámetros de los ayuntamientos. formEl es el .cost-parameters-form
// donde se hizo clic.
async function saveCostParametersFromForm(municipalityToken, formEl) {
  if (!formEl) return;
  const municipalityId = municipalityToken === 'municipal' ? currentMunicipalityId() : municipalityToken;
  // SW-116: el formulario del ayuntamiento puede mostrar solo algunos parámetros; los demás conservan su valor guardado.
  const edits = readCostParameterFields(formEl);
  const values = { ...(municipalityToken === 'municipal' ? impactCostParameters : {}), ...Object.fromEntries(Object.entries(edits).filter(([, v]) => v !== undefined)) };
  const statusEl = formEl.querySelector('[data-cost-params-save-status]') ?? $('#costParametersStatus');
  const validation = validateCostParameters(values);
  if (!validation.valid) { if (statusEl) statusEl.textContent = validation.errors.join(' '); return; }
  const client = getAuthClient();
  const result = client ? await saveCostParameters(client, municipalityId, values) : costParametersStore.save(municipalityId, values);
  if (!result.ok) { if (statusEl) statusEl.textContent = `No se pudo guardar: ${result.error.message}`; return; }
  if (statusEl) statusEl.textContent = 'Parámetros guardados.';
  if (municipalityToken === 'municipal') {
    impactCostParameters = result.values;
    impactCostParametersConfigured = true;
    refreshImpactCenter(impactCostParameters);
    refreshConfigCostParameters();
    const saved = document.querySelector('#configCostParameters [data-cost-params-save-status]');
    if (saved) saved.textContent = 'Parámetros guardados.';
  }
}
// SW-030 (Codex review, PR #88, P1): real municipalities, for Master Admin's cost-parameters
// section — mt_superadmin already has a read policy on `municipalities` (municipalities_member_read,
// 202607150004_sw014_auth_rls_policies.sql's has_platform_role('mt_superadmin') branch); nothing
// read that table before this. Never falls back to the demo municipalities list — a slug isn't a
// valid municipality_settings.municipality_id, so pretending one is real would just move the bug.
async function fetchRealMunicipalities(client) {
  if (!client?.from) return { ok: false, error: { code: 'SUPABASE_CLIENT_MISSING', message: 'No hay backend real configurado.' } };
  const result = await client.from('municipalities').select('id, name, status').order('name');
  if (result.error) return { ok: false, error: { code: result.error.code ?? 'SUPABASE_ERROR', message: result.error.message } };
  return { ok: true, data: result.data };
}
// SW-116: consumo por municipio para Master Admin (solo conteos; mt_superadmin lee todos los municipios por RLS).
async function fetchMunicipalityUsage(client, municipalityId) {
  const count = async (table, build = (q) => q) => {
    const result = await build(client.from(table).select('id', { count: 'exact', head: true }).eq('municipality_id', municipalityId));
    return result.error ? null : result.count;
  };
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const [vehicles, routes, runs30] = await Promise.all([
    count('vehicles'), count('routes'),
    count('route_runs', (q) => q.eq('status', 'completed').eq('is_test', false).gte('started_at', since))
  ]);
  return { vehicles, routes, runs30 };
}
async function hydrateMasterRealMunicipalities() {
  const client = getAuthClient();
  loadMasterSignupRequests();
  const result = await fetchRealMunicipalities(client);
  if (!result.ok || !result.data.length) return; // sin cliente, sin permiso o sin municipios: se queda el aviso vacío
  masterRealMunicipalities = result.data;
  const el = document.getElementById('masterMunicipalities');
  if (el) el.innerHTML = renderMasterMunicipalities();
  const licenses = await fetchAllLicenses(client);
  if (licenses.ok) masterLicenses = licenses.byMunicipality;
  await Promise.all(result.data.map(async (m) => { masterUsage[m.id] = await fetchMunicipalityUsage(client, m.id); }));
  const again = document.getElementById('masterMunicipalities');
  if (again) again.innerHTML = renderMasterMunicipalities();
}
// SW-107: la aceptación de la divulgación de ubicación en segundo plano se recuerda en el teléfono.
const DRIVER_DISCLOSURE_KEY = 'smartwaste.driver-location-disclosure.v1';
const DRIVER_PRIVACY_URL = 'https://mtitservices.net/soluciones/smartwaste/privacidad';
function createLocationDisclosure() {
  const read = () => { try { return window.localStorage.getItem(DRIVER_DISCLOSURE_KEY) === 'accepted'; } catch { return false; } };
  return {
    isAccepted: read,
    accept: () => { try { window.localStorage.setItem(DRIVER_DISCLOSURE_KEY, 'accepted'); } catch { /* sin almacenamiento: se vuelve a preguntar */ } },
    privacyUrl: window.SMARTWASTE_PRIVACY_URL || DRIVER_PRIVACY_URL
  };
}
// SW-108: aviso de nueva versión del APK. Solo actúa dentro de la app nativa y si el build trae la URL del manifiesto
// (variable SMARTWASTE_UPDATE_BASE_URL al compilar); en el navegador o sin URL no hace nada.
function createAppUpdater() {
  const plugins = window.Capacitor?.Plugins ?? {};
  const native = Boolean(window.Capacitor?.isNativePlatform?.()) && typeof plugins.App?.getInfo === 'function';
  const checker = createUpdateChecker({
    manifestUrl: native ? (window.SMARTWASTE_APP_UPDATE_URL || '') : '',
    fetchImpl: (url, options) => window.fetch(url, options),
    getCurrentBuild: async () => Number((await plugins.App.getInfo())?.build)
  });
  return {
    check: () => checker.check(),
    dismiss: (code) => checker.dismiss(code),
    open: async (url) => { if (typeof plugins.Browser?.open === 'function') await plugins.Browser.open({ url }); else window.open(url, '_blank', 'noopener'); }
  };
}
// SW-095: sube los puntos GPS guardados aunque la sesión de GPS ya se haya cerrado (se terminó la ruta sin red).
// {ok:false} = quedaron puntos sin subir; la cola de acciones no completa la corrida hasta que suban.
async function flushDriverTelemetry() {
  if (driverTelemetrySession) { const r = await driverTelemetrySession.reconnect(); return { ok: r?.ok !== false }; }
  if (!realAdapter) return { ok: true };
  const queue = createPersistentTelemetryQueue({ storage: localStorage });
  const { failed } = await flushInBatches({ queue, send: (batch) => realAdapter.ingestPositions(batch) });
  return { ok: failed === 0 };
}
async function startDriverExperience(ctx) {
  document.body.classList.add('sw-driver-mode');
  let root = document.getElementById('driverApp');
  if (!root) { root = document.createElement('div'); root.id = 'driverApp'; root.className = 'sw-driver-root'; document.body.appendChild(root); }
  const client = getAuthClient();
  const logout = async () => { try { await client.auth.signOut(); } finally { window.location.reload(); } };
  driverController = await mountDriverApp({
    root, client, ctx, adapter: realAdapter,
    gps: { start: (assignment) => { if (assignment) driverOfflineAssignment = assignment; return startDriverGps(); }, stop: (opts) => stopDriverGps(opts) },
    storage: localStorage, gpsFlush: flushDriverTelemetry,
    toast: showToast, logout,
    disclosure: createLocationDisclosure(),
    update: createAppUpdater(),
    // SW-123: chequeo mecánico antes de iniciar la ruta (requiere conexión).
    inspection: {
      load: async (vehicleId) => {
        const [cfg, st] = await Promise.all([fetchInspectionSettings(client, ctx.municipality_id), fetchVehicleInspectionState(client, { vehicleId })]);
        return cfg.ok && st.ok ? { ok: true, settings: cfg.settings, inspections: st.inspections, openDefects: st.openDefects } : { ok: false };
      },
      submit: (args) => submitInspection(client, args)
    }
  });
}
async function bootstrapRealBackend(ctx) {
  const client = getAuthClient();
  if (!client || !ctx?.municipality_id) return;
  realAdapter = resolveOperationsAdapter({ client, municipality_id: ctx.municipality_id });
  backendMode = realAdapter.mode;
  driverAuthContext = ctx;
  // SW-085: en el APK del conductor la pantalla es solo la del chofer (Hoy / En ruta / Terminar).
  if (isDriverApp() && ctx.role === 'driver') { await startDriverExperience(ctx); return; }
  const sourceLabel = document.querySelector('.sim-controls span');
  if (sourceLabel) sourceLabel.textContent = `${simulationPrefix}fuente desacoplada: ${backendMode}`;
  // Codex review on PR #54 (P1): un fallo transitorio de red/RLS deja *Result.ok en false sin
  // agregar ningún real_id — antes eso era indistinguible de "este municipio no tiene nada
  // todavía", así que un error de lectura podía vaciar datos reales ya existentes y ofrecer
  // onboarding, permitiendo crear vehículos/choferes/rutas duplicados. Solo se declara vacío cuando
  // AMBAS hidrataciones realmente resolvieron (ok), no cuando fallaron.
  const vehiclesAndDriversHydrated = await hydrateVehiclesAndDrivers();
  const routesHydrated = await hydrateRoutes();
  await hydrateCitizenReports();
  refreshOnboardingSteps();
  refreshSupervisor();
  // Onboarding en vacío: si la hidratación de arriba resolvió bien y no trajo NINGÚN vehículo/
  // chofer/ruta real, este municipio nunca operó en Supabase — mostrarle los 5 datos demo
  // sembrados al cargar el módulo (module-init, antes de que se supiera si habría backend real) lo
  // confundiría pensando que es operación real. Solo corre con backend real conectado (nunca en
  // DEMO_ONLY — regla 5); vacía los arrays y activa el wizard en vez de la UI normal.
  if (vehiclesAndDriversHydrated && routesHydrated && !trucks.some((t) => t.real_id) && !drivers.some((d) => d.real_id) && !routes.some((r) => r.real_id)) {
    trucks.length = 0; drivers.length = 0; routes.length = 0; incidents.length = 0;
    needsOnboarding = true;
    // Codex review on PR #54 (P1): trucksWithRoute/driverSimulators/driverVehicleId son estado
    // derivado, calculado UNA VEZ a partir de los 5 camiones demo al cargar el módulo — vaciar
    // trucks/drivers/routes arriba no los toca (son arrays/valor independientes), así que sin esto
    // registerDriverSimulator() (al asignar la primera ruta real) reconstruye el selector del
    // conductor mezclando los 5 camiones demo (todavía en trucksWithRoute) con el vehículo real
    // nuevo — justo lo que el wizard promete que no va a pasar.
    trucksWithRoute.length = 0;
    Object.keys(driverSimulators).forEach((key) => delete driverSimulators[key]);
    driverVehicleId = null;
    const driverSelect = $('#driverVehicleSelect');
    if (driverSelect) driverSelect.innerHTML = '';
    const driverRouteInfo = $('#driverRouteInfo');
    if (driverRouteInfo) driverRouteInfo.textContent = 'Sin vehículo real asignado todavía.';
    const driverStopsProgress = $('#driverStopsProgress');
    if (driverStopsProgress) driverStopsProgress.textContent = '';
    const incidenciasPanel = document.querySelector('[data-ops-view="incidencias"]');
    if (incidenciasPanel) incidenciasPanel.innerHTML = renderIncidenciasPanel();
    $('#routeList') && ($('#routeList').innerHTML = renderRoutes(routes));
    refreshFleetSelects();
  }
  // Codex review on PR #49: #resumen is built synchronously at page load, before either hydrate
  // call above resolves — without this refresh, every route/vehicle pulled from Supabase stays
  // invisible to the landing KPIs and "Necesita tu atención" list even after hydration succeeds.
  refreshResumen();
  if (needsOnboarding) showOnboardingOverlay();
  // renderDriverMobile() already renders the GPS control conditionally, but that render happened
  // synchronously at page load, before this async function resolved backendMode — the driver view
  // is already in the DOM by then. Insert the control now instead of re-rendering #driverMobile
  // wholesale, which would tear down and lose the live #driverMap Leaflet instance and the
  // #driverVehicleSelect change listener wired once at module init.
  const driverMobile = document.getElementById('driverMobile');
  if (driverMobile && backendMode !== 'DEMO_ONLY' && !driverMobile.querySelector('[data-driver-gps]')) {
    driverMobile.insertAdjacentHTML('beforeend', renderDriverGpsControl());
  }
  // SW-030: after routes/vehicles/drivers (and the onboarding-empty wipe above, if it applied) have
  // settled — reading real route stops for a route about to be wiped, or before real routes exist
  // at all, would either waste the fetch or compare against data that's already stale.
  await hydrateRealComparisonData();
}
// No-ops entirely (leaves every section visible, same as before this line existed) unless the
// page sets window.SMARTWASTE_SUPABASE_CONFIG — see frontend/auth-gate.js and CLAUDE.md rule 5.
// SW-060: unlike bootstrapRealBackend() below, real sectors for the citizen portal must load
// regardless of ctx — the citizen portal is meant to work for an anonymous visitor too (the
// "Continuar como ciudadano" / skip-to-public path in frontend/auth-gate.js resolves ctx to null),
// and getAuthClient()/readSupabaseConfig() are both already available at this point either way.
// SW-030: hydrateCostParameters() is the same "must work with no session at all" shape —
// currentMunicipalityId() falls back to the deployment's static config or the bundled demo
// municipality when there's no signed-in municipal session.
initAuthGate().then((ctx) => { if (ctx) bootstrapRealBackend(ctx); hydrateRealCitizenSectors(); hydrateCostParameters(); hydrateMunicipalityProfile(); hydrateInspectionSettings(); hydrateDefectsBoard(); setInterval(hydrateDefectsBoard, 60000); hydrateWasteBoard(); setInterval(hydrateWasteBoard, 60000); hydrateSaibotIntegration(); hydratePublicLinks(); hydrateDisposals(); setInterval(hydrateDisposals, 60000); hydrateLicense(); hydrateMasterRealMunicipalities(); });
