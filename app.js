// Estado global de la aplicación NG Vector Studio
const state = {
  originalImage: null,
  aspectRatio: 1,
  widthCm: 20,
  heightCm: 20,
  dpi: 300,
  zoom: 1,
  pickColorMode: false,
  selectedPath: null,
  selectedColorGroup: null,
  showingOriginalOnly: false
};

// Elementos DOM
const uploadInput = document.getElementById('uploadInput');
const originalCanvas = document.getElementById('originalCanvas');
const ctx = originalCanvas.getContext('2d', { willReadFrequently: true });
const vectorContainer = document.getElementById('vectorContainer');
const artboard = document.getElementById('artboard');
const statusBar = document.getElementById('statusBar');

// Inicializar tamaño por defecto del lienzo (20x20 cm escalado en pantalla)
function updateArtboardPreviewSize() {
  const maxW = window.innerWidth * 0.82;
  const maxH = window.innerHeight * 0.48;
  let dispW = state.widthCm * 20;
  let dispH = state.heightCm * 20;
  const scale = Math.min(maxW / dispW, maxH / dispH, 1.5);
  artboard.style.width = `${Math.round(dispW * scale)}px`;
  artboard.style.height = `${Math.round(dispH * scale)}px`;
  updateStatus();
}

function updateStatus(extra = '') {
  const pxW = Math.round((state.widthCm / 2.54) * state.dpi);
  const pxH = Math.round((state.heightCm / 2.54) * state.dpi);
  statusBar.textContent = `${extra ? extra + ' • ' : ''}Tamaño: ${state.widthCm} x ${state.heightCm} cm (${pxW} x ${pxH} px @ 300 DPI)`;
}

// 1. SUBIR IMAGEN AL LIENZO
uploadInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (event) => {
    const img = new Image();
    img.onload = () => {
      state.originalImage = img;
      state.aspectRatio = img.width / img.height;
      state.heightCm = +(state.widthCm / state.aspectRatio).toFixed(1);
      document.getElementById('heightCm').value = state.heightCm;

      drawOriginalToCanvas();
      vectorContainer.innerHTML = '';
      document.getElementById('layersList').innerHTML = '<p class="empty-msg">Presiona "Convertir a Curvas y Vectores" para generar capas.</p>';
      updateArtboardPreviewSize();
      updateStatus('Imagen cargada');
    };
    img.src = event.target.result;
  };
  reader.readAsDataURL(file);
});

function drawOriginalToCanvas() {
  if (!state.originalImage) return;
  // Resolución interna óptima para trazado limpio sin bordes dentados
  const maxDim = 1200;
  let w = state.originalImage.width;
  let h = state.originalImage.height;
  if (w > maxDim || h > maxDim) {
    const ratio = Math.min(maxDim / w, maxDim / h);
    w = Math.round(w * ratio);
    h = Math.round(h * ratio);
  }
  originalCanvas.width = w;
  originalCanvas.height = h;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(state.originalImage, 0, 0, w, h);
  originalCanvas.style.opacity = '1';
}

// 2. CONTROL DE MEDIDAS EN CENTÍMETROS
const widthCmInput = document.getElementById('widthCm');
const heightCmInput = document.getElementById('heightCm');
const lockRatioInput = document.getElementById('lockRatio');

widthCmInput.addEventListener('input', () => {
  if (lockRatioInput.checked && state.aspectRatio) {
    heightCmInput.value = +(parseFloat(widthCmInput.value || 1) / state.aspectRatio).toFixed(1);
  }
});

heightCmInput.addEventListener('input', () => {
  if (lockRatioInput.checked && state.aspectRatio) {
    widthCmInput.value = +(parseFloat(heightCmInput.value || 1) * state.aspectRatio).toFixed(1);
  }
});

document.getElementById('applySizeBtn').addEventListener('click', () => {
  state.widthCm = Math.max(0.5, parseFloat(widthCmInput.value) || 20);
  state.heightCm = Math.max(0.5, parseFloat(heightCmInput.value) || 20);
  updateArtboardPreviewSize();
});

