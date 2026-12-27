import * as THREE from "three";
import type { Outfit } from "../game/outfit";
import { type BallLook, ballMaps } from "./ball";
import { FIGURE_SCALE } from "./figure";
import { createPlayer, standing } from "./player";

/** What the camera frames in the locker. */
export type View = "player" | "back" | "boots" | "ball";

/** Eye and target for each view, in metres. The figure stands at the middle and faces the camera. */
const VIEWS: Record<View, { eye: [number, number, number]; look: [number, number, number]; turn: number }> = {
  player: { eye: [0, 1.5, -6.1], look: [0, 1.13, 0], turn: 0.35 },
  back: { eye: [0, 1.9, -4.1], look: [0, 1.5, 0], turn: Math.PI },
  boots: { eye: [0, 0.85, -3.1], look: [0, 0.4, -0.05], turn: 0.95 },
  ball: { eye: [0, 0.35, -5.2], look: [0, 0, 0], turn: 0 },
};

/** The player in their own kit with a foot on their ball, or the ball on its own up close. */
export function createLockerShow(canvas: HTMLCanvasElement, outfit: Outfit, look: BallLook, view: View) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
  const { eye, look: at, turn: start } = VIEWS[view];
  camera.position.set(...eye);
  camera.lookAt(...at);
  scene.add(new THREE.HemisphereLight("#fff8e4", "#5b6f5f", 2));
  const sun = new THREE.DirectionalLight("#fff4dc", 2.3);
  sun.position.set(3, 6, -5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.8, bottom: -2.5, far: 20 });
  scene.add(sun);
  const rim = new THREE.DirectionalLight("#ffd9a0", 1.1);
  rim.position.set(-4, 3, 5);
  scene.add(rim);

  const stage = new THREE.Group();
  scene.add(stage);
  const alone = view === "ball";
  const radius = alone ? 1 : 0.145 * FIGURE_SCALE;
  const maps = ballMaps(look, true);
  const leather = new THREE.MeshPhongMaterial({ ...maps, bumpScale: alone ? 5 : 1.6, specular: "#5a5a5a", shininess: 45 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 44), leather);
  ball.castShadow = true;
  stage.add(ball);

  const figure = alone ? undefined : createPlayer(outfit);
  let floor: THREE.Mesh | undefined;
  if (figure) {
    ball.position.set(0.175 * FIGURE_SCALE, radius, -0.27 * FIGURE_SCALE);
    ball.rotation.set(0.5, 0.4, 0.2);
    stage.add(figure.group);
    floor = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 0.12, 48), new THREE.MeshPhongMaterial({ color: "#1d7049" }));
    floor.position.y = -0.06;
    floor.receiveShadow = true;
    stage.add(floor);
  } else ball.rotation.z = 0.35;

  const began = performance.now();
  return {
    draw(width: number, height: number, dpr: number, turn: number, still = false) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // A narrow box steps back, so arms are never cut off.
      camera.fov = 28 * Math.max(1, 0.62 / camera.aspect);
      camera.updateProjectionMatrix();
      if (figure) {
        stage.rotation.y = start + turn;
        figure.pose(standing(still ? 0 : (performance.now() - began) / 1000));
      } else ball.rotation.y = turn;
      renderer.render(scene, camera);
    },
    dispose() {
      figure?.dispose();
      for (const m of [ball, floor]) {
        m?.geometry.dispose();
        (m?.material as THREE.Material | undefined)?.dispose();
      }
      maps.map.dispose();
      maps.bumpMap?.dispose();
      renderer.dispose();
    },
  };
}

