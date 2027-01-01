/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: CloudShader.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-27
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

import {
  CLOUD_ENVELOPE_MIN_PADDING, CLOUD_ENVELOPE_PADDING_RATIO, CLOUD_KIND_KEYS, CLOUD_RENDER_BUDGET,
} from './CloudState'
import { auroraShader } from './AuroraShader'

/** Share the apparent disk dimensions between sky and water, including horizon flattening. */
export const solarDiskShader = `
vec3 solarDiskShape(float apparentElevation, float eveningMode) {
    float height = abs(apparentElevation);
    float proximity = 1.0 - smoothstep(0.0, radians(12.0), height);
    float radius = radians(0.2666) * (1.0 + proximity * mix(0.50, 0.80, eveningMode));
    float flattening = 0.55 * (1.0 - smoothstep(0.0, radians(2.0), height));
    return vec3(radius, flattening, proximity);
}
`

/** Common density and shell geometry for the sky and its reflection. */
export const cloudDensityShader = `
const float A = 6378137.0;
const float B = 6356752.314245;
const vec3 AX = vec3(1.0, 1.0, B / A);
const float SIGMA = 0.0027;
const float VIEW_SIGMA = 0.00085;

float cloudEnvelopePadding(float thickness) {
  return max(${CLOUD_ENVELOPE_MIN_PADDING}.0, thickness * ${CLOUD_ENVELOPE_PADDING_RATIO});
}

float altitude(vec3 p) {
  vec3 q = (p / A) / AX;
  return (length(q) - 1.0) * A / max(length(q / AX), 0.00001);
}
vec3 upAt(vec3 p) { return normalize(p / (AX * AX)); }

// Interpolate value-noise and cellular channels from adjacent atlas slices.
vec3 acNoise3D(vec3 p) {
  vec3 cell = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec3 s = mod(cell, 64.0);
  float z0 = s.z;
  float z1 = mod(z0 + 1.0, 64.0);
  ivec2 tile0 = ivec2(mod(z0, 8.0), floor(z0 / 8.0)) * 66;
  ivec2 tile1 = ivec2(mod(z1, 8.0), floor(z1 / 8.0)) * 66;
  vec2 atlasSize = vec2(textureSize(u_noise, 0));
  vec2 uv0 = (vec2(tile0 + ivec2(s.xy) + ivec2(1)) + f.xy + vec2(0.5)) / atlasSize;
  vec2 uv1 = (vec2(tile1 + ivec2(s.xy) + ivec2(1)) + f.xy + vec2(0.5)) / atlasSize;
  vec3 n0 = texture(u_noise, uv0).rgb;
  vec3 n1 = texture(u_noise, uv1).rgb;
  return mix(n0, n1, f.z);
}

float acValueNoise(vec3 p) {
  return acNoise3D(p).r;
}

vec2 acCellularNoise(vec3 p) {
  vec2 packed = acNoise3D(p).gb;
  // Decode the worker-packed cellular potential and dome radius.
  float potential = clamp((packed.x * 255.0 - 128.0) / 127.0, -1.0, 1.0);
  float radius = packed.y * 255.0 / 220.0;
  return vec2(potential, radius);
}

float acValueNoise2D(vec2 p, float slice) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 s = mod(cell, 64.0);
  float z = mod(floor(slice), 64.0);
  ivec2 tile = ivec2(mod(z, 8.0), floor(z / 8.0)) * 66;
  vec2 atlasSize = vec2(textureSize(u_noise, 0));
  vec2 uv = (vec2(tile + ivec2(s) + ivec2(1)) + f + vec2(0.5)) / atlasSize;
  return texture(u_noise, uv).r;
}

// a = base, thickness, coverage, density
// b = kind, scale, wind speed, bearing towards which wind blows
// c = erosion, shear, seed, enabled
float layerDensity(vec3 p, float alt, vec3 up, float footprint, vec4 a, vec4 b, vec4 c) {
  if (c.w < 0.5 || a.z <= 0.0 || a.w <= 0.0) return 0.0;
  float envelopeBottom = max(0.0, a.x - cloudEnvelopePadding(a.y));
  float envelopeTop = a.x + a.y + cloudEnvelopePadding(a.y);
  if (alt < envelopeBottom || alt > envelopeTop) return 0.0;
  float kind = b.x;
  float topRelief = 0.62;
  if (kind > 0.5 && kind < 1.5) topRelief = 0.18;
  else if (kind > 1.5 && kind < 2.5) topRelief = 0.24;
  else if (kind > 2.5 && kind < 3.5) topRelief = 0.50;
  else if (kind > 3.5 && kind < 4.5) topRelief = 0.28;
  else if (kind > 4.5) topRelief = 0.66;
  vec3 east = vec3(-p.y, p.x, 0.0);
  east = length(east) > 0.01 ? normalize(east) : vec3(0.0, 1.0, 0.0);
  vec3 north = normalize(cross(up, east));
  float bearing = radians(b.w);
  vec3 windDir = east * sin(bearing) + north * cos(bearing);
  vec3 seed = vec3(c.z * 13.17, c.z * 7.31, c.z * 3.73);
  float envelopeThickness = max(100.0, envelopeTop - envelopeBottom);
  float approximateHeight = clamp((alt - envelopeBottom) / envelopeThickness, 0.0, 1.0);
  vec3 initialPosition = p - windDir * b.z * u_time * (1.0 + c.y * (approximateHeight - 0.5));
  vec3 surface = initialPosition - up * alt;
  // Advect a broad surface field into the layer so cloud ceilings form rounded billows.
  float topScale = max(5500.0, a.y * 2.6) * b.y;
  // Keep the coverage field fixed in world space even when long ray steps suppress fine detail.
  float topNoise = acValueNoise(surface / topScale + seed + 43.0);
  // Reuse the same low-frequency sample for coverage to keep volume sampling cost stable.
  float mask = smoothstep(0.85 - a.z, 1.13 - a.z, topNoise);
  if (mask < 0.003 && abs(kind - 1.0) > 0.5) return 0.0;
  // Blend two cell populations over a synoptic field in Earth-fixed coordinates.
  if (kind > 0.5 && kind < 1.5) {
    vec3 n = normalize(surface);
    vec2 km = vec2(atan(n.y, n.x), asin(clamp(n.z, -1.0, 1.0))) * 6378.137;
    vec2 cellPoint = km / (82.0 * b.y) + seed.xy;
    float cellFade = 1.0 - smoothstep(16400.0 * b.y, 61500.0 * b.y, footprint);
    float cell = 0.5;
    float cellVariation = 0.5;
    if (cellFade > 0.001) {
      cell = mix(0.5, acValueNoise2D(cellPoint, c.z * 3.73), cellFade);
      cellVariation = mix(0.5, acValueNoise2D(cellPoint + vec2(19.0, 37.0), c.z * 7.31 + 23.0), cellFade);
    }
    vec2 finePoint = km / (31.0 * b.y) + seed.yx + vec2(11.0, 29.0);
    float fineFade = 1.0 - smoothstep(6200.0 * b.y, 24800.0 * b.y, footprint);
    float fine = fineFade > 0.001
      ? mix(0.5, acValueNoise2D(finePoint, c.z * 13.17 + 41.0), fineFade)
      : 0.5;
    float bankFade = 1.0 - smoothstep(4600.0 * b.y, 18500.0 * b.y, footprint);
    float bank = bankFade > 0.001
      ? mix(0.5, acValueNoise(surface / 18500.0 + seed), bankFade)
      : 0.5;
    float dome = 0.58 * cell + 0.22 * fine + 0.20 * topNoise;
    float moisture = bank * 0.55 + dome * 0.45 + a.z - 1.24;
    float ceiling = clamp(0.14 + moisture * 0.45 + topNoise * 0.50 + dome * cellVariation * 0.30, 0.16, 1.0);
    float cloudBase = 0.04 + (1.0 - topNoise) * 0.12;
    float cloudHeight = (approximateHeight - cloudBase) / max(ceiling - cloudBase, 0.12);
    float edge = 0.0;
    if (footprint < 760.0) {
      edge = c.x * 0.5 * (acValueNoise(initialPosition / 760.0 + seed) - 0.5)
        * (1.0 - smoothstep(190.0, 760.0, footprint));
    }
    return a.w * smoothstep(-0.02, 0.17, moisture + edge)
      * smoothstep(0.0, 0.14, cloudHeight)
      * (1.0 - smoothstep(0.82, 0.98, cloudHeight + edge));
  }
  float envelope = smoothstep(0.06, 0.52, mask);
  float topShape = smoothstep(0.15, 0.85, topNoise);
  float localTop = 1.0 - topRelief * (1.0 - topShape);
  float baseRelief = kind > 4.5 ? 0.05 : 0.12;
  float localBase = baseRelief * (1.0 - topShape);
  float h = (approximateHeight - localBase) / max(localTop - localBase, 0.2);
  if (h <= 0.0 || h >= 1.0) return 0.0;
  vec3 adv = p - windDir * b.z * u_time * (1.0 + c.y * (h - 0.5));
  surface = adv - up * alt;
  float profile = smoothstep(0.0, 0.23, h) * (1.0 - smoothstep(0.68, 1.0, h));
  vec3 shapeP = adv;
  float fineWeight = 0.24;
  float cellularWeight = 0.07 + c.x * 0.18;
  float size = 1600.0 * b.y;
  if (kind > 0.5 && kind < 1.5) { // stratocumulus
    shapeP -= up * alt * 1.8;
    size *= 1.4;
    profile = smoothstep(0.0, 0.15, h) * (1.0 - smoothstep(0.65, 1.0, h));
  } else if (kind > 1.5 && kind < 2.5) { // stratus
    float ceiling = 0.30 + 0.70 * topNoise;
    float cloudBase = 0.03 + (1.0 - topNoise) * 0.12;
    float cloudHeight = (approximateHeight - cloudBase) / max(ceiling - cloudBase, 0.2);
    profile = smoothstep(0.0, 0.16, cloudHeight) * (1.0 - smoothstep(0.76, 1.0, cloudHeight));
    return clamp(a.w * profile * mask * 1.4, 0.0, 1.5);
  } else if (kind > 2.5 && kind < 3.5) { // altocumulus
    size *= 0.5;
  } else if (kind > 3.5 && kind < 4.5) { // cirrus: stretch along wind
    shapeP -= windDir * dot(shapeP, windDir) * 0.91;
    shapeP += up * alt * 1.8;
    size *= 1.2;
    cellularWeight = 0.0;
    profile = smoothstep(0.0, 0.27, h) * (1.0 - smoothstep(0.70, 1.0, h));
  } else if (kind > 4.5) { // cumulonimbus with a spreading upper canopy
    float anvil = smoothstep(0.64, 0.82, h);
    shapeP -= windDir * alt * (0.25 + 1.8 * anvil);
    // Scaling Earth-centered coordinates with height sweeps hundreds of noise
    // cells through the anvil. Keep the lattice fixed and smooth the canopy
    // by fading fine detail instead.
    size *= 2.8;
    fineWeight *= 1.0 - anvil;
    cellularWeight *= 1.0 - anvil;
    float towerProfile = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.66, 0.82, h));
    float anvilProfile = smoothstep(0.66, 0.80, h) * (1.0 - smoothstep(0.94, 1.0, h));
    profile = max(towerProfile, anvilProfile * 0.88);
    mask = pow(mask, 1.35);
    envelope = smoothstep(0.10, 0.58, mask);
  }
  float shapeDetailFade = 1.0 - smoothstep(size * 0.35, size * 1.25, footprint);
  float n = topNoise;
  if (shapeDetailFade > 0.001) {
    n = mix(topNoise, acValueNoise(shapeP / size + seed), shapeDetailFade);
  }
  // Fade fine detail to its mean after it falls below pixel scale.
  float fineSize = size * 0.52;
  float fineNoise = 0.5;
  if (fineWeight > 0.0 && footprint < fineSize) {
    fineNoise = mix(acValueNoise(shapeP / fineSize + seed + 17.0), 0.5,
                    smoothstep(0.25 * fineSize, fineSize, footprint));
  }
  n = mix(n, fineNoise, fineWeight);
  if (cellularWeight > 0.0 && footprint < size * 0.8) {
    vec3 cellularPosition = shapeP / max(260.0, size * 0.22) + seed + vec3(19.0, 37.0, 11.0);
    vec2 cellular = acCellularNoise(cellularPosition);
    float radiusFraction = clamp((cellular.y - 0.48) / 0.60, 0.0, 1.0);
    float cellThreshold = mix(-0.25, -0.50, radiusFraction);
    float cellCoverage = smoothstep(cellThreshold, cellThreshold + 0.52, cellular.x);
    float cellShape = mix(0.25, 0.75, cellCoverage);
    float detailFade = 1.0 - smoothstep(size * 0.12, size * 0.8, footprint);
    n = mix(n, n * 0.82 + cellShape * 0.18, cellularWeight * detailFade);
  }
  float threshold = mix(0.69, 0.30, mask) + c.x * 0.04;
  float body = smoothstep(threshold, threshold + 0.20, n);
  // Keep each cloud envelope continuous while body noise adds softer interior variation.
  if (kind > 4.5) body = envelope * mix(0.58, body, 0.5);
  else body = envelope * mix(0.36, body, 0.64);
  return clamp(a.w * profile * body, 0.0, 1.5);
}

// Intersection distances with an ellipsoid inflated by a height in metres.
vec2 shellHit(vec3 origin, vec3 dir, float height) {
  vec3 axes = AX + vec3(height / A);
  vec3 o = (origin / A) / axes;
  vec3 d = dir / axes;
  float aa = dot(d, d);
  float bb = dot(o, d);
  float cc = dot(o, o) - 1.0;
  float det = bb * bb - aa * cc;
  if (det < 0.0) return vec2(1e20, -1e20);
  float s = sqrt(max(det, 0.0));
  return vec2(-bb - s, -bb + s) * (A / aa);
}

`

