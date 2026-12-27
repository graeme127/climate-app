// Presentation only: never rewrite stored labels, IDs or geocodes.
// Split only recognisable Australian address formats; preserve unusual records.
const regionPattern=/\b(ACT|NSW|NT|QLD|SA|TAS|VIC|WA|OT)(?:\s+(\d{4}))?$/i;
const fullStreetTypes='ALLEY|ARCADE|AVENUE|BOULEVARD|CIRCUIT|CLOSE|COURT|CRESCENT|DRIVE|ESPLANADE|GARDENS|GROVE|HIGHWAY|LANE|MEWS|PARADE|PARKWAY|PLACE|PROMENADE|ROAD|SQUARE|STRAIT|STREET|TERRACE|TRACK|TRAIL|WAY|WALK';
const shortStreetTypes='AVE|BLVD|CCT|CL|CT|CRES|DR|HWY|LN|PDE|PL|RD|ST|TCE';
const suffixes='NORTH|SOUTH|EAST|WEST|N|S|E|W';
function readable(text){
    return text.replace(/\b[\p{Lu}][\p{Lu}\p{M}'’\-]+\b/gu,word=>{
        if(/^(ACT|NSW|NT|QLD|SA|TAS|VIC|WA|OT|GPO|PO|RMB|RSD)$/.test(word))return word;
        return word.toLowerCase().replace(/(^|[-'’])\p{L}/gu,c=>c.toUpperCase());
    });
}
export function formatReportAddress(label,{demo=false,placeLocation=false}={}){
    const cleaned=String(label??'').trim().replace(/\s+/g,' ');
    if(demo||placeLocation)return {primary:cleaned,secondary:''};
    const region=cleaned.match(regionPattern);
    if(!region)return {primary:readable(cleaned),secondary:''};
    const before=cleaned.slice(0,region.index).trim().replace(/,$/,'').trim();
    let street='',locality='';
    // Commas supplied by the original catalogue provide the safest boundary.
    const comma=before.lastIndexOf(',');
    if(comma>0&&before.slice(comma+1).trim()){
        street=before.slice(0,comma).trim(); locality=before.slice(comma+1).trim();
    }else{
        // Legacy NSW labels are space-separated. Prefer full street types;
        // require a house/lot number before the street-type boundary.
        const find=(types)=>[...before.matchAll(new RegExp('\\b(?:'+types+')(?:\\s+(?:'+suffixes+'))?(?=\\s+[^\\s])','gi'))].find(m=>/\d/.test(before.slice(0,m.index)));
        const match=find(fullStreetTypes)||find(shortStreetTypes);
        if(match){const end=match.index+match[0].length;street=before.slice(0,end).trim();locality=before.slice(end).trim();}
    }
    if(!street||!locality)return {primary:readable(before || cleaned),secondary:before?[region[1].toUpperCase(),region[2]].filter(Boolean).join(' '):''};
    // Compact an explicit flat/house-number pair without discarding identifiers.
    street=street.replace(/^UNIT\s+(\d+[A-Z]?)\s+(\d+[A-Z]?(?:-\d+[A-Z]?)?)\s+/i,'$1/$2 ');
    return {primary:readable(street),secondary:[readable(locality),region[1].toUpperCase(),region[2]].filter(Boolean).join(' ')};
}
