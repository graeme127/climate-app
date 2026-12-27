// Jurisdiction, rather than a bounding rectangle, gates planning map display.
// Legacy catalogues are explicitly NSW-only. A map selection has no known parcel.
export function reportCoverage(address, { demo = false, mapLocation = false, placeLocation = false } = {}) {
    if(placeLocation) return {narclim:false,planning:false,national:false,mapLocation:false,placeLocation:true};
    if (demo) return { narclim:true, planning:true, national:false, mapLocation:false };
    const state=address.state || (mapLocation ? null : 'NSW');
    return { narclim:state==='NSW'||state==='ACT', planning:state==='NSW',
        national:address.addressSource==='G-NAF Core', mapLocation };
}
