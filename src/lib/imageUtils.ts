/**
 * Compresses an uploaded image file into a small square-bounded JPEG data URL
 * suitable for storing on BusinessProfile and embedding in jsPDF quotes.
 */
export async function compressBusinessLogo(file: File, maxSize = 240): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('La imagen es muy pesada. Elige una foto menor a 10 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('No se pudo procesar la imagen. Prueba con JPG o PNG.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxSize / Math.max(img.width, img.height, 1));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo preparar la imagen en este navegador.');
  }

  // White background so transparent PNG logos look crisp in both HTML and PDF
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let compressed = canvas.toDataURL('image/jpeg', 0.84);
  if (compressed.length > 110000) {
    compressed = canvas.toDataURL('image/jpeg', 0.65);
  }
  if (compressed.length > 118000) {
    throw new Error('La imagen sigue siendo muy grande. Intenta con una foto más sencilla.');
  }
  return compressed;
}
