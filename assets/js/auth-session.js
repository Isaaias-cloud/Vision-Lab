/**
 * Sesión de navegador en memoria. No usa localStorage/sessionStorage para tokens.
 * La autenticación puede generar auditoría normal en el backend: requiere cuenta autorizada.
 */

export class AuthSession {
  constructor({
    api,
    log = { add() {} },
    schedule = (fn, ms) => setTimeout(fn, ms),
    cancelSchedule = (id) => clearTimeout(id),
    refreshLeadMs = 30000,
    onExpired = () => {},
  } = {}) {
    this.api = api;
    this.log = log;
    this.tokens = null;
    this.profile = null;
    this.listeners = new Set();
    this.refreshing = null;
    this.schedule = schedule;
    this.cancelSchedule = cancelSchedule;
    this.refreshLeadMs = Math.max(0, Number(refreshLeadMs) || 0);
    this.refreshTimer = null;
    this.generation = 0;
    this.onExpired = onExpired;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _emit(type) {
    for (const listener of this.listeners) listener({ type, authenticated: this.isAuthenticated() });
  }

  isAuthenticated() {
    return Boolean(this.tokens?.access_token);
  }

  getAccessToken() {
    return this.tokens?.access_token ?? null;
  }

  getRefreshToken() {
    return this.tokens?.refresh_token ?? null;
  }

  getRoles() {
    return Array.isArray(this.profile?.roles) ? this.profile.roles : [];
  }

  setTokens(tokens) {
    if (!tokens?.access_token || typeof tokens.access_token !== 'string') {
      throw new Error('La API devolvió una sesión incompleta.');
    }
    this.tokens = {
      access_token: tokens.access_token,
      refresh_token: typeof tokens.refresh_token === 'string' ? tokens.refresh_token : null,
      token_type: tokens.token_type ?? 'bearer',
      expires_in: Number(tokens.expires_in) || 0,
      issuedAt: Date.now(),
    };
    this.scheduleRefresh();
    this._emit('tokens');
  }

  clearRefreshTimer() {
    if (this.refreshTimer !== null) {
      this.cancelSchedule(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  scheduleRefresh() {
    this.clearRefreshTimer();
    const expiresInMs = (this.tokens?.expires_in ?? 0) * 1000;
    if (!this.getRefreshToken() || !Number.isFinite(expiresInMs) || expiresInMs <= 0) return;
    const delay = Math.max(1000, expiresInMs - this.refreshLeadMs);
    this.refreshTimer = this.schedule(async () => {
      this.refreshTimer = null;
      try {
        await this.refresh();
      } catch (error) {
        this.log.add('warn', 'No se pudo renovar la sesión; acceso remoto revocado');
        this.clear();
        this.onExpired(error);
      }
    }, delay);
  }

  async login(email, password) {
    const tokens = await this.api.login(email, password);
    this.setTokens(tokens);
    this.profile = await this.api.me();
    this.log.add('info', 'Sesión remota iniciada (tokens en memoria)');
    this._emit('login');
    return this.profile;
  }

  /** Renovación sin solicitudes concurrentes. */
  async refresh() {
    if (this.refreshing) return this.refreshing;
    const refreshToken = this.getRefreshToken();
    if (!refreshToken) throw new Error('No hay refresh token disponible.');
    const generation = this.generation;
    this.refreshing = (async () => {
      const tokens = await this.api.refresh(refreshToken);
      if (generation !== this.generation || this.getRefreshToken() !== refreshToken) return null;
      this.setTokens(tokens);
      this.log.add('info', 'Sesión renovada');
      return tokens;
    })();
    try {
      return await this.refreshing;
    } finally {
      this.refreshing = null;
    }
  }

  async logout() {
    const token = this.getRefreshToken();
    try {
      if (this.isAuthenticated()) await this.api.logout(token);
    } finally {
      this.clear();
    }
  }

  clear() {
    this.clearRefreshTimer();
    this.generation += 1;
    this.tokens = null;
    this.profile = null;
    this._emit('cleared');
  }
}
