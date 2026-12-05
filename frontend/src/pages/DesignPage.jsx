import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Stage, Layer, Image as KonvaImage, Text, Rect, Transformer, Group, Circle, Line } from 'react-konva';
import useImage from 'use-image';
import useCartStore from '../store/cartStore';
import useFavStore from '../store/favStore';
import useFavDesignStore from '../store/favDesignStore';
import api, { getErrorMessage } from '../lib/api';
import { API_URL } from '../lib/config';
import { useAuth } from '../context/auth-context';
import useToast from '../store/toastStore';
import { COLORS, kidsSizesFor, priceOf, TWO_SIDED_FEE } from '../lib/catalog';
import { loadDraft, saveDraft } from '../lib/draftStore';
import { chatChannels, openChat } from '../lib/chat';
import ShirtViewer3D from '../components/ShirtViewer3D';
import { WEBGL_AVAILABLE } from '../lib/webgl';
import {
  createShirtCanvas,
  renderShirtCanvas,
  EDITOR_W,
  EDITOR_H,
  sortByStack,
} from '../lib/shirtTexture';
import s from './DesignPage.module.css';

/* ── Product images ──────────────────────────────────────── */
import tshirtFront from '../assets/Product_img/basic_tshirt_front.png';
import tshirtBack from '../assets/Product_img/basic_tshirt_back.png';
import longSleeveFront from '../assets/Product_img/long_sleeve_front.png';
import longSleeveBack from '../assets/Product_img/long_sleeve_back.png';
import hoodieFront from '../assets/Product_img/hoodies_sweatshirt_front.png';
import hoodieBack from '../assets/Product_img/hoodies_sweatshirt_back.png';
import hat from '../assets/Product_img/hat.png';
import bagFront from '../assets/Product_img/bag_front.png';
import bagBack from '../assets/Product_img/bag_back.png';
import pillow from '../assets/Product_img/pillow.png';
import mug from '../assets/shop/mug.webp';

/* ── Men's t-shirt images ────────────────────────────────── */
import manWhite from '../assets/mans_tshirts/man_white.png';
import manBlack from '../assets/mans_tshirts/man_black.png';
import manGrey from '../assets/mans_tshirts/man_grey.png';
import manRed from '../assets/mans_tshirts/man_red.png';
import manBlue from '../assets/mans_tshirts/man_blue.png';
import manGreen from '../assets/mans_tshirts/man_green.png';
import { useI18n } from '../i18n/i18n-context';
import { SUB_MODELS, subModelName } from '../lib/constructorModels';
import { ProductIcon } from '../lib/productIcons';
import { Icon as TIcon } from '../lib/icons';
import { flyToWishlist } from '../lib/flyToWishlist';

const TSHIRT_IMAGES = {
  white: manWhite,
  black: manBlack,
  grey: manGrey,
  red: manRed,
  blue: manBlue,
  green: manGreen,
};

const COLOR_FILTERS = {
  white: 'none',
  black: 'brightness(0.15) contrast(1.2)',
  grey: 'saturate(0) brightness(0.6)',
  red: 'sepia(1) saturate(8) hue-rotate(310deg) brightness(0.85)',
  blue: 'sepia(1) saturate(6) hue-rotate(185deg) brightness(0.8)',
  green: 'sepia(1) saturate(6) hue-rotate(80deg) brightness(0.75)',
};

const GEO = {
  addText: '+ ტექსტი',
  upload: '+ ფოტო',
  delete: 'წაშლა',
  order: 'შეკვეთა',
  addCart: 'კალათაში',
  size: 'ზომა',
  qty: 'რაოდენობა',
  price: 'ფასი',
  front: 'წინა',
  back: 'უკანა',
};

const CATEGORIES = [
  {
    id: 'tshirt',
    label: 'მაისური',
    // Product.category this tab orders from (null = not sold yet).
    category: 'TSHIRT',
    front: tshirtFront,
    back: tshirtBack,
    hasBack: true,
    // Sub-models the customer can pick (3D model ids); the first is the default.
    models: SUB_MODELS.tshirt,
  },
  {
    id: 'polo',
    label: 'პოლო',
    category: 'POLO',
    front: tshirtFront,
    back: tshirtBack,
    hasBack: true,
    models: SUB_MODELS.polo,
  },
  {
    id: 'longsleeve',
    label: 'გრძელმკლავიანი მაისური',
    category: 'LONGSLEEVE',
    front: longSleeveFront,
    back: longSleeveBack,
    hasBack: true,
  },
  {
    id: 'hoodie',
    label: 'ჰუდი ჯიბით',
    category: 'HOODIE',
    front: hoodieFront,
    back: hoodieBack,
    hasBack: true,
    models: SUB_MODELS.hoodie,
  },
  {
    id: 'zip_hoodie',
    label: 'ჰუდი ელვით',
    category: 'ZIP_HOODIE',
    front: hoodieFront,
    back: hoodieBack,
    hasBack: true,
  },
  {
    id: 'bomber',
    label: 'ბომბერი',
    category: 'BOMBER',
    front: longSleeveFront,
    back: longSleeveBack,
    hasBack: true,
  },
  {
    id: 'bag',
    label: 'ჩანთა',
    category: 'BAG',
    front: bagFront,
    back: bagBack,
    hasBack: true,
  },
  {
    id: 'hat',
    label: 'კეპი',
    category: 'CAP',
    front: hat,
    back: null,
    hasBack: false,
  },
  {
    id: 'mug',
    label: 'ჭიქა',
    category: 'MUG',
    // One 360° label (no separate back side).
    front: mug,
    back: null,
    hasBack: false,
  },
  {
    id: 'pillow',
    label: 'ბალიშის პირი',
    category: 'PILLOW',
    front: pillow,
    back: pillow,
    hasBack: true,
  },
];

// Tabs rendered with the 3D viewer → ShirtViewer3D productType.
// Tabs not listed here use the flat product image instead.
const MODEL_TYPE_BY_TAB = {
  tshirt: 'male',
  polo: 'polo',
  longsleeve: 'longsleeve',
  mug: 'mug',
  hoodie: 'hoodie',
  zip_hoodie: 'hoodie_zip',
  bomber: 'bomber',
  hat: 'cap',
  bag: 'tote',
  pillow: 'pillow',
};

// 3D models with a BACK_PRINT surface. On these the Front/Back buttons also
// switch which side's design is being edited.
const BACK_PRINT_MODELS = new Set(['male', 'gildan', 'gildan2', 'gildan_hummer', 'gildan_hoodie', 'cap', 'hoodie', 'hoodie_zip', 'bomber', 'tote', 'polo', 'polo_long', 'longsleeve', 'pillow']);

const EMPTY_SIDE = { images: [], textObjects: [] };
const EMPTY_DESIGN = { front: EMPTY_SIDE, back: EMPTY_SIDE };
const EMPTY_HISTORY = { entries: [], step: -1 };

// A small JPEG of a preview for the favourites list (300 px wide).
// What the viewer shows right now: its 3D canvas (kept drawable), or the
// flat product picture.
function viewerSnapshot(el) {
  const canvas = el?.querySelector('canvas');
  if (canvas) {
    try { return canvas.toDataURL('image/png'); } catch { /* tainted or lost */ }
  }
  return el?.querySelector('img')?.src ?? null;
}

async function shrinkPreview(url) {
  if (!url) return '';
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 300;
    c.height = Math.round((300 * img.naturalHeight) / (img.naturalWidth || 1));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } catch {
    return url;
  }
}

// Compact fingerprint of a design for spotting no-op history steps; long
// strings (uploaded images' data URLs) are reduced to length + start + end.
const historyKey = (designs) =>
  JSON.stringify(designs, (key, value) =>
    typeof value === 'string' && value.length > 200
      ? `${value.length}:${value.slice(0, 64)}:${value.slice(-64)}`
      : value
  );

const SHIRT_COLORS = [
  { key: 'white', hex: '#ffffff', name: 'თეთრი' },
  { key: 'black', hex: '#1a1a1a', name: 'შავი' },
  { key: 'grey', hex: '#888888', name: 'ნაცრისფერი' },
  { key: 'red', hex: '#cc2222', name: 'წითელი' },
  { key: 'blue', hex: '#2244cc', name: 'ლურჯი' },
  { key: 'green', hex: '#228833', name: 'მწვანე' },
];

// A garment colour by key, from the palette managed in admin (built-in and
// added colours); the editor's legacy shades only for old saved designs.
const colorInfo = (key) =>
  (COLORS[key] ? { key, hex: COLORS[key].hex, name: COLORS[key].name } : null) ??
  SHIRT_COLORS.find((c) => c.key === key) ??
  null;

