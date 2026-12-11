import type { Dict } from "../index.ts";

/** Print, download and delete a house; the print page; the README inside the download. */
export const keep: Dict = {
  en: {
    title: "Keep this house",
    intro: "Print the plan for the wall, take a copy of everything, or remove the house when you are done.",
    stageCaption: "The plan as it will be printed.",

    printTitle: "Print it",
    printBody: "One page: the plan, every room with how many memories it holds and who left them, and today's date.",
    printLink: "Open the page to print",
    shareLabel: "An invite link to print as a QR code (optional)",
    shareHint: "Paste a link you made under Invite. Leave it empty to print without one.",
    shareInvalid: "This does not look like a link to this site, so the page will print without a QR code.",

    downloadTitle: "Download everything",
    downloadBody:
      "A ZIP file made here in your browser: the house data, each person's plan as a drawing, and every photo and recording in its original form.",
    downloadButton: "Download everything",
    packing: "Packing {n} of {total}…",
    zipping: "Making the ZIP file…",
    packed: "Ready: {name}. Look in your downloads.",
    packedMissing: "Ready: {name}. {count} files could not be fetched; README.txt inside lists them.",
    downloadError: "The ZIP file could not be made: {reason} Nothing was changed. Try again.",
    reasonTooBig: "the house is too large to pack in this browser.",
    reasonUnknown: "something went wrong in the browser.",

    deleteTitle: "Delete this house",
    deleteBodyLocal:
      "This removes every version, memory, photo and recording of this house from this browser. There is no undo. Download everything first if you want a copy.",
    deleteBodyCloud:
      "This removes every version, memory, photo and recording of this house from your account, for everyone in the family, and switches off its invite links. There is no undo. Download everything first if you want a copy.",
    deleteStart: "Delete this house…",
    typeLabel: "To confirm, type the name of the house:",
    mismatch: "Type the name of the house exactly as shown to switch on the button.",
    confirm: "Delete it for good",
    cancel: "Keep the house",
    deleting: "Deleting the house…",
    deleteError: "The house was not deleted: {reason} Try again.",
    deleteOffline: "we could not reach the server.",
    deleteForbidden: "only the person who made the house can delete it.",

    privacyLink: "What is stored and who sees it",

    printPage: "Print the house",
    printButton: "Print",
    printBack: "Back to the house",
    printHint: "Choose A4 and portrait in the print window. Background graphics are not needed.",
    printedOn: "Printed {date}",
    versionOf: "As {name} remembers it",
    roomsTitle: "Rooms and memories",
    fromNames: "from {names}",
    qrCaption: "Scan to open the house and add your memories",
    madeWith: "Made with The House We Left",
    printMissing: "We could not find this house to print.",
    printError: "The house did not open for printing. Nothing was changed.",
    printLoading: "Getting the page ready…",

    readmeTitle: "{title}: everything in this house, downloaded {date}",
    readmeHouse: "house.json: the whole house as data: its title, the family members, each person's plan and every memory with its text.",
    readmePlans: "plan-<name>.svg: each person's floor plan as a drawing. It opens in any web browser and prints at A4.",
    readmeMedia: "media/: the photos and recordings, as they were added. Each file is named after the memory's id in house.json.",
    readmeMissing: "These files could not be fetched and are not in this download:",
    readmeVoices: "Every recording is a real person's own voice, kept with their consent. Please treat them with care.",
  },
  ar: {
    title: "احتفظ بهذا البيت",
    intro: "اطبع المخطط لتعلّقه، أو خذ نسخة من كل شيء، أو احذف البيت حين تنتهي منه.",
    stageCaption: "المخطط كما سيُطبع.",

    printTitle: "اطبعه",
    printBody: "صفحة واحدة: المخطط، وكل غرفة مع عدد ذكرياتها ومَن تركها، وتاريخ اليوم.",
    printLink: "افتح صفحة الطباعة",
    shareLabel: "رابط دعوة يُطبع كرمز QR (اختياري)",
    shareHint: "الصق رابطًا أنشأته من قسم الدعوة. اتركه فارغًا لتطبع الصفحة بدونه.",
    shareInvalid: "لا يبدو هذا رابطًا لهذا الموقع، لذلك ستُطبع الصفحة بلا رمز QR.",

    downloadTitle: "نزّل كل شيء",
    downloadBody:
      "ملف ZIP يُصنع هنا في متصفحك: بيانات البيت، ومخطط كل شخص كرسمة، وكل صورة وتسجيل بصيغته الأصلية.",
    downloadButton: "نزّل كل شيء",
    packing: "جارٍ تجهيز {n} من {total}…",
    zipping: "جارٍ صنع ملف ZIP…",
    packed: "الملف جاهز: {name}. ستجده في التنزيلات.",
    packedMissing: "الملف جاهز: {name}. تعذّر جلب {count} من الملفات، وتجد قائمتها في README.txt داخله.",
    downloadError: "تعذّر صنع ملف ZIP: {reason} لم يتغيّر شيء. حاول مرة أخرى.",
    reasonTooBig: "البيت أكبر من أن يُجمع في هذا المتصفح.",
    reasonUnknown: "حدث خطأ في المتصفح.",

    deleteTitle: "احذف هذا البيت",
    deleteBodyLocal:
      "سيُحذف كل نسخة وذكرى وصورة وتسجيل لهذا البيت من هذا المتصفح، ولا يمكن التراجع. نزّل كل شيء أولًا إن أردت نسخة.",
    deleteBodyCloud:
      "سيُحذف كل نسخة وذكرى وصورة وتسجيل لهذا البيت من حسابك ولكل أفراد العائلة، وتتوقف روابط الدعوة. لا يمكن التراجع. نزّل كل شيء أولًا إن أردت نسخة.",
    deleteStart: "احذف هذا البيت…",
    typeLabel: "للتأكيد، اكتب اسم البيت:",
    mismatch: "اكتب اسم البيت كما هو تمامًا ليعمل الزر.",
    confirm: "احذفه نهائيًا",
    cancel: "أبقِ البيت",
    deleting: "جارٍ حذف البيت…",
    deleteError: "لم يُحذف البيت: {reason} حاول مرة أخرى.",
    deleteOffline: "تعذّر الوصول إلى الخادم.",
    deleteForbidden: "وحده مَن أنشأ البيت يمكنه حذفه.",

    privacyLink: "ما الذي يُحفظ ومن يراه",

    printPage: "اطبع البيت",
    printButton: "اطبع",
    printBack: "ارجع إلى البيت",
    printHint: "اختر مقاس A4 والوضع الطولي في نافذة الطباعة. لا حاجة لطباعة الخلفيات.",
    printedOn: "طُبع في {date}",
    versionOf: "كما يتذكره {name}",
    roomsTitle: "الغرف والذكريات",
    fromNames: "من {names}",
    qrCaption: "امسح الرمز لتفتح البيت وتضيف ذكرياتك",
    madeWith: "صُنع بتطبيق «البيت الذي تركناه»",
    printMissing: "لم نعثر على هذا البيت لطباعته.",
    printError: "تعذّر فتح البيت للطباعة. لم يتغيّر شيء.",
    printLoading: "جارٍ تجهيز الصفحة…",

    readmeTitle: "{title}: كل ما في هذا البيت، نُزّل في {date}",
    readmeHouse: "house.json: البيت كله كبيانات: اسمه وأفراد العائلة ومخطط كل شخص وكل ذكرى بنصها.",
    readmePlans: "plan-<الاسم>.svg: مخطط كل شخص كرسمة، يُفتح في أي متصفح ويُطبع على ورق A4.",
    readmeMedia: "media/: الصور والتسجيلات كما أُضيفت، ويحمل كل ملف معرّف الذكرى نفسه في house.json.",
    readmeMissing: "تعذّر جلب هذه الملفات فليست في هذا التنزيل:",
    readmeVoices: "كل تسجيل هنا صوت حقيقي لصاحبه، محفوظ بموافقته. نرجو أن تعاملوها بعناية.",
  },
};
