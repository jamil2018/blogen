export function safeNext(value: unknown): string {
  if (
    typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\") &&
    !/[\r\n\t]/.test(value)
  ) {
    return value;
  }
  return "/user/dashboard";
}

export function authOrigin(origin: string) {
  if (process.env.VERCEL_ENV === "production") {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://blogen-eight.vercel.app").origin;
  }
  return origin;
}
