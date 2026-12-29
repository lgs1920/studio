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
 * Last modified: 2026-12-29
 *
 *
 * Copyright © 2026 LGS1920
 ******************************************************************************/

import {
  CLOUD_ENVELOPE_MIN_PADDING, CLOUD_ENVELOPE_PADDING_RATIO, CLOUD_KIND_KEYS,
} from './CloudState'

/** Shared uniforms and functions used by both cloud render passes. */
const common = `
precision highp float;
uniform sampler2D depthTexture;
uniform sampler2D u_noise;
uniform vec3 u_camera;
uniform mat3 u_eyeToWorld;
uniform vec3 u_sun;
uniform float u_time;
uniform float u_minBase;
uniform float u_maxTop;
uniform float u_maxDistance;
uniform float u_steps;
uniform float u_stepSize;
uniform float u_shadows;
uniform float u_shadowSteps;
uniform vec4 u_a0; uniform vec4 u_b0; uniform vec4 u_c0;
uniform vec4 u_a1; uniform vec4 u_b1; uniform vec4 u_c1;
uniform vec4 u_a2; uniform vec4 u_b2; uniform vec4 u_c2;
uniform vec4 u_a3; uniform vec4 u_b3; uniform vec4 u_c3;
uniform vec4 u_a4; uniform vec4 u_b4; uniform vec4 u_c4;
uniform vec4 u_a5; uniform vec4 u_b5; uniform vec4 u_c5;
in vec2 v_textureCoordinates;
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

// Trilinear value noise from two padded atlas slices. The atlas repeats in 3D.
float acValueNoise(vec3 p) {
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
  float n0 = texture(u_noise, uv0).r;
  float n1 = texture(u_noise, uv1).r;
  return mix(n0, n1, f.z);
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
float layerDensity(vec3 p, float alt, vec3 up, vec4 a, vec4 b, vec4 c) {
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
  float topNoise = acValueNoise(surface / topScale + seed + 43.0);
  // Reuse the same low-frequency sample for coverage to keep volume sampling cost stable.
  float mask = smoothstep(0.85 - a.z, 1.13 - a.z, topNoise);
  if (mask < 0.003 && abs(kind - 1.0) > 0.5) return 0.0;
  // Blend two cell populations over a synoptic field in Earth-fixed coordinates.
  if (kind > 0.5 && kind < 1.5) {
    vec3 n = normalize(surface);
    vec2 km = vec2(atan(n.y, n.x), asin(clamp(n.z, -1.0, 1.0))) * 6378.137;
    vec2 cellPoint = km / (82.0 * b.y) + seed.xy;
    float cell = acValueNoise2D(cellPoint, c.z * 3.73);
    float cellVariation = acValueNoise2D(cellPoint + vec2(19.0, 37.0), c.z * 7.31 + 23.0);
    float fine = acValueNoise2D(km / (31.0 * b.y) + seed.yx + vec2(11.0, 29.0), c.z * 13.17 + 41.0);
    float bank = acValueNoise(surface / 18500.0 + seed);
    float dome = 0.58 * cell + 0.22 * fine + 0.20 * topNoise;
    float moisture = bank * 0.55 + dome * 0.45 + a.z - 1.24;
    float ceiling = clamp(0.14 + moisture * 0.45 + topNoise * 0.50 + dome * cellVariation * 0.30, 0.16, 1.0);
    float cloudBase = 0.04 + (1.0 - topNoise) * 0.12;
    float cloudHeight = (approximateHeight - cloudBase) / max(ceiling - cloudBase, 0.12);
    float edge = c.x * 0.5 * (acValueNoise(initialPosition / 760.0 + seed) - 0.5);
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
  float profile = smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.78, 1.0, h));
  vec3 shapeP = adv;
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
    profile = smoothstep(0.0, 0.27, h) * (1.0 - smoothstep(0.70, 1.0, h));
  } else if (kind > 4.5) { // cumulonimbus with a spreading upper canopy
    float anvil = smoothstep(0.64, 0.82, h);
    shapeP -= windDir * alt * (0.25 + 1.8 * anvil);
    size *= mix(2.8, 4.8, anvil);
    float towerProfile = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.66, 0.82, h));
    float anvilProfile = smoothstep(0.66, 0.80, h) * (1.0 - smoothstep(0.94, 1.0, h));
    profile = max(towerProfile, anvilProfile * 0.88);
    mask = pow(mask, 1.35);
    envelope = smoothstep(0.10, 0.58, mask);
  }
  float n = acValueNoise(shapeP / size + seed) * 0.76;
  n += acValueNoise(shapeP / (size * 0.52) + seed + 17.0) * 0.24;
  float threshold = mix(0.69, 0.30, mask) + c.x * 0.04;
  float body = smoothstep(threshold, threshold + 0.20, n);
  // Keep each cloud envelope continuous while body noise adds softer interior variation.
  if (kind > 4.5) body = envelope * mix(0.58, body, 0.5);
  else body = envelope * mix(0.36, body, 0.64);
  return clamp(a.w * profile * body, 0.0, 1.5);
}

vec4 bases[6], winds[6], shapes[6];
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
    d += layerDensity(p, alt, up, bases[layer], winds[layer], shapes[layer]);
  }
  return min(d, 1.5);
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
  int samples = 0;
  for (int i = 0; i < 14; ++i) {
    if (i >= count || trans < 0.012) break;
    samples++;
    vec3 p = cam + ray * (lo + (float(i) + jitter) * ds);
    vec3 up;
    up = upAt(p);
    float rho = layerDensity(p, altitude(p), up, bases[currentLayer], winds[currentLayer], shapes[currentLayer]);
    if (rho < 0.003) continue;
    float cameraDistance = length(p - cam);
    float viewSigma = VIEW_SIGMA;
    float kind = winds[currentLayer].x;
    if (kind > 0.5 && kind < 1.5) viewSigma *= 1.6;
    else if (kind > 1.5 && kind < 2.5) viewSigma *= 2.2;
    else if (kind > 4.5) viewSigma *= 0.55;
    float alpha = 1.0 - exp(-rho * viewSigma * ds);
    float sunUp = dot(up, u_sun);
    float sun = exp(-rho * SIGMA * min(ds, 280.0) * 0.75) * smoothstep(0.0, 0.07, sunUp);
    vec3 ambient = vec3(0.58, 0.65, 0.76) * (0.65 + 0.35 * (1.0 - rho));
    float heightFraction = clamp((altitude(p) - bases[currentLayer].x) / bases[currentLayer].y, 0.0, 1.0);
    float lit = smoothstep(0.03, 0.76, heightFraction + 0.18 * (1.0 - rho));
    ambient *= 0.58 + 0.58 * lit;
    sun *= 0.18 + 1.42 * lit;
    vec3 light = ambient + vec3(1.0, 0.94, 0.82) * sun * phase;
    // Soft compression approximates the bright multiple-scattering fill.
    light = light / (1.0 + 0.25 * light);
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
export const compositeShader = common + `
uniform sampler2D colorTexture;
uniform sampler2D u_volume;
vec4 upscale(vec2 uv) {
  ivec2 size = textureSize(u_volume, 0);
  vec2 p = uv * vec2(size) - 0.5;
  ivec2 base = ivec2(floor(p));
  vec2 f = fract(p);
  float centerDepth = surfaceDistance(uv);
  vec4 sum = vec4(0.0);
  float weights = 0.0;
  for (int y = 0; y < 2; ++y) {
    for (int x = 0; x < 2; ++x) {
      ivec2 ij = clamp(base + ivec2(x, y), ivec2(0), size - ivec2(1));
      vec2 suv = (vec2(ij) + 0.5) / vec2(size);
      float other = surfaceDistance(suv);
      float spatial = (x == 0 ? 1.0 - f.x : f.x) * (y == 0 ? 1.0 - f.y : f.y);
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
  if (u_shadows > 0.5) {
    float dist = surfaceDistance(uv);
    if (dist < min(u_maxDistance, 150000.0)) {
      vec3 p = u_camera * A + viewRay(uv) * dist;
      scene.rgb *= groundShadow(p);
    }
  }
  vec4 cloud = upscale(uv);
  out_FragColor = vec4(cloud.rgb + (1.0 - cloud.a) * scene.rgb, scene.a);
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
