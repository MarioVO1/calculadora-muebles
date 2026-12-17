const $ = (id) => document.getElementById(id);
const pesos = (n) => "$" + n.toLocaleString("es-MX");

// ---- Ajustes: se guardan en el celular y tienen prioridad sobre config.js ----
const CLAVE_AJUSTES = "calculadora-ajustes";
const DEFECTOS = JSON.parse(JSON.stringify(CONFIG)); // lo que dice config.js

// ruta dentro de CONFIG, etiqueta, y factor (los porcentajes se capturan como 15, no 0.15)
const CAMPOS_AJUSTES = [
  ["valorDiaTrabajo", "Día de trabajo ($)", 1],
  ["pagoDiarioAbuelo", "Pago del abuelo por día ($)", 1],
  ["pagoDiarioChalan", "Pago del chalán por día ($)", 1],
  ["luzPorDia", "Luz por día ($)", 1],
  ["entrega.Cerca", "Gasolina Cerca ($)", 1],
  ["entrega.Lejos", "Gasolina Lejos ($)", 1],
  ["margenes.normal", "Margen Precio normal (%)", 100],
  ["margenes.maximo", "Margen Máximo (%)", 100],
  ["colchonInterrupciones", "Colchón por interrupciones (%)", 100],
  ["puertas.precioNormal", "Precio por puerta de tambor ($)", 1],
  ["puertas.materialPorPuerta", "Material por puerta ($)", 1],
];

function leerRuta(obj, ruta) {
  return ruta.split(".").reduce((o, k) => o[k], obj);
}
function ponerRuta(obj, ruta, valor) {
  const partes = ruta.split(".");
  const ultimo = partes.pop();
  partes.reduce((o, k) => o[k], obj)[ultimo] = valor;
}

function leerGuardados() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_AJUSTES)) || null;
  } catch (e) {
    return null;
  }
}

function aplicarGuardados(guardados) {
  CAMPOS_AJUSTES.forEach(([ruta]) => {
    const v = guardados && guardados[ruta];
    ponerRuta(CONFIG, ruta, typeof v === "number" ? v : leerRuta(DEFECTOS, ruta));
  });
}

aplicarGuardados(leerGuardados());

// Botones de opción: uno activo por grupo
document.querySelectorAll("[data-grupo] .opciones").forEach((grupo) => {
  grupo.addEventListener("click", (e) => {
    const boton = e.target.closest("button");
    if (!boton) return;
    grupo.querySelectorAll("button").forEach((b) => b.classList.remove("activo"));
    boton.classList.add("activo");
  });
});

const valorDe = (grupo) =>
  document.querySelector(`[data-grupo="${grupo}"] .activo`).dataset.valor;


// Último cálculo válido de cada pantalla, lo que se guarda en el historial
const calculoActual = { mueble: null, puertas: null };

function redondear(n) {
  return Math.round(n / CONFIG.redondeo) * CONFIG.redondeo;
}

