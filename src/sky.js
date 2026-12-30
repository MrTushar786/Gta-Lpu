// Physically based Rayleigh + Mie atmospheric sky dome with layered fBM clouds,
// sun aureole, moon, twinkling stars, and dynamic PMREM IBL probes per time of day.
import * as T from 'three'

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const SKY_FRAG = `
uniform sampler2D panorama;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uDay;
uniform float uGold;
uniform float uNight;
uniform float uTime;
varying vec3 vDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = m * p * 2.04 + vec2(17.1, 31.7);
    a *= 0.48;
  }
  return v;
}

float starField(vec3 d) {
  vec2 p = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * 190.0;
  vec2 i = floor(p);
  vec2 f = fract(p) - 0.5;
  float h = hash21(i);
  if (h < 0.992) return 0.0;
  vec2 jitter = (vec2(hash21(i + 7.1), hash21(i + 13.7)) - 0.5) * 0.55;
  float r = length(f - jitter);
  float twinkle = 0.7 + 0.3 * sin(uTime * (1.8 + h * 5.0) + h * 80.0);
  return smoothstep(0.22, 0.0, r) * (0.4 + (h - 0.992) * 180.0) * twinkle;
}

void main() {
  vec3 dir = normalize(vDir);
  float h = clamp(dir.y, -0.15, 1.0);
  float up = max(dir.y, 0.0);
  float sunDot = dot(dir, normalize(uSunDir));
  float horizonBand = pow(1.0 - up, 3.6);
  float midBand = pow(1.0 - up, 1.55);

  // Day Rayleigh gradient (rich humid subtropical cerulean zenith to luminous dusty horizon)
  vec3 dayZenith = vec3(0.055, 0.21, 0.58);
  vec3 dayMid = vec3(0.22, 0.46, 0.78);
  vec3 dayHorizon = vec3(0.74, 0.81, 0.88);

  // Golden hour / Sunset palette (GTA 6 warm peach-amber horizon meeting deep cobalt/periwinkle zenith)
  vec3 goldZenith = vec3(0.06, 0.14, 0.40);
  vec3 goldMid = vec3(0.32, 0.34, 0.54);
  vec3 goldHorizon = vec3(1.08, 0.62, 0.34);

  // Night palette (deep indigo-teal, NOT sunset orange)
  vec3 nightZenith = vec3(0.008, 0.018, 0.048);
  vec3 nightMid = vec3(0.015, 0.032, 0.078);
  vec3 nightHorizon = vec3(0.042, 0.068, 0.125);

  vec3 zenith = mix(nightZenith, dayZenith, uDay);
  vec3 midCol = mix(nightMid, dayMid, uDay);
  vec3 horiz = mix(nightHorizon, dayHorizon, uDay);

  zenith = mix(zenith, goldZenith, uGold * 0.88);
  midCol = mix(midCol, goldMid, uGold * 0.72);
  horiz = mix(horiz, goldHorizon, uGold * 0.92);

  vec3 col = mix(zenith, midCol, midBand);
  col = mix(col, horiz, horizonBand);

  // Warm dust / subtropical Mie glow around the sun azimuth near the horizon
  float sunAzimuthGlow = pow(max(sunDot, 0.0), 3.0) * pow(1.0 - up, 2.2);
  vec3 mieTint = mix(vec3(1.0, 0.86, 0.68), vec3(1.55, 0.68, 0.25), uGold);
  col += mieTint * sunAzimuthGlow * (0.34 + 0.68 * uGold) * (1.0 - uNight * 0.94);

  // Opposite-sun rose Belt of Venus tint at golden hour
  float antiSun = pow(max(-sunDot, 0.0), 1.8) * smoothstep(0.0, 0.14, up) * smoothstep(0.5, 0.08, up);
  col += vec3(0.42, 0.24, 0.36) * antiSun * uGold * 0.42;

  // Sun disc + Mie aureole (HDR values feed optical bloom naturally)
  float g = 0.82;
  float miePhase = (1.0 - g * g) / pow(max(0.05, 1.0 + g * g - 2.0 * g * sunDot), 1.5);
  float aureole = miePhase * 0.042 * (1.0 - uNight * 0.98) * smoothstep(-0.08, 0.05, dir.y);
  float sunDisc = smoothstep(0.99945, 0.99985, sunDot) * smoothstep(-0.04, 0.02, dir.y) * (1.0 - uNight);
  vec3 sunCol = mix(vec3(1.0, 0.95, 0.84), vec3(1.35, 0.72, 0.30), uGold);
  col += sunCol * aureole * mix(0.65, 1.2, uGold);
  col += sunCol * sunDisc * 14.0;

  // Moon + faint cool halo at night
  float moonDot = dot(dir, normalize(uMoonDir));
  float moonDisc = smoothstep(0.99945, 0.99972, moonDot) * smoothstep(0.0, 0.08, dir.y);
  float moonHalo = pow(max(moonDot, 0.0), 22.0) * 0.18 + pow(max(moonDot, 0.0), 160.0) * 0.45;
  col += vec3(0.75, 0.86, 1.0) * (moonDisc * 3.8 + moonHalo) * uNight;

  // Crisp twinkling stars above horizon when dark
  if (uNight > 0.05 && dir.y > 0.03) {
    float stars = starField(dir) * smoothstep(0.03, 0.34, dir.y);
    col += vec3(0.84, 0.90, 1.0) * stars * uNight * 1.15;
  }

  // Layered cumulus + high cirrus clouds (fBM projected onto gentle sky dome)
  if (dir.y > 0.015) {
    float invY = 1.0 / (dir.y + 0.14);
    vec2 uv1 = dir.xz * invY * 0.62 + vec2(uTime * 0.0022, -uTime * 0.0009);
    vec2 uv2 = dir.xz * invY * 1.15 + vec2(uTime * 0.0012, uTime * 0.0006);

    float lowC = fbm(uv1 * vec2(1.0, 1.35));
    float detail = vnoise(uv1 * 3.1 + vec2(4.2, -1.7));
    float coverage = mix(0.50, 0.46, uGold);
    float cloud = smoothstep(coverage, coverage + 0.28, lowC * 0.80 + detail * 0.24);
    float cloudFade = smoothstep(0.015, 0.18, dir.y) * smoothstep(22.0, 3.0, length(dir.xz * invY) * 0.3);
    cloud *= cloudFade;

    // Self-shadow offset toward the sun for realistic backlit silver/gold rims
    vec2 sunStep = normalize(uSunDir.xz + vec2(1e-4)) * 0.08;
    float towardSun = fbm((uv1 + sunStep) * vec2(1.0, 1.35));
    float rim = clamp((lowC - towardSun) * 3.4 + 0.38, 0.0, 1.0);
    float forwardScatter = pow(max(sunDot, 0.0), 5.0);

    vec3 cDark = mix(vec3(0.016, 0.028, 0.056), vec3(0.46, 0.54, 0.66), uDay);
    cDark = mix(cDark, vec3(0.28, 0.22, 0.32), uGold * 0.85);
    vec3 cLit = mix(vec3(0.06, 0.09, 0.15), vec3(1.10, 1.06, 1.00), uDay);
    cLit = mix(cLit, vec3(1.55, 0.84, 0.46), uGold * 0.92);

    vec3 cloudCol = mix(cDark, cLit, rim * 0.78 + 0.18);
    cloudCol += sunCol * forwardScatter * (1.0 - cloud * 0.42) * 0.80 * (1.0 - uNight * 0.95);
    col = mix(col, cloudCol, cloud * mix(0.84, 0.62, uNight));

    // Delicate high cirrus wisps
    float cirrus = smoothstep(0.57, 0.86, vnoise(uv2 * vec2(1.8, 0.55)) * 0.65 + vnoise(uv2 * vec2(3.7, 1.2) + 5.1) * 0.35);
    vec3 cirrusCol = mix(vec3(0.05, 0.08, 0.14), vec3(1.05, 0.98, 0.92), uDay);
    cirrusCol = mix(cirrusCol, vec3(1.45, 0.84, 0.52), uGold * 0.9);
    col = mix(col, cirrusCol, cirrus * 0.26 * cloudFade * (1.0 - cloud * 0.6));
  }

  // Rotate the evening panorama with the solar azimuth, keeping its ground below the skyline.
  if (dir.y > 0.0 && uDay > 0.0) {
    float az = atan(dir.z,dir.x) - atan(uSunDir.z,uSunDir.x);
    vec2 uv = vec2(az * 0.15915494 + 0.605, 0.52 + asin(clamp(dir.y,0.,1.)) * 0.30);
    vec3 hdr = texture2D(panorama, uv).rgb;
    float blend = smoothstep(0.0,0.095,dir.y) * uDay * (0.28 + 0.51*uGold);
    col = mix(col,hdr * 0.83,blend * (1.0-smoothstep(.967,.999,sunDot)));
  }

  // Soft ground hemisphere bounce below horizon (keeps reflections natural)
  if (dir.y < 0.0) {
    vec3 groundBounce = mix(vec3(0.018, 0.022, 0.032), vec3(0.32, 0.27, 0.22), uDay);
    groundBounce = mix(groundBounce, vec3(0.42, 0.26, 0.18), uGold * 0.6);
    col = mix(horiz * 0.82, groundBounce, smoothstep(0.0, -0.22, dir.y));
  }

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}`

