# Especificación de Seguridad — Cuadra (Inventario y Contabilidad)

## 1. Invariantes de Datos (Data Invariants)

1. **Aislamiento por propietario**: Cada documento en `businessProfiles`, `inventoryItems`, `stockMovements` y `transactions` pertenece estrictamente a `ownerId == request.auth.uid` con correo verificado (`request.auth.token.email_verified == true`).
2. **Integridad de negocio en `businessProfiles`**: Solo el propietario (`userId == request.auth.uid`) puede leer, crear, editar o eliminar su configuración. No se almacena PII (`email`, `phone`, `address`).
3. **Stock no negativo**: `inventoryItems.quantity >= 0` y `inventoryItems.minStock >= 0`.
4. **Inmutabilidad del Kardex**: Un `stockMovement` no puede ser modificado (`allow update: if false`), solo creado verificando que `itemId` exista y pertenezca al usuario (mediante `getAfter` para permitir creación atómica por lotes al crear un artículo + su movimiento inicial) y eliminado únicamente por su propietario.
5. **Contabilidad estricta**: `transactions.amount > 0`, `type` en `['ingreso', 'gasto']`, `paymentMethod` en `['efectivo', 'transferencia', 'tarjeta', 'credito', 'otro']`, `status` en `['pagado', 'pendiente']`, `date` con formato `YYYY-MM-DD`.
6. **Sin campos sombra**: Cada creación verifica `hasAll(...)` y `hasOnly(...)`. Cada actualización separa acciones mediante `affectedKeys().hasOnly(...)` y valida con `isValid[Entity](incoming())`.
7. **Campos inmortales y marcas temporales del servidor**: `ownerId` y `createdAt` son inmutables. `createdAt == request.time` en creación y `updatedAt == request.time` en actualización.
8. **Protección de ID y límites de tamaño**: Todos los IDs validan `^[a-zA-Z0-9_\-]+$` con `size() <= 128`. Todo campo `string` exige `size()`.

## 2. Payloads "Dirty Dozen" (12 intentos maliciosos que DEBEN fallar)

1. **Identity Spoofing en creación de inventario**: `inventoryItems` con `ownerId: "otro-usuario-uid"`.
2. **Unverified Email Bypass**: Usuario con `email_verified: false` intentando escribir en `inventoryItems`.
3. **Shadow Field Injection (Ghost Field)**: `inventoryItems` incluyendo `isAdmin: true` o `price: 99999`.
4. **Stock Negativo**: `inventoryItems` con `quantity: -5`.
5. **Client Timestamp Forgery**: `inventoryItems` con `createdAt: "2020-01-01T00:00:00Z"` en vez de `request.time`.
6. **ID Poisoning**: Crear `inventoryItems/id_con_caracteres$$$invalidos`.
7. **Resource Exhaustion (1MB String)**: `inventoryItems.name` con longitud > 120 caracteres.
8. **Cross-Tenant List Scraping**: `list` en `transactions` sin filtro `ownerId == request.auth.uid`.
9. **Kardex Tampering (Update)**: Intentar `update` en `stockMovements/{id}` para alterar `quantityDelta`.
10. **Orphan Movement Injection**: Crear `stockMovements` apuntando a un `itemId` inexistente o de otro usuario.
11. **Negative / Zero Accounting Amount**: Crear `transactions` con `amount: 0` o `amount: -150`.
12. **Owner Hijack en Update**: Actualizar `transactions/{id}` intentando cambiar `ownerId` o `createdAt`.
