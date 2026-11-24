/**
 * Verkleinert ein Foto und kodiert es neu als JPEG. Dabei fallen EXIF-Daten
 * (Standort, Gerät) weg. Schlägt die Umwandlung fehl, wird das Bild NICHT ungeprüft übernommen.
 */
export async function preparePhoto(file: Blob, maxEdge = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Bild kann nicht verarbeitet werden");
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Bild kann nicht verarbeitet werden"))), "image/jpeg", 0.82),
  );
}