// 3. ZOOM Y VISTA PREVIA DE DETALLES
function applyZoom() {
  artboard.style.transform = `scale(${state.zoom})`;
  document.getElementById('zoomLevel').textContent = `${Math.round(state.zoom * 100)}%`;
}

document.getElementById('zoomInBtn').addEventListener('click', () => {
  state.zoom = Math.min(state.zoom + 0.25, 5);
  applyZoom();
});

document.getElementById('zoomOutBtn').addEventListener('click', () => {
  state.zoom = Math.max(state.zoom - 0.25, 0.5);
  applyZoom();
});

document.getElementById('zoomResetBtn').addEventListener('click', () => {
  state.zoom = 1;
  applyZoom();
});

document.getElementById('toggleViewBtn').addEventListener('click', (e) => {
  state.showingOriginalOnly = !state.showingOriginalOnly;
  vectorContainer.style.display = state.showingOriginalOnly ? 'none' : 'block';
  originalCanvas.style.opacity = state.showingOriginalOnly ? '1' : (vectorContainer.innerHTML ? '0' : '1');
  e.target.textContent = state.showingOriginalOnly ? '✒️ Ver Vector' : '👁️ Ver Original';
});

// 4. ELIMINAR FONDO (AUTOMÁTICO Y POR TOQUE DE COLOR)
function removeColorFromCanvas(targetR, targetG, targetB, tolerance) {
  if (!state.originalImage) return;
  const imgData = ctx.getImageData(0, 0, originalCanvas.width, originalCanvas.height);
  const data = imgData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const dist = Math.sqrt((r - targetR) ** 2 + (g - targetG) ** 2 + (b - targetB) ** 2);
    if (dist <= tolerance) {
      data[i + 3] = 0; // Transparente puro sin halos
    }
  }
  ctx.putImageData(imgData, 0, 0);
  updateStatus('Fondo eliminado');
}

document.getElementById('removeBgAutoBtn').addEventListener('click', () => {
  if (!state.originalImage) return alert('Primero sube una imagen.');
  // Toma el color de la esquina superior izquierda como fondo
  const corner = ctx.getImageData(0, 0, 1, 1).data;
  const tol = parseInt(document.getElementById('bgTolerance').value, 10);
  removeColorFromCanvas(corner[0], corner[1], corner[2], tol);
});

document.getElementById('pickBgColorBtn').addEventListener('click', () => {
  if (!state.originalImage) return alert('Primero sube una imagen.');
  state.pickColorMode = true;
  vectorContainer.style.pointerEvents = 'none';
  originalCanvas.style.opacity = '1';
  updateStatus('Toca sobre la imagen el color de fondo que deseas borrar');
});

originalCanvas.addEventListener('click', (e) => {
  if (!state.pickColorMode) return;
  const rect = originalCanvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - rect.left) / rect.width) * originalCanvas.width);
  const y = Math.floor(((e.clientY - rect.top) / rect.height) * originalCanvas.height);
  const pixel = ctx.getImageData(x, y, 1, 1).data;
  const tol = parseInt(document.getElementById('bgTolerance').value, 10);
  removeColorFromCanvas(pixel[0], pixel[1], pixel[2], tol);
  state.pickColorMode = false;
  vectorContainer.style.pointerEvents = 'auto';
});

document.getElementById('restoreOrigBtn').addEventListener('click', () => {
  drawOriginalToCanvas();
  vectorContainer.innerHTML = '';
  updateStatus('Imagen original restaurada');
});

// 5. ECUALIZADOR Y VECTORIZACIÓN PERFECTA EN CURVAS
const numColorsSlider = document.getElementById('numColors');
const curveSmoothSlider = document.getElementById('curveSmooth');
const noiseFilterSlider = document.getElementById('noiseFilter');