function calcular() {
  calculoActual.mueble = null;
  const material = parseFloat($("material").value);
  if (isNaN(material) || material < 0) {
    $("aviso").textContent = "Escribe cuánto cuesta el material";
    $("resultado").hidden = true;
    return;
  }
  const diasEscritos = parseFloat($("dias").value.replace(",", "."));
  if (isNaN(diasEscritos) || diasEscritos <= 0) {
    $("aviso").textContent = "Escribe cuántos días calcula";
    $("resultado").hidden = true;
    return;
  }
  $("aviso").textContent = "";

  // Con otros pedidos a la vez, el carpintero pierde tiempo en interrupciones
  const conOtros = valorDe("modo") !== "De corrido";
  const dias = conOtros ? diasEscritos * (1 + CONFIG.colchonInterrupciones) : diasEscritos;

  // El ajuste por cliente solo afecta la mano de obra (días × valor del día)
  const manoDeObra = dias * CONFIG.valorDiaTrabajo * (1 + CONFIG.cliente[valorDe("cliente")]);

  // Días de ayudantes: solo cuentan si alguien ayuda
  const quien = valorDe("quien");
  const diasAyudantes = quien === "Nadie" ? 0 : parseFloat($("dias-ayudantes").value.replace(",", ".")) || 0;
  const pagoDiario =
    quien === "Abuelo" ? CONFIG.pagoDiarioAbuelo :
    quien === "Abuelo y chalán" ? CONFIG.pagoDiarioAbuelo + CONFIG.pagoDiarioChalan : 0;
  const pagoAyudantes = diasAyudantes * pagoDiario;

  const esGrande = diasEscritos >= CONFIG.diasTrabajoGrande;

  let costo =
    material +
    manoDeObra +
    pagoAyudantes +
    (dias + diasAyudantes) * CONFIG.luzPorDia +
    CONFIG.desgasteHerramientas +
    CONFIG.entrega[valorDe("entrega")];

  if (esGrande) costo *= 1 + CONFIG.margenExtraTrabajoGrande;

  // "Pierdes" = solo el costo real, sin ganancia
  const normal = redondear(costo * (1 + CONFIG.margenes.normal));
  $("r-pierdes").textContent = pesos(redondear(costo));
  $("r-normal").textContent = pesos(normal);
  $("r-maximo").textContent = pesos(redondear(costo * (1 + CONFIG.margenes.maximo)));

  const dTxt = (n) => String(Math.round(n * 100) / 100);
  $("r-dias").textContent = conOtros
    ? `Días usados en la cuenta: ${dTxt(dias)} (${dTxt(diasEscritos)} + ${Math.round(CONFIG.colchonInterrupciones * 100)}% por otros pedidos)`
    : `Días usados en la cuenta: ${dTxt(dias)}`;

  $("grande").hidden = !esGrande;
  if (esGrande) {
    [["anticipo", "Anticipo"], ["avance", "Avance"], ["entrega", "Entrega"]].forEach(([k, nombre]) => {
      const p = CONFIG.pagos[k];
      $("p-" + k + "-t").textContent = `${nombre} ${Math.round(p * 100)}%`;
      $("p-" + k).textContent = pesos(redondear(normal * p));
    });
  }
  calculoActual.mueble = {
    pantalla: "Mueble",
    datos: [
      ["Material", pesos(material)],
      ["Días que calcula", dTxt(diasEscritos)],
      ["Cómo lo harás", valorDe("modo")],
      ["Cliente", valorDe("cliente")],
      ["Entrega", valorDe("entrega")],
      ["Quién ayuda", quien],
      ...(quien === "Nadie" ? [] : [["Días de ayudantes", dTxt(diasAyudantes)]]),
    ],
    precios: [
      ["Abajo de esto pierdes", redondear(costo)],
      ["Precio normal", normal],
      ["Máximo que puedes pedir", redondear(costo * (1 + CONFIG.margenes.maximo))],
    ],
    normal,
  };
  $("resultado").hidden = false;
  $("resultado").scrollIntoView({ behavior: "smooth", block: "start" });
}

function nuevo() {
  $("material").value = "";
  $("dias").value = 1;
  $("dias-ayudantes").value = 0;
  document.querySelectorAll("[data-grupo] .opciones").forEach((grupo) => {
    grupo.querySelectorAll("button").forEach((b) => b.classList.remove("activo"));
    const inicial = { cliente: "Normal", quien: "Nadie", modo: "De corrido" }[grupo.parentElement.dataset.grupo] || "No";
    grupo.querySelector(`[data-valor="${inicial}"]`).classList.add("activo");
  });
  $("aviso").textContent = "";
  $("resultado").hidden = true;
  calculoActual.mueble = null;
  guardarMueble.reiniciar();
}

$("ejemplo").hidden = !CONFIG.ejemploActivo;

$("calcular").onclick = calcular;
$("nuevo").onclick = nuevo;

