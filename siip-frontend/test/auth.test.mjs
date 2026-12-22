import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { AxiosError } from 'axios';
import { setImmediate } from 'node:timers/promises';
import { createPinia, setActivePinia } from 'pinia';
import { createServer } from 'vite';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';

const usuario = {
  id: '9007199254740993', nombre: 'Cuenta de prueba', correo: 'captura@example.test',
  rol: 'captura', dependencia_id: '7',
};
const anonymous = { usuario: null, csrf_token: 'csrf-anonimo-de-prueba' };
const authenticated = { usuario, csrf_token: 'csrf-autenticado-de-prueba' };
let vite, api, router, useAuthStore, auth, requests, responses, AdminUsuariosView, AdminDependenciasView, AdminVariablesFijasView, FormularioVariableFijaView, AdminIndicadoresView, VariablesIndicadorView, MetodologiaIndicadorView, ActivacionIndicadorView, MainLayout, LoginView, DashboardView, NuevoIndicadorView, RestablecerView, ClasificacionesGestion, SimuladorCalculo;

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    appType: 'custom',
    plugins: [{
      name: 'test-memory-history',
      transform(code, id) {
        // Las pruebas usan las rutas y guards reales sin necesitar un DOM.
        if (id.endsWith('/src/router/index.ts')) {
          return code.replaceAll('createWebHistory', 'createMemoryHistory');
        }
      },
    }],
  });
  ({ useAuthStore } = await vite.ssrLoadModule('/src/store/auth.store.ts'));
  ({ default: api } = await vite.ssrLoadModule('/src/core/api.ts'));
  ({ default: router } = await vite.ssrLoadModule('/src/router/index.ts'));
  ({ default: AdminUsuariosView } = await vite.ssrLoadModule('/src/modules/admin/AdminUsuariosView.vue'));
  ({ default: AdminDependenciasView } = await vite.ssrLoadModule('/src/modules/admin/AdminDependenciasView.vue'));
  ({ default: AdminVariablesFijasView } = await vite.ssrLoadModule('/src/modules/admin/AdminVariablesFijasView.vue'));
  ({ default: FormularioVariableFijaView } = await vite.ssrLoadModule('/src/modules/admin/FormularioVariableFijaView.vue'));
  ({ default: AdminIndicadoresView } = await vite.ssrLoadModule('/src/modules/admin/AdminIndicadoresView.vue'));
  ({ default: VariablesIndicadorView } = await vite.ssrLoadModule('/src/modules/admin/VariablesIndicadorView.vue'));
  ({ default: MetodologiaIndicadorView } = await vite.ssrLoadModule('/src/modules/admin/MetodologiaIndicadorView.vue'));
  ({ default: ActivacionIndicadorView } = await vite.ssrLoadModule('/src/modules/admin/ActivacionIndicadorView.vue'));
  ({ default: MainLayout } = await vite.ssrLoadModule('/src/layouts/MainLayout.vue'));
  ({ default: LoginView } = await vite.ssrLoadModule('/src/modules/auth/LoginView.vue'));
  ({ default: DashboardView } = await vite.ssrLoadModule('/src/modules/dashboard/DashboardView.vue'));
  ({ default: NuevoIndicadorView } = await vite.ssrLoadModule('/src/modules/admin/NuevoIndicadorView.vue'));
  ({ default: SimuladorCalculo } = await vite.ssrLoadModule('/src/modules/admin/components/SimuladorCalculo.vue'));
  ({ default: RestablecerView } = await vite.ssrLoadModule('/src/modules/auth/RestablecerContraseñaView.vue'));
  ({ default: ClasificacionesGestion } = await vite.ssrLoadModule('/src/modules/admin/components/ClasificacionesGestion.vue'));
  for (const route of router.getRoutes()) {
    if (route.components) route.components.default = { render: () => null };
  }
});

after(async () => { await vite?.close(); });

beforeEach(async () => {
  setActivePinia(createPinia());
  auth = useAuthStore();
  auth.initialized = true;
  await router.replace('/login');
  auth.$reset();
  requests = [];
  responses = [];
  api.defaults.adapter = async (config) => {
    requests.push(config);
    assert.ok(responses.length, `Solicitud inesperada: ${config.method} ${config.url}`);
    const { status = 200, data } = responses.shift();
    const response = { status, data, config, statusText: '', headers: {} };
    if (status >= 400) throw new AxiosError(data.detail, undefined, config, undefined, response);
    return response;
  };
});

test('login hace bootstrap, envía cookie/CSRF y conserva IDs como cadenas', async () => {
  responses.push({ data: anonymous }, { data: authenticated });
  await auth.login(usuario.correo, 'contraseña-de-prueba');
  assert.deepEqual(requests.map(({ method, url }) => [method, url]), [
    ['get', '/auth/sesion'], ['post', '/auth/sesion'],
  ]);
  assert.equal(requests[0].headers.get('X-CSRF-Token'), undefined);
  assert.equal(requests[1].headers.get('X-CSRF-Token'), anonymous.csrf_token);
  assert.deepEqual(JSON.parse(requests[1].data), {
    correo: usuario.correo, password: 'contraseña-de-prueba',
  });
  for (const request of requests) {
    assert.equal(request.withCredentials, true);
    assert.equal(request.headers.get('Authorization'), undefined);
  }
  assert.deepEqual(auth.user, usuario);
  assert.equal(auth.user.id, '9007199254740993');
  assert.equal(auth.csrfToken, authenticated.csrf_token);
  assert.equal(auth.isAuthenticated, true);
});

test('el guard espera la recuperación de sesión al entrar a una ruta protegida', async () => {
  responses.push({ data: authenticated });
  await router.replace('/captura');
  assert.equal(requests.length, 1);
  assert.equal(router.currentRoute.value.name, 'Captura');
  assert.equal(auth.isCapturista, true);
});

test('sesión anónima o backend sin configurar no habilitan rutas protegidas', async () => {
  responses.push({ data: anonymous });
  await router.replace('/administrador');
  assert.equal(router.currentRoute.value.name, 'Login');
  assert.equal(auth.isAuthenticated, false);

  auth.$reset();
  responses.push(
    { status: 503, data: { codigo: 'AUTENTICACION_NO_CONFIGURADA', detail: 'Falta configurar PostgreSQL.' } },
    { status: 503, data: { codigo: 'AUTENTICACION_NO_CONFIGURADA', detail: 'Falta configurar PostgreSQL.' } },
  );
  await router.replace('/captura');
  assert.equal(router.currentRoute.value.name, 'Login');
  assert.equal(auth.initialized, false);
});

test('rutas de captura, revisión y administración mantienen roles exclusivos', async () => {
  auth.initialized = true;
  for (const rol of ['captura', 'revision', 'administrador', 'consulta']) {
    auth.user = { ...usuario, rol };
    assert.equal(auth.isCapturista, rol === 'captura');
    assert.equal(auth.isRevisor, rol === 'revision');
    assert.equal(auth.isAdmin, rol === 'administrador');
    for (const [path, allowed] of [
      ['/captura', 'captura'], ['/seguimiento', 'revision'],
      ['/seguimiento/7', 'revision'], ['/administrador', 'administrador'],
      ['/administrador/usuarios', 'administrador'], ['/administrador/dependencias', 'administrador'],
      ['/administrador/indicadores', 'administrador'],
      ['/administrador/variables-fijas', 'administrador'],
      ['/administrador/indicadores/1/variables', 'administrador'],
      ['/administrador/indicadores/nuevo', 'administrador'],
      ['/administrador/cierres','administrador'],['/administrador/indicadores/1/antecedentes','administrador'],
    ]) {
      await router.replace(path);
      assert.equal(router.currentRoute.value.path, rol === allowed
        ? path === '/administrador' ? '/administrador/usuarios' : path : '/');
    }
  }
});

test('Justificaciones permite captura/revisión y mantiene bloqueado Consulta',async()=>{
 auth.initialized=true;
 for(const rol of ['captura','revision','consulta','administrador']){auth.user={...usuario,rol};await router.replace('/');await router.replace('/justificaciones');assert.equal(router.currentRoute.value.path,['captura','revision'].includes(rol)?'/justificaciones':'/');}
});

test('conciliar requiere duplicados, motivo y PDF y envía versiones del conjunto sin editar aportes',async()=>{
 auth.user={...usuario,rol:'revision'};
 const{default:Componente}=await vite.ssrLoadModule('/src/modules/review/ConciliarVariable.vue');
 const variable={id:'1',codigo:'N',descripcion:'Personas',tipoDato:'entero',unidadMedida:'personas',versionConciliacion:0,aportes:[{dependenciaId:'7',dependenciaNombre:'A',valor:'10',documentoId:'3'},{dependenciaId:'8',dependenciaNombre:'B',valor:'15',documentoId:'4'}]};
 responses.push({data:{documentos:[],almacenamientoDisponible:false}});
 const{state,html}=await renderComponent(Componente,undefined,{indicadorId:'2',periodoInicio:'2027-01-01',variable,versionesConjunto:{'11':1,'12':1},disabled:false});await setImmediate();
 assert.match(html,/suma de aportes menos duplicados/);
 const antes=requests.length;await state.guardar();assert.equal(requests.length,antes);assert.match(state.error,/duplicados/);
 state.duplicados='5';state.motivo='Cinco repeticiones comprobadas';state.documento='9';responses.push({data:{valor:'20'}});await state.guardar();
 assert.deepEqual(JSON.parse(requests.at(-1).data),{version:0,duplicados:'5',motivo:'Cinco repeticiones comprobadas',documentoId:'9',versionesConjunto:{'11':1,'12':1}});
 assert.deepEqual(variable.aportes.map(a=>a.valor),['10','15']);
});