// The colour in a list closest to a hex (#rrggbb), or null when none is
// reasonably close.
const nearestColor = (hex, list) => {
  const rgb = (h) => (/^#[0-9a-f]{6}$/i.test(h || '') ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : null);
  const want = rgb(hex);
  if (!want) return null;
  let best = null, bestD = 110;
  for (const c of list) {
    const have = rgb(c.hex);
    if (!have) continue;
    const d = Math.hypot(...have.map((v, i) => v - want[i]));
    if (d < bestD) { best = c; bestD = d; }
  }
  return best;
};

// Shown when a product has no colours set in admin: plain white only.
const NO_COLORS = [{ key: 'white', hex: COLORS.white.hex, name: COLORS.white.name }];

const TEXT_COLORS = [
  '#ffffff',
  '#1a1a1a',
  '#ef4444',
  '#3b82f6',
  '#22c55e',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
];

const FONT_FAMILIES = [
  'Arial',
  'Myriad Pro',
  'Georgia',
  'Times New Roman',
  'Verdana',
  'Trebuchet MS',
  'Courier New',
  'Impact',
];

// Web fonts shown as cards (loaded in index.html). The classic list above
// stays available under "other fonts".
const WEB_FONTS = [
  { family: 'Bebas Neue', label: 'Bebas Neue' },
  { family: 'Noto Sans Georgian', label: 'Noto Sans' },
  { family: 'Noto Serif Georgian', label: 'Noto Serif' },
  { family: 'Caveat', label: 'Caveat' },
];

const ALL_FONTS = [
  ...WEB_FONTS.map((f) => f.family),
  ...FONT_FAMILIES,
];

const DEFAULT_FONT = 'Noto Sans Georgian';

const fontLabel = (family) =>
  WEB_FONTS.find((f) => f.family === family)?.label ?? family;

const SIZES = ['S', 'M', 'L', 'XL', '2XL'];

/* ── Icons (Tabler, lib/icons) ───────────────────────────── */

const ICONS = {
  product: <ProductIcon id="tshirt" size={22} />,
  color: <TIcon name="palette" size={22} stroke={1.8} />,
  text: <TIcon name="typography" size={22} stroke={1.8} />,
  image: <TIcon name="photo" size={22} stroke={1.8} />,
  layers: <TIcon name="stack-2" size={16} />,
  eye: <TIcon name="eye" size={16} />,
  eyeOff: <TIcon name="eye-off" size={16} />,
  up: <TIcon name="chevron-up" size={14} />,
  down: <TIcon name="chevron-down" size={14} />,
  trash: <TIcon name="trash" size={16} />,
  undo: <TIcon name="arrow-back-up" size={18} />,
  redo: <TIcon name="arrow-forward-up" size={18} />,
  rotate: <TIcon name="rotate-clockwise" size={15} />,
  upload: <TIcon name="upload" size={20} />,
  cart: <TIcon name="shopping-cart" size={17} />,
  front: <TIcon name="shirt" size={16} />,
  back: <TIcon name="shirt" size={16} />,
  cube: <TIcon name="cube" size={16} />,
};

const formatPrice = (value) => `${Number(value).toFixed(2)} ₾`;

// Below this width the constructor is a step-by-step flow (phones, small
// tablets); above it, a product page with the design tools on the right.
const MOBILE_QUERY = '(max-width: 999px)';

function useMediaQuery(query) {
  const [match, setMatch] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}


// Phones: top tabs, and the tools under the preview on the design tab.
const M_TABS = ['design', 'layers', 'order'];

const MORE_ICONS = {
  heart: <TIcon name="heart" size={22} />,
  heartFilled: <TIcon name="heart-filled" size={22} />,
  brush: <TIcon name="brush" size={20} />,
  chevronDown: <TIcon name="chevron-down" size={20} />,
  chevronUp: <TIcon name="chevron-up" size={20} />,
  minus: <TIcon name="minus" size={18} />,
  plus: <TIcon name="plus" size={18} />,
  bookmark: <TIcon name="bookmark" size={18} />,
  truck: <TIcon name="truck" size={18} />,
  arrowLeft: <TIcon name="arrow-left" size={20} />,
  arrowRight: <TIcon name="arrow-right" size={20} />,
  check: <TIcon name="check" size={20} stroke={2.2} />,
};

const CANVAS_WIDTH = EDITOR_W;
const CANVAS_HEIGHT = EDITOR_H;

const UPLOAD_BOX = 140;

const TEXT_DEFAULT_X = 60;
const TEXT_DEFAULT_Y = 220;

const NUDGE_STEP = 5;
const NUDGE_STEP_SHIFT = 20;

// Left x that centres an object of width `w` on the visible side of a 360°
// label (printRect.focusX from the 3D viewer); `fallback` everywhere else.
function placeX(printRect, w, fallback) {
  const focus = printRect?.focusX;
  if (typeof focus !== 'number' || !Number.isFinite(focus)) return fallback;
  return Math.max(0, Math.min(CANVAS_WIDTH - w, focus * CANVAS_WIDTH - w / 2));
}

function fitBox(naturalW, naturalH, box = UPLOAD_BOX) {
  const aspect = (naturalW || 1) / (naturalH || 1);

  return aspect >= 1
    ? {
        width: box,
        height: box / aspect,
      }
    : {
        width: box * aspect,
        height: box,
      };
}

// Object ids: texts keep numeric ids, images string ids (as saved before).
const newId = () => Date.now();

// The 3D camera eases to the front/back view; snapshots wait for it to stop.
const CAMERA_SETTLE_MS = 1700;

// A design made before signing in, kept across the login page (see openSave).
const PENDING_DESIGN_KEY = 'prenta:pendingDesign';

// Library / saved-design images are served by the API; the editor works on data URLs.
async function toDataUrl(src) {
  if (!src || src.startsWith('data:')) return src;
  const url = src.startsWith('/api/') ? `${API_URL}${src}` : src;
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const clampPos = (v) => clamp(Math.round(v), -2000, 2000);

const clampScale = (v) =>
  Math.round(clamp(v, 0.1, 5) * 1000) / 1000;

const clampRot = (v) =>
  clamp(Math.round(v), -180, 180);

const clampFont = (v) =>
  clamp(Math.round(v), 8, 300);

const nudgeAmount = (e) =>
  e.shiftKey ? NUDGE_STEP_SHIFT : NUDGE_STEP;

/* ── Transformer helper ──────────────────────────────────── */

// The red × on the selection frame's top-right corner (in place of that
// resize handle): deletes the selected text / image. It follows the node's
// corner while it is dragged, resized or turned, and keeps one on-screen
// size whatever the editor's zoom.
function DeleteHandle({ nodeRef, onDelete }) {
  const [at, setAt] = useState(null);

  useEffect(() => {
    const node = nodeRef.current;
    if (!node) return undefined;
    const place = () => {
      const layer = node.getLayer();
      if (!layer) return;
      const corner = node.getAbsoluteTransform().point({ x: node.width(), y: 0 });
      const p = layer.getAbsoluteTransform().copy().invert().point(corner);
      const scale = layer.getAbsoluteScale().x || 1;
      setAt((old) => (old && Math.abs(old.x - p.x) < 0.01 && Math.abs(old.y - p.y) < 0.01 && old.scale === scale ? old : { x: p.x, y: p.y, scale }));
    };
    place();
    node.on('dragmove.delete transform.delete xChange.delete yChange.delete widthChange.delete rotationChange.delete scaleXChange.delete', place);
    return () => node.off('.delete');
  });

  if (!at) return null;
  const r = 11 / at.scale;
  const arm = 4 / at.scale;
  const remove = (e) => {
    e.cancelBubble = true;
    onDelete?.();
  };
  const cursor = (value) => (e) => {
    const container = e.target.getStage()?.container();
    if (container) container.style.cursor = value;
  };
  return (
    <Group
      x={at.x}
      y={at.y}
      onMouseDown={(e) => { e.cancelBubble = true; }}
      onTouchStart={(e) => { e.cancelBubble = true; }}
      onClick={remove}
      onTap={remove}
      onMouseEnter={cursor('pointer')}
      onMouseLeave={cursor('')}
    >
      <Circle radius={r} fill="#EF5F79" stroke="#ffffff" strokeWidth={1.5 / at.scale} shadowColor="#000" shadowOpacity={0.25} shadowBlur={4 / at.scale} />
      <Line points={[-arm, -arm, arm, arm]} stroke="#ffffff" strokeWidth={2 / at.scale} lineCap="round" listening={false} />
      <Line points={[-arm, arm, arm, -arm]} stroke="#ffffff" strokeWidth={2 / at.scale} lineCap="round" listening={false} />
    </Group>
  );
}

function SelectionTransformer({ nodeRef, isSelected, is3DMode, onDelete }) {
  const transformerRef = useRef(null);

  useEffect(() => {
    const transformer = transformerRef.current;
    const node = nodeRef.current;

    if (!transformer) return;

    if (isSelected && !is3DMode && node) {
      transformer.nodes([node]);
      transformer.getLayer()?.batchDraw();
    } else {
      transformer.nodes([]);
      transformer.getLayer()?.batchDraw();
    }
  }, [isSelected, is3DMode, nodeRef]);

  if (!isSelected || is3DMode) return null;

  return (
    <>
    <Transformer
      ref={transformerRef}
      rotateEnabled
      keepRatio
      flipEnabled={false}
      enabledAnchors={[
        'top-left',
        'bottom-left',
        'bottom-right',
      ]}
      rotateAnchorOffset={28}
      borderStroke="#c9a96e"
      borderStrokeWidth={1.5}
      anchorStroke="#16283F"
      anchorStrokeWidth={1.5}
      anchorFill="#ffffff"
      anchorSize={10}
      anchorCornerRadius={10}
      boundBoxFunc={(oldBox, newBox) => {
        if (Math.abs(newBox.width) < 20 || Math.abs(newBox.height) < 20) {
          return oldBox;
        }
        return newBox;
      }}
    />
    {onDelete && <DeleteHandle nodeRef={nodeRef} onDelete={onDelete} />}
    </>
  );
}

/* ── Uploaded image ─────────────────────────────────────── */

// The rotate button: on to the next quarter turn (48° → 90° → 180° → −90° →
// 0°), kept within −180…180 like the rotation slider.
function nextRightAngle(rotation = 0) {
  const next = (Math.floor((rotation ?? 0) / 90 + 1e-6) + 1) * 90;
  const angle = ((((next + 180) % 360) + 360) % 360) - 180;
  return angle === -180 ? 180 : angle;
}

// Whether an editor point lies on a text / image (its box, turned by its
// rotation about the top-left corner, as Konva draws it).
const measureCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
function itemSize(kind, node) {
  let w;
  let h;
  if (kind === 'image') {
    const scale = node.scale ?? 1;
    w = (node.width ?? UPLOAD_BOX) * scale;
    h = (node.height ?? UPLOAD_BOX) * scale;
  } else {
    const size = node.fontSize || 28;
    const lines = String(node.text || '').split('\n');
    if (measureCtx) measureCtx.font = `${size}px '${node.fontFamily || 'sans-serif'}'`;
    const spacing = node.letterSpacing ?? 0;
    const widest = Math.max(...lines.map((l) => (measureCtx ? measureCtx.measureText(l).width : l.length * size * 0.6) + spacing * l.length));
    w = widest * (node.textScaleX ?? 1);
    h = lines.length * size * (node.lineHeight ?? 1) * (node.textScaleY ?? 1);
  }
  return { w, h };
}

// A new rotation that turns the item about its centre (x / y are its
// top-left corner, which Konva turns about), as the rotate buttons should.
function turnedAboutCenter(kind, node, angle) {
  const { w, h } = itemSize(kind, node);
  const at = (deg) => {
    const r = (deg * Math.PI) / 180;
    return { x: (w / 2) * Math.cos(r) - (h / 2) * Math.sin(r), y: (w / 2) * Math.sin(r) + (h / 2) * Math.cos(r) };
  };
  const before = at(node.rotation ?? 0);
  const after = at(angle);
  return {
    rotation: angle,
    x: clampPos(node.x + before.x - after.x),
    y: clampPos(node.y + before.y - after.y),
  };
}

function containsPoint(kind, node, px, py) {
  const { w, h } = itemSize(kind, node);
  const a = -((node.rotation ?? 0) * Math.PI) / 180;
  const dx = px - node.x;
  const dy = py - node.y;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  // A few pixels of slack: small texts are easier to hit.
  const pad = 6;
  return lx >= -pad && ly >= -pad && lx <= w + pad && ly <= h + pad;
}

const DesignImage = ({
  imgData,
  isSelected,
  onSelect,
  onChange,
  onDelete,
  is3DMode = false,
  is3DProduct = false,
}) => {
  const [image] = useImage(imgData.src);
  const nodeRef = useRef(null);

  useEffect(() => {
    if (!image) return;
    if (imgData.width && imgData.height) return;

    onChange?.(
      fitBox(image.naturalWidth, image.naturalHeight),
      { silent: true }
    );
  }, [image]); // eslint-disable-line react-hooks/exhaustive-deps

  const boxW = imgData.width ?? UPLOAD_BOX;
  const boxH = imgData.height ?? UPLOAD_BOX;
  const scale = imgData.scale ?? 1;

  const finishTransform = () => {
    const n = nodeRef.current;
    if (!n) return;

    const scaleX = n.scaleX();
    const nextScale = clampScale(scale * scaleX);

    n.scaleX(1);
    n.scaleY(1);

    onChange?.({
      x: clampPos(n.x()),
      y: clampPos(n.y()),
      scale: nextScale,
      rotation: clampRot(n.rotation()),
    });
  };

  /*
    On the 3D T-shirt the real artwork is already rendered into
    FRONT_PRINT. Konva only supplies the invisible interactive hit-area.
  */
  if (is3DProduct) {
    return (
      <>
        <Rect
          ref={nodeRef}
          x={imgData.x}
          y={imgData.y}
          width={boxW * scale}
          height={boxH * scale}
          rotation={imgData.rotation ?? 0}
          fill="rgba(0,0,0,0.001)"
          stroke={isSelected && !is3DMode ? '#c9a96e' : undefined}
          strokeWidth={isSelected && !is3DMode ? 1 : 0}
          draggable={!is3DMode}
          onClick={onSelect}
          onTap={onSelect}
          onDragMove={(e) =>
            onChange?.(
              {
                x: e.target.x(),
                y: e.target.y(),
              },
              { silent: true }
            )
          }
          onDragEnd={(e) =>
            onChange?.({
              x: clampPos(e.target.x()),
              y: clampPos(e.target.y()),
            })
          }
          onTransformEnd={finishTransform}
        />

        <SelectionTransformer
          nodeRef={nodeRef}
          isSelected={isSelected}
          is3DMode={is3DMode}
          onDelete={onDelete}
        />
      </>
    );
  }

  return (
    <>
      <KonvaImage
        ref={nodeRef}
        image={image}
        x={imgData.x}
        y={imgData.y}
        width={boxW}
        height={boxH}
        scaleX={scale}
        scaleY={scale}
        rotation={imgData.rotation ?? 0}
        opacity={imgData.opacity ?? 1}
        onClick={onSelect}
        onTap={onSelect}
        draggable={!is3DMode}
        onDragEnd={(e) =>
          onChange?.({
            x: clampPos(e.target.x()),
            y: clampPos(e.target.y()),
          })
        }
        onTransformEnd={finishTransform}
      />

      <SelectionTransformer
        nodeRef={nodeRef}
        isSelected={isSelected}
        is3DMode={is3DMode}
        onDelete={onDelete}
      />
    </>
  );
};

function getKonvaFontStyle(node) {
  const parts = [];

  if (node.fontStyle === 'italic') {
    parts.push('italic');
  }

  if (node.fontWeight === 'bold') {
    parts.push('bold');
  }

  return parts.length
    ? parts.join(' ')
    : 'normal';
}

/* ── In-place text editing (double click / double tap) ──── */

// Where a Konva text (or its 3D hit-area) sits on screen: top-left corner,
// rotation and the CSS px per editor unit, so a DOM textarea can be laid
// exactly over it.
function textScreenBox(konvaNode) {
  const stage = konvaNode?.getStage();
  if (!stage) return null;
  const rect = stage.container().getBoundingClientRect();
  // Over the 3D model the stage is scaled to the print area, not always
  // evenly: across and down are measured apart.
  const cssX = rect.width / (stage.width() || 1);
  const cssY = rect.height / (stage.height() || 1);
  const corner = konvaNode.getAbsoluteTransform().point({ x: 0, y: 0 });
  const layerScale = konvaNode.getLayer()?.getAbsoluteScale().x || 1;
  return {
    left: rect.left + corner.x * cssX,
    top: rect.top + corner.y * cssY,
    unit: layerScale * cssY,
    stretch: cssX / cssY,
  };
}

const measureLines = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
function widestLine(lines, font, spacing, size) {
  if (measureLines) measureLines.font = font;
  return Math.max(...lines.map((l) => (measureLines ? measureLines.measureText(l || ' ').width : size) + spacing * l.length));
}

/**
 * A textarea over the text being edited, in its font, size, spacing,
 * rotation and stretch. Every keystroke updates the design live (the print
 * on the 3D model too); Enter or a click outside finishes (Shift+Enter adds
 * a line), Escape puts the old text back.
 */
function InlineTextEditor({ edit, node, onInput, onFinish }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    // The page moving under a fixed box would leave it behind: finish.
    const done = () => onFinish(false);
    window.addEventListener('scroll', done, true);
    window.addEventListener('resize', done);
    return () => {
      window.removeEventListener('scroll', done, true);
      window.removeEventListener('resize', done);
    };
  }, [edit.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!node) return null;
  const size = (node.fontSize ?? 28) * edit.box.unit;
  const lineHeight = node.lineHeight ?? 1;
  const spacing = (node.letterSpacing ?? 0) * edit.box.unit;
  const weight = node.fontWeight === 'bold' ? 'bold' : 'normal';
  const style = node.fontStyle === 'italic' ? 'italic' : 'normal';
  const lines = String(node.text ?? '').split('\n');
  const widest = widestLine(lines, `${style} ${weight} ${size}px '${node.fontFamily || 'sans-serif'}'`, spacing, size);
  // The box itself is invisible: the customer types into the text on the
  // garment (it updates live); only the caret and a selection show here.

  // On the page itself: the editor overlay over the 3D model is scaled with
  // CSS, which would move and shrink a fixed box placed inside it.
  return createPortal(
    <textarea
      ref={ref}
      value={node.text ?? ''}
      spellCheck={false}
      rows={lines.length}
      aria-label="text"
      onChange={(e) => onInput(e.target.value)}
      onBlur={() => onFinish(false)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onFinish(false); }
        if (e.key === 'Escape') { e.preventDefault(); onFinish(true); }
      }}
      style={{
        position: 'fixed',
        left: edit.box.left,
        top: edit.box.top,
        width: Math.ceil(widest + size * 0.6),
        height: Math.ceil(lines.length * size * lineHeight + 4),
        transform: `scale(${edit.box.stretch ?? 1}, 1) rotate(${node.rotation ?? 0}deg) scale(${node.textScaleX ?? 1}, ${node.textScaleY ?? 1})`,
        transformOrigin: '0 0',
        margin: 0,
        padding: 0,
        border: 'none',
        outline: 'none',
        background: 'transparent',
        color: 'transparent',
        caretColor: '#EF5F79',
        font: `${style} ${weight} ${size}px/${lineHeight} '${node.fontFamily || 'sans-serif'}'`,
        letterSpacing: `${spacing}px`,
        whiteSpace: 'pre',
        overflow: 'hidden',
        resize: 'none',
        zIndex: 50,
      }}
    />,
    document.body,
  );
}

/* ── Text node ──────────────────────────────────────────── */

