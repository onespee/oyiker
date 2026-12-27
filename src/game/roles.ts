import {
  ActiveMission,
  BuildingKind,
  BuildStartChoice,
  CustomBuilding,
  CustomRoad,
  DayPhase,
  FacilityKey,
  FacilityLevels,
  PhoneMessage,
  RoleId,
  RoleProfile,
  WorldFacilities,
} from './types';

export const ROLE_LIST: RoleProfile[] = [
  {
    id: 'bapak',
    label: 'Bapak',
    shortDesc: 'Siaga gas LPG & ronda',
    outfitNote: 'Sarung kotak, peci & kumis',
    costume: {
      skin: 0xd9a679,
      shirt: 0xeef1f5,
      lower: 0x1d4e4f,
      accent: 0xc9a227,
      hair: 0x222226,
      footwear: 0x5c3d2e,
      scale: 1.0,
      isSarung: true,
      hasPeci: true,
      hasMustache: true,
      moveSpeed: 6.2,
      sprintMultiplier: 1.5,
    },
    startWallet: 55000,
    waMissionId: 'role_bapak_gas',
    roleMissionTitle: 'Beli & pasang gas LPG 3 kg',
    roleMissionHint: 'Ambil LPG di Warung lalu pasang di Rumah Anda',
    dayTitles: {
      high: 'Suami Siaga & Bapak Teladan RT 01',
      mid: 'Bapak Sarungan Penakluk Gas LPG',
      low: 'Bapak Nungguin Kopi di Poskamling',
      ghibah: 'Bintang Utama Gosip Grup Ibu-Ibu',
    },
  },
  {
    id: 'ibu',
    label: 'Ibu',
    shortDesc: 'Daster anti-julid & belanja',
    outfitNote: 'Daster bunga & tas belanja',
    costume: {
      skin: 0xe0b18a,
      shirt: 0xc85570,
      lower: 0xc85570,
      accent: 0xf4c95d,
      hair: 0x231f20,
      footwear: 0x7c4f3e,
      scale: 0.94,
      isDaster: true,
      hasShoppingBag: true,
      moveSpeed: 6.0,
      sprintMultiplier: 1.48,
    },
    startWallet: 60000,
    waMissionId: 'role_ibu_jemuran',
    roleMissionTitle: 'Angkat jemuran sebelum hujan',
    roleMissionHint: 'Cepat bereskan Jemuran Teras di depan Rumah Anda',
    dayTitles: {
      high: 'Ratu Daster & Bendahara Hati RT 01',
      mid: 'Ibu Sigap Penyelamat Jemuran',
      low: 'Ibu Santai Lupa Belanja Sayur',
      ghibah: 'Pesaing Berat Bu Loloh di Teras',
    },
  },
  {
    id: 'pak_rt',
    label: 'Pak RT',
    shortDesc: 'Pemberi tugas & pengurus RT',
    outfitNote: 'Batik rapi, peci & wibawa',
    playable: false,
    costume: {
      skin: 0xd5a276,
      shirt: 0x6c4ab6,
      lower: 0x2b2d42,
      accent: 0xf2b705,
      hair: 0x3b3b42,
      footwear: 0x3a2d24,
      scale: 1.01,
      hasPeci: true,
      hasMustache: true,
      moveSpeed: 6.1,
      sprintMultiplier: 1.46,
    },
    startWallet: 85000,
    waMissionId: 'role_pak_rt_surat',
    roleMissionTitle: 'Pantau pembangunan gang & warga',
    roleMissionHint: 'Sapa warga & pastikan Gapura/Poskamling siap',
    dayTitles: {
      high: 'Pak RT Visioner Kebanggaan Dinoyo',
      mid: 'Pengurus RT Rajin Balas Grup WA',
      low: 'Pak RT Kehabisan Tinta Stempel',
      ghibah: 'Bahan Rapat Mendadak Poskamling',
    },
  },
  {
    id: 'hansip',
    label: 'Hansip',
    shortDesc: 'Keamanan portal & ronda',
    outfitNote: 'Seragam hijau linmas & topi',
    costume: {
      skin: 0xcf9b70,
      shirt: 0x3a6b49,
      lower: 0x25422e,
      accent: 0xf2b705,
      hair: 0x222226,
      footwear: 0x1e2024,
      scale: 1.03,
      hasCapBack: true,
      hasMustache: true,
      moveSpeed: 6.6,
      sprintMultiplier: 1.58,
    },
    startWallet: 50000,
    waMissionId: 'role_hansip_patroli',
    roleMissionTitle: 'Cek keamanan gang & gapura',
    roleMissionHint: 'Keliling gang & bunyikan kentongan Poskamling',
    dayTitles: {
      high: 'Linmas Tangguh Anti-Maling Dinoyo',
      mid: 'Hansip Setia Teman Kopi Malam',
      low: 'Hansip Ketiduran di Bangku Pos',
      ghibah: 'Kena Tegur Pak Ja’i Soal Senter',
    },
  },
  {
    id: 'marbot',
    label: 'Marbot',
    shortDesc: 'Penjaga masjid & mushala',
    outfitNote: 'Koko putih, sarung & peci',
    costume: {
      skin: 0xd9a87e,
      shirt: 0xf8fafc,
      lower: 0x155e4b,
      accent: 0xd4af37,
      hair: 0x242428,
      footwear: 0x5c4033,
      scale: 0.99,
      isSarung: true,
      hasPeci: true,
      moveSpeed: 6.2,
      sprintMultiplier: 1.48,
    },
    startWallet: 45000,
    waMissionId: 'role_marbot_masjid',
    roleMissionTitle: 'Rapikan serambi masjid & sapa warga',
    roleMissionHint: 'Kunjungi Masjid/Musala dan sapa warga sekitar',
    dayTitles: {
      high: 'Penyejuk Hati & Penggerak Gang Masjid',
      mid: 'Marbot Teladan Rajin Adzan Subuh',
      low: 'Marbot Lupa Taruh Kunci Toa',
      ghibah: 'Disayang Pak Hasan & Ibu Pengajian',
    },
  },
  {
    id: 'pemuda',
    label: 'Pemuda',
    shortDesc: 'Karang taruna & lampu gang',
    outfitNote: 'Kaos santai & topi terbalik',
    costume: {
      skin: 0xdca97e,
      shirt: 0x2d6a9f,
      lower: 0x3b4252,
      accent: 0xe8a838,
      hair: 0x1c1c20,
      footwear: 0x22272e,
      scale: 1.02,
      hasCapBack: true,
      moveSpeed: 6.9,
      sprintMultiplier: 1.62,
    },
    startWallet: 40000,
    waMissionId: 'role_pemuda_lampu',
    roleMissionTitle: 'Benerin lampu gang yang kedip',
    roleMissionHint: 'Cek Tiang Lampu Gang atau bantu kerja bakti',
    dayTitles: {
      high: 'Pemuda Harapan Dinoyo RW 5',
      mid: 'Anak Karang Taruna Serba Bisa',
      low: 'Pemuda Mager Jam Tidur Siang',
      ghibah: 'Topik Favorit Bu Loloh Soal Kerja',
    },
  },
  {
    id: 'mbak',
    label: 'Mbak-mbak',
    shortDesc: 'Ambil paket COD & tepis julid',
    outfitNote: 'Blus rapi, hijab & tote bag',
    costume: {
      skin: 0xe6bb96,
      shirt: 0xe5987b,
      lower: 0x454e5d,
      accent: 0xf7e7ce,
      hair: 0x2b211d,
      footwear: 0x6b4f41,
      scale: 0.95,
      hasHijab: true,
      hasToteBag: true,
      moveSpeed: 6.5,
      sprintMultiplier: 1.54,
    },
    startWallet: 65000,
    waMissionId: 'role_mbak_paket',
    roleMissionTitle: 'Ambil paket COD nyasar',
    roleMissionHint: 'Ambil paket lalu bawa pulang ke Rumah Anda',
    dayTitles: {
      high: 'Mbak Estetik Kebal "Kapan Nikah?"',
      mid: 'Mbak Tangguh Pemburu Paket COD',
      low: 'Mbak Sibuk Lupa Balas WA RT',
      ghibah: 'Target Utama Jodoh-Jodohan Bu Nora',
    },
  },
  {
    id: 'kurir',
    label: 'Kurir',
    shortDesc: 'Antar paket lintas gang',
    outfitNote: 'Jaket oranye, topi & ransel',
    costume: {
      skin: 0xd69f73,
      shirt: 0xe86c25,
      lower: 0x2b3440,
      accent: 0xfcd34d,
      hair: 0x1e1e24,
      footwear: 0x1e2024,
      scale: 1.0,
      hasCapBack: true,
      hasBackpack: true,
      moveSpeed: 7.3,
      sprintMultiplier: 1.68,
    },
    startWallet: 55000,
    waMissionId: 'role_kurir_antar',
    roleMissionTitle: 'Antar paket kilat ke gang sempit',
    roleMissionHint: 'Gunakan Gapura & Gang baru untuk antar cepat',
    dayTitles: {
      high: 'Kurir Legenda Hafal Nomor Rumah',
      mid: 'Kurir Ramah Langganan COD Gang 18',
      low: 'Kurir Nyasar Nanya Alamat ke Bu Loloh',
      ghibah: 'Paling Dicari Ibu-Ibu Jam Siang',
    },
  },
  {
    id: 'mahasiswa',
    label: 'Mahasiswa',
    shortDesc: 'Anak kost pemburu kopi',
    outfitNote: 'Hoodie gelap & ransel kuliah',
    costume: {
      skin: 0xe2b690,
      shirt: 0x475569,
      lower: 0x1f2937,
      accent: 0x38bdf8,
      hair: 0x1a1a1f,
      footwear: 0xf1f5f9,
      scale: 0.99,
      hasBackpack: true,
      moveSpeed: 6.8,
      sprintMultiplier: 1.6,
    },
    startWallet: 30000,
    waMissionId: 'role_mhs_kopi',
    roleMissionTitle: 'Cari kopi & kenalan tetangga kost',
    roleMissionHint: 'Ngopi di Warung & sapa warga sekitar',
    dayTitles: {
      high: 'Mahasiswa Kost Paling Ramah RT 01',
      mid: 'Pejuang Skripsi Sahabat Warung',
      low: 'Anak Kost Baru Bangun Jam 2 Siang',
      ghibah: 'Kena Pantau Bu Nora Soal Jam Malam',
    },
  },
  {
    id: 'anak',
    label: 'Anak',
    shortDesc: 'Beli kecap & lari kilat',
    outfitNote: 'Postur mungil & ransel ceria',
    costume: {
      skin: 0xe0b084,
      shirt: 0xf2b705,
      lower: 0x2b50aa,
      accent: 0xd94e4e,
      hair: 0x1e1e24,
      footwear: 0xd94e4e,
      scale: 0.74,
      hasBackpack: true,
      moveSpeed: 7.2,
      sprintMultiplier: 1.65,
    },
    startWallet: 20000,
    waMissionId: 'role_anak_kecap',
    roleMissionTitle: 'Beli kecap manis di warung',
    roleMissionHint: 'Ke Warung — kembaliannya buat dompetmu!',
    dayTitles: {
      high: 'Bocah Legenda Pembeli Kecap Kilat',
      mid: 'Anak Sholeh Pengantar Rantang RT',
      low: 'Bocah Dicari Ibu Jam Maghrib',
      ghibah: 'Kena Omel Pak Ja’i Gara-gara Bola',
    },
  },
];

