/* eslint-disable react-hooks/immutability */

import {
  Component,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  Canvas,
  createPortal,
  useFrame,
  useThree,
} from '@react-three/fiber';

import {
  Line,
  OrbitControls,
  useGLTF,
} from '@react-three/drei';

import * as THREE from 'three';

import {
  applyPrintTextureProps,
  computeUvBounds,
  EDITOR_W,
  EDITOR_H,
} from '../lib/shirtTexture';
import { useI18n } from '../i18n/i18n-context';
import l from './ShirtViewer3D.module.css';

// Renders once the model above it in the same Suspense has loaded.
function ModelReady({ url, onReady }) {
  useEffect(() => { onReady(url); }, [url, onReady]);
  return null;
}

/* =========================================================
   MODELS
========================================================= */

const MODEL_URLS = {
  male: '/models/t-shirt_t.glb',
  gildan: '/models/GILDAN_T-SHIRT.glb',
  gildan2: '/models/GILDAN_T_SHIRT.glb',
  // Same model as gildan2, sold as its own sub-model.
  gildan_hummer: '/models/GILDAN_T_SHIRT.glb',
  hoodie: '/models/hoodie_version.glb',
  gildan_hoodie: '/models/gildan_hoodie.glb',
  hoodie_zip: '/models/sabey-agili.glb',
  bomber: '/models/bomber.glb',
  polo_long: '/models/polo_long.glb',
  cap: '/models/cap-print-areas.glb',
  tote: '/models/tote_main.glb',
  polo: '/models/polo-print.glb',
  longsleeve: '/models/long-sleeve_t.glb',
  mug: '/models/mug-print-zones.glb',
  pillow: '/models/pillow-print.glb',
};

// Per-model tweaks. Every model needs a FRONT_PRINT mesh or material;
// a BACK_PRINT one is optional and enables back-side printing.
//  rotationY:  turns the model so its front faces the camera (+Z).
//  printFit:   how the 326x500 editor canvas is laid onto a print surface:
//    'stretch'  whole canvas → whole surface (t-shirt: the surface already
//               has roughly the editor's proportions).
//    'squeeze'  whole canvas, narrowed horizontally by a printWidthBoost-
//               tuned amount (was used for an older hoodie model; kept
//               for models that need a hand-tuned fit).
//    'band'     a full-width horizontal band of the canvas, cut to the
//               surface's true proportions, covers the WHOLE surface. For
//               wide, short panels like a cap: designs keep their shape and
//               can fill the entire printable area.
//    'column'   the same for surfaces narrower than the editor (polo front):
//               a full-height, centred column of the canvas covers it.
//    'fit'      'band' or 'column', per side, whichever the surface needs.
//  wrapPrint:  name of a print surface that wraps all the way around (mug).
//               It becomes the single front print, edited as an unrolled
//               label that spans the whole circumference.
//  wrapCenterU: texture u (0..1) that the label's centre is printed at;
//               the label seam then sits half a turn away from it.
//  wrapGapU:   unprinted fraction of a turn on each side of the seam (e.g.
//               where a mug handle is attached).
//  scale:      optional size multiplier on top of the automatic fit.
//  flipV:      the print surfaces' UV v-axis runs bottom→top (the other
//               models run top→bottom), so it is mirrored on load.
//               true = both sides, or a list of sides, e.g. ['back'].
//  printZone:  per side, the name of the mesh that holds the model's whole
//               print zone, for models whose print mesh has triangles
//               missing. The print surface takes that mesh's shape and the
//               artwork may fill all of it (no clean-rectangle clipping).
//  fullPrint:  the print surface is used as shaped (no clean-rectangle
//               clipping), e.g. the polo, whose zone has a notch for the
//               button placket and is printable on both sides of it.
//  fabricMaterial: name prefix (or list of prefixes) of the garment's fabric
//               materials. When set,
//               every other non-print part (e.g. a zipper) is hardware: it
//               keeps HARDWARE_COLOR instead of taking the garment colour.
const MODEL_OPTIONS = {
  // t-shirt_t.glb (classic t-shirt, 72 cm long, units = garment length):
  // FRONT_PRINT 27x50 cm, BACK_PRINT 30.5x51 cm, clean rectangles with
  // planar UVs.
  male: { rotationY: 0, printFit: 'fit', fullPrint: true },
  // GILDAN_T-SHIRT.glb (t-shirt sub-model): FRONT_PRINT 27x54 cm,
  // BACK_PRINT 30.5x51 cm, both narrower than the editor. Standard UVs.
  gildan: { rotationY: 0, printFit: 'column', fullPrint: true },
  // GILDAN_T_SHIRT.glb (t-shirt sub-model GILDAN_2): FRONT_PRINT 35x52 cm
  // (wider than the editor), BACK_PRINT 30.5x51 cm (narrower). Standard UVs.
  gildan2: { rotationY: 0, printFit: 'fit', fullPrint: true },
  gildan_hummer: { rotationY: 0, printFit: 'fit', fullPrint: true },
  // gildan_hoodie.glb (hoodie sub-model): FRONT_PRINT 30x28 cm above the
  // pocket, BACK_PRINT 33x44 cm, both wider than the editor. Standard UVs.
  gildan_hoodie: { rotationY: 0, printFit: 'band', fullPrint: true, outlineLift: 0.02 },
  // hoodie_version.glb (85 cm long, units = garment length): FRONT_PRINT
  // 30x33 cm, BACK_PRINT 33x50.5 cm, clean rectangles on the fabric with
  // planar UVs, so the artwork fills them to the edge.
  // outlineLift: the pocket's top edge stands over the zone's lower edge.
  hoodie: { rotationY: 0, printFit: 'fit', fullPrint: true, outlineLift: 0.02 },
  // sabey-agili.glb: one FABRIC body; FRONT_PRINT_LEFT / _RIGHT either side of
  // the zipper (merged on load, see mergeSplitPrintPanels) and BACK_PRINT,
  // cut from the body along the print frames drawn in its original texture
  // (outermost layer only: the shell's lining shares those UVs). Planar UVs.
  hoodie_zip: { rotationY: 0, printFit: 'fit', fullPrint: true },
  // bomber.glb (72 cm long, units = garment length): FRONT_PRINT 30x46 cm,
  // BACK_PRINT 30x51 cm, clean rectangles with planar UVs.
  bomber: { rotationY: 0, printFit: 'fit', fullPrint: true },
  // polo_long.glb (polo sub-model, 72 cm long): FRONT_PRINT 27x48 cm with a
  // 5x10.5 cm notch for the placket, BACK_PRINT 30.5x51 cm. Planar UVs.
  polo_long: { rotationY: 0, printFit: 'fit', fullPrint: true },
  // cap-print-areas.glb: brim faces +Z; print_front on the crown, print_back
  // above the strap, both with curved (unwrapped) UVs; V flipped to the
  // site convention when the file was packed. printLift keeps the print
  // above the crown seams.
  // outlineSmooth: the zone edges follow the crown's wrinkles, so the dashed
  // line is evened out (share of the print mesh size) and lifted higher.
  cap: { rotationY: 0, printFit: 'band', fullPrint: true, printLift: 0.004, outlineLift: 0.02, outlineSmooth: 0.03 },
  // tote_main.glb: square-ish front/back print panels, front faces +Z.
  // outlineLift: the "print area" line sits higher off the print (share of
  // the print mesh's size, default 0.008), as the bag's fabric bulges over it.
  tote: { rotationY: 0, printFit: 'band', outlineLift: 0.025 },
  // polo-print.glb: one fabric mesh (buttons included, they take the colour).
  // FRONT_PRINT 27x48 cm with a notch around the button placket, printable on
  // both sides of it; BACK_PRINT 30.5x47.5 cm. Standard UVs.
  polo: { rotationY: 0, printFit: 'column', fullPrint: true },
  // long-sleeve_t.glb (72 cm long): FRONT_PRINT 27x54 cm, BACK_PRINT
  // 30.5x51 cm, clean rectangles with planar UVs.
  longsleeve: { rotationY: 0, printFit: 'fit', fullPrint: true },
  // pillow-print.glb: ~33x49 cm front/back panels, flipped UVs.
  pillow: { rotationY: 0, printFit: 'stretch', flipV: true },
  // mug-print-zones.glb: one 360° print_wrap zone, UV seam at the handle
  // (+X), which is attached ±11.6° around it. The label runs all the way
  // round except ±16° at the handle (≈328° printable), so its edges sit
  // beside the handle. Shown handle-right, small enough that the unrolled
  // label (π × diameter) fits on screen (see WRAP_LABEL_SPREAD).
  mug: { rotationY: 0, printFit: 'band', flipV: true, wrapPrint: 'print_wrap', wrapGapU: 0.045 },
};

const PRINT_MATERIAL_NAME = 'FRONT_PRINT';
const BACK_PRINT_MATERIAL_NAME = 'BACK_PRINT';
// Other exporters' names for the same surfaces (e.g. mug-print-zones.glb).
const PRINT_NAME_ALIASES = {
  front: [PRINT_MATERIAL_NAME, 'print_front'],
  back: [BACK_PRINT_MATERIAL_NAME, 'print_back'],
};

// Colour of non-fabric parts such as zippers (see MODEL_OPTIONS.fabricMaterial).
const HARDWARE_COLOR = '#000000';

// texture = a · canvas + b, per axis, in 0..1 units. Identity = 'stretch'.
const IDENTITY_MAPPING = { ax: 1, bx: 0, ay: 1, by: 0 };
const NO_ZONES = {};

// Every model is scaled (uniformly, never distorted) so that on load it fills
// the same share of the viewer, whatever the model's shape and the screen
// size: FIT_HEIGHT of the view's height or FIT_WIDTH of its width, whichever
// is reached first. Recomputed when the viewer is resized.
const CAMERA_DISTANCE = 2.25;
const CAMERA_FOV = 38;
// Zoom in up to 3×; never out past the starting view, so the garment can't shrink.
const MIN_DISTANCE = CAMERA_DISTANCE / 3;
const MAX_DISTANCE = CAMERA_DISTANCE;
const FIT_HEIGHT = 0.84;
const FIT_WIDTH = 0.82;
// A 360° label (mug) is edited as an unrolled strip that can stick out to
// one side of the object by up to ~1.6× its printable width; fit that strip.
const WRAP_LABEL_SPREAD = 1.6;

