/**
 * WORLDVIEW — Post-Processing Effects
 * CRT scanlines, night vision, thermal, and bloom
 */
import * as Cesium from 'cesium';

// ── CRT Shader ──
const CRT_FRAGMENT = `
uniform sampler2D colorTexture;
uniform float time;
in vec2 v_textureCoordinates;

void main() {
  vec2 uv = v_textureCoordinates;
  
  // Barrel distortion
  vec2 center = uv - 0.5;
  float dist = dot(center, center);
  uv = uv + center * dist * 0.15;
  
  // RGB shift / chromatic aberration
  float offset = 0.002 + 0.001 * sin(time * 2.0);
  float r = texture(colorTexture, vec2(uv.x + offset, uv.y)).r;
  float g = texture(colorTexture, uv).g;
  float b = texture(colorTexture, vec2(uv.x - offset, uv.y)).b;
  
  vec3 color = vec3(r, g, b);
  
  // Scanlines
  float scanline = sin(uv.y * 800.0) * 0.06;
  color -= scanline;
  
  // Horizontal noise line
  float noiseLine = step(0.998, fract(sin(time * 43.0 + uv.y * 100.0) * 43758.5453));
  color += noiseLine * 0.08;
  
  // Vignette
  float vignette = 1.0 - dist * 1.8;
  color *= vignette;
  
  // Slight green tint for CRT feel
  color *= vec3(0.95, 1.05, 0.95);
  
  // Flicker
  float flicker = 0.97 + 0.03 * sin(time * 8.0);
  color *= flicker;
  
  out_FragColor = vec4(color, 1.0);
}
`;

// ── Night Vision Shader ──
const NIGHTVISION_FRAGMENT = `
uniform sampler2D colorTexture;
uniform float time;
in vec2 v_textureCoordinates;

float random(vec2 st) {
  return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
}

void main() {
  vec2 uv = v_textureCoordinates;
  vec3 color = texture(colorTexture, uv).rgb;
  
  // Convert to luminance
  float lum = dot(color, vec3(0.299, 0.587, 0.114));
  
  // Amplify brightness (night vision effect)
  lum = pow(lum, 0.7) * 1.4;
  
  // Green channel mapping
  vec3 nightColor = vec3(lum * 0.15, lum * 1.0, lum * 0.1);
  
  // Noise grain
  float noise = random(uv + fract(time * 0.1)) * 0.12;
  nightColor += noise * vec3(0.05, 0.1, 0.03);
  
  // Circular vignette (scope effect)
  vec2 center = uv - 0.5;
  float dist = length(center);
  float vignette = smoothstep(0.5, 0.35, dist);
  nightColor *= vignette;
  
  // Scanlines (subtle)
  float scan = sin(uv.y * 600.0) * 0.03;
  nightColor -= scan;
  
  out_FragColor = vec4(nightColor, 1.0);
}
`;

// ── Thermal Shader ──
const THERMAL_FRAGMENT = `
uniform sampler2D colorTexture;
uniform float time;
in vec2 v_textureCoordinates;

vec3 thermalPalette(float t) {
  // Black -> Blue -> Magenta -> Red -> Yellow -> White
  if (t < 0.15) return mix(vec3(0.0, 0.0, 0.1), vec3(0.0, 0.0, 0.6), t / 0.15);
  if (t < 0.35) return mix(vec3(0.0, 0.0, 0.6), vec3(0.6, 0.0, 0.6), (t - 0.15) / 0.2);
  if (t < 0.55) return mix(vec3(0.6, 0.0, 0.6), vec3(0.9, 0.1, 0.0), (t - 0.35) / 0.2);
  if (t < 0.8) return mix(vec3(0.9, 0.1, 0.0), vec3(1.0, 0.9, 0.0), (t - 0.55) / 0.25);
  return mix(vec3(1.0, 0.9, 0.0), vec3(1.0, 1.0, 1.0), (t - 0.8) / 0.2);
}

void main() {
  vec2 uv = v_textureCoordinates;
  vec3 color = texture(colorTexture, uv).rgb;
  
  // Convert to intensity
  float intensity = dot(color, vec3(0.299, 0.587, 0.114));
  
  // Apply slight wave distortion (heat shimmer)
  float shimmer = sin(uv.y * 50.0 + time * 2.0) * 0.001;
  intensity += texture(colorTexture, uv + vec2(shimmer, 0.0)).r * 0.1;
  intensity = clamp(intensity, 0.0, 1.0);
  
  // Map to thermal palette
  vec3 thermal = thermalPalette(intensity);
  
  // Subtle noise
  float noise = fract(sin(dot(uv + time * 0.05, vec2(12.9898, 78.233))) * 43758.5453) * 0.04;
  thermal += noise;
  
  out_FragColor = vec4(thermal, 1.0);
}
`;