export const PLAYABLE_ROLES: RoleProfile[] = ROLE_LIST.filter(
  (r) => r.playable !== false
);

export const ROLES_BY_ID: Record<RoleId, RoleProfile> = Object.fromEntries(
  ROLE_LIST.map((r) => [r.id, r])
) as Record<RoleId, RoleProfile>;

export const DEFAULT_FACILITY_LEVELS: FacilityLevels = {
  musala: 1,
  poskamling: 1,
  jalan: 1,
  penerangan: 1,
  gapura: 1,
};

export interface FacilityUpgradeInfo {
  key: FacilityKey;
  label: string;
  tierNames: [string, string, string];
  costs: [number, number]; // [Lv1->Lv2, Lv2->Lv3] from Kas RT 01
  guyubBonus: [number, number];
  descNext: [string, string];
}

export const FACILITY_UPGRADES: FacilityUpgradeInfo[] = [
  {
    key: 'musala',
    label: 'Masjid / Musala',
    tierNames: ['Musala Sederhana', 'Masjid Jami', 'Masjid Agung 2 Lantai'],
    costs: [60000, 140000],
    guyubBonus: [12, 20],
    descNext: [
      'Serambi diperluas, pilar & kubah berlist emas',
      'Bangunan 2 lantai + menara tinggi berkubah emas',
    ],
  },
  {
    key: 'poskamling',
    label: 'Poskamling / Balai RT',
    tierNames: ['Pos Ronda Kayu', 'Pos & Pendopo RT', 'Balai RT 2 Lantai'],
    costs: [45000, 110000],
    guyubBonus: [10, 18],
    descNext: [
      'Lantai batu luas, papan info & lampu teras',
      'Gedung Balai RT 2 lantai dengan balkon & bendera',
    ],
  },
  {
    key: 'jalan',
    label: 'Jalan & Gang',
    tierNames: ['Gang Paving', 'Aspal & Trotoar', 'Boulevard RT'],
    costs: [40000, 95000],
    guyubBonus: [8, 16],
    descNext: [
      'Aspal mulus abu-abu + bahu trotoar rapi',
      'Aspal gelap kontras, trotoar & garis marka putih',
    ],
  },
  {
    key: 'penerangan',
    label: 'Penerangan Jalan',
    tierNames: ['Lampu Dasar', 'Lampu LED Hangat', 'PJU Boulevard'],
    costs: [35000, 85000],
    guyubBonus: [8, 15],
    descNext: [
      'Lebih banyak titik lampu hangat di gang',
      'Tiang tinggi bercabang dua, malam terang merata',
    ],
  },
  {
    key: 'gapura',
    label: 'Gapura RT',
    tierNames: ['Gapura Standar', 'Gapura Berlampu', 'Gapura Megah'],
    costs: [35000, 90000],
    guyubBonus: [10, 16],
    descNext: [
      'Bingkai emas & lentera pilar kanan-kiri',
      'Pilar ganda megah, mahkota tinggi & lampu hias',
    ],
  },
];

