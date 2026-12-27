// Makes the structures that players put on the 3D map from models of the game:
//
//   npm run map3d:structures -- structures.glb [another.glb ...]
//
// It adds them to the folder of the map, `map3d`, beside what `scripts/build-map3d.mjs` made. They
// are found by the names of their nodes, and aren't in git for the same reason as the map.
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { gzip } from "node:zlib";

const VERSION = 1;
const FOLDER = "map3d";
const PICTURE_SIZE = 1024;
/** Square metres: the ropes of the tent and their pegs are smaller, everything else is larger. */
const SMALL_PIECE = 0.1;
/**
 * By the name of the node. `isTurned`: its front is where the player would stand. `hasRopes`: its
 * small pieces stop nobody.
 */
const MODELS = {
  "Листовая баррикада": { kind: "sheet" },
  "Военная баррикада": { kind: "army", isTurned: true },
  "Военная баррикада с окном": { kind: "window", isTurned: true },
  "Габион с песком": { kind: "gabion" },
  "Мобильный лагерь (палатка)": {
    kind: "camp",
    isTurned: true,
    hasRopes: true,
  },
};

const pack = promisify(gzip);

/** The triangles of the large pieces first, and how many indices these have. */
function putSmallPiecesLast(position, index) {
  const points = new Map();
  const pointOf = Array.from(index, (vertex) => {
    const place = position.subarray(vertex * 3, vertex * 3 + 3);
    const key = place.map((value) => Math.round(value * 500)).join();
    if (!points.has(key)) points.set(key, points.size);
    return points.get(key);
  });
  const parents = Array.from(points.values());
  const pieceOf = (point) => {
    while (parents[point] !== point) point = parents[point];
    return point;
  };
  for (let i = 0; i < index.length; i += 3) {
    parents[pieceOf(pointOf[i])] = pieceOf(pointOf[i + 1]);
    parents[pieceOf(pointOf[i + 1])] = pieceOf(pointOf[i + 2]);
  }
  const areas = new Map();
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) =>
      position.subarray(index[i + corner] * 3, index[i + corner] * 3 + 3),
    );
    const [ux, uy, uz] = [0, 1, 2].map((axis) => b[axis] - a[axis]);
    const [vx, vy, vz] = [0, 1, 2].map((axis) => c[axis] - a[axis]);
    const area =
      Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    const piece = pieceOf(pointOf[i]);
    areas.set(piece, (areas.get(piece) ?? 0) + area);
  }
  const isLarge = (_, i) =>
    areas.get(pieceOf(pointOf[i - (i % 3)])) >= SMALL_PIECE;
  const large = index.filter(isLarge);
  const small = index.filter((vertex, i) => !isLarge(vertex, i));
  return { index: Uint32Array.from([...large, ...small]), solid: large.length };
}

async function main() {
  const files = process.argv.slice(2);
  if (files.length === 0) {
    console.error(
      "Usage: node scripts/build-map3d-structures.mjs structures.glb [...]",
    );
    process.exit(1);
  }
  const [{ NodeIO }, { default: sharp }] = await Promise.all([
    import("@gltf-transform/core"),
    import("sharp"),
  ]);
  const list = path.join(FOLDER, "structures.json");
  const before = await fs.readFile(list, "utf8").catch(() => "");
  const written = new Set();
  const write = async (data, extension) => {
    const hash = createHash("sha256").update(data).digest("hex").slice(0, 20);
    const file = `${hash}.${extension}`;
    await fs.writeFile(path.join(FOLDER, file), data);
    written.add(file);
    return { file, bytes: data.length };
  };

  const pictures = new Map();
  const pictureOf = async (texture) => {
    if (!pictures.has(texture)) {
      const image = await sharp(texture.getImage())
        .resize(PICTURE_SIZE, PICTURE_SIZE, {
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 84 })
        .toBuffer();
      pictures.set(texture, await write(image, "webp"));
    }
    return pictures.get(texture);
  };

  const structures = {};
  for (const file of files) {
    const root = (await new NodeIO().read(file)).getRoot();
    for (const node of root.listNodes()) {
      const model = MODELS[node.getName()];
      if (!model || !node.getMesh()) continue;
      const side = model.isTurned ? -1 : 1;
      const parts = [];
      const data = [];
      for (const primitive of node.getMesh().listPrimitives()) {
        const [position, normal, uv] = ["POSITION", "NORMAL", "TEXCOORD_0"].map(
          (name) => Float32Array.from(primitive.getAttribute(name).getArray()),
        );
        for (const values of [position, normal]) {
          for (let i = 0; i < values.length; i += 3) {
            values[i] *= side;
            values[i + 2] *= side;
          }
        }
        const { index, solid } = putSmallPiecesLast(
          position,
          Uint32Array.from(primitive.getIndices().getArray()),
        );
        const material = primitive.getMaterial();
        parts.push({
          vertices: position.length / 3,
          indices: index.length,
          solid: model.hasRopes ? solid : undefined,
          isCutout: material.getAlphaMode() === "MASK" || undefined,
          picture: await pictureOf(material.getBaseColorTexture()),
        });
        data.push(position, normal, uv, index);
      }
      const bytes = Buffer.concat(
        data.map(({ buffer }) => Buffer.from(buffer)),
      );
      structures[model.kind] = {
        ...(await write(await pack(bytes), "bin")),
        parts,
      };
    }
  }

  await fs.writeFile(list, JSON.stringify({ version: VERSION, structures }));
  // What an earlier run made and nobody needs any more.
  for (const [file] of before.matchAll(/[0-9a-f]{20}\.(bin|webp)/g)) {
    if (!written.has(file))
      await fs.rm(path.join(FOLDER, file), { force: true });
  }
  const missing = Object.entries(MODELS).filter(
    ([, { kind }]) => !structures[kind],
  );
  console.log(`${Object.keys(structures).length} structures in ${FOLDER}`);
  for (const [name] of missing) console.log(`Not found: ${name}`);
}

await main();