// Pantallas: Mueble / Puertas / Ajustes
let pantallaActual = "mueble";
function mostrar(pantalla) {
  pantallaActual = pantalla;
  const enAjustes = pantalla === "ajustes";
  document.querySelector(".pestanas").hidden = enAjustes;
  document.querySelectorAll(".pestanas button").forEach((b) => b.classList.toggle("activo", b.dataset.pantalla === pantalla));
  $("pantalla-mueble").hidden = pantalla !== "mueble";
  $("pantalla-puertas").hidden = pantalla !== "puertas";
  $("pantalla-historial").hidden = pantalla !== "historial";
  $("pantalla-ajustes").hidden = !enAjustes;
  $("sin-ajustes").hidden = enAjustes || !!leerGuardados();
}
let ultimaPestana = "mueble";
document.querySelector(".pestanas").addEventListener("click", (e) => {
  const boton = e.target.closest("button");
  if (!boton) return;
  ultimaPestana = boton.dataset.pantalla;
  mostrar(ultimaPestana);
  if (ultimaPestana === "historial") abrirHistorial();
});

$("p-material").value = CONFIG.puertas.materialPorPuerta;

function calcularPuertas() {
  calculoActual.puertas = null;
  const P = CONFIG.puertas;
  const cantidad = parseInt($("p-cantidad").value, 10);
  const material = parseFloat($("p-material").value);
  if (isNaN(cantidad) || cantidad < 1) {
    $("p-aviso").textContent = "Escribe cuántas puertas";
    $("p-resultado").hidden = true;
    return;
  }
  if (isNaN(material) || material < 0) {
    $("p-aviso").textContent = "Escribe el material por puerta";
    $("p-resultado").hidden = true;
    return;
  }
  $("p-aviso").textContent = "";

  const diasCarpintero =
    cantidad * P.diasCarpinteriaPorPuerta + (valorDe("instalada") === "Sí" ? P.diasInstalacion : 0);
  const diasBarniz = cantidad * P.diasBarnizPorPuerta;
  const total =
    cantidad * material +
    diasCarpintero * CONFIG.valorDiaTrabajo +
    diasBarniz * CONFIG.pagoDiarioAbuelo +
    (diasCarpintero + diasBarniz) * CONFIG.luzPorDia +
    CONFIG.entrega.Cerca;
  const porPuerta = total / cantidad;

  const conDescuento = cantidad >= P.desdePuertasDescuento;
  const precio = P.precioNormal - (conDescuento ? P.descuentoPorPuerta : 0);
  const margen = porPuerta > 0 ? (precio - porPuerta) / porPuerta : 0;

  $("pr-total").textContent = pesos(redondear(total));
  $("pr-costo-puerta").textContent = pesos(redondear(porPuerta));
  $("pr-precio").textContent = pesos(precio);
  $("pr-descuento").hidden = !conDescuento;
  $("pr-descuento").textContent = `Descuento de ${pesos(P.descuentoPorPuerta)} por puerta (${cantidad} puertas)`;
  const bajo = margen < P.margenMinimo;
  const sobra = precio * cantidad - redondear(total); // precio del pedido menos costo total
  const aviso = $("pr-margen");
  aviso.classList.remove("ok", "cafe");
  if (!bajo) {
    aviso.textContent = `Margen: ${(margen * 100).toFixed(1)}%`;
    aviso.classList.add("ok");
  } else if (sobra >= 0) {
    aviso.textContent =
      `Con este pedido te quedan ${pesos(sobra)} de ganancia sobre tu sueldo. ` +
      `Un día extra de trabajo cuesta ${pesos(CONFIG.valorDiaTrabajo)} y se come esa ganancia.`;
    aviso.classList.add("cafe");
  } else {
    aviso.textContent = "Con este precio pierdes dinero";
  }
  calculoActual.puertas = {
    pantalla: "Puertas",
    datos: [
      ["Cantidad de puertas", String(cantidad)],
      ["Material por puerta", pesos(material)],
      ["Instalada", valorDe("instalada")],
    ],
    precios: [
      ["Costo total", redondear(total)],
      ["Costo por puerta", redondear(porPuerta)],
      ["Precio normal por puerta", precio],
    ],
    normal: precio * cantidad, // precio normal de todo el pedido
  };
  $("p-resultado").hidden = false;
  $("p-resultado").scrollIntoView({ behavior: "smooth", block: "start" });
}

