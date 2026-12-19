import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const FIRST_AID_RULES = [
  {
    code: "SCENE_SAFE",
    category: "DANGER",
    priority: 1,
    iconKey: "shield-alert",
    titleEn: "Make the road safe first",
    titleHi: "पहले खुद को और जगह को सुरक्षित करें",
    stepEn:
      "Park your vehicle behind the crash with hazard lights on. Move bystanders off the fast lane. Do not light matches if fuel smells.",
    stepHi:
      "अपनी गाड़ी थोड़ी पीछे खड़ी करें और हैज़र्ड लाइट जलाएं। लोगों को तेज़ सड़क से हटाएं। पेट्रोल की गंध आए तो माचिस न जलाएं।",
    warningEn: "Never stand in front of oncoming highway traffic.",
    warningHi: "आती हुई गाड़ियों के ठीक सामने बिल्कुल न खड़े हों।",
  },
  {
    code: "BLEEDING",
    category: "BLEEDING",
    priority: 2,
    iconKey: "droplet",
    titleEn: "Stop heavy bleeding",
    titleHi: "तेज़ खून बहाव रोकें",
    stepEn:
      "Press a clean cloth, dupatta, or towel firmly onto the bleeding wound and keep steady pressure for 10 minutes. Add more cloth on top if soaked.",
    stepHi:
      "साफ़ कपड़ा, दुपट्टा या तौलिया घाव पर रखकर लगातार ज़ोर से दबाएं। कपड़ा भीग जाए तो हटाएं नहीं, उसके ऊपर दूसरा कपड़ा रख दें।",
    warningEn: "Do not remove stuck glass or metal objects.",
    warningHi: "घाव में फंसे काँच या लोहे को खींचकर न निकालें।",
  },
  {
    code: "HELMET_ON",
    category: "HELMET",
    priority: 3,
    iconKey: "hard-hat",
    titleEn: "Do NOT remove the helmet",
    titleHi: "हेलमेट बिल्कुल न उतारें",
    stepEn:
      "Leave the helmet on to protect the neck and spine. Gently lift only the front visor so the rider can breathe freely.",
    stepHi:
      "गर्दन और रीढ़ की हड्डी बचाने के लिए हेलमेट पहने रहने दें। सिर्फ़ आगे का शीशा (वाइज़र) खोल दें ताकि सांस आ सके।",
    warningEn: "Only remove if the victim is NOT breathing at all.",
    warningHi: "सिर्फ़ तभी उतारें जब घायल बिल्कुल सांस न ले रहा हो।",
  },
  {
    code: "UNCONSCIOUS",
    category: "UNCONSCIOUS",
    priority: 4,
    iconKey: "activity",
    titleEn: "Unconscious but breathing",
    titleHi: "बेहोश हैं लेकिन सांस चल रही है",
    stepEn:
      "Tap shoulder and speak loudly. If breathing normally, loosen tight collar/belt and watch their chest closely until 108 arrives.",
    stepHi:
      "कंधे पर थपथपाकर आवाज़ दें। अगर सांस चल रही है, तो कॉलर/बेल्ट ढीला करें और 108 आने तक सांस पर नज़र रखें।",
    warningEn: "Do NOT force water or milk into an unconscious person's mouth.",
    warningHi: "बेहोश इंसान को पानी या दूध बिल्कुल न पिलाएं।",
  },
  {
    code: "NOT_BREATHING",
    category: "BREATHING",
    priority: 2,
    iconKey: "heart-pulse",
    titleEn: "Not breathing — start chest pushes",
    titleHi: "सांस नहीं चल रही — छाती दबाएं (CPR)",
    stepEn:
      "Lay victim flat on a firm surface. Place both hands in the center of the chest and push hard & fast (about 2 pushes per second) without stopping.",
    stepHi:
      "घायल को सीधी सख्त जगह लिटाएं। दोनों हाथ छाती के बीच रखकर ज़ोर से और तेज़ (हर सेकंड में करीब 2 बार) लगातार दबाएं।",
    warningEn: "Put phone on speaker with 108/1033 while pushing.",
    warningHi: "दबाते समय फ़ोन स्पीकर पर रखकर 108/1033 से बात करें।",
  },
  {
    code: "TRAPPED",
    category: "TRAPPED",
    priority: 3,
    iconKey: "car",
    titleEn: "Trapped inside vehicle",
    titleHi: "गाड़ी के अंदर फंसे हैं",
    stepEn:
      "Turn off the vehicle ignition if safe. Keep talking calmly to the victim. Wait for trained rescue (108/1033/112) unless there is active fire.",
    stepHi:
      "सुरक्षित हो तो गाड़ी का इंजन बंद करें। घायल से शांत होकर बात करते रहें। जब तक आग न लगी हो, ज़बरदस्ती बाहर न खींचें।",
    warningEn: "Pulling a trapped person can worsen spine injuries.",
    warningHi: "ज़बरदस्ती खींचने से रीढ़ की चोट बढ़ सकती है।",
  },
  {
    code: "FRACTURE",
    category: "FRACTURE",
    priority: 5,
    iconKey: "bone",
    titleEn: "Keep broken limbs still",
    titleHi: "टूटी हड्डी को हिलने न दें",
    stepEn:
      "Do not try to straighten a bent arm or leg. Support it gently with folded cloth or cardboard where it lies.",
    stepHi:
      "मुड़े हुए हाथ या पैर को सीधा करने की कोशिश न करें। जिस हालत में है, वहीं कपड़े या गत्ते से सहारा दें।",
    warningEn: "Move the victim only if the spot is life-threatening.",
    warningHi: "ख़तरा न हो तो घायल को अपनी जगह से न हिलाएं।",
  },
  {
    code: "SHOCK",
    category: "SHOCK",
    priority: 6,
    iconKey: "thermometer",
    titleEn: "Keep calm and warm",
    titleHi: "शांत और गर्म रखें",
    stepEn:
      "Reassure the victim that help is coming. Shade them from harsh sun or cover lightly if shivering. Wait until 108/1033 takes over.",
    stepHi:
      "भरोसा दिलाएं कि मदद आ रही है। तेज़ धूप से बचाएं या ठंड लग रही हो तो हल्का कपड़ा ढकें। एम्बुलेंस आने तक पास रहें।",
    warningEn: "Never give painkillers or drinks before doctors check.",
    warningHi: "डॉक्टर के देखे बिना कोई दवा या पानी न दें।",
  },
];

