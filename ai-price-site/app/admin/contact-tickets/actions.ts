"use server";

import {
  AdminCommandInputError,
  executeAdminCommand,
} from "../../../lib/admin-command";
import { adminPrisma } from "../../../lib/prisma";
import { adminRecordVersion, assertAdminVersion } from "../../../lib/admin-save";

const statuses = new Set(["new", "in_progress", "replied", "closed"]);

type TicketUpdateInput = {
  id: string;
  status: string;
  adminNote: string;
  recordVersion: FormDataEntryValue | null;
};

function parseTicketUpdate(raw: unknown): TicketUpdateInput {
  const formData = raw as FormData;
  const id = String(formData.get("id") || "");
  const status = String(formData.get("status") || "");
  const adminNote = String(formData.get("adminNote") || "").trim();

  if (!/^[0-9a-f-]{36}$/i.test(id) || !statuses.has(status) || adminNote.length > 5000) {
    throw new AdminCommandInputError("请核对工单、处理状态及备注长度，输入仍保留。");
  }

  return {
    id,
    status,
    adminNote,
    recordVersion: formData.get("recordVersion"),
  };
}

export async function updateContactTicket(formData: FormData) {
  const result = await executeAdminCommand({
    name: "contact_tickets.update",
    capability: "manage",
    input: formData,
    parseInput: parseTicketUpdate,
    db: adminPrisma,
    execute: async ({ input, tx }) => {
      await tx.$executeRaw`SELECT id FROM contact_tickets WHERE id = ${input.id}::uuid FOR UPDATE`;
      const current = await tx.contactTicket.findUnique({ where: { id: input.id } });
      assertAdminVersion(current, input.recordVersion);

      const saved = await tx.contactTicket.update({
        where: { id: input.id },
        data: {
          status: input.status,
          adminNote: input.adminNote || null,
          repliedAt:
            input.status === "replied"
              ? current!.repliedAt || new Date()
              : current!.repliedAt,
          closedAt:
            input.status === "closed"
              ? current!.closedAt || new Date()
              : null,
        },
      });

      return {
        recordVersion: adminRecordVersion(saved),
        status: input.status,
        noteChanged: current!.adminNote !== saved.adminNote,
      };
    },
    audit: ({ input, data }) => ({
      action: "contact_ticket_update",
      targetType: "contact_ticket",
      targetId: input.id,
      newValue: { status: data.status, noteChanged: data.noteChanged },
    }),
    revalidatePaths: ["/admin/contact-tickets"],
  });

  if (!result.ok) {
    return { error: result.message };
  }

  return { recordVersion: result.data.recordVersion };
}
