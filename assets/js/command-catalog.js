/**
 * Catálogo dinámico. Los id_comando se resuelven siempre desde el backend;
 * el catálogo simulado está marcado explícitamente como tal.
 */

import { PROJECT_CONFIG, REFERENCE_CATALOG } from './config.js';

function positiveId(value) {
  return Number.isInteger(value) && value > 0 ? value : null;
}

/** Catálogo local de referencia, claramente simulado (ids 9000 + código). */
export function simulatedCatalog(vehicleId = PROJECT_CONFIG.vehicleId) {
  return {
    simulated: true,
    items: REFERENCE_CATALOG.map((entry) => ({
      id_comando: 9000 + entry.code,
      id_vehiculo: Number(vehicleId),
      nombre: entry.nombre,
      codigo: entry.code,
      activo: entry.code !== 7,
      origen: 'SIMULADO',
    })),
  };
}

export function createCatalog(payload, { simulated = false } = {}) {
  const items = Array.isArray(payload) ? payload : payload?.items;
  if (!Array.isArray(items)) throw new TypeError('El catálogo debe ser una lista de comandos');

  const byCode = new Map();
  const byName = new Map();
  const byId = new Map();
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const id = positiveId(raw.id_comando);
    const code = Number.isInteger(raw.codigo) ? raw.codigo : null;
    const name = typeof raw.nombre === 'string' ? raw.nombre.trim().toUpperCase() : '';
    if (id === null || code === null || !name) continue;
    if (raw.activo === false) continue;
    if (PROJECT_CONFIG.reservedCodes.includes(code)) continue;
    if (!simulated && PROJECT_CONFIG.excludedCodes.includes(code)) continue;
    if (code < 0 || code > 13) continue;
    const command = Object.freeze({
      id_comando: id,
      codigo: code,
      nombre: name,
      id_vehiculo: raw.id_vehiculo ?? null,
      descripcion: typeof raw.descripcion === 'string' ? raw.descripcion : null,
      activo: true,
    });
    byId.set(id, command);
    byCode.set(code, command);
    byName.set(name, command);
  }
  if (!byCode.has(PROJECT_CONFIG.stopCode)) throw new Error('El catálogo no contiene DETENER (código 0)');
  return {
    simulated,
    byCode,
    byName,
    byId,
    resolveByCode(code) {
      return byCode.get(Number(code)) ?? null;
    },
    resolveByName(name) {
      return byName.get(String(name ?? '').trim().toUpperCase()) ?? null;
    },
    resolveById(id) {
      return byId.get(Number(id)) ?? null;
    },
    list() {
      return [...byId.values()];
    },
  };
}

/** Valida que un comando del catálogo sea utilizable para el vehículo. */
export function assertUsableCommand(command, vehicleId, { simulated = false } = {}) {
  if (!command) throw new Error('Comando no presente en el catálogo autorizado.');
  if (command.activo !== true) throw new Error('El comando no está activo.');
  if (PROJECT_CONFIG.reservedCodes.includes(command.codigo)) throw new Error('Código reservado: 7.');
  if (!simulated && PROJECT_CONFIG.excludedCodes.includes(command.codigo)) throw new Error('Código local no permitido por el canal remoto: 11.');
  if (command.id_vehiculo !== null && Number(command.id_vehiculo) !== Number(vehicleId)) {
    throw new Error('El comando pertenece a otro vehículo.');
  }
  return command;
}
