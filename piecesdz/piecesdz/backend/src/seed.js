// Demo data only: the stores below are fictional and the prices are rough
// estimates in DZD, so the app has something to show before real stores join.
import { pathToFileURL } from 'node:url';
import { openDb, insertPart, insertStore, upsertOffers } from './db.js';

const PARTS = [
  ['engine', 'Piston', 'Piston', 'مكبس', 'بيستون pistons مكابس moteur', 2800],
  ['engine', 'Segments de piston (jeu)', 'Piston rings (set)', 'حلقات المكبس (طقم)', 'segment segments شنبر anneaux ring rings', 3500],
  ['brakes', 'Plaquettes de frein avant', 'Front brake pads', 'وسائد الفرامل الأمامية', 'plaquette plaquettes freins brake pads بلاكات بلاكيت فرامل', 3200],
  ['brakes', 'Disques de frein (paire)', 'Brake discs (pair)', 'أقراص الفرامل (زوج)', 'disque disques ديسك فرين', 6500],
  ['filters', 'Filtre à huile', 'Oil filter', 'فلتر الزيت', 'filtre huile فيلتر زيت', 700],
  ['filters', 'Filtre à air', 'Air filter', 'فلتر الهواء', 'filtre air فيلتر هواء', 1100],
  ['filters', 'Filtre à gasoil', 'Diesel fuel filter', 'فلتر المازوت', 'filtre gasoil carburant gazoil فلتر الوقود mazout', 1500],
  ['engine', 'Kit de distribution', 'Timing belt kit', 'طقم سير التوزيع', 'courroie distribution kit courroie كورواي timing belt', 9500],
  ['ignition', "Bougie d'allumage", 'Spark plug', 'شمعة الإشعال', 'bougie bougies بوجي spark plug', 650],
  ['suspension', 'Amortisseur avant', 'Front shock absorber', 'ممتص الصدمات الأمامي', 'amortisseur amortisseurs أمورتيسور shock absorber', 7500],
  ['electrical', 'Batterie 12V 60Ah', 'Car battery 12V 60Ah', 'بطارية السيارة 12 فولت', 'batterie voiture بطارية battery accu', 14500],
  ['transmission', "Kit d'embrayage", 'Clutch kit', 'طقم القابض', 'embrayage debriyage دبرياج clutch', 22000],
  ['cooling', "Pompe à eau", 'Water pump', 'مضخة الماء', 'pompe eau بومبة الماء refroidissement', 4800],
  ['cooling', 'Radiateur', 'Radiator', 'مبرد المحرك', 'radiateur رادياتور refroidissement', 16000],
  ['electrical', 'Alternateur', 'Alternator', 'دينامو الشحن', 'alternateur دينامو', 28000],
  ['accessories', "Balais d'essuie-glace", 'Wiper blades', 'ماسحات الزجاج', 'essuie glace balai إسويغلاس wiper', 900],
  ['engine', 'Joint de culasse', 'Head gasket', 'جوان رأس المحرك', 'joint culasse جوان كولاس', 4200],
  ['steering', 'Rotule de direction', 'Steering ball joint', 'رأس المقود (روتول)', 'rotule direction روتول ball joint', 2600],
];

// [name, wilaya code, city, address, lat, lng, phone, hours]
const STORES = [
  ['Auto Pièces El Harrach (démo)', 16, 'El Harrach', 'Zone commerciale, El Harrach', 36.7167, 3.1333, '0550 00 00 01', '08:00 - 18:00'],
  ['Pièces Auto Bab Ezzouar (démo)', 16, 'Bab Ezzouar', 'Route nationale, Bab Ezzouar', 36.725, 3.183, '0550 00 00 02', '08:30 - 19:00'],
  ['Oran Pièces Détachées (démo)', 31, 'Oran', 'Quartier des mécaniciens, Oran', 35.6911, -0.6417, '0550 00 00 03', '08:00 - 18:00'],
  ['Constantine Auto Pièces (démo)', 25, 'Constantine', 'Boulevard principal, Constantine', 36.365, 6.6147, '0550 00 00 04', '08:00 - 17:30'],
  ['Kabylie Auto Parts (démo)', 15, 'Tizi Ouzou', 'Nouvelle ville, Tizi Ouzou', 36.7169, 4.0497, '0550 00 00 05', '08:00 - 18:00'],
  ['Sétif Pièces Auto (démo)', 19, 'Sétif', 'Cité industrielle, Sétif', 36.1911, 5.4137, '0550 00 00 06', '08:00 - 18:00'],
  ['Annaba Auto Service (démo)', 23, 'Annaba', 'Route de Sidi Amar, Annaba', 36.9, 7.7667, '0550 00 00 07', '08:00 - 18:00'],
  ['Blida Pièces Center (démo)', 9, 'Blida', 'Zone artisanale, Blida', 36.47, 2.83, '0550 00 00 08', '08:00 - 18:30'],
  ['Béjaïa Auto Pièces (démo)', 6, 'Béjaïa', 'Route du port, Béjaïa', 36.7509, 5.0567, '0550 00 00 09', '08:00 - 18:00'],
  ['Boumerdès Pièces Auto (démo)', 35, 'Boumerdès', 'Centre-ville, Boumerdès', 36.7664, 3.477, '0550 00 00 10', '08:00 - 17:30'],
  ['Batna Auto Pièces (démo)', 5, 'Batna', 'Avenue de l’Indépendance, Batna', 35.5559, 6.1741, '0550 00 00 11', '08:00 - 18:00'],
];

const BRANDS = ['Bosch', 'Valeo', 'Mahle', 'Febi', 'TRW', 'Ferodo', 'Gates', 'Sachs', 'NGK', 'Generic'];
const CARS = [
  'Renault Symbol', 'Renault Clio 4', 'Dacia Logan', 'Dacia Sandero', 'Peugeot 208', 'Peugeot 301',
  'Hyundai Accent', 'Hyundai i10', 'Kia Picanto', 'Volkswagen Golf 7', 'Seat Ibiza', 'Skoda Fabia',
  'Toyota Hilux', 'Fiat Tipo',
];

export function seedIfEmpty(db) {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM parts').get();
  if (n > 0) return false;

  const partIds = PARTS.map(([category, nameFr, nameEn, nameAr, aliases]) =>
    insertPart(db, { category, nameFr, nameEn, nameAr, aliases }),
  );

  STORES.forEach(([name, wilayaCode, city, address, lat, lng, phone, hours], s) => {
    const storeId = insertStore(db, { name, wilayaCode, city, address, lat, lng, phone, hours, verified: true });
    const items = [];
    PARTS.forEach((part, p) => {
      if ((s * 7 + p * 3) % 4 === 0) return; // each store stocks only some parts
      const base = part[5];
      const factor = 0.9 + ((s * 13 + p * 5) % 25) / 100;
      items.push({
        partId: partIds[p],
        brand: BRANDS[(s + p) % BRANDS.length],
        condition: 'new',
        priceDzd: Math.max(50, Math.round((base * factor) / 50) * 50),
        stock: (s * 5 + p * 11) % 9,
        fits: [0, 1, 2].map((k) => CARS[(s + p * 2 + k) % CARS.length]).join(', '),
      });
    });
    upsertOffers(db, storeId, items);
  });
  return true;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = openDb(process.env.DB_PATH ?? './data/piecesdz.sqlite');
  console.log(seedIfEmpty(db) ? 'Demo data inserted.' : 'Database already has data, nothing to do.');
}
