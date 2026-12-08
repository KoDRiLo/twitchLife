/**
 * The dev-only Forma page (forma.html): evaluates a tools/forma script in the browser with Forma's WASM engine and shows
 * the scene it exports, so a model can be looked at before its GLB is exported into public/models.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadForma, type FormaObservation } from 'forma-3d/edge';
import wasmUrl from 'forma-3d/forma.wasm?url';
import { formaSources } from './formaSources';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const fileSelect = $<HTMLSelectElement>('file');
const status = $<HTMLDivElement>('status');
const partsTable = $<HTMLTableElement>('parts');
const log = $<HTMLPreElement>('log');
const wire = $<HTMLInputElement>('wire');
const humanToggle = $<HTMLInputElement>('human');
const spread = $<HTMLInputElement>('spread');
const view = $<HTMLDivElement>('view');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
view.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2340);
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x4a3a30, 1.6));
const sun = new THREE.DirectionalLight(0xfff1dd, 2.4);
sun.position.set(8, 14, 6);
scene.add(sun);
const grid = new THREE.GridHelper(40, 40, 0xff3d8b, 0x5a4a78);
scene.add(grid);
scene.add(new THREE.AxesHelper(1.5));

// A 1.8 m person standing 1.5 m off the origin, for scale.
const human = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.22, 1.36, 4, 12),
  new THREE.MeshStandardMaterial({ color: 0x25d9e6, transparent: true, opacity: 0.55 }),
);
human.position.set(-1.5, 0.9, 0);
scene.add(human);

const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 2000);
camera.position.set(6, 4, 8);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

function resize(): void {
  const { clientWidth: w, clientHeight: h } = view;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

const engine = await loadForma(fetch(wasmUrl));
const loader = new GLTFLoader();
let model: THREE.Object3D | null = null;
let solo: string | null = null;

/** Points the camera at the model so it fills the view, from the front-right and above. */
function frame(object: THREE.Object3D): void {
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3()).length();
  const centre = box.getCenter(new THREE.Vector3());
  controls.target.copy(centre);
  camera.position.copy(centre).add(new THREE.Vector3(0.8, 0.55, 1).normalize().multiplyScalar(size * 1.2 + 1));
  camera.near = size / 500 + 0.01;
  camera.far = size * 50 + 100;
  camera.updateProjectionMatrix();
}

/** Puts each part back where Forma placed it, or, with «в ряд» ticked, side by side along x with a 1 m gap. */
function layOut(root: THREE.Object3D): void {
  for (const child of root.children) child.position.copy(child.userData.home ?? (child.userData.home = child.position.clone()));
  if (!spread.checked) return;
  let x = 0;
  for (const child of root.children) {
    const box = new THREE.Box3().setFromObject(child);
    if (box.isEmpty()) continue;
    child.position.x += x - box.min.x;
    x += box.max.x - box.min.x + 1;
  }
}

function applyDisplay(): void {
  human.visible = humanToggle.checked;
  model?.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      for (const m of [o.material].flat()) (m as THREE.MeshStandardMaterial).wireframe = wire.checked;
    }
  });
  if (!model) return;
  layOut(model);
  for (const child of model.children) {
    const names: string[] = [];
    child.traverse((o) => names.push(o.name));
    child.visible = solo === null || names.includes(solo);
  }
  for (const row of partsTable.querySelectorAll<HTMLTableRowElement>('tr.part')) {
    row.classList.toggle('solo', row.dataset.part === solo);
  }
}

function showParts(obs: FormaObservation): void {
  const fmt = (n: number) => n.toFixed(2);
  partsTable.innerHTML = '<tr><th>частина</th><th>трикутн.</th><th>розмір, м (x×y×z)</th><th></th></tr>';
  for (const [name, inv] of Object.entries(obs.parts)) {
    const row = partsTable.insertRow();
    row.className = 'part';
    row.dataset.part = name;
    row.insertCell().textContent = name;
    row.insertCell().textContent = String(inv.tris);
    row.insertCell().textContent = inv.size.map(fmt).join('×');
    row.insertCell().textContent = inv.watertight ? '' : '⚠ не замкнена';
    row.onclick = () => {
      solo = solo === name ? null : name;
      applyDisplay();
    };
  }
}

/** Evaluates the chosen script in a fresh session and swaps its scene in; `reframe` moves the camera to it. */
async function show(name: string, reframe: boolean): Promise<void> {
  const code = formaSources[name];
  if (code === undefined) return;
  const session = engine.createSession();
  try {
    const t0 = performance.now();
    const obs = session.eval(code, { strict: true });
    if (!obs.ok) throw new Error(obs.text);
    const glb = session.exportSceneBytes('glb');
    const gltf = await loader.parseAsync(glb.slice().buffer, '');
    if (model) scene.remove(model);
    model = gltf.scene;
    scene.add(model);
    if (solo !== null && !(solo in obs.parts)) solo = null;
    showParts(obs);
    applyDisplay();
    if (reframe) frame(model);
    Object.assign(window, { formaViewer: { model, obs, camera, controls } });
    const tris = Object.values(obs.parts).reduce((sum, p) => sum + p.tris, 0);
    status.className = 'ok';
    status.textContent = `✓ ${name}: ${Object.keys(obs.parts).length} частин, ${tris} трикутників, ${(performance.now() - t0).toFixed(0)} мс`;
    log.textContent = obs.warnings.join('\n');
  } catch (e) {
    status.className = 'err';
    status.textContent = `✗ ${name}: помилка (показано попередній стан)`;
    log.textContent = e instanceof Error ? e.message : String(e);
  } finally {
    session.free();
  }
}

function fillFiles(): void {
  const current = fileSelect.value || new URLSearchParams(location.search).get('file') || '';
  fileSelect.innerHTML = '';
  for (const name of Object.keys(formaSources)) fileSelect.add(new Option(name, name, false, name === current));
}

fileSelect.onchange = () => {
  solo = null;
  history.replaceState(null, '', `?file=${encodeURIComponent(fileSelect.value)}`);
  void show(fileSelect.value, true);
};
wire.onchange = humanToggle.onchange = applyDisplay;
spread.onchange = () => {
  applyDisplay();
  if (model) frame(model);
};

fillFiles();
void show(fileSelect.value, true);

// A saved .forma file re-evaluates in place, keeping the camera where it is.
import.meta.hot?.accept('./formaSources', (mod) => {
  if (!mod) return;
  Object.assign(formaSources, mod.formaSources);
  for (const name of Object.keys(formaSources)) if (!(name in mod.formaSources)) delete formaSources[name];
  fillFiles();
  void show(fileSelect.value, false);
});
