import type { Dict } from "../index.ts";

/**
 * The privacy page. Sections are read in order: `s<n>Title` and its
 * paragraphs `s<n>p<m>`; the page renders whatever keys exist.
 */
export const privacy: Dict = {
  en: {
    metaTitle: "Privacy",
    metaDescription:
      "What The House We Left stores, where it is kept, who can see a house, and how to download or delete everything.",
    title: "What is stored, and who sees it",
    lead:
      "A house here holds a family's memories and real voices. This page says plainly what is stored, where it lives, and how to take it away or remove it.",
    updated: "Last changed 11 December 2026.",

    s1Title: "Where your house is kept",
    s1p1:
      "If you build a house without an account, it stays in this browser on this device: the plan and the memories in local storage, the photos and recordings in the browser's own database (IndexedDB). Nothing is sent to us. Clearing this site's data in your browser removes it.",
    s1p2:
      "If you sign up, the house is kept on Amazon Web Services in the European Union, in the Stockholm region (eu-north-1): the plans and memories in a database, and the photos and recordings stored privately with the house, in an Amazon S3 bucket or in the same database, in the same region. They are only ever served through this app, to people allowed to see the house.",

    s2Title: "Who can see a house",
    s2p1:
      "Only the members of a house: the person who made it, and the relatives who joined through an invite link. Anyone holding a live invite link can join, so share links only with family.",
    s2p2:
      "The owner can switch off an invite link at any time. A link also stops working after 30 days or 12 people, whichever comes first. The example house is invented and visible to everyone.",

    s3Title: "Voices are real",
    s3p1:
      "Every recording is the speaker's own voice. Before a recording is saved, the person recording ticks a box to confirm the speaker agreed, and that tick is stored with it.",
    s3p2: "No voice is ever synthesised or cloned, in the app or in the example house.",

    s4Title: "Describing your house with AI",
    s4p1:
      "\"Describe your house\" is switched off unless whoever runs this app turns it on, and even then it is offered only to people signed in to an account. When it is on and you use it, only the text you typed is sent to Amazon Bedrock (the Amazon Nova Lite model) in the same Stockholm region, to turn it into a first plan. Nothing else from your house is sent: no photos, no recordings, no other memories.",
    s4p2: "The result is labelled as a first guess, and you can change every room. Everything else works without this feature.",

    s5Title: "No ads, no tracking",
    s5p1:
      "There are no adverts, no tracking and no analytics cookies. The typeface, Boska, is fetched from Fontshare's servers (api.fontshare.com and cdn.fontshare.com); like any web request, they see your IP address. We set no cookies for it.",
    s5p2: "The only cookies are:",
    s5li1: "the sign-in cookie, if you have an account;",
    s5li2: "a guest cookie for each house you joined through an invite link, so it remembers who you are;",
    s5li3: "the language cookie, which remembers English or Arabic.",

    s6Title: "Taking it with you, or removing it",
    s6p1:
      "In every house, the Keep tab has \"Download everything\": a ZIP file with the house data, each person's plan as a drawing, and every photo and recording in its original form.",
    s6p2:
      "The owner can delete the whole house from the same tab. Every version, memory, photo and recording is removed at once, with no undo. Each member can delete their own memories at any time.",

    s7Title: "Questions",
    s7p1: "Ask on the project's GitHub page (linked in the README), where the code for this app is published.",

    back: "Back to the front page",
    demo: "Walk through the example house",
  },
  ar: {
    metaTitle: "الخصوصية",
    metaDescription:
      "ما الذي يحفظه «البيت الذي تركناه»، وأين يُحفظ، ومن يرى البيت، وكيف تنزّل كل شيء أو تحذفه.",
    title: "ما الذي يُحفظ، ومن يراه",
    lead:
      "البيت هنا يحمل ذكريات عائلة وأصواتها الحقيقية. توضّح هذه الصفحة ببساطة ما الذي يُحفظ، وأين، وكيف تأخذه معك أو تحذفه.",
    updated: "آخر تعديل في 11 ديسمبر 2026.",

    s1Title: "أين يُحفظ بيتك",
    s1p1:
      "إذا بنيت بيتًا دون حساب، يبقى في هذا المتصفح على هذا الجهاز: المخطط والذكريات في التخزين المحلي، والصور والتسجيلات في قاعدة بيانات المتصفح نفسه (IndexedDB). لا يصلنا منه شيء، ومسح بيانات هذا الموقع من المتصفح يحذفه.",
    s1p2:
      "إذا أنشأت حسابًا، يُحفظ البيت على خدمات أمازون السحابية (Amazon Web Services) داخل الاتحاد الأوروبي، في منطقة ستوكهولم (eu-north-1): المخططات والذكريات في قاعدة بيانات، والصور والتسجيلات محفوظة بشكل خاص مع البيت، في حاوية Amazon S3 أو في قاعدة البيانات نفسها، داخل المنطقة نفسها. ولا تُعرض إلا عبر هذا التطبيق، لمن يحق له رؤية البيت.",

    s2Title: "من يرى البيت",
    s2p1:
      "أفراد البيت وحدهم: من أنشأه، والأقارب الذين انضموا عبر رابط دعوة. يستطيع أي شخص يحمل رابط دعوة ساريًا أن ينضم، فلا تشارك الروابط إلا مع العائلة.",
    s2p2:
      "يستطيع صاحب البيت إيقاف أي رابط دعوة في أي وقت. ويتوقف الرابط أيضًا بعد 30 يومًا أو بعد انضمام 12 شخصًا، أيهما أسبق. أما البيت النموذجي فمن الخيال ويراه الجميع.",

    s3Title: "الأصوات حقيقية",
    s3p1:
      "كل تسجيل هو صوت صاحبه الحقيقي. قبل حفظ أي تسجيل، يؤكد من يسجّل بعلامة أن المتحدث وافق، وتُحفظ هذه الموافقة معه.",
    s3p2: "لا يُصنع أي صوت آليًا ولا يُستنسخ، لا في التطبيق ولا في البيت النموذجي.",

    s4Title: "وصف البيت بالذكاء الاصطناعي",
    s4p1:
      "ميزة «صِف بيتك» متوقفة ما لم يشغّلها من يدير هذا التطبيق، وحتى عندها لا تُتاح إلا لمن سجّل الدخول بحساب. إذا كانت مشغّلة واستخدمتها، يُرسل النص الذي كتبته فقط إلى خدمة Amazon Bedrock (نموذج Amazon Nova Lite) في منطقة ستوكهولم نفسها، ليصير مخططًا أوليًا. ولا يُرسل شيء آخر من بيتك: لا صور ولا تسجيلات ولا ذكريات أخرى.",
    s4p2: "تظهر النتيجة على أنها تخمين أول، ويمكنك تغيير كل غرفة فيها. وكل ما عدا ذلك يعمل دون هذه الميزة.",

    s5Title: "لا إعلانات ولا تتبّع",
    s5p1:
      "لا إعلانات ولا تتبّع ولا ملفات تعريف ارتباط للتحليلات. خط Boska المستخدم في الصفحة يُجلب من خوادم Fontshare (api.fontshare.com وcdn.fontshare.com)، وهي ترى عنوان IP الخاص بك كما في أي طلب على الإنترنت. ولا نضع لذلك أي ملف تعريف ارتباط.",
    s5p2: "ملفات تعريف الارتباط الوحيدة هي:",
    s5li1: "ملف تسجيل الدخول، إن كان لديك حساب؛",
    s5li2: "ملف ضيف لكل بيت انضممت إليه عبر رابط دعوة، ليتذكر من أنت؛",
    s5li3: "ملف اللغة، الذي يتذكر اختيارك بين العربية والإنجليزية.",

    s6Title: "خذه معك، أو احذفه",
    s6p1:
      "في كل بيت تجد في تبويب «احتفظ» زر «نزّل كل شيء»: ملف ZIP فيه بيانات البيت، ومخطط كل شخص كرسمة، وكل صورة وتسجيل بصيغته الأصلية.",
    s6p2:
      "ويستطيع صاحب البيت حذفه كله من التبويب نفسه، فتُحذف كل النسخ والذكريات والصور والتسجيلات دفعة واحدة دون تراجع. ويستطيع كل فرد حذف ذكرياته متى شاء.",

    s7Title: "أسئلة",
    s7p1: "اسألنا في صفحة المشروع على GitHub (رابطها في ملف README)، حيث نُشرت شيفرة هذا التطبيق.",

    back: "ارجع إلى الصفحة الرئيسية",
    demo: "تجوّل في البيت النموذجي",
  },
};
