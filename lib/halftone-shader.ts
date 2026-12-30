/**
 * Halftone-dot fragment shader adapted from Paper Shaders (Apache-2.0).
 * https://github.com/paper-design/shaders
 * https://shaders.paper.design/halftone-dots
 * Copyright Paper. The live-canvas sampling, the circular clip, and the loupe
 * around it are written for this app.
 *
 * The original filter draws a still image as dots. This pass reads the current
 * Live 3D frame and keeps only the circle of the lens.
 */

export const HALFTONE_VERTEX = `#version 300 es
in vec2 a_pos;
out vec2 v_lensUV;
void main() {
  v_lensUV = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

export const HALFTONE_FRAGMENT = `#version 300 es
precision mediump float;

uniform vec4 u_colorFront;
uniform vec4 u_colorBack;
uniform float u_radius;
uniform float u_contrast;
uniform sampler2D u_image;
uniform float u_imageAspectRatio;
uniform float u_size;
uniform float u_grainMixer;
uniform float u_grainOverlay;
uniform float u_grainSize;
uniform float u_grid;
uniform float u_type;
uniform vec2 u_viewSize;
uniform vec2 u_lensOrigin;
uniform float u_lensSize;

in vec2 v_lensUV;
out vec4 fragColor;

#define TWO_PI 6.28318530718
#define PI 3.14159265358979323846

vec2 rotate(vec2 uv, float th) {
  return mat2(cos(th), sin(th), -sin(th), cos(th)) * uv;
}

float hash21(vec2 p) {
  p = fract(p * vec2(0.3183099, 0.3678794)) + 0.1;
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}

vec4 sampleImage(vec2 uv) {
  vec4 image = texture(u_image, uv);
  image.rgb /= max(image.a, .0001);
  return image;
}

float valueNoise(vec2 st) {
  vec2 i = floor(st);
  vec2 f = fract(st);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  float x1 = mix(a, b, u.x);
  float x2 = mix(c, d, u.x);
  return mix(x1, x2, u.y);
}

float lst(float edge0, float edge1, float x) {
  return clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
}

float sst(float edge0, float edge1, float x) {
  return smoothstep(edge0, edge1, x);
}

float getCircle(vec2 uv, float r, float baseR) {
  r = mix(.25 * baseR, 0., r);
  float d = length(uv - .5);
  float aa = fwidth(d);
  return 1. - smoothstep(r - aa, r + aa, d);
}

float getCell(vec2 uv) {
  float insideX = step(0.0, uv.x) * (1.0 - step(1.0, uv.x));
  float insideY = step(0.0, uv.y) * (1.0 - step(1.0, uv.y));
  return insideX * insideY;
}

float getCircleWithHole(vec2 uv, float r, float baseR) {
  float cell = getCell(uv);
  r = mix(.75 * baseR, 0., r);
  float rMod = mod(r, .5);
  float d = length(uv - .5);
  float aa = fwidth(d);
  float circle = 1. - smoothstep(rMod - aa, rMod + aa, d);
  if (r < .5) {
    return circle;
  } else {
    return cell - circle;
  }
}

float getGooeyBall(vec2 uv, float r, float baseR) {
  float d = length(uv - .5);
  float sizeRadius = .3;
  if (u_grid == 1.) {
    sizeRadius = .42;
  }
  sizeRadius = mix(sizeRadius * baseR, 0., r);
  d = 1. - sst(0., sizeRadius, d);
  d = pow(d, 2. + baseR);
  return d;
}

float getSoftBall(vec2 uv, float r, float baseR) {
  float d = length(uv - .5);
  float sizeRadius = clamp(baseR, 0., 1.);
  sizeRadius = mix(.5 * sizeRadius, 0., r);
  d = 1. - lst(0., sizeRadius, d);
  float powRadius = 1. - lst(0., 2., baseR);
  d = pow(d, 4. + 3. * powRadius);
  return d;
}

