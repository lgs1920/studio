/*******************************************************************************
 *
 * This file is part of the LGS1920/studio project.
 *
 * File: AuroraShader.js
 *
 * Author : LGS1920 Team
 * email: studio@lgs1920.fr
 *
 * Created on: 2026-12-30
 * Last modified: 2027-01-01
 *
 *
 * Copyright © 2027 LGS1920
 ******************************************************************************/

/** Vertical sky-coordinate lift for alternating aurora layers. */
export const AURORA_CURTAIN_LAYER_LIFT = 0.45

/** Return the vertical shader-space lift assigned to alternating aurora layers. */
export const getAuroraCurtainLayerLift = layerIndex => Number.isInteger(layerIndex)
    && layerIndex >= 0
    && layerIndex % 2 === 0
    ? AURORA_CURTAIN_LAYER_LIFT
    : 0

const elevatedCurtainLift = getAuroraCurtainLayerLift(0).toFixed(2)
const lowerCurtainLift = getAuroraCurtainLayerLift(1).toFixed(2)

/** GLSL function source for animated, north-facing auroral curtains. */
export const auroraShader = `
// The host enables aurora intensity only while Night view is active.
vec3 auroraGroundRadiance() {
  vec3 greenGroundGlow = vec3(0.0010, 0.0048, 0.0018);
  vec3 violetGroundGlow = vec3(0.0030, 0.0009, 0.0020);
  vec3 groundGlow = u_auroraColorMode < 0.5
    ? greenGroundGlow
    : (u_auroraColorMode < 1.5 ? violetGroundGlow : mix(greenGroundGlow, violetGroundGlow, 0.5));
  return groundGlow * u_auroraIntensity;
}

// Bend each hem locally while keeping the curtain anchored in azimuth.
float auroraEdgeFold(float position, float time, float layer) {
  float x = position * (6.2 + layer * 0.65) + layer * 2.4;
  float pulse = time * (0.32 + layer * 0.025) + layer * 1.7;
  float bend = sin(x * 0.73 + pulse + 0.65 * sin(pulse * 0.57 + x));
  float fold = x + 0.85 * bend + 0.34 * sin(1.6 * x - pulse * 0.71);
  float ripple = sin(2.6 * fold + 0.6 * sin(pulse * 1.3 - x));
  return radians(1.65) * sin(fold) + radians(0.55) * ripple;
}

float auroraCurtainLift(float layer) {
  return mod(layer, 2.0) < 0.5 ? ${elevatedCurtainLift} : ${lowerCurtainLift};
}

vec3 auroraSkyRadiance(vec3 ray, vec3 cameraUp, float viewElevation) {
  if (u_auroraIntensity <= 0.001) return vec3(0.0);

  float auroraTime = u_time * 0.10;
  vec3 localEast = vec3(-u_camera.y, u_camera.x, 0.0);
  if (length(localEast) < 0.001) localEast = vec3(0.0, 1.0, 0.0);
  localEast = normalize(localEast);
  vec3 localNorth = normalize(cross(cameraUp, localEast));
  float northFacing = smoothstep(-0.26, 0.42, dot(ray, localNorth) + 0.38 * sin(viewElevation));
  if (northFacing <= 0.001 || viewElevation < -0.32) return vec3(0.0);
  vec2 sky = vec2(dot(ray, localEast), sin(viewElevation));

  float motionSeed = acValueNoise2D(vec2(17.0, 31.0), 47.0);
  float foldCount = min(3.0, floor(motionSeed * 4.0));
  float motionDirection = fract(motionSeed * 4.0) < 0.5 ? -1.0 : 1.0;
  // Keep the drift phase periodic so each slow pass returns without a visible jump.
  float motionCycle = fract(auroraTime * 0.035 / 6.2831853);
  float horizontalMotion = sin(motionCycle * 6.2831853) * 0.08;
  // Each seeded pulse briefly folds the travel back before the main direction resumes.
  for (int foldIndex = 0; foldIndex < 3; foldIndex++) {
    float foldNumber = float(foldIndex);
    float foldActive = step(foldNumber + 1.0, foldCount);
    float foldCenter = (foldNumber + 1.0) / (foldCount + 1.0);
    float foldDistance = (motionCycle - foldCenter) / 0.04;
    float foldBacktrack = exp(-foldDistance * foldDistance);
    horizontalMotion -= foldActive * 0.03 * foldBacktrack;
  }
  horizontalMotion *= motionDirection;
  // Project tilted arcs onto the sky dome. A local twist turns each arc back on itself.
  vec3 radiance = vec3(0.0);
  for (int index = 0; index < 5; ++index) {
    float layer = float(index);
    if (layer >= u_auroraLayerCount) break;
    float phase = layer * 2.37;
    float seed = 12.0 + layer * 9.0;
    float drift = horizontalMotion * cos(phase);
    // Vary the span, altitude and softness independently across overlapping sheets.
    float broad = 0.5 + 0.5 * sin(phase - 0.6);
    float base = 0.18 + 0.074 * layer + 0.082 * sin(phase);
    float side = cos(phase) < 0.0 ? -1.0 : 1.0;
    float slope = -side * (0.18 + 0.08 * sin(phase));
    // Stretch and fold the sheet with two scales of slowly evolving turbulence.
    vec2 position = sky + vec2(drift * 0.38, 0.0);
    vec2 flow = position * vec2(1.65, 3.6) + vec2(phase, 0.045 * auroraTime);
    float swell = acValueNoise2D(flow, seed + 3.0) - 0.5;
    float crease = acValueNoise2D(flow * vec2(2.1, 1.4) + vec2(swell, -0.13 * auroraTime), seed + 4.0) - 0.5;
    float x = position.x + 0.20 * swell + 0.07 * crease;
    // Let the low folds dip behind the skyline. Scene depth clips them at the actual ridge.
    float valley = x - 0.12 * cos(phase) - drift;
    base -= (0.055 + 0.19 * exp(-valley * valley / 0.16)) * exp(-0.75 * layer);
    base += auroraCurtainLift(layer);
    // Project the near and far sides of a returning fold onto the same sky ray.
    float turn = 0.19 + 0.23 * sin(phase) + 0.055 * sin(phase + auroraTime * 0.12);
    float inward = turn - side * x;
    float distanceAlong = sqrt(max(0.0, inward));
    float curl = exp(-4.2 * abs(inward));
    float wave = auroraEdgeFold(x * 0.72 + 0.09 * crease, auroraTime, layer + 1.0);
    float hem = base + slope * x + wave * (0.55 + curl)
      + 0.085 * sin(x * 3.1 + phase + 1.4 * swell) + 0.065 * crease;
    float separation = distanceAlong * (0.19 + 0.09 * swell);
    // A long shallow arc carries the light beyond the tighter returning fold.
    float arc = base + 0.105 * sin(2.85 * x + phase + swell)
      + 0.14 * x * x + 0.42 * wave + 0.045 * crease;
    float arcHeight = sky.y - arc;
    float height = sky.y - hem - separation;
    float returnHeight = height + 2.0 * separation;
    float softness = 0.035 + 0.32 * max(height, 0.0);
    float edgeFade = smoothstep(-softness, 0.012, inward);
    bool visibleFold = edgeFade > 0.0 && returnHeight > -0.15 && height < 0.85;
    if (!visibleFold && (arcHeight < -0.24 || arcHeight > 0.85)) continue;

    // Follow the folded sheet so that rays converge towards the zenith.
    float strand = x / sqrt(max(0.12, 1.0 - 0.77 * sky.y * sky.y));
    float patches = acValueNoise2D(vec2(x * 2.6 + phase, 8.0 + auroraTime * 0.017), seed);
    float folds = acValueNoise2D(vec2(strand * 8.0, 3.0 + auroraTime * 0.034), seed + 1.0);
    float threads = acValueNoise2D(vec2(strand * 48.0 + folds * 2.0, 21.0 + auroraTime * 0.05), seed + 2.0);
    float rays = smoothstep(0.42, 0.94, threads) * smoothstep(0.45, 0.85, folds);
    // Let scattered groups of rays brighten and grow independently of the drift.
    float pulse = acValueNoise2D(vec2(x * 3.7 + swell, phase + auroraTime * 0.29), seed + 5.0);
    float activity = smoothstep(0.24, 0.83, pulse + 0.18 * crease);
    // Diffuse light extends above the arc and fades through gaps in the sheet.
    float arcWidth = 0.065 + 0.13 * broad + 0.10 * patches;
    float arcRise = max(arcHeight, 0.0) / arcWidth;
    float arcGlow = smoothstep(-0.09, 0.018, arcHeight) * exp(-1.65 * arcRise * arcRise);
    float arcEnergy = (0.12 + 0.48 * broad) * (0.5 + 0.5 * activity)
      * smoothstep(0.12, 0.72, patches + 0.24 * folds) / (1.0 + 0.22 * layer);
    vec3 jade = mix(vec3(0.055, 0.96, 0.30), vec3(0.018, 0.68, 0.62), smoothstep(0.0, 0.8, arcRise));
    vec3 violet = vec3(0.68, 0.12, 0.72);
    vec3 arcTint = u_auroraColorMode < 0.5 ? jade
      : (u_auroraColorMode < 1.5 ? violet : mix(jade, violet, 0.55 * smoothstep(0.3, 1.1, arcRise)));
    radiance += arcTint * arcEnergy * arcGlow;
    if (!visibleFold) continue;

    float extent = 0.22 + 0.12 * folds + 0.07 * rays + 0.18 * activity;
    float coverage = edgeFade * smoothstep(0.08, 0.68, patches + 0.19 * activity + 0.11 * folds + 0.32 * curl);
    float energy = (1.0 - 0.32 * broad) * coverage * (0.58 + activity + 0.68 * curl) / (1.0 + layer * 0.19);
    for (int branch = 0; branch < 2; ++branch) {
      float h = branch == 0 ? height : returnHeight;
      float weight = branch == 0 ? 1.0 : 0.85 * (1.0 - smoothstep(0.04, 0.46, inward));
      float rise = max(h, 0.0) / (branch == 0 ? extent : 0.56 * extent);
      float veil = smoothstep(-0.035, 0.035, h) * exp(-2.7 * rise * rise);
      float rim = exp(-h * h / (0.00022 + 0.00085 * folds * folds));
      float haze = exp(-h * h / 0.005);
      float light = energy * weight * (rim * (0.15 + 0.38 * folds) * (0.45 + activity)
        + haze * 0.16 + veil * (0.38 + 0.16 * folds + rays * (0.08 + 0.68 * curl)));
      vec3 green = mix(vec3(0.015, 0.94, 0.38), vec3(0.025, 0.65, 0.56), smoothstep(0.1, 0.95, rise));
      // Pale yellow edges and violet shafts are strongest where the sheet turns.
      float hotEdge = rim * curl * (0.32 + 0.68 * activity);
      float tip = smoothstep(0.18, 0.72, rise) * (0.35 + 0.65 * max(activity, folds));
      vec3 mixed = mix(green, violet, tip);
      mixed = mix(mixed, vec3(0.95, 1.0, 0.13), hotEdge);
      vec3 tint = u_auroraColorMode < 0.5 ? green
        : (u_auroraColorMode < 1.5 ? violet : mixed);
      radiance += light * tint;
    }
  }
  // Let overlapping folds turn pale mint while retaining detail in the brightest cores.
  float gain = u_auroraIntensity * (1.0 + 0.85 * smoothstep(0.65, 1.0, u_auroraIntensity));
  radiance *= gain;
  float peak = max(radiance.r, max(radiance.g, radiance.b));
  radiance += vec3(0.62, 0.48, 0.44) * smoothstep(0.8, 2.6, peak);
  return (1.0 - exp(-radiance)) * northFacing * smoothstep(-0.32, -0.12, viewElevation);
}
`
