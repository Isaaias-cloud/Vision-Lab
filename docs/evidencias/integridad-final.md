# Evidencia — integridad de repositorios existentes

**Fecha de comprobación final:** 2026-11-30T20:24:37-06:00
**Método:** solo lectura (`git rev-parse`, `git status --porcelain`, `Get-FileHash`).

| Repositorio | HEAD inicial | HEAD final | Estado final |
|---|---|---|---|
| CONTROL (`front-end`) | `ef1430ad9418b782477ef678f8151879f4f5f4c8` | `ef1430ad9418b782477ef678f8151879f4f5f4c8` | Limpio |
| Backend (`python-apis`) | `4768479893dc1a6b87c4c38887d8be652af18fb7` | `4768479893dc1a6b87c4c38887d8be652af18fb7` | **Igual que al inicio**: 16 archivos modificados y 24 untracked preexistentes |

## Hashes comparados (inicial = final)

| Archivo | SHA-256 |
|---|---|
| `python-apis/app/main.py` | `e43d8116cfc58ca128e4b8f79f9572dcc6d03b7c86fe0121bd58276862ec69b5` |
| `python-apis/app/config.py` | `253bdce43d93c48e3e34076efc4d2edf79270a5425918c72e36711e017e3e7eb` |
| `python-apis/app/security.py` | `a0cb91f9cf4d74c2a31d6d0eff0ad046869c463f50e5f33c3307964155a102c3` |
| `python-apis/app/routers/movimientos.py` | `a9c7a7577122847530fd813dabb14b4fe948dc3439a7c91a26d612f13119cfbb` |
| `python-apis/app/routers/hardware_ws.py` | `ba51bfbcd83ee287f8a5960dafe0e7ea4d66b66af16955ca0cbd63f9442702e7` |
| `python-apis/app/renovacion.py` | `df896a16ba1f07747471f7e9bd50d58d94da309b39e362f452a729b744e5bbca` |
| `python-apis/app/ejecuciones.py` | `32f2240d385ac08a44f3d6bf6c0a2d1af371970c6a6f815fa94377de9074feca` |
| `python-apis/app/control_policy.py` | `010f16b172154eced00cd9cd6badb2de4837fc39e8ed22fb43fc4fd1494e127d` |
| `front-end/assets/js/config.js` | `f3e915826de920e6ad1208e2df33abee5bd853e964f25d9ee1266ede6c518894` |
| `front-end/assets/js/app.js` | `6a8d4d175b4f8e1c12d4f2d5e251552904080c807ea9e2ce8f86c0b167a08933` |
| `front-end/assets/js/domain.js` | `e54d4f4de34f097c4c2a38c4411e8d09d0779f8be0c3321043b81390abb2e740` |

## Conclusión

El laboratorio **no introdujo modificaciones** en CONTROL ni en el backend. No se ejecutaron `git reset`, `git clean`, `git checkout`, migraciones ni escrituras en RDS. Las modificaciones preexistentes del backend se documentaron y respetaron; no se atribuyen al laboratorio.