$("p-calcular").onclick = calcularPuertas;
$("p-nuevo").onclick = () => {
  $("p-cantidad").value = "";
  $("p-material").value = CONFIG.puertas.materialPorPuerta;
  const grupo = document.querySelector('[data-grupo="instalada"] .opciones');
  grupo.querySelectorAll("button").forEach((b) => b.classList.toggle("activo", b.dataset.valor === "No"));
  $("p-aviso").textContent = "";
  $("p-resultado").hidden = true;
  calculoActual.puertas = null;
  guardarPuertas.reiniciar();
};

// Pantalla de Ajustes
const camposDiv = $("ajustes-campos");
CAMPOS_AJUSTES.forEach(([ruta, etiqueta]) => {
  const label = document.createElement("label");
  label.className = "campo";
  label.innerHTML = `<span class="titulo"></span><input type="number" inputmode="decimal" min="0" step="any" data-ruta="${ruta}">`;
  label.querySelector(".titulo").textContent = etiqueta;
  camposDiv.appendChild(label);
});

const redondeaDec = (n) => Math.round(n * 1e6) / 1e6;

function llenarAjustes(fuente) {
  CAMPOS_AJUSTES.forEach(([ruta, , factor]) => {
    camposDiv.querySelector(`[data-ruta="${ruta}"]`).value = redondeaDec(leerRuta(fuente, ruta) * factor);
  });
}

function abrirAjustes() {
  llenarAjustes(CONFIG);
  $("ajustes-aviso").textContent = "";
  mostrar("ajustes");
  window.scrollTo(0, 0);
}

$("a-guardar").onclick = () => {
  const guardados = {};
  for (const [ruta, etiqueta, factor] of CAMPOS_AJUSTES) {
    const v = parseFloat(camposDiv.querySelector(`[data-ruta="${ruta}"]`).value.replace(",", "."));
    if (isNaN(v) || v < 0) {
      $("ajustes-aviso").textContent = `Revisa: ${etiqueta}`;
      return;
    }
    guardados[ruta] = redondeaDec(v / factor);
  }
  try {
    localStorage.setItem(CLAVE_AJUSTES, JSON.stringify(guardados));
  } catch (e) {
    $("ajustes-aviso").textContent = "No se pudo guardar en este navegador";
    return;
  }
  aplicarGuardados(guardados);
  $("p-material").value = CONFIG.puertas.materialPorPuerta;
  mostrar(ultimaPestana);
};

$("a-cerrar").onclick = () => mostrar(ultimaPestana);

// Restaurar: pide un segundo toque para no borrar por error
let confirmarRestaurar = null;
$("a-restaurar").onclick = () => {
  if (!confirmarRestaurar) {
    $("a-restaurar").textContent = "¿Seguro? Toca otra vez";
    confirmarRestaurar = setTimeout(() => {
      confirmarRestaurar = null;
      $("a-restaurar").textContent = "Restaurar";
    }, 4000);
    return;
  }
  clearTimeout(confirmarRestaurar);
  confirmarRestaurar = null;
  $("a-restaurar").textContent = "Restaurar";
  try { localStorage.removeItem(CLAVE_AJUSTES); } catch (e) {}
  aplicarGuardados(null);
  llenarAjustes(CONFIG);
  $("p-material").value = CONFIG.puertas.materialPorPuerta;
  $("ajustes-aviso").textContent = "";
};

// Toque largo (2 segundos) sobre el título abre Ajustes
let timerToque = null;
const cancelarToque = () => { clearTimeout(timerToque); timerToque = null; };
$("titulo").addEventListener("pointerdown", () => {
  cancelarToque();
  timerToque = setTimeout(() => { timerToque = null; abrirAjustes(); }, 2000);
});
["pointerup", "pointerleave", "pointercancel"].forEach((ev) => $("titulo").addEventListener(ev, cancelarToque));
$("titulo").addEventListener("contextmenu", (e) => e.preventDefault());

