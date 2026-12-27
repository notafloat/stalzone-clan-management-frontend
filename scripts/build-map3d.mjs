// Turns a 3D map exported from the game (.glb) into the files the site shows it from.
//
//   node scripts/build-map3d.mjs path/to/map.glb [folder]
//
// The folder is `map3d` by default. It is not in git: the map belongs to the game, and the
// repository is public. See "3D map" in README.md.
//
// What the export needs changed for a browser: it has thousands of parts, which a page can't draw
// one by one, and millions of triangles, which nobody needs from afar. So each tile becomes one part
// with its textures in one array, in two versions: a full one, and a light one for a distance.
// The game's objects (cars, trees, sandbags) are a few hundred models put up thousands of times. They
// go into tiles of their own, simplified by so little that nobody can tell.
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from "node:worker_threads";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const VERSION = 1;
/** Positions are whole numbers of these, 4 mm, from the middle of the tile. */
const UNITS_PER_METRE = 256;
const UNITS_PER_UV = 1000;
const BYTES_PER_VERTEX = 16;
const TEXTURE_SIZE = 512;
/** For parts without a texture. */
const PLAIN = "";
/** Its texture is a picture of the whole ground, so it is not in the array. */
const GROUND = "relyef";
const KINDS = ["solid", "cutout", "glass", "soft", "leaves"];
const KIND_OF_ALPHA = { OPAQUE: "solid", MASK: "cutout", BLEND: "glass" };

/** The node with all objects, in groups. Their names are Russian words in Latin letters. */
const OBJECTS = "predmety";
const TILE_METRES = 128;
const LEAVES = /leaf|needle/;
/** Players go through these: doors open, and nobody trips over litter. */
const SOFT_GROUPS = ["meloch", "plyusch"];
const SOFT_NAMES = /^(dver|dver_.*|shtory|tkan_bele|kover|provoda)$/;
/** One surface as large as the map, and nobody walks on it. */
const WATER = "voda";

/** The share of triangles that the light version keeps at most, and the error in metres. */
const LIGHT = { ratio: 0.12, error: 0.35 };
const LIGHT_GROUND = { ratio: 0.2, error: 0.4 };
/** Objects are simplified one by one, before they are put up. In metres. */
const OBJECT_ERROR = 0.025;
const LIGHT_OBJECT_ERROR = 0.2;
/** Smaller ones can't be seen from where the light version shows. */
const LIGHT_OBJECT_METRES = 2;
/** From afar one large leaf stands for so many. */
const LIGHT_LEAVES = 8;

const compress = promisify(gzip);

/** One part of a tile, ready to draw: 16 bytes per vertex, and the triangles. */
function encode(vertices, positions, attributes, indices, light) {
  let triangles = indices;
  if (light) {
    const target = Math.floor((indices.length * light.ratio) / 3) * 3;
    [triangles] = MeshoptSimplifier.simplifyWithAttributes(
      indices,
      positions,
      3,
      attributes,
      6,
      [0.3, 0.3, 0.3, 0, 0, 0],
      null,
      target,
      light.error / MeshoptSimplifier.getScale(positions, 3),
      ["Prune", "Permissive"],
    );
    if (triangles.length === 0) return null;
  }
  const ordered = triangles.slice();
  const [order, count] = MeshoptEncoder.reorderMesh(ordered, true, true);
  const used = new Uint8Array(count * BYTES_PER_VERTEX);
  for (let i = 0; i < order.length; i++) {
    if (order[i] === 0xffffffff) continue;
    used.set(
      vertices.subarray(i * BYTES_PER_VERTEX, (i + 1) * BYTES_PER_VERTEX),
      order[i] * BYTES_PER_VERTEX,
    );
  }
  return {
    vertices: count,
    indices: ordered.length,
    vertexData: MeshoptEncoder.encodeVertexBuffer(
      used,
      count,
      BYTES_PER_VERTEX,
    ),
    indexData: MeshoptEncoder.encodeIndexBuffer(
      new Uint8Array(ordered.buffer),
      ordered.length,
      4,
    ),
  };
}

