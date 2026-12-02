// Validaciones en puerta. Dos pantallas propias:
//  · #validador (rol Validador): un celular con la cámara que «escanea» el QR de un carnet y pasa a la app, donde solo salen los
//    permisos que el validador tiene asignados Y que la persona también tiene; cada uno respeta sus etiquetas y topes (Tipos).
//  · #accesos (Gestor y Operador): lista de todo lo que se validó, con quién lo hizo.
// Las validaciones viven en localStorage `naowee.acreditaciones.validaciones.v1` (la lee también el historial del perfil).
(() => {
  const KEY = 'naowee.acreditaciones.validaciones.v1', EKEY = 'naowee.acreditaciones.entrega.v1', UKEY = 'naowee.acreditaciones.usuarios.v4';
  const EU = () => window.ACRED_EU, UI = () => window.ACRED_DATOS;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lee = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  const hoy = () => new Date().toLocaleDateString('en-CA'), dia = (iso) => new Date(iso).toLocaleDateString('en-CA');
  const p2 = (n) => String(n).padStart(2, '0');
  const fechaTxt = (iso) => { const d = new Date(iso); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const idTxt = (n) => String(n).padStart(9, '0');
  const esVal = () => !window.__ACRED_ROL__ || window.__ACRED_ROL__() === 'validador';
  const quien = () => (window.__ACRED_PERSONA__ && window.__ACRED_PERSONA__()) || 'Esteban Mora';

  // ── Almacén ────────────────────────────────────────────────────────────────
  const semilla = () => { const h = (n) => new Date(Date.now() - n * 3600000).toISOString(); const it = (id, personaId, nombre, permiso, etiqueta, cuando, validador) => ({ id, personaId, nombre, permiso, etiqueta, cuando, validador });
    return { seq: 4, items: [it(1, 'p8', 'Isabella Charris Mendoza', 'Alimentación', 'Desayuno', h(26), 'Lucía Reyes Torres'), it(2, 'p9', 'Daniela Manotas Pérez', 'Alimentación', 'Desayuno', h(26), 'Lucía Reyes Torres'), it(3, 'p19', 'Marcela Vargas Uribe', 'Alimentación', 'Almuerzo', h(27), 'Carlos Fernando Ruiz'), it(4, 'p8', 'Isabella Charris Mendoza', 'Alimentación', 'Almuerzo', h(28), 'Carlos Fernando Ruiz')] }; };
  const leeV = () => { const d = lee(KEY, null); if (d) return d; const s = semilla(); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} return s; };
  const guardaV = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} };
  const personas = () => ((window.ACRED_ENTREGA && window.ACRED_ENTREGA.datos ? window.ACRED_ENTREGA.datos() : lee(EKEY, { personas: [] })).personas || []).filter((p) => p.estado === 'ACREDITADO');

  // ── Reglas: qué puede validar quien escanea ────────────────────────────────
  let EST = null;
  const rolDe = (p) => ((EST && EST.roles) || []).find((r) => String(r.role_name || '').replace(/\s*\([^)]*\)\s*$/, '') === p.tipo);
  const catalogo = (id) => ((EST && EST.accessPermissions) || []).find((a) => String(a.id) === String(id));
  // Datos de la demo: el servicio «Alimentación» (con etiquetas y topes por día) llega a Deportista y a Prensa, y Esteban valida ese servicio.
  const sembrar = () => {
    if (!EST || !EST.roles) return; try { window.ACRED_DATOS.asegurar(EST); } catch (x) {} const ali = (EST.accessPermissions || []).find((a) => /^alimentaci/i.test(a.name) && a.kind !== 'zona'); if (!ali) return; let cambio = false;
    const tope = (u) => ({ usos: String(u), por: 'dia', desde: '', hasta: '' }), vacio = () => ({ usos: '', por: 'total', desde: '', hasta: '' });
    [['Deportista', ['Desayuno', 'Almuerzo', 'Cena']], ['Prensa', ['Almuerzo']]].forEach(([nom, tags]) => {
      const r = EST.roles.find((x) => String(x.role_name || '').replace(/\s*\([^)]*\)\s*$/, '') === nom); if (!r) return; r.permissions = r.permissions || [];
      if (r.permissions.some((x) => String(x.permission_id) === String(ali.id))) return;
      const et = {}; tags.forEach((t) => { et[t] = tope(1); });
      r.permissions.push({ permission_id: ali.id, permission_name: ali.name, has_limit: false, order: r.permissions.length + 1, tags: tags.slice(), validation: { activa: true, global: vacio(), etiquetas: et } }); cambio = true;
    });
    if (cambio) { try { window.__ACRED_PERSISTIR__ && window.__ACRED_PERSISTIR__(); } catch (e) {} }
    const d = lee(UKEY, null), u = d && (d.usuarios || []).find((x) => x.nombre === quien());
    if (u && u.perm) { const v = (u.perm.valida || []).map((id) => { const c = catalogo(id); return c && c.kind === 'zona' && /aliment/i.test(c.name) ? ali.id : id; }); if (JSON.stringify(v) !== JSON.stringify(u.perm.valida || [])) { u.perm.valida = v; try { localStorage.setItem(UKEY, JSON.stringify(d)); } catch (e) {} } }
    window.__VAL_ALI__ = ali.id;
  };
  const misIds = () => { const d = lee(UKEY, null), u = d && (d.usuarios || []).find((x) => x.nombre === quien()); return u && u.perm ? (u.perm.valida || []) : window.__VAL_ALI__ ? [window.__VAL_ALI__] : []; };
  // Tope: fuera de fecha o número de usos (total o por día) ya alcanzado.
  const tope = (t, lista) => { if (!t) return null; const h = hoy(); if ((t.desde && h < t.desde) || (t.hasta && h > t.hasta)) return 'fecha'; if (/^\d+$/.test(String(t.usos || '').trim())) { const n = t.por === 'dia' ? lista.filter((x) => dia(x.cuando) === h).length : lista.length; if (n >= +t.usos) return 'tope'; } return null; };
  const topeTxt = (t) => (t && /^\d+$/.test(String(t.usos || '').trim()) ? `${t.usos} ${t.por === 'dia' ? 'por día' : 'en total'}` : '');
  const opciones = (p) => {
    const rol = rolDe(p), V = leeV(), out = [];
    if (!rol) return out;
    (esVal() ? misIds() : (rol.permissions || []).map((x) => x.permission_id)).forEach((id) => {
      const rp = (rol.permissions || []).find((x) => String(x.permission_id) === String(id)); if (!rp) return;
      const cat = catalogo(id) || {}, tags = Array.isArray(rp.tags) && rp.tags.length ? rp.tags : (Array.isArray(cat.tags) ? cat.tags : []), v = rp.validation || {};
      const nombre = rp.permission_name || cat.name || 'Permiso', usos = V.items.filter((x) => x.personaId === p.id && (x.permisoId != null ? String(x.permisoId) === String(id) : x.permiso === nombre));
      const fila = (tag) => { const t = tag ? (v.etiquetas || {})[tag] : v.global, mios = tag ? usos.filter((x) => x.etiqueta === tag) : usos, bloq = tope(t, mios) || (tag ? tope(v.global, usos) : null);
        return { tag, tope: topeTxt(t), usados: mios.length, hoy: mios.filter((x) => dia(x.cuando) === hoy()).length, bloq, max: t && /^\d+$/.test(String(t.usos || '').trim()) ? +t.usos : 0, por: t ? t.por : '' }; };
      out.push({ id, nombre, filas: tags.length ? tags.map(fila) : [fila('')] });
    });
    return out;
  };

  // ── Estado de la pantalla del celular ──────────────────────────────────────
  const S = { pant: 'inicio', pers: '', scan: '', ok: null, tab: 'scan', fallo: false };
  let cont = null, tm = 0;
  const ICO = {
    flash: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg>',
    ok: '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    scan: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/></svg>',
    lista: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    menu: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>'
  };
  const qr = (seed) => { const n = 21; let h = 7, r = ''; for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const f = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7); let on;
      if (f) { const fx = x < 7 ? x : x - (n - 7), fy = y < 7 ? y : y - (n - 7); on = fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4); } else on = (((h ^ (x * 73856093) ^ (y * 19349663)) >>> 7) & 1) === 1;
      if (on) r += `<rect x="${x}" y="${y}" width="1" height="1"/>`; }
    return `<svg viewBox="0 0 ${n} ${n}" fill="#25203f" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`; };
  const ini = (n) => String(n).split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();

  // ── Celular ────────────────────────────────────────────────────────────────
  const ALERTA = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9.5v4.2M12 17h.01"/></svg>';
  const INFO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>';
  const aviso = (t, no) => `<div class="ish-ph-aviso${no ? ' ish-ph-aviso--no' : ''}"><span class="ish-ph-aviso__i">${no ? ALERTA : INFO}</span><div>${t}</div></div>`;
  const USR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4"/></svg>';
  const estado = () => '<div class="ish-ph-st"><span>9:30</span><span class="ish-ph-st__r"><span class="ish-ph-sig"><i></i><i></i><i></i><i></i></span><span class="ish-ph-bat"></span></span><i class="ish-ph-isla"></i></div>';
  const cab = () => `<div class="ish-ph-hero"><img src="${window.__BASE__ || ''}/assets/logos/logo-intercolegiados.png" alt="Juegos Intercolegiados"><button type="button" class="ish-ph-usr" data-ph-tab="perfil" aria-label="Mi perfil">${USR}</button></div>`;
  const vPerfil = () => `${cab()}<div class="ish-ph-body"><h3>Mi perfil</h3><p class="ish-ph-sub">Así te ven en el evento.</p><div class="ish-ph-per"><span class="ish-ph-av" style="background:#602a8c">${esc(ini(quien()))}</span><div><b>${esc(quien())}</b><small>${esc(window.__ACRED_ROL__ && window.__ACRED_ROL__() === 'validador' ? 'Validador' : 'Plataforma')} · Juegos Intercolegiados</small></div><span class="ish-ph-tag ish-ph-tag--ok">Activo</span></div></div>`;
  const vCam = () => { const p = S.scan && S.scan !== 'fallo' && personas().find((x) => x.id === S.scan), leyendo = !!S.scan && !S.fallo, roto = S.scan === 'fallo';
    return `<div class="ish-ph-cam"><div class="ish-ph-cam__top"><button type="button" class="ish-ph-cerrar" data-ph-cerrar data-key="ph-cerrar" aria-label="Volver a la app"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6"/></svg></button><span>${ICO.flash}</span><b>HDR</b><span class="ish-ph-live"></span></div>` +
      `<div class="ish-ph-cam__vf${leyendo ? ' leyendo' : ''}"><i></i><i></i><i></i><i></i>${p ? `<div class="ish-ph-carnet"><b>${esc(p.nombre)}</b><small>${esc(p.tipo)}</small><div class="ish-ph-carnet__qr">${qr(p.id + p.doc)}</div></div><span class="ish-ph-linea"></span>` : ''}${roto ? `<div class="ish-ph-carnet ish-ph-carnet--roto"><b>Carnet</b><small>Código dañado</small><div class="ish-ph-carnet__qr ish-ph-qrroto">${qr('roto-demo')}</div></div><span class="ish-ph-linea"></span>` : ''}</div>` +
      (S.fallo ? `<div class="ish-ph-fallo"><span class="ish-ph-fallo__i">${ALERTA}</span><h4>No se pudo leer el código QR</h4><p>Revisa que el carnet esté limpio, sin dobleces, y que el código quede dentro del recuadro.</p><button type="button" class="ish-ph-btn ish-ph-btn--l" data-ph-abrir data-key="ph-reint">Intentar de nuevo</button><button type="button" class="ish-ph-otro" data-ph-cerrar data-key="ph-volver">Volver a la app</button></div>` : `<p class="ish-ph-cam__t">${leyendo ? 'Leyendo código QR…' : 'Apunta la cámara al código QR del carnet'}</p>`) +
      `<div class="ish-ph-cam__bar"><span>SLO-MO</span><span>VIDEO</span><b>PHOTO</b><span>PORTRAIT</span></div><div class="ish-ph-cam__ob"><i></i><span class="ish-ph-disp"></span><i></i></div></div>`; };
  const vInicio = () => `${cab()}<div class="ish-ph-body"><h3>Validar acceso</h3><p class="ish-ph-sub">Escanea el código QR del carnet para ver qué puedes validar.</p><button type="button" class="ish-ph-grande" data-ph-abrir data-key="ph-abrir"><span>${ICO.scan}</span><b>Escanear código QR</b><small>Abre la cámara</small></button>${S.pers ? `<button type="button" class="ish-ph-otro" data-ph-ultimo data-key="ph-ultimo">Volver al último carnet</button>` : ''}</div>`;
  const bloqTxt = { fecha: 'Fuera de fecha', tope: 'Tope alcanzado' };
  const filaHTML = (p, o, f) => { const lbl = f.tag || 'Validar acceso', info = f.tope ? `${f.tope}${f.max ? ` · llevas ${f.por === 'dia' ? f.hoy : f.usados}/${f.max}` : ''}` : (f.usados ? `${f.usados} validación${f.usados > 1 ? 'es' : ''}` : 'Sin tope');
    return `<div class="ish-ph-fila"><div><b>${esc(lbl)}</b><small>${esc(info)}</small></div>${f.bloq ? `<span class="ish-ph-tag ish-ph-tag--no">${bloqTxt[f.bloq]}</span>` : `<button type="button" class="ish-ph-btn" data-ph-val="${o.id}|${esc(f.tag)}" data-key="ph-v-${o.id}-${esc(f.tag)}">Validar</button>`}</div>`; };
  const vRes = () => { const p = personas().find((x) => x.id === S.pers); if (!p) { S.pant = 'inicio'; return vInicio(); }
    const off = !!p.inactiva, ops = off ? [] : opciones(p), c = (window.ACRED_CATS && window.ACRED_CATS.porSiglas(p.catAcred)) || {};
    return `<div class="ish-ph-app">${cab()}<div class="ish-ph-body"><h3>Validar acceso</h3><p class="ish-ph-sub">Esto es lo que puedes validar para esta persona.</p>` +
      `<div class="ish-ph-per"><span class="ish-ph-av" style="background:${esc(c.color || '#2f8a4a')}">${esc(ini(p.nombre))}</span><div><b>${esc(p.nombre)}</b><small>${esc(p.tipo)} · ID ${esc(p.doc)}</small></div><span class="ish-ph-tag ish-ph-tag--${off ? 'off' : 'ok'}">${off ? 'Inactiva' : 'Activa'}</span></div>` +
      (off ? aviso('<b>Acreditación inactiva.</b> No se puede validar ningún acceso.', true) : ops.length ? ops.map((o) => `<section class="ish-ph-perm"><h4>${esc(o.nombre)}</h4>${o.filas.map((f) => filaHTML(p, o, f)).join('')}</section>`).join('') : aviso('<b>Sin servicios para ti.</b> Esta persona no tiene ninguno de los permisos que tienes asignados.')) +
      `<button type="button" class="ish-ph-otro" data-ph-otro data-key="ph-otro">Escanear otro carnet</button></div></div>`; };
  const vLista = () => { const V = leeV(), l = V.items.filter((x) => x.validador === quien()).slice().reverse();
    return `<div class="ish-ph-app">${cab()}<div class="ish-ph-body"><h3>Mis validaciones</h3><p class="ish-ph-sub">Lo que has validado en este evento.</p>` +
      (l.length ? l.map((x) => `<div class="ish-ph-it"><div><small>ID. ${idTxt(x.id)}</small><b>${esc(x.nombre)}</b><span class="ish-ph-tag ish-ph-tag--ok">Validación exitosa</span></div><div class="ish-ph-it__r"><b>${esc(x.permiso)}${x.etiqueta ? ' · ' + esc(x.etiqueta) : ''}</b><small>${esc(fechaTxt(x.cuando))}</small></div></div>`).join('') : aviso('Aún no has validado a nadie.')) + '</div></div>'; };
  const vOk = () => { const o = S.ok; return `<div class="ish-ph-modal"><div class="ish-ph-modal__c"><span class="ish-ph-modal__ok">${ICO.ok}</span><h3>Validación registrada</h3><p><b>${esc(o.nombre)}</b><br>${esc(o.permiso)}${o.etiqueta ? ' · ' + esc(o.etiqueta) : ''}</p><p class="ish-ph-modal__n">Su ID de validación es el No. ${idTxt(o.id)}</p><button type="button" class="ish-ph-btn ish-ph-btn--l" data-ph-seguir data-key="ph-seguir">Listo</button></div></div>`; };
  const pantalla = () => (S.tab === 'perfil' ? vPerfil() : S.tab === 'lista' ? vLista() : S.pant === 'res' ? vRes() : S.pant === 'cam' ? vCam() : vInicio());
  const ICO_P = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4"/></svg>';
  const tabs = () => `<nav class="ish-ph-tabs"><button type="button" data-ph-tab="scan" class="${S.tab === 'scan' ? 'on' : ''}" data-key="ph-t1">${ICO.scan}<span>Escanear</span></button><button type="button" data-ph-tab="lista" class="${S.tab === 'lista' ? 'on' : ''}" data-key="ph-t2">${ICO.lista}<span>Validaciones</span></button></nav><i class="ish-ph-home"></i>`;
  const dibujar = () => { if (!cont) return; const ps = personas(), me = esVal() ? misIds().map((id) => (catalogo(id) || {}).name).filter(Boolean) : [];
    cont.innerHTML = `<section class="nws-access-permissions ish-perms ish-entrega ish-val"><div class="nws-access-permissions__header"><div class="nws-access-permissions__description"><span class="nwt-h5-font-bold">App de validación</span><small class="nwt-smalltext-font-regular">Así se ve en el celular de ${esc(quien())}. ${esVal() ? (me.length ? 'Valida: ' + esc(me.join(', ')) + '.' : 'Aún no tiene permisos asignados para validar.') : 'Puede validar todos los permisos que tenga la persona escaneada.'}</small></div></div>` +
      `<div class="ish-val__g"><div class="ish-ph"><div class="ish-ph__scr${S.tab === 'scan' && S.pant === 'cam' ? ' oscuro' : ''}">${estado()}${pantalla()}${S.ok ? vOk() : ''}${tabs()}</div></div>` +
      `<div class="nwt-card" nwt-variant="quiet" nwt-size="medium"><div class="nwt-card__body"><div class="nwt-card__content"><span class="ish-cert-t">Carnets para escanear</span><p class="nwt-smalltext-font-regular ish-cert-sub">Elige a quién le escaneas el QR. Así pruebas cómo cambia lo que puedes validar según el tipo, las etiquetas y los topes.</p><div class="ish-val__l">` +
      (ps.length ? `<button type="button" class="ish-val__p ish-val__p--roto" data-ph-esc="fallo" data-key="esc-fallo"><span class="ish-val__qr ish-val__qr--roto">${qr('roto-demo')}</span><span><b>Carnet con QR dañado</b><small>Ejemplo de fallo en la lectura</small></span></button>` + ps.map((p) => `<button type="button" class="ish-val__p" data-ph-esc="${p.id}" data-key="esc-${p.id}"><span class="ish-val__qr">${qr(p.id + p.doc)}</span><span><b>${esc(p.nombre)}</b><small>${esc(p.tipo)}${p.inactiva ? ' · Inactiva' : ''}</small></span></button>`).join('') : '<p class="nwt-smalltext-font-regular ish-cert-sub">Aún no hay acreditaciones generadas.</p>') + '</div></div></div></div></div></section>';
  };
  const abrirCam = () => { clearTimeout(tm); S.tab = 'scan'; S.pant = 'cam'; S.scan = ''; S.fallo = false; dibujar(); };
  const cerrarCam = () => { clearTimeout(tm); S.scan = ''; S.fallo = false; S.pant = S.pers ? 'res' : 'inicio'; dibujar(); };
  const escanea = (id) => { S.tab = 'scan'; S.pant = 'cam'; S.scan = id; S.fallo = false; dibujar(); clearTimeout(tm);
    tm = setTimeout(() => { if (id === 'fallo') { S.fallo = true; dibujar(); return; } S.scan = ''; S.pers = id; S.pant = 'res'; dibujar(); }, id === 'fallo' ? 2000 : 1800); };
  const valida = (pid, tag) => { const p = personas().find((x) => x.id === S.pers); if (!p) return; const o = opciones(p).find((x) => String(x.id) === String(pid)); if (!o) return; const f = o.filas.find((x) => x.tag === tag); if (!f || f.bloq) return;
    const V = leeV(); V.seq += 1; const it = { id: V.seq, personaId: p.id, nombre: p.nombre, permisoId: o.id, permiso: o.nombre, etiqueta: tag, cuando: new Date().toISOString(), validador: quien() }; V.items.push(it); guardaV(V); S.ok = it; dibujar(); };

  document.addEventListener('click', (e) => {
    if (!cont || !cont.dataset || cont.dataset.id !== 'validador' || !cont.contains(e.target)) return;
    const q = (s) => e.target.closest(s); let b;
    if ((b = q('[data-ph-esc]'))) return escanea(b.dataset.phEsc);
    if ((b = q('[data-ph-val]'))) { const [pid, tag] = b.dataset.phVal.split('|'); return valida(pid, tag || ''); }
    if (q('[data-ph-seguir]')) { S.ok = null; return dibujar(); }
    if (q('[data-ph-abrir]') || q('[data-ph-otro]')) return abrirCam();
    if (q('[data-ph-cerrar]')) return cerrarCam();
    if (q('[data-ph-ultimo]')) { S.pant = 'res'; return dibujar(); }
    if ((b = q('[data-ph-tab]'))) { S.tab = b.dataset.phTab; if (S.tab === 'scan' && S.pant === 'cam') S.pant = S.pers ? 'res' : 'inicio'; return dibujar(); }
  });

  // ── Control de accesos (Gestor y Operador) ─────────────────────────────────
  const A = { q: '', fe: '', et: '', pag: 1 };
  let contA = null; const TAM = 8;
  const FECHAS = [['hoy', 'Hoy'], ['7', 'Últimos 7 días'], ['30', 'Últimos 30 días']];
  const enRango = (iso, k) => { if (!k) return true; const d = new Date(iso), h = new Date(); if (k === 'hoy') return dia(iso) === hoy(); return (h - d) / 86400000 <= Number(k); };
  // Conteo de topes de una validación: cuántas lleva esa persona en ese servicio y etiqueta, contra el tope definido en su tipo.
  const topeFila = (x) => { const p = personas().find((q) => q.id === x.personaId), rol = p && rolDe(p), rp = rol && (rol.permissions || []).find((r) => (x.permisoId != null ? String(r.permission_id) === String(x.permisoId) : r.permission_name === x.permiso)); if (!rp) return '—';
    const v = rp.validation || {}, t = x.etiqueta ? (v.etiquetas || {})[x.etiqueta] : v.global; if (!t || !/^\d+$/.test(String(t.usos || '').trim())) return 'Sin tope';
    const l = leeV().items.filter((y) => y.personaId === x.personaId && y.permiso === x.permiso && (y.etiqueta || '') === (x.etiqueta || '') && (t.por !== 'dia' || dia(y.cuando) === dia(x.cuando)) && new Date(y.cuando) <= new Date(x.cuando));
    return `${l.length}/${t.usos}${t.por === 'dia' ? ' por día' : ''}`; };
  const dibujarA = () => { if (!contA || !EU()) return; const { esc: e2, th, td, tabla, buscador, UI: ui } = EU(), V = leeV(), mio = esVal(), todos = V.items.filter((x) => !mio || x.validador === quien()).reverse();
    const sn = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), q = sn(A.q.trim());
    const etiquetas = [...new Set(todos.map((x) => x.etiqueta || 'Sin etiqueta'))];
    const fl = todos.filter((x) => (!q || sn(x.nombre).includes(q) || idTxt(x.id).includes(q)) && enRango(x.cuando, A.fe) && (!A.et || (x.etiqueta || 'Sin etiqueta') === A.et));
    const pags = Math.max(1, Math.ceil(fl.length / TAM)); if (A.pag > pags) A.pag = pags; const pg = fl.slice((A.pag - 1) * TAM, A.pag * TAM);
    const sel = (k, et, l, v) => `<div class="nwt-dropdown ish-sel"><div class="nwt-input-box"><div class="nwt-input-box__content"><div class="nwt-input-box__control"><div class="nwt-dropdown__content"><select class="ish-sel__in" data-acc="${k}" aria-label="${et}"><option value="">${et}: Todas</option>${l.map((o) => `<option value="${e2(o[0])}"${o[0] === v ? ' selected' : ''}>${e2(o[1])}</option>`).join('')}</select><div class="nwt-dropdown__chevron" aria-hidden="true"><div class="nwt-icon"><i class="naotech-icon-chevron-down"></i></div></div></div></div></div></div></div>`;
    contA.innerHTML = `<section class="nws-access-permissions ish-perms ish-entrega"><div class="nws-access-permissions__header"><div class="nws-access-permissions__description"><span class="nwt-h5-font-bold">${mio ? 'Mis validaciones' : 'Control de accesos'}</span><small class="nwt-smalltext-font-regular">${mio ? 'Todo lo que se valida lo puedes gestionar desde aquí' : `Todo lo que se valida lo puedes gestionar desde aquí`}</small></div><div class="nws-access-permissions__actions"><button type="button" class="nwt-button" nwt-variant="loud" nwt-size="medium" data-acc-informe data-key="informe"><span class="nwt-button__content">Descargar informe</span></button></div></div>` +
      `<div class="nwt-card" nwt-variant="quiet" nwt-size="medium"><div class="nwt-card__body"><div class="nwt-card__content">${buscador('Buscar por nombre o ID de validación', 'data-acc-q', A.q, 'Buscar')}<div class="ish-filtros">${sel('fe', 'Fecha', FECHAS, A.fe)}${sel('et', 'Etiqueta', etiquetas.map((t) => [t, t]), A.et)}${A.q || A.fe || A.et ? '<button type="button" class="nwt-button ish-acc-limpiar" nwt-variant="mute" nwt-size="medium" data-acc-limpiar><span class="nwt-button__content">Limpiar</span></button>' : ''}</div>` +
      (pg.length ? tabla(th('nwt-width-xs-12-5', 'ID de validación') + th('nwt-width-xs-20', 'Nombre') + th('nwt-width-xs-17-5', 'Servicio') + th('nwt-width-xs-15', 'Fecha de lectura') + th('nwt-width-xs-12-5', 'Topes') + th('nwt-width-xs-15', 'Validador') + th('nwt-width-xs-7-5 ish-c', 'Estado'), pg.map((x) => `<tr class="nwt-datatable__record">${td('nwt-width-xs-12-5', idTxt(x.id))}${td('nwt-width-xs-20', `<span class="nwt-text-font-medium">${e2(x.nombre)}</span>`)}${td('nwt-width-xs-17-5', `<div class="ish-svc"><span>${e2(x.permiso)}</span>${x.etiqueta ? `<span class="nwt-badge nwt-badge--vignette ish-badge-gris" role="status" nwt-theme="informative" nwt-size="medium" nwt-variant="quiet"><div class="nwt-badge__content"><div class="nwt-badge__label">${e2(x.etiqueta)}</div></div></span>` : ''}</div>`)}${td('nwt-width-xs-15', e2(fechaTxt(x.cuando)))}${td('nwt-width-xs-12-5', e2(topeFila(x)))}${td('nwt-width-xs-15', e2(x.validador))}${td('nwt-width-xs-7-5 ish-c', '<span class="nwt-badge nwt-badge--vignette" role="status" nwt-theme="positive" nwt-size="medium" nwt-variant="quiet"><div class="nwt-badge__content"><div class="nwt-badge__label">Exitosa</div></div></span>')}</tr>`).join('')) + ui().paginador(A.pag, pags) : '<p class="nwt-smalltext-font-regular ish-cert-sub">No hay validaciones con estos filtros.</p>') + '</div></div></div></section>';
  };
  const filtradas = () => { const todos = leeV().items.filter((x) => !esVal() || x.validador === quien()).reverse(), sn = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), q = sn(A.q.trim()); return todos.filter((x) => (!q || sn(x.nombre).includes(q) || idTxt(x.id).includes(q)) && enRango(x.cuando, A.fe) && (!A.et || (x.etiqueta || 'Sin etiqueta') === A.et)); };
  const informe = () => { const f = [['ID de validación', 'Nombre', 'Servicio', 'Etiqueta', 'Fecha de lectura', 'Topes', 'Validador']].concat(filtradas().map((x) => [idTxt(x.id), x.nombre, x.permiso, x.etiqueta || '', fechaTxt(x.cuando), topeFila(x), x.validador])), csv = '\ufeff' + f.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'informe-validaciones.csv'; document.body.append(a); a.click(); a.remove(); };
  document.addEventListener('click', (e) => { if (!contA || contA.dataset.id !== 'accesos' || !contA.contains(e.target)) return; const b = e.target.closest('[data-pag]'); if (b) { A.pag += b.dataset.pag === 'next' ? 1 : -1; dibujarA(); } if (e.target.closest('[data-acc-limpiar]')) { A.q = ''; A.fe = ''; A.et = ''; A.pag = 1; dibujarA(); } if (e.target.closest('[data-acc-informe]')) informe(); });
  document.addEventListener('input', (e) => { if (!contA || contA.dataset.id !== 'accesos' || !contA.contains(e.target) || !e.target.matches('[data-acc-q]')) return; A.q = e.target.value; A.pag = 1; const p = e.target.selectionStart; dibujarA(); const n = contA.querySelector('[data-acc-q]'); if (n) { n.focus(); n.setSelectionRange(p, p); } });
  document.addEventListener('change', (e) => { if (!contA || contA.dataset.id !== 'accesos' || !contA.contains(e.target) || !e.target.matches('[data-acc]')) return; A[e.target.dataset.acc] = e.target.value; A.pag = 1; dibujarA(); });

  window.ACRED_VALIDACIONES = { lee: leeV, porValidador: (n) => leeV().items.filter((x) => x.validador === n) };
  window.ACRED_PANTALLAS = window.ACRED_PANTALLAS || {};
  window.ACRED_PANTALLAS.validador = { render(el) { cont = el; S.pant = 'inicio'; S.fallo = false; S.pers = ''; S.scan = ''; S.ok = null; S.tab = 'scan'; const ir = () => { if (el.dataset.id === 'validador') dibujar(); }; (UI() ? UI().listo() : Promise.resolve(null)).then((est) => { EST = est || window.__ACRED_ESTADO__ || null; try { sembrar(); } catch (x) { console.error("sembrar", x); } ir(); }).catch(ir); } };
  window.ACRED_PANTALLAS.accesos = { render(el) { contA = el; A.pag = 1; (UI() ? UI().listo() : Promise.resolve(null)).then((est) => { EST = est || window.__ACRED_ESTADO__ || EST; if (el.dataset.id === 'accesos') dibujarA(); }).catch(() => dibujarA()); } };
})();