float getUvFrame(vec2 uv, vec2 pad) {
  float aa = 0.0001;
  float left = smoothstep(-pad.x, -pad.x + aa, uv.x);
  float right = smoothstep(1.0 + pad.x, 1.0 + pad.x - aa, uv.x);
  float bottom = smoothstep(-pad.y, -pad.y + aa, uv.y);
  float top = smoothstep(1.0 + pad.y, 1.0 + pad.y - aa, uv.y);
  return left * right * bottom * top;
}

float sigmoid(float x, float k) {
  return 1.0 / (1.0 + exp(-k * (x - 0.5)));
}

float getLumAtPx(vec2 uv, float contrast) {
  vec4 tex = sampleImage(uv);
  vec3 color = vec3(
    sigmoid(tex.r, contrast),
    sigmoid(tex.g, contrast),
    sigmoid(tex.b, contrast)
  );
  float lum = dot(vec3(0.2126, 0.7152, 0.0722), color);
  lum = mix(1., lum, tex.a);
  return lum;
}

float getLumBall(vec2 p, vec2 pad, vec2 inCellOffset, float contrast, float baseR, float stepSize, out vec4 ballColor) {
  p += inCellOffset;
  vec2 uv_i = floor(p);
  vec2 uv_f = fract(p);
  vec2 samplingUV = (uv_i + .5 - inCellOffset) * pad + vec2(.5);
  float outOfFrame = getUvFrame(samplingUV, pad * stepSize);
  float lum = getLumAtPx(samplingUV, contrast);
  ballColor = texture(u_image, samplingUV);
  ballColor *= outOfFrame;
  float ball = 0.;
  if (u_type == 0.) {
    ball = getCircle(uv_f, lum, baseR);
  } else if (u_type == 1.) {
    ball = getGooeyBall(uv_f, lum, baseR);
  } else if (u_type == 2.) {
    ball = getCircleWithHole(uv_f, lum, baseR);
  } else if (u_type == 3.) {
    ball = getSoftBall(uv_f, lum, baseR);
  }
  return ball * outOfFrame;
}