/** Shared uniforms and functions used by both cloud render passes. */
const common = `
precision highp float;
uniform sampler2D depthTexture;
uniform sampler2D u_noise;
uniform vec3 u_camera;
uniform mat3 u_eyeToWorld;
uniform vec3 u_sun;
uniform vec3 u_moonDirection;
uniform float u_moonPhase;
uniform float u_moonIntensity;
uniform float u_moonAngularRadius;
uniform vec3 u_sunsetColor;
uniform vec3 u_sunsetRose;
uniform vec3 u_sunsetOrange;
uniform vec3 u_sunsetYellowOrange;
uniform vec3 u_sunsetDarkOrange;
uniform float u_time;
uniform float u_minBase;
uniform float u_maxTop;
uniform float u_maxDistance;
uniform float u_steps;
uniform float u_stepSize;
uniform float u_shadows;
uniform float u_shadowSteps;
uniform float u_solarIntensity;
uniform float u_solarWarmth;
uniform float u_solarBlueSky;
uniform float u_solarBrilliance;
uniform float u_solarHalo;
uniform float u_solarSpread;
uniform float u_solarHaze;
uniform float u_solarDisk;
uniform float u_solarTerrain;
uniform float u_solarCloud;
uniform float u_solarScattering;
uniform float u_sunsetMix;
uniform float u_sunEffectMode;
uniform float u_iridescence;
uniform float u_daylightEffectEnabled;
uniform float u_nightViewEnabled;
uniform float u_auroraIntensity;
uniform float u_auroraColorMode;
uniform float u_auroraLayerCount;
uniform float u_lightEffectEnabled;
uniform float u_lightBrightness;
uniform vec4 u_a0; uniform vec4 u_b0; uniform vec4 u_c0;
uniform vec4 u_a1; uniform vec4 u_b1; uniform vec4 u_c1;
uniform vec4 u_a2; uniform vec4 u_b2; uniform vec4 u_c2;
uniform vec4 u_a3; uniform vec4 u_b3; uniform vec4 u_c3;
uniform vec4 u_a4; uniform vec4 u_b4; uniform vec4 u_c4;
uniform vec4 u_a5; uniform vec4 u_b5; uniform vec4 u_c5;
in vec2 v_textureCoordinates;
${cloudDensityShader}
vec4 bases[6], winds[6], shapes[6];
// Sunrise and sunset occupy opposite sides of each location's east-west axis.
float localSolarPhaseAt(vec3 p) {
  vec3 east = vec3(-p.y, p.x, 0.0);
  east = length(east) > 0.01 ? normalize(east) : vec3(0.0, 1.0, 0.0);
  float eastwardSun = dot(u_sun, east);
  float selectedPhase = mix(eastwardSun, -eastwardSun, u_sunEffectMode);
  return smoothstep(-0.05, 0.2, selectedPhase);
}
void unpackLayers() {
  bases = vec4[6](u_a0, u_a1, u_a2, u_a3, u_a4, u_a5);
  winds = vec4[6](u_b0, u_b1, u_b2, u_b3, u_b4, u_b5);
  shapes = vec4[6](u_c0, u_c1, u_c2, u_c3, u_c4, u_c5);
}
float densityAt(vec3 p, out vec3 up) {
  float alt = altitude(p);
  if (alt < u_minBase || alt > u_maxTop) {
    up = vec3(0.0);
    return 0.0;
  }
  up = upAt(p);
  float d = 0.0;
  for (int layer = 0; layer < 6; ++layer) {
    float padding = cloudEnvelopePadding(bases[layer].y);
    float envelopeBottom = max(0.0, bases[layer].x - padding);
    float envelopeTop = bases[layer].x + bases[layer].y + padding;
    if (alt < envelopeBottom || alt > envelopeTop) continue;
    d += layerDensity(p, alt, up, 0.0, bases[layer], winds[layer], shapes[layer]);
  }
  return min(d, 1.5);
}

vec3 viewRay(vec2 uv) {
  vec4 q = czm_inverseProjection * vec4(uv * 2.0 - 1.0, 0.5, 1.0);
  vec3 eye = normalize(q.xyz / q.w);
  return normalize(u_eyeToWorld * eye);
}
float surfaceDistance(vec2 uv) {
  float depth = texture(depthTexture, uv).r;
  if (depth >= 0.9999999 || depth <= 0.0) return 1e20;
  vec4 p = czm_windowToEyeCoordinates(czm_viewport.xy + uv * czm_viewport.zw, depth);
  return length(p.xyz / p.w);
}

`;

