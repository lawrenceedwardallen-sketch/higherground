export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 3;

export function defaultWorldSize(width, height) {
  const visibleWidth = width < 600 ? 150 : 220;
  const visibleHeight = visibleWidth * height / Math.max(1, width);
  return {
    width: Math.max(96, Math.ceil(visibleWidth * 3)),
    height: Math.max(96, Math.ceil(visibleHeight * 2)),
  };
}

export function createCamera(world, width, height) {
  const camera = {
    x: world.width / 2,
    y: world.surfaceY - (height / getBaseScale(world, width, height)) * 0.62 + (height / getBaseScale(world, width, height)) / 2,
    zoom: 1,
    baseScale: 1,
    scale: 1,
  };
  resizeCamera(camera, world, width, height);
  return camera;
}

export function getBaseScale(world, width, height) {
  const horizontal = width / (world.width / 3);
  const vertical = height / (world.height / 2);
  return Math.max(horizontal, vertical);
}

export function resizeCamera(camera, world, width, height) {
  camera.baseScale = getBaseScale(world, width, height);
  camera.scale = camera.baseScale * camera.zoom;
  clampCamera(camera, world, width, height);
}

export function clampCamera(camera, world, width, height) {
  const visibleWidth = width / camera.scale;
  const visibleHeight = height / camera.scale;
  camera.x = visibleWidth >= world.width
    ? world.width / 2
    : Math.max(visibleWidth / 2, Math.min(world.width - visibleWidth / 2, camera.x));
  camera.y = visibleHeight >= world.height
    ? world.height / 2
    : Math.max(visibleHeight / 2, Math.min(world.height - visibleHeight / 2, camera.y));
}

export function screenToWorld(camera, width, height, x, y) {
  return {
    x: camera.x + (x - width / 2) / camera.scale,
    y: camera.y + (y - height / 2) / camera.scale,
  };
}

export function zoomAt(camera, world, width, height, screenX, screenY, zoom) {
  const anchor = screenToWorld(camera, width, height, screenX, screenY);
  camera.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
  camera.scale = camera.baseScale * camera.zoom;
  camera.x = anchor.x - (screenX - width / 2) / camera.scale;
  camera.y = anchor.y - (screenY - height / 2) / camera.scale;
  clampCamera(camera, world, width, height);
}

export function panBy(camera, world, width, height, deltaX, deltaY) {
  camera.x -= deltaX / camera.scale;
  camera.y -= deltaY / camera.scale;
  clampCamera(camera, world, width, height);
}