// ---- Historial de cotizaciones: clave aparte de Ajustes, Restaurar no la toca ----
const CLAVE_HISTORIAL = "calculadora-historial";
const ESTADOS = ["Aceptado", "Pendiente", "No se concretó"];
const CLASE_ESTADO = { "Aceptado": "aceptado", "Pendiente": "pendiente", "No se concretó": "nose" };
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function leerHistorial() {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE_HISTORIAL));
    return Array.isArray(lista) ? lista : [];
  } catch (e) {
    return [];
  }
}
function escribirHistorial(lista) {
  try {
    localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(lista));
    return true;
  } catch (e) {
    return false;
  }
}
function fechaTexto(iso) {
  const f = new Date(iso);
  if (isNaN(f)) return "";
  return `${f.getDate()} ${MESES[f.getMonth()]} ${f.getFullYear()}`;
}
// Precio que diste, o el precio normal si no se puso
const precioDe = (c) => (typeof c.precioDado === "number" ? c.precioDado : c.normal);
const numeroOpcional = (txt) => {
  const v = parseFloat(String(txt).replace(",", "."));
  return isNaN(v) || v < 0 ? null : v;
};

// Sección "Guardar cotización" debajo de cada resultado
function crearGuardar(contenedorId, clave) {
  const sec = document.createElement("div");
  sec.className = "guardar-cot";
  sec.innerHTML = `
    <h2>Guardar cotización</h2>
    <p class="nota-recalculo" hidden></p>
    <label class="campo"><span class="titulo">Nombre del cliente</span>
      <input type="text" class="g-cliente" placeholder="Nombre o apodo" autocomplete="off"></label>
    <label class="campo"><span class="titulo">Qué mueble</span>
      <input type="text" class="g-mueble" autocomplete="off"></label>
    <label class="campo"><span class="titulo">Precio que diste ($) (opcional)</span>
      <input type="number" class="g-precio" inputmode="numeric" min="0" placeholder="0"></label>
    <button type="button" class="principal ancho">GUARDAR</button>
    <p class="aviso-g" role="alert"></p>
    <div class="borrar-anterior" hidden>
      <p class="titulo"></p>
      <div class="acciones">
        <button type="button" class="b-si">Sí, borrar la anterior</button>
        <button type="button" class="secundario b-no">No, dejarla</button>
      </div>
    </div>`;
  $(contenedorId).appendChild(sec);
  const aviso = sec.querySelector(".aviso-g");
  const nota = sec.querySelector(".nota-recalculo");
  const pregunta = sec.querySelector(".borrar-anterior");

  // Cotización que se está recalculando: no se toca hasta que se confirme borrarla
  let anterior = null;
  const reiniciar = () => {
    anterior = null;
    nota.hidden = true;
    pregunta.hidden = true;
  };
  const cerrarPregunta = (texto) => {
    pregunta.hidden = true;
    aviso.style.color = "#2e7d32";
    aviso.textContent = texto;
  };
  sec.querySelector(".b-si").onclick = () => {
    const id = pregunta.dataset.id;
    if (escribirHistorial(leerHistorial().filter((c) => c.id !== id))) cerrarPregunta("Cotización anterior borrada");
    else cerrarPregunta("No se pudo borrar en este navegador");
  };
  sec.querySelector(".b-no").onclick = () => cerrarPregunta("La cotización anterior se quedó guardada");
  sec.querySelector("button").onclick = () => {
    const calculo = calculoActual[clave];
    const cliente = sec.querySelector(".g-cliente").value.trim();
    const mueble = sec.querySelector(".g-mueble").value.trim();
    aviso.style.color = "#b00020";
    if (!calculo) { aviso.textContent = "Calcula primero"; return; }
    if (!cliente) { aviso.textContent = "Escribe el nombre del cliente"; return; }
    if (!mueble) { aviso.textContent = "Escribe qué mueble es"; return; }
    const dado = numeroOpcional(sec.querySelector(".g-precio").value);
    const ahora = new Date();
    const lista = leerHistorial();
    lista.push({
      id: ahora.getTime().toString(36) + Math.random().toString(36).slice(2, 6),
      fecha: ahora.toISOString(),
      cliente,
      mueble,
      pantalla: calculo.pantalla,
      datos: calculo.datos,
      precios: calculo.precios,
      normal: calculo.normal,
      precioDado: dado,
      estado: "Pendiente",
    });
    if (!escribirHistorial(lista)) { aviso.textContent = "No se pudo guardar en este navegador"; return; }
    sec.querySelector(".g-cliente").value = "";
    sec.querySelector(".g-mueble").value = "";
    sec.querySelector(".g-precio").value = "";
    aviso.style.color = "#2e7d32";
    aviso.textContent = `Guardado (${fechaTexto(ahora.toISOString())})`;
    pregunta.hidden = true;
    if (anterior) {
      pregunta.dataset.id = anterior.id;
      pregunta.querySelector(".titulo").textContent = `¿Borrar la cotización anterior de ${anterior.cliente}?`;
      pregunta.hidden = false;
    }
    nota.hidden = true;
    anterior = null;
  };
  return {
    reiniciar,
    // Prepara la sección para guardar el recálculo de la cotización c
    recalcular(c) {
      reiniciar();
      anterior = { id: c.id, cliente: c.cliente };
      aviso.textContent = "";
      sec.querySelector(".g-cliente").value = c.cliente;
      sec.querySelector(".g-mueble").value = c.mueble;
      sec.querySelector(".g-precio").value = "";
      nota.textContent = `Recalculando la cotización de ${c.cliente} del ${fechaTexto(c.fecha)}. Se guarda como una nueva.`;
      nota.hidden = false;
    },
  };
}
const guardarMueble = crearGuardar("resultado", "mueble");
const guardarPuertas = crearGuardar("p-resultado", "puertas");

