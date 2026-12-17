import {VBError} from './errors.js';

// A language target, not the architecture or operating system of the browser.
// Keep the legacy VB6 defaults; VBA currently has a virtual 32-bit target only.
export function languageProfile(settings={}) {
  const dialect=settings.dialect??'vb6', platform=settings.platform??'win32';
  if(!['vb6','vba6','vba7'].includes(dialect))throw new VBError('Unknown language profile: '+dialect,1002);
  if(dialect!=='vb6'&&platform!=='win32')throw new VBError('Unsupported VBA target: '+platform,1002);
  return {dialect, constants(custom={}){
    if(dialect==='vb6')return custom;
    const values=Object.fromEntries(Object.entries(custom).filter(([k])=>!['vba6','vba7','win32','win64','mac'].includes(k.toLowerCase())));
    return {...values,VBA6:-1,VBA7:dialect==='vba7'?-1:0,Win32:-1,Win64:0,Mac:0};
  }};
}

// LongPtr is a Long on the supported 32-bit VBA7 target. Canonicalize the
// parsed declaration types, not source text, before binding and type checking.
export function applyProfileTypes(module,profile) {
  if(profile.dialect==='vb6')return;
  const type=(name,line)=>{
    switch(String(name).toLowerCase()){
      case 'longptr':
        if(profile.dialect==='vba7')return 'Long';
        throw new VBError('LongPtr requires the VBA7 profile',1002,module.name,line);
      case 'longlong': throw new VBError('LongLong requires a supported 64-bit VBA target',1002,module.name,line);
      default:return name;
    }
  };
  const declaration=(d,line)=>{if(d.type)d.type=type(d.type,line??d.line);};
  for(const d of module.declarations)declaration(d);
  for(const fields of Object.values(module.types))for(const d of fields)declaration(d);
  for(const p of [...module.procedures.values(),...(module.events?.values()||[])]){
    if(p.returnType)p.returnType=type(p.returnType,p.line);
    for(const d of p.params)declaration(d,p.line);
    for(const ins of p.code||[])if(ins.op==='dim'||ins.op==='redim')for(const d of ins.decls)declaration(d,ins.line);
  }
}
