/* Block registry: ids, texture tiles, physical properties and inventory lists. */

export const TILE_COLS = 8;
export const TILE_ROWS = 5;
export const TILE_PX = 32;

export const T = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, COBBLE: 4, LOG_SIDE: 5, LOG_TOP: 6, LEAVES: 7,
  PLANKS: 8, SAND: 9, GLASS: 10, WATER: 11, BRICK: 12, COAL_ORE: 13, IRON_ORE: 14, GOLD_ORE: 15,
  DIAMOND_ORE: 16, BEDROCK: 17, SNOW: 18, SANDSTONE_SIDE: 19, SANDSTONE_TOP: 20, GRAVEL: 21,
  POPPY: 22, DANDELION: 23, TALLGRASS: 24, TABLE_TOP: 25, TABLE_SIDE: 26, STONE_BRICKS: 27,
  MOSSY: 28, BOOKSHELF: 29, GLOWSTONE: 30, OBSIDIAN: 31, PUMPKIN_SIDE: 32, PUMPKIN_TOP: 33,
};

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, COBBLE: 4, LOG: 5, LEAVES: 6, PLANKS: 7, SAND: 8, GLASS: 9,
  WATER: 10, BRICK: 11, COAL_ORE: 12, IRON_ORE: 13, GOLD_ORE: 14, DIAMOND_ORE: 15, BEDROCK: 16,
  SNOW: 17, SANDSTONE: 18, GRAVEL: 19, POPPY: 20, DANDELION: 21, TALLGRASS: 22, CRAFTING_TABLE: 23,
  STONE_BRICKS: 24, MOSSY_COBBLE: 25, BOOKSHELF: 26, GLOWSTONE: 27, OBSIDIAN: 28, PUMPKIN: 29,
};

export const BLOCK_COUNT = 30;

// Tile order for cube faces: [+X, -X, +Y, -Y, +Z, -Z]
function cube(side, top = side, bottom = top) {
  return [side, side, top, bottom, side, side];
}

export const BLOCKS = [];
function def(id, name, tiles, o = {}) {
  BLOCKS[id] = {
    id, name, tiles,
    solid: o.solid !== false,
    opaque: o.opaque !== false,
    plant: !!o.plant,
    liquid: !!o.liquid,
    placeable: o.placeable !== false && id !== B.AIR && id !== B.WATER && id !== B.BEDROCK,
    breakTime: o.breakTime ?? 0.5,
    sound: o.sound || 'stone',
    color: o.color ?? 0x888888,
  };
}