/** Vertices that became the same after rounding are joined. */
function weld(vertices, indices) {
  const count = vertices.length / BYTES_PER_VERTEX;
  const words = new Uint32Array(
    vertices.buffer,
    vertices.byteOffset,
    count * 4,
  );
  const known = new Map();
  const target = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    const key = `${words[i * 4]},${words[i * 4 + 1]},${words[i * 4 + 2]},${words[i * 4 + 3]}`;
    const first = known.get(key);
    if (first === undefined) known.set(key, i);
    target[i] = first ?? i;
  }
  const kept = [];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) => target[indices[i + corner]]);
    if (a !== b && b !== c && a !== c) kept.push(a, b, c);
  }
  return new Uint32Array(kept);
}

/** `lightPrimitives` are for what is already simplified. */
async function convertMesh({
  name,
  primitives,
  lightPrimitives,
  layers,
  isGround,
}) {
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { position } of primitives) {
    for (let i = 0; i < position.length; i++) {
      const axis = i % 3;
      min[axis] = Math.min(min[axis], position[i]);
      max[axis] = Math.max(max[axis], position[i]);
    }
  }
  // From the middle, as the numbers have a sign. The ground and the pipes are the size of the map,
  // so their units are larger.
  const origin = min.map((value, axis) => Math.round((value + max[axis]) / 2));
  const reach = Math.max(
    ...min.map((value, axis) =>
      Math.max(max[axis] - origin[axis], origin[axis] - value),
    ),
  );
  const units = Math.min(UNITS_PER_METRE, Math.floor(32_000 / reach));

  const levels = [];
  for (const isLight of [false, true]) {
    const source = isLight ? (lightPrimitives ?? primitives) : primitives;
    const light =
      isLight && !lightPrimitives ? (isGround ? LIGHT_GROUND : LIGHT) : null;
    const groups = new Map();
    for (const primitive of source) {
      const { kind } = primitive;
      groups.set(kind, [...(groups.get(kind) ?? []), primitive]);
    }
    const parts = [];
    const chunks = [];
    for (const kind of KINDS) {
      const group = groups.get(kind);
      if (!group) continue;
      const count = group.reduce((sum, p) => sum + p.position.length / 3, 0);
      const vertices = new Uint8Array(count * BYTES_PER_VERTEX);
      const shorts = new Int16Array(vertices.buffer);
      const positions = new Float32Array(count * 3);
      const attributes = new Float32Array(count * 6);
      const indices = [];
      let at = 0;
      for (const primitive of group) {
        const { position, colour, uv, index, factor, texture } = primitive;
        const layer = isGround ? 0 : layers.indexOf(texture ?? PLAIN);
        for (let i = 0; i < position.length / 3; i++) {
          const vertex = at + i;
          for (let axis = 0; axis < 3; axis++) {
            const value = position[i * 3 + axis];
            positions[vertex * 3 + axis] = value;
            shorts[vertex * 8 + axis] = Math.round(
              (value - origin[axis]) * units,
            );
            // The square root keeps more of the dark shades in 8 bits.
            const shade = Math.sqrt(colour[i * 4 + axis] * factor[axis]);
            attributes[vertex * 6 + axis] = shade;
            vertices[vertex * BYTES_PER_VERTEX + 12 + axis] = Math.round(
              Math.min(shade, 1) * 255,
            );
          }
          vertices[vertex * BYTES_PER_VERTEX + 15] = Math.round(
            factor[3] * 255,
          );
          shorts[vertex * 8 + 3] = layer;
          attributes[vertex * 6 + 5] = layer;
          if (!uv) continue;
          for (let axis = 0; axis < 2; axis++) {
            // The ground's picture lies on it once, and the others repeat.
            shorts[vertex * 8 + 4 + axis] = Math.round(
              uv[i * 2 + axis] * (isGround ? 32_000 : UNITS_PER_UV),
            );
          }
        }
        for (const vertex of index) indices.push(vertex + at);
        at += position.length / 3;
      }
      const triangles = weld(vertices, indices);
      if (triangles.length === 0) continue;
      const part = encode(vertices, positions, attributes, triangles, light);
      if (!part) continue;
      chunks.push(part.vertexData, part.indexData);
      parts.push({
        kind,
        vertices: part.vertices,
        indices: part.indices,
        vertexBytes: part.vertexData.length,
        indexBytes: part.indexData.length,
      });
    }
    levels.push({ parts, data: await pack(Buffer.concat(chunks)) });
  }
  return { name, origin, units, min, max, levels };
}

