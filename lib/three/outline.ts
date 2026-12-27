import * as THREE from "three";
import { INK } from "../engine/render";

/** An ink edge: the same shape, slightly swollen, seen from inside. */
export function outlineMaterial(width: number) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { width: { value: width }, ink: { value: new THREE.Color(INK.attack) } },
    vertexShader: `
      uniform float width;
      void main() {
        mat4 m = modelViewMatrix;
        #ifdef USE_INSTANCING
          m = modelViewMatrix * instanceMatrix;
        #endif
        vec4 p = m * vec4(position, 1.0);
        // Undo the stretch of each part so the edge is even all round.
        vec3 s = vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz));
        p.xyz += normalize(mat3(m) * (normal / max(s, vec3(1e-8)))) * width;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