// Lista y resumen
function abrirHistorial() {
  $("h-lista-vista").hidden = false;
  $("h-detalle-vista").hidden = true;
  $("h-aviso").textContent = "";
  pintarHistorial();
  window.scrollTo(0, 0);
}

function pintarHistorial() {
  const todas = leerHistorial();
  const cuenta = (e) => todas.filter((c) => c.estado === e).length;
  $("h-resumen").textContent =
    `${todas.length} cotizaciones · ${cuenta("Aceptado")} aceptadas · ${cuenta("No se concretó")} no se concretaron`;

  const q = $("h-buscar").value.trim().toLowerCase();
  const lista = todas
    .filter((c) => c.cliente.toLowerCase().includes(q))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const caja = $("h-lista");
  caja.innerHTML = "";
  if (!lista.length) {
    const p = document.createElement("p");
    p.className = "vacio";
    p.textContent = todas.length ? "No hay cotizaciones con ese nombre" : "Todavía no hay cotizaciones guardadas";
    caja.appendChild(p);
    return;
  }
  lista.forEach((c) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tarjeta";
    b.innerHTML = `<span class="t-fila"><span class="t-cliente"></span><span class="t-precio"></span></span>
      <span class="t-sub t-mueble"></span><span class="t-fila"><span class="t-sub t-fecha"></span><span class="estado"></span></span>`;
    b.querySelector(".t-cliente").textContent = c.cliente;
    b.querySelector(".t-precio").textContent = pesos(precioDe(c));
    b.querySelector(".t-mueble").textContent = c.mueble;
    b.querySelector(".t-fecha").textContent = fechaTexto(c.fecha);
    const est = b.querySelector(".estado");
    est.textContent = c.estado;
    est.classList.add(CLASE_ESTADO[c.estado] || "pendiente");
    b.onclick = () => abrirDetalle(c.id);
    caja.appendChild(b);
  });
}
$("h-buscar").addEventListener("input", pintarHistorial);