export class PostProcessing {
  constructor(viewer) {
    this.viewer = viewer;
    this.activeEffect = 'default';
    this.stages = {};
    this.timeUniform = { time: 0 };

    this.setupEffects();
    this.setEffect('crt'); // Set CRT as default
    this.startTimeUpdate();
  }

  setupEffects() {
    const stages = this.viewer.scene.postProcessStages;

    // Enable built-in bloom (always on, subtle)
    if (stages.bloom) {
      stages.bloom.enabled = true;
      stages.bloom.uniforms.glowOnly = false;
      stages.bloom.uniforms.brightness = 0.0;
      stages.bloom.uniforms.delta = 1.0;
      stages.bloom.uniforms.sigma = 2.0;
      stages.bloom.uniforms.stepSize = 1.0;
      stages.bloom.uniforms.contrast = 120;
    }

    // CRT effect
    this.stages.crt = new Cesium.PostProcessStage({
      fragmentShader: CRT_FRAGMENT,
      uniforms: {
        time: () => this.timeUniform.time,
      },
    });
    this.stages.crt.enabled = false;
    stages.add(this.stages.crt);

    // Night Vision
    this.stages.nightvision = new Cesium.PostProcessStage({
      fragmentShader: NIGHTVISION_FRAGMENT,
      uniforms: {
        time: () => this.timeUniform.time,
      },
    });
    this.stages.nightvision.enabled = false;
    stages.add(this.stages.nightvision);

    // Thermal
    this.stages.thermal = new Cesium.PostProcessStage({
      fragmentShader: THERMAL_FRAGMENT,
      uniforms: {
        time: () => this.timeUniform.time,
      },
    });
    this.stages.thermal.enabled = false;
    stages.add(this.stages.thermal);
  }

  startTimeUpdate() {
    const update = () => {
      this.timeUniform.time = performance.now() / 1000;
      requestAnimationFrame(update);
    };
    requestAnimationFrame(update);
  }

  setEffect(effectName) {
    // Disable all effects
    for (const [name, stage] of Object.entries(this.stages)) {
      stage.enabled = false;
    }

    // Enable selected
    this.activeEffect = effectName;
    if (effectName !== 'default' && this.stages[effectName]) {
      this.stages[effectName].enabled = true;
    }

    // Update bloom for different modes
    const bloom = this.viewer.scene.postProcessStages.bloom;
    if (bloom) {
      switch (effectName) {
        case 'crt':
          bloom.uniforms.brightness = -0.1;
          bloom.uniforms.contrast = 130;
          break;
        case 'nightvision':
          bloom.uniforms.brightness = 0.05;
          bloom.uniforms.contrast = 140;
          break;
        case 'thermal':
          bloom.uniforms.brightness = 0.0;
          bloom.uniforms.contrast = 110;
          break;
        default:
          bloom.uniforms.brightness = 0.0;
          bloom.uniforms.contrast = 120;
      }
    }
  }

  getActiveEffect() {
    return this.activeEffect;
  }

  destroy() {
    const stages = this.viewer.scene.postProcessStages;
    for (const stage of Object.values(this.stages)) {
      stages.remove(stage);
    }
  }
}
