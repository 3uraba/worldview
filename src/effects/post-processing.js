/**
 * Display post-processing: a light scanline / vignette / grain pass.
 * No geometric distortion, so what you see stays aligned with what you click.
 */
import * as Cesium from 'cesium';

const SCAN_FRAGMENT = /* glsl */ `
uniform sampler2D colorTexture;
uniform float time;
uniform vec2 resolution;
in vec2 v_textureCoordinates;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 uv = v_textureCoordinates;
  vec2 fromCenter = uv - 0.5;
  float edge = dot(fromCenter, fromCenter);

  // Slight colour fringing that grows towards the screen edge.
  float shift = 0.0012 * edge * 4.0;
  vec3 color = vec3(
    texture(colorTexture, uv + vec2(shift, 0.0)).r,
    texture(colorTexture, uv).g,
    texture(colorTexture, uv - vec2(shift, 0.0)).b
  );

  // Scanlines locked to screen pixels so they stay crisp at any size.
  float line = 0.5 + 0.5 * sin(uv.y * resolution.y * 1.5708);
  color *= 1.0 - 0.07 * line;

  // A slow bright band rolling down the screen.
  float band = smoothstep(0.0, 0.08, 0.08 - abs(fract(uv.y - time * 0.05) - 0.5));
  color += band * 0.015;

  color += (hash(uv * resolution + fract(time)) - 0.5) * 0.025;
  color *= 1.0 - edge * 1.1;

  out_FragColor = vec4(color, 1.0);
}
`;

export class PostProcessing {
  constructor(viewer) {
    this.viewer = viewer;
    const start = performance.now();
    this.scan = viewer.scene.postProcessStages.add(new Cesium.PostProcessStage({
      fragmentShader: SCAN_FRAGMENT,
      uniforms: {
        time: () => (performance.now() - start) / 1000,
        resolution: () => new Cesium.Cartesian2(viewer.canvas.width, viewer.canvas.height),
      },
    }));

    const bloom = viewer.scene.postProcessStages.bloom;
    bloom.enabled = true;
    bloom.uniforms.glowOnly = false;
    bloom.uniforms.contrast = 128;
    bloom.uniforms.brightness = -0.3;
    bloom.uniforms.delta = 1.0;
    bloom.uniforms.sigma = 3.0;
    bloom.uniforms.stepSize = 1.0;
  }

  get enabled() {
    return this.scan.enabled;
  }

  toggle() {
    this.scan.enabled = !this.scan.enabled;
    this.viewer.scene.requestRender();
    return this.scan.enabled;
  }
}
