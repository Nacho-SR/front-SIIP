
<script setup lang="ts">
import { ref } from 'vue';
import axios from 'axios';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../../store/auth.store';

const router = useRouter();
const authStore = useAuthStore();

const email = ref('');
const password = ref('');
const errorMsg = ref('');
const cargando = ref(false);
const mostrarPassword = ref(false);

const handleLogin = async () => {
  if (cargando.value) return;

  errorMsg.value = '';
  cargando.value = true;

  try {
    await authStore.login(email.value, password.value);
    password.value = '';
    await router.replace({ name: 'Estadisticas' });
  } catch (error) {
    errorMsg.value = axios.isAxiosError(error)
      ? error.response?.data?.detail || 'No se pudo conectar con el servidor. Intenta de nuevo.'
      : 'Ocurrió un error al intentar acceder.';
  } finally {
    cargando.value = false;
  }
};
</script>

<template>
  <div class="login-page">
    <!-- PANEL INSTITUCIONAL -->
    <section class="login-hero">
      <div class="hero-brand">
        <div class="hero-seal">S</div>

        <div>
          <strong>SIIP · SALAMANCA</strong>
          <span>Sistema institucional</span>
        </div>
      </div>

      <div class="hero-content">
        <span class="hero-eyebrow">
          INTELIGENCIA PARA LA PLANEACIÓN
        </span>

        <h1 class="hero-system-name">
          Sistema Integrado de Indicadores de Planeación
        </h1>

        <h2 class="hero-slogan">
          Los datos construyen
          <em>mejores decisiones.</em>
        </h2>

        <p>
          Plataforma municipal para consultar,
          capturar, revisar y dar seguimiento
          a los indicadores estratégicos de Salamanca.
        </p>

        <!-- DETALLE TRICOLOR -->
        <div class="hero-divider">
          <span></span>
          <span></span>
          <span></span>
        </div>

        <div class="hero-features">
          <div>
            <span class="feature-dot"></span>
            Información institucional
          </div>

          <div>
            <span class="feature-dot"></span>
            Seguimiento municipal
          </div>

          <div>
            <span class="feature-dot"></span>
            Planeación basada en datos
          </div>
        </div>
      </div>

      <footer class="hero-footer">
        <span>Salamanca, Guanajuato</span>
        <span>Prototipo demostrativo · 2026</span>
      </footer>
    </section>

    <!-- FORMULARIO -->
    <main class="login-form-area">
      <div class="login-form-container">
        <div class="login-intro">
          <span class="form-eyebrow">
            BIENVENIDO AL SISTEMA
          </span>

          <h2>Iniciar sesión</h2>

          <p>
            Accede al Sistema Integrado de
            Indicadores de Planeación.
          </p>
        </div>

        <form
          class="login-form"
          @submit.prevent="handleLogin"
        >
          <div class="form-group">
            <label for="email">
              Correo electrónico
            </label>

            <input
              id="email"
              v-model.trim="email"
              type="email"
              autocomplete="username"
              maxlength="255"
              placeholder="usuario@salamanca.gob.mx"
              required
            />
          </div>

          <div class="form-group">
            <label for="password">
              Contraseña
            </label>

            <div class="password-wrapper">
              <input
                id="password"
                v-model="password"
                :type="
                  mostrarPassword ? 'text' : 'password'
                "
                autocomplete="current-password"
                maxlength="1024"
                placeholder="Ingresa tu contraseña"
                required
              />

              <button
                type="button"
                class="password-toggle"
                :aria-label="
                  mostrarPassword
                    ? 'Ocultar contraseña'
                    : 'Mostrar contraseña'
                "
                :aria-pressed="mostrarPassword"
                aria-controls="password"
                @click="
                  mostrarPassword = !mostrarPassword
                "
              >
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
                  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                  <path v-if="mostrarPassword" d="m3 3 18 18" />
                </svg>
              </button>
            </div>
          </div>

          <div class="forgot-password">
            <RouterLink
              :to="{ name: 'RecuperarContrasena' }"
              class="forgot-password-link"
            >
              ¿Olvidaste tu contraseña?
            </RouterLink>
          </div>

          <p
            v-if="errorMsg"
            class="form-error"
            role="alert"
          >
            {{ errorMsg }}
          </p>

          <button
            type="submit"
            class="login-button"
            :disabled="cargando"
          >
            <span>
              {{
                cargando
                  ? 'Ingresando...'
                  : 'Entrar al sistema'
              }}
            </span>

            <span class="button-arrow" aria-hidden="true">
              →
            </span>
          </button>

          <p class="demo-note">
            Acceso con cuenta registrada.
            Las funciones operativas están en vista previa.
          </p>
        </form>

        <div class="login-bottom">
          <span class="bottom-line"></span>

          <p>
            SIIP Salamanca
            <span>· Plataforma institucional</span>
          </p>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.login-page {
  --wine: #70273b;
  --deep: #431c2a;
  --gold: #c69a4b;
  --blue: #245a81;
  --blue-dark: #183e5a;
  --blue-light: #eaf3f9;
  --ink: #272b32;
  --muted: var(--siip-muted);

  min-height: 100vh;
  min-height: 100dvh;
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  background: #f7f5f1;
  color: var(--ink);
}