test('Consulta recupera su sesión sin dependencia y accede a las rutas de lectura', async () => {
  responses.push({ data: { ...authenticated, usuario: { ...usuario, rol: 'consulta', dependencia_id: null } } });
  for (const path of ['/', '/estadisticas', '/estadisticas/analisis']) {
    await router.replace(path);
    assert.equal(router.currentRoute.value.path, path);
  }
  assert.equal(requests.length, 1);
  assert.equal(auth.user.rol, 'consulta');
  assert.equal(auth.user.dependencia_id, null);
  assert.equal(auth.isCapturista || auth.isRevisor || auth.isAdmin, false);
});

async function renderComponent(component, preparar, props = {}) {
  let state;
  const app = createSSRApp(component, props).use(router);
  app.mixin({ created() {
    if (!this.$parent) { state = this.$.setupState; preparar?.(state); }
  } });
  const html = await renderToString(app);
  return { state, html };
}

const referenciaFija = { id: '9007199254740993', clave: 'POBLACION', nombre: 'Población municipal', unidadMedida: 'personas',
  ultimaVersion: { id: '1', version: 1, valor: '100000.25', fuente: 'Fuente sintética', vigenteDesde: '2027-01-01', autorizadoPor: '1', autorizadoEn: '2026-12-08T12:00:00.000Z' } };
const historialFijo = { ...referenciaFija, valores: [referenciaFija.ultimaVersion] };
test('Variables fijas registra y autoriza sin perder precisión, y conserva el historial al añadir un valor', async () => {
  auth.initialized = true;
  auth.user = { ...usuario, rol: 'administrador' };
  await router.replace({ name: 'AdministradorNuevaVariableFija' });
  responses.push({ data: [] });
  const { state } = await renderComponent(FormularioVariableFijaView);
  await setImmediate();
  assert.equal(state.comprobado, true);
  Object.assign(state.formulario, { clave: 'POBLACION', nombre: 'Población municipal', unidadMedida: 'personas', valor: '100000.25', fuente: 'Fuente sintética', vigenteDesde: '2027-01-01' });
  responses.push({ data: historialFijo }); await state.guardar();
  assert.equal(requests.at(-1).url, '/administracion/variables-fijas');
  assert.equal(JSON.parse(requests.at(-1).data).valor, '100000.25');
  assert.equal(JSON.parse(requests.at(-1).data).autorizadoPor, undefined);
  assert.equal(state.seleccionada.ultimaVersion.version, 1);
  const totalTrasAlta = requests.length;
  await state.guardar();
  assert.equal(requests.length, totalTrasAlta);

  await router.replace({ name: 'AdministradorVersionesVariableFija', params: { id: referenciaFija.id } });
  responses.push({ data: historialFijo });
  const { state: version } = await renderComponent(FormularioVariableFijaView, undefined, { id: referenciaFija.id });
  await setImmediate();
  assert.equal(requests.at(-1).url, `/administracion/variables-fijas/${referenciaFija.id}`);
  Object.assign(version.formulario, { valor: '100001.125', fuente: 'Fuente siguiente', vigenteDesde: '2028-01-01' });
  responses.push({ status: 409, data: { codigo: 'REFERENCIA_DESACTUALIZADA', detail: 'La referencia cambió. Recarga.' } });
  await version.guardar();
  assert.equal(version.formulario.valor, '100001.125');
  assert.equal(version.seleccionada.valores.length, 1);
  assert.equal(requests.at(-1).url, `/administracion/variables-fijas/${referenciaFija.id}/valores`);
  assert.deepEqual(JSON.parse(requests.at(-1).data), { version: 1, valor: '100001.125', fuente: 'Fuente siguiente', vigenteDesde: '2028-01-01' });
  assert.equal(version.error, 'La referencia cambió. Recarga.');
  assert.equal(version.bloqueado, true);

  const siguiente = { ...referenciaFija.ultimaVersion, id: '2', version: 2, valor: '100000.375', vigenteDesde: '2027-06-01' };
  const actualizado = { ...historialFijo, ultimaVersion: siguiente, valores: [siguiente, ...historialFijo.valores] };
  responses.push({ data: actualizado }); await version.cargar();
  assert.equal(version.formulario.valor, '100001.125');
  const nueva = { ...siguiente, id: '3', version: 3, valor: '100001.125', fuente: 'Fuente siguiente', vigenteDesde: '2028-01-01' };
  responses.push({ data: { ...actualizado, ultimaVersion: nueva, valores: [nueva, ...actualizado.valores] } });
  await version.guardar();
  assert.equal(JSON.parse(requests.at(-1).data).version, 2);
  assert.deepEqual(version.seleccionada.valores.map(v => v.version), [3, 2, 1]);
  assert.match(version.mensaje, /Versión 3 registrada/);
});
test('Variables fijas bloquea escrituras ante carga fallida, otros perfiles y sesión cambiada', async () => {
  for (const rol of ['captura', 'revision', 'consulta']) {
    auth.initialized = true;
    auth.user = { ...usuario, rol };
    for (const name of ['AdministradorNuevaVariableFija', 'AdministradorVersionesVariableFija']) {
      await router.replace({ name, ...(name === 'AdministradorVersionesVariableFija' ? { params: { id: referenciaFija.id } } : {}) });
      assert.notEqual(router.currentRoute.value.name, name);
    }
    const { state } = await renderComponent(FormularioVariableFijaView);
    await state.cargar(); await state.guardar(); assert.equal(state.comprobado, false);
  }
  assert.equal(requests.length, 0);
  auth.user = { ...usuario, rol: 'administrador' };
  responses.push({ status: 503, data: { detail: 'Falta SQL 013.' } });
  const { state } = await renderComponent(FormularioVariableFijaView, undefined, { id: referenciaFija.id });
  await setImmediate(); await state.guardar(); assert.equal(requests.length, 1); assert.equal(state.bloqueado, true);
  let resolve;
  api.defaults.adapter = config => new Promise(done => { resolve = data => done({ data, status: 200, config, headers: {}, statusText: '' }); });
  const pending = state.cargar(); await setImmediate();
  auth.user = null; await state.cargar(); resolve(historialFijo); await pending;
  assert.equal(state.seleccionada, null); assert.equal(state.comprobado, false);
});

