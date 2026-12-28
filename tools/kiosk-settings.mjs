import {readFileSync} from 'node:fs';
import {join} from 'node:path';

// Read at launch on a station, and at build time for the browser previews.
// Pass only the validated number to the touchscreen.
export function readBrushSize(directory, warn=console.warn){
  const file=join(directory,'kiosk-config.json');
  try{
    const {brushSizePercent}=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
    if(Number.isFinite(brushSizePercent)&&brushSizePercent>=1&&brushSizePercent<=100)
      return brushSizePercent;
    throw Error('brushSizePercent must be a number from 1 to 100');
  }catch(error){
    warn('Using a 15% brush. Check '+file+' ('+error.message+')');
    return 15;
  }
}