/** Integrate cloud density and sunlight along each scene ray. */
export const volumeShader = common + `
vec3 spans[12];
int currentLayer;
float pixelAngle;
int spanCount;
void addSpan(float lo, float hi, float limit) {
  lo = max(0.0, lo);
  hi = min(limit, hi);
  if (hi > lo + 0.1 && spanCount < 12) {
    spans[spanCount] = vec3(lo, hi, float(currentLayer));
    spanCount++;
  }
}
void layerSpans(vec4 a, vec4 c, vec3 cam, vec3 ray, float limit) {
  if (c.w < 0.5 || a.z <= 0.0 || a.w <= 0.0) return;
  float envelopeBottom = max(0.0, a.x - cloudEnvelopePadding(a.y));
  float envelopeTop = a.x + a.y + cloudEnvelopePadding(a.y);
  vec2 outer = shellHit(cam, ray, envelopeTop);
  if (outer.x > outer.y) return;
  vec2 inner = shellHit(cam, ray, envelopeBottom);
  if (inner.x > inner.y) {
    addSpan(outer.x, outer.y, limit);
  } else {
    addSpan(outer.x, min(outer.y, inner.x), limit);
    addSpan(max(outer.x, inner.y), outer.y, limit);
  }
}
int march(float lo, float hi, vec3 cam, vec3 ray, float jitter, int maxSteps,
          inout vec3 radiance, inout float trans) {
  if (hi <= lo || trans < 0.012 || maxSteps <= 0) return 0;
  int count = int(clamp(ceil((hi - lo) / u_stepSize), 1.0, float(maxSteps)));
  float ds = (hi - lo) / float(count);
  float mu = clamp(dot(ray, u_sun), -1.0, 1.0);
  float g = 0.62;
  float phase = (1.0 - g * g) / pow(max(0.08, 1.0 + g*g - 2.0*g*mu), 1.5);
  phase = min(2.6, 0.45 + 0.28 * phase);
  // Long intervals near the horizon also undersample noise along the ray.
  float sampleWidth = ds * 0.22;
  // Long grazing rays need staggered samples to avoid tracing the same slices on adjacent rows.
  float undersampling = smoothstep(600.0, 3200.0, ds);
  float cloudKind = winds[currentLayer].x;
  float thinCloud = step(2.5, cloudKind) * (1.0 - step(4.5, cloudKind));
  float sunSeparation = acos(mu);
  float nearSun = smoothstep(radians(0.75), radians(2.5), sunSeparation)
      * (1.0 - smoothstep(radians(12.0), radians(18.0), sunSeparation));
  // Account for forward transmission along long, nearly horizontal morning rays.
  float dawnPath = u_daylightEffectEnabled * (1.0 - u_sunEffectMode) * u_solarIntensity
    * (1.0 - smoothstep(0.09, 0.38, dot(upAt(cam), u_sun)))
    * (1.0 - smoothstep(0.0, radians(23.0), sunSeparation));
  float lowSunNearSun = smoothstep(radians(0.2), radians(1.0), sunSeparation)
      * (1.0 - smoothstep(radians(18.0), radians(34.0), sunSeparation));
  nearSun = max(nearSun, lowSunNearSun);
  int samples = 0;
  for (int i = 0; i < ${CLOUD_RENDER_BUDGET.maxSteps}; ++i) {
    if (i >= count || trans < 0.012) break;
    samples++;
    // Opposite offsets in adjacent intervals avoid shifting the whole profile per pixel.
    float offset = (i % 2 == 0) ? jitter : 1.0 - jitter;
    float stratified = fract((jitter - 0.38) / 0.24 + float(i) * 0.618034);
    offset = mix(offset, 0.06 + 0.88 * stratified, undersampling);
    float cameraDistance = lo + (float(i) + offset) * ds;
    vec3 p = cam + ray * cameraDistance;
    float alt = altitude(p);
    vec3 up;
    up = upAt(p);
    float footprint = max(cameraDistance * pixelAngle, sampleWidth);
    float rho = layerDensity(p, alt, up, footprint, bases[currentLayer], winds[currentLayer], shapes[currentLayer]);
    if (rho < 0.003) continue;
    float viewSigma = VIEW_SIGMA;
    float kind = cloudKind;
    if (kind > 0.5 && kind < 1.5) viewSigma *= 1.6;
    else if (kind > 1.5 && kind < 2.5) viewSigma *= 2.2;
    else if (kind > 4.5) viewSigma *= 0.55;
    viewSigma *= exp(-3.1 * dawnPath * (1.0 - smoothstep(0.2, 0.72, rho)));
    float alpha = 1.0 - exp(-rho * viewSigma * ds);
    float sunUp = dot(up, u_sun);
    float solarPhase = localSolarPhaseAt(p);
    float sun = exp(-rho * SIGMA * min(ds, 280.0) * 0.75)
      * smoothstep(0.0, 0.07, sunUp);
    // Keep ordinary daylight neutral. The optional solar effect only tints the light near dawn and dusk.
    vec3 ambient = vec3(0.88, 0.91, 0.95) * (0.78 + 0.22 * (1.0 - rho));
    // Night view overrides solar elevation while moonlight still follows phase and local visibility.
    float moonAboveHorizon = smoothstep(-0.04, 0.12, dot(up, u_moonDirection));
    float moonlight = u_nightViewEnabled * u_moonIntensity * u_moonPhase * moonAboveHorizon;
    ambient += vec3(0.045, 0.06, 0.11) * moonlight;
    float heightFraction = clamp((alt - bases[currentLayer].x) / bases[currentLayer].y, 0.0, 1.0);
    float lit = smoothstep(0.03, 0.76, heightFraction + 0.18 * (1.0 - rho));
    ambient *= 0.58 + 0.58 * lit;
    // Keep the cloud volume dark when the global night mode is active.
    ambient *= mix(1.0, 0.18 + 0.22 * moonlight, u_nightViewEnabled);
    sun *= (1.0 - u_nightViewEnabled) * (0.18 + 1.42 * lit);
    float cloudEdge = smoothstep(0.015, 0.12, rho) * (1.0 - smoothstep(0.12, 0.38, rho));
    float sparseCloudMix = 1.0 - smoothstep(0.08, 0.35, rho);
    float awayFromSun = smoothstep(radians(2.0), radians(18.0), sunSeparation);
    float tonePosition = clamp(heightFraction * 0.56 + sparseCloudMix * 0.22 + awayFromSun * 0.22, 0.0, 1.0);
    vec3 mixedSunsetColor = mix(u_sunsetDarkOrange, u_sunsetOrange, smoothstep(0.0, 0.48, tonePosition));
    float orangeLift = 0.62 * (1.0 - smoothstep(0.35, 0.78, tonePosition));
    mixedSunsetColor = mix(mixedSunsetColor, u_sunsetOrange, orangeLift);
    mixedSunsetColor = mix(mixedSunsetColor, u_sunsetYellowOrange, smoothstep(0.14, 0.46, tonePosition));
    mixedSunsetColor = mix(mixedSunsetColor, u_sunsetRose, smoothstep(0.44, 0.98, tonePosition));
    vec3 selectedSunsetColor = mix(u_sunsetColor, mixedSunsetColor, u_sunsetMix);
    vec3 sunriseColor = mix(u_sunsetOrange, u_sunsetRose, smoothstep(0.12, 0.92, tonePosition));
    vec3 selectedSunColor = mix(sunriseColor, selectedSunsetColor, u_sunEffectMode);
    // Elevated clouds remain sunlit beyond the ground terminator.
    float horizonDip = sqrt(2.0 * max(alt, 0.0) / A);
    float lowSun = smoothstep(-0.035, 0.008, sunUp + horizonDip)
      * (1.0 - smoothstep(0.08, 0.37, sunUp)) * solarPhase
      * u_daylightEffectEnabled * u_solarIntensity * u_solarCloud;
    vec3 directSunColor = mix(vec3(1.0, 0.94, 0.82), selectedSunColor, lowSun * u_solarWarmth);
    vec3 light = ambient + directSunColor * sun * phase;
    float rim = cloudEdge * (1.0 - awayFromSun) + (1.0 - heightFraction) * 0.35;
    // Sparse edges transmit more warm light than the dense core.
    light *= 1.0 - lowSun * 0.24 * smoothstep(0.18, 0.8, rho);
    light += lowSun * mix(vec3(1.0), selectedSunColor, u_solarWarmth)
      * (0.12 + rim * mix(0.32, 0.76, u_sunEffectMode));
    light *= mix(vec3(1.0), vec3(1.0, 0.76, 0.68), lowSun * u_solarWarmth);
    // Dense clouds block the last direct rays while thin undersides catch the light.
    float duskLight = lowSun * u_sunEffectMode * u_solarWarmth;
    float underside = (1.0 - heightFraction) * sparseCloudMix;
    float backlight = 1.0 - smoothstep(0.0, radians(38.0), sunSeparation);
    vec3 ember = mix(selectedSunColor, vec3(1.0, 0.69, 0.22), backlight * 0.78);
    light *= mix(vec3(1.0), vec3(0.27, 0.23, 0.38), duskLight * (1.0 - sparseCloudMix));
    light += duskLight * ember * (0.32 * underside + 0.82 * cloudEdge * backlight);
    // First light reaches thin cloud edges before the valley floor.
    float dawnLight = lowSun * (1.0 - u_sunEffectMode) * u_solarWarmth;
    vec3 pearl = mix(vec3(1.0, 0.47, 0.42), vec3(1.0, 0.84, 0.49), smoothstep(-0.02, 0.08, sunUp));
    light *= mix(vec3(1.0), vec3(0.52, 0.59, 0.79), dawnLight * (1.0 - sparseCloudMix));
    light += dawnLight * pearl * (0.55 * underside + cloudEdge * (0.3 + backlight));
    float lowSunIridescence = 1.0 - smoothstep(0.18, 0.42, abs(sunUp));
    float iridescentStrength = min(1.0, u_iridescence * 1.5 * thinCloud * nearSun * cloudEdge * lowSunIridescence);
    float spectralPhase = sunSeparation * 96.0 + heightFraction * 3.7;
    vec3 spectralLight = 0.5 + 0.5 * cos(spectralPhase + vec3(0.0, 2.094, 4.188));
    light = mix(light, light * (0.7 + 0.7 * spectralLight), iridescentStrength);
    // Soft compression approximates the bright multiple-scattering fill.
    light = light / (1.0 + 0.25 * light);
    // Compress forward scattering before the volume texture clips to white.
    float dawnExposure = (1.0 - u_sunEffectMode) * u_daylightEffectEnabled * u_solarIntensity
      * (1.0 - smoothstep(0.09, 0.38, sunUp));
    light = mix(light, (1.0 - exp(-light)) * vec3(1.0, 0.88, 0.76), min(1.0, dawnExposure * 1.6));
    // Let sunlit fringes retain their color after exposure compression.
    float sunlit = smoothstep(-0.009, 0.012, sunUp + horizonDip);
    float fringe = cloudEdge * (0.18 + 0.55 * backlight) + underside * (0.20 + 0.16 * backlight);
    vec3 reflectedSun = mix(pearl, ember, u_sunEffectMode);
    fringe *= 1.0 + 0.55 * u_sunEffectMode * u_solarBrilliance;
    light += reflectedSun * fringe * sunlit * lowSun * u_solarWarmth * (1.0 - 0.65 * undersampling);
    // Compress all channels together to preserve the warm hue of bright edges.
    float peak = max(light.r, max(light.g, light.b));
    float excess = max(0.0, peak - 0.76);
    float shoulder = 0.76 + 0.24 * excess / (0.24 + excess);
    light *= mix(1.0, min(1.0, shoulder / max(peak, 0.001)), lowSun * undersampling);
    float atmosphericPerspective = 0.52 * (1.0 - exp(-cameraDistance / 300000.0));
    light = mix(light, vec3(0.72, 0.81, 0.91), atmosphericPerspective);
    radiance += trans * alpha * light;
    trans *= 1.0 - alpha;
  }
  return samples;
}
void main() {
  unpackLayers();
  vec2 uv = v_textureCoordinates;
  vec3 cam = u_camera * A;
  vec3 ray = viewRay(uv);
  // Evaluate derivatives before rays diverge at terrain and layer boundaries.
  pixelAngle = max(length(dFdx(ray)), length(dFdy(ray)));
  float limit = min(u_maxDistance, surfaceDistance(uv));
  vec2 earth = shellHit(cam, ray, 0.0);
  if (earth.x > 1.0 && earth.x < limit) limit = earth.x;
  spanCount = 0;
  for (int index = 0; index < 6; ++index) {
    currentLayer = index;
    layerSpans(bases[index], shapes[index], cam, ray, limit);
  }
  for (int i = 1; i < spanCount; ++i) {
    vec3 item = spans[i];
    int j = i;
    while (j > 0 && spans[j - 1].x > item.x) {
      spans[j] = spans[j - 1];
      --j;
    }
    spans[j] = item;
  }
  float jitter = 0.38 + 0.24 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 rgb = vec3(0.0);
  float trans = 1.0;
  vec3 mergedSpans[12];
  int mergedSpanCount = 0;
  for (int i = 0; i < 12; ++i) {
    if (i >= spanCount) break;
    vec3 span = spans[i];
    int previous = mergedSpanCount - 1;
    if (previous >= 0 && int(mergedSpans[previous].z) == int(span.z) && span.x <= mergedSpans[previous].y) {
      mergedSpans[previous].y = max(mergedSpans[previous].y, span.y);
    } else {
      mergedSpans[mergedSpanCount] = span;
      mergedSpanCount++;
    }
  }
  float remainingSpanLength = 0.0;
  for (int i = 0; i < 12; ++i) {
    if (i >= mergedSpanCount) break;
    remainingSpanLength += mergedSpans[i].y - mergedSpans[i].x;
  }
  // Give longer cloud intervals more of the fixed ray budget, especially tall storm columns.
  int remainingSteps = int(u_steps);
  for (int i = 0; i < 12; ++i) {
    if (i >= mergedSpanCount || remainingSteps <= 0) break;
    int spansLeft = mergedSpanCount - i;
    float spanLength = mergedSpans[i].y - mergedSpans[i].x;
    int proportionalSteps = int(floor(float(remainingSteps) * spanLength / max(remainingSpanLength, 0.1) + 0.5));
    int maxSpanBudget = remainingSteps - (spansLeft - 1);
    int spanBudget = spansLeft == 1
      ? remainingSteps
      : min(maxSpanBudget, max(1, proportionalSteps));
    currentLayer = int(mergedSpans[i].z);
    int usedSteps = march(mergedSpans[i].x, mergedSpans[i].y, cam, ray, jitter,
                          spanBudget, rgb, trans);
    remainingSteps -= usedSteps;
    remainingSpanLength = max(0.0, remainingSpanLength - spanLength);
  }
  out_FragColor = vec4(clamp(rgb, 0.0, 1.0), 1.0 - trans);
}
`;

