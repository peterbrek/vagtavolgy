import * as THREE from 'three';

// Olcsóbb lágy árnyék, ugyanazzal a képpel: a gyári szűrő minden képponton 16-szor olvassa az árnyéktérképet.
// Itt először csak a szűrőfolt négy sarkát és közepét nézzük meg: ha mind egyforma (teljes fény vagy teljes árnyék),
// kész vagyunk; a teljes szűrés csak az árnyékok szélén fut le. A fűszálakon (VV_FAST_SHADOW) egyetlen minta elég.
const key = 'shadowmap_pars_fragment', src = THREE.ShaderChunk[key];
const a = src.indexOf('shadow = (', src.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )')), b = src.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', a);
if (a > 0 && b > a) {
  const full = src.slice(a, b).replace(/\/\*[\s\S]*?\*\//g, '');
  THREE.ShaderChunk[key] = src.slice(0, a) + `
    #ifdef VV_FAST_SHADOW
      shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );
    #else
      float vvc = texture2DCompare( shadowMap, uv, shadowCoord.z );
      float vvs = vvc + texture2DCompare( shadowMap, uv + vec2( -dx, -dy ), shadowCoord.z ) + texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z )
        + texture2DCompare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ) + texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 2.0 * dy ), shadowCoord.z );
      if ( vvs < 0.5 || vvs > 4.5 ) { shadow = vvc; } else { ${full} }
    #endif
    ` + src.slice(b);
}