export const ROAD_BUILD_REWARD = 10000;

export const BUILDING_REWARDS: Record<
  BuildingKind,
  { reward: number; label: string; shortLabel: string; sender: string; guyub: number }
> = {
  house: {
    reward: 15000,
    label: 'Rumah Warga',
    shortLabel: 'Rumah',
    sender: 'Warga RT 01',
    guyub: 8,
  },
  rumah_pemain: {
    reward: 20000,
    label: 'Rumah Anda',
    shortLabel: 'Rumah Anda',
    sender: 'Keluarga',
    guyub: 10,
  },
  warung: {
    reward: 25000,
    label: 'Warung Warga',
    shortLabel: 'Warung',
    sender: 'Mba Sri',
    guyub: 12,
  },
  poskamling: {
    reward: 25000,
    label: 'Poskamling RT',
    shortLabel: 'Poskamling',
    sender: 'Pak RT 01',
    guyub: 12,
  },
  musala: {
    reward: 40000,
    label: 'Masjid / Musala',
    shortLabel: 'Masjid',
    sender: 'Takmir Masjid',
    guyub: 16,
  },
  balai_rt: {
    reward: 50000,
    label: 'Balai RT (Karambol & Catur)',
    shortLabel: 'Balai RT',
    sender: 'Pak RT 01',
    guyub: 18,
  },
  ruko: {
    reward: 45000,
    label: 'Ruko Usaha',
    shortLabel: 'Ruko',
    sender: 'Pengusaha RT',
    guyub: 12,
  },
  gapura: {
    reward: 30000,
    label: 'Gapura Merah-Putih',
    shortLabel: 'Gapura',
    sender: 'Pak RT 01',
    guyub: 14,
  },
  billboard: {
    reward: 20000,
    label: 'Billboard Jalan',
    shortLabel: 'Billboard',
    sender: 'Karang Taruna',
    guyub: 8,
  },
  minimarket: {
    reward: 75000,
    label: 'Indomaret',
    shortLabel: 'Indomaret',
    sender: 'Pak RW 05',
    guyub: 16,
  },
};

export interface BuildStartOption {
  id: BuildStartChoice;
  label: string;
  reward: number;
}

export const BUILD_START_OPTIONS: BuildStartOption[] = [
  { id: 'rumah_pemain', label: 'Rumah Anda', reward: BUILDING_REWARDS.rumah_pemain.reward },
  { id: 'house', label: 'Rumah Warga', reward: BUILDING_REWARDS.house.reward },
  { id: 'road', label: 'Jalan Gang', reward: ROAD_BUILD_REWARD },
  { id: 'warung', label: 'Warung', reward: BUILDING_REWARDS.warung.reward },
  { id: 'poskamling', label: 'Poskamling', reward: BUILDING_REWARDS.poskamling.reward },
  { id: 'musala', label: 'Masjid', reward: BUILDING_REWARDS.musala.reward },
  { id: 'balai_rt', label: 'Balai RT', reward: BUILDING_REWARDS.balai_rt.reward },
  { id: 'minimarket', label: 'Indomaret', reward: BUILDING_REWARDS.minimarket.reward },
  { id: 'gapura', label: 'Gapura', reward: BUILDING_REWARDS.gapura.reward },
  { id: 'billboard', label: 'Billboard', reward: BUILDING_REWARDS.billboard.reward },
  { id: 'ruko', label: 'Ruko', reward: BUILDING_REWARDS.ruko.reward },
  { id: 'explore', label: 'Keliling dulu', reward: 0 },
];

export interface BuildOrderItem {
  id: string;
  target: BuildStartChoice;
  title: string;
  sender: string;
  reward: number;
  completed: boolean;
}

export function getBuildOrders(facilities: WorldFacilities): BuildOrderItem[] {
  return [
    {
      id: 'order_home',
      target: 'rumah_pemain',
      title: 'Bangun Rumah Anda',
      sender: 'Keluarga',
      reward: BUILDING_REWARDS.rumah_pemain.reward,
      completed: facilities.hasPlayerHome,
    },
    {
      id: 'order_house',
      target: 'house',
      title: 'Bangun Rumah Warga',
      sender: 'Pak RT 01',
      reward: BUILDING_REWARDS.house.reward,
      completed: facilities.hasHouse,
    },
    {
      id: 'order_warung',
      target: 'warung',
      title: 'Bangun Warung Warga',
      sender: 'Mba Sri',
      reward: BUILDING_REWARDS.warung.reward,
      completed: facilities.hasWarung,
    },
    {
      id: 'order_poskamling',
      target: 'poskamling',
      title: 'Bangun Poskamling RT',
      sender: 'Pak Ja’i',
      reward: BUILDING_REWARDS.poskamling.reward,
      completed: facilities.hasPoskamling,
    },
    {
      id: 'order_musala',
      target: 'musala',
      title: 'Bangun Masjid / Musala',
      sender: 'Takmir Masjid',
      reward: BUILDING_REWARDS.musala.reward,
      completed: facilities.hasMusala,
    },
    {
      id: 'order_gapura',
      target: 'gapura',
      title: 'Pasang Gapura Merah-Putih',
      sender: 'Pak RT 01',
      reward: BUILDING_REWARDS.gapura.reward,
      completed: facilities.hasGapura,
    },
    {
      id: 'order_minimarket',
      target: 'minimarket',
      title: 'Bangun Indomaret',
      sender: 'Pak RW 05',
      reward: BUILDING_REWARDS.minimarket.reward,
      completed: facilities.hasMinimarket,
    },
    {
      id: 'order_billboard',
      target: 'billboard',
      title: 'Pasang Billboard Jalan',
      sender: 'Karang Taruna',
      reward: BUILDING_REWARDS.billboard.reward,
      completed: facilities.hasBillboard,
    },
    {
      id: 'order_ruko',
      target: 'ruko',
      title: 'Bangun Ruko Usaha',
      sender: 'Pengusaha RT',
      reward: BUILDING_REWARDS.ruko.reward,
      completed: facilities.hasRuko,
    },
  ];
}