// Uniform scale that fits a box of raw size (w, h, d) into the view,
// accounting for perspective (the front face sits closer to the camera).
function fitScale({ w, h, d }, aspect) {
  const tan = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));
  const visH = 2 * CAMERA_DISTANCE * tan;
  const visW = visH * aspect;
  const along = (extent, visible, fill) =>
    (fill * visible * CAMERA_DISTANCE) /
    (extent * CAMERA_DISTANCE + (fill * visible * d) / 2);
  return Math.min(along(h, visH, FIT_HEIGHT), along(w, visW, FIT_WIDTH));
}


/* =========================================================
   HELPERS
========================================================= */

function matchesPrintName(object, material, name) {
  const objectName = String(object?.name || '');
  const materialName = String(material?.name || '');

  return (
    objectName === name ||
    objectName.startsWith(`${name}.`) ||
    materialName === name ||
    materialName.startsWith(`${name}.`)
  );
}

// 'front' | 'back' | null
function printSideOf(object, material) {
  for (const side of ['front', 'back']) {
    if (PRINT_NAME_ALIASES[side].some((name) => matchesPrintName(object, material, name))) return side;
  }
  return null;
}

// A 360° print surface (MODEL_OPTIONS.wrapPrint) is the model's single
// front print: the editor shows it as an unrolled label (see
// PrintAreaProjector), so artwork can be placed anywhere around the object.
function markWrapPrint(root, name, centerU, gapU) {
  root.traverse((object) => {
    if (!object.isMesh || !matchesPrintName(object, object.material, name)) return;
    object.name = PRINT_MATERIAL_NAME;
    object.userData.wrapPrint = true;
    object.userData.wrapCenterU = centerU ?? 0.5;
    object.userData.wrapGapU = gapU ?? 0;
  });
}

// Mirror the UV v-coordinate within its own range (see MODEL_OPTIONS.flipV).
// Works on a copy: the geometry is shared with the cached GLB scene.
function flipUvV(mesh) {
  const geometry = mesh.geometry.clone();
  const uv = geometry.attributes.uv;
  const bounds = computeUvBounds(geometry);
  if (!uv || !bounds) return;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setY(i, bounds.minV + bounds.maxV - uv.getY(i));
  }
  uv.needsUpdate = true;
  mesh.geometry = geometry;
}

// Non-print part that must not take the garment colour (e.g. a zipper).
function isHardware(material, fabricMaterial) {
  if (!fabricMaterial) return false;
  const name = String(material?.name || '');
  return ![].concat(fabricMaterial).some((prefix) => name.startsWith(prefix));
}

/**
 * True width/height (model units) of the area the UV rectangle covers on the
 * surface: the average UV Jacobian |dp/du|, |dp/dv| over the UV domain.
 * Unlike the bounding box this is correct for curved panels (e.g. the cap
 * front wraps around the crown). Weighting by UV area keeps near-degenerate
 * UV triangles (common in non-indexed exports) from skewing the result.
 */
function getTrueSurfaceSize(geometry, uvBounds) {
  const position = geometry?.attributes?.position;
  const uv = geometry?.attributes?.uv;
  if (!position || !uv || !uvBounds) return null;

  const index = geometry.index;
  const triCount = index ? index.count / 3 : position.count / 3;
  const vert = (t, k) => (index ? index.getX(t * 3 + k) : t * 3 + k);

  const p0 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const dpdu = new THREE.Vector3();
  const dpdv = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  let sumU = 0;
  let sumV = 0;
  let sumWeight = 0;

  for (let t = 0; t < triCount; t += 1) {
    const i0 = vert(t, 0);
    const i1 = vert(t, 1);
    const i2 = vert(t, 2);

    p0.fromBufferAttribute(position, i0);
    e1.fromBufferAttribute(position, i1).sub(p0);
    e2.fromBufferAttribute(position, i2).sub(p0);

    const du1 = uv.getX(i1) - uv.getX(i0);
    const dv1 = uv.getY(i1) - uv.getY(i0);
    const du2 = uv.getX(i2) - uv.getX(i0);
    const dv2 = uv.getY(i2) - uv.getY(i0);
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-12) continue;

    dpdu.copy(e1).multiplyScalar(dv2).sub(tmp.copy(e2).multiplyScalar(dv1)).divideScalar(det);
    dpdv.copy(e2).multiplyScalar(du1).sub(tmp.copy(e1).multiplyScalar(du2)).divideScalar(det);

    const weight = Math.abs(det) / 2; // UV-space triangle area
    sumU += dpdu.length() * weight;
    sumV += dpdv.length() * weight;
    sumWeight += weight;
  }

  if (!sumWeight || !sumV) return null;

  const width = (sumU / sumWeight) * (uvBounds.maxU - uvBounds.minU);
  const height = (sumV / sumWeight) * (uvBounds.maxV - uvBounds.minV);

  return height > 1e-9 ? { width, height } : null;
}

function getTrueSurfaceAspect(geometry, uvBounds) {
  const size = getTrueSurfaceSize(geometry, uvBounds);
  return size ? size.width / size.height : null;
}

function findPrintPanel(root, name) {
  let hit = null;
  root.traverse((object) => {
    if (hit || !object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (object.name === name || materials.some((m) => m?.name === name)) hit = object;
  });
  return hit;
}

/**
 * Some models split a print area around a feature, e.g. the zip hoodie has
 * FRONT_PRINT_LEFT / FRONT_PRINT_RIGHT on either side of the zipper. Merge
 * such a pair into ONE `baseName` mesh whose UVs lay the panels out side by
 * side at their true widths, with the gap between them left empty. One
 * design then reads continuously across both panels (the part that falls
 * on the zipper is simply not printed), and the rest of the viewer treats
 * it like any single print surface.
 */
function mergeSplitPrintPanels(root, baseName) {
  const a = findPrintPanel(root, `${baseName}_LEFT`);
  const b = findPrintPanel(root, `${baseName}_RIGHT`);
  if (!a || !b || !a.parent) return;

  root.updateMatrixWorld(true);

  const parent = a.parent;
  const toParent = new THREE.Matrix4().copy(parent.matrixWorld).invert();

  const prepare = (mesh) => {
    const geometry = mesh.geometry.index
      ? mesh.geometry.toNonIndexed()
      : mesh.geometry.clone();

    geometry.applyMatrix4(
      new THREE.Matrix4().multiplyMatrices(toParent, mesh.matrixWorld)
    );

    const uvBounds = computeUvBounds(geometry);
    const box = new THREE.Box3().setFromBufferAttribute(geometry.attributes.position);

    return {
      geometry,
      uvBounds,
      box,
      size: getTrueSurfaceSize(geometry, uvBounds),
    };
  };

  // Order by position so the first panel is the one on screen-left (-X)
  // when the model faces the camera, whatever the panels are named.
  let [first, second] = [prepare(a), prepare(b)];
  if (first.box.min.x > second.box.min.x) [first, second] = [second, first];

  if (!first.uvBounds || !second.uvBounds || !first.size || !second.size) return;

  const gap = Math.max(0, second.box.min.x - first.box.max.x);
  const total = first.size.width + gap + second.size.width;

  // Normalised UVs per panel, then u moved into that panel's slot.
  const remapUvs = ({ geometry, uvBounds }, slotStart, slotWidth) => {
    const uv = geometry.attributes.uv;
    const pos = geometry.attributes.position;
    const spanU = uvBounds.maxU - uvBounds.minU || 1;
    const spanV = uvBounds.maxV - uvBounds.minV || 1;

    // Does u grow towards +X (screen-right)? Flip the panel if not.
    let meanU = 0;
    let meanX = 0;
    for (let i = 0; i < uv.count; i += 1) {
      meanU += uv.getX(i);
      meanX += pos.getX(i);
    }
    meanU /= uv.count;
    meanX /= uv.count;
    let cov = 0;
    for (let i = 0; i < uv.count; i += 1) {
      cov += (uv.getX(i) - meanU) * (pos.getX(i) - meanX);
    }

    const out = new Float32Array(uv.count * 2);
    for (let i = 0; i < uv.count; i += 1) {
      let t = (uv.getX(i) - uvBounds.minU) / spanU;
      if (cov < 0) t = 1 - t;
      out[i * 2] = (slotStart + t * slotWidth) / total;
      out[i * 2 + 1] = (uv.getY(i) - uvBounds.minV) / spanV;
    }
    return out;
  };

  const uvA = remapUvs(first, 0, first.size.width);
  const uvB = remapUvs(second, first.size.width + gap, second.size.width);

  const concat = (name, itemSize) => {
    const x = first.geometry.attributes[name];
    const y = second.geometry.attributes[name];
    if (!x || !y) return null;
    const arr = new Float32Array((x.count + y.count) * itemSize);
    arr.set(x.array.slice(0, x.count * itemSize), 0);
    arr.set(y.array.slice(0, y.count * itemSize), x.count * itemSize);
    return new THREE.BufferAttribute(arr, itemSize);
  };

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', concat('position', 3));
  const normals = concat('normal', 3);
  if (normals) merged.setAttribute('normal', normals);
  else merged.computeVertexNormals();

  const uvs = new Float32Array(uvA.length + uvB.length);
  uvs.set(uvA, 0);
  uvs.set(uvB, uvA.length);
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();

  const sourceMaterial = Array.isArray(a.material) ? a.material[0] : a.material;
  const material = sourceMaterial.clone();
  material.name = baseName;

  const mesh = new THREE.Mesh(merged, material);
  mesh.name = baseName;
  // Two panels with a deliberate gap (the zipper) between them.
  mesh.userData.splitPrint = true;

  parent.add(mesh);
  a.removeFromParent();
  b.removeFromParent();
}

/**
 * Drops print triangles that reuse texture already used elsewhere on the
 * surface. Some models fold the cloth (e.g. the T-shirt's waist wrinkle) so
 * two separate places share the same UV area; artwork there would show up
 * twice, a stray piece on the side. Of each overlapping pair the triangle
 * that faces the viewer less (the hidden fold) is removed.
 */
const FOLD_GRID = 128;
function dropUvOverlaps(geometry, matrixWorld) {
  const uv = geometry.attributes.uv;
  const pos = geometry.attributes.position;
  const index = geometry.index;
  if (!uv || !pos || !index) return geometry;
  const bounds = computeUvBounds(geometry);
  if (!bounds) return geometry;
  const spanU = bounds.maxU - bounds.minU || 1;
  const spanV = bounds.maxV - bounds.minV || 1;

  const triCount = index.count / 3;
  const N = FOLD_GRID;
  const cells = new Map();
  const center = [];
  const facing = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const size = new THREE.Box3().setFromBufferAttribute(pos).applyMatrix4(matrixWorld).getSize(new THREE.Vector3()).length();
  const near = size * 0.06;

  for (let t = 0; t < triCount; t++) {
    const ids = [index.getX(t * 3), index.getX(t * 3 + 1), index.getX(t * 3 + 2)];
    a.fromBufferAttribute(pos, ids[0]).applyMatrix4(matrixWorld);
    b.fromBufferAttribute(pos, ids[1]).applyMatrix4(matrixWorld);
    c.fromBufferAttribute(pos, ids[2]).applyMatrix4(matrixWorld);
    center.push(a.clone().add(b).add(c).divideScalar(3));
    n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    facing.push(n.z);

    const P = ids.map((i) => [((uv.getX(i) - bounds.minU) / spanU) * N, ((uv.getY(i) - bounds.minV) / spanV) * N]);
    const area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[1][1] - P[0][1]) * (P[2][0] - P[0][0]);
    if (Math.abs(area) < 1e-12) continue;
    const x0 = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0])));
    const x1 = Math.min(N - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1])));
    const y1 = Math.min(N - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((P[1][0] - px) * (P[2][1] - py) - (P[1][1] - py) * (P[2][0] - px)) / area;
        const w1 = ((P[2][0] - px) * (P[0][1] - py) - (P[2][1] - py) * (P[0][0] - px)) / area;
        if (w0 >= 0 && w1 >= 0 && 1 - w0 - w1 >= 0) {
          const key = y * N + x;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(t);
        }
      }
    }
  }

  const drop = new Set();
  cells.forEach((list) => {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const ti = list[i], tj = list[j];
        if (center[ti].distanceTo(center[tj]) > near) drop.add(facing[ti] < facing[tj] ? ti : tj);
      }
    }
  });
  if (!drop.size) return geometry;

  const kept = [];
  for (let t = 0; t < triCount; t++) {
    if (!drop.has(t)) kept.push(index.getX(t * 3), index.getX(t * 3 + 1), index.getX(t * 3 + 2));
  }
  const out = geometry.clone();
  out.setIndex(kept);
  return out;
}

