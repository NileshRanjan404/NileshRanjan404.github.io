// Light of the street lamps, shared by the ground and the falling snow. Needs `uniform vec2 zero`.
export const LAMPS = /* glsl */`
  // The street lamps stand on a regular grid, so the nearest ones can be worked out instead of being real lights.
  float bulb(vec3 at, vec3 P, vec3 n) { vec3 d = at - P; float q = dot(d, d), c = d.y / sqrt(q); return (max(dot(n, d) / sqrt(q), 0.) * .9 + .1) * smoothstep(.3, .8, c) * 46. / (q + 14.); }
  float street(vec3 P, vec3 n) {
    vec2 L = P.xz + zero; float e = 0., a = (clamp(floor(L.x / 176. + 2.), 0., 3.) - 1.5) * 176., s = clamp(floor((L.y - 49.) / 160. + .5), -3., 0.) * 160. + 49.;
    float m = floor((L.y - 9.) / 20.), k = floor(L.x / 22.); vec2 near_ = vec2(fract((L.y - 9.) / 20.) > .5 ? 1. : -1., fract(L.x / 22.) > .5 ? 1. : -1.);
    for (int i = 0; i < 2; i++) {
      float u = m + float(i) * near_.x, w = k + float(i) * near_.y, z = u * 20. + 19., x = w * 22. + 11.;
      if (z > -431. && z < 49.) e += bulb(vec3(a + (mod(u, 2.) < 1. ? 6.6 : -6.6), 7.2, z), vec3(L.x, P.y, L.y), n);
      if (x > -264. && x < 264.) e += bulb(vec3(x, 7.2, s + (mod(w, 2.) < 1. ? 6.6 : -6.6)), vec3(L.x, P.y, L.y), n);
    }
    return e;
  }
`;