/** Triangles that hang together: for leaves, one of them. */
function findPieces(index, count) {
  const parent = Uint32Array.from({ length: count }, (_, i) => i);
  const rootOf = (vertex) => {
    while (parent[vertex] !== vertex) {
      parent[vertex] = parent[parent[vertex]];
      vertex = parent[vertex];
    }
    return vertex;
  };
  for (let i = 0; i < index.length; i += 3) {
    const root = rootOf(index[i]);
    parent[rootOf(index[i + 1])] = root;
    parent[rootOf(index[i + 2])] = root;
  }
  return Uint32Array.from({ length: count }, (_, i) => rootOf(i));
}

/** Fewer leaves, each larger by as much. */
function thinLeaves(part) {
  const pieces = findPieces(part.index, part.position.length / 3);
  const roots = [...new Set(part.index.map((vertex) => pieces[vertex]))];
  const kept = new Set(roots.filter((_, i) => i % LIGHT_LEAVES === 0));
  const middles = new Map();
  for (const vertex of new Set(part.index)) {
    const root = pieces[vertex];
    if (!kept.has(root)) continue;
    const sum = middles.get(root) ?? [0, 0, 0, 0];
    for (let axis = 0; axis < 3; axis++) {
      sum[axis] += part.position[vertex * 3 + axis];
    }
    sum[3]++;
    middles.set(root, sum);
  }
  const grown = Math.sqrt(LIGHT_LEAVES) * 0.85;
  const position = part.position.slice();
  for (let i = 0; i < position.length; i++) {
    const sum = middles.get(pieces[Math.floor(i / 3)]);
    if (!sum) continue;
    const middle = sum[i % 3] / sum[3];
    position[i] = middle + (position[i] - middle) * grown;
  }
  const index = part.index.filter((vertex) => kept.has(pieces[vertex]));
  return { ...part, position, index };
}

/** Joins the parts of a model that look the same way, so that they are simplified together. */
function joinParts(primitives) {
  const groups = new Map();
  for (const primitive of primitives) {
    const { kind, texture, factor } = primitive;
    const key = [kind, texture, factor[3]].join();
    groups.set(key, [...(groups.get(key) ?? []), primitive]);
  }
  return [...groups.values()].map((group) => {
    const { kind, texture, factor } = group[0];
    const known = new Map();
    const position = [];
    const colour = [];
    const uv = [];
    const index = [];
    for (const primitive of group) {
      const places = [];
      for (let i = 0; i < primitive.position.length / 3; i++) {
        const at = primitive.position.subarray(i * 3, i * 3 + 3);
        const shade = [0, 1, 2].map(
          (axis) => primitive.colour[i * 4 + axis] * primitive.factor[axis],
        );
        const place = texture
          ? [...primitive.uv.subarray(i * 2, i * 2 + 2)]
          : [0, 0];
        const key = [...at, ...shade, ...place]
          .map((value) => Math.round(value * 1000))
          .join();
        let vertex = known.get(key);
        if (vertex === undefined) {
          vertex = position.length / 3;
          known.set(key, vertex);
          position.push(...at);
          colour.push(...shade, 1);
          uv.push(...place);
        }
        places.push(vertex);
      }
      for (const vertex of primitive.index) index.push(places[vertex]);
    }
    return {
      kind,
      texture,
      factor: [1, 1, 1, factor[3]],
      position: new Float32Array(position),
      colour: new Float32Array(colour),
      uv: new Float32Array(uv),
      index: new Uint32Array(index),
    };
  });
}

