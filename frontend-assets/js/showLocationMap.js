function showLocationMap(id, lat, lon) {
    const container = document.getElementById(id);
    if (!container) return;
    const status = document.getElementById('location-map-status');
    if (typeof L === 'undefined') { if (status) status.textContent = 'Map imagery is unavailable. The selected coordinates are shown above.'; return; }
    const coords = [Number(lat), Number(lon)];
    if (!coords.every(Number.isFinite)) { if (status) status.textContent = 'Map coordinates are unavailable.'; return; }
    try {
        if (status) status.remove();
        const map = L.map(id, { scrollWheelZoom: false, zoom: 15, center: coords });
        const tiles = L.tileLayer('https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles © Esri and contributors', maxZoom: 19 });
        tiles.addTo(map);
        L.marker(coords, { icon: L.icon({ iconUrl: '/images/marker-icon-red.png', iconSize: [25, 41], iconAnchor: [12, 41] }) }).addTo(map);
    } catch { if (!container.querySelector('.leaflet-pane')) container.textContent = 'Map imagery is unavailable. The selected coordinates are shown above.'; }
}