const POLICY_DOCS = [
  {
    code: "PM_RAHAT",
    titleEn: "PM-RAHAT Cashless Treatment",
    titleHi: "पीएम-राहत कैशलेस इलाज",
    headlineEn: "Up to ₹1,50,000 Cashless Care • 7 Days",
    headlineHi: "₹1,50,000 तक कैशलेस इलाज • 7 दिन",
    summaryEn:
      "Any road accident victim hit by a motor vehicle on any Indian road is entitled to cashless emergency hospitalization.",
    summaryHi:
      "किसी भी भारतीय सड़क पर मोटर वाहन दुर्घटना के हर घायल को तुरंत कैशलेस इलाज का अधिकार है।",
    bulletJson: JSON.stringify([
      "Up to ₹1.5 lakh cashless coverage for up to 7 days from the crash date.",
      "Mandatory stabilization window: 24 hrs (non-life-threatening) / 48 hrs (life-threatening) before authorization.",
      "Hospitals must NOT demand upfront deposit or delay life-saving care.",
      "Backed by Motor Vehicle Accident Fund (MVAF) via eDAR + NHA TMS 2.0.",
    ]),
    sourceRef: "PIB / MoRTH — PM-RAHAT Scheme",
  },
  {
    code: "RAH_VEER",
    titleEn: "Rah-Veer (Good Samaritan) Shield",
    titleHi: "राह-वीर (गुड सेमेरिटन) सुरक्षा",
    headlineEn: "₹25,000 Reward + Full Legal Protection",
    headlineHi: "₹25,000 इनाम + पूरी क़ानूनी सुरक्षा",
    summaryEn:
      "Citizens who rush a road crash victim to a hospital within the Golden Hour (first 60 minutes) are protected by law and rewarded.",
    summaryHi:
      "गोल्डन आवर (पहले 60 मिनट) में घायल को अस्पताल पहुँचाने वाले नागरिक को क़ानूनी सुरक्षा और ₹25,000 इनाम मिलता है।",
    bulletJson: JSON.stringify([
      "No civil or criminal liability for helping a crash victim.",
      "Police or hospital cannot force you to stay, give ID, or pay bills.",
      "₹25,000 cash reward + Certificate of Appreciation (up to ₹1,00,000 national award).",
      "Keep the timestamped hospital handover card as your proof.",
    ]),
    sourceRef: "MoRTH / myScheme — Rah-Veer Scheme & Motor Vehicles Act",
  },
  {
    code: "NHAI_1033",
    titleEn: "NHAI Highway Helpline 1033",
    titleHi: "NHAI हाईवे हेल्पलाइन 1033",
    headlineEn: "10-Min / 10-Km Ambulance Mandate",
    headlineHi: "10 मिनट / 10 किमी एम्बुलेंस नियम",
    summaryEn:
      "On National Highways, call 1033 for dedicated NHAI ambulance, patrol vehicle, and crane support.",
    summaryHi:
      "नेशनल हाईवे पर एम्बुलेंस, पेट्रोलिंग गाड़ी और क्रेन के लिए 1033 पर कॉल करें।",
    bulletJson: JSON.stringify([
      "NHAI mandates ambulance arrival within 10 minutes / 10 km of ticket acceptance.",
      "Victim must be transported to nearest hospital within 1 hour.",
      "₹10,000 penalty on operators for unexcused delays or ticket rejection.",
    ]),
    sourceRef: "NHAI IMS Care Dashboard & 1033 Highway Safety Standards",
  },
];

