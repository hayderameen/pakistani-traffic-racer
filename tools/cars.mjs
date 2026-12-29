// What each part of every downloaded file is. Names are the material names inside the file;
// /patterns/ also match part names. See them with /tools/inspect.html?f=/models/<file>&m=1
//   turn: degrees to rotate so the car faces away from the camera     length: real length in metres
//   paint: takes the chosen colour     glass: windows you can see through     tint: black glass
//   lens: clear lamp covers     redLens: red lamp covers     tail: lights up when braking
//   traffic: also make the very light version that other drivers use (chosen in TRAFFIC_CARS, vehicleModels.ts)
//   dents: how far the traffic version's surface may move; lower = smoother body but more triangles
//   oldPlate: number plates that came with the file; the game adds its own to the car you drive
//   whole: a one-piece vehicle that only other drivers use (bike, rickshaw)
//   skip: parts to leave out     inside: seats and so on, kept very simple     color: replace a colour

/** A box in metres, for the few parts added by hand. */
function box(w, h, d, x, y, z, color, role = 'trim') {
  const out = [];
  for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const size = [w / 2, h / 2, d / 2]; const [b, c] = [(ax + 1) % 3, (ax + 2) % 3];
    const at = (i, j) => { const p = [x, y, z]; p[ax] += s * size[ax]; p[b] += i * size[b]; p[c] += j * size[c]; return p; };
    const n = [0, 0, 0]; n[ax] = s;
    const q = s > 0 ? [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)] : [at(-1, -1), at(-1, 1), at(1, 1), at(1, -1)];
    for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) out.push({ p: [...q[i], ...q[j], ...q[k]], n: [...n, ...n, ...n], flat: color, role });
  }
  return out;
}

const sonata = {
  file: '20_hyundai_sonata__rover.glb', turn: 180, length: 4.9,
  // leave out the delivery robot, roof box, side cameras, "Self-Driving Car" lettering and flat shadow
  skip: [/Body\.001_35/, /lidar_9/, /text_20/, /Shadow_18/, /FL_3\/(?!wheel)/, /FR_5\/(?!wheel)/, /F[LR]_[35]$/],
  paint: ['paint1', 'paint2', 'paint3', 'red1', 'red2', 'red3'], tint: ['dark3'], chrome: ['chrome1', 'chrome2'],
  tyre: [/\/wheel\.00\d_\d+/], frontWheelsFromRear: -1.893, tail: ['tailights', 'brakelights'], head: ['lights'],
  // the file has a black triangle painted on each side: give it the car's colour
  fix: (t, c, name) => {
    if (/Body_23\/Object_\d+$/.test(t.node) && /^dark[12]$/.test(name) && t.wheel < 0 && Math.abs(c[0]) > 0.75 && c[2] > -0.3 && c[2] < 1.2 && c[1] > 0.22 && Math.max(t.p[1], t.p[4], t.p[7]) < 0.88) t.role = 'paint';
  },
  color: { chrome1: '#c4c7ca', chrome2: '#8f9396', tailights: '#d0101c', brakelights: '#a00c14', lights: '#ffffff' },
};
const BLACK = [0.01, 0.01, 0.011];