export function getBuildCommissionWa(
  facilities: WorldFacilities,
  timeText: string,
  sentKeys: Set<string>
): { key: string; message: PhoneMessage } | null {
  const candidates: Array<{
    key: string;
    needed: boolean;
    target: BuildingKind;
    sender: string;
    senderRole: string;
    text: string;
  }> = [
    {
      key: 'comm_house',
      needed: !facilities.hasHouse,
      target: 'house',
      sender: 'Bu Loloh',
      senderRole: 'Warga RT 01',
      text: 'Tolong bantu bangun Rumah Warga satu dong di dekat gang! Nanti ada uang saku Rp 15rb buat kamu.',
    },
    {
      key: 'comm_minimarket',
      needed: !facilities.hasMinimarket && facilities.buildingCount >= 1,
      target: 'minimarket',
      sender: 'Pak RW 05',
      senderRole: 'Pengurus RW',
      text: 'Ada permintaan warga nih: bisa tolong bangun Indomaret di pinggir jalan? Upah uang sakunya besar lho, Rp 75rb!',
    },
    {
      key: 'comm_ruko',
      needed: !facilities.hasRuko && facilities.buildingCount >= 2,
      target: 'ruko',
      sender: 'Pengusaha RT',
      senderRole: 'Warga Dinoyo',
      text: 'Lagi butuh Ruko usaha di depan gang nih. Kalau kamu bantu bangun, saya kasih uang saku Rp 45rb.',
    },
    {
      key: 'comm_billboard',
      needed: !facilities.hasBillboard && facilities.buildingCount >= 2,
      target: 'billboard',
      sender: 'Karang Taruna',
      senderRole: 'Pemuda RT 01',
      text: 'Yuk pasang Billboard di pinggir jalan biar warga bisa pajang gambar sendiri! Uang sakunya Rp 20rb.',
    },
  ];

  const pick = candidates.find((c) => c.needed && !sentKeys.has(c.key));
  if (!pick) return null;

  const rewardLabel = `Rp ${BUILDING_REWARDS[pick.target].reward / 1000}rb`;
  return {
    key: pick.key,
    message: {
      id: `wa_${pick.key}_${Date.now()}`,
      sender: pick.sender,
      senderRole: pick.senderRole,
      channel: 'pribadi',
      text: pick.text,
      timeText,
      unread: true,
      replies: [
        {
          id: 'take_job',
          label: `Siap bangun! (+${rewardLabel})`,
          playerText: `Siap ${pick.sender}, saya buka peta untuk bangun ${BUILDING_REWARDS[pick.target].label}!`,
          botReply: `Mantap! Begitu terpasang, uang saku ${rewardLabel} langsung masuk dompet (ingat potongan 10% kas RT tiap bulan ya).`,
          delta: { guyub: 4 },
          openBuildTarget: pick.target,
        },
        {
          id: 'later_job',
          label: 'Nanti dulu, masih keliling',
          playerText: 'Oke disimpan dulu ya, nanti saya kabari.',
          botReply: 'Siap, kapan saja luang langsung buka Peta aja.',
        },
      ],
    },
  };
}

export function getMonthFromDay(day: number): number {
  return Math.floor((Math.max(1, day) - 1) / 30) + 1;
}

export function getDayInMonth(day: number): number {
  return ((Math.max(1, day) - 1) % 30) + 1;
}

export function calculateMonthlyRtDues(dompet: number): number {
  return Math.max(0, Math.round(dompet * 0.1));
}

export function computeWorldFacilities(
  roads: CustomRoad[],
  buildings: CustomBuilding[]
): WorldFacilities {
  const kinds = new Set(buildings.map((b) => b.kind));
  return {
    roadCount: roads.length,
    buildingCount: buildings.length,
    hasHouse: kinds.has('house'),
    hasPlayerHome: kinds.has('rumah_pemain'),
    hasWarung: kinds.has('warung'),
    hasPoskamling: kinds.has('poskamling'),
    hasMusala: kinds.has('musala'),
    hasBalaiRt: kinds.has('balai_rt'),
    hasGapura: kinds.has('gapura'),
    hasMinimarket: kinds.has('minimarket'),
    hasBillboard: kinds.has('billboard'),
    hasRuko: kinds.has('ruko'),
  };
}

function makeBuildMission(
  target: NonNullable<ActiveMission['buildTarget']>,
  customHint?: string
): ActiveMission {
  switch (target) {
    case 'road':
      return {
        id: 'build_gang',
        title: 'Gambar gang pertama dulu',
        hint: customHint ?? 'Buka Peta → mulai dari Gang Masjid atau Gang 18 sesuai peta.',
        phase: 'pagi',
        progress: 0,
        goal: 1,
        completed: false,
        kind: 'build',
        buildTarget: 'road',
        reward: { guyub: 12, kasRT01: 15000, ghibah: -4 },
      };
    case 'poskamling':
      return {
        id: 'build_poskamling',
        title: 'Bangun Poskamling RT',
        hint: customHint ?? 'Pak RT butuh Poskamling buat kumpul warga & ronda malam.',
        phase: 'malam',
        progress: 0,
        goal: 1,
        completed: false,
        kind: 'build',
        buildTarget: 'poskamling',
        reward: { guyub: 16, kasRT01: 20000, ghibah: -8 },
      };
    case 'warung':
      return {
        id: 'build_warung',
        title: 'Bangun Warung Warga',
        hint:
          customHint ??
          'Tugas beli LPG, kecap manis, & ngopi baru terbuka setelah ada warung.',
        phase: 'siang',
        progress: 0,
        goal: 1,
        completed: false,
        kind: 'build',
        buildTarget: 'warung',
        reward: { guyub: 15, kasRT01: 15000, dompet: 10000 },
      };
    case 'musala':
      return {
        id: 'build_musala',
        title: 'Bangun Masjid / Musala',
        hint: customHint ?? 'Warga butuh tempat ibadah di sisi Gang Masjid.',
        phase: 'pagi',
        progress: 0,
        goal: 1,
        completed: false,
        kind: 'build',
        buildTarget: 'musala',
        reward: { guyub: 20, kasRT01: 25000, ghibah: -10 },
      };
    case 'rumah_pemain':
      return {
        id: 'build_rumah',
        title: 'Bangun Rumah Anda dulu',
        hint: customHint ?? 'Buka Peta → pilih jenis Rumah Anda agar punya alamat pulang.',
        phase: 'siang',
        progress: 0,
        goal: 1,
        completed: false,
        kind: 'build',
        buildTarget: 'rumah_pemain',
        reward: { guyub: 14, kasRT01: 10000, dompet: 8000 },
      };
    case 'balai_rt':
      return {
        id: 'build_balai_rt',
        title: 'Bangun Balai RT',
        hint: customHint ?? 'Bangun Balai RT untuk main Karambol, Catur, & kumpul warga.',
        phase: 'sore',
        progress: 0,
        goal: 1,
        completed: false,
        kind: 'build',
        buildTarget: 'balai_rt',
        reward: { guyub: 18, kasRT01: 25000, ghibah: -8 },
      };
    case 'gapura':
      return {
        id: 'build_gapura',
        title: 'Pasang Gapura Merah-Putih',
        hint: customHint ?? 'Pasang di pintu masuk gang biar Dinoyo RT 1 makin gagah.',
        phase: 'pagi',
        progress: 0,
        goal: 1,
        completed: false,
        kind: 'build',
        buildTarget: 'gapura',
        reward: { guyub: 16, kasRT01: 20000, ghibah: -6 },
      };
  }
}