/** How the editor canvas maps onto one print surface (see MODEL_OPTIONS). */
function computePrintMapping(mesh, uvBounds, { printFit, printWidthBoost }) {
  if (!mesh || printFit === 'stretch' || !printFit) {
    return IDENTITY_MAPPING;
  }

  const editorAspect = EDITOR_W / EDITOR_H;

  if (printFit === 'squeeze') {
    const bboxAspect = getPrintSurfaceAspect(mesh.geometry);
    const surfaceAspect =
      Number.isFinite(bboxAspect) && bboxAspect > 1e-6 ? bboxAspect : editorAspect;

    // Example for the hoodie: editor 326/500 = 0.652, FRONT_PRINT ~ 1.05,
    // base correction ~0.62; printWidthBoost widens it (+44%, tuned by eye).
    const k = THREE.MathUtils.clamp(
      (editorAspect / surfaceAspect) * printWidthBoost,
      0.2,
      printWidthBoost
    );

    return { ax: k, bx: (1 - k) / 2, ay: 1, by: 0 };
  }

  // 'fit': band for surfaces wider than the editor, column for narrower ones.
  let fit = printFit;
  if (fit === 'fit') {
    const surfaceAspect = getTrueSurfaceAspect(mesh.geometry, uvBounds);
    fit = surfaceAspect && surfaceAspect < editorAspect ? 'column' : 'band';
  }

  if (fit === 'band') {
    const surfaceAspect = getTrueSurfaceAspect(mesh.geometry, uvBounds);
    if (!surfaceAspect || surfaceAspect <= editorAspect) {
      return IDENTITY_MAPPING;
    }

    // Fraction of the canvas height that has the surface's proportions,
    // centred vertically (default text/image positions land inside it).
    const bandH = editorAspect / surfaceAspect;
    const bandTop = (1 - bandH) / 2;

    return { ax: 1, bx: 0, ay: 1 / bandH, by: -bandTop / bandH };
  }

  if (fit === 'column') {
    const surfaceAspect = getTrueSurfaceAspect(mesh.geometry, uvBounds);
    if (!surfaceAspect || surfaceAspect >= editorAspect) {
      return IDENTITY_MAPPING;
    }

    // Narrower than the editor: a full-height, centred column of the canvas
    // with the surface's proportions covers the whole surface (no squeezing).
    const colW = surfaceAspect / editorAspect;
    const colLeft = (1 - colW) / 2;

    return { ax: 1 / colW, bx: -colLeft / colW, ay: 1, by: 0 };
  }

  return IDENTITY_MAPPING;
}

/**
 * The largest clean rectangle inside a print surface's outline, in texture
 * space (0..1 of its UV bounds, y down like the canvas). Print meshes end in a ragged edge
 * along their triangles; artwork clipped to this rectangle never reaches
 * that edge, so a full-size image prints with straight sides.
 * Returns null when the surface already fills its bounds (or wraps around).
 */
const SAFE_GRID = 160;
function computeSafeRect(geometry, uvBounds, { ignoreInnerGaps = false } = {}) {
  const uv = geometry?.attributes?.uv;
  if (!uv || !uvBounds) return null;
  const spanU = uvBounds.maxU - uvBounds.minU;
  const spanV = uvBounds.maxV - uvBounds.minV;
  if (!(spanU > 1e-6) || !(spanV > 1e-6)) return null;

  const N = SAFE_GRID;
  const cover = new Uint8Array(N * N);
  const index = geometry.index;
  const triCount = index ? index.count / 3 : uv.count / 3;
  const gx = (i) => ((uv.getX(i) - uvBounds.minU) / spanU) * N;
  const gy = (i) => ((uv.getY(i) - uvBounds.minV) / spanV) * N;

  for (let t = 0; t < triCount; t++) {
    const a = index ? index.getX(t * 3) : t * 3;
    const b = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const c = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    const ax = gx(a), ay = gy(a), bx = gx(b), by = gy(b), cx = gx(c), cy = gy(c);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-12) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const x1 = Math.min(N - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const y1 = Math.min(N - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
        const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
        if (w0 >= -1e-6 && w1 >= -1e-6 && 1 - w0 - w1 >= -1e-6) cover[y * N + x] = 1;
      }
    }
  }

  let best = { area: 0 };

  if (ignoreInnerGaps) {
    // Split surface (zip hoodie): only the outline limits the area, so the
    // gap between its panels doesn't cut the printable rectangle in half.
    const left = new Int32Array(N).fill(-1);
    const right = new Int32Array(N).fill(-1);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (cover[y * N + x]) {
          if (left[y] < 0) left[y] = x;
          right[y] = x + 1;
        }
      }
    }
    if (left.every((l, y) => l === 0 && right[y] === N)) return null;

    for (let y0 = 0; y0 < N; y0++) {
      if (left[y0] < 0) continue;
      let maxL = left[y0];
      let minR = right[y0];
      for (let y1 = y0; y1 < N && left[y1] >= 0; y1++) {
        maxL = Math.max(maxL, left[y1]);
        minR = Math.min(minR, right[y1]);
        if (minR <= maxL) break;
        const area = (minR - maxL) * (y1 - y0 + 1);
        if (area > best.area) best = { area, x0: maxL, x1: minR, y0, y1: y1 + 1 };
      }
    }
  } else {
    // Close one-cell cracks between neighbouring triangles; real holes stay.
    const filled = cover.slice();
    for (let y = 1; y < N - 1; y++) {
      for (let x = 1; x < N - 1; x++) {
        const i = y * N + x;
        if (!cover[i] && ((cover[i - 1] && cover[i + 1]) || (cover[i - N] && cover[i + N]))) filled[i] = 1;
      }
    }
    let covered = 0;
    for (let i = 0; i < filled.length; i++) covered += filled[i];
    if (covered >= filled.length * 0.995) return null;

    // Largest fully covered rectangle (histogram method, O(N²)): holes in
    // the surface and its ragged outline are both left outside.
    const heights = new Int32Array(N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) heights[x] = filled[y * N + x] ? heights[x] + 1 : 0;
      const stack = [];
      for (let x = 0; x <= N; x++) {
        const h = x < N ? heights[x] : 0;
        let start = x;
        while (stack.length && stack[stack.length - 1].h >= h) {
          const top = stack.pop();
          const area = top.h * (x - top.start);
          if (area > best.area) best = { area, x0: top.start, x1: x, y0: y - top.h + 1, y1: y + 1 };
          start = top.start;
        }
        stack.push({ start, h });
      }
    }
  }
  if (!best.area) return null;

  // One cell of margin keeps antialiased edges off the ragged border.
  const inset = 1;
  return {
    x0: (best.x0 + inset) / N,
    y0: (best.y0 + inset) / N,
    x1: (best.x1 - inset) / N,
    y1: (best.y1 - inset) / N,
  };
}

/** A texture-space rectangle in editor canvas coordinates (inverse of the mapping). */
function safeRectInEditor(safe, mapping) {
  if (!safe) return null;
  const toCanvas = (t, a, b) => Math.min(1, Math.max(0, (t - b) / a));
  return {
    x: toCanvas(safe.x0, mapping.ax, mapping.bx) * EDITOR_W,
    y: toCanvas(safe.y0, mapping.ay, mapping.by) * EDITOR_H,
    width: (toCanvas(safe.x1, mapping.ax, mapping.bx) - toCanvas(safe.x0, mapping.ax, mapping.bx)) * EDITOR_W,
    height: (toCanvas(safe.y1, mapping.ay, mapping.by) - toCanvas(safe.y0, mapping.ay, mapping.by)) * EDITOR_H,
  };
}

const isIdentityMapping = (m) =>
  m.ax === 1 && m.bx === 0 && m.ay === 1 && m.by === 0;