const SW = 'M_2022_Suzuki_Swift_SWIFT_';
export const CARS = {
  alto: {
    traffic: true, file: '2017_suzuki_alto_works.glb', length: 3.4,
    paint: ['RbumpChrome1Mtl'], glass: ['RlGlass1Mtl'], chrome: ['Chrome1Mtl'], tyre: ['Tyres1Mtl'], rim: ['Rims1Mtl'],
    tail: ['RbumpMisc1Mtl'], skip: ['Dash1Mtl'], inside: ['Interior1Mtl'], clearRear: true,
    oldPlate: (c, name) => name === 'Badges1Mtl' && c[1] < 0.53 && Math.abs(c[0]) < 0.4,
  },
  swift: {
    traffic: true, file: 'suzuki_swift.glb', turn: 180, length: 3.85, dents: 0.01, far: 5000,
    paint: ['M_2022_Suzuki_Swift_Pearl_Ablaze_Red'], glass: [`${SW}ZP_EX_PARTS_GLASS_MAT`], lens: [`${SW}Z_EX_LIGHTS_HEADLIGHT_GLASS_MAT`],
    redLens: [`${SW}ZP_EX_LIGHTS_TAILLIGHT_READGLASS_MAT`], tail: [/TAILLIGHT_(RED_REFLECTORS|CHROME|READ_GLASS)_MAT/, /BREAKLIGHT_MAT/],
    chrome: [/CHROME/, /MIRROR_MAT/], tyre: [/SWIFT_ZP_EX_WHEEL_/], hub: [/WHEEL_CHROME_PLATED_MAT/], wide: 0.05, ground: [/./],
    color: { [`${SW}ZP_EX_WHEEL_BLACK_MAT`]: '#1d1e20', Philippine_License_Plate_Recovered: '#e9e6d2' },
  },
  corolla: {
    traffic: true, file: '2014_toyota_corolla_e180_eu_with_interior.glb', turn: 180, length: 4.62,
    paint: ['main_paint.001'], glass: ['Material.004'], tail: ['Material.005', 'Material.014'], chrome: ['main_paint', 'miror', 'Material.003'],
    oldPlate: (c, name) => name === 'Material.010' || name === 'Material.008',
    lens: ['klosz'], tint: [], tyre: ['tyre_side', 'Material.011'],
    inside: ['fabric_high', 'car_plastic_grainy_gray', 'leather', 'seat_fabric', 'belts', 'carpet.002', 'M_Steering_wheel', 'M_dashboard', 'speaker'],
    skip: ['Material.020', 'Material.021', 'Material.026', 'screen', 'smal_screen', 'M_dashboard.001', 'Material.016', 'Material.019'], picture: 256,
  },
  civicX: {
    file: 'honda_civic_low_poly.glb', turn: 180, length: 4.63,
    paint: ['Material.001'], tint: ['Material.003', 'Material.002'], chrome: ['Material.004', 'Material.007'], tail: ['Material.012'], head: ['Material.007'],
    tyre: ['Material.015', 'Material.016', 'Material.017', 'Material.018'], rimColor: '#a9adb2', color: { 'Material.004': '#2a2c30', 'Material.007': '#e8ecef' },
  },
  civic11: {
    traffic: true, file: 'honda_civic_2022_free_download.glb', turn: 180, length: 4.68,
    paint: ['Carpaint_Flakes_Blue'], glass: ['Glass_Clear_Distorted2'], lens: ['Material_85'], redLens: ['rea_light_glass'], tail: ['rear_lights'], head: ['front_lights'],
    chrome: [/^Aluminium_Clean/, 'silver', /^Glass_Mirror/], tyre: ['Rubber'],
  },
  markX: {
    file: 'toyota_mark_x_grx133.glb', turn: 180, length: 4.73,
    paint: ['Paint1Mtl'], glass: ['Meshpart2Mtl'], tail: ['Meshpart3Mtl'], chrome: ['L1Mtl', 'Meshpart4Mtl'], head: ['Drl1Mtl'], tint: ['Mesh1Mtl'], tyre: ['Caliperrr1Mtl'],
  },
  sonata,
  sonataNLine: {
    ...sonata, chrome: [], tint: ['dark3', 'chrome2'], color: { ...sonata.color, chrome1: '#1b1c1f', chrome2: '#101113' }, rimColor: '#2b2d31', rimSize: 0.86,
    // sportier trim: black grille and wheels, boot lip, side skirts, front splitter and twin exhausts
    add: () => [
      ...box(1.2, 0.03, 0.12, 0, 0.99, 2.24, BLACK), ...box(1.3, 0.03, 0.12, 0, 0.2, -2.32, BLACK),
      ...box(0.05, 0.05, 2.1, -0.885, 0.19, 0.02, BLACK), ...box(0.05, 0.05, 2.1, 0.885, 0.19, 0.02, BLACK),
      ...[-0.6, -0.48, 0.48, 0.6].flatMap((x) => [...box(0.095, 0.075, 0.12, x, 0.31, 2.27, [0.5, 0.5, 0.52], 'chrome'), ...box(0.07, 0.05, 0.121, x, 0.31, 2.272, BLACK)]),
    ],
  },
  tucson: {
    traffic: true, file: '2015_hyundai_tucson.glb', turn: 180, length: 4.48, waist: 1.12,
    paint: ['varnish'], glass: ['glass'], tail: ['brakelights_red'], head: ['front_lamps', 'rearlights_white'], chrome: ['metal', 'chrome', 'metal_dark', 'mirror_left', 'mirror_right'],
    tyre: ['wheel_rubber'], inside: ['sits_leather', 'panel', 'interior'],
  },
  sportageOld: {
    file: 'kia_sportage_sl_2011-2014.glb', turn: 180, length: 4.44,
    paint: ['ethihad_gold'], glass: ['window_glass'], lens: ['Glass_lights'], tail: ['Translucent_Glass_Gray'], head: ['lamp__car'], tint: ['DoorFrRigh_6'],
    chrome: ['Zchrome_matte1', 'chrome_shiny'], tyre: ['Wheel'], inside: ['Interior_8'], skip: [/^motor/, /^edge_/, 'material_2'],
    color: { balck__Rubber: '#2b2c2e', Plastic_Black_shiny: '#1c1d1f', boot_ok: '#1c1d1f', Wheel: '#070707', material: '#e9e6d2' },
  },
  sportage: {
    traffic: true, file: 'kia_sportage.glb', turn: 180, length: 4.66, triangles: 42000,
    paint: [/Wolf_Gray/], glass: [/Windows\.001/], lens: [/HeadLightsGlass/], redLens: [/BrakeLightsGlass/], tail: [/Red1\.001/, /RedMain/, /shader_brake/], head: [/DRLs/],
    chrome: [/Main_chrome_shiny/, /ChromeTrims/, /SilverSkid/, /metal_rim_primary/, /brakes_rotors/, /mirror/], tyre: [/Main_tread/],
    inside: [/__leather/, /carpetdfs/, /interiordfs/, /stitches/],
  },
  havalH6: {
    file: 'haval_h6_hev_2024.glb', length: 4.65, triangles: 42000, waist: 1.15,
    paint: ['mat1'], glass: ['mat4'], tint: ['mat7'], redLens: ['mat9'], tail: ['mat12', 'mat20'], chrome: ['mat3', 'mat10', 'mat14'], tyre: ['mat19'],
  },
  city: {
    traffic: true, file: 'honda_city_2017.glb', turn: 180, length: 4.44,
    paint: ['Body'], tint: ['Kaca'], chrome: ['Chrome', 'knalpot'], lens: ['TransLampu'], tail: [/rearLamp_Lamp/], head: [/frontLamp_Lamp/], tyre: ['ban_Material'],
    skip: [/shadow/], inside: ['bodyList1'],
    fix: (t) => { if (/Emblem_Kaca/.test(t.node)) t.role = 'chrome'; },
    oldPlate: (c, name, node) => /license/.test(node),
  },
  c63: {
    traffic: true, file: '2008_mercedes-benz_c63_amg.glb', turn: 180, length: 4.72,
    paint: ['c63color'], glass: ['vidrio'], tint: ['vidrioneg'], chrome: ['cromo'], tyre: ['llanta'], tail: ['c63luz2'], head: ['c63luz'],
  },
  audiA6: {
    traffic: true, file: 'audi_a6_c7_limousine.glb', length: 4.93, waist: 1.0,
    paint: ['paint'], glass: ['glass.001'], tail: ['whitye'], head: ['far.001', 'whitye'], chrome: ['black.003', 'black.002', 'black.001'], tyre: ['dinghyblack.013'],
    inside: [/^interiordfs/, 'carpet_black', 'roof_black', 'patterndfs', /^carbon/, 'dinghyblack.002', 'dinghyblack.003', 'dinghyblack.004', 'black'],
    skip: ['capture2', 'rouge', 'glass', 'dinghyblack.007', 'dinghyblack.010', 'dinghyblack.011', 'dinghyblack.012'], picture: 256,
  },
  havalGT: {
    traffic: true, file: 'haval_h6_gt.glb', turn: 180, length: 4.73, waist: 1.1,
    paint: ['Carro_Pintura'], glass: ['Carro_Vidros1'], tint: ['Carro_Vidros2_2'], redLens: [/^Carro_Vidro_Vermelho/], tail: [/^Carro_Luzes/, /^Carro_Metal_Vermelho/],
    head: [/^Carro_Refletor/, 'Carro_Metal_Farol1', 'Carro_Luzes'], chrome: ['Carro_Cromado', 'Carro_Roda', 'Color_M02', /^Carro_Freio/, 'Carro_Metal_Farol_1'],
    tyre: ['Carro_Pneu'], inside: ['Carro_Interno'],
  },
  fortuner: {
    traffic: true, file: '2025_toyota_fortuner_sigma_4_neo_drive.glb', turn: 180, length: 4.8, triangles: 40000, waist: 1.15,
    paint: ['Ext_CarPaint'], glass: ['Windows'], lens: ['Light_Glass'], redLens: ['Red_Glass'], tail: ['Ext_Red'], head: ['Ext_light', 'TOYOTA_FORTUNER_EX_TAILLIGHTBULB_MAT'],
    chrome: ['Ext_Chrome', 'Chrome', 'Mirror', 'Ext_MetG', 'Ext_Silver'], tyre: ['Tire_Side', 'Tire_thread'], inside: ['Seat_Leather_B', 'TOYOTA_FORTUNER_IN_BLACK_LEATHER_MAT', 'In_Plas_R'],
    skip: [/^In_(?!Plas_R)/, /^TOYOTA_FORTUNER_IN_(?!BLACK_LEATHER)/, 'seatB', 'Glass_Int', 'Plastic_S', 'TOYOTA_FORTUNER_EX_DEFOGGER_MAT', 'Decal_Emiss', 'Decals', 'Glow', 'Emiss_Flare'],
  },
  prado: {
    traffic: true, file: 'toyota_prado_2025.glb', turn: 180, length: 4.93, triangles: 40000,
    paint: [/^WorldGridMaterial(\.0(01|07|08|09|10|42|43|44|45|46|47))?$/], tint: [/^WorldGridMaterial\.0(11|12|13|14|15|38)$/],
    lens: ['WorldGridMaterial.027', 'WorldGridMaterial.024'], redLens: ['WorldGridMaterial.028'], tail: ['WorldGridMaterial.021'], chrome: ['WorldGridMaterial.002', 'WorldGridMaterial.005'],
    tyre: ['tire'], color: { 'WorldGridMaterial.019': '#e6e6e1' },
  },
  landCruiser200: {
    traffic: true, file: 'toyota_land_cruiser.glb', turn: 180, length: 4.95, triangles: 40000,
    paint: ['carpaint'], tint: ['Material.007'], lens: ['Material.006', 'Material.009'], redLens: ['Material.010', 'redglass'], tail: ['Tahoe_fara', 'Material_408'], head: ['vehicle_generic_detail2'],
    chrome: ['chrome', 'Material_27', 'MIRROR_PLACEMENT', 'EXT_brake__D_brake'], tyre: [/TYRE_RR/], frontWheelsFromRear: -42.6,
    // leave out the roof box and its poles, the foreign plates and the inside, which the dark glass hides
    skip: [/^Material\.04[4567]$/, /^M_/, /^Textured_/, /^Material\.05[23]$/, 'interior_second2', 'wood', 'Material.008', 'black_chrome', 'material', 'green', 'orange', 'Glass_glowPNG'],
  },
  landCruiser300: {
    traffic: true, file: '2022_toyota_land_cruiser_300_vx.r.glb', turn: 180, length: 4.98, triangles: 40000,
    paint: ['TMI_1350010001_044'], glass: ['TMI_Glass_011'], lens: ['TMI_Glass_Light_005'], redLens: ['phong1'], tail: ['TMI_Light_011'], head: ['TMI_Light_011'], chrome: ['Mirror'],
    tyre: ['TMI_Suspension_B1'], hub: ['rimMI_ChangeA_Rim_002'], wide: 0.06, inside: [/^TMI_Cabin/], skip: ['TMI_Engine_Plastic_A1', 'TMI_Dashboard_007'],
  },
  rickshaw: {
    whole: true, traffic: true, file: 'lowpoly_tuktuk.glb', turn: 180, length: 2.7, far: 4200,
    // one picture holds every colour, so parts are told apart by it
    fix: (t, c) => {
      const [r, g, b] = t.sample;
      if (Math.max(r, g, b) < 0.5 && Math.max(r, g, b) - Math.min(r, g, b) < 0.13) t.flat = [0.025, 0.026, 0.027]; // canopy, floor and tyres
      if (g > 0.6 && b > 0.7 && r < 0.7) { t.flat = [0.05, 0.09, 0.11]; if (c[2] < -0.6 && c[1] < 0.95) { t.head = true; t.flat = [0.8, 0.8, 0.8]; } }
      else if (b > 0.3 && b > r * 1.6 && b > g * 1.25) t.role = 'paint';
      else if (c[2] > 1.1 && c[1] < 0.95 && r > g * 1.8 && r > b * 1.8) { t.tail = true; t.flat = [0.6, 0.02, 0.02]; }
      if (t.role !== 'paint') t.role = 'trim';
    },
  },
  bike: {
    whole: true, traffic: true, file: 'motorbike_-_honda_cg_125.glb', turn: 90, length: 1.98, far: 5200,
    skip: ['Rubber', 'GlassTransparent', 'Speedometer', 'UnderlayLight', 'Greenlight', 'Tachometer', 'Odometer', 'Needle'],
    paint: ['MetalBody'], tail: ['RearLight'], head: ['HeadLight'],
    color: { MetalBase: '#b4b7ba', 'MetalBase.001': '#b4b7ba', DarkerEngineMetal: '#85888c', 'DarkerEngineMetal.001': '#85888c', SideBits_Labels: '#b4b7ba', LEATHER_SEAT: '#161618', HeadLight: '#ffffff', RearLight: '#c01010' },
  },
};