numColorsSlider.oninput = () => document.getElementById('colorsVal').textContent = numColorsSlider.value;
curveSmoothSlider.oninput = () => document.getElementById('smoothVal').textContent = curveSmoothSlider.value;
noiseFilterSlider.oninput = () => document.getElementById('noiseVal').textContent = noiseFilterSlider.value;
document.getElementById('bgTolerance').oninput = (e) => document.getElementById('bgTolVal').textContent = e.target.value;

document.getElementById('vectorizeBtn').addEventListener('click', () => {
  if (!state.originalImage) return alert('Primero sube una imagen.');
  updateStatus('Vectorizando curvas de alta precisión...');

  setTimeout(() => {
    const imgData = ctx.getImageData(0, 0, originalCanvas.width, originalCanvas.height);
    const smooth = parseFloat(curveSmoothSlider.value);

    const options = {
      ltres: smooth,          // Precisión de líneas rectas
      qtres: smooth,          // Precisión de curvas cuadráticas Bézier
      pathomit: parseInt(noiseFilterSlider.value, 10), // Elimina puntos basura
      colorsampling: 2,
      numberofcolors: parseInt(numColorsSlider.value, 10),
      mincolorratio: 0,
      colorquantcycles: 5,
      strokewidth: 0,         // Sin bordes deformes
      linefilter: true,       // Suavizado anti-escalón
      scale: 1,
      roundcoords: 2,
      viewbox: true
    };

    const svgString = ImageTracer.imagedataToSVG(imgData, options);
    vectorContainer.innerHTML = svgString;
    originalCanvas.style.opacity = '0';

    const svgEl = vectorContainer.querySelector('svg');
    if (svgEl) {
      svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      setupInteractiveLayers(svgEl);
    }
    updateStatus('Vectorización completada sin errores');
  }, 50);
});

document.getElementById('showNodesBtn').addEventListener('click', () => {
  vectorContainer.classList.toggle('wireframe-mode');
});

