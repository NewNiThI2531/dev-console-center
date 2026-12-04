import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { getStore } from "@/server/db";
import type { UserRole } from "@/types/console";

const ROLE_DESC: Record<UserRole, string> = {
  admin: "Full Access (Monitor + Stop/Run/Edit + Admin & Users + Export)",
  operator: "Operator (Monitor + Stop/Run/Redeploy + Pin/Link Projects)",
  viewer: "Monitor Only (Read-Only Dashboard, Mind Map & Links)",
};

export async function GET() {
  const actor = await getCurrentUser();
  if (!actor) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isAdmin(actor.role)) {
    return NextResponse.json({ error: "forbidden: admin only" }, { status: 403 });
  }

  const users = await getStore().listUsers();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = `DevConsole (${actor.username})`;
  workbook.created = new Date();

  // Sheet 1: Users & Access Control
  const sheet = workbook.addWorksheet("Users & Access", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "User ID", key: "id", width: 18 },
    { header: "Username", key: "username", width: 18 },
    { header: "Display Name", key: "display_name", width: 22 },
    { header: "Email", key: "email", width: 28 },
    { header: "Role", key: "role", width: 14 },
    { header: "Permissions", key: "permissions", width: 48 },
    { header: "Status", key: "status", width: 12 },
    { header: "MFA (TOTP)", key: "mfa", width: 16 },
    { header: "MFA Enrolled At", key: "enrolled_at", width: 24 },
    { header: "Recovery Codes Left", key: "recovery_left", width: 20 },
    { header: "Last Login", key: "last_login", width: 24 },
    { header: "Created At", key: "created_at", width: 24 },
  ];

  // Styled Header Row
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF131822" },
  };
  headerRow.alignment = { vertical: "middle", horizontal: "left" };
  headerRow.height = 24;

  for (const u of users) {
    sheet.addRow({
      id: u.id,
      username: u.username,
      display_name: u.display_name,
      email: u.email || "—",
      role: u.role.toUpperCase(),
      permissions: ROLE_DESC[u.role],
      status: u.active ? "Active" : "Disabled",
      mfa: u.totp_enabled ? "Enabled" : "Password Only",
      enrolled_at: u.enrolled_at || "—",
      recovery_left: u.totp_enabled ? u.recovery_code_hashes.length : 0,
      last_login: u.last_login_at || "—",
      created_at: u.created_at,
    });
  }

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, users.length + 1), column: 12 },
  };

  // Sheet 2: Role Summary
  const summary = workbook.addWorksheet("Summary");
  summary.columns = [
    { header: "Metric", key: "metric", width: 28 },
    { header: "Count", key: "count", width: 14 },
  ];
  const sHeader = summary.getRow(1);
  sHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  sHeader.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF131822" },
  };

  summary.addRows([
    { metric: "Total Users", count: users.length },
    { metric: "Admins", count: users.filter((u) => u.role === "admin").length },
    {
      metric: "Operators (Stop/Run/Edit)",
      count: users.filter((u) => u.role === "operator").length,
    },
    {
      metric: "Viewers (Monitor Only)",
      count: users.filter((u) => u.role === "viewer").length,
    },
    {
      metric: "MFA (TOTP) Enabled",
      count: users.filter((u) => u.totp_enabled).length,
    },
    {
      metric: "Active Accounts",
      count: users.filter((u) => u.active).length,
    },
  ]);

  const buffer = await workbook.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const filename = `devconsole-users-${stamp}.xlsx`;

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
