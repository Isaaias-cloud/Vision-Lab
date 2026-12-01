/**
 * Sesión de navegador en memoria. No usa localStorage/sessionStorage para tokens.
 * La autenticación puede generar auditoría normal en el backend: requiere cuenta autorizada.
 */

export class AuthSession {
  constructor({ api, log = { add() {} } } = {}) {
    this.api = api;
    this.log = log;
    this.tokens = null;
    this.profile = null;
    this.listeners = new Set();
    this.refreshing = null;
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
    this._emit('tokens');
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
    if (!this.getRefreshToken()) throw new Error('No hay refresh token disponible.');
    this.refreshing = (async () => {
      const tokens = await this.api.refresh(this.getRefreshToken());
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
    this.tokens = null;
    this.profile = null;
    this._emit('cleared');
  }
}