test('el catálogo de referencias enlaza el alta, la versión y su historial y usa paginación', async () => {
  auth.initialized = true;
  auth.user = { ...usuario, rol: 'administrador' };
  await router.replace({ name: 'AdministradorVariablesFijas' });
  responses.push({ data: [referenciaFija] });
  const { html } = await renderComponent(AdminVariablesFijasView, state => {
    state.referencias = [referenciaFija];
    state.comprobado = true;
    state.cargando = false;
    state.busqueda = 'poblacion';
  });
  assert.match(html, /variables-fijas\/nueva/);
  assert.match(html, /variables-fijas\/9007199254740993\/versiones"/);
  assert.match(html, /variables-fijas\/9007199254740993\/versiones#historial/);
  assert.match(html, /Paginación de variables fijas/);
  assert.doesNotMatch(html, /Registrar y autorizar valor/);
});

test('seleccionar una agrupación conserva las otras ocho opciones del selector', async () => {
  auth.user=usuario;
  const { state, html } = await renderComponent(DashboardView, state => { state.cargando=false; state.catalogo = Array.from({length:8},(_,i)=>({id:String(i+1),agrupacion:`${i+1}. Grupo`,activo:false})); state.agrupacionSeleccionada = 1; });
  assert.equal(state.agrupacionesFiltradas.length, 1);
  const selector = html.match(/<select[^>]*id="filtro-agrupacion"[^>]*>[\s\S]*?<\/select>/)?.[0];
  assert.ok(selector);
  assert.equal((selector.match(/<option\b/g) ?? []).length, 9);
  assert.match(selector, /value="2"/);
});

test('el menú lateral conserva el diseño y muestra solo las opciones del perfil', async () => {
  auth.initialized = true;
  for (const rol of ['captura', 'revision', 'administrador', 'consulta']) {
    auth.user = { ...usuario, rol, dependencia_id: rol === 'consulta' ? null : '7' };
    const { state, html } = await renderComponent(MainLayout);
    const expected = ['Estadísticas', 'Consulta'];
    if (rol === 'captura') expected.push('Captura');
    if (rol === 'revision') expected.push('Seguimiento');
    if (rol === 'administrador') expected.push('Administrador');
    if (rol === 'captura'||rol==='revision') expected.push('Justificaciones');
    assert.deepEqual(state.opcionesVisibles.map(({ label }) => label), expected);
    assert.match(html, /class="sidebar-nav"/);
    assert.match(html, /Cuenta de prueba/);
    for (const label of ['Captura', 'Seguimiento', 'Administrador']) {
      assert.equal(html.includes(`>${label}</span>`), expected.includes(label));
    }
    assert.equal(html.includes('id="sidebar-admin-menu"'), rol === 'administrador');
    if (rol !== 'administrador') {
      for (const name of ['AdministradorActivacion', 'AdministradorVariablesConsolidadas']) {
        await router.replace({ name });
        assert.notEqual(router.currentRoute.value.name, name);
      }
    }
  }
});

test('el formulario visual muestra el error del backend y permite reintentar sin acceso simulado', async () => {
  auth.initialized = true;
  const { state: form, html } = await renderComponent(LoginView);
  assert.match(html, /Acceso con cuenta registrada/);
  assert.doesNotMatch(html, /autenticación real se integrará/);
  form.email = usuario.correo;
  form.password = 'incorrecta';
  responses.push({ data: anonymous }, {
    status: 401, data: { codigo: 'CREDENCIALES_INVALIDAS', detail: 'Correo o contraseña incorrectos.' },
  });
  await form.handleLogin();
  assert.equal(form.errorMsg, 'Correo o contraseña incorrectos.');
  assert.equal(form.cargando, false);
  assert.equal(auth.isAuthenticated, false);
  assert.equal(router.currentRoute.value.name, 'Login');
  form.password = 'contraseña-de-prueba';
  responses.push({ data: anonymous }, { data: authenticated });
  await form.handleLogin();
  assert.equal(auth.isAuthenticated, true);
  assert.equal(form.password, '');
  assert.equal(form.errorMsg, '');
  assert.equal(router.currentRoute.value.name, 'Estadisticas');
});

test('Salir espera al servidor, evita duplicados y permite reintentar un cierre fallido', async () => {
  auth.initialized = true;
  auth.user = usuario;
  await router.replace('/captura');
  const { state: layout } = await renderComponent(MainLayout);
  responses.push({ data: authenticated }, { status: 503, data: { detail: 'Servicio no disponible.' } });
  const pending = layout.handleLogout();
  assert.equal(layout.isLoggingOut, true);
  await layout.handleLogout();
  await pending;
  assert.equal(requests.length, 2);
  assert.equal(layout.logoutError, 'Servicio no disponible.');
  assert.equal(layout.isLoggingOut, false);
  assert.equal(auth.isAuthenticated, true);
  assert.equal(router.currentRoute.value.name, 'Captura');
  responses.push({ data: authenticated }, { status: 204 }, { data: anonymous });
  await layout.handleLogout();
  assert.equal(layout.logoutError, '');
  assert.equal(auth.isAuthenticated, false);
  assert.equal(router.currentRoute.value.name, 'Login');
});

test('403 de permisos o CSRF conserva la sesión y no intenta logout', async () => {
  auth.user = usuario;
  auth.csrfToken = authenticated.csrf_token;
  auth.initialized = true;
  for (const codigo of ['NO_PERMITIDO', 'CSRF_INVALIDO']) {
    responses.push({ status: 403, data: { codigo, detail: 'Solicitud rechazada.' } });
    await assert.rejects(api.post('/prueba', {}), (error) => error.response.status === 403);
    assert.equal(auth.isAuthenticated, true);
    assert.equal(auth.csrfToken, authenticated.csrf_token);
  }
  assert.equal(requests.length, 2);
});

test('credenciales incorrectas conservan CSRF y permiten reintentar el login', async () => {
  responses.push({ data: anonymous }, {
    status: 401, data: { codigo: 'CREDENCIALES_INVALIDAS', detail: 'Correo o contraseña incorrectos.' },
  });
  await assert.rejects(auth.login(usuario.correo, 'incorrecta'), (error) => {
    assert.equal(error.response.data.detail, 'Correo o contraseña incorrectos.');
    return true;
  });
  assert.equal(auth.isAuthenticated, false);
  assert.equal(auth.csrfToken, anonymous.csrf_token);
  responses.push({ data: anonymous }, { data: authenticated });
  await auth.login(usuario.correo, 'correcta');
  assert.equal(auth.isAuthenticated, true);
});

test('401 de sesión expirada limpia identidad y redirige al login sin DELETE', async () => {
  auth.user = usuario;
  auth.csrfToken = authenticated.csrf_token;
  auth.initialized = true;
  await router.replace('/captura');
  const redirected = new Promise((resolve) => {
    const remove = router.afterEach((to) => {
      if (to.name === 'Login') { remove(); resolve(); }
    });
  });
  responses.push(
    { status: 401, data: { codigo: 'NO_AUTENTICADO', detail: 'Debes iniciar sesión.' } },
    { data: anonymous },
  );
  await assert.rejects(api.get('/prueba'));
  await redirected;
  assert.equal(auth.isAuthenticated, false);
  assert.equal(router.currentRoute.value.name, 'Login');
  assert.equal(requests.some(({ method }) => method === 'delete'), false);
});

test('dos respuestas 401 simultáneas hacen una sola redirección válida',async()=>{
  auth.user=usuario;auth.initialized=true;await router.replace('/captura');
  responses.push({status:401,data:{codigo:'NO_AUTENTICADO'}},{status:401,data:{codigo:'NO_AUTENTICADO'}},{data:anonymous});
  const redirected=new Promise(resolve=>{const remove=router.afterEach((to,_from,failure)=>{if(to.name==='Login'&&!failure){remove();resolve();}});});
  await Promise.allSettled([api.get('/primera'),api.get('/segunda')]);await redirected;
  assert.equal(router.currentRoute.value.name,'Login');assert.equal(auth.user,null);
});

test('logout renueva CSRF y revoca la sesión antes de limpiar el estado', async () => {
  auth.user = usuario;
  auth.csrfToken = 'csrf-anterior';
  responses.push({ data: authenticated }, { status: 204 });
  await auth.logout();
  assert.equal(requests[1].method, 'delete');
  assert.equal(requests[1].url, '/auth/sesion');
  assert.equal(requests[1].headers.get('X-CSRF-Token'), authenticated.csrf_token);
  assert.equal(auth.user, null);
  assert.equal(auth.csrfToken, null);
  assert.equal(auth.initialized, false);
});

test('logout fallido no simula haber cerrado la sesión del servidor', async () => {
  auth.user = usuario;
  responses.push({ data: authenticated }, { status: 503, data: { detail: 'Servicio no disponible.' } });
  await assert.rejects(auth.logout());
  assert.equal(auth.isAuthenticated, true);

  responses.push({ data: anonymous });
  await auth.logout();
  assert.equal(auth.isAuthenticated, false);
  assert.equal(requests.filter(({ method }) => method === 'delete').length, 1);
});

async function adminForm() {
  return (await renderComponent(AdminUsuariosView)).state;
}

test('alta de dependencia actualiza el selector y permite crear Revisión con esa dependencia', async () => {
  const dependenciesForm = (await renderComponent(AdminDependenciasView)).state;
  const dependency = { id: '9007199254740993', clave: 'REV', nombre: 'Planeación', activo: true };
  auth.csrfToken = authenticated.csrf_token;
  responses.push({ data: [] });
  await dependenciesForm.loadDependencies();
  Object.assign(dependenciesForm.dependencyForm, { clave: 'REV', nombre: 'Planeación' });
  responses.push({ status: 201, data: dependency });
  await dependenciesForm.createDependency();
  assert.deepEqual(dependenciesForm.dependencies, [dependency]);
  assert.equal(dependenciesForm.dependenciaCreada.id, dependency.id);
  assert.equal(dependenciesForm.dependencyForm.clave, '');
  const form = await adminForm();
  responses.push({ data: [dependency] });
  await form.loadDependencies();
  await form.nuevoUsuario(dependency.id);
  assert.equal(form.userForm.dependencia_id, dependency.id);

  Object.assign(form.userForm, { nombre: 'Revisión de prueba', correo: 'revision@example.test',
    password: 'contraseña-sintética-2026', rol: 'revision' });
  responses.push({ status: 201, data: { ...usuario, nombre: form.userForm.nombre, rol: 'revision', dependencia_id: dependency.id } });
  await form.guardarUsuario();
  const request = requests.at(-1);
  assert.equal(request.url, '/administracion/usuarios');
  assert.equal(request.headers.get('X-CSRF-Token'), authenticated.csrf_token);
  assert.deepEqual(JSON.parse(request.data), { nombre: 'Revisión de prueba', correo: 'revision@example.test',
    password: 'contraseña-sintética-2026', rol: 'revision', dependencia_id: dependency.id });
  assert.equal(form.userForm.password, '');
  assert.match(form.userSuccess, /creado/);
});

test('altas sin dependencia o con error del servidor no muestran éxito', async () => {
  const form = await adminForm();
  responses.push({ data: [] });
  await form.loadDependencies();
  await form.guardarUsuario();
  assert.equal(requests.length, 1);
  assert.equal(form.dependencyUnavailable, true);
  const dependency = { id: '7', clave: 'REV', nombre: 'Revisión', activo: true };
  form.dependencies.push(dependency);
  Object.assign(form.userForm, { dependencia_id: '7', password: 'contraseña-sintética-2026' });
  responses.push({ status: 409, data: { detail: 'Ya existe una cuenta con ese correo.' } });
  await form.guardarUsuario();
  assert.equal(form.userError, 'Ya existe una cuenta con ese correo.');
  assert.equal(form.userSuccess, '');
  assert.equal(form.userForm.password, '');
  assert.equal(form.savingUser, false);

  const dependenciesForm = (await renderComponent(AdminDependenciasView)).state;
  responses.push({ data: [dependency] });
  await dependenciesForm.loadDependencies();
  Object.assign(dependenciesForm.dependencyForm, { clave: 'REV', nombre: 'Revisión' });
  responses.push({ status: 409, data: { detail: 'Ya existe una dependencia con esa clave.' } });
  await dependenciesForm.createDependency();
  assert.equal(dependenciesForm.dependencyError, 'Ya existe una dependencia con esa clave.');
  assert.equal(dependenciesForm.dependencyForm.clave, 'REV');
  assert.equal(dependenciesForm.dependencies.length, 1);
});

test('fallo al cargar dependencias bloquea altas hasta que se reintenta', async () => {
  const form = await adminForm();
  responses.push({ status: 503, data: { detail: 'Servicio no disponible.' } });
  await form.loadDependencies();
  await form.guardarUsuario();
  assert.equal(requests.length, 1);
  assert.equal(form.dependenciesError, 'Servicio no disponible.');
  responses.push({ data: [] });
  await form.loadDependencies();
  assert.equal(form.dependenciesError, '');
  assert.equal(form.loadingDependencies, false);
});

test('Consulta se crea sin dependencia incluso si falla el catálogo y no se guarda en localStorage', async () => {
  const form = await adminForm();
  responses.push({ status: 503, data: { detail: 'No disponible.' } });
  await form.loadDependencies();
  Object.assign(form.userForm, {
    nombre: 'Consulta Presidencia', correo: 'consulta@example.test',
    password: 'contraseña-sintética-2026', rol: 'consulta', dependencia_id: '7',
  });
  const consulta = { ...usuario, nombre: form.userForm.nombre, correo: form.userForm.correo, rol: 'consulta', dependencia_id: null };
  responses.push({ status: 201, data: consulta });
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem() { assert.fail('Las altas no leen localStorage'); },
      setItem() { assert.fail('Las altas no escriben localStorage'); } },
  });
  try {
    await form.guardarUsuario();
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  }
  assert.deepEqual(JSON.parse(requests.at(-1).data), {
    nombre: consulta.nombre, correo: consulta.correo, password: 'contraseña-sintética-2026',
    rol: 'consulta', dependencia_id: null,
  });
  assert.deepEqual(form.users, [{ ...consulta, activo: true, dependencia_nombre: null }]);
  assert.equal(form.users[0].id, usuario.id);
  assert.equal(form.userForm.password, '');
  assert.match(form.userSuccess, /creado/);
  const reopened = await adminForm();
  responses.push({ data: form.users });
  await reopened.loadUsers();
  assert.deepEqual(reopened.users, form.users);
});

