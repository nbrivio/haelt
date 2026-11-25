/** Ausschnitte echter Antworten von api3.geo.admin.ch (abgerufen 24.11.2026), gekürzt auf die genutzten Felder. */
export const searchRoggwil = {
  results: [
    { id: 1, weight: 1, attrs: { origin: "address", featureId: "643972_0", label: "St. Gallerstrasse 58 <b>9325 Roggwil TG</b>", lat: 47.50017, lon: 9.39716, x: 1265000, y: 2747000 } },
    { id: 2, weight: 1, attrs: { origin: "address", featureId: "400042047_0", label: "St. Gallerstrasse 58.1 <b>9325 Roggwil TG</b>", lat: 47.50031, lon: 9.39745 } },
    { id: 3, weight: 1, attrs: { origin: "gazetteer", label: "Roggwil", lat: 47.5, lon: 9.39 } },
    { id: 4, weight: 1, attrs: { origin: "address", featureId: "1_0", label: "Irgendwo 1 <b>0000 Ausland</b>", lat: 52.5, lon: 13.4 } },
    { id: 5, weight: 1, attrs: { origin: "address", label: "Ohne Koordinate" } },
  ],
};

const gwr = (egid: string, edid: string, adr: string, extra: Record<string, unknown>, lon: number, lat: number) => ({
  type: "Feature", featureId: `${egid}_${edid}`, id: `${egid}_${edid}`, layerBodId: "ch.bfs.gebaeude_wohnungs_register",
  geometry: { type: "Point", coordinates: [lon, lat] },
  properties: { egid, edid, strname_deinr: adr, dplz4: 9325, dplzname: "Roggwil TG", plz_plz6: "9325/932500", gbez: "", gkat: 1060, gklas: 1263, gstat: 1004, garea: 812, gastw: 3, ...extra },
});

export const identifyRoggwil = {
  results: [
    gwr("643972", "0", "St. Gallerstrasse 58", {}, 9.39716, 47.50017),
    gwr("643972", "1", "St. Gallerstrasse 58a", {}, 9.39716, 47.50017),
    gwr("400042047", "0", "St. Gallerstrasse 58.1", { gklas: 1265, garea: 1450, gastw: 2, gbez: "Turnhalle" }, 9.39745, 47.50031),
    gwr("400042046", "0", "St. Gallerstrasse 55.2", { gklas: 1272, gbez: "Kirche" }, 9.396195, 47.500107),
    gwr("400099999", "0", "Abbruchweg 1", { gstat: 1007 }, 9.3975, 47.5004),
    gwr("400088888", "0", "Lagerweg 2", { gklas: null, gkat: 1060, gbez: "unterirdisches_Gebäude" }, 9.3976, 47.5005),
    { type: "Feature", featureId: "kaputt", properties: { egid: "abc" }, geometry: { type: "Point", coordinates: [9.39, 47.5] } },
  ],
};