export function createDailyMissions(
  role: RoleId,
  facilities?: WorldFacilities
): ActiveMission[] {
  const f: WorldFacilities = facilities ?? {
    roadCount: 0,
    buildingCount: 0,
    hasHouse: false,
    hasPlayerHome: false,
    hasWarung: false,
    hasPoskamling: false,
    hasMusala: false,
    hasBalaiRt: false,
    hasGapura: false,
    hasMinimarket: false,
    hasBillboard: false,
    hasRuko: false,
  };

  const profile = ROLES_BY_ID[role];
  const list: ActiveMission[] = [];
  const pushUnique = (m: ActiveMission) => {
    if (!list.some((existing) => existing.id === m.id)) {
      list.push(m);
    }
  };

  // Slot 1: Infrastruktur kampung sesuai kondisi lahan
  if (f.roadCount === 0) {
    pushUnique(makeBuildMission('road'));
  } else if (!f.hasMusala) {
    pushUnique(makeBuildMission('musala'));
  } else if (!f.hasGapura) {
    pushUnique(makeBuildMission('gapura'));
  } else {
    pushUnique({
      id: 'kerja_bakti_got',
      title: 'Kerja bakti & rapikan gang',
      hint: 'Kampung sudah lengkap — jaga kebersihan & bantu warga sekitar',
      phase: 'pagi',
      targetAnchorId: 'got_1',
      progress: 0,
      goal: 3,
      completed: false,
      kind: 'got',
      reward: { guyub: 18, ghibah: -10, kasRT01: 20000, dompet: 10000 },
    });
  }

  // Slot 2: Tugas peran — HANYA muncul jika bangunan pendukungnya sudah ada!
  const makeRoleMission = (targetAnchorId?: ActiveMission['targetAnchorId']): ActiveMission => ({
    id: profile.waMissionId,
    title: profile.roleMissionTitle,
    hint: profile.roleMissionHint,
    phase: 'siang',
    targetAnchorId,
    progress: 0,
    goal: 1,
    completed: false,
    kind: 'role_wa',
    reward:
      role === 'anak'
        ? { guyub: 12, dompet: 12000, ghibah: -6 }
        : { guyub: 14, dompet: 15000, ghibah: -8, kasRT01: 5000 },
  });

  switch (role) {
    case 'bapak':
      if (!f.hasWarung) {
        pushUnique(
          makeBuildMission(
            'warung',
            'Belum ada warung — tugas beli gas LPG baru muncul setelah ada Warung.'
          )
        );
      } else if (!f.hasPlayerHome) {
        pushUnique(
          makeBuildMission(
            'rumah_pemain',
            'Warung sudah ada! Bangun Rumah Anda biar bisa pasang gas LPG di dapur.'
          )
        );
      } else {
        pushUnique(makeRoleMission('warung_sri'));
      }
      break;
    case 'anak':
      if (!f.hasWarung) {
        pushUnique(
          makeBuildMission(
            'warung',
            'Belum ada warung — tugas beli kecap baru muncul setelah ada Warung.'
          )
        );
      } else if (!f.hasPlayerHome) {
        pushUnique(
          makeBuildMission(
            'rumah_pemain',
            'Warung sudah ada! Bangun Rumah Anda buat antar kecap ke Ibu.'
          )
        );
      } else {
        pushUnique(makeRoleMission('warung_sri'));
      }
      break;
    case 'mahasiswa':
      if (!f.hasWarung) {
        pushUnique(
          makeBuildMission(
            'warung',
            'Belum ada warung buat ngopi! Bangun Warung warga dulu.'
          )
        );
      } else {
        pushUnique(makeRoleMission('warung_sri'));
      }
      break;
    case 'ibu':
      if (!f.hasPlayerHome) {
        pushUnique(
          makeBuildMission(
            'rumah_pemain',
            'Tugas angkat jemuran muncul setelah Rumah Anda berdiri.'
          )
        );
      } else {
        pushUnique(makeRoleMission('jemuran'));
      }
      break;
    case 'mbak':
      if (!f.hasPlayerHome) {
        pushUnique(
          makeBuildMission(
            'rumah_pemain',
            'Bangun Rumah Anda dulu biar paket COD punya alamat tujuan.'
          )
        );
      } else {
        pushUnique(makeRoleMission('paket_cod'));
      }
      break;
    case 'marbot':
      if (!f.hasMusala) {
        pushUnique(
          makeBuildMission(
            'musala',
            'Belum ada Masjid/Musala — bangun dulu di sisi Gang Masjid.'
          )
        );
      } else {
        pushUnique(makeRoleMission('musala'));
      }
      break;
    case 'hansip':
      if (!f.hasPoskamling) {
        pushUnique(
          makeBuildMission(
            'poskamling',
            'Belum ada Poskamling buat patroli & kentongan! Bangun dulu yuk.'
          )
        );
      } else {
        pushUnique(makeRoleMission('poskamling'));
      }
      break;
    case 'pak_rt':
      if (f.roadCount === 0) {
        pushUnique(makeBuildMission('road'));
      } else if (!f.hasGapura) {
        pushUnique(makeBuildMission('gapura'));
      } else {
        pushUnique(makeRoleMission('poskamling'));
      }
      break;
    case 'kurir':
      if (f.roadCount === 0) {
        pushUnique(makeBuildMission('road'));
      } else if (f.buildingCount < 2) {
        pushUnique(
          makeBuildMission(
            'rumah_pemain',
            'Bangun rumah & fasilitas warga dulu biar kurir punya alamat antar.'
          )
        );
      } else {
        pushUnique(makeRoleMission('paket_cod'));
      }
      break;
    case 'pemuda':
      if (f.roadCount === 0) {
        pushUnique(makeBuildMission('road'));
      } else {
        pushUnique(makeRoleMission('lampu_gang'));
      }
      break;
  }

  // Slot 3: Pastikan selalu ada tugas sosial (warga selalu ada di kampung)
  pushUnique({
    id: 'hadapi_julid',
    title: 'Obrolan santai dengan warga',
    hint: 'Ngobrol bercabang dengan minimal 2 warga kampung',
    phase: 'sore',
    targetNpcId: 'bu_loloh',
    progress: 0,
    goal: 2,
    completed: false,
    kind: 'julid',
    reward: { guyub: 12, ghibah: -8, dompet: 5000 },
  });

  // Slot 4: Keamanan / Poskamling
  if (!f.hasPoskamling) {
    pushUnique(makeBuildMission('poskamling'));
  } else {
    pushUnique({
      id: 'ronda_malam',
      title: 'Ronda & pukul kentongan',
      hint: 'Patroli gang lalu bunyikan kentongan Poskamling',
      phase: 'malam',
      targetAnchorId: 'poskamling',
      progress: 0,
      goal: 3,
      completed: false,
      kind: 'ronda',
      reward: { guyub: 20, ghibah: -12, kasRT01: 15000, dompet: 15000 },
    });
  }

  return list;
}

