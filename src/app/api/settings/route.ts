import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";

const USER_SELECT = {
  id: true,
  email: true,
  name: true,
  title: true,
  signature: true,
  smtpHost: true,
  smtpPort: true,
  smtpUser: true,
  smtpPass: true,
} as const;

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: USER_SELECT,
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json(user);
}

const ALLOWED_FIELDS = [
  "name",
  "title",
  "signature",
  "smtpHost",
  "smtpPort",
  "smtpUser",
  "smtpPass",
] as const;

type AllowedField = (typeof ALLOWED_FIELDS)[number];

export async function PATCH(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as Partial<Record<AllowedField, unknown>>;

  // Whitelist fields
  const data: Prisma.UserUpdateInput = {};
  for (const field of ALLOWED_FIELDS) {
    if (field in body) {
      const value = body[field];
      if (field === "smtpPort") {
        data.smtpPort = value === null || value === "" ? null : Number(value);
      } else if (field === "smtpHost") {
        data.smtpHost = typeof value === "string" && value ? value : null;
      } else if (field === "smtpUser") {
        data.smtpUser = typeof value === "string" && value ? value : null;
      } else if (field === "smtpPass") {
        data.smtpPass = typeof value === "string" && value ? value : null;
      } else if (typeof value === "string") {
        data[field] = value;
      }
    }
  }

  const user = await prisma.user.update({
    where: { id: session.user.id },
    data,
    select: USER_SELECT,
  });

  return NextResponse.json(user);
}
