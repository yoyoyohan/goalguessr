import * as THREE from "three";
import { ballTexture, type Kit3D } from "./scene";

/** One big ball for the locker. */
export function createBallShow(canvas: HTMLCanvasElement, colours: Kit3D["ball"]) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  camera.position.set(0, 0.35, 5.2);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight("#fff8e4", "#155c40", 2));
  const sun = new THREE.DirectionalLight("#fff4dc", 2.4);
  sun.position.set(-3, 5, 4);
  scene.add(sun);
  const material = new THREE.MeshPhongMaterial({ map: ballTexture(colours), specular: "#555555", shininess: 40 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
  ball.rotation.z = 0.35;
  scene.add(ball);
  return {
    draw(width: number, height: number, dpr: number, turn: number) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      ball.rotation.y = turn;
      renderer.render(scene, camera);
    },
    dispose() {
      ball.geometry.dispose();
      material.map?.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