// Detalle
let detalleId = null;
function pintarEncabezado(c) {
  $("d-cliente").textContent = c.cliente;
  $("d-mueble").textContent = `${c.mueble} (${c.pantalla})`;
}
function abrirDetalle(id) {
  const c = leerHistorial().find((x) => x.id === id);
  if (!c) return abrirHistorial();
  detalleId = id;
  $("h-lista-vista").hidden = true;
  $("h-detalle-vista").hidden = false;
  $("d-aviso").textContent = "";
  reiniciarBorrar();
  $("d-edicion").hidden = true;
  $("d-editar").hidden = false;
  pintarEncabezado(c);
  $("d-fecha").textContent = fechaTexto(c.fecha);
  const filas = (div, items, formato) => {
    div.innerHTML = "";
    items.forEach(([k, v]) => {
      const f = document.createElement("div");
      f.className = "dato";
      f.innerHTML = "<span></span><strong></strong>";
      f.firstChild.textContent = k;
      f.lastChild.textContent = formato(v);
      div.appendChild(f);
    });
  };
  filas($("d-datos"), c.datos, (v) => v);
  filas($("d-precios"), c.precios, (v) => pesos(v));
  $("d-precio").value = typeof c.precioDado === "number" ? c.precioDado : "";
  pintarEstados(c.estado);
  window.scrollTo(0, 0);
}
function pintarEstados(estado) {
  $("d-estados").querySelectorAll("button").forEach((b) => {
    b.className = "";
    if (b.dataset.estado === estado) b.classList.add("activo", "e-" + CLASE_ESTADO[estado]);
  });
}
function cambiarCotizacion(cambios) {
  const lista = leerHistorial();
  const c = lista.find((x) => x.id === detalleId);
  if (!c) return false;
  Object.assign(c, cambios);
  return escribirHistorial(lista);
}
$("d-estados").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (cambiarCotizacion({ estado: b.dataset.estado })) pintarEstados(b.dataset.estado);
  else $("d-aviso").textContent = "No se pudo guardar en este navegador";
});
$("d-guardar-precio").onclick = () => {
  const dado = numeroOpcional($("d-precio").value);
  const ok = cambiarCotizacion({ precioDado: dado });
  $("d-aviso").style.color = ok ? "#2e7d32" : "#b00020";
  $("d-aviso").textContent = ok ? "Precio guardado" : "No se pudo guardar en este navegador";
};
$("h-volver").onclick = abrirHistorial;

// Recalcular: abre la calculadora con los datos de la cotización; la original no se toca
const aNumero = (txt) => parseFloat(String(txt).replace(/[^0-9.]/g, ""));
function elegirOpcion(grupo, valor) {
  const botones = [...document.querySelectorAll(`[data-grupo="${grupo}"] .opciones button`)];
  const elegido = botones.find((b) => b.dataset.valor === valor);
  if (!elegido) return;
  botones.forEach((b) => b.classList.toggle("activo", b === elegido));
}
$("d-recalcular").onclick = () => {
  const c = leerHistorial().find((x) => x.id === detalleId);
  if (!c) return abrirHistorial();
  const d = new Map(c.datos);
  const aviso = (txt) => { $("d-aviso").style.color = "#b00020"; $("d-aviso").textContent = txt; };
  if (c.pantalla === "Puertas") {
    const cantidad = aNumero(d.get("Cantidad de puertas"));
    const material = aNumero(d.get("Material por puerta"));
    if (isNaN(cantidad) || isNaN(material)) return aviso("Esta cotización no tiene los datos para recalcular");
    $("p-nuevo").onclick();
    $("p-cantidad").value = cantidad;
    $("p-material").value = material;
    elegirOpcion("instalada", d.get("Instalada"));
    ultimaPestana = "puertas";
    mostrar("puertas");
    calcularPuertas();
    guardarPuertas.recalcular(c);
  } else {
    const material = aNumero(d.get("Material"));
    const dias = aNumero(d.get("Días que calcula"));
    if (isNaN(material) || isNaN(dias)) return aviso("Esta cotización no tiene los datos para recalcular");
    nuevo();
    $("material").value = material;
    $("dias").value = dias;
    elegirOpcion("modo", d.get("Cómo lo harás"));
    elegirOpcion("cliente", d.get("Cliente"));
    elegirOpcion("entrega", d.get("Entrega"));
    elegirOpcion("quien", d.get("Quién ayuda"));
    $("dias-ayudantes").value = d.has("Días de ayudantes") ? aNumero(d.get("Días de ayudantes")) : 0;
    ultimaPestana = "mueble";
    mostrar("mueble");
    calcular();
    guardarMueble.recalcular(c);
  }
};

