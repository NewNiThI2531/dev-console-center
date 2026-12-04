import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getSetupEligibleUser } from "@/lib/auth";
import { getServerConfig } from "@/server/config";
import { getStore } from "@/server/db";
import {
  buildOtpAuthUri,
  decryptSecret,
  encryptSecret,
  generateTotpSecret,
} from "@/server/totp";

export async function POST() {
  const user = await getSetupEligibleUser();
  if (!user) {
    return NextResponse.json(
      { error: "กรุณาเข้าสู่ระบบก่อนลงทะเบียน TOTP" },
      { status: 401 }
    );
  }

  if (user.totp_enabled) {
    return NextResponse.json(
      { error: "บัญชีนี้เปิดใช้งาน TOTP อยู่แล้ว หากต้องการลงใหม่กรุณาลบ MFA เดิมก่อน" },
      { status: 409 }
    );
  }

  const cfg = getServerConfig();
  const store = getStore();

  let secret: string;
  if (user.pending_secret_enc) {
    try {
      secret = decryptSecret(user.pending_secret_enc, cfg.authSecret);
    } catch {
      secret = generateTotpSecret();
    }
  } else {
    secret = generateTotpSecret();
  }

  const pendingEnc = encryptSecret(secret, cfg.authSecret);
  await store.saveUser({
    ...user,
    pending_secret_enc: pendingEnc,
  });

  const otpauthUri = buildOtpAuthUri(user.username, secret, "DevConsole");
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 220,
    margin: 2,
    color: {
      dark: "#0d1016",
      light: "#eef2f7",
    },
  });

  return NextResponse.json({
    ok: true,
    username: user.username,
    issuer: "DevConsole",
    manualSecret: secret,
    qrDataUrl,
  });
}
