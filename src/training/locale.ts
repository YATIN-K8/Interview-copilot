import { createTranslator } from "use-intl/core";
import en from "./messages/en.json";
export async function getLocale() { return "en"; }
export async function getLanguage() { return {locale: "en", messages: en}; }
export async function getTranslations(namespace: keyof typeof en) {
  return createTranslator({...await getLanguage(), namespace});
}
