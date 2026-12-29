// The evening over the campus, shared by the dome and the hills: the sun has just gone down behind the north-west ridge.
export const SUNSET = /* glsl */`
  vec3 sunset(vec3 d, float h) {
    vec2 a = normalize(d.xz + 1e-4); float near_ = dot(a, normalize(vec2(-.42, -1.))) * .5 + .5, w = pow(near_, 5.);
    return vec3(1.7, .62, .10) * exp(-h * 20.) * w + vec3(.62, .42, .20) * exp(-h * 8.) * w * .16 + vec3(.04, .19, .36) * exp(-h * 3.2) * (.35 + .6 * near_) * .7;
  }`;