function simplifyPart(part, error) {
  const count = part.position.length / 3;
  const attributes = new Float32Array(count * 5);
  for (let i = 0; i < count; i++) {
    for (let axis = 0; axis < 3; axis++) {
      attributes[i * 5 + axis] = Math.sqrt(part.colour[i * 4 + axis]);
    }
    attributes[i * 5 + 3] = part.uv[i * 2];
    attributes[i * 5 + 4] = part.uv[i * 2 + 1];
  }
  const weight = part.texture ? 0.05 : 0;
  const [index] = MeshoptSimplifier.simplifyWithAttributes(
    part.index,
    part.position,
    3,
    attributes,
    5,
    [0.03, 0.03, 0.03, weight, weight],
    null,
    0,
    error / MeshoptSimplifier.getScale(part.position, 3),
    ["Prune", "Permissive"],
  );
  return { ...part, index };
}

/** Only the vertices that triangles still use, or thousands of copies would carry the others too. */
function dropUnused(part) {
  const target = new Map();
  const index = part.index.map((vertex) => {
    if (!target.has(vertex)) target.set(vertex, target.size);
    return target.get(vertex);
  });
  const pick = (values, size) => {
    const kept = new Float32Array(target.size * size);
    for (const [from, to] of target) {
      kept.set(values.subarray(from * size, (from + 1) * size), to * size);
    }
    return kept;
  };
  return {
    ...part,
    index,
    position: pick(part.position, 3),
    colour: pick(part.colour, 4),
    uv: pick(part.uv, 2),
  };
}

/** One model in both versions. `scale` is the largest one it is put up in. */
function prepareModel(primitives, scale) {
  const parts = joinParts(primitives);
  const size = [0, 1, 2].map((axis) => {
    let [min, max] = [Infinity, -Infinity];
    for (const { position } of parts) {
      for (let i = axis; i < position.length; i += 3) {
        min = Math.min(min, position[i]);
        max = Math.max(max, position[i]);
      }
    }
    return max - min;
  });
  const simplify = (error) => (part) =>
    dropUnused(simplifyPart(part, error / scale));
  const isLarge = Math.max(...size) * scale >= LIGHT_OBJECT_METRES;
  const full = parts.map((part) =>
    part.kind === "leaves" ? dropUnused(part) : simplify(OBJECT_ERROR)(part),
  );
  const light = parts.map((part) =>
    part.kind === "leaves"
      ? dropUnused(thinLeaves(part))
      : simplify(LIGHT_OBJECT_ERROR)(part),
  );
  const isLeft = ({ index }) => index.length > 0;
  return {
    full: full.filter(isLeft),
    light: isLarge ? light.filter(isLeft) : [],
  };
}

function putUp(part, matrix) {
  const position = new Float32Array(part.position.length);
  for (let i = 0; i < position.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      position[i + axis] =
        matrix[axis] * part.position[i] +
        matrix[4 + axis] * part.position[i + 1] +
        matrix[8 + axis] * part.position[i + 2] +
        matrix[12 + axis];
    }
  }
  return { ...part, position };
}

/** Tiles of objects, on the same grid as the buildings. */
function layOutObjects({ objects, models }, gameOrigin) {
  const scales = new Map();
  for (const { model, matrix } of objects) {
    const scale = Math.max(
      ...[0, 4, 8].map((column) =>
        Math.hypot(...matrix.slice(column, column + 3)),
      ),
    );
    scales.set(model, Math.max(scale, scales.get(model) ?? 0));
  }
  const prepared = models.map((primitives, model) =>
    prepareModel(primitives, scales.get(model)),
  );
  const tiles = new Map();
  for (const object of objects) {
    const [x, z] = [0, 2].map(
      (axis) =>
        Math.floor(
          (object.matrix[12 + axis] + gameOrigin[axis]) / TILE_METRES,
        ) * TILE_METRES,
    );
    const name = object.name === WATER ? WATER : `${OBJECTS}_x${x}_z${z}`;
    tiles.set(name, [...(tiles.get(name) ?? []), object]);
  }
  return [...tiles].map(([name, all]) => {
    const put = (level) =>
      all.flatMap(({ model, matrix }) =>
        prepared[model][level].map((part) => putUp(part, matrix)),
      );
    return {
      name,
      weight: all.reduce(
        (sum, { model }) =>
          sum +
          prepared[model].full.reduce(
            (all, part) => all + part.index.length,
            0,
          ),
        0,
      ),
      // Not before its turn: all of them together would not fit in memory.
      make: () => ({ primitives: put("full"), lightPrimitives: put("light") }),
    };
  });
}