export function createSkySystem(renderer, scene, panorama) {
  panorama.wrapS = T.RepeatWrapping
  const uniforms = {
    panorama: {value: panorama},
    uSunDir: { value: new T.Vector3(0.6, 0.2, 0.7).normalize() },
    uMoonDir: { value: new T.Vector3(-0.55, 0.55, -0.62).normalize() },
    uDay: { value: 1 },
    uGold: { value: 0.6 },
    uNight: { value: 0 },
    uTime: { value: 0 },
  }

  const skyMat = new T.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
  })
  const dome = new T.Mesh(new T.SphereGeometry(720, 64, 32), skyMat)
  // Shade clouds only where the opaque campus left the depth buffer clear.
  dome.renderOrder = 100
  dome.frustumCulled = false
  scene.add(dome)

  // Separate miniature scene for baking matching HDR PMREM environment maps
  const pmrem = new T.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const probeScene = new T.Scene()
  const probeMat = new T.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
  })
  probeScene.add(new T.Mesh(new T.SphereGeometry(12, 32, 16), probeMat))

  // Dedicated indoor neutral architectural probe (overhead softboxes + warm lower bounce)
  const roomScene = new T.Scene()
  roomScene.background = new T.Color(0x28323e)
  const panelGeo = new T.PlaneGeometry(8, 8)
  const topLight = new T.Mesh(panelGeo, new T.MeshBasicMaterial({ color: new T.Color(2.4, 2.35, 2.2), side: T.DoubleSide }))
  topLight.position.set(0, 6, 0); topLight.rotation.x = Math.PI / 2; roomScene.add(topLight)
  for (const [x, z, r, c] of [[8, 0, -Math.PI / 2, [1.4, 1.5, 1.6]], [-8, 0, Math.PI / 2, [1.2, 1.3, 1.4]], [0, -8, 0, [1.5, 1.35, 1.15]], [0, 8, Math.PI, [0.9, 0.95, 1.0]]]) {
    const w = new T.Mesh(new T.PlaneGeometry(14, 7), new T.MeshBasicMaterial({ color: new T.Color(...c), side: T.DoubleSide }))
    w.position.set(x, 1, z); w.rotation.y = r; roomScene.add(w)
  }
  const floorBounce = new T.Mesh(new T.PlaneGeometry(24, 24), new T.MeshBasicMaterial({ color: new T.Color(0.32, 0.28, 0.24), side: T.DoubleSide }))
  floorBounce.position.set(0, -5, 0); floorBounce.rotation.x = -Math.PI / 2; roomScene.add(floorBounce)
  const roomEnv = pmrem.fromScene(roomScene, 0.04).texture

  let skyRT = null
  let lastKey = ''

  function update({ sunDir, day, gold, night, time, inside, elapsed = 0 }) {
    uniforms.uSunDir.value.copy(sunDir)
    uniforms.uDay.value = day
    uniforms.uGold.value = gold
    uniforms.uNight.value = night
    uniforms.uTime.value = elapsed

    if (inside) {
      scene.environment = roomEnv
      scene.environmentRotation.set(0, 0, 0)
      return
    }
    const key = Math.round(time * 3) + ':' + (gold > 0.01 ? Math.round(gold * 6) : 0)
    if (key !== lastKey || !skyRT) {
      lastKey = key
      const next = pmrem.fromScene(probeScene, 0.015)
      if (skyRT) skyRT.dispose()
      skyRT = next
    }
    scene.environment = skyRT.texture
    scene.environmentRotation.set(0, 0, 0)
  }

  return { dome, uniforms, update, roomEnv }
}
