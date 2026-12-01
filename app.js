// Estado global de NALDO GRAFIC Vector Pro
const state = {
  originalImage: null,
  aspectRatio: 1,
  lockAspect: true,
  zoom: 1,
  panX: 0,
  panY: 0,
  isDragging: false,
  startX: 0,
  startY: 0,
  showCurves: false,
  selectedPath: null,
  svgElement: null
};

// Elementos del DOM
const fileInput = document.getElementById('fileInput');
const widthCmInput = document.getElementById('widthCm');
const heightCmInput = document.getElementById('heightCm');
const lockAspectBtn = document.getElementById('lockAspectBtn');
const pxResolutionInfo = document.getElementById('pxResolutionInfo');
const svgWrapper = document.getElementById('svgWrapper');
const emptyState = document.getElementById('emptyState');
const canvasStage = document.getElementById('canvasStage');
const processCanvas = document.getElementById('processCanvas');
const ctx = processCanvas.getContext('2d', { willReadFrequently: true });

// Conversión exacta cm a píxeles a 300 DPI (1 pulgada = 2.54 cm)
function cmToPx300Dpi(cm) {
  return Math.round((cm / 2.54) * 300);
}

function updateResolutionLabel() {
  const wCm = parseFloat(widthCmInput.value) || 10;
  const hCm = parseFloat(heightCmInput.value) || 10;
  const wPx = cmToPx300Dpi(wCm);
  const hPx = cmToPx300Dpi(hCm);
  pxResolutionInfo.textContent = `Resolución interna: ${wPx} × ${hPx} px (300 DPI)`;
}

// Control proporcional de centímetros
widthCmInput.addEventListener('input', () => {
  if (state.lockAspect && state.originalImage) {
    const w = parseFloat(widthCmInput.value) || 1;
    heightCmInput.value = (w / state.aspectRatio).toFixed(2);
  }
  updateResolutionLabel();
});

heightCmInput.addEventListener('input', () => {
  if (state.lockAspect && state.originalImage) {
    const h = parseFloat(heightCmInput.value) || 1;
    widthCmInput.value = (h * state.aspectRatio).toFixed(2);
  }
  updateResolutionLabel();
});

lockAspectBtn.addEventListener('click', () => {
  state.lockAspect = !state.lockAspect;
  lockAspectBtn.classList.toggle('active', state.lockAspect);
  lockAspectBtn.textContent = state.lockAspect ? '🔗' : '🔓';
});

// Subir imagen
fileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    const img = new Image();
    img.onload = () => {
      state.originalImage = img;
      state.aspectRatio = img.width / img.height;
      const currentW = parseFloat(widthCmInput.value) || 20;
      heightCmInput.value = (currentW / state.aspectRatio).toFixed(2);
      updateResolutionLabel();
      emptyState.style.display = 'none';
      resetZoom();
      runVectorization();
    };
    img.src = event.target.result;
  };
  reader.readAsDataURL(file);
});

// Eliminación de fondo sólido sin halos semitransparentes
function removeSolidBackground(imageData, targetHex, tolerance) {
  const data = imageData.data;
  const rT = parseInt(targetHex.substr(1, 2), 16);
  const gT = parseInt(targetHex.substr(3, 2), 16);
  const bT = parseInt(targetHex.substr(5, 2), 16);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const dist = Math.sqrt((r - rT) ** 2 + (g - gT) ** 2 + (b - bT) ** 2);

    if (dist <= tolerance) {
      data[i + 3] = 0; // Transparente puro
    } else if (data[i + 3] < 200) {
      data[i + 3] = 0; // Elimina píxeles fantasma/halos
    } else {
      data[i + 3] = 255; // Bordes 100% sólidos
    }
  }
  return imageData;
}