function TextItem({
  node,
  isSelected,
  onSelect,
  onChange,
  onDelete,
  onEdit,
  editing = false,
  is3DMode = false,
  is3DProduct = false,
}) {
  const measureRef = useRef(null);
  const nodeRef = useRef(null);

  const [box, setBox] = useState({
    w: 0,
    h: 0,
  });

  useEffect(() => {
    if (!measureRef.current) return;

    setBox({
      w: measureRef.current.width(),
      h: measureRef.current.height(),
    });
  }, [
    node.text,
    node.fontSize,
    node.fontFamily,
    node.fontStyle,
    node.fontWeight,
    node.lineHeight,
    node.letterSpacing,
    node.textScaleX,
    node.textScaleY,
  ]);

  const finishTransform = () => {
    const n = nodeRef.current;
    if (!n) return;

    const baseScaleX = is3DProduct
      ? 1
      : node.textScaleX ?? 1;

    const baseScaleY = is3DProduct
      ? 1
      : node.textScaleY ?? 1;

    const transformScaleX =
      n.scaleX() / baseScaleX;

    const nextFontSize =
      clampFont(
        (node.fontSize ?? 28) *
          transformScaleX
      );

    n.scaleX(baseScaleX);
    n.scaleY(baseScaleY);

    onChange?.({
      x: clampPos(n.x()),
      y: clampPos(n.y()),
      fontSize: nextFontSize,
      rotation: clampRot(n.rotation()),
    });
  };

  /*
    3D T-shirt: visible text comes from the FRONT_PRINT texture.
    The transparent Rect is only for selection / drag / resize / rotate.
  */
  if (is3DProduct) {
    return (
      <>
        <Text
          ref={measureRef}
          text={node.text}
          x={node.x}
          y={node.y}
          fontSize={node.fontSize}
          fontFamily={node.fontFamily}
          fontStyle={getKonvaFontStyle(node)}
          lineHeight={node.lineHeight ?? 1}
          letterSpacing={node.letterSpacing ?? 0}
          rotation={node.rotation ?? 0}
          opacity={0}
          listening={false}
        />

        {box.w > 0 && box.h > 0 && (
          <>
            <Rect
              ref={nodeRef}
              x={node.x}
              y={node.y}
              width={
                box.w *
                (node.textScaleX ?? 1)
              }
              height={
                box.h *
                (node.textScaleY ?? 1)
              }
              rotation={node.rotation ?? 0}
              fill="rgba(0,0,0,0.001)"
              stroke={isSelected && !is3DMode ? '#c9a96e' : undefined}
              strokeWidth={isSelected && !is3DMode ? 1 : 0}
              draggable={!is3DMode && !editing}
              onClick={onSelect}
              onTap={onSelect}
              onDblClick={() => onEdit?.(nodeRef.current)}
              onDblTap={() => onEdit?.(nodeRef.current)}
              onDragMove={(e) =>
                onChange?.(
                  {
                    x: e.target.x(),
                    y: e.target.y(),
                  },
                  { silent: true }
                )
              }
              onDragEnd={(e) =>
                onChange?.({
                  x: clampPos(e.target.x()),
                  y: clampPos(e.target.y()),
                })
              }
              onTransformEnd={finishTransform}
            />

            <SelectionTransformer
              nodeRef={nodeRef}
              isSelected={isSelected && !editing}
              is3DMode={is3DMode}
              onDelete={onDelete}
            />
          </>
        )}
      </>
    );
  }

  return (
    <>
      <Text
        ref={(el) => {
          measureRef.current = el;
          nodeRef.current = el;
        }}
        text={node.text}
        x={node.x}
        y={node.y}
        fontSize={node.fontSize}
        fill={node.fill}
        fontFamily={node.fontFamily}
        fontStyle={getKonvaFontStyle(node)}
        lineHeight={node.lineHeight ?? 1}
        letterSpacing={node.letterSpacing ?? 0}
        scaleX={node.textScaleX ?? 1}
        scaleY={node.textScaleY ?? 1}
        rotation={node.rotation ?? 0}
        opacity={editing ? 0 : node.opacity ?? 1}
        draggable={!is3DMode && !editing}
        onClick={onSelect}
        onTap={onSelect}
        onDblClick={() => onEdit?.(nodeRef.current)}
        onDblTap={() => onEdit?.(nodeRef.current)}
        onDragEnd={(e) =>
          onChange?.({
            x: clampPos(e.target.x()),
            y: clampPos(e.target.y()),
          })
        }
        onTransformEnd={finishTransform}
      />

      <SelectionTransformer
        nodeRef={nodeRef}
        isSelected={isSelected && !editing}
        is3DMode={is3DMode}
        onDelete={onDelete}
      />
    </>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN PAGE
═══════════════════════════════════════════════════════════ */

export default function DesignPage() {
  const { t, locale, lang } = useI18n();
  const { productId } =
    useParams();

  const navigate =
    useNavigate();

  const addItem =
    useCartStore(
      (st) => st.addItem
    );

  // All active products. The URL's :productId picks one of them, and the
  // active tab must always match that product's category.
  const [products, setProducts] =
    useState(null);

  // Constructor products (admin → Constructor), one per category. The
  // constructor orders these, independently of the shop's products.
  const [ctorProducts, setCtorProducts] =
    useState([]);

  // A category's constructor product, if it is switched on in admin.
  const ctorFor = (category) =>
    category
      ? ctorProducts.find((p) => p.category === category && p.constructorEnabled !== false) ?? null
      : null;

  // Tabs admin switched on. With none set up yet, every tab shows so the
  // editor still works (ordering stays off).
  const enabledTabs = CATEGORIES.filter((c) => ctorFor(c.category));
  const visibleTabs = enabledTabs.length ? enabledTabs : CATEGORIES;

  const [loading, setLoading] =
    useState(true);

  const product =
    products?.find(
      (p) => p.id === productId
    ) ?? null;

  const [syncedProductId, setSyncedProductId] =
    useState(null);

  const [activeTab, setActiveTab] =
    useState('tshirt');

  const [side, setSide] =
    useState('front');

  // Sub-model picked per tab (e.g. t-shirt → GILDAN).
  const [modelChoice, setModelChoice] =
    useState({});
  // Whether the active product's sub-models are unfolded.
  const [subOpen, setSubOpen] =
    useState(true);

  // 3D model shown for the active tab: the picked sub-model, else the tab's model.
  const tabModels =
    CATEGORIES.find((c) => c.id === activeTab)?.models;
  const modelType =
    (tabModels && (tabModels.find((m) => m.id === modelChoice[activeTab]) ?? tabModels[0]).id) ||
    MODEL_TYPE_BY_TAB[activeTab];
  // Sub-model names set in admin (settings.modelLabels); null until settings load.
  const [modelNames, setModelNames] =
    useState(null);
  const modelText = (m) => {
    const name = subModelName(m, modelNames, lang);
    return name.translated ? name.text : t(name.text);
  };
  const modelLabel =
    tabModels && tabModels.length > 1 && modelType !== tabModels[0].id
      ? subModelName(tabModels.find((m) => m.id === modelType), modelNames, 'ka').text
      : null;

  // Designs and undo history are kept per product.
  const designKey =
    activeTab;

  const [view3d, setView3d] =
    useState('front');

  // Increments on every Front/Back button click.
  // This lets the same button reset the 3D view even when `view3d`
  // already has that value (for example after manual OrbitControls rotation).
  const [view3dResetKey, setView3dResetKey] =
    useState(0);

    const [is3DMode, setIs3DMode] =
  useState(false);

  const [flipPhase, setFlipPhase] =
    useState('');

  const [
    shirtColor,
    setShirtColor,
  ] = useState('white');

  const [size, setSize] =
    useState('M');


  const [quantity, setQuantity] =
    useState(1);

  const [cartAdded, setCartAdded] =
    useState(false);

  // Account: saved designs (templates) and the image library.
  const { user } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const designParam = searchParams.get('design');
  const toast = useToast((st) => st.show);
  // Saved design open in the editor ({ id, name, tab }): "save" updates it.
  const [savedDesign, setSavedDesign] = useState(null);
  const [saveDialog, setSaveDialog] = useState(null); // { name, update } while open
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [myMedia, setMyMedia] = useState(null); // null until first loaded
  const loadedDesignRef = useRef(null);

  const [textInput, setTextInput] =
    useState('');

  // Typing in the text box adds the text to the garment at once. Enter or
  // leaving the box finishes it: the box empties (the text stays selected so
  // font, size and colour still apply to it) and the next typing adds a new
  // text. Picking a text on the garment makes the box edit that one again.
  const [textDone, setTextDone] =
    useState(false);

  const [textColor, setTextColor] =
    useState('#1a1a1a');

  const [fontSize, setFontSize] =
    useState(28);

  // Font for new texts (the selected text's own font is on the text).
  const [fontFamily, setFontFamily] =
    useState(DEFAULT_FONT);

  // Which tool panel is open next to the icon rail.
  const [tool, setTool] =
    useState('product');

  const [dropActive, setDropActive] =
    useState(false);

  const uploadInputRef =
    useRef(null);

  const replaceInputRef =
    useRef(null);

  // Every product (tab) has its own design, and each of its print sides has
  // its own images/texts — uploads, moves and resizes on one product or side
  // never touch another. `images` / `textObjects` below are always the
  // product + side currently being edited, so the editor code works on one
  // surface at a time without knowing about products or sides.
  const [designsByTab, setDesignsByTab] =
    useState({});

  const designs =
    designsByTab[designKey] ?? EMPTY_DESIGN;

  // Replaces the active product/variant's { front, back } design.
  const setDesigns = useCallback(
    (update) =>
      setDesignsByTab((all) => {
        const current =
          all[designKey] ?? EMPTY_DESIGN;
        return {
          ...all,
          [designKey]:
            typeof update === 'function'
              ? update(current)
              : update,
        };
      }),
    [designKey]
  );

  const supportsBackPrint =
    BACK_PRINT_MODELS.has(modelType);

  // 3D needs WebGL; without it (or if the 3D view crashes) the flat photos
  // are used, where the Front/Back buttons flip `side` instead of the camera.
  const [glFailed, setGlFailed] = useState(false);
  const is3D =
    activeTab in MODEL_TYPE_BY_TAB && WEBGL_AVAILABLE && !glFailed;

  const editSide = is3D
    ? supportsBackPrint && view3d === 'back'
      ? 'back'
      : 'front'
    : side === 'back'
    ? 'back'
    : 'front';

  const images =
    designs[editSide].images;

  const textObjects =
    designs[editSide].textObjects;

  const setSideField = useCallback(
    (field, update) =>
      setDesigns((d) => ({
        ...d,
        [editSide]: {
          ...d[editSide],
          [field]:
            typeof update === 'function'
              ? update(d[editSide][field])
              : update,
        },
      })),
    [setDesigns, editSide]
  );

  const setImages = useCallback(
    (update) => setSideField('images', update),
    [setSideField]
  );

  const setTextObjects = useCallback(
    (update) => setSideField('textObjects', update),
    [setSideField]
  );

  const [
    selectedId,
    setSelectedId,
  ] = useState(null);

  const stageRef =
    useRef(null);

  // Set by the 3D viewer: pictures of the whole model without turning it.
  const snapshotRef = useRef(null);
  const viewerRef =
    useRef(null);

  // Size of the 3D frame: the editor overlay spreads over all of it so the
  // selection handles are never cut off at the print area's edge.
  const [frameSize, setFrameSize] = useState({ w: 0, h: 0 });
  const [frameEl, setFrameEl] = useState(null);
  const setViewerEl = useCallback((el) => {
    viewerRef.current = el;
    setFrameEl(el);
  }, []);
  useEffect(() => {
    if (!frameEl || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setFrameSize({ w: frameEl.clientWidth, h: frameEl.clientHeight }));
    ro.observe(frameEl);
    return () => ro.disconnect();
  }, [frameEl]);

  // Layout: steps on phones, a product page on wider screens. Only one is
  // rendered at a time, so the editor and the 3D view exist once.
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [mTab, setMTab] = useState('design');
  const [mTool, setMTool] = useState('product');
  const [designOpen, setDesignOpen] = useState(true);
  const favIds = useFavStore((st) => st.ids);
  const toggleFav = useFavStore((st) => st.toggle);
  const favDesigns = useFavDesignStore((st) => st.items);
  const addFavDesign = useFavDesignStore((st) => st.add);
  const removeFavDesign = useFavDesignStore((st) => st.remove);
  const [hearting, setHearting] = useState(false);

  // Flat products are drawn at 400x500; they shrink to fit the preview box.
  const stageBoxRef = useRef(null);
  const [flatScale, setFlatScale] = useState(1);
  useEffect(() => {
    const el = stageBoxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      const padY = isMobile ? 16 : 64;
      setFlatScale(Math.max(0.3, Math.min(1, (width - 24) / 400, (height - padY * 2) / 500)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMobile, loading, is3D]);

  // The page fills the screen under the site's header, whatever its height.
  useEffect(() => {
    const header = document.querySelector('header');
    if (!header) return undefined;
    const set = () =>
      document.documentElement.style.setProperty('--site-nav-h', `${header.offsetHeight}px`);
    set();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(set) : null;
    ro?.observe(header);
    return () => ro?.disconnect();
  }, []);

  // Phones: picking something on the garment opens its tool.
  const [stepSelFor, setStepSelFor] = useState(selectedId);
  if (stepSelFor !== selectedId) {
    setStepSelFor(selectedId);
    if (isMobile && selectedId) {
      setMTab('design');
      setMTool('edit');
    }
  }

  const shirtHex =
    colorInfo(shirtColor)?.hex ?? '#ffffff';

  const [designCanvas] =
    useState(
      createShirtCanvas
    );

  const [
    designRev,
    setDesignRev,
  ] = useState(0);

  const [backDesignCanvas] =
    useState(
      createShirtCanvas
    );

  const [
    backDesignRev,
    setBackDesignRev,
  ] = useState(0);

  const [
    printRect,
    setPrintRect,
  ] = useState(null);

  // Editor overlay = the print canvas plus padding (canvas units) out to the
  // frame's edges; the layer is shifted by the padding so design coordinates
  // stay canvas coordinates. Konva nodes are invisible hit areas in 3D, so
  // only the selection handles show in the padding.
  const overlayScale = {
    x: printRect ? printRect.width / CANVAS_WIDTH || 1 : 1,
    y: printRect ? printRect.height / CANVAS_HEIGHT || 1 : 1,
  };
  // Rounded up in steps of 128 so the Konva canvas is not resized on every
  // frame while the camera eases between views.
  const padStep = (v) => Math.max(0, Math.ceil(v / 128) * 128);
  const overlayPad = is3D && printRect && frameSize.w
    ? {
        l: padStep(printRect.left / overlayScale.x),
        t: padStep(printRect.top / overlayScale.y),
        r: padStep((frameSize.w - printRect.left - printRect.width) / overlayScale.x),
        b: padStep((frameSize.h - printRect.top - printRect.height) / overlayScale.y),
      }
    : { l: 0, t: 0, r: 0, b: 0 };

  // "Print area" button: a dashed frame round the printable area.
  const [showArea, setShowArea] =
    useState(false);

  // Clean printable rectangle per side (editor coordinates) reported by
  // the 3D viewer; artwork outside it is not printed.
  const [safeAreas, setSafeAreas] =
    useState({});

  const handlePrintArea =
    useCallback(
      (rect) => {
        setPrintRect(rect);
        if (rect?.side) {
          setSafeAreas((prev) =>
            prev[rect.side] === rect.safe ? prev : { ...prev, [rect.side]: rect.safe }
          );
        }
      },
      []
    );

  // Render each side's design into its own texture canvas.
  const frontDesign = designs.front;
  const backDesign = designs.back;

  useEffect(() => {
    let cancelled = false;

    renderShirtCanvas(
      designCanvas,
      {
        shirtColor: shirtHex,
        images: frontDesign.images.filter(
          (item) => item.visible !== false
        ),
        textObjects: frontDesign.textObjects.filter(
          (item) => item.visible !== false
        ),
      }
    ).then(() => {
      if (!cancelled) {
        setDesignRev(
          (r) => r + 1
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    frontDesign,
    shirtHex,
    designCanvas,
  ]);

  useEffect(() => {
    let cancelled = false;

    renderShirtCanvas(
      backDesignCanvas,
      {
        shirtColor: shirtHex,
        images: backDesign.images.filter(
          (item) => item.visible !== false
        ),
        textObjects: backDesign.textObjects.filter(
          (item) => item.visible !== false
        ),
      }
    ).then(() => {
      if (!cancelled) {
        setBackDesignRev(
          (r) => r + 1
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    backDesign,
    shirtHex,
    backDesignCanvas,
  ]);

  /* Undo / redo */

  // One history per product, so undo on one product never changes another.
  const [
    historyByTab,
    setHistoryByTab,
  ] = useState({});

  const {
    entries: history,
    step: historyStep,
  } = historyByTab[designKey] ?? EMPTY_HISTORY;

  const setTabHistory = (
    entries,
    step
  ) =>
    setHistoryByTab((all) => ({
      ...all,
      [designKey]: {
        entries,
        step,
      },
    }));

  // Snapshots hold BOTH sides, so undo/redo never mixes up front and back.
  const saveHistory = (
    newImages,
    newTexts
  ) => {
    const base =
      history.slice(
        0,
        historyStep + 1
      );

    const nextDesigns = {
      ...designs,
      [editSide]: {
        images: newImages,
        textObjects: newTexts,
      },
    };

    // A click without a move, Enter in an unchanged box…: no new step, or
    // undo would seem to do nothing (it would step onto an identical state).
    const current = history[historyStep]?.designs;
    if (current && historyKey(current) === historyKey(nextDesigns)) return;

    base.push({ designs: nextDesigns });

    setTabHistory(
      base,
      base.length - 1
    );
  };

  const undo = () => {
    if (
      historyStep <= 0
    )
      return;

    const step =
      history[
        historyStep - 1
      ];

    setDesigns(step.designs);

    setTabHistory(
      history,
      historyStep - 1
    );
  };

  const redo = () => {
    if (
      historyStep >=
      history.length - 1
    )
      return;

    const step =
      history[
        historyStep + 1
      ];

    setDesigns(step.designs);

    setTabHistory(
      history,
      historyStep + 1
    );
  };

  const deleteSelectedObject = () => {
    if (!selectedId) return;

    const imageExists =
      images.some(
        (item) =>
          item.id === selectedId
      );

    if (imageExists) {
      const nextImages =
        images.filter(
          (item) =>
            item.id !== selectedId
        );

      setImages(nextImages);

      saveHistory(
        nextImages,
        textObjects
      );

      setSelectedId(null);
      return;
    }

    const textExists =
      textObjects.some(
        (item) =>
          item.id === selectedId
      );

    if (textExists) {
      const nextTexts =
        textObjects.filter(
          (item) =>
            item.id !== selectedId
        );

      setTextObjects(nextTexts);

      saveHistory(
        images,
        nextTexts
      );

      setSelectedId(null);
    }
  };

  useEffect(() => {
    const handleKeyDown = (
      e
    ) => {
      const target =
        e.target;

      // Typing in a field keeps the browser's own undo, delete and caret keys.
      const isTyping =
        target instanceof
          HTMLInputElement ||
        target instanceof
          HTMLTextAreaElement ||
        target instanceof
          HTMLSelectElement ||
        target?.isContentEditable;

      if (isTyping) return;

      const key = e.key.toLowerCase();

      if (
        (e.ctrlKey ||
          e.metaKey) &&
        key === 'z' &&
        !e.shiftKey
      ) {
        e.preventDefault();
        undo();
        return;
      }

      if (
        (e.ctrlKey ||
          e.metaKey) &&
        (key === 'y' ||
          (key === 'z' && e.shiftKey))
      ) {
        e.preventDefault();
        redo();
        return;
      }

      if (
        selectedId &&
        (e.key === 'Delete' ||
          e.key === 'Backspace')
      ) {
        e.preventDefault();
        deleteSelectedObject();
        return;
      }

      // Arrow keys nudge the selected image or text (Shift = bigger step).
      const delta = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }[e.key];

      if (selectedId && delta && !is3DMode) {
        e.preventDefault();
        const step = nudgeAmount(e);
        const move = (item) => ({
          x: clampPos(item.x + delta[0] * step),
          y: clampPos(item.y + delta[1] * step),
        });
        const nudge = (list) => list.map((item) => (item.id === selectedId ? { ...item, ...move(item) } : item));
        if (images.some((item) => item.id === selectedId)) {
          const next = nudge(images);
          setImages(next);
          saveHistory(next, textObjects);
        } else if (textObjects.some((item) => item.id === selectedId)) {
          const next = nudge(textObjects);
          setTextObjects(next);
          saveHistory(images, next);
        }
      }
    };

    window.addEventListener(
      'keydown',
      handleKeyDown
    );

    return () =>
      window.removeEventListener(
        'keydown',
        handleKeyDown
      );
  }, [
    historyStep,
    history,
    selectedId,
    images,
    textObjects,
    // Shortcuts must always act on the product/side on screen.
    designKey,
    editSide,
    is3DMode,
  ]);

  // Konva measures text hit-areas with these fonts, so load them up front.
  useEffect(() => {
    if (!document.fonts) return;
    WEB_FONTS.forEach(({ family }) => {
      document.fonts
        .load(`20px "${family}"`, 'Aა')
        .catch(() => {});
    });
  }, []);

  useEffect(() => {
    const imagesToPreload = [
      manWhite,
      manBlack,
      manGrey,
      manRed,
      manBlue,
      manGreen,
    ];

    // Colour photos only speed up later colour changes: fetched once the
    // constructor has settled, so they don't compete with the 3D model.
    const timer = setTimeout(() => {
      imagesToPreload.forEach(
        (src) => {
          const img =
            new Image();

          img.src = src;
        }
      );
    }, 5000);

    return () => clearTimeout(timer);
  }, []);

  const activeCat =
    CATEGORIES.find(
      (c) =>
        c.id === activeTab
    ) ?? CATEGORIES[0];

  // Coloured t-shirt photos exist for the front; other views are tinted.
  const tshirtPhoto =
    activeTab === 'tshirt' && side !== 'back';

  const currentSrc =
    tshirtPhoto
      ? TSHIRT_IMAGES[shirtColor] ??
        TSHIRT_IMAGES.white
      : side === 'back' &&
        activeCat.back
      ? activeCat.back
      : activeCat.front;

  const activeFilter =
    is3D || tshirtPhoto
      ? 'none'
      : COLOR_FILTERS[
          shirtColor
        ] ?? 'none';

  // On back-printable products these also switch the side being edited,
  // so drop a selection that belongs to the other side.
  const showFront = () => {
    if (supportsBackPrint && editSide !== 'front') setSelectedId(null);
    setView3d('front');
    setView3dResetKey((n) => n + 1);
  };

  const showBack = () => {
    if (supportsBackPrint && editSide !== 'back') setSelectedId(null);
    setView3d('back');
    setView3dResetKey((n) => n + 1);
  };

  const toggle3DMode = () => {
  if (is3DMode) {
    // 3D Mode ითიშება -> დაბრუნდეს საწყის front პოზიციაზე
    setView3d('front');
    setView3dResetKey((n) => n + 1);
    setIs3DMode(false);
  } else {
    // 3D Mode ჩაირთოს
    setIs3DMode(true);
  }
};

  function resetForTab(id) {
    setActiveTab(id);
    setSide('front');
    setView3d('front');
    setFlipPhase('');
    setSelectedId(null);
    setPrintRect(null);
  }

  function switchTab(id) {
    resetForTab(id);
    setSubOpen(true);

    // Point the URL at a real product of this tab's category so the
    // name, price and sizes shown (and sent to the cart) match the tab.
    const category =
      CATEGORIES.find(
        (c) => c.id === id
      )?.category;

    if (
      !category ||
      product?.category === category
    )
      return;

    const target = ctorFor(category);

    navigate(
      target ? `/design/${target.id}` : '/design/start',
      { replace: true }
    );
  }

  function goToSide(
    target
  ) {
    if (
      target === side ||
      !activeCat.hasBack
    )
      return;

    setFlipPhase('out');

    const t1 =
      setTimeout(() => {
        setSide(target);
        setFlipPhase('in');

        const t2 =
          setTimeout(
            () =>
              setFlipPhase(
                ''
              ),
            200
          );

        return () =>
          clearTimeout(t2);
      }, 180);

    return () =>
      clearTimeout(t1);
  }

  // The editor opens only with the server's current products and prices, however
  // long the backend takes to wake; nothing from an earlier visit is shown.
  useEffect(() => {
    // Products cached by an earlier version of the site.
    try { localStorage.removeItem('designProducts'); } catch { /* storage off */ }
    const list = (r) => (Array.isArray(r?.data) ? r.data : []);
    Promise.all([
      api.get('/api/products').catch(() => null),
      api.get('/api/products/constructor').catch(() => null),
    ]).then(([shop, ctor]) => {
      const ctorList = list(ctor);
      const ctorIds = new Set(ctorList.map((p) => p.id));
      setCtorProducts(ctorList);
      setProducts([...ctorList, ...list(shop).filter((p) => !ctorIds.has(p.id))]);
      setLoading(false);
    });
  }, []);

  // When the URL's product changes (first load, a tab switch, or arriving
  // from the shop / navbar), remember it for its category and open the
  // matching tab. Done during render so the wrong tab never paints.
  if (
    product &&
    product.id !== syncedProductId
  ) {
    setSyncedProductId(product.id);

    const tab = CATEGORIES.find(
      (c) =>
        c.category ===
        product.category
    );

    if (
      tab &&
      tab.id !== activeTab
    ) {
      resetForTab(tab.id);
    }
  }

  // Product the current tab orders: its constructor product (set up on the
  // admin Constructor page), or null when there is none.
  const orderProduct =
    ctorFor(activeCat.category) ?? null;

  // A tab admin switched off can't stay open: move to the first one shown.
  if (!loading && !visibleTabs.some((c) => c.id === activeTab)) {
    resetForTab(visibleTabs[0].id);
  }

  // Switched off in admin when out of stock: shown, but can't be ordered.
  const outOfStock =
    orderProduct?.inStock === false;

  // Only the colours chosen for this product in admin (plain white when it
  // has none). A colour the product doesn't offer falls back to its first.
  const productColors = (orderProduct?.colors ?? [])
    .map(colorInfo)
    .filter(Boolean);
  const colorOptions = productColors.length
    ? productColors
    : NO_COLORS;
  if (!loading && orderProduct && !colorOptions.some((c) => c.key === shirtColor)) {
    setShirtColor(colorOptions[0].key);
  }

  // A product without sizes (cap, bag) is one size: no size picker.
  const oneSize =
    !!orderProduct && !orderProduct.sizes?.length;

  const sizeOptions =
    orderProduct?.sizes?.length
      ? orderProduct.sizes
      : oneSize
      ? []
      : SIZES;

  const kidsOptions = oneSize
    ? []
    : kidsSizesFor(orderProduct);
  const isKidsSize =
    kidsOptions.includes(size);

  // Fall back to the middle size when the chosen one isn't offered.
  const selectedSize = oneSize
    ? ''
    : sizeOptions.includes(size) || isKidsSize
      ? size
      : sizeOptions[
          Math.floor(
            (sizeOptions.length - 1) / 2
          )
        ];

  // Adds a text on top of the stack: the given text (as typed), else the
  // typed text when nothing is selected, otherwise a placeholder the
  // customer edits in place.
  function handleAddText(typed) {
    const text =
      (typeof typed === 'string' && typed) ||
      (!selectedText &&
        textInput.trim()) ||
      t('ტექსტი');

    const id = newId();

    const created = {
      id,
      text,
      // Rough text width: ~0.6 em per character.
      x: placeX(printRect, text.length * fontSize * 0.6, TEXT_DEFAULT_X),
      y: TEXT_DEFAULT_Y,
      fontSize,
      rotation: 0,
      fill: textColor,
      fontFamily,
      fontWeight: 'normal',
      fontStyle: 'normal',
      lineHeight: 1,
      letterSpacing: 0,
      textScaleX: 1,
      textScaleY: 1,
      visible: true,
      layerName: text,
      z: nextZ(),
    };

    created.initialDefaults =
      {
        x: created.x,
        y: created.y,
        fontSize:
          created.fontSize,
        rotation: 0,
        fill: created.fill,
      };

    const newTexts = [
      ...textObjects,
      created,
    ];

    setTextObjects(
      newTexts
    );

    saveHistory(
      images,
      newTexts
    );

    setSelectedId(id);
    setTool('text');
    setTextInput('');
    setTextDone(false);
  }

  function handleFontSizeChange(
    val
  ) {
    setFontSize(val);

    if (selectedId) {
      setTextObjects(
        (prev) =>
          prev.map((t) =>
            t.id === selectedId
              ? {
                  ...t,
                  fontSize: val,
                }
              : t
          )
      );
    }
  }

  const handlePhotoUpload = (
    e
  ) => {
    addImageFile(e.target.files[0]);
    e.target.value = '';
  };

  function addImageFile(file) {
    if (!file || !file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      addImageSrc(ev.target.result, file.name);
      rememberImage(ev.target.result, file.name);
    };
    reader.readAsDataURL(file);
  }

  // Places an image (data URL) on the side being edited, centred in the print area.
  function addImageSrc(src, name) {
    const id = String(newId());
    const z = nextZ();

    {
      const probe =
        new Image();

      probe.onload = () => {
        const {
          width,
          height,
        } = fitBox(
          probe.naturalWidth,
          probe.naturalHeight
        );

        const x =
          clampPos(
            placeX(
              printRect,
              width,
              (CANVAS_WIDTH - width) / 2
            )
          );

        const y =
          clampPos(
            (CANVAS_HEIGHT -
              height) /
              2
          );

        setImages(
          (prev) => {
            const next = [
              ...prev,
              {
                id,
                z,
                name: name,
                layerName: name,
                visible: true,
                src,
                x,
                y,
                width,
                height,
                scale: 1,
                rotation: 0,
                opacity: 1,
                initialDefaults:
                  {
                    x,
                    y,
                    scale: 1,
                    rotation: 0,
                    opacity: 1,
                  },
              },
            ];

            saveHistory(
              next,
              textObjects
            );

            return next;
          }
        );
      };

      probe.src = src;
    }

    setSelectedId(id);
    setTool('image');
  }


  const selectedText =
    textObjects.find(
      (item) =>
        item.id === selectedId
    ) || null;

  const selectedImage =
    images.find(
      (item) =>
        item.id === selectedId
    ) || null;

  // Selecting an object (on the canvas or in the layer list) also opens
  // its tool panel. In 3D mode it also leaves 3D, facing the object's side,
  // so it can be edited straight away.
  const selectObject = (id, kind) => {
    if (is3DMode) {
      setIs3DMode(false);
      setView3dResetKey((n) => n + 1);
    }
    setSelectedId(id);
    if (kind) setTool(kind);
  };

  // Double click / double tap on a text: edit it in place (InlineTextEditor).
  const [textEdit, setTextEdit] = useState(null);
  const textEditDone = useRef(false);
  const startTextEdit = (node, konvaNode) => {
    const box = textScreenBox(konvaNode);
    if (!box) return;
    textEditDone.current = false;
    setSelectedId(node.id);
    setTool('text');
    setTextEdit({ id: node.id, original: node.text, box });
  };
  const finishTextEdit = (cancel) => {
    if (!textEdit || textEditDone.current) return;
    textEditDone.current = true;
    const { id, original } = textEdit;
    setTextEdit(null);
    const next = textObjects.map((item) => (item.id === id && (cancel || !String(item.text ?? '').trim()) ? { ...item, text: original } : item));
    setTextObjects(next);
    if (!cancel && next.find((item) => item.id === id)?.text !== original) saveHistory(images, next);
  };

  // 3D mode: a tap on the printed design picks the top text / image under it
  // (on the side that was tapped) and switches to editing it.
  const handleDesignTap = ({ side: tapped, x, y }) => {
    const sideDesign = designs[tapped];
    if (!sideDesign) return;
    const hit = [...sortByStack(sideDesign.images, sideDesign.textObjects)]
      .reverse()
      .find(({ kind, node }) => node.visible !== false && containsPoint(kind, node, x, y));
    if (!hit) return;
    setView3d(supportsBackPrint && tapped === 'back' ? 'back' : 'front');
    setView3dResetKey((n) => n + 1);
    setIs3DMode(false);
    setSelectedId(hit.node.id);
    setTool(hit.kind);
  };

  // Bottom → top, the order both the editor and the print texture draw in.
  const stack = sortByStack(images, textObjects);

  const nextZ = () =>
    stack.reduce(
      (max, item) => Math.max(max, item.z),
      -1
    ) + 1;

  // record=false for live slider drags; commitHistory() on release.
  const updateText = (id, patch, record = true) => {
    const next = textObjects.map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    setTextObjects(next);
    if (record) saveHistory(images, next);
  };

  const updateImage = (id, patch, record = true) => {
    const next = images.map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    setImages(next);
    if (record) saveHistory(next, textObjects);
  };

  const commitHistory = () =>
    saveHistory(images, textObjects);

  // Enter / leaving the text box: keep the text, empty the box for a new one.
  const finishText = () => {
    if (!editingText) return;
    commitHistory();
    setTextDone(true);
    setTextInput('');
  };

  // Another text picked (on the garment or in the layers): the box edits it.
  const [textSelFor, setTextSelFor] = useState(selectedId);
  if (textSelFor !== selectedId) {
    setTextSelFor(selectedId);
    setTextDone(false);
  }

  // Swap an object with its neighbour in the stack (dir +1 = up).
  const moveLayer = (id, dir) => {
    const from = stack.findIndex(
      (item) => item.node.id === id
    );
    const to = from + dir;
    if (from < 0 || to < 0 || to >= stack.length) return;

    const order = [...stack];
    [order[from], order[to]] = [order[to], order[from]];

    const zOf = new Map(
      order.map((item, z) => [item.node, z])
    );
    const nextImages = images.map((item) => ({
      ...item,
      z: zOf.get(item),
    }));
    const nextTexts = textObjects.map((item) => ({
      ...item,
      z: zOf.get(item),
    }));

    setImages(nextImages);
    setTextObjects(nextTexts);
    saveHistory(nextImages, nextTexts);
  };

  const alignSelectedImage = (where) => {
    if (!selectedImage) return;
    const w =
      (selectedImage.width ?? UPLOAD_BOX) *
      (selectedImage.scale ?? 1);
    const x =
      where === 'l'
        ? 0
        : where === 'r'
        ? CANVAS_WIDTH - w
        : (CANVAS_WIDTH - w) / 2;
    updateImage(selectedImage.id, { x: clampPos(x) });
  };

  // Swap the selected image's file, keeping its position and transform.
  const replaceSelectedImage = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || !selectedImage) return;

    const target = selectedImage;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const src = ev.target.result;
      const probe = new Image();
      probe.onload = () => {
        const renamed =
          !target.layerName ||
          target.layerName === target.name;
        updateImage(target.id, {
          src,
          name: file.name,
          ...(renamed ? { layerName: file.name } : {}),
          ...fitBox(probe.naturalWidth, probe.naturalHeight),
        });
      };
      probe.src = src;
    };
    reader.readAsDataURL(file);
  };

  // The text box edits the selected text, or drafts the next new one.
  // The text the box edits: the selected one, unless it was just finished.
  const editingText = textDone ? null : selectedText;

  const editText = (value) => {
    if (!editingText) {
      // First character typed: the text goes onto the garment straight away.
      if (value.trim()) handleAddText(value);
      else setTextInput(value);
      return;
    }
    const keepName =
      editingText.layerName &&
      editingText.layerName !== editingText.text;
    updateText(
      editingText.id,
      {
        text: value,
        ...(keepName ? {} : { layerName: value }),
      },
      false
    );
  };

  const pickFont = (family) => {
    setFontFamily(family);
    if (selectedText) {
      updateText(selectedText.id, { fontFamily: family });
    }
  };

  // The toolbar's font button opens a list of every font (fixed-position,
  // as the toolbar scrolls sideways and would clip it).
  const [fontMenu, setFontMenu] = useState(null);
  const toggleFontMenu = (e) => {
    if (fontMenu) { setFontMenu(null); return; }
    const r = e.currentTarget.getBoundingClientRect();
    setFontMenu({ left: r.left, top: r.bottom + 6 });
  };
  useEffect(() => {
    if (!fontMenu) return undefined;
    const close = (e) => { if (!e.target?.closest?.('[data-font-menu]')) setFontMenu(null); };
    const onKey = (e) => { if (e.key === 'Escape') setFontMenu(null); };
    // The page scrolling moves the button away; the list's own scrolling doesn't.
    const onScroll = (e) => { if (!e.target?.closest?.('[data-font-menu]')) setFontMenu(null); };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [fontMenu]);
  useEffect(() => { setFontMenu(null); }, [selectedId]); // eslint-disable-line react-hooks/set-state-in-effect

  const handleDrop = (e) => {
    e.preventDefault();
    setDropActive(false);
    addImageFile(e.dataTransfer.files[0]);
  };

  const renameLayer = (
    objectType,
    id,
    layerName
  ) => {
    if (objectType === 'text') {
      setTextObjects((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                layerName,
              }
            : item
        )
      );
    } else {
      setImages((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                layerName,
              }
            : item
        )
      );
    }
  };

  const toggleLayerVisibility = (
    objectType,
    id
  ) => {
    if (objectType === 'text') {
      setTextObjects((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                visible:
                  item.visible ===
                  false,
              }
            : item
        )
      );
    } else {
      setImages((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                visible:
                  item.visible ===
                  false,
              }
            : item
        )
      );
    }

    if (selectedId === id) {
      setSelectedId(null);
    }
  };

  const deleteLayer = (
    objectType,
    id
  ) => {
    if (objectType === 'text') {
      const nextTexts =
        textObjects.filter(
          (item) =>
            item.id !== id
        );

      setTextObjects(nextTexts);

      saveHistory(
        images,
        nextTexts
      );
    } else {
      const nextImages =
        images.filter(
          (item) =>
            item.id !== id
        );

      setImages(nextImages);

      saveHistory(
        nextImages,
        textObjects
      );
    }

    if (selectedId === id) {
      setSelectedId(null);
    }
  };

  /* ── Work in progress kept in the browser ───────────────── */

  // Restores the last unfinished design (all products) once on opening,
  // unless a saved design is being opened from the account (?design=).
  // Product tab, side, size and quantity follow once products are loaded.
  const draftReady = useRef(false);
  const pendingDraft = useRef(null);
  const [draftLoaded, setDraftLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      const draft = designParam ? null : await loadDraft();
      if (!live) return;
      const tabs = draft?.designsByTab && typeof draft.designsByTab === 'object' ? draft.designsByTab : null;
      if (tabs && Object.keys(tabs).length) {
        // Anything the customer did meanwhile wins over the stored copy.
        setDesignsByTab((all) => ({ ...tabs, ...all }));
        setHistoryByTab((all) => ({
          ...Object.fromEntries(Object.entries(tabs).map(([tab, d]) => [tab, { entries: [{ designs: d }], step: 0 }])),
          ...all,
        }));
        if (draft.shirtColor) setShirtColor(draft.shirtColor);
        pendingDraft.current = draft;
      }
      draftReady.current = true;
      setDraftLoaded(true);
    })();
    return () => { live = false; };
    // Runs once, on opening the constructor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Arriving from the home rack (/design/start?tab=…&hex=…): that product's
  // tab with its classic model (or &model=…), front side, in the nearest of its colours.
  // Applied after the draft is restored, so the pick wins over the draft.
  const rackPick = useRef(null);
  useEffect(() => {
    if (!draftLoaded || loading) return;
    const draft = pendingDraft.current;
    pendingDraft.current = null;
    const pickTab = searchParams.get('tab');
    const pickCat = CATEGORIES.find((c) => c.id === pickTab);
    if (pickCat) {
      rackPick.current = { tab: pickTab, hex: searchParams.get('hex') };
      // Also moves the URL to the tab's product, which drops the query.
      // A one-off hand-over from the link, once everything has loaded.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      switchTab(pickTab);
      const pickModel = pickCat.models?.find((m) => m.id === searchParams.get('model')) ?? pickCat.models?.[0];
      setModelChoice({ ...(draft?.modelChoice && typeof draft.modelChoice === 'object' ? draft.modelChoice : {}), ...(pickModel ? { [pickTab]: pickModel.id } : {}) });
    }
    // A favourite being opened (?fav=) sets its own tab, model and colour.
    if (!draft || pickCat || searchParams.get('fav')) return;
    // A plain "open the constructor" link (/design/start) resumes the
    // product the customer was on; a specific product link keeps its own.
    const tab = CATEGORIES.some((c) => c.id === draft.activeTab) ? draft.activeTab : null;
    const resumeTab = productId === 'start' && tab;
    if (resumeTab && tab !== activeTab) switchTab(tab);
    if (resumeTab || tab === activeTab) {
      const cat = CATEGORIES.find((c) => c.id === tab);
      if (draft.side === 'back' && cat?.hasBack) setSide('back');
      if (draft.size) setSize(draft.size);
      if (draft.quantity > 0) setQuantity(draft.quantity);
    }
    if (draft.modelChoice && typeof draft.modelChoice === 'object') setModelChoice(draft.modelChoice);
    // Runs once the draft and the products are both loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftLoaded, loading]);
  useEffect(() => {
    const want = rackPick.current;
    if (!want || loading || activeTab !== want.tab) return;
    rackPick.current = null;
    const near = nearestColor(want.hex, colorOptions);
    if (near) setShirtColor(near.key);
  }, [loading, activeTab, colorOptions]);

  // Opens a design hearted earlier (?fav=<id>, from the favourites page):
  // its product, model, colour and both sides, after the draft is restored.
  const favParam = searchParams.get('fav');
  const openedFav = useRef(null);
  useEffect(() => {
    if (!favParam || !draftLoaded || loading || openedFav.current === favParam) return;
    openedFav.current = favParam;
    (async () => {
      await useFavDesignStore.getState().load();
      const fav = useFavDesignStore.getState().items.find((d) => d.id === favParam);
      if (!fav || !CATEGORIES.some((c) => c.id === fav.tab)) {
        toast(t('დიზაინი ვერ მოიძებნა'));
        return;
      }
      setDesignsByTab((all) => ({ ...all, [fav.tab]: fav.designs }));
      setHistoryByTab((all) => ({ ...all, [fav.tab]: { entries: [{ designs: fav.designs }], step: 0 } }));
      if (fav.model) setModelChoice((all) => ({ ...all, [fav.tab]: fav.model }));
      if (fav.color) setShirtColor(fav.color);
      setSelectedId(null);
      // Always: activeTab here is from before the draft was restored.
      switchTab(fav.tab);
    })();
    // Once per link, when the draft and the products are in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favParam, draftLoaded, loading]);

  // Saves the work in progress shortly after each change.
  useEffect(() => {
    if (!draftReady.current) return undefined;
    const timer = setTimeout(
      () => saveDraft({ designsByTab, shirtColor, activeTab, side, size, quantity, modelChoice }),
      600,
    );
    return () => clearTimeout(timer);
  }, [designsByTab, shirtColor, activeTab, side, size, quantity, modelChoice]);

  // Support contacts, for the "other colour?" button in the colour panel.
  const [hasChat, setHasChat] = useState(false);
  useEffect(() => {
    api.get('/api/settings')
      .then((r) => {
        setHasChat(chatChannels(r.data).length > 0);
        setModelNames(r.data?.modelLabels || {});
      })
      .catch(() => setModelNames({}));
  }, []);

  /* ── Account: saved designs and image library ─────────── */

  const tabLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label ?? t('დიზაინი');
  const defaultDesignName = (id) => `${t(tabLabel(id))} — ${new Date().toLocaleDateString(locale)}`;

  // Opens a saved design from the account (?design=<id>).
  useEffect(() => {
    if (!designParam || !user || loadedDesignRef.current === designParam) return;
    loadedDesignRef.current = designParam;
    (async () => {
      try {
        const { data } = await api.get(`/api/me/designs/${designParam}`);
        const stamp = Date.now();
        const side = async (part, key) => ({
          images: await Promise.all((part?.images ?? []).map(async (img, i) => ({
            ...img, id: `${key}${stamp}-${i}`, src: await toDataUrl(img.src),
          }))),
          textObjects: (part?.texts ?? []).map((t, i) => ({ ...t, id: `${key}t${stamp}-${i}` })),
        });
        const loaded = { front: await side(data.data?.front, 'f'), back: await side(data.data?.back, 'b') };
        setDesignsByTab((all) => ({ ...all, [data.tab]: loaded }));
        setHistoryByTab((all) => ({ ...all, [data.tab]: { entries: [{ designs: loaded }], step: 0 } }));
        if (data.color) setShirtColor(data.color);
        setSavedDesign({ id: data.id, name: data.name, tab: data.tab });
        setSelectedId(null);
        toast(t('„{name}“ გაიხსნა', { name: data.name }));
      } catch (err) {
        toast(getErrorMessage(err, t('დიზაინი ვერ ჩაიტვირთა')));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [designParam, user]);

  // Back from the login page: restore the design and ask for a name.
  useEffect(() => {
    if (!product || !user) return;
    let pending = null;
    try {
      pending = JSON.parse(sessionStorage.getItem(PENDING_DESIGN_KEY) || 'null');
    } catch {
      return;
    }
    if (!pending?.design || pending.productId !== product.id) return;
    Promise.resolve().then(() => {
      try { sessionStorage.removeItem(PENDING_DESIGN_KEY); } catch { /* ignore */ }
      setDesignsByTab((all) => ({ ...all, [pending.tab]: pending.design }));
      setHistoryByTab((all) => ({ ...all, [pending.tab]: { entries: [{ designs: pending.design }], step: 0 } }));
      if (pending.color) setShirtColor(pending.color);
      setSaveError('');
      setSaveDialog({ name: defaultDesignName(pending.tab), update: false });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id, user?.id]);

  // The image library loads the first time the image panel opens.
  useEffect(() => {
    if (tool !== 'image' || !user || myMedia !== null) return;
    api.get('/api/me/media').then((r) => setMyMedia(r.data)).catch(() => setMyMedia([]));
  }, [tool, user, myMedia]);

  // Uploads also go to the signed-in customer's library (deduplicated server-side).
  function rememberImage(src, name) {
    if (!user) return;
    api.post('/api/me/media', { dataUrl: src, name })
      .then((r) => setMyMedia((list) => (list ? [r.data, ...list.filter((m) => m.id !== r.data.id)] : list)))
      .catch(() => {});
  }

  function addLibraryImage(media) {
    toDataUrl(media.url)
      .then((src) => addImageSrc(src, media.name))
      .catch(() => toast(t('სურათი ვერ ჩაიტვირთა')));
  }

  function openSave() {
    const hasBack = supportsBackPrint && (backDesign.images.length > 0 || backDesign.textObjects.length > 0);
    if (!frontDesign.images.length && !frontDesign.textObjects.length && !hasBack) {
      toast(t('ჯერ დაამატე სურათი ან ტექსტი'));
      return;
    }
    if (!user) {
      try {
        sessionStorage.setItem(PENDING_DESIGN_KEY, JSON.stringify({
          productId: product?.id, tab: activeTab, color: shirtColor, design: designs,
        }));
      } catch {
        toast(t('დიზაინის შესანახად ჯერ შედი ანგარიშზე'));
        return;
      }
      toast(t('დიზაინის შესანახად შედი ანგარიშზე'));
      navigate('/login', { state: { from: location } });
      return;
    }
    const current = savedDesign?.tab === activeTab ? savedDesign : null;
    setSaveError('');
    setSaveDialog({ name: current?.name ?? defaultDesignName(activeTab), update: !!current });
  }

  async function submitSave(asNew) {
    const name = saveDialog?.name.trim();
    if (!name) {
      setSaveError(t('დაარქვი სახელი'));
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const withBack = supportsBackPrint && (backDesign.images.length > 0 || backDesign.textObjects.length > 0);
      const { previewUrl } = await capturePreviews(false);
      const payload = {
        name,
        tab: activeTab,
        productId: orderProduct?.id ?? product?.id,
        category: activeCat.category,
        color: shirtColor,
        data: {
          front: { images: frontDesign.images, texts: frontDesign.textObjects },
          back: withBack
            ? { images: backDesign.images, texts: backDesign.textObjects }
            : { images: [], texts: [] },
        },
        ...(previewUrl ? { preview: previewUrl } : {}),
      };
      const current = !asNew && savedDesign?.tab === activeTab ? savedDesign : null;
      const { data } = current
        ? await api.put(`/api/me/designs/${current.id}`, payload)
        : await api.post('/api/me/designs', payload);
      loadedDesignRef.current = data.id;
      setSavedDesign({ id: data.id, name: data.name, tab: activeTab });
      setSearchParams({ design: data.id }, { replace: true });
      setSaveDialog(null);
      setMyMedia(null); // its images are now in the library
      toast(current ? t('დიზაინი განახლდა') : t('დიზაინი შენახულია — ანგარიში → დიზაინები'));
    } catch (err) {
      setSaveError(getErrorMessage(err, t('შენახვა ვერ მოხერხდა')));
    } finally {
      setSaving(false);
    }
  }

  // Snapshots of the current design (front, and back when it has one) as JPEG data URLs.
  async function capturePreviews(hasBackDesign) {
    let previewUrl = '';
    let backPreviewUrl = '';

    // Frames the current 3D view into a 600x750 JPEG (sharp enough for the print team).
    const snapshot3D = (glCanvas) => {
      const off =
        document.createElement(
          'canvas'
        );

      off.width = 600;
      off.height = 750;

      const ctx =
        off.getContext(
          '2d'
        );

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 600, 750);

      // Crop to the garment (the 3D canvas is transparent around it), so
      // the mockup shows the placement large instead of a small product.
      let src = { x: 0, y: 0, w: glCanvas.width, h: glCanvas.height };
      try {
        const probe = document.createElement('canvas');
        probe.width = glCanvas.width;
        probe.height = glCanvas.height;
        const pctx = probe.getContext('2d');
        pctx.drawImage(glCanvas, 0, 0);
        const data = pctx.getImageData(0, 0, probe.width, probe.height).data;
        let minX = probe.width, minY = probe.height, maxX = -1, maxY = -1;
        for (let y = 0; y < probe.height; y += 2) {
          for (let x = 0; x < probe.width; x += 2) {
            if (data[(y * probe.width + x) * 4 + 3] > 10) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        const fullyOpaque = minX === 0 && minY === 0 && maxX >= probe.width - 2 && maxY >= probe.height - 2;
        if (maxX > minX && maxY > minY && !fullyOpaque) {
          const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.06);
          src = {
            x: Math.max(0, minX - pad),
            y: Math.max(0, minY - pad),
            w: Math.min(probe.width, maxX + pad) - Math.max(0, minX - pad),
            h: Math.min(probe.height, maxY + pad) - Math.max(0, minY - pad),
          };
        }
      } catch {
        // Keep the full frame.
      }

      const fit = Math.min(
        600 / src.w,
        750 / src.h
      );
      const w = src.w * fit;
      const h = src.h * fit;

      ctx.drawImage(
        glCanvas,
        src.x,
        src.y,
        src.w,
        src.h,
        (600 - w) / 2,
        (750 - h) / 2,
        w,
        h
      );

      return off.toDataURL(
        'image/jpeg',
        0.8
      );
    };

    try {
      setSelectedId(null);

      await new Promise(
        (r) =>
          setTimeout(r, 30)
      );

      const glCanvas = is3D
        ? viewerRef.current?.querySelector('canvas')
        : null;

      if (glCanvas && snapshotRef.current) {
        // Drawn out of sight: the view the customer has doesn't move.
        if (hasBackDesign) backPreviewUrl = snapshotRef.current('back', snapshot3D);
        previewUrl = snapshotRef.current('front', snapshot3D);
      } else if (glCanvas) {
        // On 3D garments the artwork lives on the print textures and
        // the Konva nodes are invisible hit-areas, so snapshot the 3D view.
        // Turn the camera first (the damped return takes ~1s).
        if (hasBackDesign) {
          showBack();
          await new Promise(
            (r) =>
              setTimeout(r, CAMERA_SETTLE_MS)
          );
          backPreviewUrl =
            snapshot3D(glCanvas);
        }

        showFront();
        await new Promise(
          (r) =>
            setTimeout(r, CAMERA_SETTLE_MS)
        );

        previewUrl =
          snapshot3D(glCanvas);
      } else if (
        stageRef.current
      ) {
        const off =
          document.createElement(
            'canvas'
          );

        off.width = 400;
        off.height = 500;

        const ctx =
          off.getContext(
            '2d'
          );

        const img =
          new Image();

        img.src =
          currentSrc;

        await new Promise(
          (r) => {
            img.onload = r;
            img.onerror =
              r;
          }
        );

        ctx.drawImage(
          img,
          0,
          0,
          400,
          500
        );

        const stageImg =
          new Image();

        stageImg.src =
          stageRef.current.toDataURL(
            {
              pixelRatio: 1,
            }
          );

        await new Promise(
          (r) => {
            stageImg.onload =
              r;
            stageImg.onerror =
              r;
          }
        );

        ctx.drawImage(
          stageImg,
          0,
          0
        );

        previewUrl =
          off.toDataURL(
            'image/jpeg',
            0.8
          );
      }
    } catch {
      previewUrl = '';
    }

    return { previewUrl, backPreviewUrl };
  }

  // The heart keeps the model as it is now (design on both sides, model,
  // colour, a picture of it) for the favourites page, which reopens it here;
  // the picture flies into the navbar heart. A second click takes it out.
  // An older plain product favourite is simply removed.
  async function onHeart() {
    if (!favDesign && !hasDesignNow && isFav) {
      toggleFav(orderProduct.id);
      return;
    }
    if (favDesign) {
      removeFavDesign(favDesign.id);
      toast(t('რჩეულებიდან ამოიღე'));
      return;
    }
    const key = favDesignKey;
    const snapshot = { tab: activeTab, model: modelType, color: shirtColor, designs };
    // The animation starts at once, from what the viewer shows now; the
    // stored picture is made meanwhile.
    flyToWishlist(viewerRef.current, viewerSnapshot(viewerRef.current));
    setHearting(true);
    try {
      // Design on the back only: the picture shows the back.
      const backOnly = frontCount === 0 && backCount > 0;
      const { previewUrl, backPreviewUrl } = await capturePreviews(backOnly);
      const preview = await shrinkPreview(backOnly && backPreviewUrl ? backPreviewUrl : previewUrl);
      addFavDesign({
        id: `fd${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        key,
        ...snapshot,
        category: activeCat.category,
        productId: orderProduct?.id ?? product?.id ?? null,
        preview,
        createdAt: Date.now(),
      });
      toast(t(hasDesignNow ? 'დიზაინი რჩეულებშია' : 'რჩეულებშია'));
    } finally {
      setHearting(false);
    }
  }

  async function handleAddToCart() {
    if (!orderProduct) return;

    const hasBackDesign =
      supportsBackPrint &&
      (backDesign.images.length > 0 ||
        backDesign.textObjects.length > 0);

    const canvasJson =
      JSON.stringify({
        // Top-level images/texts are the FRONT design (unchanged format).
        images: frontDesign.images,
        texts:
          frontDesign.textObjects,
        ...(hasBackDesign
          ? {
              back: {
                images: backDesign.images,
                texts: backDesign.textObjects,
              },
            }
          : {}),
        garment: activeTab,
        ...(modelType ? { model: modelType } : {}),
        garmentColor: shirtHex,
        printArea: {
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
        },
        ...(is3D && (safeAreas.front || safeAreas.back)
          ? { printSafe: { front: safeAreas.front ?? null, back: safeAreas.back ?? null } }
          : {}),
      });

    const { previewUrl, backPreviewUrl } =
      await capturePreviews(hasBackDesign);

    addItem({
      productId:
        orderProduct.id,

      // The customer's own design: name the item by its type, not by the
      // catalogue design it was started from.
      productName:
        modelLabel ? `${activeCat.label} ${modelLabel}` : activeCat.label,

      basePrice:
        priceOf(orderProduct),

      size: selectedSize,
      quantity,
      shirtColor,
      canvasJson,
      previewUrl,
      ...(backPreviewUrl
        ? { backPreviewUrl }
        : {}),
    });

    setCartAdded(true);

    setTimeout(
      () =>
        setCartAdded(
          false
        ),
      2200
    );

    navigate('/cart');
  }

  if (loading)
    return (
      <div
        className={
          s.loadingPage
        }
      >
        {t('იტვირთება...')}
      </div>
    );

  // No matching product (e.g. none added yet): the editor still opens on
  // the T-shirt tab; ordering stays off until admin adds products.

  const flipCls =
    flipPhase === 'out'
      ? s.flipOut
      : flipPhase ===
        'in'
      ? s.flipIn
      : '';

  const shirtColorInfo =
    colorInfo(shirtColor) ?? colorOptions[0];

  // Lowest active price per category, for the product cards.
  const fromPrice = (category) => {
    const p = ctorFor(category);
    return p && priceOf(p) > 0 ? priceOf(p) : null;
  };

  const visibleCount = (side) =>
    designs[side].images.filter((i) => i.visible !== false).length +
    designs[side].textObjects.filter((t) => t.visible !== false).length;

  const frontCount = visibleCount('front');
  const backCount = supportsBackPrint ? visibleCount('back') : 0;
  // Both sides printed: TWO_SIDED_FEE more per item (also charged by the server).
  const twoSided = frontCount > 0 && backCount > 0;
  const unitPrice = orderProduct
    ? priceOf(orderProduct) + (twoSided ? TWO_SIDED_FEE : 0)
    : null;

  const designLabel =
    frontCount + backCount === 0
      ? t('ცარიელი')
      : `${t('{count} ელემენტი', { count: frontCount + backCount })} · ${[
          frontCount && t('წინა'),
          backCount && t('უკანა'),
        ]
          .filter(Boolean)
          .join(' + ')}`;

  // Editing is paused while the customer orbits the 3D model.
  const canEdit = !is3DMode;
  const backIsEmpty =
    is3D &&
    supportsBackPrint &&
    editSide === 'back' &&
    designs.back.images.length + designs.back.textObjects.length === 0;

  const layerList = [...stack].reverse();

  const canUndo = historyStep > 0;
  const canRedo = historyStep < history.length - 1;

  /* ── Shared pieces of both layouts ─────────────────────── */

  const hasBackView = is3D ? supportsBackPrint : !!activeCat.hasBack;
  // Which preview is showing: front, back or the free-turning 3D model.
  const activeView = is3D ? (is3DMode ? '3d' : view3d) : side;
  const showView = (v) => {
    // 3D is a switch: a second press turns it off and the model goes back
    // to its front.
    if (v === '3d') {
      toggle3DMode();
      return;
    }
    if (is3D) {
      if (is3DMode) setIs3DMode(false);
      if (v === 'back') showBack();
      else showFront();
    } else {
      goToSide(v);
    }
  };
  const viewOptions = [
    ['front', t(GEO.front)],
    ...(hasBackView ? [['back', t(GEO.back)]] : []),
    ...(is3D ? [['3d', '3D']] : []),
  ];
  const sideLabel = editSide === 'back' ? t(GEO.back) : t(GEO.front);
  const totalText = unitPrice !== null ? formatPrice(unitPrice * quantity) : '—';
  const canOrder = !!orderProduct && !outOfStock;
  const isFav = !!orderProduct && favIds.includes(orderProduct.id);
  // With a design on it the heart keeps the designed model (see onHeart).
  const hasDesignNow = [frontDesign, ...(supportsBackPrint ? [backDesign] : [])].some((d) => d.images.length > 0 || d.textObjects.length > 0);
  const favDesignKey = historyKey({ tab: activeTab, model: modelType, color: shirtColor, designs });
  const favDesign = favDesigns.find((d) => d.key === favDesignKey) ?? null;
  // Filled at once while the picture is being made.
  const heartOn = !!favDesign || hearting || (!hasDesignNow && isFav);
  const sizeText = oneSize ? t('ერთი ზომა') : selectedSize;
  const textValue = editingText ? editingText.text : textInput;
  const fontSizeNow = Math.round(selectedText?.fontSize ?? fontSize);

  const changeFontSize = (delta) => {
    const next = clampFont(fontSizeNow + delta);
    if (selectedText) updateText(selectedText.id, { fontSize: next });
    else handleFontSizeChange(next);
  };

  const stepper = (value, onMinus, onPlus, label) => (
    <div className={s.stepper}>
      <button type="button" aria-label={`${label} −`} onClick={onMinus}>{MORE_ICONS.minus}</button>
      <span>{value}</span>
      <button type="button" aria-label={`${label} +`} onClick={onPlus}>{MORE_ICONS.plus}</button>
    </div>
  );

  const productIcon = (c, size = 24) => <ProductIcon id={c.id} size={size} />;

  const priceLabel = (c) => {
    const from = c.category ? fromPrice(c.category) : null;
    if (ctorFor(c.category)?.inStock === false) return t('მარაგში არ არის');
    return from !== null ? t('{price}-დან', { price: `${from} ₾` }) : t('მალე');
  };

  // Sub-models (e.g. t-shirt: classic / GILDAN) drop down under the active
  // product's tile; tapping that tile again folds them.
  const pickModel = (id) => {
    setModelChoice((prev) => ({ ...prev, [activeTab]: id }));
    setSelectedId(null);
    setPrintRect(null);
  };
  const subModels = tabModels && tabModels.length > 1 && modelNames && subOpen && (
    <div className={s.subModels} role="group" aria-label={t('მოდელი')}>
      {tabModels.map((m) => (
        <button
          key={m.id}
          type="button"
          aria-pressed={modelType === m.id}
          className={`${s.subModel} ${modelType === m.id ? s.subModelOn : ''}`}
          onClick={() => pickModel(m.id)}
        >
          <span className={s.subModelDot} />
          {modelText(m)}
        </button>
      ))}
    </div>
  );

  const productPicker = (
    <div className={s.productGrid}>
      {visibleTabs.map((c) => {
        const active = activeTab === c.id;
        const hasModels = (c.models?.length ?? 0) > 1;
        return (
          <Fragment key={c.id}>
            <button
              type="button"
              className={`${s.productTile} ${active ? s.productTileActive : ''}`}
              aria-pressed={active}
              aria-expanded={hasModels && active ? subOpen : undefined}
              onClick={() => (active && hasModels ? setSubOpen((v) => !v) : switchTab(c.id))}
            >
              <span className={s.productTileIcon}>{productIcon(c)}</span>
              <span className={s.productTileText}>
                <span className={s.productTileName}>{t(c.label)}</span>
                <span className={s.productTilePrice}>{priceLabel(c)}</span>
              </span>
              {hasModels && (
                <span className={`${s.productTileChev} ${active && subOpen ? s.productTileChevOpen : ''}`} aria-hidden="true">
                  {MORE_ICONS.chevronDown}
                </span>
              )}
            </button>
            {active && subModels}
          </Fragment>
        );
      })}
    </div>
  );

  const colorPicker = (
    <div className={s.block}>
      <div className={s.blockHead}>
        <b>{t('ფერი')}</b>
        <span>{t(shirtColorInfo.name)}</span>
      </div>
      <div className={s.swatches}>
        {colorOptions.map((c) => (
          <button
            key={c.key}
            type="button"
            title={t(c.name)}
            aria-label={t(c.name)}
            aria-pressed={shirtColor === c.key}
            className={`${s.swatch} ${shirtColor === c.key ? s.swatchActive : ''}`}
            style={{ background: c.hex }}
            onClick={() => setShirtColor(c.key)}
          />
        ))}
      </div>
      {hasChat && (
        <button
          type="button"
          className={s.otherColor}
          onClick={(e) => { e.stopPropagation(); openChat(t('სხვა ფერი გინდა? მოგვწერე')); }}
        >
          {t('სასურველი ფერი ვერ იპოვე? მოგვწერე')}
        </button>
      )}
    </div>
  );

  // Adults' / children's sizes: a switch above the size grid. Children's
  // sizes show the age under the size; switching moves the chosen size to
  // the same letter on the other list (M ↔ M (8–9 წ.)).
  const kidsLetter = (sz) => String(sz).replace(/\s*\(.*\)\s*$/, '');
  const kidsAge = (sz) => String(sz).match(/\(([^)]*)\)/)?.[1] ?? '';
  const showKids = isKidsSize;
  const switchSizeList = (kids) => {
    if (kids === showKids) return;
    const letter = kidsLetter(selectedSize);
    if (kids) {
      setSize(kidsOptions.find((k) => kidsLetter(k) === letter) ?? kidsOptions[0]);
    } else {
      setSize(sizeOptions.includes(letter) ? letter : sizeOptions[Math.floor((sizeOptions.length - 1) / 2)]);
    }
  };
  const gridSizes = showKids ? kidsOptions : sizeOptions;

  const sizePicker = orderProduct && sizeOptions.length > 0 && (
    <div className={s.block}>
      <div className={`${s.blockHead} ${s.blockHeadRow}`}>
        <span><b>{t(GEO.size)}</b> <span>{showKids ? `${kidsLetter(selectedSize)} · ${kidsAge(selectedSize)}` : selectedSize}</span></span>
        {kidsOptions.length > 0 && (
          <div className={s.sizeSwitch} role="group" aria-label={t('ზომები')}>
            <button type="button" aria-pressed={!showKids} className={!showKids ? s.sizeSwitchOn : ''} onClick={() => switchSizeList(false)}>
              {t('დიდები')}
            </button>
            <button type="button" aria-pressed={showKids} className={showKids ? s.sizeSwitchOn : ''} onClick={() => switchSizeList(true)}>
              {t('ბავშვები')}
            </button>
          </div>
        )}
      </div>
      {(gridSizes.length > 1 || showKids) && (
        <div className={s.sizeGrid}>
          {gridSizes.map((sz) => (
            <button
              key={sz}
              type="button"
              aria-pressed={selectedSize === sz}
              className={`${s.sizeBtn} ${showKids ? s.sizeBtnKids : ''} ${selectedSize === sz ? s.sizeBtnActive : ''}`}
              onClick={() => setSize(sz)}
            >
              {showKids ? (
                <>
                  <span>{kidsLetter(sz)}</span>
                  <small>{kidsAge(sz)}</small>
                </>
              ) : sz}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const qtyStepper = stepper(
    quantity,
    () => setQuantity((q) => Math.max(1, q - 1)),
    () => setQuantity((q) => q + 1),
    t(GEO.qty)
  );

  const toolSwitch = (
    <div className={isMobile ? s.segmented : s.toolToggles}>
      {[
        ['text', t('ტექსტი'), ICONS.text],
        ['image', t('სურათი'), ICONS.image],
      ].map(([id, label, icon]) => {
        const on = tool === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            className={on ? s.toolOn : ''}
            onClick={() => setTool(on && !isMobile ? 'none' : id)}
          >
            {icon}
            {label}
          </button>
        );
      })}
    </div>
  );

  const textTool = (
    <div className={s.toolBox}>
      <div className={s.toolHead}>
        <b>{editingText ? t('ტექსტის რედაქტირება') : t('ახალი ტექსტი')}</b>
        {editingText && (
          <button
            type="button"
            className={s.linkCoral}
            onClick={() => {
              finishText();
              setSelectedId(null);
            }}
          >
            {MORE_ICONS.plus}
            {t('ახალი ტექსტი')}
          </button>
        )}
      </div>
      <textarea
        className={s.textInput}
        rows={2}
        placeholder={t('ჩაწერე ტექსტი…')}
        value={textValue}
        onChange={(e) => editText(e.target.value)}
        onKeyDown={(e) => {
          // Enter finishes this text (Shift+Enter: a new line).
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            finishText();
          }
        }}
        onBlur={finishText}
      />
      <div className={s.field}>
        <span className={s.fieldLabel}>{t('შრიფტი')}</span>
        <div className={s.fontGrid}>
          {WEB_FONTS.map((f) => {
            const active = (selectedText?.fontFamily ?? fontFamily) === f.family;
            return (
              <button
                key={f.family}
                type="button"
                aria-pressed={active}
                title={f.label}
                className={`${s.fontCard} ${active ? s.fontCardActive : ''}`}
                style={{ fontFamily: `'${f.family}'` }}
                onClick={() => pickFont(f.family)}
              >
                ქართ Aa
              </button>
            );
          })}
        </div>
        <select
          className={s.select}
          aria-label={t('სხვა შრიფტები')}
          value={FONT_FAMILIES.includes(selectedText?.fontFamily ?? fontFamily) ? selectedText?.fontFamily ?? fontFamily : ''}
          onChange={(e) => e.target.value && pickFont(e.target.value)}
        >
          <option value="">{t('სხვა შრიფტები…')}</option>
          {FONT_FAMILIES.map((family) => (
            <option key={family} value={family}>{family}</option>
          ))}
        </select>
      </div>
      <div className={s.controlsRow}>
        <div className={s.field}>
          <span className={s.fieldLabel}>{t('ზომა')}</span>
          {stepper(fontSizeNow, () => changeFontSize(-2), () => changeFontSize(2), t('ზომა'))}
        </div>
        {selectedText && (
          <>
            <div className={s.field}>
              <span className={s.fieldLabel}>{t('ინტერვალი')}</span>
              {stepper(
                selectedText.letterSpacing ?? 0,
                () => updateText(selectedText.id, { letterSpacing: Math.max(0, (selectedText.letterSpacing ?? 0) - 1) }),
                () => updateText(selectedText.id, { letterSpacing: Math.min(20, (selectedText.letterSpacing ?? 0) + 1) }),
                t('ინტერვალი')
              )}
            </div>
            <div className={s.field}>
              <span className={s.fieldLabel}>{t('როტაცია')}</span>
              <button
                type="button"
                className={s.rotateBtn}
                title={t('90°-ით მობრუნება')}
                onClick={() => updateText(selectedText.id, turnedAboutCenter('text', selectedText, nextRightAngle(selectedText.rotation)))}
              >
                {ICONS.rotate}
                {selectedText.rotation ?? 0}°
              </button>
            </div>
          </>
        )}
      </div>
      <div className={s.field}>
        <span className={s.fieldLabel}>{t('ფერი')}</span>
        <div className={s.textColors}>
          {TEXT_COLORS.map((c) => {
            const active = (selectedText?.fill ?? textColor) === c;
            return (
              <button
                key={c}
                type="button"
                aria-label={c}
                aria-pressed={active}
                className={`${s.swatch} ${s.swatchSm} ${active ? s.swatchActive : ''}`}
                style={{ background: c }}
                onClick={() => {
                  setTextColor(c);
                  if (selectedText) updateText(selectedText.id, { fill: c });
                }}
              />
            );
          })}
        </div>
      </div>
      {selectedText && (
        <div className={s.inlineActions}>
          <button
            type="button"
            className={`${s.miniBtn} ${selectedText.fontWeight === 'bold' ? s.miniBtnOn : ''}`}
            aria-pressed={selectedText.fontWeight === 'bold'}
            style={{ fontWeight: 800 }}
            onClick={() => updateText(selectedText.id, { fontWeight: selectedText.fontWeight === 'bold' ? 'normal' : 'bold' })}
          >
            B
          </button>
          <button
            type="button"
            className={`${s.miniBtn} ${selectedText.fontStyle === 'italic' ? s.miniBtnOn : ''}`}
            aria-pressed={selectedText.fontStyle === 'italic'}
            style={{ fontStyle: 'italic', fontFamily: 'Georgia, serif' }}
            onClick={() => updateText(selectedText.id, { fontStyle: selectedText.fontStyle === 'italic' ? 'normal' : 'italic' })}
          >
            I
          </button>
          <button
            type="button"
            className={s.linkMuted}
            onClick={() =>
              updateText(selectedText.id, {
                fontFamily: DEFAULT_FONT,
                fontWeight: 'normal',
                fontStyle: 'normal',
                fontSize: 28,
                lineHeight: 1,
                letterSpacing: 0,
                textScaleX: 1,
                textScaleY: 1,
                rotation: 0,
                fill: '#1a1a1a',
              })
            }
          >
            {t('პარამეტრების დარესეტება')}
          </button>
          <button type="button" className={`${s.miniBtn} ${s.miniDanger}`} aria-label={t('წაშლა')} title={t('წაშლა')} onClick={deleteSelectedObject}>
            {ICONS.trash}
          </button>
        </div>
      )}
      {!editingText && (
        <button type="button" className={s.addBtn} onClick={() => handleAddText()}>
          {MORE_ICONS.plus}
          {t('ტექსტის დამატება')} · {sideLabel}
        </button>
      )}
    </div>
  );

  const imageTool = (
    <div className={s.toolBox}>
      <button
        type="button"
        className={`${s.dropzone} ${dropActive ? s.dropzoneActive : ''}`}
        onClick={() => uploadInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDropActive(true);
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={handleDrop}
      >
        <span className={s.dropIcon}>{ICONS.upload}</span>
        <b>{t('ატვირთე სურათი')}</b>
        <span>PNG, JPG, WEBP, GIF</span>
      </button>

      {user ? (
        <div className={s.library}>
          <div className={s.toolHead}>
            <b>{t('შენი სურათები')}</b>
            <span className={s.muted}>
              {t('დააჭირე, რომ დაამატო')} · {sideLabel}
            </span>
          </div>
          {myMedia === null ? (
            <div className={s.hint}>{t('იტვირთება…')}</div>
          ) : myMedia.length === 0 ? (
            <div className={s.hint}>{t('ატვირთული სურათები აქ შეინახება — სხვა დიზაინშიც ერთი დაჭერით გამოიყენებ.')}</div>
          ) : (
            <div className={s.libraryGrid}>
              {myMedia.slice(0, 30).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={s.libraryItem}
                  onClick={() => addLibraryImage(m)}
                  title={`${t('დამატება:')} ${m.name}`}
                >
                  <img src={`${API_URL}${m.url}`} alt={m.name} loading="lazy" />
                </button>
              ))}
            </div>
          )}
          <Link to="/account?tab=media" className={s.linkMuted}>{t('მართვა')}</Link>
        </div>
      ) : (
        <div className={s.hint}>
          <Link to="/login" state={{ from: location }} className={s.linkCoral}>{t('შედი ანგარიშზე')}</Link> — {t('ატვირთული სურათები შეინახება და სხვა დიზაინშიც გამოიყენებ.')}
        </div>
      )}

      {selectedImage && (
        <div className={s.editBox}>
          <div className={s.toolHead}>
            <b>{t('ზომა')}</b>
            <b>{Math.round((selectedImage.scale ?? 1) * 100)}%</b>
          </div>
          <input
            type="range"
            min="10"
            max="300"
            value={Math.round((selectedImage.scale ?? 1) * 100)}
            onChange={(e) => updateImage(selectedImage.id, { scale: clampScale(+e.target.value / 100) }, false)}
            onPointerUp={commitHistory}
            onKeyUp={commitHistory}
          />
          <div className={s.toolHead}>
            <b>{t('როტაცია')}</b>
            <button
              type="button"
              className={s.rotateBtn}
              title={t('90°-ით მობრუნება')}
              onClick={() => updateImage(selectedImage.id, turnedAboutCenter('image', selectedImage, nextRightAngle(selectedImage.rotation)))}
            >
              {ICONS.rotate}
              {selectedImage.rotation ?? 0}°
            </button>
          </div>
          <div className={s.field}>
            <span className={s.fieldLabel}>{t('პოზიცია')}</span>
            <div className={s.alignRow}>
              {[
                ['l', t('მარცხნივ')],
                ['c', t('ცენტრში')],
                ['r', t('მარჯვნივ')],
              ].map(([id, label]) => (
                <button key={id} type="button" className={s.alignBtn} onClick={() => alignSelectedImage(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className={s.inlineActions}>
            <button type="button" className={s.linkMuted} onClick={() => replaceInputRef.current?.click()}>
              {t('ჩანაცვლება')}
            </button>
            <button type="button" className={`${s.miniBtn} ${s.miniDanger}`} aria-label={t('წაშლა')} title={t('წაშლა')} onClick={deleteSelectedObject}>
              {ICONS.trash}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const layersBox = (
    <div className={s.layers}>
      <div className={s.layersHead}>
        {ICONS.layers}
        <b>{t('ლეიერები')}</b>
        <span className={s.countBadge}>{layerList.length}</span>
        <span className={s.grow} />
        {hasBackView && (
          <div className={s.sideToggle}>
            {[
              ['front', t(GEO.front)],
              ['back', t(GEO.back)],
            ].map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={editSide === v}
                className={editSide === v ? s.sideOn : ''}
                onClick={() => showView(v)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      {layerList.length === 0 ? (
        <div className={s.layersEmpty}>
          {t('{side} მხარე ცარიელია — დაამატე ტექსტი ან სურათი.', { side: sideLabel })}
        </div>
      ) : (
        layerList.map(({ kind, node }, index) => {
          const isText = kind === 'text';
          const hidden = node.visible === false;
          const active = selectedId === node.id;
          const fallbackName = isText ? node.text || t('ტექსტი') : node.name || t('სურათი');
          return (
            <div
              key={`${kind}-${node.id}`}
              className={`${s.layerRow} ${active ? s.layerRowActive : ''} ${hidden ? s.layerRowHidden : ''}`}
              onClick={() => !hidden && selectObject(node.id, kind)}
            >
              <span className={s.layerThumb}>
                {isText ? ICONS.text : <img src={node.src} alt="" />}
              </span>
              <span className={s.layerText}>
                <input
                  className={s.layerName}
                  value={node.layerName ?? fallbackName}
                  aria-label={t('ლეიერის სახელი')}
                  onChange={(e) => renameLayer(kind, node.id, e.target.value)}
                />
                <span className={s.layerMeta}>
                  {isText
                    ? `${t('ტექსტი')} · ${fontLabel(node.fontFamily ?? 'Arial')}`
                    : `${t('სურათი')} · ${Math.round((node.scale ?? 1) * 100)}%`}
                </span>
              </span>
              <button
                type="button"
                className={s.layerBtn}
                title={hidden ? t('გამოჩენა') : t('დამალვა')}
                aria-label={hidden ? t('ობიექტის გამოჩენა') : t('ობიექტის დამალვა')}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleLayerVisibility(kind, node.id);
                }}
              >
                {hidden ? ICONS.eyeOff : ICONS.eye}
              </button>
              <button
                type="button"
                className={s.layerBtn}
                title={t('ზემოთ')}
                aria-label={t('ზემოთ გადატანა')}
                disabled={index === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  moveLayer(node.id, 1);
                }}
              >
                {ICONS.up}
              </button>
              <button
                type="button"
                className={s.layerBtn}
                title={t('ქვემოთ')}
                aria-label={t('ქვემოთ გადატანა')}
                disabled={index === layerList.length - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  moveLayer(node.id, -1);
                }}
              >
                {ICONS.down}
              </button>
              <button
                type="button"
                className={`${s.layerBtn} ${s.layerDanger}`}
                title={t('წაშლა')}
                aria-label={t('ობიექტის წაშლა')}
                onClick={(e) => {
                  e.stopPropagation();
                  deleteLayer(kind, node.id);
                }}
              >
                {ICONS.trash}
              </button>
            </div>
          );
        })
      )}
    </div>
  );

  // File pickers for uploads and "replace", mounted once for both layouts.
  const fileInputs = (
    <>
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={handlePhotoUpload}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={replaceSelectedImage}
      />
    </>
  );

  const notForSale = (
    <>
      {outOfStock && <div className={s.notForSale}>{t('ეს პროდუქტი დროებით მარაგში არ არის')}</div>}
      {!orderProduct && <div className={s.notForSale}>{t('ეს პროდუქტი ჯერ არ იყიდება')}</div>}
    </>
  );

  const saveButton = (
    <button
      type="button"
      className={s.saveBtn}
      onClick={openSave}
      title={savedDesign?.tab === activeTab ? `„${savedDesign.name}“` : t('შეინახე ანგარიშზე შაბლონად')}
    >
      {MORE_ICONS.bookmark}
      {savedDesign?.tab === activeTab ? t('ცვლილებების შენახვა') : t('დიზაინის შენახვა')}
    </button>
  );

  // The garment preview: 3D model or flat photo, with the editor on top.
  const stageView = (
    <div ref={stageBoxRef} className={isMobile ? s.mStage : s.gallery}>
      <div className={s.undoBar}>
        <button
          type="button"
          title={t('დაბრუნება (Ctrl+Z)')}
          aria-label={t('დაბრუნება')}
          disabled={!canUndo}
          onClick={undo}
        >
          {ICONS.undo}
        </button>
        <button
          type="button"
          title={t('გამეორება (Ctrl+Y)')}
          aria-label={t('გამეორება')}
          disabled={!canRedo}
          onClick={redo}
        >
          {ICONS.redo}
        </button>
      </div>

      {!isMobile && orderProduct && (
        <button
          type="button"
          className={`${s.favBtn} ${heartOn ? s.favOn : ''}`}
          aria-pressed={heartOn}
          disabled={hearting}
          aria-label={t('რჩეულები')}
          title={t('რჩეულები')}
          onClick={onHeart}
        >
          {heartOn ? MORE_ICONS.heartFilled : MORE_ICONS.heart}
        </button>
      )}

      {isMobile && (
        <div className={s.mViews}>
          {viewOptions.map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={activeView === v}
              className={activeView === v ? s.mViewOn : ''}
              onClick={() => showView(v)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={showArea}
            aria-label={t('საბეჭდი არე')}
            title={t('საბეჭდი არე')}
            className={showArea ? s.mViewOn : ''}
            onClick={() => setShowArea((v) => !v)}
          >
            <TIcon name="border-corners" size={18} />
          </button>
        </div>
      )}

      <div className={is3D ? s.viewer3D : s.viewerFlat}>
        <div style={is3D ? undefined : { transform: `scale(${flatScale})`, flex: 'none' }}>
          <div className={`${is3D ? s.viewBox3D : s.viewBoxFlat} ${flipCls}`}>
            <div ref={setViewerEl} className={is3D ? s.canvas3D : s.canvasFlat}>
              {is3D ? (
                <ShirtViewer3D
                  color={shirtHex}
                  designCanvas={designCanvas}
                  designRev={designRev}
                  view={view3d}
                  viewResetKey={view3dResetKey}
                  interactive={is3DMode}
                  onPrintAreaChange={handlePrintArea}
                  productType={modelType}
                  backDesignCanvas={supportsBackPrint ? backDesignCanvas : null}
                  backDesignRev={backDesignRev}
                  printSide={editSide}
                  onUnavailable={() => setGlFailed(true)}
                  snapshotRef={snapshotRef}
                  onDesignTap={handleDesignTap}
                  showPrintArea={showArea}
                />
              ) : (
                <img
                  src={currentSrc}
                  alt={t(activeCat.label)}
                  draggable={false}
                  className={s.flatImage}
                  style={{ filter: activeFilter }}
                />
              )}
            </div>

            <div
              style={
                is3D
                  ? {
                      position: 'absolute',
                      left: printRect ? `${printRect.left - overlayPad.l * overlayScale.x}px` : '50%',
                      top: printRect ? `${printRect.top - overlayPad.t * overlayScale.y}px` : '0px',
                      width: CANVAS_WIDTH + overlayPad.l + overlayPad.r + 'px',
                      height: CANVAS_HEIGHT + overlayPad.t + overlayPad.b + 'px',
                      margin: 0,
                      padding: 0,
                      transformOrigin: 'top left',
                      transform: printRect
                        ? `scale(${printRect.width / CANVAS_WIDTH}, ${printRect.height / CANVAS_HEIGHT})`
                        : 'translateX(-50%)',
                      opacity: printRect && printRect.visible ? 1 : 0,
                      // A hidden overlay (print side facing away) must not
                      // swallow clicks meant for the viewer or the buttons.
                      pointerEvents: !is3DMode && printRect && printRect.visible ? 'auto' : 'none',
                      transition: 'opacity 0.2s ease',
                    }
                  : {
                      position: 'absolute',
                      top: '-15px',
                      left: '33px',
                      width: CANVAS_WIDTH + 'px',
                      height: CANVAS_HEIGHT + 'px',
                      margin: 0,
                      padding: 0,
                      opacity: 1,
                      pointerEvents: is3DMode ? 'none' : 'auto',
                    }
              }
            >
              <Stage
                ref={stageRef}
                width={CANVAS_WIDTH + overlayPad.l + overlayPad.r}
                height={CANVAS_HEIGHT + overlayPad.t + overlayPad.b}
                onMouseDown={(e) => {
                  if (e.target === e.target.getStage()) setSelectedId(null);
                }}
                onTap={(e) => {
                  if (e.target === e.target.getStage()) setSelectedId(null);
                }}
              >
                <Layer x={overlayPad.l} y={overlayPad.t}>
                  {showArea && !is3D && (() => {
                    // Flat products: the whole print area (3D draws its own frame below).
                    const a = { x: 0, y: 0, width: CANVAS_WIDTH, height: CANVAS_HEIGHT };
                    // The editor is shown scaled; keep the line ~2 px and the dashes even on screen.
                    const px = 1 / (Math.min(overlayScale.x, overlayScale.y) || 1);
                    return (
                      <Rect
                        x={a.x}
                        y={a.y}
                        width={a.width}
                        height={a.height}
                        stroke="#EF5F79"
                        strokeWidth={2 * px}
                        dash={[7 * px, 5 * px]}
                        cornerRadius={4 * px}
                        listening={false}
                      />
                    );
                  })()}
                  {stack
                    .filter(({ node }) => node.visible !== false)
                    .map(({ kind, node }) =>
                      kind === 'image' ? (
                        <DesignImage
                          key={`image-${node.id}`}
                          imgData={node}
                          isSelected={selectedId === node.id}
                          is3DProduct={is3D}
                          is3DMode={is3DMode}
                          onSelect={() => selectObject(node.id, 'image')}
                          onDelete={deleteSelectedObject}
                          onChange={(newProps, opts) => {
                            setImages((prev) => {
                              const next = prev.map((i) => (i.id === node.id ? { ...i, ...newProps } : i));
                              if (!opts?.silent) saveHistory(next, textObjects);
                              return next;
                            });
                          }}
                        />
                      ) : (
                        <TextItem
                          key={`text-${node.id}`}
                          node={node}
                          isSelected={selectedId === node.id}
                          is3DProduct={is3D}
                          is3DMode={is3DMode}
                          onSelect={() => selectObject(node.id, 'text')}
                          editing={textEdit?.id === node.id}
                          onEdit={(konvaNode) => startTextEdit(node, konvaNode)}
                          onDelete={deleteSelectedObject}
                          onChange={(newProps, opts) => {
                            setTextObjects((prev) => {
                              const next = prev.map((item) => (item.id === node.id ? { ...item, ...newProps } : item));
                              if (!opts?.silent) saveHistory(images, next);
                              return next;
                            });
                          }}
                        />
                      )
                    )}
                </Layer>
              </Stage>
              {textEdit && (
                <InlineTextEditor
                  edit={textEdit}
                  node={textObjects.find((item) => item.id === textEdit.id)}
                  onInput={(value) => setTextObjects((prev) => prev.map((item) => (item.id === textEdit.id ? { ...item, text: value } : item)))}
                  onFinish={finishTextEdit}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {is3DMode && (
        <div className={s.orbitHint}>
          {ICONS.rotate}
          {t('გადაათრიეთ მოსაბრუნებლად')}
        </div>
      )}

      {!isMobile && backIsEmpty && !is3DMode && (
        <div className={s.emptyBack}>
          {t('უკანა მხარე ცარიელია')}
          <button
            type="button"
            onClick={() => {
              setDesignOpen(true);
              handleAddText();
            }}
          >
            {t('+ ტექსტი')}
          </button>
          <button
            type="button"
            onClick={() => {
              setDesignOpen(true);
              setTool('image');
              uploadInputRef.current?.click();
            }}
          >
            {t('+ სურათი')}
          </button>
        </div>
      )}
    </div>
  );

  const saveDialogView = saveDialog && (
    <div
      className={s.modalBack}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) setSaveDialog(null);
      }}
    >
      <form
        className={s.modal}
        onSubmit={(e) => {
          e.preventDefault();
          submitSave(false);
        }}
      >
        <div className={s.modalTitle}>{t('დიზაინის შენახვა')}</div>
        <div className={s.modalSub}>{t('შეინახება შენს ანგარიშზე — შემდეგ გახსნი, შეცვლი ან შაბლონად გამოიყენებ.')}</div>
        <input
          className={s.modalInput}
          value={saveDialog.name}
          onChange={(e) => setSaveDialog((d) => ({ ...d, name: e.target.value }))}
          onKeyDown={(e) => e.key === 'Escape' && !saving && setSaveDialog(null)}
          maxLength={80}
          placeholder={t('დიზაინის სახელი')}
          autoFocus
        />
        {saveError && <div className={s.modalError}>{saveError}</div>}
        <div className={s.modalActions}>
          <button type="button" className={s.modalGhost} onClick={() => setSaveDialog(null)} disabled={saving}>
            {t('გაუქმება')}
          </button>
          {saveDialog.update && (
            <button type="button" className={s.modalGhost} onClick={() => submitSave(true)} disabled={saving}>
              {t('ახლად შენახვა')}
            </button>
          )}
          <button type="submit" className={s.modalPrimary} disabled={saving}>
            {saving ? t('ინახება…') : saveDialog.update ? t('განახლება') : t('შენახვა')}
          </button>
        </div>
      </form>
    </div>
  );

  /* ── Phones: tabs, a dark preview and a tool sheet ──────── */

  if (isMobile) {
    const tabLabels = { design: t('დიზაინი'), layers: t('ლეიერები'), order: t(GEO.order) };
    const tools = [
      ['product', t('პროდუქტი'), ICONS.product],
      ['color', t('ფერი'), ICONS.color],
      ['text', t('ტექსტი'), ICONS.text],
      ['image', t('სურათი'), ICONS.image],
    ];
    const toolOn = (id) => (id === 'text' || id === 'image' ? mTool === 'edit' && tool === id : mTool === id);
    const pickTool = (id) => {
      if (id === 'text' || id === 'image') {
        setTool(id);
        setMTool('edit');
      } else {
        setMTool(id);
      }
    };
    const footSum = [t('სულ'), orderProduct && sizeText, t(shirtColorInfo.name)].filter(Boolean).join(' · ');
    return (
      <div className={s.mPage}>
        <div className={s.mTabsBar}>
        <div className={s.mTabs} role="tablist">
          {M_TABS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mTab === id}
              className={mTab === id ? s.mTabOn : ''}
              onClick={() => setMTab(id)}
            >
              {tabLabels[id]}
              {id === 'layers' && layerList.length > 0 && <span className={s.mBadge}>{layerList.length}</span>}
            </button>
          ))}
        </div>
        </div>

        {stageView}

        <div className={s.mSheet}>
          {mTab === 'design' && (
            <>
              <div className={s.mTools}>
                {tools.map(([id, label, icon]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={toolOn(id)}
                    className={toolOn(id) ? s.mToolOn : ''}
                    onClick={() => pickTool(id)}
                  >
                    {icon}
                    {label}
                  </button>
                ))}
              </div>
              {mTool === 'product' && (
                productPicker
              )}
              {mTool === 'color' && colorPicker}
              {mTool === 'edit' && (tool === 'image' ? imageTool : textTool)}
            </>
          )}

          {mTab === 'layers' && layersBox}

          {mTab === 'order' && (
            <>
              {sizePicker}
              <div className={s.qtyRow}>
                <b>{t(GEO.qty)}</b>
                {qtyStepper}
              </div>
              <div className={s.review}>
                <div className={s.reviewHead}>
                  <span className={s.reviewIcon}>{productIcon(activeCat, 28)}</span>
                  <span>
                    <b className={s.serif}>{modelLabel ? `${t(activeCat.label)} ${modelLabel}` : t(activeCat.label)}</b>
                    <span className={s.muted}>{t('შენი დიზაინით')}</span>
                  </span>
                </div>
                <div className={s.reviewRow}>
                  <span>{t('ფერი')}</span>
                  <b>
                    {t(shirtColorInfo.name)}
                    <span className={s.dot} style={{ background: shirtColorInfo.hex }} />
                  </b>
                </div>
                <div className={s.reviewRow}>
                  <span>{t('დიზაინი')}</span>
                  <b>{designLabel}</b>
                </div>
              </div>
              {saveButton}
              {notForSale}
            </>
          )}
        </div>

        <div className={s.mFoot}>
          <div className={s.mFootSum}>
            <span>{footSum}</span>
            <b>{totalText}</b>
          </div>
          {mTab === 'order' ? (
            <button
              type="button"
              className={s.mOrderBtn}
              onClick={handleAddToCart}
              disabled={cartAdded || !canOrder}
            >
              {cartAdded ? t('✓ დამატებულია') : t('კალათაში დამატება')}
            </button>
          ) : (
            <button type="button" className={s.mOrderBtn} onClick={() => setMTab('order')}>
              {t(GEO.order)}
            </button>
          )}
        </div>

        {fileInputs}
        {saveDialogView}
      </div>
    );
  }

  /* ── Wider screens: a product page ─────────────────────── */

  return (
    <div className={s.page}>
      <div className={s.wrap}>
        <nav className={s.crumbs} aria-label={t('ნავიგაცია')}>
          <Link to="/">{t('მთავარი')}</Link>
          <span>/</span>
          <span>{t('კონსტრუქტორი')}</span>
          <span>/</span>
          <b>{t(activeCat.label)}</b>
        </nav>

        <div className={s.columns}>
          <div className={s.left}>
            {stageView}

            {canEdit && selectedText && fontMenu && (
              <div className={s.fontMenu} data-font-menu data-own-wheel role="listbox" style={{ left: fontMenu.left, top: fontMenu.top }}>
                {ALL_FONTS.map((family) => (
                  <button
                    key={family}
                    type="button"
                    role="option"
                    aria-selected={selectedText.fontFamily === family}
                    className={selectedText.fontFamily === family ? s.fontMenuOn : undefined}
                    style={{ fontFamily: `'${family}'` }}
                    onClick={() => { pickFont(family); setFontMenu(null); }}
                  >
                    {fontLabel(family)}
                  </button>
                ))}
              </div>
            )}

            {canEdit && selectedText && (
              <div className={s.contextBar}>
                <button type="button" data-font-menu className={`${s.ctxPill} ${fontMenu ? s.ctxPillOn : ''}`} title={t('შრიფტის შეცვლა')} aria-haspopup="listbox" aria-expanded={!!fontMenu} onClick={toggleFontMenu}>
                  {fontLabel(selectedText.fontFamily ?? 'Arial')}
                  <TIcon name="chevron-down" size={12} stroke={2.4} />
                </button>
                <span className={s.ctxSep} />
                <button type="button" className={s.ctxBtn} aria-label={t('შემცირება')} onClick={() => changeFontSize(-2)}><TIcon name="minus" size={14} /></button>
                <span className={s.ctxValue}>{fontSizeNow}</span>
                <button type="button" className={s.ctxBtn} aria-label={t('გაზრდა')} onClick={() => changeFontSize(2)}><TIcon name="plus" size={14} /></button>
                <span className={s.ctxSep} />
                <button
                  type="button"
                  className={s.ctxPill}
                  title={t('90°-ით მობრუნება')}
                  onClick={() => updateText(selectedText.id, turnedAboutCenter('text', selectedText, nextRightAngle(selectedText.rotation)))}
                >
                  {ICONS.rotate}
                  {selectedText.rotation ?? 0}°
                </button>
                <button type="button" className={`${s.ctxBtn} ${s.ctxDanger}`} title={t('წაშლა')} aria-label={t('წაშლა')} onClick={deleteSelectedObject}>
                  {ICONS.trash}
                </button>
              </div>
            )}

            {canEdit && selectedImage && (
              <div className={s.contextBar}>
                <button type="button" className={s.ctxPill} onClick={() => replaceInputRef.current?.click()}>
                  {t('ჩანაცვლება')}
                </button>
                <span className={s.ctxSep} />
                <button
                  type="button"
                  className={s.ctxBtn}
                  aria-label={t('შემცირება')}
                  onClick={() => updateImage(selectedImage.id, { scale: clampScale((selectedImage.scale ?? 1) - 0.1) })}
                >
                  −
                </button>
                <span className={s.ctxValue}>{Math.round((selectedImage.scale ?? 1) * 100)}%</span>
                <button
                  type="button"
                  className={s.ctxBtn}
                  aria-label={t('გაზრდა')}
                  onClick={() => updateImage(selectedImage.id, { scale: clampScale((selectedImage.scale ?? 1) + 0.1) })}
                >
                  +
                </button>
                <span className={s.ctxSep} />
                <button
                  type="button"
                  className={s.ctxPill}
                  title={t('90°-ით მობრუნება')}
                  onClick={() => updateImage(selectedImage.id, turnedAboutCenter('image', selectedImage, nextRightAngle(selectedImage.rotation)))}
                >
                  {ICONS.rotate}
                  {selectedImage.rotation ?? 0}°
                </button>
                <button type="button" className={`${s.ctxBtn} ${s.ctxDanger}`} title={t('წაშლა')} aria-label={t('წაშლა')} onClick={deleteSelectedObject}>
                  {ICONS.trash}
                </button>
              </div>
            )}

            <div className={s.thumbs}>
              {viewOptions.map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={activeView === v}
                  className={`${s.thumb} ${activeView === v ? s.thumbOn : ''}`}
                  onClick={() => showView(v)}
                >
                  <span className={s.thumbIcon}>
                    {v === '3d'
                      ? ICONS.cube
                      : v === 'back' && activeCat.id === 'hat'
                        ? <ProductIcon id="hat_back" size={40} />
                        : productIcon(activeCat, 40)}
                  </span>
                  <span>{label}</span>
                </button>
              ))}
              <span className={s.thumbSep} aria-hidden="true" />
              <button
                type="button"
                aria-pressed={showArea}
                className={`${s.thumb} ${showArea ? s.thumbOn : ''}`}
                onClick={() => setShowArea((v) => !v)}
                title={t('საბეჭდი არე')}
              >
                <span className={s.thumbIcon}><TIcon name="border-corners" size={20} /></span>
                <span>{t('საბეჭდი არე')}</span>
              </button>
            </div>
          </div>

          <div className={s.right}>
            <div className={s.titleRow}>
              <div>
                <h1 className={s.title}>{t(activeCat.label)}</h1>
                <div className={s.muted}>{t('შენი დიზაინით')}</div>
              </div>
              <div>
                <div className={s.price}>{unitPrice !== null ? formatPrice(unitPrice) : '—'}</div>
                {twoSided && unitPrice !== null && (
                  <div className={s.twoSidedNote}>{t('ორმხრივი ბეჭდვა')} +{formatPrice(TWO_SIDED_FEE)}</div>
                )}
              </div>
            </div>

            {productPicker}
            {colorPicker}
            {sizePicker}

            <div className={s.designCard}>
              <button
                type="button"
                className={s.designHead}
                aria-expanded={designOpen}
                onClick={() => setDesignOpen((v) => !v)}
              >
                <span className={s.designIcon}>{MORE_ICONS.brush}</span>
                <span className={s.designHeadText}>
                  <b>{t('დაამატე შენი დიზაინი')}</b>
                  {frontCount + backCount === 0 ? (
                    <span className={s.designSummary}>{t('ჯერ არაფერი დაგიმატებიათ')}</span>
                  ) : (
                    <span className={s.designSummary}>
                      {t('თქვენ მიერ დამატებულია')}
                      <em className={s.designCount}>{frontCount + backCount}</em>
                      {t('ელემენტი')}
                      {frontCount > 0 && (
                        <i className={s.designSide}>{t('წინა')} <b>{frontCount}</b></i>
                      )}
                      {backCount > 0 && (
                        <i className={s.designSide}>{t('უკანა')} <b>{backCount}</b></i>
                      )}
                    </span>
                  )}
                </span>
                {designOpen ? MORE_ICONS.chevronUp : MORE_ICONS.chevronDown}
              </button>
              {designOpen && (
                <div className={s.designBody}>
                  {toolSwitch}
                  {tool === 'text' && textTool}
                  {tool === 'image' && imageTool}
                  {layersBox}
                </div>
              )}
            </div>

            <div className={s.buyRow}>
              {qtyStepper}
              <button type="button" className={s.orderBtn} onClick={handleAddToCart} disabled={!canOrder}>
                {t(GEO.order)} · {t('სულ')} {totalText}
              </button>
              <button
                type="button"
                className={s.outlineBtn}
                onClick={handleAddToCart}
                disabled={cartAdded || !canOrder}
              >
                {ICONS.cart}
                {cartAdded ? t('✓ დამატებულია') : t('კალათაში დამატება')}
              </button>
            </div>
            {notForSale}
            <div className={s.extras}>
              {saveButton}
              <span className={s.delivery}>
                {MORE_ICONS.truck}
                {t('შეკვეთა 3 დღეში მოგივა')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {fileInputs}
      {saveDialogView}
    </div>
  );
}