// Editar: solo cliente y mueble; fecha, precios, estado y precio dado no se tocan
function cerrarEdicion() {
  $("d-edicion").hidden = true;
  $("d-editar").hidden = false;
  $("d-e-aviso").textContent = "";
}
$("d-editar").onclick = () => {
  const c = leerHistorial().find((x) => x.id === detalleId);
  if (!c) return abrirHistorial();
  $("d-e-cliente").value = c.cliente;
  $("d-e-mueble").value = c.mueble;
  $("d-e-aviso").textContent = "";
  $("d-edicion").hidden = false;
  $("d-editar").hidden = true;
  reiniciarBorrar();
  $("d-e-cliente").focus();
};
$("d-e-cancelar").onclick = cerrarEdicion;
$("d-e-guardar").onclick = () => {
  const cliente = $("d-e-cliente").value.trim();
  const mueble = $("d-e-mueble").value.trim();
  $("d-e-aviso").style.color = "#b00020";
  if (!cliente) { $("d-e-aviso").textContent = "Escribe el nombre del cliente"; return; }
  if (!mueble) { $("d-e-aviso").textContent = "Escribe qué mueble es"; return; }
  if (!cambiarCotizacion({ cliente, mueble })) {
    $("d-e-aviso").textContent = "No se pudo guardar en este navegador";
    return;
  }
  pintarEncabezado(leerHistorial().find((x) => x.id === detalleId));
  cerrarEdicion();
  $("d-aviso").style.color = "#2e7d32";
  $("d-aviso").textContent = "Cambios guardados";
};

// Borrar: pide un segundo toque, como Restaurar
let confirmarBorrar = null;
function reiniciarBorrar() {
  clearTimeout(confirmarBorrar);
  confirmarBorrar = null;
  $("d-borrar").textContent = "Borrar";
}
$("d-borrar").onclick = () => {
  if (!confirmarBorrar) {
    $("d-borrar").textContent = "¿Seguro? Toca otra vez";
    confirmarBorrar = setTimeout(reiniciarBorrar, 4000);
    return;
  }
  reiniciarBorrar();
  escribirHistorial(leerHistorial().filter((c) => c.id !== detalleId));
  abrirHistorial();
};

// Respaldo
$("h-copiar").onclick = async () => {
  const texto = JSON.stringify(leerHistorial());
  $("h-aviso").style.color = "#2e7d32";
  try {
    await navigator.clipboard.writeText(texto);
    $("h-aviso").textContent = "Respaldo copiado";
  } catch (e) {
    // Sin permiso de portapapeles: el texto queda en el campo para copiarlo a mano
    $("h-pegar").value = texto;
    $("h-pegar").select();
    $("h-aviso").textContent = "Copia el texto del campo";
  }
};
$("h-restaurar").onclick = () => {
  $("h-aviso").style.color = "#b00020";
  let nuevas;
  try {
    nuevas = JSON.parse($("h-pegar").value.trim());
  } catch (e) {
    nuevas = null;
  }
  const valida = (c) => c && typeof c.id === "string" && typeof c.cliente === "string" &&
    typeof c.mueble === "string" && typeof c.fecha === "string" && typeof c.normal === "number" &&
    ESTADOS.includes(c.estado) && Array.isArray(c.datos) && Array.isArray(c.precios);
  if (!Array.isArray(nuevas) || !nuevas.length || !nuevas.every(valida)) {
    $("h-aviso").textContent = "Ese texto no es un respaldo válido";
    return;
  }
  // Se suman las que no existen; las que ya están se quedan como están
  const lista = leerHistorial();
  const ids = new Set(lista.map((c) => c.id));
  const agregadas = nuevas.filter((c) => !ids.has(c.id));
  if (!escribirHistorial(lista.concat(agregadas))) {
    $("h-aviso").textContent = "No se pudo guardar en este navegador";
    return;
  }
  $("h-pegar").value = "";
  $("h-aviso").style.color = "#2e7d32";
  $("h-aviso").textContent = `Se agregaron ${agregadas.length} cotizaciones`;
  pintarHistorial();
};

mostrar("mueble");