// Motor principal de Vectorización de Precisión
function runVectorization() {
  if (!state.originalImage) return;

  // Escalamos a un tamaño óptimo de trazado de alta nitidez (máx 1200px para trazado rápido y exacto en móvil)
  const maxTraceDim = 1100;
  let traceW = state.originalImage.width;
  let traceH = state.originalImage.height;

  if (traceW > maxTraceDim || traceH > maxTraceDim) {
    if (traceW > traceH) {
      traceH = Math.round((traceH * maxTraceDim) / traceW);
      traceW = maxTraceDim;
    } else {
      traceW = Math.round((traceW * maxTraceDim) / traceH);
      traceH = maxTraceDim;
    }
  }

  processCanvas.width = traceW;
  processCanvas.height = traceH;
  ctx.clearRect(0, 0, traceW, traceH);
  ctx.drawImage(state.originalImage, 0, 0, traceW, traceH);

  let imgData = ctx.getImageData(0, 0, traceW, traceH);

  // Aplicar quitar fondo si está activado
  if (document.getElementById('autoRemoveBgCheck').checked) {
    const tol = parseInt(document.getElementById('bgTolerance').value, 10);
    const targetColor = document.getElementById('bgTargetColor').value;
    imgData = removeSolidBackground(imgData, targetColor, tol);
    ctx.putImageData(imgData, 0, 0);
  }

  // Parámetros del ecualizador
  const numberofcolors = parseInt(document.getElementById('optColors').value, 10);
  const ltres = parseFloat(document.getElementById('optSmooth').value);
  const qtres = parseFloat(document.getElementById('optCorner').value);
  const pathomit = parseInt(document.getElementById('optNoise').value, 10);

  const options = {
    ltres: ltres,
    qtres: qtres,
    pathomit: pathomit,
    colorsampling: 2,
    numberofcolors: numberofcolors,
    mincolorratio: 0,
    colorquantcycles: 5,
    strokewidth: 0,
    linefilter: true,
    scale: 1,
    roundcoords: 2,
    viewbox: true,
    desc: false
  };

  // Generar SVG
  const svgString = ImageTracer.imagedataToSVG(imgData, options);
  svgWrapper.innerHTML = svgString;
  state.svgElement = svgWrapper.querySelector('svg');

  if (state.svgElement) {
    // Limpiar trazados completamente transparentes
    const paths = state.svgElement.querySelectorAll('path');
    paths.forEach((p, idx) => {
      const opacity = p.getAttribute('opacity');
      const fill = p.getAttribute('fill');
      if (opacity === '0' || fill === 'rgba(0,0,0,0)' || fill === 'transparent') {
        p.remove();
      } else {
        p.dataset.layerId = `pieza_${idx + 1}`;
        p.style.cursor = 'pointer';
        // Permitir seleccionar cualquier pieza individual al tocarla
        p.addEventListener('click', (ev) => {
          ev.stopPropagation();
          selectIndividualPath(p);
        });
      }
    });

    buildColorLayersPanel();
  }
}

// Seleccionar pieza individual en el dibujo
function selectIndividualPath(pathEl) {
  if (state.selectedPath) {
    state.selectedPath.classList.remove('selected-path');
  }
  state.selectedPath = pathEl;
  pathEl.classList.add('selected-path');

  const currentFill = rgbToHex(pathEl.getAttribute('fill') || '#000000');
  document.getElementById('selectedInfoText').textContent = `Pieza: ${pathEl.dataset.layerId}`;
  document.getElementById('partColorPicker').value = currentFill;
  document.getElementById('partActions').style.display = 'flex';
}

// Cambiar color de pieza seleccionada
document.getElementById('partColorPicker').addEventListener('input', (e) => {
  if (state.selectedPath) {
    state.selectedPath.setAttribute('fill', e.target.value);
    buildColorLayersPanel();
  }
});

// Eliminar pieza seleccionada
document.getElementById('btnDeletePart').addEventListener('click', () => {
  if (state.selectedPath) {
    state.selectedPath.remove();
    state.selectedPath = null;
    document.getElementById('selectedInfoText').textContent = 'Pieza eliminada';
    document.getElementById('partActions').style.display = 'none';
    buildColorLayersPanel();
  }
});

// Construir lista de capas agrupadas por color
function buildColorLayersPanel() {
  const listContainer = document.getElementById('colorLayersList');
  listContainer.innerHTML = '';
  if (!state.svgElement) return;

  const paths = Array.from(state.svgElement.querySelectorAll('path'));
  const colorGroups = {};

  paths.forEach((p) => {
    const hex = rgbToHex(p.getAttribute('fill') || '#000000');
    if (!colorGroups[hex]) colorGroups[hex] = [];
    colorGroups[hex].push(p);
  });

  Object.keys(colorGroups).forEach((hex, index) => {
    const groupPaths = colorGroups[hex];
    const item = document.createElement('div');
    item.className = 'layer-item';

    item.innerHTML = `
      <div class="layer-left">
        <div class="layer-swatch" style="background:${hex}"></div>
        <div>
          <div style="font-size:12px;font-weight:bold;">Capa Color #${index + 1}</div>
          <div style="font-size:10px;color:#9ca3af;">${groupPaths.length} vectores (${hex})</div>
        </div>
      </div>
      <div class="layer-actions">
        <input type="color" value="${hex}" title="Cambiar color de toda la capa">
        <button class="btn btn-danger" title="Eliminar toda esta capa">🗑️</button>
      </div>
    `;

    // Cambiar color a toda la capa completa
    const colorInput = item.querySelector('input[type="color"]');
    colorInput.addEventListener('input', (e) => {
      const newColor = e.target.value;
      groupPaths.forEach(p => p.setAttribute('fill', newColor));
      item.querySelector('.layer-swatch').style.background = newColor;
    });

    // Eliminar toda la capa completa
    const delBtn = item.querySelector('button');
    delBtn.addEventListener('click', () => {
      groupPaths.forEach(p => p.remove());
      buildColorLayersPanel();
    });

    listContainer.appendChild(item);
  });
}

// Utilidad convertir RGB a HEX
function rgbToHex(colorStr) {
  if (colorStr.startsWith('#')) return colorStr.length === 7 ? colorStr : '#000000';
  const match = colorStr.match(/\d+/g);
  if (!match || match.length < 3) return '#000000';
  return '#' + match.slice(0, 3).map(x => parseInt(x).toString(16).padStart(2, '0')).join('');
}