/** Browsers unpack gzip on their own thread. Next.js drops the header of a ready brotli answer. */
const pack = (data) => compress(data, { level: 9 });

async function readMeshes(file) {
  const [{ NodeIO }, { ALL_EXTENSIONS }, { default: draco }] =
    await Promise.all([
      import("@gltf-transform/core"),
      import("@gltf-transform/extensions"),
      import("draco3dgltf"),
    ]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  io.registerDependencies({
    "draco3d.decoder": await draco.createDecoderModule(),
  });
  const root = (await io.read(file)).getRoot();

  const floats = (accessor) => {
    const size = accessor.getElementSize();
    const values = new Float32Array(accessor.getCount() * size);
    const element = [];
    for (let i = 0; i < accessor.getCount(); i++) {
      accessor.getElement(i, element);
      for (let part = 0; part < size; part++) {
        values[i * size + part] = element[part];
      }
    }
    return values;
  };
  const readMesh = (mesh, isSoft) =>
    mesh.listPrimitives().map((primitive) => {
      const material = primitive.getMaterial();
      const uv = primitive.getAttribute("TEXCOORD_0");
      const texture = material.getBaseColorTexture()?.getName();
      const kind = KIND_OF_ALPHA[material.getAlphaMode()];
      return {
        position: floats(primitive.getAttribute("POSITION")),
        colour: floats(primitive.getAttribute("COLOR_0")),
        uv: uv && floats(uv),
        index: new Uint32Array(primitive.getIndices().getArray()),
        factor: material.getBaseColorFactor(),
        texture,
        kind:
          kind === "cutout" && LEAVES.test(texture)
            ? "leaves"
            : kind === "solid" && isSoft
              ? "soft"
              : kind,
      };
    });

  const nodes = root.listNodes();
  const groups =
    nodes.find((node) => node.getName() === OBJECTS)?.listChildren() ?? [];
  const objects = [];
  const models = [];
  const known = new Map();
  const isObject = new Set();
  for (const group of groups) {
    for (const node of group.listChildren()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      isObject.add(node);
      const name = node.getName();
      if (!known.has(mesh)) {
        const isSoft =
          SOFT_GROUPS.includes(group.getName()) || SOFT_NAMES.test(name);
        known.set(mesh, models.length);
        models.push(readMesh(mesh, isSoft));
      }
      const matrix = node.getWorldMatrix();
      objects.push({ name, model: known.get(mesh), matrix });
    }
  }
  const meshes = nodes
    .filter((node) => node.getMesh() && !isObject.has(node))
    .map((node) => ({
      name: node.getName(),
      primitives: readMesh(node.getMesh(), false),
    }));
  const textures = root
    .listTextures()
    .map((texture) => ({ name: texture.getName(), data: texture.getImage() }));
  const extras = nodes.map((node) => node.getExtras());
  return {
    meshes,
    objects,
    models,
    textures,
    gameOrigin: extras.find((extra) => extra.game_origin_xyz)?.game_origin_xyz,
  };
}

/** Largest first, so that no thread is left with a large one at the end. */
function convertAll(jobs) {
  const queue = [...jobs].sort((a, b) => b.weight - a.weight);
  const results = [];
  const threads = Math.max(1, Math.min(6, os.cpus().length - 2));
  const run = () =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: { isConverter: true },
      });
      const next = () => {
        const job = queue.shift();
        if (job) worker.postMessage({ ...job, make: null, ...job.make?.() });
        else worker.terminate().then(resolve);
      };
      worker.on("message", (result) => {
        results.push(result);
        process.stdout.write(`\r${results.length} / ${jobs.length} `);
        next();
      });
      worker.on("error", reject);
      next();
    });
  return Promise.all(Array.from({ length: threads }, run)).then(() => results);
}

