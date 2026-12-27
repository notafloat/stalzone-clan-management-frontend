import { MeshoptDecoder } from "meshoptimizer/decoder";
import { BufferAttribute } from "three";
import { MeshBVH, type SerializedBVH } from "three-mesh-bvh";
import type { PartKind, TilePart } from "@/lib/map3d/manifest";
import { createShape } from "./shape";

// Reads the map's files away from the page's own thread, so that it doesn't freeze meanwhile.

export type LoadedPart = {
  kind: PartKind;
  /** x, y, z and the number of the texture. */
  position: Int16Array<ArrayBuffer>;
  uv: Int16Array<ArrayBuffer>;
  colour: Uint8Array<ArrayBuffer>;
  /** Has the triangles too, in its own order. */
  bvh: SerializedBVH;
};

export type LoaderRequest =
  | { id: number; type: "tile"; url: string; parts: TilePart[] }
  | { id: number; type: "layers"; urls: string[]; size: number };

export type LoaderResponse =
  | { id: number; type: "tile"; parts: LoadedPart[] }
  | { id: number; type: "layers"; pixels: Uint8Array<ArrayBuffer> }
  | { id: number; type: "error"; status: number };

const BYTES_PER_VERTEX = 16;

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`The map's file answered ${status}`);
  }
}

async function get(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new HttpError(res.status);
  return res;
}

function readPart(part: TilePart, data: Uint8Array): LoadedPart {
  const packed = new Uint8Array(part.vertices * BYTES_PER_VERTEX);
  MeshoptDecoder.decodeVertexBuffer(
    packed,
    part.vertices,
    BYTES_PER_VERTEX,
    data.subarray(0, part.vertexBytes),
  );
  const index = new Uint32Array(part.indices);
  MeshoptDecoder.decodeIndexBuffer(
    new Uint8Array(index.buffer),
    part.indices,
    4,
    data.subarray(part.vertexBytes, part.vertexBytes + part.indexBytes),
  );

  const shorts = new Int16Array(packed.buffer);
  const position = new Int16Array(part.vertices * 4);
  const uv = new Int16Array(part.vertices * 2);
  const colour = new Uint8Array(part.vertices * 4);
  for (let i = 0; i < part.vertices; i++) {
    for (let k = 0; k < 4; k++) {
      position[i * 4 + k] = shorts[i * 8 + k];
      colour[i * 4 + k] = packed[i * BYTES_PER_VERTEX + 12 + k];
    }
    uv[i * 2] = shorts[i * 8 + 4];
    uv[i * 2 + 1] = shorts[i * 8 + 5];
  }

  const shape = createShape(position);
  shape.setIndex(new BufferAttribute(index, 1));
  const bvh = MeshBVH.serialize(new MeshBVH(shape), { cloneBuffers: false });
  return { kind: part.kind, position, uv, colour, bvh };
}

async function loadTile(url: string, parts: TilePart[]) {
  const { body } = await get(url);
  const unpacked = body!.pipeThrough(new DecompressionStream("gzip"));
  const data = new Uint8Array(await new Response(unpacked).arrayBuffer());
  await MeshoptDecoder.ready;
  let offset = 0;
  return parts.map((part) => {
    const size = part.vertexBytes + part.indexBytes;
    const loaded = readPart(part, data.subarray(offset, offset + size));
    offset += size;
    return loaded;
  });
}

/** All pictures one after another, as a texture array takes them. */
async function loadLayers(urls: string[], size: number) {
  const layerBytes = size * size * 4;
  const pixels = new Uint8Array(urls.length * layerBytes);
  const canvas = new OffscreenCanvas(size, size);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const images = await Promise.all(
    urls.map(async (url) => createImageBitmap(await (await get(url)).blob())),
  );
  images.forEach((image, i) => {
    context.clearRect(0, 0, size, size);
    context.drawImage(image, 0, 0, size, size);
    image.close();
    pixels.set(context.getImageData(0, 0, size, size).data, i * layerBytes);
  });
  return pixels;
}

const answer = (response: LoaderResponse, transfer: Transferable[] = []) =>
  self.postMessage(response, { transfer });

self.addEventListener("message", async (event: MessageEvent<LoaderRequest>) => {
  const request = event.data;
  const { id } = request;
  try {
    if (request.type === "layers") {
      const pixels = await loadLayers(request.urls, request.size);
      answer({ id, type: "layers", pixels }, [pixels.buffer]);
      return;
    }
    const parts = await loadTile(request.url, request.parts);
    answer(
      { id, type: "tile", parts },
      parts.flatMap(({ position, uv, colour, bvh }) => [
        position.buffer,
        uv.buffer,
        colour.buffer,
        ...(bvh.roots as ArrayBuffer[]),
        (bvh.index as Uint32Array<ArrayBuffer>).buffer,
      ]),
    );
  } catch (error) {
    console.error("Could not load a part of the map:", error);
    answer({
      id,
      type: "error",
      status: error instanceof HttpError ? error.status : 0,
    });
  }
});
