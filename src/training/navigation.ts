export { default as Link } from "next/link";
export { useRouter, usePathname } from "next/navigation";

export function isPracticeRoom(path: string) {
  return path === "/training/coding" || /^\/training\/session\/(?!new\/?$)[^/]+\/?$/.test(path);
}