async function main() {
  const [file, folder = "map3d"] = process.argv.slice(2);
  if (!file) {
    console.error("Usage: node scripts/build-map3d.mjs map.glb [folder]");
    process.exit(1);
  }
  const { default: sharp } = await import("sharp");
  console.log("Reading the map, this takes about a minute");
  const {
    meshes,
    objects,
    models,
    textures,
    gameOrigin = [0, 0, 0],
  } = await readMeshes(file);

  await fs.mkdir(folder, { recursive: true });
  const written = new Set();
  /** The name comes from the content, so a browser may keep the file for good. */
  const write = async (data, extension) => {
    const hash = createHash("sha256").update(data).digest("hex").slice(0, 20);
    const name = `${hash}.${extension}`;
    await fs.writeFile(path.join(folder, name), data);
    written.add(name);
    return { file: name, bytes: data.length };
  };

  const ground = textures.find(({ name }) => name === "ground_albedo");
  const layers = [
    PLAIN,
    ...textures.filter((texture) => texture !== ground).map(({ name }) => name),
  ];
  const layerImages = [];
  for (const layer of layers) {
    const texture = textures.find(({ name }) => name === layer);
    const image = texture
      ? sharp(texture.data).resize(TEXTURE_SIZE, TEXTURE_SIZE)
      : sharp({
          create: {
            width: TEXTURE_SIZE,
            height: TEXTURE_SIZE,
            channels: 3,
            background: "#fff",
          },
        });
    layerImages.push(
      await write(await image.webp({ quality: 82 }).toBuffer(), "webp"),
    );
  }
  const groundImage = sharp(ground.data);
  const { width, height } = await groundImage.metadata();
  const groundImages = {
    full: await write(
      await groundImage.webp({ quality: 82 }).toBuffer(),
      "webp",
    ),
    light: await write(
      await sharp(ground.data)
        .resize(Math.round(width / 2), Math.round(height / 2))
        .webp({ quality: 78 })
        .toBuffer(),
      "webp",
    ),
  };

  await MeshoptSimplifier.ready;
  const converted = await convertAll([
    ...meshes.map((mesh) => ({
      ...mesh,
      layers,
      isGround: mesh.name === GROUND,
      weight: mesh.primitives.reduce((sum, { index }) => sum + index.length, 0),
    })),
    ...layOutObjects({ objects, models }, gameOrigin).map((tile) => ({
      ...tile,
      layers,
    })),
  ]);
  const tiles = [];
  for (const { name, origin, units, min, max, levels } of converted) {
    const [full, light] = await Promise.all(
      levels.map(async ({ parts, data }) => ({
        ...(await write(Buffer.from(data), "bin")),
        parts,
      })),
    );
    tiles.push({
      name,
      isGround: name === GROUND || undefined,
      isWater: name === WATER || undefined,
      origin,
      units,
      min,
      max,
      full,
      light,
    });
  }
  tiles.sort((a, b) => a.name.localeCompare(b.name));

  await fs.writeFile(
    path.join(folder, "manifest.json"),
    JSON.stringify({
      version: VERSION,
      gameOrigin,
      unitsPerUv: UNITS_PER_UV,
      textureSize: TEXTURE_SIZE,
      layers: layerImages,
      ground: groundImages,
      tiles,
    }),
  );
  // The structures are made by another script.
  const structures = await fs
    .readFile(path.join(folder, "structures.json"), "utf8")
    .catch(() => "");
  // Only what an earlier run made: such names can't be anyone's own files.
  for (const name of await fs.readdir(folder)) {
    if (
      /^[0-9a-f]{20}\.(bin|webp)$/.test(name) &&
      !written.has(name) &&
      !structures.includes(name)
    ) {
      await fs.rm(path.join(folder, name));
    }
  }

  const megabytes = (level) =>
    (tiles.reduce((sum, tile) => sum + tile[level].bytes, 0) / 1e6).toFixed(1);
  const triangles = (level) =>
    Math.round(
      tiles
        .flatMap((tile) => tile[level].parts)
        .reduce((sum, part) => sum + part.indices / 3, 0),
    ).toLocaleString("en");
  console.log(
    `\n${tiles.length} parts in ${folder}, with ${objects.length} objects`,
  );
  for (const level of ["full", "light"]) {
    console.log(
      `${level}: ${megabytes(level)} MB, ${triangles(level)} triangles`,
    );
  }
}

if (isMainThread) {
  await main();
} else if (workerData?.isConverter) {
  parentPort.on("message", async (job) => {
    parentPort.postMessage(await convertMesh(job));
  });
}
