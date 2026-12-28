// Decimal latitude followed by longitude. Never guess the order or convert
// a malformed coordinate into a valid point.
export function parseCoordinates(value) {
    if (typeof value !== 'string' || value.length > 100) return null;
    const match = value.trim().match(/^([+-]?(?:\d{1,3}(?:\.\d{1,15})?|\.\d{1,15}))(?:\s*,\s*|\s+)([+-]?(?:\d{1,3}(?:\.\d{1,15})?|\.\d{1,15}))$/);
    if (!match) return null;
    const lat=Number(match[1]), lon=Number(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) return null;
    return {lat,lon};
}
