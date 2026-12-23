import { NextResponse } from "next/server";

interface InquiryPayload {
  name?: string;
  email?: string;
  phone?: string;
  organization?: string;
  inquiryType?: string;
  unit?: string;
  slot?: string;
  notes?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as InquiryPayload;
    const name = body.name?.trim();
    const email = body.email?.trim();

    if (!name || !email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please provide a valid name and email address." },
        { status: 400 }
      );
    }

    const referenceId = `ARN-${Math.floor(100000 + Math.random() * 900000)}`;

    return NextResponse.json({
      ok: true,
      referenceId,
      receivedAt: new Date().toISOString(),
      message: `Confirmed for ${name} (${referenceId}). Our spatial visualization team has prepared your ${body.inquiryType || "walkthrough"} brief for ${email}.`,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
