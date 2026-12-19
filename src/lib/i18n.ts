export type UiLang = "hi" | "en" | "or" | "ta";

export const UI_LANG_ORDER: UiLang[] = ["hi", "en", "or", "ta"];

export const UI_LANG_LABEL: Record<UiLang, string> = {
  hi: "हिं",
  en: "EN",
  or: "ଓଡ଼ି",
  ta: "தமி",
};

export const UI_LANG_FULL: Record<UiLang, string> = {
  hi: "हिंदी",
  en: "English",
  or: "ଓଡ଼ିଆ",
  ta: "தமிழ்",
};

export const UI_COPY: Record<
  UiLang,
  {
    speechLocale: string;
    heading: string;
    subheading: string;
    tapSpeak: string;
    speakSub: string;
    listening: string;
    offlineStart: string;
    offlineSub: string;
    orCondition: string;
    showPlan: string;
    cashlessSub: string;
    rewardSub: string;
    nhLabel: string;
    ambLabel: string;
    erssLabel: string;
    smsLabel: string;
    online: string;
    offline: string;
  }
> = {
  hi: {
    speechLocale: "hi-IN",
    heading: "सड़क हादसे में मदद",
    subheading: "सीधे बोलें या नीचे विकल्प चुनें। लॉगिन या टाइपिंग की ज़रूरत नहीं।",
    tapSpeak: "बोलने के लिए दबाएं",
    speakSub: "हिंदी · हिंग्लिश · अंग्रेज़ी",
    listening: "सुन रहे हैं… दबाकर रोकें",
    offlineStart: "ऑफ़लाइन उपचार खोलें",
    offlineSub: "बिना इंटरनेट के सत्यापित नियम",
    orCondition: "या स्थिति चुनें (बिना बोले)",
    showPlan: "उपचार और अस्पताल दिखाएं",
    cashlessSub: "कैशलेस इलाज (7 दिन)",
    rewardSub: "इनाम + क़ानूनी सुरक्षा",
    nhLabel: "हाईवे",
    ambLabel: "एम्बुलेंस",
    erssLabel: "पुलिस",
    smsLabel: "GPS भेजें",
    online: "ऑनलाइन",
    offline: "ऑफ़लाइन",
  },
  en: {
    speechLocale: "en-IN",
    heading: "Road crash help",
    subheading: "Speak naturally or tap what you see. No login, no typing.",
    tapSpeak: "Tap and speak",
    speakSub: "Hindi · Hinglish · English",
    listening: "Listening… tap to stop",
    offlineStart: "Start offline aid",
    offlineSub: "Verified steps without internet",
    orCondition: "Or select condition",
    showPlan: "Show first aid & hospital",
    cashlessSub: "Cashless care (7 days)",
    rewardSub: "Reward + legal shield",
    nhLabel: "NH",
    ambLabel: "Ambulance",
    erssLabel: "ERSS",
    smsLabel: "Send GPS",
    online: "Online",
    offline: "Offline",
  },
  or: {
    speechLocale: "or-IN",
    heading: "ସଡ଼କ ଦୁର୍ଘଟଣା ସହାୟତା",
    subheading: "ସିଧା କୁହନ୍ତୁ କିମ୍ବା ତଳୁ ବାଛନ୍ତୁ। ଲଗଇନ୍ ଦରକାର ନାହିଁ।",
    tapSpeak: "କହିବା ପାଇଁ ଦବାନ୍ତୁ",
    speakSub: "ଓଡ଼ିଆ · ହିନ୍ଦୀ · ଇଂରାଜୀ",
    listening: "ଶୁଣୁଛୁ… ବନ୍ଦ କରିବାକୁ ଦବାନ୍ତୁ",
    offlineStart: "ଅଫଲାଇନ୍ ସହାୟତା",
    offlineSub: "ଇଣ୍ଟରନେଟ୍ ବିନା ପ୍ରାଥମିକ ଚିକିତ୍ସା",
    orCondition: "କିମ୍ବା ଅବସ୍ଥା ବାଛନ୍ତୁ",
    showPlan: "ଚିକିତ୍ସା ଓ ହସ୍ପିଟାଲ ଦେଖନ୍ତୁ",
    cashlessSub: "କ୍ୟାସଲେସ୍ ଚିକିତ୍ସା (7 ଦିନ)",
    rewardSub: "ପୁରସ୍କାର + ଆଇନଗତ ସୁରକ୍ଷା",
    nhLabel: "ହାଇୱେ",
    ambLabel: "ଆମ୍ବୁଲାନ୍ସ",
    erssLabel: "ପୋଲିସ",
    smsLabel: "GPS ପଠାନ୍ତୁ",
    online: "ଅନଲାଇନ୍",
    offline: "ଅଫଲାଇନ୍",
  },
  ta: {
    speechLocale: "ta-IN",
    heading: "சாலை விபத்து உதவி",
    subheading: "நேரடியாக பேசுங்கள் அல்லது கீழே தேர்ந்தெடுக்கவும். உள்நுழைவு தேவையில்லை.",
    tapSpeak: "பேச அழுத்தவும்",
    speakSub: "தமிழ் · இந்தி · ஆங்கிலம்",
    listening: "கேட்கிறது… நிறுத்த அழுத்தவும்",
    offlineStart: "ஆஃப்லைன் உதவி",
    offlineSub: "இணையம் இன்றி முதலுதவி",
    orCondition: "அல்லது நிலையைத் தேர்ந்தெடுக்கவும்",
    showPlan: "முதலுதவி & மருத்துவமனை",
    cashlessSub: "ரொக்கமில்லா சிகிச்சை (7 நாட்கள்)",
    rewardSub: "பரிசு + சட்டப் பாதுகாப்பு",
    nhLabel: "நெடுஞ்சாலை",
    ambLabel: "ஆம்புலன்ஸ்",
    erssLabel: "காவல்",
    smsLabel: "GPS அனுப்பு",
    online: "ஆன்லைன்",
    offline: "ஆஃப்லைன்",
  },
};
