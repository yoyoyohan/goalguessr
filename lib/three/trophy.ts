import * as THREE from "three";

export const METALS = { gold: "#f0b32f", silver: "#cfd3d6", bronze: "#c9793a" };
export type Metal = keyof typeof METALS;

/** A cup of no competition in particular. Returns a function that draws it turned by `turn` radians. */
export function createTrophy(canvas: HTMLCanvasElement, metal: Metal) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 2.1, 9.4);
  camera.lookAt(0, 1.62, 0);
  scene.add(new THREE.HemisphereLight("#fff8e4", "#155c40", 1.6));
  for (const [x, y, z, power] of [[4, 6, 5, 2.6], [-5, 3, 2, 1.4], [0, 2, -6, 1.2]]) {
    const light = new THREE.DirectionalLight("#fff4dc", power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const cup = new THREE.Group();
  const shine = new THREE.MeshPhongMaterial({ color: METALS[metal], specular: "#fff6d8", shininess: 70, side: THREE.DoubleSide });
  const wood = new THREE.MeshPhongMaterial({ color: "#3a2417", specular: "#6b4a2c", shininess: 30 });
  const turned = (profile: number[][], material: THREE.Material) => cup.add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 48), material));
  turned([[0, 0], [0.86, 0], [0.86, 0.34], [0.72, 0.4], [0.72, 0.62], [0, 0.62]], wood);
  turned([[0.6, 0.62], [0.56, 0.72], [0.24, 0.84], [0.15, 1.02], [0.24, 1.14], [0.15, 1.26], [0.2, 1.42], [0.62, 1.66], [0.92, 2.08], [1.02, 2.6], [1.1, 2.98], [1.04, 3], [0.95, 2.6], [0.84, 2.12], [0.5, 1.74], [0, 1.62]], shine);
  for (const side of [-1, 1]) {
    const handle = new THREE.CatmullRomCurve3([[0.98, 2.74], [1.45, 2.86], [1.62, 2.45], [1.3, 2.02], [0.76, 1.86]].map(([x, y]) => new THREE.Vector3(x * side, y, 0)));
    cup.add(new THREE.Mesh(new THREE.TubeGeometry(handle, 40, 0.075, 12), shine));
  }
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 0.06), shine);
  plate.position.set(0, 0.17, 0.85);
  cup.add(plate);
  scene.add(cup);

  return {
    draw(width: number, height: number, dpr: number, turn: number) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      cup.rotation.y = turn;
      renderer.render(scene, camera);
    },
    dispose() {
      cup.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
      shine.dispose();
      wood.dispose();
      renderer.dispose();
    },
  };
}