export function getPakRtGuidanceWa(
  facilities: WorldFacilities,
  timeText: string
): { key: string; message: PhoneMessage } | null {
  if (facilities.roadCount === 0 && facilities.buildingCount === 0) {
    return {
      key: 'guide_empty',
      message: {
        id: 'wa_rt_guide_empty',
        sender: 'Pak RT 01',
        senderRole: 'Pengurus Kampung',
        channel: 'pribadi',
        text: 'Assalamualaikum! Lahan Dinoyo RT 1 masih kosong nih. Kita mulai dari sisi mana dulu? Saran saya gambar Gang Masjid atau Gang 18 dulu lewat tombol Peta, nanti baru kita isi Poskamling, Warung, sama Masjid.',
        timeText,
        unread: true,
        replies: [
          {
            id: 'gang_masjid',
            label: 'Mulai dari sisi Gang Masjid',
            playerText: 'Siap Pak RT, kita buka sisi Gang Masjid dulu!',
            botReply: 'Mantap! Nanti dekat situ enak buat taruh Masjid/Musala dan Poskamling.',
            delta: { guyub: 5, ghibah: -3 },
          },
          {
            id: 'gang_18',
            label: 'Mulai dari sisi Gang 18',
            playerText: 'Gas Pak RT, saya gambar Gang 18 dulu!',
            botReply: 'Boleh banget! Dekat situ strategis buat deretan rumah & Warung warga.',
            delta: { guyub: 5, ghibah: -2 },
          },
        ],
      },
    };
  }

  if (facilities.roadCount === 0 && facilities.buildingCount > 0) {
    return {
      key: 'guide_need_road',
      message: {
        id: 'wa_rt_guide_road',
        sender: 'Pak RT 01',
        senderRole: 'Pengurus Kampung',
        channel: 'pribadi',
        text: 'Bangunannya sudah mulai berdiri, tapi jalan gangnya belum digambar nih. Buka Peta lalu tarik garis Gang biar warga gampang lewat!',
        timeText,
        unread: true,
        replies: [
          {
            id: 'ok_road',
            label: 'Siap, segera gambar gang',
            playerText: 'Oke Pak RT, langsung saya rapikan akses gangnya.',
            botReply: 'Sip! Jangan lupa lebar gang cukup buat warga & motor ya.',
            delta: { guyub: 4 },
          },
        ],
      },
    };
  }

  if (!facilities.hasPoskamling) {
    return {
      key: 'guide_poskamling',
      message: {
        id: 'wa_rt_guide_poskamling',
        sender: 'Pak RT 01',
        senderRole: 'Pengurus Kampung',
        channel: 'pribadi',
        text: 'Alhamdulillah gang sudah kebentuk! Kita perlu ada Poskamling nih buat ronda malam & kumpul warga. Coba taruh di pertigaan gang ya.',
        timeText,
        unread: true,
        replies: [
          {
            id: 'ok_pos',
            label: 'Siap bangun Poskamling',
            playerText: 'Oke Pak RT, saya bangun Poskamling sekarang!',
            botReply: 'Jos! Nanti Pak Ja’i langsung semangat jaga kentongan di situ.',
            delta: { guyub: 6, ghibah: -4 },
          },
        ],
      },
    };
  }

  if (!facilities.hasWarung) {
    return {
      key: 'guide_warung',
      message: {
        id: 'wa_rt_guide_warung',
        sender: 'Pak RT 01',
        senderRole: 'Pengurus Kampung',
        channel: 'pribadi',
        text: 'Warga mulai butuh tempat beli gas LPG, kecap manis, sama kopi hangat nih. Kita perlu ada Warung warga biar tugas harian mulai jalan!',
        timeText,
        unread: true,
        replies: [
          {
            id: 'ok_warung',
            label: 'Otw bangun Warung!',
            playerText: 'Siap Pak, segera saya buka Warung warga.',
            botReply: 'Mantap! Mba Sri pasti senang nggak perlu dorong termos keliling lagi.',
            delta: { guyub: 6, ghibah: -3 },
          },
        ],
      },
    };
  }

  if (!facilities.hasMusala) {
    return {
      key: 'guide_musala',
      message: {
        id: 'wa_rt_guide_musala',
        sender: 'Pak RT 01',
        senderRole: 'Pengurus Kampung',
        channel: 'pribadi',
        text: 'Gang sudah hidup nih! Kita perlu ada Masjid atau Musala di sisi Gang Masjid biar suasana makin adem & pengajian warga bisa jalan.',
        timeText,
        unread: true,
        replies: [
          {
            id: 'ok_musala',
            label: 'Siap bangun Masjid/Musala',
            playerText: 'InsyaAllah siap Pak RT, saya carikan lahan terbaiknya.',
            botReply: 'Alhamdulillah, semoga RT 1 / RW 5 makin guyub dan berkah.',
            delta: { guyub: 8, ghibah: -5 },
          },
        ],
      },
    };
  }

  if (!facilities.hasPlayerHome) {
    return {
      key: 'guide_rumah',
      message: {
        id: 'wa_rt_guide_rumah',
        sender: 'Pak RT 01',
        senderRole: 'Pengurus Kampung',
        channel: 'pribadi',
        text: 'Fasilitas umum sudah mantap! Jangan lupa bangun Rumah Anda sendiri di peta ya biar punya alamat jelas buat pulang, jemuran, & paket COD.',
        timeText,
        unread: true,
        replies: [
          {
            id: 'ok_home',
            label: 'Siap bangun Rumah Anda',
            playerText: 'Oke Pak RT, saya pilih kavling buat rumah dulu.',
            botReply: 'Sip, nanti tetangga langsung pada mampir silaturahmi!',
            delta: { guyub: 5 },
          },
        ],
      },
    };
  }

  if (!facilities.hasGapura) {
    return {
      key: 'guide_gapura',
      message: {
        id: 'wa_rt_guide_gapura',
        sender: 'Pak RT 01',
        senderRole: 'Pengurus Kampung',
        channel: 'pribadi',
        text: 'Tinggal satu pemanis lagi nih! Yuk pasang Gapura merah-putih di pintu masuk gang biar Dinoyo RT 1 / RW 5 makin gagah.',
        timeText,
        unread: true,
        replies: [
          {
            id: 'ok_gapura',
            label: 'Pasang Gapura sekarang!',
            playerText: 'Siap Pak RT, biar kampung makin keren difoto.',
            botReply: 'Mantap! Kalau sudah terpasang, tambah juga Billboard atau Indomaret sesukamu.',
            delta: { guyub: 6, ghibah: -4 },
          },
        ],
      },
    };
  }

  return null;
}