test('el alta pendiente evita duplicados y solo el éxito del servidor cierra el modal', async () => {
  const form = await adminForm();
  responses.push({ data: [{ id: '7', clave: 'REV', nombre: 'Revisión', activo: true }] });
  await form.loadDependencies();
  await form.nuevoUsuario();
  Object.assign(form.userForm, { nombre: usuario.nombre, correo: usuario.correo,
    dependencia_id: usuario.dependencia_id, password: 'contraseña-sintética-2026', rol: 'revision' });
  responses.push({ status: 422, data: { detail: 'La dependencia ya no está activa.' } });
  const pending = form.guardarUsuario();
  assert.equal(form.savingUser, true);
  await form.guardarUsuario();
  await form.cerrarModal();
  assert.equal(form.modalAbierto, true);
  await pending;
  assert.equal(requests.length, 2);
  assert.equal(form.modalAbierto, true);
  assert.equal(form.userError, 'La dependencia ya no está activa.');
  assert.equal(form.userSuccess, '');
  assert.equal(form.userForm.nombre, usuario.nombre);
  assert.equal(form.userForm.password, '');
  assert.equal(form.users.length, 0);

  form.userForm.password = 'otra-contraseña-sintética';
  responses.push({ status: 201, data: { ...usuario, rol: 'revision' } });
  await form.guardarUsuario();
  assert.equal(form.modalAbierto, false);
  assert.equal(form.users.length, 1);
  assert.equal(form.userError, '');
});

test('reintentar el catálogo invalida una selección eliminada o inactiva', async () => {
  const form = await adminForm();
  responses.push({ data: [{ id: '7', clave: 'REV', nombre: 'Revisión', activo: true }] });
  await form.loadDependencies();
  form.userForm.dependencia_id = '7';
  responses.push({ data: [] });
  await form.loadDependencies();
  assert.equal(form.userForm.dependencia_id, '');
  assert.equal(form.dependencyUnavailable, true);
  await form.guardarUsuario();
  assert.equal(form.dependencyUnavailable, true);
  form.dependencies.push({ id: '7', clave: 'REV', nombre: 'Revisión', activo: false });
  form.userForm.dependencia_id = '7';
  await form.guardarUsuario();
  assert.equal(requests.length, 2);
  assert.equal(form.users.length, 0);
});

test('cancelar el modal borra la contraseña sin registrar una cuenta', async () => {
  const form = await adminForm();
  await form.nuevoUsuario();
  form.userForm.password = 'contraseña-sintética-2026';
  form.userError = 'Error previo';
  await form.cerrarModal();
  assert.equal(form.modalAbierto, false);
  assert.equal(form.userForm.password, '');
  assert.equal(form.userError, '');
  assert.equal(requests.length, 0);
});

test('el modal muestra contraseña inicial y dependencia solo para Captura y Revisión', async () => {
  for (const rol of ['captura', 'revision', 'consulta']) {
    const app = createSSRApp(AdminUsuariosView).use(router);
    app.mixin({ created() {
      if (this.$parent) return;
      this.$.setupState.modalAbierto = true;
      this.$.setupState.userForm.rol = rol;
    } });
    const context = {};
    const html = await renderToString(app, context);
    const modal = context.teleports.body;
    assert.match(modal, /role="dialog" aria-modal="true"/);
    assert.match(modal, /type="password" required minlength="15" maxlength="1024"/);
    assert.match(modal, /value="revision"/);
    assert.doesNotMatch(modal, /value="seguimiento"|Usuario activo|Editar usuario/);
    assert.equal(modal.includes('Selecciona una dependencia activa del catálogo institucional.'), rol !== 'consulta');
    assert.match(html, /Se muestran cuentas activas e inactivas/);
  }
});

test('carga cuentas anteriores desde la API, conserva IDs y filtra por rol y dependencia histórica', async () => {
  const form = await adminForm();
  const previous = { ...usuario, activo: false, dependencia_nombre: 'Dependencia histórica' };
  const consulta = { ...usuario, id: '9007199254740994', rol: 'consulta',
    dependencia_id: null, activo: true, dependencia_nombre: null };
  responses.push({ data: [previous, consulta] });
  await form.loadUsers();
  assert.equal(requests.at(-1).url, '/administracion/usuarios');
  assert.equal(requests.at(-1).method, 'get');
  assert.deepEqual(form.users, [previous, consulta]);
  form.busqueda = 'histórica';
  assert.deepEqual(form.usuariosFiltrados, [previous]);
  form.busqueda = 'consulta';
  assert.deepEqual(form.usuariosFiltrados, [consulta]);
  const reopened = await adminForm();
  responses.push({ data: [previous, consulta] });
  await reopened.loadUsers();
  assert.deepEqual(reopened.users, form.users);
});

test('el listado informa un fallo, permite reintentar y no duplica peticiones pendientes', async () => {
  const form = await adminForm();
  responses.push({ status: 503, data: { detail: 'Listado no disponible.' } });
  const pending = form.loadUsers();
  assert.equal(form.loadingUsers, true);
  await form.loadUsers();
  await form.guardarUsuario();
  await pending;
  assert.equal(requests.length, 1);
  assert.equal(form.usersError, 'Listado no disponible.');
  assert.equal(form.loadingUsers, false);
  responses.push({ data: [{ ...usuario, activo: true, dependencia_nombre: 'Planeación' }] });
  await form.loadUsers();
  assert.equal(form.usersError, '');
  assert.equal(form.users.length, 1);
});

test('el formulario de Consulta conserva datos ante correo duplicado y permite otro correo sin dependencia', async () => {
  const form = await adminForm();
  Object.assign(form.userForm, { nombre: 'Consulta', correo: 'existe@example.test',
    password: 'contraseña-sintética-2026', rol: 'consulta' });
  form.modalAbierto = true;
  responses.push({ status: 409, data: { codigo: 'CORREO_YA_REGISTRADO', detail: 'Ya existe una cuenta con ese correo.' } });
  await form.guardarUsuario();
  assert.equal(form.userError, 'Ya existe una cuenta con ese correo.');
  assert.equal(form.modalAbierto, true);
  assert.equal(form.userForm.correo, 'existe@example.test');
  assert.equal(form.userForm.rol, 'consulta');
  assert.equal(form.userForm.password, '');
  assert.equal(form.users.length, 0);
  Object.assign(form.userForm, { correo: 'nueva@example.test', password: 'contraseña-sintética-2026' });
  responses.push({ status: 201, data: { ...usuario, correo: form.userForm.correo, rol: 'consulta', dependencia_id: null } });
  await form.guardarUsuario();
  assert.equal(form.users.length, 1);
  assert.equal(form.modalAbierto, false);
  assert.equal(JSON.parse(requests.at(-1).data).dependencia_id, null);
});

test('el menú de administración abre y señala la sección al entrar a fichas, consolidación o activación', async () => {
  auth.initialized = true;
  auth.user = { ...usuario, rol: 'administrador', dependencia_id: null };
  await router.replace('/administrador');
  assert.equal(router.currentRoute.value.name, 'AdministradorUsuarios');
  await router.replace('/administrador/indicadores/nuevo?ver=1');
  const { html } = await renderComponent(MainLayout);
  assert.match(html, /aria-expanded="true" aria-controls="sidebar-admin-menu"/);
  const catalogoHref = router.resolve({ name: 'AdministradorIndicadores' }).href;
  const enlaceCatalogo = html.match(/<a\b[^>]*>/g).find(enlace => enlace.includes(`href="${catalogoHref}"`));
  assert.match(enlaceCatalogo ?? '', /aria-current="location"/);
  for (const path of ['usuarios', 'dependencias', 'activacion', 'variables-fijas', 'variables-consolidadas', 'agrupaciones', 'familias', 'cierres', 'respaldos']) {
    assert.ok(html.includes(`href="${router.resolve(`/administrador/${path}`).href}"`));
  }
  for (const [detalle, seccion] of [
    ['/administrador/indicadores/1/variables?desde=consolidacion', 'variables-consolidadas'],
    ['/administrador/indicadores/1/activacion', 'activacion']
  ]) {
    await router.replace(detalle);
    const { state } = await renderComponent(MainLayout);
    assert.equal(state.seccionAdminActiva(`/administrador/${seccion}`), true);
    assert.equal(state.seccionAdminActiva('/administrador/indicadores'), false);
  }
  assert.equal(requests.length, 0);
});

test('Dependencias gestiona sus errores y ofrece crear usuario solo después de confirmar el alta', async () => {
  const form = (await renderComponent(AdminDependenciasView)).state;
  responses.push({ status: 503, data: { detail: 'Catálogo no disponible.' } });
  await form.loadDependencies();
  await form.createDependency();
  assert.equal(requests.length, 1);
  assert.equal(form.dependenciesError, 'Catálogo no disponible.');
  responses.push({ data: [] });
  await form.loadDependencies();
  Object.assign(form.dependencyForm, { clave: 'PLAN', nombre: 'Planeación' });
  const dependency = { id: '7', clave: 'PLAN', nombre: 'Planeación', activo: true };
  responses.push({ status: 201, data: dependency });
  await form.createDependency();
  const { html } = await renderComponent(AdminDependenciasView, state => {
    state.dependenciaCreada = form.dependenciaCreada;
    state.dependencySuccess = form.dependencySuccess;
  });
  assert.match(html, /usuarios\?dependencia=7/);
  assert.match(html, /Crear usuario en esta dependencia/);
  assert.ok(requests.every(request => request.url === '/administracion/dependencias'));
});

