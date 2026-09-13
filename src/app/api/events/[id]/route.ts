import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { updateEvent, deleteEvent } from "@/lib/services/events";
import { eventUpdateSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const input = eventUpdateSchema.parse(await req.json());
    return NextResponse.json(updateEvent(getDb(), Number(id), input));
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    deleteEvent(getDb(), Number(id));
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