const HOSPITALS = [
  { id: "seed-lko-kgmu", name: "KGMU Trauma Centre (Lucknow)", city: "Lucknow", state: "Uttar Pradesh", corridor: "NH-27 / Chowk, Lucknow", lat: 26.8691, lng: 80.9163, phone: "0522-2257540", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-lko-rmlims", name: "Dr. RMLIMS Hospital (Gomti Nagar)", city: "Lucknow", state: "Uttar Pradesh", corridor: "Vibhuti Khand / Gomti Nagar", lat: 26.8669, lng: 81.0029, phone: "0522-6692000", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-lko-sgpgi", name: "SGPGI Apex Trauma Centre", city: "Lucknow", state: "Uttar Pradesh", corridor: "NH-30 / Raebareli Road", lat: 26.7438, lng: 80.9462, phone: "0522-2494000", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-chn-gggh", name: "Rajiv Gandhi Govt General Hospital (RGGGH)", city: "Chennai", state: "Tamil Nadu", corridor: "NH-48 / Chennai", lat: 13.0818, lng: 80.2768, phone: "044-25305000", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-chn-stanley", name: "Govt Stanley Medical College Hospital", city: "Chennai", state: "Tamil Nadu", corridor: "NH-16 / Chennai", lat: 13.1066, lng: 80.2869, phone: "044-25281351", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-chn-royapettah", name: "Govt Royapettah Hospital", city: "Chennai", state: "Tamil Nadu", corridor: "Chennai / Adyar", lat: 13.0558, lng: 80.2654, phone: "044-28483051", traumaLevel: "LEVEL_2", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-chn-velachery-ggh", name: "Govt Hospital Chromepet (GST Road)", city: "Chennai", state: "Tamil Nadu", corridor: "NH-45 / GST Road", lat: 12.9516, lng: 80.1419, phone: "044-22410001", traumaLevel: "EMERGENCY", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-bbs-aiims", name: "AIIMS Bhubaneswar Trauma Centre", city: "Bhubaneswar", state: "Odisha", corridor: "NH-16 / Bhubaneswar", lat: 20.2321, lng: 85.7745, phone: "0674-2476789", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-bbs-capital", name: "Capital Hospital Bhubaneswar", city: "Bhubaneswar", state: "Odisha", corridor: "NH-16 / Bhubaneswar", lat: 20.2607, lng: 85.8254, phone: "0674-2391983", traumaLevel: "LEVEL_2", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-ctc-scb", name: "SCB Medical College & Hospital", city: "Cuttack", state: "Odisha", corridor: "NH-16 / Cuttack", lat: 20.4716, lng: 85.8902, phone: "0671-2414355", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-del-jpnatc", name: "AIIMS Jai Prakash Narayan Apex Trauma Centre", city: "New Delhi", state: "Delhi", corridor: "NH-48 / Ring Road", lat: 28.5679, lng: 77.2063, phone: "011-26731100", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-ggn-civil", name: "Civil Hospital Gurugram", city: "Gurugram", state: "Haryana", corridor: "NH-48 / Delhi-Jaipur", lat: 28.4638, lng: 77.0226, phone: "0124-2220102", traumaLevel: "EMERGENCY", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-jpr-sms", name: "SMS Hospital Trauma Centre", city: "Jaipur", state: "Rajasthan", corridor: "NH-48 / Jaipur", lat: 26.9056, lng: 75.8155, phone: "0141-2518222", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-blr-nimhans", name: "NIMHANS Neuro Trauma Emergency", city: "Bengaluru", state: "Karnataka", corridor: "NH-44 / Hosur Rd", lat: 12.9399, lng: 77.5961, phone: "080-26995000", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-blr-victoria", name: "Victoria Hospital (BMCRI Trauma)", city: "Bengaluru", state: "Karnataka", corridor: "NH-44 / Bengaluru", lat: 12.9635, lng: 77.5746, phone: "080-26701150", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-pun-sassoon", name: "Sassoon General Hospital", city: "Pune", state: "Maharashtra", corridor: "NH-48 / Mumbai-Pune", lat: 18.5262, lng: 73.8712, phone: "020-26128000", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
  { id: "seed-mum-sion", name: "Lokmanya Tilak Municipal (Sion) Hospital", city: "Mumbai", state: "Maharashtra", corridor: "NH-48 / Eastern Express", lat: 19.0369, lng: 72.8594, phone: "022-24076381", traumaLevel: "LEVEL_1", isPmRahatReady: true, hasEmergency: true, source: "SEED" },
];

async function main() {
  for (const rule of FIRST_AID_RULES) {
    await prisma.firstAidRule.upsert({
      where: { code: rule.code },
      update: rule,
      create: rule,
    });
  }

  for (const doc of POLICY_DOCS) {
    await prisma.policyDoc.upsert({
      where: { code: doc.code },
      update: doc,
      create: doc,
    });
  }

  for (const h of HOSPITALS) {
    await prisma.hospital.upsert({
      where: { id: h.id },
      update: h,
      create: h,
    });
  }

  console.log(
    `Seeded ${FIRST_AID_RULES.length} first-aid rules, ${POLICY_DOCS.length} policy docs, and ${HOSPITALS.length} hospitals.`
  );
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
