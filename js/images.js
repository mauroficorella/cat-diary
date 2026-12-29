// Prepara le foto scelte dall'utente: ne legge il giorno di scatto e le riduce,
// così un diario di anni sta comodo sul telefono e nel backup.

import { readTakenDay } from './lib/exif.js';
import { newId } from './store.js';

const FULL = { side: 2048, quality: 0.86 };
const THUMB = { side: 800, quality: 0.8 };

function decode(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve({ img, release: () => URL.revokeObjectURL(url) });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Immagine non leggibile')); };
    img.src = url;
  });
}

async function resize(img, { side, quality }) {
  const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff'; // il JPEG non ha trasparenza
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  const size = { w: canvas.width, h: canvas.height };
  canvas.width = canvas.height = 0; // iOS limita la memoria totale dei canvas
  if (!blob) throw new Error('Memoria insufficiente per questa foto');
  return { data: await blob.arrayBuffer(), ...size };
}

/** @param {File} file */
export async function preparePhoto(file) {
  const takenOn = readTakenDay(await file.arrayBuffer());
  const { img, release } = await decode(file);
  try {
    const full = await resize(img, FULL);
    const thumb = await resize(img, THUMB);
    return { id: newId(), takenOn, w: full.w, h: full.h, full: full.data, thumb: thumb.data };
  } finally {
    release();
  }
}

/** Rifà l'anteprima di una foto ripristinata da un backup. */
export async function makeThumb(data) {
  const { img, release } = await decode(new Blob([data], { type: 'image/jpeg' }));
  try {
    return (await resize(img, THUMB)).data;
  } finally {
    release();
  }
}