/** Composite the cloud volume and optional cloud shadows over Cesium's scene. */
export const compositeShader = common + auroraShader + solarDiskShader + `
uniform sampler2D colorTexture;
uniform sampler2D u_volume;
vec4 upscale(vec2 uv, float centerDepth) {
  ivec2 size = textureSize(u_volume, 0);
  vec2 p = uv * vec2(size) - 0.5;
  ivec2 base = ivec2(floor(p));
  vec2 f = fract(p);
  vec4 sum = vec4(0.0);
  float weights = 0.0;
  // Reconstruct the premultiplied volume across nearby sky samples only.
  float grazing = centerDepth > 1e19
    ? 1.0 - smoothstep(0.04, 0.16, abs(dot(viewRay(uv), upAt(u_camera * A)))) : 0.0;
  int margin = grazing > 0.0 ? 1 : 0;
  for (int y = -margin; y < 2 + margin; ++y) {
    for (int x = -margin; x < 2 + margin; ++x) {
      ivec2 ij = clamp(base + ivec2(x, y), ivec2(0), size - ivec2(1));
      vec2 suv = (vec2(ij) + 0.5) / vec2(size);
      float other = surfaceDistance(suv);
      vec2 delta = vec2(x, y) - f;
      vec2 tent = max(vec2(0.0), 1.0 - abs(delta));
      float spatial = tent.x * tent.y;
      if (margin > 0) {
        vec2 taper = 1.0 - smoothstep(vec2(1.0), vec2(2.0), abs(delta));
        float gaussian = 0.25 * exp(-0.65 * dot(delta, delta)) * taper.x * taper.y;
        spatial = mix(spatial, gaussian, grazing);
      }
      float relativeDepthDelta = abs(centerDepth - other) / max(1000.0, centerDepth * 0.05);
      float similarity = 1.0 - smoothstep(0.5, 3.0, relativeDepthDelta);
      float weight = spatial * similarity;
      sum += texelFetch(u_volume, ij, 0) * weight;
      weights += weight;
    }
  }
  return weights > 0.001 ? sum / weights : texture(u_volume, uv);
}
float groundShadow(vec3 p) {
  float sunUp = dot(upAt(p), u_sun);
  if (sunUp < 0.05 || altitude(p) >= u_maxTop) return 1.0;
  float span = min(90000.0, max(0.0, u_maxTop - altitude(p)) / sunUp);
  float ds = span / max(1.0, u_shadowSteps);
  float tau = 0.0;
  for (int i = 0; i < 2; ++i) {
    if (float(i) >= u_shadowSteps) break;
    vec3 up;
    tau += densityAt(p + u_sun * (float(i) + 0.5) * ds, up) * SIGMA * ds;
  }
  return mix(0.38, 1.0, exp(-tau));
}
void main() {
  unpackLayers();
  vec2 uv = v_textureCoordinates;
  vec4 scene = texture(colorTexture, uv);
  vec3 originalSceneColor = scene.rgb;
  float dawnBeam = 0.0;
  vec3 cloudSkyTint = vec3(1.0);
  float dist = surfaceDistance(uv);
  if (u_lightEffectEnabled > 0.5) {
    vec3 cameraUp = upAt(u_camera * A);
    float sunElevation = asin(clamp(dot(cameraUp, u_sun), -1.0, 1.0));
    float lowSunWindow = u_daylightEffectEnabled * u_solarIntensity
      * smoothstep(radians(-12.0), radians(-3.0), sunElevation)
      * (1.0 - smoothstep(radians(5.0), radians(22.0), sunElevation));
    float daylight = smoothstep(radians(-5.0), radians(4.0), sunElevation);
    if (dist > 1e19) {
      vec3 ray = viewRay(uv);
      float viewElevation = asin(clamp(dot(ray, cameraUp), -1.0, 1.0));
      // The explicit switch owns night intensity independently of the configured Sun position.
      float nightAmount = u_nightViewEnabled;
      float moonAboveHorizon = smoothstep(-0.04, 0.12, dot(cameraUp, u_moonDirection));
      float moonlight = nightAmount * u_moonPhase * u_moonIntensity * moonAboveHorizon;
      float sunSeparation = acos(clamp(dot(ray, u_sun), -1.0, 1.0));
      vec3 nightSkyColor = mix(vec3(0.026, 0.008, 0.052), vec3(0.003, 0.008, 0.03),
        smoothstep(radians(-3.0), radians(35.0), viewElevation));
      scene.rgb = mix(scene.rgb, nightSkyColor, nightAmount * 0.96);
      if (u_daylightEffectEnabled > 0.5) {
        // Use the depressed horizon at altitude and leave depth-tested ridges in front.
        float dip = acos(clamp(A / (A + max(0.0, altitude(u_camera * A))), 0.0, 1.0));
        float height = max(0.0, viewElevation + dip);
        float horizon = exp(-height / radians(4.0 + 8.0 * u_solarHaze));
        float facing = exp(-sunSeparation * 1.65);
        float veil = exp(-height / radians(19.0));
        vec3 dawn = mix(vec3(1.0, 0.42, 0.57), vec3(1.0, 0.65, 0.31), horizon * horizon);
        vec3 dusk = mix(vec3(0.86, 0.26, 0.42), mix(u_sunsetDarkOrange, u_sunsetYellowOrange,
          daylight * 0.85 + 0.15), horizon);
        dusk = mix(mix(dusk, u_sunsetColor, 0.65), dusk, u_sunsetMix);
        vec3 tint = mix(dawn, dusk, u_sunEffectMode);
        vec3 upper = mix(vec3(0.39, 0.63, 0.86), vec3(0.22, 0.19, 0.46), u_sunEffectMode);
        upper *= 0.42 + 0.58 * daylight;
        float warmth = mix(1.0 - pow(1.0 - u_solarWarmth, 3.0), u_solarWarmth, u_sunEffectMode);
        vec3 band = mix(upper, tint, warmth * (0.48 + 0.52 * facing));
        vec3 sky = mix(upper, band, veil);
        sky = mix(sky, mix(vec3(0.81, 0.81, 0.88), tint, warmth),
          horizon * (0.52 + 0.48 * facing));
        sky = mix(sky, tint, u_solarScattering * facing * veil * 0.45);
        sky += horizon * u_solarHaze * vec3(0.13, 0.11, 0.09);
        // A narrow coral horizon gives way to amber, then violet and deep blue.
        float evening = u_sunEffectMode * warmth;
        float late = 1.0 - smoothstep(radians(-2.0), radians(6.0), sunElevation);
        float arc = exp(-sunSeparation * (2.1 - u_solarSpread));
        float belt = exp(-height / radians(6.0 + 8.0 * u_solarHaze));
        vec3 zenith = mix(vec3(0.19, 0.31, 0.43), vec3(0.035, 0.055, 0.16), late);
        vec3 violet = mix(zenith, vec3(0.51, 0.23, 0.39), veil * late);
        vec3 amber = mix(vec3(1.0, 0.62, 0.19), vec3(1.0, 0.29, 0.17), late);
        amber = mix(amber, dusk, 0.28 + 0.52 * (1.0 - u_sunsetMix));
        vec3 afterglow = mix(violet, amber, belt * (0.45 + 0.55 * arc));
        afterglow += vec3(0.52, 0.34, 0.12) * arc * veil * u_solarScattering;
        sky = mix(sky, afterglow, evening * 0.89);
        // Deep orange near the setting Sun, fading to cooler tones away from its azimuth.
        float sunsetBand = evening * arc * exp(-height / radians(25.0));
        sky = mix(sky, mix(vec3(0.94, 0.21, 0.025), vec3(1.0, 0.53, 0.065), belt),
          sunsetBand * 0.78);
        // The rose band recedes as the rising sun illuminates the blue sky.
        float morning = 1.0 - u_sunEffectMode;
        float rise = smoothstep(radians(-3.0), radians(7.0), sunElevation);
        vec3 blue = mix(vec3(0.22, 0.29, 0.51), vec3(0.035, 0.46, 0.71), rise);
        vec3 peach = mix(vec3(1.0, 0.43, 0.38), vec3(1.0, 0.79, 0.38), rise);
        vec3 mist = mix(vec3(0.74, 0.76, 0.87), vec3(1.0, 0.92, 0.73), arc * warmth);
        vec3 morningSky = mix(blue, mist, exp(-height / radians(13.0 + 9.0 * u_solarHaze)));
        morningSky = mix(morningSky, peach, horizon * warmth * (0.55 + 0.45 * facing));
        morningSky += vec3(0.42, 0.29, 0.12) * arc * veil * u_solarScattering;
        sky = mix(sky, morningSky, morning * 0.9);
        scene.rgb = mix(scene.rgb, sky, min(1.0, lowSunWindow * (0.42 + mix(0.94, 0.56, u_sunEffectMode) * veil)));

        // Keep the solar horizon amber while letting blue descend from the zenith.
        float blueAmount = u_sunEffectMode * u_solarBlueSky;
        float blueBlend = smoothstep(radians(1.0), radians(mix(24.0, 7.0, blueAmount)), height);
        vec3 blueSky = mix(vec3(0.35, 0.55, 0.77), vec3(0.045, 0.22, 0.49),
          smoothstep(0.0, radians(42.0), height));
        blueSky *= 0.36 + 0.64 * daylight;
        scene.rgb = mix(scene.rgb, blueSky, blueAmount * blueBlend * lowSunWindow * (1.0 - 0.45 * facing));
        // Sample the local sky before adding the disk and halo. Preserve cloud shading
        // while carrying the sunset gradient into the distant atmospheric haze.
        vec3 skyLight = max(scene.rgb, vec3(0.0));
        float skyPeak = max(max(skyLight.r, skyLight.g), max(skyLight.b, 0.12));
        float bounce = u_sunEffectMode * lowSunWindow * u_solarCloud;
        cloudSkyTint = mix(vec3(1.0), skyLight / skyPeak, bounce * (0.32 + 0.22 * facing));

        // Chord length retains precision across the small disk. Compress its vertical axis near the horizon.
        vec3 shape = solarDiskShape(sunElevation + dip, u_sunEffectMode);
        float diskRadius = shape.x;
        float nearHorizon = shape.z;
        float radius = length(vec2(length(ray - u_sun), (viewElevation - sunElevation) * shape.y));
        float edge = max(0.000001, abs(czm_inverseProjection[1][1]) / czm_viewport.w);
        float disk = 1.0 - smoothstep(diskRadius - edge, diskRadius + edge, radius);
        disk *= smoothstep(-edge, edge, viewElevation + dip);
        float limb = sqrt(max(0.0, 1.0 - pow(radius / diskRadius, 2.0)));
        vec3 solarTint = mix(vec3(1.0, 0.72, 0.38), vec3(1.0, 0.43, 0.16), u_sunEffectMode);
        solarTint = mix(solarTint, vec3(1.0, 0.78, 0.43), smoothstep(radians(6.0), radians(20.0), sunElevation));
        vec3 sunColor = mix(vec3(1.0, 0.97, 0.9), solarTint, u_solarWarmth);
        float haloScale = sqrt(clamp(abs(czm_inverseProjection[1][1]) / 0.48, 0.15, 1.0));
        float haloRadius = radians(0.35 + 3.2 * u_solarSpread) * mix(0.62, 1.0, nearHorizon);
        float distanceRatio = sunSeparation / max(diskRadius, haloRadius * haloScale);
        float glow = 0.48 * exp(-distanceRatio) + 0.2 * exp(-0.23 * distanceRatio);
        vec3 halo = sunColor * glow * lowSunWindow * u_solarHalo * (0.4 + 0.6 * daylight);
        vec3 diskColor = mix(vec3(1.0, 0.97, 0.9), sunColor, lowSunWindow);
        // Keep a white-hot center inside the orange limb and diffuse aureole.
        diskColor = mix(diskColor, vec3(1.0, 0.84, 0.52), evening * limb * lowSunWindow);
        halo += vec3(1.0, 0.63, 0.21) * evening * u_solarHalo * lowSunWindow
          * (0.54 * exp(-distanceRatio * 3.2) + 0.22 * exp(-distanceRatio * 0.44));
        diskColor = mix(diskColor, vec3(1.0, 0.99, 0.94), morning * limb * lowSunWindow);
        halo += vec3(1.0, 0.84, 0.49) * morning * lowSunWindow * u_solarHalo
          * (0.86 * exp(-distanceRatio * 2.0) + 0.38 * exp(-distanceRatio * 0.34));
        // Sample cloud transmission along the projected sunlight path. Cloud gaps transmit more light.
        if (morning > 0.5 && lowSunWindow > 0.001 && sunSeparation < radians(32.0) && u_solarScattering > 0.0) {
          vec4 clip = czm_projection * vec4(transpose(u_eyeToWorld) * u_sun, 0.0);
          vec2 sunUV = clip.xy / max(clip.w, 0.0001) * 0.5 + 0.5;
          if (clip.w > 0.0 && all(greaterThan(sunUV, vec2(0.0))) && all(lessThan(sunUV, vec2(1.0)))
              && surfaceDistance(sunUV) > 1e19) {
            float openPath = 0.0;
            float clearSun = 1.0 - texture(u_volume, sunUV).a;
            for (int i = 0; i < 10; ++i) {
              vec2 probe = mix(sunUV, uv, (float(i) + 0.5) * 0.1);
              openPath += (1.0 - texture(u_volume, probe).a) * 0.1;
            }
            float shafts = openPath * clearSun * (1.0 - smoothstep(0.0, radians(32.0), sunSeparation));
            halo += vec3(1.0, 0.81, 0.46) * shafts * lowSunWindow * u_solarScattering * u_solarHalo * 0.65;
          }
        }
        // Reserve headroom around the white disk instead of clipping the entire aureole.
        float core = mix(1.0, 0.82, evening) * lowSunWindow * exp(-distanceRatio * 0.48);
        vec3 amberLimit = mix(vec3(0.85), vec3(1.0, 0.72 - 0.21 * evening, 0.35 - 0.24 * evening), warmth);
        vec3 luminousSky = scene.rgb + halo;
        vec3 compressed = min(luminousSky, amberLimit) + 0.12 * max(luminousSky - amberLimit, vec3(0.0));
        scene.rgb += (compressed - luminousSky) * min(1.0, core * 1.65);
        diskColor = mix(diskColor, vec3(1.0, 0.97, 0.81), evening * lowSunWindow * limb);
        // Concentrate the extra light on the disk and inner halo.
        float brilliance = u_sunEffectMode * u_solarBrilliance * lowSunWindow;
        halo += vec3(1.0, 0.62, 0.19) * brilliance * u_solarHalo * exp(-distanceRatio * 1.8);
        diskColor *= 1.0 + 0.42 * brilliance;
        dawnBeam = morning * disk * u_solarDisk * lowSunWindow;
        diskColor *= 1.0 + morning * lowSunWindow * 0.55;
        scene.rgb = mix(scene.rgb, diskColor * (1.14 + 0.52 * limb), disk * u_solarDisk * u_solarIntensity) + halo;
      }
      scene.rgb += auroraSkyRadiance(ray, cameraUp, viewElevation);
      float moonSeparation = acos(clamp(dot(ray, u_moonDirection), -1.0, 1.0));
      float moonRadius = max(u_moonAngularRadius, radians(0.03));
      float moonDisk = (1.0 - smoothstep(moonRadius * 0.92, moonRadius * 1.08, moonSeparation))
        * step(0.001, u_moonIntensity);
      vec3 moonDiskColor = mix(nightSkyColor, originalSceneColor, u_moonIntensity);
      scene.rgb = mix(scene.rgb, moonDiskColor, moonDisk);
      float moonHalo = exp(-pow(moonSeparation / radians(1.8), 2.0));
      scene.rgb += vec3(0.018, 0.025, 0.052) * moonlight * moonHalo;
    } else {
      // The explicit switch owns night intensity independently of the configured Sun position.
      float nightAmount = u_nightViewEnabled;
      vec3 nightSurfaceColor = scene.rgb * vec3(0.12, 0.17, 0.32) + vec3(0.002, 0.004, 0.018);
      scene.rgb = mix(scene.rgb, nightSurfaceColor, nightAmount * 0.9);
      if (u_daylightEffectEnabled > 0.5 && u_solarIntensity > 0.001) {
        vec3 center = u_camera * A + viewRay(uv) * dist;
        float terrainHeight = altitude(center);
        vec3 terrainUp = upAt(center);
        // Compute twilight per terrain point; elevated peaks see the Sun before low ground.
        float localSunElevation = asin(clamp(dot(terrainUp, u_sun), -1.0, 1.0));
        float horizonDip = acos(clamp(A / (A + max(terrainHeight, 0.0)), 0.0, 1.0));
        float apparentSunElevation = localSunElevation + horizonDip;
        float localSolarPhase = localSolarPhaseAt(center);
        float localLowSunWindow = u_solarIntensity
          * smoothstep(radians(-12.0), radians(-3.0), apparentSunElevation)
          * (1.0 - smoothstep(radians(5.0), radians(22.0), apparentSunElevation))
          * localSolarPhase;
        float localDaylight = smoothstep(radians(-5.0), radians(4.0), apparentSunElevation);
        if (localLowSunWindow > 0.001) {
          float landscapeExposure = mix(0.42, 1.0, smoothstep(0.0, 1600.0, terrainHeight));
          vec3 mixedTerrainTone = mix(u_sunsetOrange, u_sunsetYellowOrange, 0.38);
          vec3 terrainTone = mix(vec3(1.0, 0.66, 0.57), mix(u_sunsetColor, mixedTerrainTone, u_sunsetMix),
            u_sunEffectMode) * u_solarWarmth;
          vec3 surfaceColor = scene.rgb;
          vec3 warmLight = surfaceColor * (vec3(1.0) + terrainTone * 0.65) + terrainTone * 0.08;
          vec3 terrainRay = viewRay(uv);
          float viewElevation = asin(clamp(dot(terrainRay, cameraUp), -1.0, 1.0));
          float horizonBand = 1.0 - smoothstep(radians(-3.0), radians(22.0), viewElevation);
          float sunSeparation = acos(clamp(dot(terrainRay, u_sun), -1.0, 1.0));
          float sunHalo = exp(-pow(sunSeparation / radians(48.0), 2.0));
          float distanceFade = 1.0 - exp(-dist / 48000.0);
          float distantGlow = u_solarScattering * distanceFade * horizonBand * (0.55 + 0.45 * sunHalo);
          float ambientTerrainLight = localLowSunWindow * u_solarTerrain * landscapeExposure * localDaylight
            * (0.3 + 0.42 * distantGlow);
          scene.rgb = mix(scene.rgb, warmLight, ambientTerrainLight);
          vec2 uvStep = 2.0 / vec2(textureSize(depthTexture, 0));
          vec2 uvX = clamp(uv + vec2(uvStep.x, 0.0), vec2(0.0), vec2(1.0));
          vec2 uvY = clamp(uv + vec2(0.0, uvStep.y), vec2(0.0), vec2(1.0));
          float distX = surfaceDistance(uvX);
          float distY = surfaceDistance(uvY);
          float depthTolerance = max(80.0, dist * 0.015);
          // Reject depth discontinuities before estimating the terrain normal.
          if (distX < 1e19 && distY < 1e19
            && abs(distX - dist) < depthTolerance && abs(distY - dist) < depthTolerance) {
            vec3 tangentX = u_camera * A + viewRay(uvX) * distX - center;
            vec3 tangentY = u_camera * A + viewRay(uvY) * distY - center;
            vec3 normalCross = cross(tangentX, tangentY);
            float normalLength = length(normalCross);
            if (normalLength > 0.001) {
              vec3 terrainNormal = normalCross / normalLength;
              if (dot(terrainNormal, terrainUp) < 0.0) terrainNormal = -terrainNormal;
              float sunFacing = max(dot(terrainNormal, u_sun), 0.0);
              float litSlope = smoothstep(0.0, 0.25, sunFacing)
                * smoothstep(radians(-1.5), radians(1.0), apparentSunElevation);
              vec3 coolShadow = surfaceColor * mix(vec3(0.76, 0.84, 0.96), vec3(0.42, 0.51, 0.74), u_sunEffectMode);
              float relief = smoothstep(0.004, 0.12, 1.0 - clamp(dot(terrainNormal, terrainUp), 0.0, 1.0));
              float elevatedRelief = smoothstep(30.0, 180.0, terrainHeight);
              float terrainShadow = relief * elevatedRelief * (1.0 - litSlope);
              vec3 directionalTerrainLight = mix(warmLight, coolShadow, terrainShadow);
              float terrainLight = localLowSunWindow * u_solarTerrain * landscapeExposure
                * min(1.0, 0.3 + 0.42 * distantGlow + 0.46 * litSlope);
              scene.rgb = mix(surfaceColor, directionalTerrainLight, clamp(terrainLight, 0.0, 0.88));
            }
          }
          // Aerial perspective builds with distance, even when slope lighting is disabled.
          vec3 air = mix(vec3(0.49, 0.57, 0.76), terrainTone, sunHalo * u_solarWarmth);
          // Warm haze separates distant ridges while the foreground stays in silhouette.
          float duskAir = u_sunEffectMode * u_solarWarmth * sunHalo;
          air = mix(air, vec3(0.93, 0.39, 0.23), duskAir * 0.7);
          scene.rgb *= 1.0 - 0.24 * duskAir * localLowSunWindow * u_solarTerrain * (1.0 - distanceFade);
          // Backlit mist settles below the crests and builds over successive valleys.
          float valley = 1.0 - smoothstep(0.0, 1150.0, terrainHeight);
          float dawnAir = (1.0 - u_sunEffectMode) * sunHalo * u_solarWarmth;
          vec3 firstLight = mix(vec3(1.0, 0.49, 0.38), vec3(1.0, 0.78, 0.34), localDaylight);
          float fogPath = (1.0 - exp(-dist / 9000.0)) * (0.23 + 0.58 * valley);
          scene.rgb = mix(scene.rgb, firstLight, dawnAir * fogPath * localLowSunWindow * u_solarHaze * u_solarScattering);
          float scatter = localLowSunWindow * u_solarScattering * distanceFade * horizonBand;
          scene.rgb = mix(scene.rgb, air, scatter * (0.16 + 0.34 * sunHalo + 0.22 * duskAir) * (0.6 + u_solarHaze));
        }
      }
      vec3 surfacePosition = u_camera * A + viewRay(uv) * dist;
      scene.rgb += auroraGroundRadiance();
      float moonAboveTerrain = smoothstep(-0.04, 0.12, dot(upAt(surfacePosition), u_moonDirection));
      float moonlight = nightAmount * u_moonPhase * u_moonIntensity * moonAboveTerrain;
      scene.rgb += vec3(0.012, 0.018, 0.042) * moonlight;
    }
  }
  if (u_shadows > 0.5) {
    if (dist < min(u_maxDistance, 150000.0)) {
      vec3 p = u_camera * A + viewRay(uv) * dist;
      float reliefVisibility = smoothstep(30.0, 180.0, altitude(p));
      scene.rgb *= mix(1.0, groundShadow(p), reliefVisibility);
    }
  }
  vec4 cloud = upscale(uv, dist);
  cloud.rgb *= cloudSkyTint;
  // Direct sunlight penetrates thin mist but remains hidden behind opaque clouds and terrain.
  if (dawnBeam > 0.0) {
    float transmission = max(0.0, 1.0 - cloud.a);
    cloud.rgb += vec3(1.0, 0.92, 0.7) * dawnBeam * (pow(transmission, 0.32) - transmission) * 2.8;
  }
  vec3 compositeColor = (cloud.rgb + (1.0 - cloud.a) * scene.rgb) * u_lightBrightness;
  out_FragColor = vec4(clamp(compositeColor, 0.0, 1.0), scene.a);
}
`;

/** Pack one cloud layer into the three shader vectors used by the renderer. */
export const packCloudLayer = (Cesium, layer) => {
  if (!layer) return [new Cesium.Cartesian4(), new Cesium.Cartesian4(), new Cesium.Cartesian4()]
  const windFlowDirection = (layer.windDirection + 180) % 360
  return [
    new Cesium.Cartesian4(layer.base, layer.thickness, layer.coverage, layer.density),
    new Cesium.Cartesian4(CLOUD_KIND_KEYS.indexOf(layer.kind), layer.scale, layer.windSpeed, windFlowDirection),
    new Cesium.Cartesian4(layer.erosion, layer.shear, layer.seed, layer.enabled ? 1 : 0),
  ]
}