def(B.AIR, 'Air', cube(T.DIRT), { solid: false, opaque: false, placeable: false, color: 0x000000, breakTime: 0 });
def(B.GRASS, 'Grass Block', cube(T.GRASS_SIDE, T.GRASS_TOP, T.DIRT), { breakTime: 0.32, sound: 'grass', color: 0x6eab43 });
def(B.DIRT, 'Dirt', cube(T.DIRT), { breakTime: 0.3, sound: 'dirt', color: 0x87603f });
def(B.STONE, 'Stone', cube(T.STONE), { breakTime: 0.75, sound: 'stone', color: 0x8a8a8d });
def(B.COBBLE, 'Cobblestone', cube(T.COBBLE), { breakTime: 0.8, sound: 'stone', color: 0x7d7d80 });
def(B.LOG, 'Oak Log', cube(T.LOG_SIDE, T.LOG_TOP), { breakTime: 0.55, sound: 'wood', color: 0x82603b });
def(B.LEAVES, 'Oak Leaves', cube(T.LEAVES), { opaque: false, breakTime: 0.18, sound: 'leaves', color: 0x3f7d30 });
def(B.PLANKS, 'Oak Planks', cube(T.PLANKS), { breakTime: 0.5, sound: 'wood', color: 0xb98c53 });
def(B.SAND, 'Sand', cube(T.SAND), { breakTime: 0.26, sound: 'sand', color: 0xe0d29a });
def(B.GLASS, 'Glass', cube(T.GLASS), { opaque: false, breakTime: 0.24, sound: 'glass', color: 0xcfedf2 });
def(B.WATER, 'Water', cube(T.WATER), { solid: false, opaque: false, liquid: true, placeable: false, breakTime: 0, color: 0x3f8fdb });
def(B.BRICK, 'Bricks', cube(T.BRICK), { breakTime: 0.85, sound: 'stone', color: 0xa14c37 });
def(B.COAL_ORE, 'Coal Ore', cube(T.COAL_ORE), { breakTime: 0.95, sound: 'stone', color: 0x3b3b3e });
def(B.IRON_ORE, 'Iron Ore', cube(T.IRON_ORE), { breakTime: 1.0, sound: 'stone', color: 0xc6a087 });
def(B.GOLD_ORE, 'Gold Ore', cube(T.GOLD_ORE), { breakTime: 1.05, sound: 'stone', color: 0xe9c341 });
def(B.DIAMOND_ORE, 'Diamond Ore', cube(T.DIAMOND_ORE), { breakTime: 1.15, sound: 'stone', color: 0x54dedd });
def(B.BEDROCK, 'Bedrock', cube(T.BEDROCK), { breakTime: Infinity, sound: 'stone', color: 0x2e2e31 });
def(B.SNOW, 'Snow Block', cube(T.SNOW), { breakTime: 0.22, sound: 'snow', color: 0xeff5fb });
def(B.SANDSTONE, 'Sandstone', cube(T.SANDSTONE_SIDE, T.SANDSTONE_TOP, T.SANDSTONE_SIDE), { breakTime: 0.65, sound: 'stone', color: 0xd8c690 });
def(B.GRAVEL, 'Gravel', cube(T.GRAVEL), { breakTime: 0.3, sound: 'gravel', color: 0x8d8881 });
def(B.POPPY, 'Poppy', cube(T.POPPY), { solid: false, opaque: false, plant: true, breakTime: 0.05, sound: 'leaves', color: 0xd23b32 });
def(B.DANDELION, 'Dandelion', cube(T.DANDELION), { solid: false, opaque: false, plant: true, breakTime: 0.05, sound: 'leaves', color: 0xf6d33c });
def(B.TALLGRASS, 'Tall Grass', cube(T.TALLGRASS), { solid: false, opaque: false, plant: true, breakTime: 0.05, sound: 'leaves', color: 0x5b973c });
def(B.CRAFTING_TABLE, 'Crafting Table', cube(T.TABLE_SIDE, T.TABLE_TOP, T.PLANKS), { breakTime: 0.55, sound: 'wood', color: 0xb07f4b });
def(B.STONE_BRICKS, 'Stone Bricks', cube(T.STONE_BRICKS), { breakTime: 0.85, sound: 'stone', color: 0x838386 });
def(B.MOSSY_COBBLE, 'Mossy Cobble', cube(T.MOSSY), { breakTime: 0.85, sound: 'stone', color: 0x6f8562 });
def(B.BOOKSHELF, 'Bookshelf', cube(T.BOOKSHELF, T.PLANKS), { breakTime: 0.5, sound: 'wood', color: 0x9d7444 });
def(B.GLOWSTONE, 'Glowstone', cube(T.GLOWSTONE), { breakTime: 0.35, sound: 'glass', color: 0xf4d36a });
def(B.OBSIDIAN, 'Obsidian', cube(T.OBSIDIAN), { breakTime: 1.5, sound: 'stone', color: 0x1c1531 });
def(B.PUMPKIN, 'Pumpkin', cube(T.PUMPKIN_SIDE, T.PUMPKIN_TOP, T.PUMPKIN_SIDE), { breakTime: 0.32, sound: 'wood', color: 0xd77720 });

export const DEFAULT_HOTBAR = [B.GRASS, B.DIRT, B.STONE, B.COBBLE, B.PLANKS, B.LOG, B.LEAVES, B.SAND, B.GLASS];

export const INVENTORY_ORDER = [
  B.GRASS, B.DIRT, B.STONE, B.COBBLE, B.MOSSY_COBBLE, B.STONE_BRICKS, B.BRICK, B.SAND,
  B.SANDSTONE, B.GRAVEL, B.SNOW, B.LOG, B.PLANKS, B.LEAVES, B.GLASS, B.BOOKSHELF,
  B.CRAFTING_TABLE, B.PUMPKIN, B.GLOWSTONE, B.OBSIDIAN, B.COAL_ORE, B.IRON_ORE, B.GOLD_ORE,
  B.DIAMOND_ORE, B.POPPY, B.DANDELION, B.TALLGRASS,
];

export const isOpaqueBlock = (id) => id > 0 && id < BLOCK_COUNT && BLOCKS[id].opaque;
export const isSolidBlock = (id) => id > 0 && id < BLOCK_COUNT && BLOCKS[id].solid;
export const isPlantBlock = (id) => id > 0 && id < BLOCK_COUNT && BLOCKS[id].plant;