void main() {
  vec2 fromCenter = v_lensUV - 0.5;
  float dist = length(fromCenter);
  float aa = fwidth(dist);
  float inside = 1.0 - smoothstep(0.5 - aa, 0.5 + aa, dist);
  if (inside <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  vec2 viewPx = u_lensOrigin + v_lensUV * u_lensSize;
  vec2 v_imageUV = vec2(viewPx.x / max(u_viewSize.x, 1.0), 1.0 - viewPx.y / max(u_viewSize.y, 1.0));

  float stepMultiplier = 1.;
  if (u_type == 0.) {
    stepMultiplier = 2.;
  } else if (u_type == 1. || u_type == 3.) {
    stepMultiplier = 6.;
  }

  float cellsPerSide = mix(300., 7., pow(u_size, .7));
  if (u_size > 1.) {
    cellsPerSide = 7. / u_size;
  }
  cellsPerSide /= stepMultiplier;
  float cellSizeY = 1. / cellsPerSide;
  vec2 pad = cellSizeY * vec2(1. / u_imageAspectRatio, 1.);
  if (u_type == 1. && u_grid == 1.) {
    pad *= .7;
  }

  vec2 uv = v_imageUV;
  uv -= vec2(.5);
  uv /= pad;

  float contrast = mix(0., 15., pow(u_contrast, 1.5));
  float baseRadius = u_radius;

  float totalShape = 0.;
  vec3 totalColor = vec3(0.);
  float totalOpacity = 0.;

  vec4 ballColor;
  float shape;
  float stepSize = 1. / stepMultiplier;
  for (float x = -0.5; x < 0.5; x += stepSize) {
    for (float y = -0.5; y < 0.5; y += stepSize) {
      vec2 offset = vec2(x, y);
      if (u_grid == 1.) {
        float rowIndex = floor((y + .5) / stepSize);
        float colIndex = floor((x + .5) / stepSize);
        if (stepSize == 1.) {
          rowIndex = floor(uv.y + y + 1.);
          if (u_type == 1.) {
            colIndex = floor(uv.x + x + 1.);
          }
        }
        if (u_type == 1.) {
          if (mod(rowIndex + colIndex, 2.) == 1.) {
            continue;
          }
        } else {
          if (mod(rowIndex, 2.) == 1.) {
            offset.x += .5 * stepSize;
          }
        }
      }
      shape = getLumBall(uv, pad, offset, contrast, baseRadius, stepSize, ballColor);
      totalColor += ballColor.rgb * shape;
      totalShape += shape;
      totalOpacity += shape;
    }
  }

  const float eps = 1e-4;
  totalColor /= max(totalShape, eps);
  totalOpacity /= max(totalShape, eps);

  float finalShape = 0.;
  if (u_type == 0.) {
    finalShape = min(1., totalShape);
  } else if (u_type == 1.) {
    float edge = fwidth(totalShape);
    float th = .5;
    finalShape = smoothstep(th - edge, th + edge, totalShape);
  } else if (u_type == 2.) {
    finalShape = min(1., totalShape);
  } else if (u_type == 3.) {
    finalShape = totalShape;
  }

  float grainDensity = u_grainSize <= 1. ? mix(2000., 200., u_grainSize) : 200. / (u_grainSize * u_grainSize);
  vec2 grainSize = grainDensity * vec2(1., 1. / u_imageAspectRatio);
  vec2 grainUV = v_imageUV - .5;
  grainUV *= grainSize;
  grainUV += .5;
  if (u_grainMixer > 0.) {
    float grainMixer = min(u_grainMixer, 1.);
    float grainReach = .3 * max(u_grainMixer - 1., 0.);
    float grain = valueNoise(grainUV);
    grain = smoothstep(.55 - grainReach, .7 + .2 * grainMixer - grainReach, grain);
    grain *= grainMixer;
    finalShape = mix(finalShape, 0., grain);
  }

  vec3 fgColor = u_colorFront.rgb * u_colorFront.a;
  float fgOpacity = u_colorFront.a;
  vec3 bgColor = u_colorBack.rgb * u_colorBack.a;
  float bgOpacity = u_colorBack.a;

  vec3 color = fgColor * finalShape;
  float opacity = fgOpacity * finalShape;
  color += bgColor * (1. - opacity);
  opacity += bgOpacity * (1. - opacity);

  if (u_grainOverlay > 0.) {
    float grainOverlay = valueNoise(rotate(grainUV, 1.) + vec2(3.));
    grainOverlay = mix(grainOverlay, valueNoise(rotate(grainUV, 2.) + vec2(-1.)), .5);
    grainOverlay = pow(grainOverlay, 1.3);
    float grainOverlayV = grainOverlay * 2. - 1.;
    vec3 grainOverlayColor = vec3(step(0., grainOverlayV));
    float grainOverlayStrength = (u_grainOverlay <= 1. ? u_grainOverlay : sqrt(u_grainOverlay)) * abs(grainOverlayV);
    grainOverlayStrength = pow(grainOverlayStrength, .8);
    color = mix(color, grainOverlayColor, min(1., .5 * grainOverlayStrength));
    opacity += .5 * grainOverlayStrength;
  }
  opacity = clamp(opacity, 0., 1.);

  // Warm the paper a little toward the rim, like ink sitting on a sheet under glass.
  float rim = smoothstep(0.34, 0.5, dist);
  color *= mix(1.0, 0.92, rim);

  fragColor = vec4(color, opacity) * inside;
}
`

/** Printed engraving: hex grid, classic dots, cream paper, black ink. */
export const HALFTONE_PRINT = {
  colorFront: [0.08, 0.075, 0.07, 1] as [number, number, number, number],
  colorBack: [0.953, 0.945, 0.91, 1] as [number, number, number, number],
  size: 0.34,
  radius: 1.28,
  contrast: 0.78,
  grainMixer: 0.18,
  grainOverlay: 0.2,
  grainSize: 0.46,
  grid: 1,
  type: 0,
}
