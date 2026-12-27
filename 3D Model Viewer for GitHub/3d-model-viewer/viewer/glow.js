// Draws the scene (model plus scenery), with a soft glow around parts that give off light (and only those).
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const givesLight = (m) => Boolean(m.emissive?.getHex() && m.emissiveIntensity);

// What a material looks like when only its own light counts: black unless it glows.
function lightOnly(m) {
  return new THREE.MeshBasicMaterial({
    color: givesLight(m) ? m.emissive : 0x000000,
    map: givesLight(m) ? m.emissiveMap : null,
    transparent: m.transparent, opacity: m.opacity, side: m.side, depthWrite: m.depthWrite,
  });
}

export function createGlowRenderer(renderer, scene, camera, scenery) {
  const buffer = (samples) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
  const lightComposer = new EffectComposer(renderer, buffer(0));
  lightComposer.renderToScreen = false;
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.55, 0);
  lightComposer.addPass(new RenderPass(scene, camera));
  lightComposer.addPass(bloom);

  const addGlow = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, glow: { value: lightComposer.readBuffer.texture } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform sampler2D tDiffuse, glow; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv) + vec4(texture2D(glow, vUv).rgb, 0.0); }",
  });
  const composer = new EffectComposer(renderer, buffer(4));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(addGlow);
  composer.addPass(new OutputPass());

  let meshes = []; // { mesh, normal, light } for a model that glows, else empty
  let on = true;

  function drawLight() {
    const background = scene.background;
    scene.background = null;
    scenery.visible = false;
    for (const { mesh, light } of meshes) mesh.material = light;
    lightComposer.render();
    for (const { mesh, normal } of meshes) mesh.material = normal;
    scene.background = background;
    scenery.visible = true;
    addGlow.uniforms.glow.value = lightComposer.readBuffer.texture;
  }

  return {
    /** Tells the renderer which model is on the stage. */
    setModel(root) {
      for (const { light } of meshes) [light].flat().forEach((m) => m.dispose());
      const found = [];
      root.traverse((mesh) => mesh.isMesh && found.push(mesh));
      const glows = found.some((mesh) => [mesh.material].flat().some(givesLight));
      meshes = !glows ? [] : found.map((mesh) => ({
        mesh, normal: mesh.material,
        light: Array.isArray(mesh.material) ? mesh.material.map(lightOnly) : lightOnly(mesh.material),
      }));
    },
    setOn(value) { on = value; },
    setSize(width, height, ratio) {
      for (const each of [composer, lightComposer]) { each.setPixelRatio(ratio); each.setSize(width, height); }
    },
    render() {
      addGlow.enabled = on && meshes.length > 0;
      if (addGlow.enabled) drawLight();
      composer.render();
    },
  };
}