// Eventos de Ecualizador
['optColors', 'optSmooth', 'optNoise', 'optCorner', 'bgTolerance'].forEach(id => {
  const el = document.getElementById(id);
  el.addEventListener('input', () => {
    if (id === 'optColors') document.getElementById('valColors').textContent = el.value;
    if (id === 'optSmooth') document.getElementById('valSmooth').textContent = el.value;
    if (id === 'optNoise') document.getElementById('valNoise').textContent = el.value + ' px';
    if (id === 'optCorner') document.getElementById('valCorner').textContent = el.value;
    if (id === 'bgTolerance') document.getElementById('valBgTol').textContent = el.value;
  });
});

document.getElementById('btnVectorize').addEventListener('click', runVectorization);
document.getElementById('btnApplyBgRemove').addEventListener('click', () => {
  document.getElementById('autoRemoveBgCheck').checked = true;
  runVectorization();
});

// Botón opcional: Ver malla de curvas y nodos
document.getElementById('toggleCurvesBtn').addEventListener('click', (e) => {
  state.showCurves = !state.showCurves;
  svgWrapper.classList.toggle('show-curves', state.showCurves);
  e.target.classList.toggle('active-curves', state.showCurves);
});

// Controles de Zoom y Arrastre (Pan)
function updateTransform() {
  svgWrapper.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
  document.getElementById('zoomLevelText').textContent = Math.round(state.zoom * 100) + '%';
}

function resetZoom() {
  state.zoom = 1;
  state.panX = 0;
  state.panY = 0;
  updateTransform();
}

document.getElementById('zoomInBtn').addEventListener('click', () => {
  state.zoom = Math.min(state.zoom + 0.35, 8);
  updateTransform();
});

document.getElementById('zoomOutBtn').addEventListener('click', () => {
  state.zoom = Math.max(state.zoom - 0.35, 0.3);
  updateTransform();
});

document.getElementById('zoomResetBtn').addEventListener('click', resetZoom);

// Arrastrar con el dedo o ratón para inspeccionar detalles
canvasStage.addEventListener('pointerdown', (e) => {
  if (e.target.tagName === 'path') return;
  state.isDragging = true;
  state.startX = e.clientX - state.panX;
  state.startY = e.clientY - state.panY;
});

window.addEventListener('pointermove', (e) => {
  if (!state.isDragging) return;
  state.panX = e.clientX - state.startX;
  state.panY = e.clientY - state.startY;
  updateTransform();
});

window.addEventListener('pointerup', () => {
  state.isDragging = false;
});

// Cambio de pestañas
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

// Exportar SVG Vectorial con medidas exactas en centímetros (compatible con CorelDRAW)
document.getElementById('btnDownloadSvg').addEventListener('click', () => {
  if (!state.svgElement) return alert('Primero sube y vectoriza una imagen.');

  const cloneSvg = state.svgElement.cloneNode(true);
  cloneSvg.querySelectorAll('path').forEach(p => p.classList.remove('selected-path'));

  const wCm = parseFloat(widthCmInput.value) || 20;
  const hCm = parseFloat(heightCmInput.value) || 20;
  cloneSvg.setAttribute('width', `${wCm}cm`);
  cloneSvg.setAttribute('height', `${hCm}cm`);

  const serializer = new XMLSerializer();
  const svgBlob = new Blob([serializer.serializeToString(cloneSvg)], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `NALDO_GRAFIC_${wCm}x${hCm}cm.svg`;
  link.click();
  URL.revokeObjectURL(url);
});

// Guardar en Galería Local en PNG transparente a 300 DPI exactos
document.getElementById('btnSaveGallery').addEventListener('click', async () => {
  if (!state.svgElement) return alert('Primero sube y vectoriza una imagen.');

  const cloneSvg = state.svgElement.cloneNode(true);
  cloneSvg.querySelectorAll('path').forEach(p => p.classList.remove('selected-path'));

  const wCm = parseFloat(widthCmInput.value) || 20;
  const hCm = parseFloat(heightCmInput.value) || 20;
  const wPx = cmToPx300Dpi(wCm);
  const hPx = cmToPx300Dpi(hCm);

  cloneSvg.setAttribute('width', wPx);
  cloneSvg.setAttribute('height', hPx);

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(cloneSvg);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = async () => {
    const outCanvas = document.createElement('canvas');
    outCanvas.width = wPx;
    outCanvas.height = hPx;
    const outCtx = outCanvas.getContext('2d');
    outCtx.clearRect(0, 0, wPx, hPx);
    outCtx.drawImage(img, 0, 0, wPx, hPx);

    outCanvas.toBlob(async (blob) => {
      const fileName = `NALDO_GRAFIC_${wCm}x${hCm}cm_300DPI.png`;
      const file = new File([blob], fileName, { type: 'image/png' });

      // Si el teléfono soporta compartir directo a Galería / Fotos
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'Vectorizado NALDO GRAFIC',
            text: `Diseño listo ${wCm}x${hCm} cm a 300 DPI`
          });
          return;
        } catch (err) {
          // Si cancela el menú compartir, procede a descarga directa
        }
      }

      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(dlUrl);
    }, 'image/png');

    URL.revokeObjectURL(url);
  };
  img.src = url;
});