/* ========================================
   PANEL INSTITUCIONAL
   ======================================== */

.login-hero {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 48px;
  min-height: 100vh;
  min-height: 100dvh;
  overflow: hidden;
  padding: clamp(32px, 6vw, 96px);
  color: white;

  background:
    radial-gradient(
      circle at 88% 18%,
      rgba(36, 90, 129, .38),
      transparent 34%
    ),
    linear-gradient(
      145deg,
      #351825 0%,
      #602337 56%,
      #70273b 100%
    );
}

/* Círculos decorativos */

.login-hero::before {
  content: '';
  position: absolute;
  z-index: -1;

  width: 540px;
  height: 540px;
  right: -240px;
  bottom: -250px;

  border: 1px solid rgba(184, 210, 228, .32);
  border-radius: 50%;

  box-shadow:
    0 0 0 85px rgba(36, 90, 129, .12),
    0 0 0 170px rgba(255, 255, 255, .025);

  pointer-events: none;
}

.login-hero::after {
  content: '';
  position: absolute;
  z-index: -1;

  width: 350px;
  height: 350px;
  left: -250px;
  top: 20%;

  border: 1px solid rgba(198, 154, 75, .28);
  border-radius: 50%;

  pointer-events: none;
}

/* Identidad */

.hero-brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.hero-seal {
  display: grid;
  place-items: center;
  width: 50px;
  height: 50px;
  flex-shrink: 0;

  border: 2px solid var(--gold);
  border-radius: 13px;

  background:
    linear-gradient(
      145deg,
      var(--blue),
      var(--blue-dark)
    );

  color: #f5d59a;
  font-family: Georgia, serif;
  font-size: 26px;

  box-shadow:
    0 5px 20px rgba(0, 0, 0, .16),
    0 0 0 4px rgba(36, 90, 129, .17);
}

.hero-brand strong {
  display: block;
  color: white;
  font-size: 14px;
  letter-spacing: .07em;
}

.hero-brand span {
  display: block;
  margin-top: 3px;
  color: #e5c6ce;
  font-size: 13px;
}

/* Mensaje principal */

.hero-system-name {
  max-width: 630px;
  margin: 17px 0 0;
  color: #ffffff;
  font-family: Georgia, serif;
  font-size: clamp(34px, 4vw, 58px);
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: -.03em;
  text-wrap: balance;
}

.hero-content {
  position: relative;
  max-width: 620px;
}

.hero-eyebrow {
  color: #edcb89;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: .16em;
}

.hero-slogan {
  margin: 18px 0 25px;
  font-family: Georgia, serif;
  font-size: clamp(24px, 2.6vw, 36px);
  font-weight: 500;
  line-height: 1.22;
  letter-spacing: -.04em;
}

.hero-slogan em {
  display: block;
  color: #edcb89;
  font-style: normal;
}

.hero-content > p {
  max-width: 450px;
  color: #f0dce1;
  font-size: 16px;
  line-height: 1.85;
}

/* Línea institucional tricolor */

.hero-divider {
  display: flex;
  gap: 0;
  width: 100px;
  height: 4px;
  margin: 34px 0;
  overflow: hidden;
  border-radius: 20px;
}

.hero-divider span:first-child {
  width: 35%;
  background: var(--gold);
}

.hero-divider span:nth-child(2) {
  width: 35%;
  background: var(--blue);
}

.hero-divider span:last-child {
  width: 30%;
  background: #f4e7ec;
}

/* Características */

.hero-features {
  display: grid;
  gap: 12px;
}

.hero-features > div {
  display: flex;
  align-items: center;
  gap: 12px;
  color: #ead5dc;
  font-size: 13px;
}

.feature-dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;

  background: var(--gold);
  border-radius: 50%;
}

.hero-features > div:nth-child(2) .feature-dot {
  background: #69a6ce;
}