test('el selector de estado de dependencias ofrece los valores que usa el filtro', async () => {
  const { state, html } = await renderComponent(AdminDependenciasView, form => {
    form.dependencies = [
      { id: '7', clave: 'PLAN', nombre: 'Planeación', activo: true },
      { id: '8', clave: 'OBRA', nombre: 'Obras', activo: false },
    ];
    form.loadingDependencies = false;
  });
  const selector = html.match(/<select[^>]*aria-label="Filtrar dependencias por estado"[\s\S]*?<\/select>/)?.[0];
  assert.ok(selector);
  assert.deepEqual([...selector.matchAll(/<option value="([^"]+)"/g)].map(m => m[1]), ['todos', 'activos', 'inactivos']);
  assert.equal(state.dependenciasFiltradas.length, 2);
  state.filtroEstado = 'activos';
  assert.deepEqual(state.dependenciasFiltradas.map(d => d.id), ['7']);
  state.filtroEstado = 'inactivos';
  assert.deepEqual(state.dependenciasFiltradas.map(d => d.id), ['8']);
});

test('Indicadores carga su catálogo sin consultar usuarios ni dependencias', async () => {
  const { state } = await renderComponent(AdminIndicadoresView);
  responses.push({ data: [] });
  await state.cargarIndicadores();
  assert.deepEqual(requests.map(request => request.url), ['/administracion/indicadores']);
});

async function variablesForm() {
  auth.initialized = true;
  auth.user = { ...usuario, rol: 'administrador', dependencia_id: null };
  await router.replace('/administrador/indicadores/1/variables');
  return (await renderComponent(VariablesIndicadorView)).state;
}
const entrada = { id: '9007199254740993', codigo: 'N', descripcion: 'Reportes reparados', unidadMedida: 'reportes', tipoDato: 'entero', dependenciaId: null,
  dependenciaNombre: null, dependenciaActiva: null };
test('variables carga contexto y asigna solo después de confirmar la API, conservando IDs largos', async () => {
  const form = await variablesForm();
  responses.push({ data: { id: '1', campos: { clave: 'SIIP.05.F35.004', nombre: 'Ejemplo' }, activo: false } },
    { data: { indicadorId: '1', version: 1, variables: [entrada] } },
    { data: [{ id: '7', clave: 'PLAN', nombre: 'Planeación', activo: true }] });
  await form.cargar();
  assert.equal(form.hayCambios, false);
  const consultas = requests.length;
  await form.guardar();
  assert.equal(requests.length, consultas);
  assert.match(form.mensaje, /Variables y dependencias confirmadas/);
  form.variables[0].dependenciaId = '7';
  assert.equal(form.hayCambios, true);
  responses.push({ data: { indicadorId: '1', version: 2, variables: [{ ...entrada, dependenciaId: '7', dependenciaNombre: 'Planeación', dependenciaActiva: true }] } });
  await form.guardar();
  assert.equal(requests.at(-1).method, 'put');
  assert.deepEqual(JSON.parse(requests.at(-1).data), { version: 1, variables: [{
    id: entrada.id, codigo: 'N', descripcion: entrada.descripcion, unidadMedida: 'reportes', tipoDato: 'entero', tipoVariable: null, dependenciaId: '7',consolidacion:null,dependencias:[],modoAcumulacion:null,
  }] });
  assert.equal(form.version, 2);
  assert.equal(form.hayCambios, false);
  assert.match(form.mensaje, /continúa inactivo/);
});
test('un conflicto conserva cambios sin fingir éxito; la carga fallida no permite guardar', async () => {
  const form = await variablesForm();
  responses.push({ status: 503, data: { detail: 'Falta SQL 006.' } }, { data: { indicadorId: '1', version: 0, variables: [] } }, { data: [] });
  await form.cargar();
  assert.match(form.error, /Falta SQL 006/);
  const count = requests.length;
  form.agregar(); await form.guardar();
  assert.equal(requests.length, count);
  responses.push({ data: { id: '1', campos: {}, activo: false } },
    { data: { indicadorId: '1', version: 1, variables: [entrada] } },
    { data: [{ id: '7', clave: 'PLAN', nombre: 'Planeación', activo: true }] });
  await form.cargar();
  form.variables[0].dependenciaId = '7';
  responses.push({ status: 409, data: { codigo: 'CONFIGURACION_DESACTUALIZADA', detail: 'Otra persona modificó las variables.' } });
  await form.guardar();
  assert.equal(form.variables[0].dependenciaId, '7');
  assert.equal(form.hayCambios, true);
  assert.equal(form.mensaje, '');
  assert.equal(form.guardando, false);
  assert.match(form.error, /Otra persona/);
});

const reglaMetodologia = { tipo: 'porcentaje_parte_total', numeradorId: '9007199254740993', denominadorId: '2', amarilloDesde: 75, verdeDesde: 90 };
const fichaMetodologia = { id: '1', activo: false, campos: { clave: 'SIIP.05.F35.004', nombre: 'Luminarias', unidad: '%', sentido: 'Ascendente', condicionAcumulacion: 'No acumulable', frecuencia: 'Mensual', algoritmo: 'N/D × 100', semaforizacion: '75/90' } };
const varsMetodologia = { indicadorId: '1', version: 1, variables: [entrada, { ...entrada, id: '2', codigo: 'D' }] };
const configMetodologia = { indicadorId: '1', version: 1, metodologias: [{ id: '8', version: 1, regla: reglaMetodologia,
  contexto: { versionVariables: 1, frecuencia: 'Mensual', variables: varsMetodologia.variables, ficha: { clave: fichaMetodologia.campos.clave, algoritmo: fichaMetodologia.campos.algoritmo, semaforizacion: fichaMetodologia.campos.semaforizacion } }, creadoEn: '2026-11-10T12:00:00Z', creadoPor: '1' }] };
async function metodologiaForm() {
  auth.initialized = true; auth.user = { ...usuario, rol: 'administrador', dependencia_id: null };
  await router.replace('/administrador/indicadores/1/metodologia');
  return (await renderComponent(MetodologiaIndicadorView)).state;
}
function cargarMetodologia() {
  const config = structuredClone(configMetodologia);
  config.metodologias[0].regla = Object.fromEntries(Object.entries(config.metodologias[0].regla).reverse());
  responses.push({ data: fichaMetodologia }, { data: varsMetodologia }, { data: config }, { data: [] });
}
test('metodología carga la versión guardada y la simulación usa la API sin persistir capturas', async () => {
  const form = await metodologiaForm(); cargarMetodologia(); await form.cargar();
  assert.equal(form.hayCambios, false); assert.equal(form.bloqueado, false);
  form.continuar();
  form.pruebas.numerador = '90'; form.pruebas.denominador = '100';
  responses.push({ data: { valor: '90.0000', semaforo: 'verde', motivo: null } });
  await form.simular();
  assert.equal(requests.at(-1).url, '/administracion/indicadores/1/metodologia/simular');
  assert.equal(requests.at(-1).method, 'post'); assert.equal(form.resultado.semaforo, 'verde');
  assert.equal(form.configuracion.version, 1);
});
test('metodología conserva parámetros en conflicto y solo confirma guardado después de la API', async () => {
  const form = await metodologiaForm(); cargarMetodologia(); await form.cargar();
  form.verde = '95';
  const consultas = requests.length;
  await form.guardar();
  assert.equal(requests.length, consultas);
  form.origenes.numerador.variableId = '';
  form.continuar();
  assert.equal(form.enSemaforo, false);
  form.origenes.numerador.variableId = entrada.id;
  form.continuar();
  assert.equal(form.enSemaforo, true);
  assert.equal(requests.length, consultas);
  responses.push({ status: 409, data: { detail: 'Otra persona guardó una metodología.' } });
  await form.guardar();
  assert.equal(form.verde, '95'); assert.equal(form.configuracion.version, 1); assert.equal(form.mensaje, '');
  assert.equal(form.hayCambios, true);
  const next = { ...configMetodologia, version: 2, metodologias: [{ ...configMetodologia.metodologias[0], id: '9', version: 2, regla: JSON.parse(JSON.stringify(form.regla)) }, ...configMetodologia.metodologias] };
  responses.push({ data: next }); await form.guardar();
  assert.match(form.mensaje, /Versión 2 guardada/); assert.match(form.mensaje, /inactivo/);
  assert.equal(form.configuracion.metodologias.length, 2); assert.equal(form.hayCambios, false);
  assert.equal(JSON.parse(requests.at(-1).data).versionVariables, 1);
  const solicitudesTrasGuardar = requests.length;
  await form.guardar();
  assert.equal(requests.length, solicitudesTrasGuardar);
  assert.match(form.mensaje, /configuración guardada/);
});
test('una recarga fallida impide guardar o simular con contexto viejo', async () => {
  const form = await metodologiaForm(); cargarMetodologia(); await form.cargar();
  responses.push({ data: fichaMetodologia }, { data: varsMetodologia }, { status: 503, data: { detail: 'Falta SQL 007.' } });
  responses.push({ data: [] });
  await form.cargar(); assert.equal(form.bloqueado, true);
  const count = requests.length;
  form.verde = '95'; form.pruebas.numerador = '90'; form.pruebas.denominador = '100';
  await form.guardar(); await form.simular(); assert.equal(requests.length, count);
});
test('la ruta de metodología conserva la exclusividad de Administrador', async () => {
  auth.initialized = true;
  for (const rol of ['captura', 'revision', 'consulta']) {
    auth.user = { ...usuario, rol, dependencia_id: rol === 'consulta' ? null : '7' };
    await router.replace('/administrador/indicadores/1/metodologia');
    assert.notEqual(router.currentRoute.value.name, 'AdministradorMetodologiaIndicador');
  }
});

test('cambiar cálculo y semáforo modifica la configuración que se simula y se guarda', async () => {
  const form = await metodologiaForm(); cargarMetodologia(); await form.cargar();
  form.tipoCalculo = 'variacion'; form.prepararOperandos();
  form.origenes.actual = { origen: 'periodica', variableId: entrada.id };
  form.origenes.anterior = { origen: 'historica', variableId: entrada.id, periodo: 'mismo_periodo_anio_anterior' };
  form.tipoSemaforo = 'bandas_descendentes'; form.amarillo = '10'; form.verde = '5';
  form.pruebas.actual = '120'; form.pruebas.anterior = '100';
  assert.equal(form.reglaValida, true); assert.equal(form.necesitaIntegracion, false);
  form.continuar();
  responses.push({ data: { valor: '20', semaforo: 'rojo', motivo: null } }); await form.simular();
  const simulated = JSON.parse(requests.at(-1).data);
  assert.equal(simulated.regla.calculo.tipo, 'variacion'); assert.equal(simulated.regla.calculo.numerador, undefined);
  assert.equal(simulated.regla.calculo.anterior.periodo, 'mismo_periodo_anio_anterior');
  assert.equal(simulated.regla.semaforo.sentido, 'descendente');
  const next = { ...configMetodologia, version: 2, metodologias: [{ ...configMetodologia.metodologias[0], version: 2, regla: simulated.regla }] };
  responses.push({ data: next }); await form.guardar();
  assert.deepEqual(JSON.parse(requests.at(-1).data).regla, simulated.regla);
  assert.equal(form.tipoCalculo, 'variacion'); assert.equal(form.tipoSemaforo, 'bandas_descendentes');
  assert.equal(form.hayCambios, false);
});

test('los selectores ofrecen siete cálculos y cinco variantes de semáforo sin una regla porcentual fija', async () => {
  const form = await metodologiaForm(); cargarMetodologia(); await form.cargar();
  const { html } = await renderComponent(MetodologiaIndicadorView, state => {
    state.indicador = form.indicador; state.variables = form.variables; state.versionVariables = 1;
    state.cargaCompleta = true; state.cargando = false; state.aplicar(form.configuracion);
    state.tipoCalculo = 'directo'; state.prepararOperandos(); state.origenes.variable = { origen: 'periodica', variableId: entrada.id };
    state.tipoSemaforo = 'porcentaje_meta'; state.meta = '1200';
  });
  assert.match(html, /Valor directo/); assert.match(html, /Suma de entradas/); assert.match(html, /Crecimiento real/);
  assert.match(html, /Bandas: valores bajos favorables/); assert.match(html, /Tendencia consecutiva o meta/);
  assert.match(html, /Meta en la misma unidad/); assert.doesNotMatch(html, /Regla de porcentaje|Explorar tipos de cálculo/);
});

const preparacionActivacion = { indicadorId: '1', activo: false, metodologiaId: '8', versionMetodologia: 1,
  frecuencia: 'Mensual', minimoInicio: '2026-12-01', puedeActivar: true, pendientes: [], historial: [] };
async function activacionForm() {
  auth.initialized = true; auth.user = { ...usuario, rol: 'administrador', dependencia_id: null };
  await router.replace('/administrador/indicadores/1/activacion');
  return (await renderComponent(ActivacionIndicadorView)).state;
}
const variablesActivacion = { indicadorId: '1', version: 1, variables: [
  { ...entrada, dependenciaId: '7', dependenciaNombre: 'Planeación', dependenciaActiva: true },
  { ...entrada, id: '2', codigo: 'D', dependenciaId: '7', dependenciaNombre: 'Planeación', dependenciaActiva: true },
] };
function cargarActivacion() { responses.push({ data: structuredClone(fichaMetodologia) }, { data: structuredClone(preparacionActivacion) }, { data: structuredClone(variablesActivacion) }); }
test('activación exige confirmación y solo muestra éxito después de la respuesta del servidor', async () => {
  const form = await activacionForm(); cargarActivacion(); await form.cargar();
  form.primerPeriodo = '2026-12-01'; const count = requests.length;
  await form.activar(); assert.equal(requests.length, count);
  form.confirmar = true;
  responses.push({ data: { ...preparacionActivacion, activo: true, puedeActivar: false } });
  await form.activar();
  assert.equal(requests.at(-1).url, '/administracion/indicadores/1/activacion');
  assert.deepEqual(JSON.parse(requests.at(-1).data), { metodologiaId: '8', primerPeriodo: '2026-12-01' });
  assert.equal(form.indicador.activo, true); assert.match(form.mensaje, /inicio el 2026-12-01/);
});
test('un conflicto de activación conserva la fecha y requiere nueva confirmación; recarga fallida bloquea', async () => {
  const form = await activacionForm(); cargarActivacion(); await form.cargar();
  form.primerPeriodo = '2026-12-01'; form.confirmar = true;
  responses.push({ status: 409, data: { detail: 'Cambió la metodología.' } }); await form.activar();
  assert.equal(form.primerPeriodo, '2026-12-01'); assert.equal(form.confirmar, false);
  assert.equal(form.preparacion.activo, false); assert.equal(form.mensaje, '');
  responses.push({ data: fichaMetodologia }, { status: 503, data: { detail: 'Falta SQL 008.' } }, { data: variablesActivacion }); await form.cargar();
  form.confirmar = true; const count = requests.length; await form.activar();
  assert.equal(requests.length, count); assert.equal(form.cargaCompleta, false);
});
test('los requisitos pendientes impiden activar desde el formulario y los otros perfiles no entran', async () => {
  const form = await activacionForm();
  responses.push({ data: fichaMetodologia }, { data: { ...preparacionActivacion, puedeActivar: false, pendientes: ['Falta responsable'] } }, { data: variablesActivacion });
  await form.cargar(); form.primerPeriodo = '2026-12-01'; form.confirmar = true;
  const count = requests.length; await form.activar(); assert.equal(requests.length, count);
  for (const rol of ['captura','revision','consulta']) {
    auth.user = { ...usuario, rol, dependencia_id: rol === 'consulta' ? null : '7' };
    await router.replace('/estadisticas');
    await router.replace('/administrador/indicadores/1/activacion');
    assert.notEqual(router.currentRoute.value.name, 'AdministradorActivacionIndicador');
  }
});

async function mostrarPreparacion(form) {
  return renderComponent(ActivacionIndicadorView, state => {
    state.indicador = form.indicador; state.preparacion = form.preparacion;
    state.configuracionVariables = form.configuracionVariables;
    state.cargando = false; state.cargaCompleta = form.cargaCompleta;
    state.error = form.error;
  });
}

test('preparación distingue ficha documental de variables/metodología y no inventa un inicio registrado', async () => {
  const form = await activacionForm();
  responses.push({ data: fichaMetodologia }, { data: { ...preparacionActivacion, metodologiaId: null, versionMetodologia: 0,
    puedeActivar: false, pendientes: ['Guarda primero una metodología de cálculo y semáforo.'] } },
  { data: { indicadorId: '1', version: 0, variables: [] } });
  await form.cargar();
  const { html } = await mostrarPreparacion(form);
  assert.match(html, /Preparación incompleta/);
  assert.match(html, /Sin variables registradas/);
  assert.match(html, /Sin metodología de cálculo y semáforo/);
  assert.match(html, /Por elegir al activar/);
  assert.match(html, /2026-12-01/);
  assert.equal(form.activacionVigente, null);
  assert.equal(form.primerPeriodo, '');
  assert.equal(form.puedeEnviar, false);
  assert.deepEqual(requests.map(r => [r.method, r.url]), [
    ['get', '/administracion/indicadores/1'], ['get', '/administracion/indicadores/1/activacion'],
    ['get', '/administracion/indicadores/1/variables'],
  ]);
});

test('preparación detalla cada responsable activo, sin asignar o inactivo y conserva los pendientes del servidor', async () => {
  const form = await activacionForm();
  const variables = [variablesActivacion.variables[0], { ...entrada, id: '2', codigo: 'D' },
    { ...entrada, id: '3', codigo: 'E', tipoDato: 'decimal', dependenciaId: '8', dependenciaNombre: '<Obras>', dependenciaActiva: false }];
  responses.push({ data: fichaMetodologia }, { data: { ...preparacionActivacion, puedeActivar: false, pendientes: ['PENDIENTE_DEL_SERVIDOR'] } },
    { data: { indicadorId: '1', version: 3, variables } });
  await form.cargar();
  assert.equal(form.asignadasActivas, 1); assert.equal(form.sinResponsable, 1); assert.equal(form.responsablesInactivos, 1);
  const { html } = await mostrarPreparacion(form);
  assert.match(html, /1 de 3 variables con responsable activo/);
  assert.match(html, /1 sin asignar/);
  assert.match(html, /1 con responsable inactivo/);
  assert.match(html, /Número decimal/);
  assert.match(html, /&lt;Obras&gt;/);
  assert.match(html, /PENDIENTE_DEL_SERVIDOR/);
  assert.match(html, /no sustituye la autorización de la ficha/);
  form.primerPeriodo = '2026-12-01'; form.confirmar = true;
  const count = requests.length; await form.activar(); assert.equal(requests.length, count);
});

test('un activo muestra inicio y metodología aplicados desde su historial, sin usar la última versión como sustituta', async () => {
  const form = await activacionForm();
  const historial = [{ id: '1', metodologiaId: '2', versionMetodologia: 2, primerPeriodo: '2026-12-01',
    creadoEn: '2026-11-17T12:00:00Z', creadoPor: '1', desactivadoEn: null, desactivadoPor: null }];
  responses.push({ data: { ...fichaMetodologia, activo: true } }, { data: { ...preparacionActivacion,
    activo: true, puedeActivar: false, versionMetodologia: 9, historial } }, { data: variablesActivacion });
  await form.cargar();
  const { html } = await mostrarPreparacion(form);
  assert.match(html, /Activación registrada/);
  assert.match(html, /Versión 9/);
  assert.match(html, /Registrado: 2026-12-01 · metodología versión 2/);
  assert.doesNotMatch(html, /<form/);
  form.preparacion.historial = [];
  assert.equal(form.estadoPreparacion, 'Activación por revisar');
  assert.equal(form.activacionVigente, null);
  form.preparacion.historial = [historial[0], { ...historial[0], id: '2' }];
  assert.equal(form.activacionVigente, null);
});

test('una recarga parcial o de otro indicador borra el panel previo y bloquea activación hasta comprobar de nuevo', async () => {
  const form = await activacionForm(); cargarActivacion(); await form.cargar();
  form.primerPeriodo = '2026-12-01'; form.confirmar = true;
  responses.push({ data: fichaMetodologia }, { data: preparacionActivacion }, { status: 503, data: { detail: 'Variables no disponibles.' } });
  await form.cargar();
  assert.equal(form.indicador, null); assert.equal(form.preparacion, null); assert.equal(form.configuracionVariables, null);
  assert.equal(form.cargaCompleta, false); assert.equal(form.primerPeriodo, ''); assert.equal(form.confirmar, false);
  assert.equal(form.puedeEnviar, false); assert.match(form.error, /Variables no disponibles/);
  responses.push({ data: fichaMetodologia }, { data: preparacionActivacion }, { data: { ...variablesActivacion, indicadorId: '2' } });
  await form.cargar();
  assert.equal(form.cargaCompleta, false); assert.match(form.error, /Cambió el indicador/);
  cargarActivacion(); await form.cargar();
  assert.equal(form.cargaCompleta, true); assert.equal(form.error, '');
  assert.equal(form.estadoPreparacion, 'Puede elegir el periodo inicial');
  assert.equal(form.primerPeriodo, ''); assert.equal(form.puedeEnviar, false);
});

test('respuestas atrasadas no mezclan fichas al cambiar de indicador o de cuenta', async () => {
  const form = await activacionForm(), pending = [];
  api.defaults.adapter = config => new Promise(resolve => pending.push(data => resolve({ status: 200, data, config, headers: {} })));
  const first = form.cargar(); await setImmediate();
  await router.replace('/administrador/indicadores/2/activacion');
  const second = form.cargar(); await setImmediate();
  assert.equal(pending.length, 6);
  pending[3]({ ...fichaMetodologia, id: '2' }); pending[4]({ ...preparacionActivacion, indicadorId: '2' }); pending[5]({ ...variablesActivacion, indicadorId: '2' }); await second;
  pending[0](fichaMetodologia); pending[1](preparacionActivacion); pending[2](variablesActivacion); await first;
  assert.equal(form.indicador.id, '2'); assert.equal(form.preparacion.indicadorId, '2');
  const third = form.cargar(); await setImmediate();
  auth.user = null; await form.cargar();
  pending[6]({ ...fichaMetodologia, id: '2' }); pending[7]({ ...preparacionActivacion, indicadorId: '2' }); pending[8]({ ...variablesActivacion, indicadorId: '2' }); await third;
  assert.equal(form.indicador, null); assert.equal(form.preparacion, null); assert.equal(form.puedeEnviar, false);
});

test('el panel no consulta ni escribe desde otros perfiles aunque se instancie directamente', async () => {
  for (const rol of ['captura', 'revision', 'consulta']) {
    auth.user = { ...usuario, rol, dependencia_id: rol === 'consulta' ? null : '7' };
    const { state, html } = await renderComponent(ActivacionIndicadorView);
    await state.cargar(); await state.activar();
    assert.match(html, /solo para Administración/);
    assert.equal(state.cargaCompleta, false);
  }
  assert.equal(requests.length, 0);
});

test('el catálogo ofrece preparación para activos e inactivos sin cargar sus requisitos en lote', async () => {
  auth.user = { ...usuario, rol: 'administrador', dependencia_id: null };
  const { adminState } = await vite.ssrLoadModule('/src/modules/admin/data/admin.store.ts');
  adminState.indicadores = [fichaMetodologia, { ...fichaMetodologia, id: '2', activo: true }];
  adminState.cargando = false; adminState.error = '';
  try {
    const { html } = await renderComponent(AdminIndicadoresView);
    assert.match(html, /indicadores\/1\/activacion/);
    assert.match(html, /indicadores\/2\/activacion/);
    assert.equal((html.match(/>Ver preparación<\/a>/g) ?? []).length, 2);
    const consolidacion = await renderComponent(AdminIndicadoresView, undefined, { vista: 'consolidacion' });
    assert.match(consolidacion.html, /<h2\b[^>]*>Variables consolidadas<\/h2>/);
    assert.match(consolidacion.html, /indicadores\/1\/variables\?desde=consolidacion/);
    assert.match(consolidacion.html, /Consultar consolidación/);
    const activacion = await renderComponent(AdminIndicadoresView, undefined, { vista: 'activacion' });
    assert.match(activacion.html, /<h2\b[^>]*>Preparación y activación<\/h2>/);
    assert.match(activacion.html, /indicadores\/1\/activacion\?desde=activacion/);
    assert.match(activacion.html, /Ver activación/);
    assert.equal(requests.length, 0);
  } finally { adminState.indicadores = []; }
});

const grupoNuevo = { id: '90', codigo: '09', nombre: 'Agrupación nueva', activo: true };
const familiaNueva = { id: '91', codigo: 'F55', nombre: 'Familia nueva', activo: true, agrupacion_id: '90', agrupacion_nombre: '09. Agrupación nueva' };
async function fichaNueva() {
  auth.initialized = true; auth.user = { ...usuario, rol: 'administrador', dependencia_id: null };
  await router.replace('/administrador/indicadores/nuevo');
  return (await renderComponent(NuevoIndicadorView)).state;
}
function responderClasificaciones() {
  responses.push({ data: [grupoNuevo, { ...grupoNuevo, id: '92', codigo: '10', activo: false }] },
    { data: [familiaNueva, { ...familiaNueva, id: '93', codigo: 'F56', activo: false },
      { ...familiaNueva, id: '94', codigo: 'F57', agrupacion_id: '92' }] });
}

test('el alta usa familias nuevas de la API, filtra inactivas y guarda con el nombre vigente', async () => {
  const form = await fichaNueva(); responderClasificaciones(); await form.cargarClasificaciones();
  assert.deepEqual(requests.map(r => r.url), ['/administracion/agrupaciones', '/administracion/familias']);
  assert.deepEqual(form.agrupacionesDisponibles, ['09. Agrupación nueva']);
  for (const campo of form.camposRequeridos) form.formulario[campo.clave] = 'Dato documental';
  Object.assign(form.formulario, { clave: 'SIIP.09.F55.001', agrupacion: '09. Agrupación nueva', familia: 'F55. Familia nueva' });
  assert.deepEqual(form.familiasDisponibles, ['F55. Familia nueva']);
  const creada = { id: '92', campos: { ...form.formulario, consecutivo: '197' }, activo: false };
  responses.push({ status: 201, data: creada }); await form.guardar();
  assert.equal(requests.at(-1).url, '/administracion/indicadores');
  const body = JSON.parse(requests.at(-1).data);
  assert.equal(body.familia, 'F55. Familia nueva'); assert.equal(body.agrupacion, '09. Agrupación nueva');
  assert.equal(body.consecutivo, undefined); assert.match(form.mensaje, /Estado: inactivo/);
  assert.equal(router.currentRoute.value.query.ver, creada.id);
});

test('una carga fallida bloquea guardar y el reintento conserva los demás campos de la ficha', async () => {
  const form = await fichaNueva(); form.formulario.nombre = 'Ficha sin perder';
  responses.push({ status: 503, data: { detail: 'Catálogo no disponible.' } }, { data: [] });
  await form.cargarClasificaciones(); const count = requests.length; await form.guardar();
  assert.equal(requests.length, count); assert.equal(form.clasificacionesCargadas, false);
  assert.match(form.errorClasificaciones, /Catálogo no disponible/);
  responderClasificaciones(); await form.cargarClasificaciones();
  assert.equal(form.formulario.nombre, 'Ficha sin perder'); assert.equal(form.errorClasificaciones, '');
  Object.assign(form.formulario, { agrupacion: '09. Agrupación nueva', familia: 'F55. Familia nueva' });
  responses.push({ data: [{ ...grupoNuevo, nombre: 'Nombre actualizado' }] }, { data: [familiaNueva] });
  await form.cargarClasificaciones();
  assert.equal(form.formulario.agrupacion, ''); assert.equal(form.formulario.familia, '');
  assert.deepEqual(form.agrupacionesDisponibles, ['09. Nombre actualizado']);
  assert.equal(form.formulario.nombre, 'Ficha sin perder');
});

test('consultar una ficha conserva la clasificación guardada aunque ya no esté activa', async () => {
  auth.initialized = true; auth.user = { ...usuario, rol: 'administrador', dependencia_id: null };
  await router.replace('/administrador/indicadores/nuevo?ver=22');
  const { state, html } = await renderComponent(NuevoIndicadorView, form => {
    Object.assign(form.formulario, { agrupacion: '09. Nombre anterior', familia: 'F55. Familia inactiva' });
  });
  assert.deepEqual(state.opcionesCampo({ clave: 'agrupacion' }), ['09. Nombre anterior']);
  assert.match(html, /F55\. Familia inactiva/); assert.match(html, /09\. Nombre anterior/);
  assert.equal(requests.length, 0);
});

async function fichaEdicion(activo = false) {
  const form = await fichaNueva();
  const campos = Object.fromEntries(form.todosLosCampos.map(c => [c.clave, 'Dato documental']));
  const base = form.catalogoBase[0];
  Object.assign(campos, { clave: base.clave, agrupacion: base.agrupacion, familia: base.familia, consecutivo: '147' });
  const grupo = { id: '1', codigo: campos.agrupacion.split('.')[0], nombre: campos.agrupacion.split('. ').slice(1).join('. '), activo: true };
  const familia = { id: '2', codigo: campos.familia.split('.')[0], nombre: campos.familia.split('. ').slice(1).join('. '), agrupacion_id: '1', activo: true };
  await router.replace('/administrador/indicadores/nuevo?ver=22');
  const state = (await renderComponent(NuevoIndicadorView)).state;
  const ficha = { id: '22', activo, campos, creadoEn: '2026-11-30', actualizadoEn: '2026-11-30' };
  responses.push({ data: ficha }, { data: [grupo] }, { data: [familia] });
  await state.cargarFicha();
  return { form: state, ficha, grupo, familia };
}

test('editar una ficha base inactiva envía PATCH sin consecutivo y conserva cambios ante conflicto', async () => {
  const { form, ficha } = await fichaEdicion();
  assert.equal(form.edicionDisponible, true); assert.equal(form.bloqueado, false);
  const { html } = await renderComponent(NuevoIndicadorView, state => {
    state.ficha = ficha; state.cargaCompleta = true; state.clasificacionesCargadas = true;
    state.agrupaciones = form.agrupaciones; state.familias = form.familias;
    Object.assign(state.formulario, ficha.campos);
  });
  assert.match(html, /Guardar cambios/);
  assert.doesNotMatch(html.match(/<textarea[^>]*name="nombre"[^>]*>/)[0], /disabled/);
  form.formulario.nombre = 'Nombre corregido';
  responses.push({ status: 409, data: { detail: 'La ficha cambió. Revisa la configuración.' } });
  await form.guardar();
  assert.equal(requests.at(-1).method, 'patch');
  assert.equal(requests.at(-1).url, '/administracion/indicadores/22');
  assert.equal(JSON.parse(requests.at(-1).data).consecutivo, undefined);
  assert.equal(form.formulario.nombre, 'Nombre corregido'); assert.match(form.error, /La ficha cambió/);
  const actualizada = { ...ficha, campos: { ...ficha.campos, nombre: 'Nombre corregido' } };
  responses.push({ data: actualizada }); await form.guardar();
  assert.match(form.mensaje, /Cambios.*guardados/); assert.equal(form.ficha.campos.nombre, 'Nombre corregido');
  form.formulario.clave = form.catalogoBase[1].clave;
  const count = requests.length; await form.guardar();
  assert.equal(requests.length, count); assert.match(form.error, /clave ya existe/);
});

test('ficha activa o carga fallida no habilitan guardar ni alteran la clasificación histórica', async () => {
  const { form, ficha } = await fichaEdicion(true);
  const { html } = await renderComponent(NuevoIndicadorView, state => {
    state.ficha = ficha; state.cargaCompleta = true; Object.assign(state.formulario, ficha.campos);
  });
  assert.doesNotMatch(html, /Guardar cambios/); assert.match(html, /está en solo lectura/);
  const count = requests.length; await form.guardar();
  assert.equal(form.bloqueado, true); assert.equal(requests.length, count);
  responses.push({ status: 404, data: { detail: 'No existe la ficha.' } });
  await form.cargarFicha(); await form.guardar();
  assert.equal(form.cargaCompleta, false); assert.equal(form.ficha, null);
  assert.match(form.error, /No existe/); assert.equal(requests.length, count + 1);
});

test('editar clasificación valida la pertenencia de familia y usa el catálogo vigente de la API', async () => {
  const { form } = await fichaEdicion();
  form.agrupaciones.push(grupoNuevo); form.familias.push(familiaNueva);
  form.formulario.agrupacion = '09. Agrupación nueva';
  assert.deepEqual(form.familiasDisponibles, ['F55. Familia nueva']);
  assert.equal(form.validarFormulario(), false); assert.match(form.error, /pertenezca a la agrupación/);
  form.formulario.familia = 'F55. Familia nueva'; assert.equal(form.validarFormulario(), true);
});

test('el simulador envía solo los operandos del tipo seleccionado y no guarda ni colorea', async () => {
  auth.initialized = true; auth.user = { ...usuario, rol: 'administrador', dependencia_id: null };
  const { state: form, html } = await renderComponent(SimuladorCalculo);
  assert.match(html, /Variación entre dos valores/); assert.match(html, /no guarda la metodología/);
  form.tipo = 'variacion'; Object.assign(form.datos, { actual: '120.5', anterior: '100', factor: '100' });
  responses.push({ data: { valor: '20.5', motivo: null } }); await form.simular();
  assert.deepEqual(JSON.parse(requests.at(-1).data), { tipo: 'variacion', actual: '120.5', anterior: '100', factor: '100' });
  assert.equal(requests.at(-1).url, '/administracion/indicadores/calculos/simular');
  assert.deepEqual(form.resultado, { valor: '20.5', motivo: null });
  form.tipo = 'crecimiento_real';
  Object.assign(form.datos, { actual: '121', anterior: '100', inflacionPorcentual: '10' });
  responses.push({ data: { valor: '10', motivo: null } }); await form.simular();
  assert.deepEqual(JSON.parse(requests.at(-1).data), { tipo: 'crecimiento_real', actual: '121', anterior: '100', inflacionPorcentual: '10' });
  form.datos.actual = '1,000'; const count = requests.length; await form.simular();
  assert.equal(requests.length, count); assert.match(form.error, /punto decimal/);
  auth.user = { ...usuario, rol: 'consulta' }; await form.simular(); assert.equal(requests.length, count);
});

test('editar un usuario no envía contraseña, conserva el modal ante conflicto y permite desactivarlo', async () => {
  const form = await adminForm(); const user = { ...usuario, rol: 'consulta', dependencia_id: null, activo: true, dependencia_nombre: null };
  form.users = [user]; form.editarUsuario(user); form.userForm.nombre = 'Nombre editado';
  responses.push({ status: 409, data: { detail: 'Correo ocupado.' } }); await form.guardarUsuario();
  assert.equal(form.modalAbierto, true); assert.equal(form.userForm.nombre, 'Nombre editado'); assert.match(form.userError, /Correo ocupado/);
  responses.push({ data: { ...user, nombre: 'Nombre editado' } }); await form.guardarUsuario();
  assert.equal('password' in JSON.parse(requests.at(-1).data), false); assert.equal(requests.at(-1).method, 'patch');
  assert.equal(form.modalAbierto, false); form.abrirEstado(form.users[0]);
  responses.push({ data: { ...form.users[0], activo: false } }); await form.confirmarEstado({ activo: false });
  assert.equal(form.users[0].activo, false); assert.equal(form.usuarioEstado, null);
  form.editarUsuario({ ...user, rol: 'administrador' }); assert.equal(form.modalAbierto, false);
});

test('editar y cambiar estado de dependencias confirma solo después del servidor', async () => {
  const { state: form } = await renderComponent(AdminDependenciasView);
  const dependency = { id: '7', clave: 'PLAN', nombre: 'Planeación', activo: true };
  responses.push({ data: [dependency] }); await form.loadDependencies(); form.abrirEditar(dependency);
  form.editForm.nombre = 'Planeación actualizada';
  responses.push({ status: 409, data: { detail: 'Clave ocupada.' } }); await form.guardarEdicion();
  assert.equal(form.modalEditarAbierto, true); assert.equal(form.dependencies[0].nombre, 'Planeación');
  responses.push({ data: { ...dependency, nombre: form.editForm.nombre } }); await form.guardarEdicion();
  assert.equal(form.modalEditarAbierto, false); assert.equal(form.dependencies[0].nombre, 'Planeación actualizada');
  form.abrirEstado(form.dependencies[0]); responses.push({ data: { ...form.dependencies[0], activo: false } });
  await form.confirmarEstado({ activo: false }); assert.equal(form.dependencies[0].activo, false);
});

test('crear y editar una familia recarga el catálogo, y un conflicto conserva el formulario', async () => {
  const { state: form } = await renderComponent(ClasificacionesGestion, undefined, { tipo: 'familias' });
  form.abrirCrear(); Object.assign(form.form, { codigo: 'F55', nombre: 'Familia nueva', agrupacion_id: '90' });
  responses.push({ status: 409, data: { detail: 'Clave duplicada.' } }); await form.guardar();
  assert.equal(form.creando, true); assert.equal(form.form.nombre, 'Familia nueva'); assert.equal(form.registros.length, 0);
  responses.push({ status: 201, data: familiaNueva }, { data: [familiaNueva] }, { data: [grupoNuevo] });
  await form.guardar(); assert.equal(form.creando, false); assert.equal(form.registros[0].id, '91');
  form.abrirEditar(familiaNueva); form.form.nombre = 'Familia editada';
  const editada = { ...familiaNueva, nombre: 'Familia editada' };
  responses.push({ data: editada }, { data: [editada] }, { data: [grupoNuevo] }); await form.guardar();
  assert.equal(form.registros[0].nombre, 'Familia editada'); assert.equal(form.editar, null);
});

test('restablecimiento exige 15–1024 caracteres y muestra los mismos límites en ambos campos', async () => {
  auth.initialized = true; await router.replace('/restablecer-contrasena');
  const { state, html } = await renderComponent(RestablecerView, form => { form.estadoEnlace = 'valido'; });
  for (const [length, valid] of [[12, false], [14, false], [15, true], [129, true], [1024, true], [1025, false]]) {
    state.password = 'a'.repeat(length); state.confirmarPassword = state.password;
    assert.equal(state.passwordValida, valid); assert.equal(state.puedeGuardar, valid);
  }
  assert.equal((html.match(/minlength="15" maxlength="1024"/g) ?? []).length, 2);
  assert.equal(requests.length, 0);
});