// 6. SISTEMA DE CAPAS, SELECCIÓN INDIVIDUAL, RECOLOR Y BORRADO
function setupInteractiveLayers(svgEl) {
  const paths = Array.from(svgEl.querySelectorAll('path'));
  const layersList = document.getElementById('layersList');
  layersList.innerHTML = '';
  const colorGroups = {};

  paths.forEach((path, index) => {
    const fill = path.getAttribute('fill') || 'rgb(0,0,0)';
    // Omitir trazados completamente transparentes
    const opacity = path.getAttribute('opacity');
    if (opacity === '0' || fill === 'none') {
      path.remove();
      return;
    }

    path.dataset.layerId = index;
    if (!colorGroups[fill]) colorGroups[fill] = [];
    colorGroups[fill].push(path);

    // Permitir tocar cualquier pieza directamente en el lienzo
    path.addEventListener('click', (e) => {
      e.stopPropagation();
      clearSelection();
      state.selectedPath = path;
      state.selectedColorGroup = null;
      path.classList.add('selected-path');
      document.getElementById('layerColorPicker').value = rgbToHex(path.getAttribute('fill'));
      updateStatus(`Pieza #${index + 1} seleccionada`);
    });
  });

  // Crear tarjetas de capas agrupadas por color
  Object.keys(colorGroups).forEach((color, idx) => {
    const chip = document.createElement('div');
    chip.className = 'layer-chip';
    chip.innerHTML = `<span class="color-dot" style="background:${color}"></span> Capa ${idx + 1} (${colorGroups[color].length})`;
    
    chip.addEventListener('click', () => {
      clearSelection();
      document.querySelectorAll('.layer-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      state.selectedColorGroup = colorGroups[color];
      state.selectedColorGroup.forEach(p => p.classList.add('selected-path'));
      document.getElementById('layerColorPicker').value = rgbToHex(color);
      updateStatus(`Capa de color ${idx + 1} seleccionada`);
    });

    layersList.appendChild(chip);
  });
}

function clearSelection() {
  document.querySelectorAll('.selected-path').forEach(el => el.classList.remove('selected-path'));
  state.selectedPath = null;
  state.selectedColorGroup = null;
}

// Cambiar color a la pieza o capa seleccionada
document.getElementById('applyColorBtn').addEventListener('click', () => {
  const newColor = document.getElementById('layerColorPicker').value;
  if (state.selectedPath) {
    state.selectedPath.setAttribute('fill', newColor);
    updateStatus('Color de pieza actualizado');
  } else if (state.selectedColorGroup) {
    state.selectedColorGroup.forEach(p => p.setAttribute('fill', newColor));
    const svgEl = vectorContainer.querySelector('svg');
    if (svgEl) setupInteractiveLayers(svgEl);
    updateStatus('Color de capa actualizado');
  } else {
    alert('Toca primero una parte de la imagen o una capa.');
  }
});

// Eliminar pieza o capa seleccionada
document.getElementById('deleteSelectedBtn').addEventListener('click', () => {
  if (state.selectedPath) {
    state.selectedPath.remove();
    state.selectedPath = null;
    const svgEl = vectorContainer.querySelector('svg');
    if (svgEl) setupInteractiveLayers(svgEl);
    updateStatus('Parte eliminada');
  } else if (state.selectedColorGroup) {
    state.selectedColorGroup.forEach(p => p.remove());
    state.selectedColorGroup = null;
    const svgEl = vectorContainer.querySelector('svg');
    if (svgEl) setupInteractiveLayers(svgEl);
    updateStatus('Capa completa eliminada');
  } else {
    alert('Selecciona primero la parte o capa que quieres borrar.');
  }
});

function rgbToHex(rgb) {
  if (rgb.startsWith('#')) return rgb;
  const nums = rgb.match(/\d+/g);
  if (!nums) return '#000000';
  return '#' + nums.slice(0, 3).map(n => parseInt(n, 10).toString(16).padStart(2, '0')).join('');
}

// 7. DESCARGAR Y GUARDAR EN GALERÍA LOCAL (PNG 300 DPI Y SVG)
document.getElementById('downloadPngBtn').addEventListener('click', () => {
  const svgEl = vectorContainer.querySelector('svg');
  if (!svgEl && !state.originalImage) return alert('No hay imagen para guardar.');

  const targetW = Math.round((state.widthCm / 2.54) * state.dpi);
  const targetH = Math.round((state.heightCm / 2.54) * state.dpi);

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = targetW;
  exportCanvas.height = targetH;
  const eCtx = exportCanvas.getContext('2d');

  if (svgEl) {
    clearSelection();
    const cloneSvg = svgEl.cloneNode(true);
    cloneSvg.setAttribute('width', targetW);
    cloneSvg.setAttribute('height', targetH);
    const svgData = new XMLSerializer().serializeToString(cloneSvg);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      eCtx.drawImage(img, 0, 0, targetW, targetH);
      URL.revokeObjectURL(url);
      triggerDownload(exportCanvas.toDataURL('image/png'), `NG_Vector_${state.widthCm}x${state.heightCm}cm_300DPI.png`);
    };
    img.src = url;
  } else {
    eCtx.drawImage(originalCanvas, 0, 0, targetW, targetH);
    triggerDownload(exportCanvas.toDataURL('image/png'), `NG_Imagen_${state.widthCm}x${state.heightCm}cm_300DPI.png`);
  }
});

document.getElementById('downloadSvgBtn').addEventListener('click', () => {
  const svgEl = vectorContainer.querySelector('svg');
  if (!svgEl) return alert('Primero convierte la imagen a vectores.');
  clearSelection();
  const cloneSvg = svgEl.cloneNode(true);
  cloneSvg.setAttribute('width', `${state.widthCm}cm`);
  cloneSvg.setAttribute('height', `${state.heightCm}cm`);
  const svgData = new XMLSerializer().serializeToString(cloneSvg);
  const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `NG_Vector_${state.widthCm}x${state.heightCm}cm.svg`);
});

function triggerDownload(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  updateStatus(`Guardado: ${filename}`);
}

// NAVEGACIÓN DE PESTAÑAS
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

// Inicializar
updateArtboardPreviewSize();