.hero-footer {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  color: #debfc8;
  font-size: 13px;
}

/* ========================================
   ÁREA DEL FORMULARIO
   ======================================== */

.login-form-area {
  position: relative;
  display: grid;
  place-items: center;
  padding: 32px;

  background:
    radial-gradient(
      circle at 100% 0%,
      rgba(36, 90, 129, .07),
      transparent 40%
    ),
    #f7f5f1;
}

.login-form-container {
  width: min(410px, 100%);
}

.login-intro {
  margin-bottom: 34px;
}

.form-eyebrow {
  color: var(--blue);
  font-size: 13px;
  font-weight: 800;
  letter-spacing: .15em;
}

.login-intro h2 {
  margin: 12px 0;
  color: var(--deep);
  font-family: Georgia, serif;
  font-size: 38px;
  font-weight: 500;
  letter-spacing: -.035em;
}

.login-intro p {
  color: var(--muted);
  font-size: 14px;
  line-height: 1.8;
}

/* Campos */

.login-form {
  display: grid;
  gap: 16px;
}

.form-group {
  display: grid;
  gap: 8px;
}

.form-group label {
  color: #47434a;
  font-size: 13px;
  font-weight: 750;
}

.form-group input {
  width: 100%;
  height: 49px;
}

.password-wrapper {
  position: relative;
}
.password-wrapper input { padding-right: 56px; }

.password-toggle {
  position: absolute;
  top: 2px;
  bottom: 2px;
  right: 4px;
  width: 44px;
  border: 0;
  background: transparent;
  box-shadow: none;
}

.password-toggle:hover:not(:disabled) {
  background: transparent;
  transform: none;
}

.form-error {
  margin: 0;
  color: #ad3d50;
  font-size: 13px;
}

/* Acción principal */

.login-button {
  display: flex;
  align-items: center;
  justify-content: space-between;

  width: 100%;
}

.login-button > span {
  color: #fff;
}

.login-button:disabled {
  opacity: .65;
}

.button-arrow {
  font-size: 19px;
  transition: transform .2s;
}

.login-button:hover:not(:disabled) .button-arrow {
  transform: translateX(3px);
}

.demo-note {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.7;
}

/* Pie del formulario */

.login-bottom {
  margin-top: 60px;
}

.bottom-line {
  display: block;
  width: 100%;
  height: 2px;

  background:
    linear-gradient(
      to right,
      var(--wine) 0 38%,
      var(--gold) 38% 65%,
      var(--blue) 65% 100%
    );
}

.login-bottom p {
  margin-top: 18px;
  color: var(--wine);
  font-size: 13px;
  font-weight: 800;
}

.login-bottom p span {
  color: var(--muted);
  font-weight: 400;
}

/* ========================================
   RESPONSIVE
   ======================================== */

@media (max-width: 900px) {
  .login-page {
    grid-template-columns: 1fr;
  }

  .login-hero {
    min-height: 350px;
    padding: 32px;
    gap: 32px;
  }

  .hero-system-name {
    font-size: clamp(32px, 5vw, 46px);
  }

  .hero-slogan {
    font-size: clamp(23px, 3.5vw, 31px);
  }

  .hero-features,
  .hero-divider {
    display: none;
  }

  .login-form-area {
    padding: 48px 24px;
  }

  .login-bottom {
    margin-top: 35px;
  }
}

@media (max-width: 480px) {
  .login-hero {
    min-height: 290px;
    padding: 24px;
  }

  .hero-system-name {
    font-size: clamp(30px, 8vw, 38px);
  }

  .hero-slogan {
    font-size: 23px;
    margin: 14px 0;
  }

  .hero-content > p {
    font-size: 13px;
  }

  .hero-footer {
    font-size: 13px;
  }

  .login-intro h2 {
    font-size: 32px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .login-button,
  .button-arrow,
  .form-group input {
    transition: none;
  }
}

/* ==========================================
   RECUPERACIÓN DE CONTRASEÑA
   ========================================== */

.forgot-password {
  display: flex;
  justify-content: flex-end;
  margin: 9px 0 18px;
}

.forgot-password-link {
  color: #245a81;
  font-size: 13px;
  font-weight: 750;
  text-decoration: none;
  transition: color 0.2s ease;
}

.forgot-password-link:hover {
  color: #70273b;
  text-decoration: underline;
}

.forgot-password-link:focus-visible {
  outline: 2px solid var(--siip-focus);
  outline-offset: 4px;
  border-radius: 3px;
}

</style>
