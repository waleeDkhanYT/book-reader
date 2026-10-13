export const leafVertexShader = /* glsl */ `
#define PI 3.14159265358979323846

uniform float uW;
uniform float uTheta;
uniform float uBend;
uniform float uSkew;
uniform float uDir;
uniform float uGrabY;

varying vec2 vUv;
varying vec3 vNormal;
varying float vWorldX;
varying float vS;

void main() {
  float s = position.x;
  // Dynamic grab tilt: when uGrabY = -0.5, t = 0.5 - position.y (bottom curls most)
  // When uGrabY = +0.5, t = 0.5 + position.y (top curls most)
  float t = clamp(0.5 + 2.0 * uGrabY * position.y, 0.0, 1.0);

  float c = uBend * (1.0 + uSkew * t);                // curvature (1/unit); row near grab point bends most
  float room = uDir > 0.0 ? (PI - uTheta) : uTheta;   // keep the free edge angle inside [0, PI]
  c = min(c, max(room - 0.02, 0.0) / uW);

  float a = uDir * c;                                  // signed curvature
  float phi0 = uTheta;
  float x;
  float z;

  if (abs(a) < 1e-4) {
    x = s * cos(phi0);
    z = s * sin(phi0);
  } else {
    x = (sin(phi0 + a * s) - sin(phi0)) / a;
    z = (cos(phi0) - cos(phi0 + a * s)) / a;
  }

  float phi = phi0 + a * s;                            // local angle at s
  vec3 p = vec3(x, position.y, z);

  vNormal = vec3(-sin(phi), 0.0, cos(phi));            // analytic normal
  vUv = uv;
  vWorldX = x;
  vS = s;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

export const leafFragmentShader = /* glsl */ `
#define PI 3.14159265358979323846

uniform sampler2D uFront;
uniform sampler2D uBack;
uniform float uW;
uniform float uShade;
uniform float uShadow;
uniform float uEdgeX;
uniform float uTurnTheta;

varying vec2 vUv;
varying vec3 vNormal;
varying float vWorldX;
varying float vS;

void main() {
  vec4 tex = gl_FrontFacing
    ? texture2D(uFront, vUv)
    : texture2D(uBack, vec2(1.0 - vUv.x, vUv.y));  // back face is mirrored in u

  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float d = abs(dot(n, normalize(vec3(-0.25, 0.35, 0.9))));

  float shade = mix(1.0, mix(0.72, 1.0, d), uShade);   // uShade = 0 at rest, so static pages are untouched
  float gutter = 1.0 - 0.08 * (1.0 - smoothstep(0.0, 0.06 * uW, vS));  // subtle spine darkening, all leaves

  // cheap cast shadow on static leaves beside a turning leaf's free edge:
  float dist = uTurnTheta < (PI * 0.5) ? (vWorldX - uEdgeX) : (uEdgeX - vWorldX);
  float sh = uShadow * (1.0 - smoothstep(0.0, 0.25 * uW, dist)) * step(0.0, dist);

  gl_FragColor = vec4(tex.rgb * shade * gutter * (1.0 - sh), 1.0);

  #include <colorspace_fragment>
}
`;