function configureBaseMaterial(material) {
  if (!material) return;

  if ('metalness' in material) {
    material.metalness = 0;
  }

  if ('roughness' in material) {
    material.roughness = 0.58;
  }

  material.needsUpdate = true;
}

function getPrintSurfaceAspect(geometry) {
  if (!geometry) {
    return EDITOR_W / EDITOR_H;
  }

  geometry.computeBoundingBox();

  const box = geometry.boundingBox;

  if (!box) {
    return EDITOR_W / EDITOR_H;
  }

  const size = new THREE.Vector3();
  box.getSize(size);

  // FRONT_PRINT is a thin surface. Take the two largest dimensions
  // as its visible width/height and ignore the small depth dimension.
  const dims = [Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)]
    .filter((v) => v > 1e-6)
    .sort((a, b) => b - a);

  if (dims.length < 2) {
    return EDITOR_W / EDITOR_H;
  }

  return dims[0] / dims[1];
}

/**
 * lift (scene units) draws the print that much nearer the camera than it is,
 * so thin seams or ridges of the fabric can't show through it. Only the depth
 * changes visibly: the shift is along the view ray.
 */
function configurePrintMaterial(material, lift = 0) {
  if (!material) return;

  // Keyed on the hook itself: material clones copy userData but not hooks.
  if ((material.onBeforeCompile.printLift || 0) !== lift) {
    const hook = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        mvPosition.xyz += normalize(-mvPosition.xyz) * ${lift.toFixed(5)};
        gl_Position = projectionMatrix * mvPosition;`
      );
    };
    hook.printLift = lift;
    material.onBeforeCompile = hook;
    material.customProgramCacheKey = () => `printLift:${lift}`;
    material.needsUpdate = true;
  }

  configureBaseMaterial(material);

  // Important:
  // FRONT_PRINT must respect the depth buffer.
  // Otherwise it can be visible through the hoodie from the side/back.
  material.depthTest = true;
  material.depthWrite = true;

  // The print should only render from the real front face.
  material.side = THREE.FrontSide;

  material.transparent = false;
  material.opacity = 1;

  // Helps when FRONT_PRINT sits extremely close to the garment surface.
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -2;

  if ('vertexColors' in material) {
    material.vertexColors = false;
  }

  if (material.emissive) {
    material.emissive.set('#000000');
  }

  material.emissiveMap = null;
  material.aoMap = null;
  material.lightMap = null;

  material.needsUpdate = true;
}

/* =========================================================
   PRINT SURFACE (one per FRONT_PRINT / BACK_PRINT mesh)
========================================================= */

/**
 * Builds the live texture for one print surface. When the model's printFit
 * isn't 'stretch', the design canvas is first re-laid onto a corrected canvas
 * according to `mapping`, so the texture matches what the editor overlay shows.
 * Also publishes the mapping on the mesh for PrintAreaProjector.
 */
function usePrintSurface({
  mesh,
  uvBounds,
  mapping,
  designCanvas,
  designRev,
  color,
}) {
  // Clean rectangle the artwork is clipped to (null = the whole surface).
  const safeRect = useMemo(
    () => (mesh && !mesh.userData.wrapPrint && !mesh.userData.fullPrint
      ? computeSafeRect(mesh.geometry, uvBounds, { ignoreInnerGaps: !!mesh.userData.splitPrint })
      : null),
    [mesh, uvBounds]
  );

  const needsCorrection =
    !!mesh && !!designCanvas && (!isIdentityMapping(mapping) || !!safeRect);

  const correctedCanvas = useMemo(() => {
    if (!needsCorrection) return null;

    // A band (ay > 1) only uses part of the canvas height, so the corrected
    // canvas can be shorter without losing any resolution.
    const c = document.createElement('canvas');
    c.width = designCanvas.width;
    c.height = Math.max(1, Math.round(designCanvas.height / Math.max(1, mapping.ay)));
    return c;
  }, [needsCorrection, designCanvas, mapping]);

  // PrintAreaProjector uses these to place the editor overlay exactly where
  // the texture lands, so the draggable hit-areas sit on top of the artwork.
  useLayoutEffect(() => {
    if (!mesh) return;
    mesh.userData.printMapping = mapping;
    mesh.userData.printUvBounds = uvBounds;
    mesh.userData.printSafeEditor = safeRectInEditor(safeRect, mapping);
  }, [mesh, mapping, uvBounds, safeRect]);

  // Keep the corrected canvas LIVE as images/text move or change.
  useLayoutEffect(() => {
    if (!correctedCanvas || !designCanvas) return;

    const ctx = correctedCanvas.getContext('2d');
    if (!ctx) return;

    const w = correctedCanvas.width;
    const h = correctedCanvas.height;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // designCanvas already contains the garment colour. Fill any area the
    // mapping leaves uncovered with the same colour so it stays invisible.
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);

    // Only the clean rectangle is printed (see computeSafeRect).
    ctx.save();
    if (safeRect) {
      ctx.beginPath();
      ctx.rect(safeRect.x0 * w, safeRect.y0 * h, (safeRect.x1 - safeRect.x0) * w, (safeRect.y1 - safeRect.y0) * h);
      ctx.clip();
    }

    // texture = a · canvas + b  →  draw the canvas at b, sized a.
    ctx.drawImage(
      designCanvas,
      mapping.bx * w,
      mapping.by * h,
      mapping.ax * w,
      mapping.ay * h
    );
    ctx.restore();
  }, [correctedCanvas, designCanvas, mapping, designRev, color, safeRect]);

  // One reusable texture per canvas/model UV configuration.
  const texture = useMemo(() => {
    if (!mesh || !designCanvas) return null;

    const tex = new THREE.CanvasTexture(correctedCanvas || designCanvas);
    applyPrintTextureProps(tex, uvBounds);
    // 360° label: the canvas covers the turn minus the gap at the seam
    // (wrapGapU), centred on wrapCenterU. Outside it the texture's edge
    // (plain garment colour) is clamped, so the gap stays unprinted.
    if (mesh.userData.wrapPrint) {
      const shift = (mesh.userData.wrapCenterU ?? 0.5) - 0.5;
      const gap = mesh.userData.wrapGapU ?? 0;
      const k = 1 / (1 - 2 * gap);
      tex.wrapS = shift ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      tex.repeat.x *= k;
      tex.offset.x = (tex.offset.x - shift - gap) * k;
    }
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }, [mesh, designCanvas, correctedCanvas, uvBounds]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  // designCanvas is the same DOM canvas object;
  // designRev tells us that its PIXELS changed.
  useEffect(() => {
    if (texture) {
      texture.needsUpdate = true;
    }
  }, [texture, designRev]);

  return texture;
}

/* =========================================================
   GARMENT MESH
========================================================= */

function GarmentMesh({
  color,
  designCanvas,
  designRev,
  backDesignCanvas,
  backDesignRev,
  printMeshRef,
  backPrintMeshRef,
  modelUrl,
  productType,
  onDesignTap,
  showPrintArea = false,
  outlineSide = null,
}) {
  const { scene } = useGLTF(modelUrl);

  const options = MODEL_OPTIONS[productType] ?? {};
  const { rotationY = 0, fabricMaterial, flipV = false, scale = 1, wrapPrint, wrapCenterU, wrapGapU, printZone = NO_ZONES, fullPrint = false, printLift = 0, outlineLift, outlineSmooth } = options;

  const {
    model,
    printMesh,
    printUvBounds,
    backPrintMesh,
    backPrintUvBounds,
    modelCenter,
    modelSize,
    wrapDiameter,
  } = useMemo(() => {
    // Clone the loaded GLB so colour/texture changes never mutate
    // the cached original scene returned by useGLTF.
    const root = scene.clone(true);

    // A 360° print zone (mug) is the front print, edited as an unrolled label.
    if (wrapPrint) markWrapPrint(root, wrapPrint, wrapCenterU, wrapGapU);

    // Split print areas (e.g. either side of a zipper) become one surface.
    mergeSplitPrintPanels(root, PRINT_MATERIAL_NAME);
    mergeSplitPrintPanels(root, BACK_PRINT_MATERIAL_NAME);

    const found = {
      front: { mesh: null, uvBounds: null },
      back: { mesh: null, uvBounds: null },
    };

    root.traverse((object) => {
      if (!object.isMesh || !object.material) return;

      // Clone materials too, because cloned meshes otherwise still share
      // material instances with the cached GLB scene.
      object.material = Array.isArray(object.material)
        ? object.material.map((m) => m.clone())
        : object.material.clone();

      object.castShadow = false;
      object.receiveShadow = false;

      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      materials.forEach((material) => {
        // Remove baked colour/image maps from the imported GLB.
        // Print surfaces get the live design canvases below.
        material.map = null;

        const side = printSideOf(object, material);

        if (side) {
          const flipSide = flipV === true || (Array.isArray(flipV) && flipV.includes(side));
          if (flipSide && found[side].mesh !== object) flipUvV(object);
          found[side].mesh = object;
          found[side].uvBounds =
            computeUvBounds(object.geometry) ||
            found[side].uvBounds;

          object.renderOrder = 1;
          configurePrintMaterial(material, printLift);
        } else {
          object.renderOrder = 0;
          configureBaseMaterial(material);
        }

        material.needsUpdate = true;
      });
    });

    // Models printed as shaped skip the clean-rectangle clipping.
    if (fullPrint) {
      ['front', 'back'].forEach((side) => {
        if (found[side].mesh) found[side].mesh.userData.fullPrint = true;
      });
    }

    // Incomplete print meshes take the shape of the model's whole print zone.
    ['front', 'back'].forEach((side) => {
      const mesh = found[side].mesh;
      const zone = printZone[side] && root.getObjectByName(printZone[side]);
      if (!mesh || !zone?.isMesh || !zone.geometry.attributes.uv) return;
      root.updateMatrixWorld(true);
      const toMesh = new THREE.Matrix4().copy(mesh.matrixWorld).invert().multiply(zone.matrixWorld);
      mesh.geometry = zone.geometry.clone();
      // Usually both sit on the same node transform (nothing to convert).
      if (!toMesh.equals(new THREE.Matrix4())) mesh.geometry.applyMatrix4(toMesh);
      mesh.geometry = dropUvOverlaps(mesh.geometry, mesh.matrixWorld);
      mesh.userData.fullPrint = true;
      found[side].uvBounds = computeUvBounds(mesh.geometry) || found[side].uvBounds;
    });

    // Get the REAL visual centre and model size.
    root.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(root);

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();

    box.getCenter(center);
    box.getSize(size);

    // Diameter of a 360° label, to fit its unrolled strip on screen.
    let wrapDiameter = 0;
    if (found.front.mesh?.userData.wrapPrint) {
      const labelBox = new THREE.Box3().setFromObject(found.front.mesh);
      wrapDiameter = Math.max(
        labelBox.max.x - labelBox.min.x,
        labelBox.max.z - labelBox.min.z
      );
    }

    return {
      model: root,
      printMesh: found.front.mesh,
      printUvBounds: found.front.uvBounds,
      backPrintMesh: found.back.mesh,
      backPrintUvBounds: found.back.uvBounds,
      modelCenter: center,
      modelSize: size,
      wrapDiameter,
    };
  }, [scene, flipV, wrapPrint, wrapCenterU, wrapGapU, printZone, fullPrint, printLift]);

  // Scale that fits the model (as turned by rotationY) into the viewer.
  const viewSize = useThree((state) => state.size);
  const aspect = viewSize.width / Math.max(1, viewSize.height);
  const normalizationScale = useMemo(() => {
    const cos = Math.abs(Math.cos(rotationY));
    const sin = Math.abs(Math.sin(rotationY));
    let w = cos * modelSize.x + sin * modelSize.z;
    const d = sin * modelSize.x + cos * modelSize.z;
    if (wrapDiameter) {
      const printable = Math.PI * wrapDiameter * (1 - 2 * (wrapGapU ?? 0));
      w = Math.max(w, printable * WRAP_LABEL_SPREAD);
    }
    return fitScale({ w: Math.max(w, 1e-6), h: Math.max(modelSize.y, 1e-6), d }, aspect) * scale;
  }, [modelSize, wrapDiameter, wrapGapU, rotationY, aspect, scale]);

  // The model now in the scene: the print-area outline is built only then
  // (on a model built before it was placed it did not show).
  const [placed, setPlaced] = useState(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlaced(model);
  }, [model]);

  // Make the real print meshes available to the screen-space projector.
  useLayoutEffect(() => {
    if (printMeshRef) printMeshRef.current = printMesh || null;
    if (backPrintMeshRef) backPrintMeshRef.current = backPrintMesh || null;

    return () => {
      if (printMeshRef) printMeshRef.current = null;
      if (backPrintMeshRef) backPrintMeshRef.current = null;
    };
  }, [printMesh, printMeshRef, backPrintMesh, backPrintMeshRef]);

  useEffect(() => {
    if (!printMesh) {
      console.warn(
        '[ShirtViewer3D] FRONT_PRINT was not found in:',
        modelUrl
      );
    }
  }, [printMesh, modelUrl]);

  const { printFit, printWidthBoost } = options;

  const frontMapping = useMemo(
    () => computePrintMapping(printMesh, printUvBounds, { printFit, printWidthBoost }),
    [printMesh, printUvBounds, printFit, printWidthBoost]
  );

  const backMapping = useMemo(
    () => computePrintMapping(backPrintMesh, backPrintUvBounds, { printFit, printWidthBoost }),
    [backPrintMesh, backPrintUvBounds, printFit, printWidthBoost]
  );

  const frontTexture = usePrintSurface({
    mesh: printMesh,
    uvBounds: printUvBounds,
    mapping: frontMapping,
    designCanvas,
    designRev,
    color,
  });

  const backTexture = usePrintSurface({
    mesh: backPrintMesh,
    uvBounds: backPrintUvBounds,
    mapping: backMapping,
    designCanvas: backDesignCanvas,
    designRev: backDesignRev,
    color,
  });

  // Apply current garment colour and current print textures.
  useLayoutEffect(() => {
    model.traverse((object) => {
      if (
        !object.isMesh ||
        !object.material ||
        // The print-area outline keeps its own colour.
        object.userData.printOutline
      ) {
        return;
      }

      const materials =
        Array.isArray(object.material)
          ? object.material
          : [object.material];

      materials.forEach(
        (material) => {
          const side = printSideOf(object, material);

          if (side) {
            const texture =
              side === 'back' ? backTexture : frontTexture;

            material.map =
              texture || null;

            // White base preserves uploaded image/text colours exactly.
            // If there is no texture, blend print panel with garment.
            material.color?.set(
              texture
                ? '#ffffff'
                : color
            );

            object.renderOrder = 1;
            configurePrintMaterial(
              material,
              printLift
            );

            return;
          }

          // Base garment colour; hardware (zipper) keeps its own.
          material.map = null;
          material.color?.set(
            isHardware(material, fabricMaterial)
              ? HARDWARE_COLOR
              : color
          );

          object.renderOrder = 0;
          configureBaseMaterial(
            material
          );
        }
      );
    });
  }, [
    model,
    color,
    fabricMaterial,
    frontTexture,
    backTexture,
    printLift,
  ]);

  // A tap (not a drag) on a print surface: where on the editor canvas it
  // landed, so the page can pick the text / image there. The texture maps
  // canvas → surface as  t = (uv − min) / span  and  t = a · canvas + b.
  const handleClick = (e) => {
    if (!onDesignTap || e.delta > 6 || !e.uv) return;
    const mesh = e.object;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const side = materials.map((m) => printSideOf(mesh, m)).find(Boolean);
    if (!side || mesh.userData.wrapPrint) return;
    const bounds = mesh.userData.printUvBounds;
    const mapping = mesh.userData.printMapping || IDENTITY_MAPPING;
    const spanU = bounds ? bounds.maxU - bounds.minU : 1;
    const spanV = bounds ? bounds.maxV - bounds.minV : 1;
    const tx = bounds ? (e.uv.x - bounds.minU) / spanU : e.uv.x;
    const ty = bounds ? (e.uv.y - bounds.minV) / spanV : e.uv.y;
    e.stopPropagation();
    onDesignTap({
      side,
      x: ((tx - mapping.bx) / mapping.ax) * EDITOR_W,
      y: ((ty - mapping.by) / mapping.ay) * EDITOR_H,
    });
  };

  // Outer group rotates around the already-centred model, so turning it
  // never moves it off-centre.
  return (
    <group rotation={[0, rotationY, 0]} onClick={onDesignTap ? handleClick : undefined}>
      <group
        scale={normalizationScale}
        position={[
          -modelCenter.x *
            normalizationScale,
          -modelCenter.y *
            normalizationScale,
          -modelCenter.z *
            normalizationScale,
        ]}
      >
        <primitive object={model} />
      </group>
      {/* Facing one side: only that side's frame (the other one peeks round thin edges, as on the pillow). */}
      {showPrintArea && placed === model && printMesh && outlineSide !== 'back' && <PrintAreaOutline mesh={printMesh} lift={outlineLift} smooth={outlineSmooth} />}
      {showPrintArea && placed === model && backPrintMesh && outlineSide !== 'front' && <PrintAreaOutline mesh={backPrintMesh} lift={outlineLift} smooth={outlineSmooth} />}
    </group>
  );
}

/* =========================================================
   PRINT AREA OUTLINE
   The "print area" button: a dashed line along the edge of a print
   surface (FRONT_PRINT / BACK_PRINT), drawn on the model itself.
========================================================= */

/**
 * Edge loops of a mesh in its own space: edges used by one triangle only,
 * with vertices joined by position (UV seams split them), chained into
 * loops and lifted a little off the surface so the line sits on the print
 * rather than inside it. The lift is along the normal turned away from the
 * model's centre (`center`, in the mesh's space): some models' normals
 * point inwards.
 */
function outlineLoops(geometry, center, liftShare = 0.008, smoothShare = 0) {
  const pos = geometry.attributes.position;
  if (!pos) return { loops: [], size: 1 };
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3()).length() || 1;
  const snap = size * 1e-5;
  const ids = new Map();
  const idOf = new Int32Array(pos.count);
  const points = [];
  const normals = [];
  const nrm = geometry.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) / snap)},${Math.round(pos.getY(i) / snap)},${Math.round(pos.getZ(i) / snap)}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = points.length;
      ids.set(key, id);
      points.push(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
      normals.push(new THREE.Vector3());
    }
    idOf[i] = id;
    if (nrm) normals[id].add(new THREE.Vector3(nrm.getX(i), nrm.getY(i), nrm.getZ(i)));
  }
  const index = geometry.index;
  const tris = index ? index.count : pos.count;
  const at = (k) => idOf[index ? index.getX(k) : k];
  const edges = new Map();
  for (let k = 0; k + 2 < tris; k += 3) {
    const v = [at(k), at(k + 1), at(k + 2)];
    for (let e = 0; e < 3; e++) {
      const a = v[e], b = v[(e + 1) % 3];
      if (a === b) continue;
      const key = a < b ? a * 4294967296 + b : b * 4294967296 + a;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  const next = new Map();
  const link = (a, b) => { if (!next.has(a)) next.set(a, []); next.get(a).push(b); };
  for (const [key, n] of edges) {
    if (n !== 1) continue;
    const a = Math.floor(key / 4294967296), b = key % 4294967296;
    link(a, b);
    link(b, a);
  }
  const lift = size * liftShare;
  const out = new THREE.Vector3();
  const lifted = (id) => {
    const p = points[id];
    out.subVectors(p, center);
    const n = normals[id];
    if (n.lengthSq() > 0) {
      n.normalize();
      if (n.dot(out) < 0) n.negate();
    } else {
      n.copy(out).normalize();
    }
    return p.clone().addScaledVector(n, lift);
  };
  const used = new Set();
  const loops = [];
  for (const start of next.keys()) {
    if (used.has(start)) continue;
    const loop = [];
    const loopNormals = [];
    let prev = -1, cur = start;
    while (cur !== undefined && !used.has(cur)) {
      used.add(cur);
      loop.push(lifted(cur));
      loopNormals.push(normals[cur]);
      // Where the edge touches itself (4 edges at a vertex) go on as
      // straight as possible, so the line doesn't cut a corner.
      const options = (next.get(cur) ?? []).filter((o) => o !== prev && !used.has(o));
      let step = options[0];
      if (options.length > 1 && prev >= 0) {
        const dir = points[cur].clone().sub(points[prev]).normalize();
        let best = -Infinity;
        for (const o of options) {
          const d = points[o].clone().sub(points[cur]).normalize().dot(dir);
          if (d > best) { best = d; step = o; }
        }
      }
      prev = cur;
      cur = step;
    }
    if (loop.length > 2) {
      const smooth = smoothShare > 0 ? smoothLoop(loop, loopNormals, size * smoothShare) : loop;
      smooth.push(smooth[0].clone());
      loops.push(smooth);
    }
  }
  // Only the zone's outline: small loops are holes or specks inside the
  // print mesh, not its edge (two-panel zones keep both panels).
  const length = (l) => l.reduce((sum, p, i) => (i ? sum + p.distanceTo(l[i - 1]) : 0), 0);
  const lengths = loops.map(length);
  const longest = Math.max(0, ...lengths);
  return { loops: loops.filter((_, i) => lengths[i] >= longest * 0.3), size };
}

/**
 * A closed loop averaged with its neighbours along the line (triangle
 * weights, half-width `radius` in model units): a zone edge that follows
 * the fabric's wrinkles (the cap) becomes an even line. Points move only
 * along the surface (the shift along each normal is dropped), or the line
 * would sink under a curved crown.
 */
function smoothLoop(loop, normals, radius) {
  const n = loop.length;
  const at = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) at[i] = at[i - 1] + loop[i - 1].distanceTo(loop[i % n]);
  const total = at[n];
  if (!(total > radius * 4)) return loop;
  return loop.map((p, i) => {
    const sum = p.clone();
    let weight = 1;
    for (const dir of [1, -1]) {
      for (let k = 1; k < n; k++) {
        const j = (i + dir * k + n * k) % n;
        let d = Math.abs(at[j] - at[i]);
        d = Math.min(d, total - d);
        if (d >= radius) break;
        const w = 1 - d / radius;
        sum.addScaledVector(loop[j], w);
        weight += w;
      }
    }
    sum.divideScalar(weight).sub(p);
    return sum.addScaledVector(normals[i], -sum.dot(normals[i])).add(p);
  });
}

/**
 * The print zone's outline traced in UV space: every print mesh covers its
 * whole UV square, so the square's border, found on the surface triangle by
 * triangle, is the zone's true edge. Unlike the mesh's own boundary edges it
 * has no steps, notches or breaks where the cut mesh is ragged. Points with
 * no triangle under them (a notch) are skipped, so the line runs straight
 * over the gap. Where layers overlap (folds), the outermost one wins.
 */
function uvOutline(geometry, center, liftShare = 0.008, smoothShare = 0) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const nrm = geometry.attributes.normal;
  if (!pos || !uv) return null;
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3()).length() || 1;
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    if (u < u0) u0 = u; if (u > u1) u1 = u;
    if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  if (!(u1 > u0 && v1 > v0)) return null;
  // Triangles binned on a grid over the UV square.
  const G = 64;
  const cell = (x, lo, hi) => Math.min(G - 1, Math.max(0, Math.floor(((x - lo) / (hi - lo)) * G)));
  const bins = Array.from({ length: G * G }, () => []);
  const index = geometry.index;
  const count = index ? index.count : pos.count;
  const vi = (k) => (index ? index.getX(k) : k);
  for (let k = 0; k + 2 < count; k += 3) {
    const a = vi(k), b = vi(k + 1), c = vi(k + 2);
    const ua = [uv.getX(a), uv.getX(b), uv.getX(c)], va = [uv.getY(a), uv.getY(b), uv.getY(c)];
    const cu0 = cell(Math.min(...ua), u0, u1), cu1 = cell(Math.max(...ua), u0, u1);
    const cv0 = cell(Math.min(...va), v0, v1), cv1 = cell(Math.max(...va), v0, v1);
    for (let x = cu0; x <= cu1; x++) for (let y = cv0; y <= cv1; y++) bins[y * G + x].push(k);
  }
  const lift = size * liftShare;
  const p = new THREE.Vector3(), n = new THREE.Vector3(), tmp = new THREE.Vector3();
  // Which way is "out": a mostly flat zone (a chest, a bag side) takes its
  // area-weighted normal, pointed away from the model's centre; below the
  // zone the centre test alone flips (the centre sits higher up). A zone
  // wrapped round (the mug) has no such direction and uses the centre.
  const facing = new THREE.Vector3();
  let area = 0;
  {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), mid = new THREE.Vector3();
    const sum = new THREE.Vector3();
    for (let k = 0; k + 2 < count; k += 3) {
      a.fromBufferAttribute(pos, vi(k));
      b.fromBufferAttribute(pos, vi(k + 1)).sub(a);
      c.fromBufferAttribute(pos, vi(k + 2)).sub(a);
      const cross = b.clone().cross(c);
      area += cross.length() / 2;
      facing.addScaledVector(cross, 0.5);
      mid.copy(a).addScaledVector(b, 1 / 3).addScaledVector(c, 1 / 3);
      sum.addScaledVector(mid, cross.length() / 2);
    }
    // Triangle winding may be either way: orient by the zone's centre.
    if (area > 0 && facing.dot(sum.divideScalar(area).sub(center)) < 0) facing.negate();
  }
  const flat = area > 0 && facing.length() > area * 0.5;
  facing.normalize();
  // The surface point and normal at (u, v), or null where no triangle is.
  const at = (u, v) => {
    let best = null, bestD = -Infinity;
    for (const k of bins[cell(v, v0, v1) * G + cell(u, u0, u1)]) {
      const a = vi(k), b = vi(k + 1), c = vi(k + 2);
      const ax = uv.getX(a), ay = uv.getY(a);
      const bx = uv.getX(b) - ax, by = uv.getY(b) - ay, cx = uv.getX(c) - ax, cy = uv.getY(c) - ay;
      const det = bx * cy - by * cx;
      if (Math.abs(det) < 1e-14) continue;
      const px = u - ax, py = v - ay;
      const wb = (px * cy - py * cx) / det, wc = (bx * py - by * px) / det, wa = 1 - wb - wc;
      const eps = -1e-4;
      if (wa < eps || wb < eps || wc < eps) continue;
      p.set(0, 0, 0)
        .addScaledVector(tmp.fromBufferAttribute(pos, a), wa)
        .addScaledVector(tmp.fromBufferAttribute(pos, b), wb)
        .addScaledVector(tmp.fromBufferAttribute(pos, c), wc);
      const d = p.distanceToSquared(center);
      if (d <= bestD) continue;
      bestD = d;
      if (nrm) {
        n.set(0, 0, 0)
          .addScaledVector(tmp.fromBufferAttribute(nrm, a), wa)
          .addScaledVector(tmp.fromBufferAttribute(nrm, b), wb)
          .addScaledVector(tmp.fromBufferAttribute(nrm, c), wc);
      } else n.set(0, 0, 0);
      best = { p: p.clone(), n: n.clone() };
    }
    return best;
  };
  // Just inside the border, so every sample lands on a triangle.
  const iu = (u1 - u0) * 0.002, iv = (v1 - v0) * 0.002;
  const corners = [[u0 + iu, v0 + iv], [u1 - iu, v0 + iv], [u1 - iu, v1 - iv], [u0 + iu, v1 - iv]];
  const STEPS = 160;
  const loop = [], normals = [];
  for (let e = 0; e < 4; e++) {
    const [au, av] = corners[e], [bu, bv] = corners[(e + 1) % 4];
    for (let i = 0; i < STEPS; i++) {
      const t = i / STEPS;
      const hit = at(au + (bu - au) * t, av + (bv - av) * t);
      if (!hit) continue;
      tmp.subVectors(hit.p, center);
      const outward = flat ? facing : tmp;
      if (hit.n.lengthSq() > 0) { hit.n.normalize(); if (hit.n.dot(outward) < 0) hit.n.negate(); } else hit.n.copy(outward).normalize();
      loop.push(hit.p.addScaledVector(hit.n, lift));
      normals.push(hit.n);
    }
  }
  if (loop.length < 8) return null;
  const line = smoothShare > 0 ? smoothLoop(loop, normals, size * smoothShare) : loop;
  line.push(line[0].clone());
  return { loops: [line], size };
}

function PrintAreaOutline({ mesh, lift, smooth }) {
  const { loops, size } = useMemo(() => {
    // The whole model's centre, in this mesh's space.
    let top = mesh;
    while (top.parent && !top.parent.isScene) top = top.parent;
    top.updateWorldMatrix(true, true);
    const center = new THREE.Box3().setFromObject(top).getCenter(new THREE.Vector3());
    mesh.worldToLocal(center);
    return uvOutline(mesh.geometry, center, lift, smooth) ?? outlineLoops(mesh.geometry, center, lift, smooth);
  }, [mesh, lift, smooth]);
  return createPortal(
    <>
      {loops.map((pts, i) => (
        <Line
          key={i}
          userData={{ printOutline: true }}
          points={pts}
          color="#EF5F79"
          lineWidth={2}
          dashed
          dashSize={size * 0.025}
          gapSize={size * 0.016}
          renderOrder={5}
        />
      ))}
    </>,
    mesh
  );
}

/* =========================================================
   SNAPSHOTS
   snapshotRef.current(side, read): draws the whole model from the front or
   the back with a second camera, hands the canvas to read() (which copies
   it), then draws the customer's view again. All in one go, before the
   screen updates, so the customer sees nothing move (cart, order and
   favourites pictures). Print area frames are left out.
========================================================= */

function SnapshotBridge({ snapshotRef }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls);
  useEffect(() => {
    if (!snapshotRef) return undefined;
    snapshotRef.current = (side, read) => {
      const target = controls?.target ?? new THREE.Vector3();
      const cam = camera.clone();
      cam.position.copy(target).add(
        new THREE.Vector3().setFromSpherical(new THREE.Spherical(MAX_DISTANCE, Math.PI / 2, side === 'back' ? Math.PI : 0))
      );
      cam.lookAt(target);
      cam.updateMatrixWorld();
      const hidden = [];
      scene.traverse((o) => { if (o.userData?.printOutline && o.visible) { o.visible = false; hidden.push(o); } });
      try {
        gl.render(scene, cam);
        return read(gl.domElement);
      } finally {
        hidden.forEach((o) => { o.visible = true; });
        gl.render(scene, camera);
      }
    };
    return () => { snapshotRef.current = null; };
  }, [gl, scene, camera, controls, snapshotRef]);
  return null;
}

/* =========================================================
   CAMERA / FRONT-BACK CONTROLS
========================================================= */

// Length of the Front / Back turn.
const TURN_SECONDS = 0.6;

function SmoothViewControls({
  view,
  resetKey,
  interactive,
  turningRef,
}) {
  const controlsRef = useRef(null);

  const targetTheta =
    useRef(null);

  const targetPhi =
    useRef(null);

  const isAnimating =
    useRef(false);

  const turnFrom =
    useRef(null);

  const gl = useThree(
    (state) => state.gl
  );

  const offset = useMemo(
    () => new THREE.Vector3(),
    []
  );

  const spherical = useMemo(
    () => new THREE.Spherical(),
    []
  );

  /* Front / Back button */
  useEffect(() => {
    const controls =
      controlsRef.current;

    if (!controls) return;

    const camera =
      controls.object;

    const target =
      controls.target;

    offset
      .copy(camera.position)
      .sub(target);

    spherical.setFromVector3(
      offset
    );

    const currentTheta =
      spherical.theta;

    const requestedTheta =
      view === 'back'
        ? Math.PI
        : 0;

    const twoPi =
      Math.PI * 2;

    let delta =
      (requestedTheta -
        currentTheta +
        Math.PI) %
      twoPi;

    if (delta < 0) {
      delta += twoPi;
    }

    delta -= Math.PI;

    targetTheta.current =
      currentTheta + delta;

    // Center vertically.
    targetPhi.current =
      Math.PI / 2;

    // A timed ease from where the camera is now; the clock starts on the
    // next frame.
    // Zoomed in: the turn also backs out to the whole model (Front / Back,
    // and the pictures taken for the cart and the favourites).
    turnFrom.current = {
      theta: currentTheta,
      phi: spherical.phi,
      radius: spherical.radius,
      start: null,
    };

    isAnimating.current =
      true;
    if (turningRef) turningRef.current = true;
  }, [
    view,
    resetKey,
    offset,
    spherical,
    turningRef,
  ]);

  /*
   * Touch scrolling on phones. OrbitControls turns off the browser's touch
   * gestures on the canvas (touch-action: none). That is right in 3D mode,
   * where a swipe turns the model, but in the flat front / back view the
   * page must scroll when swiped over the model, so it is set back to vertical
   * panning there. OrbitControls listens on the element R3F's events are
   * connected to (the canvas's wrapper), so that is the one to change.
   * Checked every frame, because OrbitControls sets it again whenever it
   * reconnects; it only writes when the value is wrong.
   */
  const eventsTarget = useThree((state) => state.events.connected);
  useFrame(() => {
    const want = interactive ? 'none' : 'pan-y';
    if (eventsTarget && eventsTarget.style.touchAction !== want) eventsTarget.style.touchAction = want;
    const canvas = gl?.domElement;
    if (canvas && canvas.style.touchAction !== want) canvas.style.touchAction = want;
  });

  /* Wheel zoom that also works through the editor overlay */
  useEffect(() => {
    const handleWheel = (e) => {
      const controls =
        controlsRef.current;

      const dom =
        gl?.domElement;

      if (!controls || !dom) {
        return;
      }

      const rect =
        dom.getBoundingClientRect();

      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;

      if (!inside) return;
      // Lists over the viewer (the font menu) scroll with the wheel themselves.
      if (e.target?.closest?.('[data-own-wheel]')) return;

      e.preventDefault();

      const camera =
        controls.object;

      const target =
        controls.target;

      offset
        .copy(camera.position)
        .sub(target);

      spherical.setFromVector3(
        offset
      );

      const zoomFactor =
        Math.exp(
          e.deltaY * 0.0012
        );

      spherical.radius =
        THREE.MathUtils.clamp(
          spherical.radius *
            zoomFactor,
          MIN_DISTANCE,
          MAX_DISTANCE
        );

      offset.setFromSpherical(
        spherical
      );

      camera.position
        .copy(target)
        .add(offset);

      camera.lookAt(target);
      controls.update();
    };

    window.addEventListener(
      'wheel',
      handleWheel,
      {
        passive: false,
      }
    );

    return () => {
      window.removeEventListener(
        'wheel',
        handleWheel
      );
    };
  }, [
    gl,
    offset,
    spherical,
  ]);

  /* Smooth camera return */
  useFrame((state) => {
    const controls =
      controlsRef.current;

    if (
      !controls ||
      !isAnimating.current ||
      targetTheta.current ===
        null ||
      targetPhi.current ===
        null
    ) {
      return;
    }

    const camera =
      controls.object;

    const target =
      controls.target;

    offset
      .copy(camera.position)
      .sub(target);

    spherical.setFromVector3(
      offset
    );

    // Eased by time, not per frame: a slow phone drops frames but the
    // turn keeps its length and shape.
    const from = turnFrom.current;
    const now = state.clock.elapsedTime;
    if (from.start === null) from.start = now;
    const p = Math.min(1, (now - from.start) / TURN_SECONDS);
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

    spherical.theta =
      from.theta + (targetTheta.current - from.theta) * e;

    spherical.phi =
      from.phi + (targetPhi.current - from.phi) * e;

    spherical.radius =
      from.radius + (MAX_DISTANCE - from.radius) * e;

    offset.setFromSpherical(
      spherical
    );

    camera.position
      .copy(target)
      .add(offset);

    camera.lookAt(target);
    controls.update();

    const thetaDone =
      Math.abs(
        targetTheta.current -
          spherical.theta
      ) < 0.001;

    const phiDone =
      Math.abs(
        targetPhi.current -
          spherical.phi
      ) < 0.001;

    const radiusDone =
      Math.abs(
        MAX_DISTANCE -
          spherical.radius
      ) < 0.001;

    if (
      p >= 1 ||
      (thetaDone &&
      phiDone &&
      radiusDone)
    ) {
      if (turningRef) turningRef.current = false;
      targetTheta.current =
        null;

      targetPhi.current =
        null;

      isAnimating.current =
        false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault

      target={[0, 0, 0]}

      enablePan={false}

      // We use our own wheel handler.
      enableZoom={false}

      enableRotate={interactive}

      minDistance={
        MIN_DISTANCE
      }

      maxDistance={
        MAX_DISTANCE
      }

      minPolarAngle={
        Math.PI / 4
      }

      maxPolarAngle={
        Math.PI / 1.8
      }

      onStart={() => {
        isAnimating.current =
          false;
        if (turningRef) turningRef.current = false;

        targetTheta.current =
          null;

        targetPhi.current =
          null;
      }}
    />
  );
}

/* =========================================================
   FRONT_PRINT -> SCREEN RECT
   Used by DesignPage to position the Konva editor over
   the real 3D print surface.
========================================================= */

function PrintAreaProjector({
  meshRef,
  onRect,
  side = 'front',
  paused = false,
  turningRef,
}) {
  const camera = useThree(
    (state) => state.camera
  );

  const size = useThree(
    (state) => state.size
  );

  const last =
    useRef(null);

  const localData =
    useRef(null);

  const scratch = useMemo(
    () => ({
      vertex:
        new THREE.Vector3(),

      center:
        new THREE.Vector3(),

      normal:
        new THREE.Vector3(),

      toCamera:
        new THREE.Vector3(),

      normalMatrix:
        new THREE.Matrix3(),
    }),
    []
  );

  useFrame(() => {
    const mesh =
      meshRef.current;

    // Free 3D orbit hides the editor overlay: nothing to follow, and
    // projecting the print every frame would only slow phones down.
    if (
      !mesh ||
      !onRect ||
      paused
    ) {
      return;
    }

    // While Front / Back turns the model the editor overlay is faded out
    // (one update) instead of followed every frame: re-rendering the whole
    // page each frame made the turn stutter on Android phones. It is
    // placed again once the turn ends.
    if (turningRef?.current) {
      const prev = last.current;
      if (prev?.visible) {
        last.current = { ...prev, visible: false };
        onRect(last.current);
      }
      return;
    }

    const position =
      mesh.geometry
        ?.attributes
        ?.position;

    if (!position) return;

    // Compute local centre and average normal once per mesh
    // (the viewer can switch models without remounting).
    if (localData.current?.mesh !== mesh) {
      const center =
        new THREE.Vector3();

      const normal =
        new THREE.Vector3();

      const temp =
        new THREE.Vector3();

      const normals =
        mesh.geometry
          ?.attributes
          ?.normal;

      for (
        let i = 0;
        i < position.count;
        i += 1
      ) {
        center.add(
          temp.fromBufferAttribute(
            position,
            i
          )
        );

        if (normals) {
          normal.add(
            temp.fromBufferAttribute(
              normals,
              i
            )
          );
        }
      }

      center.multiplyScalar(
        1 / position.count
      );

      if (
        normal.lengthSq() === 0
      ) {
        normal.set(0, 0, 1);
      }

      normal.normalize();

      localData.current = {
        mesh,
        center,
        normal,
      };
    }

    mesh.updateWorldMatrix(
      true,
      false
    );

    const worldCenter =
      scratch.center
        .copy(
          localData.current
            .center
        )
        .applyMatrix4(
          mesh.matrixWorld
        );

    const worldNormal =
      scratch.normal
        .copy(
          localData.current
            .normal
        )
        .applyMatrix3(
          scratch.normalMatrix
            .getNormalMatrix(
              mesh.matrixWorld
            )
        )
        .normalize();

    const toCamera =
      scratch.toCamera
        .copy(camera.position)
        .sub(worldCenter)
        .normalize();

    // Correctly hides the editor when viewing the garment from back.
    // A 360° label (mug) always has a side facing the camera.
    const isWrap =
      !!mesh.userData.wrapPrint;

    const visible =
      isWrap ||
      worldNormal.dot(
        toCamera
      ) > 0.15;

    // Texture u of the label point closest to the camera (wrap only).
    let frontDepth = Infinity;
    let frontU = 0.5;
    // Texture x (0..1) of the label point facing the camera (wrap only).
    let focusTexX = null;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    // Least-squares fit of screen position against texture position
    // (screenX ≈ ax + bx·texU, screenY ≈ ay + by·texV). On curved surfaces
    // like the cap this tracks where the artwork really lands far better
    // than the screen bounding box does.
    const uv =
      mesh.geometry.attributes.uv;

    const uvBounds =
      mesh.userData.printUvBounds;

    const spanU = uvBounds
      ? uvBounds.maxU - uvBounds.minU
      : 0;

    const spanV = uvBounds
      ? uvBounds.maxV - uvBounds.minV
      : 0;

    const canFit =
      !!uv && spanU > 1e-6 && spanV > 1e-6;

    let sumU = 0;
    let sumUU = 0;
    let sumX = 0;
    let sumUX = 0;
    let sumV = 0;
    let sumVV = 0;
    let sumY = 0;
    let sumVY = 0;

    // Subdivided print meshes have tens of thousands of vertices; a few
    // thousand evenly spread ones give the same rectangle.
    const step = Math.max(1, Math.ceil(position.count / 3000));

    for (
      let i = 0;
      i < position.count;
      i += step
    ) {
      scratch.vertex
        .fromBufferAttribute(
          position,
          i
        )
        .applyMatrix4(
          mesh.matrixWorld
        )
        .project(camera);

      const x =
        (scratch.vertex.x *
          0.5 +
          0.5) *
        size.width;

      const y =
        (-scratch.vertex.y *
          0.5 +
          0.5) *
        size.height;

      minX = Math.min(
        minX,
        x
      );

      minY = Math.min(
        minY,
        y
      );

      maxX = Math.max(
        maxX,
        x
      );

      maxY = Math.max(
        maxY,
        y
      );

      if (canFit) {
        const u =
          (uv.getX(i) - uvBounds.minU) / spanU;

        const v =
          (uv.getY(i) - uvBounds.minV) / spanV;

        sumU += u;
        sumUU += u * u;
        sumX += x;
        sumUX += u * x;
        sumV += v;
        sumVV += v * v;
        sumY += y;
        sumVY += v * y;

        if (isWrap && scratch.vertex.z < frontDepth) {
          frontDepth = scratch.vertex.z;
          frontU = u;
        }
      }
    }

    if (
      !Number.isFinite(minX) ||
      !Number.isFinite(minY) ||
      !Number.isFinite(maxX) ||
      !Number.isFinite(maxY)
    ) {
      return;
    }

    // Texture-space span [0..1] on screen: fitted when possible,
    // otherwise the screen bounding box.
    let spanLeft = minX;
    let spanWidth = maxX - minX;
    let spanTop = minY;
    let spanHeight = maxY - minY;

    if (canFit) {
      const n = Math.ceil(position.count / step);
      const denomU = n * sumUU - sumU * sumU;
      const denomV = n * sumVV - sumV * sumV;

      const bx = denomU
        ? (n * sumUX - sumU * sumX) / denomU
        : 0;

      const by = denomV
        ? (n * sumVY - sumV * sumY) / denomV
        : 0;

      if (isWrap) {
        // Unrolled label: the full circumference (π × the on-screen
        // diameter), positioned so the point facing the camera sits at the
        // object's centre. Height still follows the (linear) fit.
        if (by > 1) {
          spanTop = (sumY - by * sumV) / n;
          spanHeight = by;
        }
        // Canvas x of that point, after the label rotation (wrapCenterU)
        // and with the unprinted gap at the seam (wrapGapU) left out.
        const shift = (mesh.userData.wrapCenterU ?? 0.5) - 0.5;
        const gap = mesh.userData.wrapGapU ?? 0;
        const frontX = ((((frontU - shift) % 1) + 1) % 1 - gap) / (1 - 2 * gap);
        focusTexX = frontX;
        spanWidth = Math.PI * (maxX - minX) * (1 - 2 * gap);
        spanLeft = (minX + maxX) / 2 - frontX * spanWidth;
      } else if (bx > 1 && by > 1) {
        // Only trust a fit that keeps the artwork upright and unmirrored.
        spanLeft = (sumX - bx * sumU) / n;
        spanWidth = bx;
        spanTop = (sumY - by * sumV) / n;
        spanHeight = by;
      }
    }

    // The overlay represents the whole editor canvas. The texture shows
    // it via texture = a · canvas + b (see computePrintMapping), so the
    // canvas starts at b and spans a surface-widths/heights on screen.
    // For a 'band' this makes the overlay taller than the panel, with the
    // printable band sitting exactly on it.
    const mapping =
      mesh.userData.printMapping ?? IDENTITY_MAPPING;

    const rect = {
      left: spanLeft + spanWidth * mapping.bx,
      top: spanTop + spanHeight * mapping.by,
      width: spanWidth * mapping.ax,
      height: spanHeight * mapping.ay,
      visible,
      // Clean printable rectangle in editor coordinates, and its side.
      safe: mesh.userData.printSafeEditor ?? null,
      side,
      // Wrap labels: canvas x (0..1) currently facing the viewer, so new
      // artwork can be placed where the customer can see it.
      ...(focusTexX !== null
        ? { focusX: (focusTexX - mapping.bx) / (mapping.ax || 1) }
        : {}),
    };

    const prev =
      last.current;

    const changed =
      !prev ||
      prev.safe !== rect.safe ||
      prev.side !== rect.side ||
      prev.visible !==
        rect.visible ||
      Math.abs(
        prev.left -
          rect.left
      ) > 0.5 ||
      Math.abs(
        prev.top -
          rect.top
      ) > 0.5 ||
      Math.abs(
        prev.width -
          rect.width
      ) > 0.5 ||
      Math.abs(
        prev.height -
          rect.height
      ) > 0.5;

    if (changed) {
      last.current = rect;
      onRect(rect);
    }
  });

  return null;
}

/* =========================================================
   ERROR BOUNDARY
========================================================= */

class GLErrorBoundary extends Component {
  constructor(props) {
    super(props);

    this.state = {
      failed: false,
    };
  }

  static getDerivedStateFromError() {
    return {
      failed: true,
    };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    if (
      this.state.failed
    ) {
      return this.props
        .fallback;
    }

    return this.props
      .children;
  }
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function ShirtViewer3D({
  color = '#ffffff',
  designCanvas,
  designRev = 0,
  view = 'front',
  viewResetKey = 0,
  interactive = true,
  onPrintAreaChange,
  productType = 'male',
  modelUrl,
  // Optional back-side design, rendered onto BACK_PRINT when the model has it.
  backDesignCanvas = null,
  backDesignRev = 0,
  // Which print surface the editor overlay (onPrintAreaChange) follows.
  printSide = 'front',
  // Called when 3D can't be drawn here, so the page can show a flat view.
  onUnavailable,
  // 3D mode: a tap on the printed design, as { side, x, y } in editor
  // canvas coordinates (see GarmentMesh).
  onDesignTap,
  // Dashed outline of the print surfaces ("print area" button).
  showPrintArea = false,
  // Filled with snapshot(side, read): see SnapshotBridge.
  snapshotRef = null,
}) {
  const { t } = useI18n();
  const printMeshRef =
    useRef(null);

  // True while the Front / Back buttons turn the camera.
  const turningRef =
    useRef(false);

  const backPrintMeshRef =
    useRef(null);

  const resolvedModelUrl =
    modelUrl ||
    MODEL_URLS[productType] ||
    MODEL_URLS.male;

  // The model that finished loading; any other (first load, a new product) shows the loader.
  const [readyUrl, setReadyUrl] = useState(null);
  const modelLoading = readyUrl !== resolvedModelUrl;

  return (
    <GLErrorBoundary
      onError={onUnavailable}
      fallback={
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'grid',
            placeItems:
              'center',
            color:
              '#8A98A6',
            fontSize: 13,
          }}
        >
          {t('3D ხედი მიუწვდომელია')}
        </div>
      }
    >
      <div className={l.frame}>
      <Canvas
        camera={{
          position: [
            0,
            0,
            CAMERA_DISTANCE,
          ],
          fov: CAMERA_FOV,
          near: 0.01,
          far: 100,
        }}

        dpr={[1, 2]}

        gl={{
          preserveDrawingBuffer:
            true,
          antialias: true,
          alpha: true,
        }}

        style={{
          width: '100%',
          height: '100%',
          display: 'block',
        }}
      >
        <ambientLight
          intensity={0.9}
        />

        <hemisphereLight
          args={[
            '#ffffff',
            '#c7b8a8',
            0.6,
          ]}
        />

        <directionalLight
          position={[
            4,
            6,
            5,
          ]}
          intensity={1.5}
        />

        <directionalLight
          position={[
            -4,
            2,
            -4,
          ]}
          intensity={0.45}
        />

        <Suspense fallback={null}>
          <GarmentMesh
            color={color}
            designCanvas={
              designCanvas
            }
            designRev={
              designRev
            }
            printMeshRef={
              printMeshRef
            }
            backDesignCanvas={
              backDesignCanvas
            }
            backDesignRev={
              backDesignRev
            }
            backPrintMeshRef={
              backPrintMeshRef
            }
            modelUrl={
              resolvedModelUrl
            }
            productType={
              productType
            }
            onDesignTap={interactive ? onDesignTap : undefined}
            showPrintArea={showPrintArea}
            outlineSide={interactive ? null : view === 'back' ? 'back' : 'front'}
          />
          <ModelReady url={resolvedModelUrl} onReady={setReadyUrl} />
        </Suspense>

        {onPrintAreaChange && (
          <PrintAreaProjector
            meshRef={
              printSide === 'back'
                ? backPrintMeshRef
                : printMeshRef
            }
            onRect={
              onPrintAreaChange
            }
            side={printSide}
            paused={interactive}
            turningRef={turningRef}
          />
        )}

        <SnapshotBridge snapshotRef={snapshotRef} />

        <SmoothViewControls
          view={view}
          resetKey={
            viewResetKey
          }
          interactive={
            interactive
          }
          turningRef={turningRef}
        />
      </Canvas>
      {modelLoading && (
        <div className={l.loader} role="status">
          <span className={l.spinner} aria-hidden="true" />
          {t('3D მოდელი იტვირთება…')}
        </div>
      )}
      </div>
    </GLErrorBoundary>
  );
}
