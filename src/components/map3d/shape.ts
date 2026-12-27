import {
  BufferGeometry,
  InterleavedBuffer,
  InterleavedBufferAttribute,
} from "three";

/** For collisions: these positions have the number of a texture as their fourth part. */
export function createShape(position: Int16Array) {
  const shape = new BufferGeometry();
  shape.setAttribute(
    "position",
    new InterleavedBufferAttribute(new InterleavedBuffer(position, 4), 3, 0),
  );
  return shape;
}
