import { clampCamera, panBy, screenToWorld, zoomAt } from './camera.js';

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

// Touch only: the tool works above the finger. A ring marks the spot and a
// line runs from the bottom of the ring down to the fingertip, so the finger
// always sits at the tip of the line and never covers the ring, at any zoom.
// Law's spec; required. Do not remove or change it.
export const TOUCH_LINE_LENGTH = 48;

// Screen radius of the tool ring, in CSS pixels.
export function toolRingRadius(tool, camera) {
  return (tool === 'dig' ? 4.5 : tool === 'torch' ? 3 : 2.5) * camera.scale + 3;
}

// Where a touch at (x, y) acts: straight up by the ring radius plus the line.
export function touchAim(x, y, tool, camera) {
  return { x, y: Math.max(0, y - toolRingRadius(tool, camera) - TOUCH_LINE_LENGTH) };
}

// Anything that isn't a mouse counts as touch (some phones and browsers
// report fingers as 'pen' or leave the type empty).
function isTouch(event) {
  return event.pointerType !== 'mouse';
}

function actionPoint(position) {
  return { x: position.x, y: position.y, touch: true };
}

export function createInput({ canvas, camera, world, getViewport, onInteract }) {
  const touches = new Map();
  let actionPointer = null;
  let actionPosition = null;
  let mousePan = null;
  let spaceHeld = false;
  let multiTouchLatched = false;
  // Counts two-finger gestures, so a drag that turned into a pan or pinch
  // can be cancelled instead of acted on.
  let gestureCount = 0;
  let gesture = null;
  let lastPointer = { x: 0, y: 0, over: false, down: false, touch: false };

  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function beginGesture() {
    const entries = Array.from(touches.values()).slice(0, 2);
    if (entries.length < 2) return;
    const center = midpoint(entries[0], entries[1]);
    const viewport = getViewport();
    gesture = {
      ids: [entries[0].id, entries[1].id],
      startDistance: Math.max(1, distance(entries[0], entries[1])),
      startZoom: camera.zoom,
      anchor: screenToWorld(camera, viewport.width, viewport.height, center.x, center.y),
    };
  }

  function updateGesture() {
    if (!gesture) return;
    const first = touches.get(gesture.ids[0]);
    const second = touches.get(gesture.ids[1]);
    if (!first || !second) return;
    const center = midpoint(first, second);
    const viewport = getViewport();
    const zoom = gesture.startZoom * distance(first, second) / gesture.startDistance;
    zoomAt(camera, world, viewport.width, viewport.height, center.x, center.y, zoom);
    const anchored = screenToWorld(camera, viewport.width, viewport.height, center.x, center.y);
    camera.x += gesture.anchor.x - anchored.x;
    camera.y += gesture.anchor.y - anchored.y;
    clampCamera(camera, world, viewport.width, viewport.height);
  }

  function onPointerDown(event) {
    const position = point(event);
    lastPointer = {
      ...position,
      over: event.target === canvas,
      down: false,
      touch: isTouch(event),
    };
    if (isTouch(event)) {
      touches.set(event.pointerId, { id: event.pointerId, ...position });
      if (touches.size >= 2) {
        if (!multiTouchLatched) gestureCount += 1;
        multiTouchLatched = true;
        actionPointer = null;
        actionPosition = null;
        mousePan = null;
        lastPointer.down = false;
        beginGesture();
        event.preventDefault();
        return;
      }
      if (multiTouchLatched) return;
      if (event.target === canvas) {
        actionPointer = event.pointerId;
        actionPosition = actionPoint(position);
        lastPointer.down = true;
        onInteract();
      }
      return;
    }

    if (event.target !== canvas) return;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Capture can fail when the pointer is already owned by another target.
    }
    if (event.button === 2 || (event.button === 0 && spaceHeld)) {
      mousePan = { id: event.pointerId, ...position };
      return;
    }
    if (event.button === 0) {
      actionPointer = event.pointerId;
      actionPosition = position;
      lastPointer.down = true;
      onInteract();
    }
  }

  function onPointerMove(event) {
    const position = point(event);
    lastPointer = {
      ...position,
      over: event.target === canvas,
      down: lastPointer.down,
      touch: isTouch(event),
    };
    if (isTouch(event) && touches.has(event.pointerId)) {
      touches.set(event.pointerId, { id: event.pointerId, ...position });
      if (touches.size >= 2) updateGesture();
      else if (!multiTouchLatched && actionPointer === event.pointerId) {
        actionPosition = actionPoint(position);
      }
      return;
    }
    if (mousePan && mousePan.id === event.pointerId) {
      const viewport = getViewport();
      panBy(camera, world, viewport.width, viewport.height, position.x - mousePan.x, position.y - mousePan.y);
      mousePan = { id: event.pointerId, ...position };
    } else if (!multiTouchLatched && actionPointer === event.pointerId) {
      actionPosition = position;
    }
  }

  function onPointerUp(event) {
    if (actionPointer === event.pointerId) {
      actionPointer = null;
      actionPosition = null;
      lastPointer.down = false;
    }
    if (mousePan && mousePan.id === event.pointerId) mousePan = null;
    if (touches.has(event.pointerId)) touches.delete(event.pointerId);
    if (multiTouchLatched) {
      if (touches.size >= 2) beginGesture();
      if (touches.size === 0) {
        multiTouchLatched = false;
        gesture = null;
      }
    }
  }

  function onWheel(event) {
    if (event.target !== canvas) return;
    event.preventDefault();
    const position = point(event);
    const viewport = getViewport();
    const factor = Math.exp(-event.deltaY * 0.0015);
    zoomAt(camera, world, viewport.width, viewport.height, position.x, position.y, camera.zoom * factor);
  }

  function onKeyDown(event) {
    if (event.code === 'Space') spaceHeld = true;
  }

  function onKeyUp(event) {
    if (event.code === 'Space') spaceHeld = false;
  }

  function onContextMenu(event) {
    if (event.target === canvas) event.preventDefault();
  }

  window.addEventListener('pointerdown', onPointerDown, { capture: true, passive: false });
  window.addEventListener('pointermove', onPointerMove, { capture: true, passive: false });
  window.addEventListener('pointerup', onPointerUp, true);
  window.addEventListener('pointercancel', onPointerUp, true);
  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('pointerleave', () => {
    if (actionPointer === null && mousePan === null) lastPointer.over = false;
  });

  return {
    getAction() {
      return actionPointer !== null && !multiTouchLatched ? actionPosition : null;
    },
    getPointer() {
      return lastPointer;
    },
    getGestureCount() {
      return gestureCount;
    },
    destroy() {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerUp, true);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
