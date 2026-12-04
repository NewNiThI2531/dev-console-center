import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { recordAudit } from "@/server/audit";
import { getStore } from "@/server/db";

export async function GET(request: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isAdmin(actor.role)) {
    return NextResponse.json({ error: "forbidden: admin only" }, { status: 403 });
  }

  const logs = await getStore().listAuditLogs(500);
  await recordAudit(
    {
      actor_username: actor.username,
      actor_role: actor.role,
      action: "audit.exported_excel",
      detail: `Exported ${logs.length} audit log records`,
    },
    request
  );

  const wb = new ExcelJS.Workbook();
  wb.creator = `Console Center (${actor.username})`;
  wb.created = new Date();

  const sheet = wb.addWorksheet("Audit Logs", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "Timestamp (ISO)", key: "created_at", width: 25 },
    { header: "Actor", key: "actor_username", width: 16 },
    { header: "Role", key: "actor_role", width: 12 },
    { header: "Action", key: "action", width: 22 },
    { header: "Target", key: "target", width: 20 },
    { header: "Status", key: "status", width: 12 },
    { header: "Detail", key: "detail", width: 42 },
    { header: "IP Address", key: "ip_address", width: 18 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF131822" },
  };
  headerRow.height = 24;

  for (const log of logs) {
    sheet.addRow(log);
  }

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, logs.length + 1), column: 8 },
  };

  const buffer = await wb.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="console-center-audit-${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