export function getRoleWaMessage(
  role: RoleId,
  timeText: string,
  facilities?: WorldFacilities
): PhoneMessage | null {
  if (facilities) {
    if ((role === 'bapak' || role === 'anak' || role === 'mahasiswa') && !facilities.hasWarung) {
      return null;
    }
    if ((role === 'bapak' || role === 'anak' || role === 'ibu' || role === 'mbak') && !facilities.hasPlayerHome) {
      return null;
    }
    if (role === 'marbot' && !facilities.hasMusala) {
      return null;
    }
    if (role === 'hansip' && !facilities.hasPoskamling) {
      return null;
    }
  }

  const id = `wa_role_${role}_${Date.now()}`;
  switch (role) {
    case 'bapak':
      return {
        id,
        sender: 'Istri Tersayang',
        senderRole: 'Rumah',
        channel: 'pribadi',
        text: 'Yah, gas LPG di dapur habis pas lagi numis kangkung! Beli melon ijo di Warung terus langsung pasang ya.',
        timeText,
        unread: true,
        missionId: 'role_bapak_gas',
        replies: [
          {
            id: 'ok',
            label: 'Siap Bun, OTW',
            playerText: 'Siap Bun, meluncur sekarang!',
            botReply: 'Makasih Yah, nanti tak bikinin kopi item sekalian.',
            delta: { guyub: 6, ghibah: -4 },
            activateMissionId: 'role_bapak_gas',
          },
          {
            id: 'later',
            label: 'Bentar nanggung',
            playerText: 'Bentar Bun, masih ngopi sama Pak Ja’i.',
            botReply: 'Halah, kalau kangkungnya gosong bapak yang makan sendiri ya!',
            delta: { ghibah: 6 },
            activateMissionId: 'role_bapak_gas',
          },
        ],
      };
    case 'ibu':
      return {
        id,
        sender: 'Ayah (Suami)',
        senderRole: 'Rumah',
        channel: 'pribadi',
        text: 'Bu, langit Dinoyo udah gelap banget! Jemuran di teras depan belum diangkat tuh.',
        timeText,
        unread: true,
        missionId: 'role_ibu_jemuran',
        replies: [
          {
            id: 'ok',
            label: 'Iya ini lari!',
            playerText: 'Waduh iya Yah, ini otw angkat jemuran!',
            botReply: 'Mantap Bu, jangan kepancing gosip Bu Loloh dulu ya.',
            delta: { guyub: 6, ghibah: -3 },
            activateMissionId: 'role_ibu_jemuran',
          },
          {
            id: 'sarc',
            label: 'Ayah kok nggak bantu?',
            playerText: 'Bapak sendiri di rumah kok malah WA?',
            botReply: 'Hehe bapak lagi pegang HP sambil nyari sandal nih Bu.',
            delta: { ghibah: 5, dompet: 5000 },
            activateMissionId: 'role_ibu_jemuran',
          },
        ],
      };
    case 'pak_rt':
      return {
        id,
        sender: 'Sekretaris RW 05',
        senderRole: 'Pengurus RW',
        channel: 'pribadi',
        text: facilities?.hasGapura && facilities?.hasPoskamling
          ? 'Pak RT, warga senang banget Gapura & Poskamling sudah berdiri rapi! Yuk keliling sapa warga.'
          : 'Pak RT, warga nanyain posisi Gapura sama Poskamling baru. Kalau sudah berdiri di peta kabari ya!',
        timeText,
        unread: true,
        missionId: 'role_pak_rt_surat',
        replies: [
          {
            id: 'ok',
            label: 'Siap, langsung dipantau',
            playerText: 'Aman Pak, kita rapikan gang & gapura hari ini.',
            botReply: 'Mantap! Dinoyo RT 1 memang selalu kompak.',
            delta: { guyub: 8, kasRT01: 10000 },
            activateMissionId: 'role_pak_rt_surat',
          },
          {
            id: 'joke',
            label: 'Tunggu kopi poskamling',
            playerText: 'Beres Pak, asal gorengannya nggak habis duluan.',
            botReply: 'Haha siap, nanti tak titipin ke Mba Sri!',
            delta: { ghibah: 3 },
            activateMissionId: 'role_pak_rt_surat',
          },
        ],
      };
    case 'hansip':
      return {
        id,
        sender: 'Pak RT 01',
        senderRole: 'Pengurus Kampung',
        channel: 'pribadi',
        text: 'Pak Hansip, tolong keliling cek keamanan gang & Poskamling malam ini. Senter jangan sampai habis baterai ya.',
        timeText,
        unread: true,
        missionId: 'role_hansip_patroli',
        replies: [
          {
            id: 'ok',
            label: 'Siap laksanakan!',
            playerText: 'Aman terkendali Pak, saya patroli sekarang.',
            botReply: 'Mantap! Nanti kopi itemnya dibayarin kas RT.',
            delta: { guyub: 8, ghibah: -4 },
            activateMissionId: 'role_hansip_patroli',
          },
          {
            id: 'joke',
            label: 'Siap asal nggak ketemu kucing',
            playerText: 'Siap Pak, yang penting kucing oren nggak ngagetin lagi.',
            botReply: 'Wkwk kucing itu malah lebih rajin ronda daripada warga.',
            delta: { ghibah: 3 },
            activateMissionId: 'role_hansip_patroli',
          },
        ],
      };
    case 'marbot':
      return {
        id,
        sender: 'Takmir Masjid',
        senderRole: 'Gang Masjid',
        channel: 'pribadi',
        text: 'Assalamualaikum, serambi masjid mau dipakai pengajian sore. Tolong bantu sapa warga sekitar ya.',
        timeText,
        unread: true,
        missionId: 'role_marbot_masjid',
        replies: [
          {
            id: 'ok',
            label: 'Waalaikumsalam, siap!',
            playerText: 'InsyaAllah siap, segera saya rapikan.',
            botReply: 'Barakallah, semoga gang kita makin adem & guyub.',
            delta: { guyub: 10, ghibah: -6 },
            activateMissionId: 'role_marbot_masjid',
          },
          {
            id: 'ask',
            label: 'Snacknya aman?',
            playerText: 'Siap Pak, lemper sama teh hangat udah dipesan?',
            botReply: 'Hehe udah diurus Ibu-ibu PKK, tenang aja.',
            delta: { guyub: 4 },
            activateMissionId: 'role_marbot_masjid',
          },
        ],
      };
    case 'kurir':
      return {
        id,
        sender: 'Admin Ekspedisi',
        senderRole: 'Kantor Paket',
        channel: 'pribadi',
        text: facilities && facilities.buildingCount < 2
          ? 'Mas Kurir, alamat di gang ini masih sedikit. Bantu bangun rumah warga dulu biar paket gampang diantar!'
          : 'Mas Kurir, ada paket COD buat warga dekat Gang 18 & Gang Masjid. Hati-hati lihat gapura ya!',
        timeText,
        unread: true,
        missionId: 'role_kurir_antar',
        replies: [
          {
            id: 'ok',
            label: 'Otw Mas, hafal gang!',
            playerText: 'Aman, saya udah hafal seluk-beluk gang sini.',
            botReply: 'Gas pol, bonus bintang 5 kalau cepat!',
            delta: { guyub: 6, dompet: 5000 },
            activateMissionId: 'role_kurir_antar',
          },
          {
            id: 'ask',
            label: 'Tanya rumah dulu',
            playerText: 'Rumahnya sebelah warung atau masjid ya?',
            botReply: 'Cek label bangunan di peta kampung aja biar akurat!',
            delta: { ghibah: 2 },
            activateMissionId: 'role_kurir_antar',
          },
        ],
      };
    case 'mahasiswa':
      return {
        id,
        sender: 'Teman Kost',
        senderRole: 'Kost Putra/Putri',
        channel: 'pribadi',
        text: 'Bro, Wi-Fi kost lemot lagi nih. Yuk nongkrong ngopi di warung sambil kenalan sama warga biar nggak dikira penyusup!',
        timeText,
        unread: true,
        missionId: 'role_mhs_kopi',
        replies: [
          {
            id: 'ok',
            label: 'Gas, sekalian gorengan!',
            playerText: 'Mantap, meluncur ke warung sekarang.',
            botReply: 'Titip es kopi susu satu ya, nanti tak ganti pas kiriman turun.',
            delta: { guyub: 6, ghibah: -3 },
            activateMissionId: 'role_mhs_kopi',
          },
          {
            id: 'broke',
            label: 'Akhir bulan nih...',
            playerText: 'Dompet tipis bro, cukup numpang nyapa aja dulu.',
            botReply: 'Sama dong wkwk yang penting muka kita dikenal Pak RT.',
            delta: { ghibah: 4 },
            activateMissionId: 'role_mhs_kopi',
          },
        ],
      };
    case 'pemuda':
      return {
        id,
        sender: 'Pak RT 01',
        senderRole: 'Pengurus Kampung',
        channel: 'pribadi',
        text:
          facilities && facilities.roadCount === 0
            ? 'Mas, gangnya belum ada nih! Yuk bantu gambar gang dulu lewat Peta, nanti baru kita pasang lampu.'
            : 'Mas, tiang lampu di tengah gang kedip-kedip kayak disko. Bisa tolong cek sebentar sebelum malam?',
        timeText,
        unread: true,
        missionId: 'role_pemuda_lampu',
        replies: [
          {
            id: 'ok',
            label: 'Siap Pak RT',
            playerText: 'Aman Pak, tak cek sekarang.',
            botReply: 'Nah gitu dong, warga muda andalan Dinoyo!',
            delta: { guyub: 8, ghibah: -4 },
            activateMissionId: 'role_pemuda_lampu',
          },
          {
            id: 'joke',
            label: 'Biar seru Pak',
            playerText: 'Lho malah estetik kayak kafe Pak?',
            botReply: 'Wah jangan sampai Bu Nora komplain dikira diskotek ya.',
            delta: { ghibah: 4 },
            activateMissionId: 'role_pemuda_lampu',
          },
        ],
      };
    case 'mbak':
      return {
        id,
        sender: 'Kurir Paket COD',
        senderRole: 'Ekspedisi',
        channel: 'pribadi',
        text: 'Permisi Mbak, rumah kosong jadi paket COD saya titip di pagar Bu Nora ya. Sudah dibayar pas kok.',
        timeText,
        unread: true,
        missionId: 'role_mbak_paket',
        replies: [
          {
            id: 'ok',
            label: 'Terima kasih Mas',
            playerText: 'Oke Mas, segera saya ambil sebelum di-unboxing Bu Nora.',
            botReply: 'Siap Mbak, hati-hati ditanya harga barangnya haha.',
            delta: { guyub: 5, ghibah: -3 },
            activateMissionId: 'role_mbak_paket',
          },
          {
            id: 'panic',
            label: 'Waduh jangan situ!',
            playerText: 'Waduh Mas, alamat jadi topik gosip seminggu itu.',
            botReply: 'Maaf Mbak udah terlanjur difoto bukti kirim 😅',
            delta: { ghibah: 7 },
            activateMissionId: 'role_mbak_paket',
          },
        ],
      };
    case 'anak':
      return {
        id,
        sender: 'Ibu Tercinta',
        senderRole: 'Rumah',
        channel: 'pribadi',
        text: 'Dek, tolong beliin kecap manis di Warung ya! Kembaliannya boleh buat jajan kamu.',
        timeText,
        unread: true,
        missionId: 'role_anak_kecap',
        replies: [
          {
            id: 'ok',
            label: 'Siap Bu! Meluncur',
            playerText: 'Asik! Otw beli kecap sekarang Bu.',
            botReply: 'Jangan lupa nyapa Pak Ja’i biar nggak diomelin.',
            delta: { guyub: 7, dompet: 5000 },
            activateMissionId: 'role_anak_kecap',
          },
          {
            id: 'bonus',
            label: 'Kembaliannya aman?',
            playerText: 'Beneran ya Bu? Nggak diminta balik?',
            botReply: 'Iya, asal langsung balik nggak main bola dulu.',
            delta: { ghibah: 3 },
            activateMissionId: 'role_anak_kecap',
          },
        ],
      };
  }
}

export function getPhaseLabel(phase: DayPhase): string {
  switch (phase) {
    case 'pagi':
      return 'Pagi';
    case 'siang':
      return 'Siang';
    case 'sore':
      return 'Sore';
    case 'malam':
      return 'Malam';
  }
}

export function getActiveMissionHint(
  missions: ActiveMission[],
  phase: DayPhase
): ActiveMission | null {
  const inPhase = missions.find((m) => !m.completed && m.phase === phase);
  if (inPhase) return inPhase;
  return missions.find((m) => !m.completed) ?? null;
}
