import type { Dict } from "../index.ts";

/**
 * One sentence per stable error code from the app's /api routes
 * (src/lib/errorCodes.ts), so a screen never shows the server's English text
 * to someone reading in Arabic. `generic` is for a code the app does not know.
 */
export const errors: Dict = {
  en: {
    signed_out: "Please sign in first.",
    forbidden: "Only the person who made this house can do that.",
    removed: "You are no longer part of this house.",
    not_found: "We could not find it. It may have been removed.",
    invalid: "That was not accepted. Check what you typed and try again.",
    conflict: "Something changed at the same moment. Please try again.",
    name_taken: "Someone in this house already uses that name.",
    too_large: "This is too large to save.",
    bad_type: "This kind of file can't be kept here.",
    rate_limited: "That has been done too often for now. Please try again later.",
    link_missing: "This invite link is not right. Check that it was copied in full.",
    link_revoked: "This link was switched off. Ask the person who sent it for a new one.",
    link_expired: "This link has expired. Ask the person who sent it for a new one.",
    link_full: "This link has been used by as many people as it allows. Ask for a new link.",
    unavailable: "We can't reach your saved houses right now. Please try again in a moment.",
    generic: "That did not work. Please try again.",
  },
  ar: {
    signed_out: "سجّل الدخول أولًا من فضلك.",
    forbidden: "هذا متاح فقط لمن أنشأ هذا البيت.",
    removed: "لم تعد من أهل هذا البيت.",
    not_found: "لم نعثر عليه. ربما حُذف.",
    invalid: "لم يُقبل ذلك. راجع ما كتبته وحاول مرة أخرى.",
    conflict: "تغيّر شيء في اللحظة نفسها. حاول مرة أخرى.",
    name_taken: "هذا الاسم مستخدم في هذا البيت.",
    too_large: "هذا أكبر من أن يُحفظ.",
    bad_type: "لا يمكن حفظ هذا النوع من الملفات هنا.",
    rate_limited: "تكرّر هذا كثيرًا في وقت قصير. حاول مرة أخرى لاحقًا.",
    link_missing: "رابط الدعوة هذا غير صحيح. تأكّد من نسخه كاملًا.",
    link_revoked: "هذا الرابط موقوف. اطلب رابطًا جديدًا من الشخص الذي أرسله.",
    link_expired: "انتهت صلاحية هذا الرابط. اطلب رابطًا جديدًا من الشخص الذي أرسله.",
    link_full: "انضمّ عبر هذا الرابط أكبر عدد يسمح به. اطلب رابطًا جديدًا.",
    unavailable: "لا نستطيع الوصول إلى بيوتك المحفوظة الآن. حاول مرة أخرى بعد قليل.",
    generic: "لم ينجح ذلك. حاول مرة أخرى.",
  },
};
