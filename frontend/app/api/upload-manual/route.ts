// app/api/upload-manual/route.ts
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
    const backendUrl = `${process.env.BACKEND_API_URL}/upload-manual`;

    // Forward FormData exactly as received
    const formData = await req.formData();

    const response = await fetch(backendUrl, {
        method: "POST",
        headers: {
            [process.env.BACKEND_API_NAME!]: process.env.BACKEND_API_SECRET!,
        },
        body: formData,
    });

    let data;
    try {
        data = await response.json();
    } catch {
        data = { message: "Invalid JSON returned from backend" };
    }

    return NextResponse.json(data, { status: response.status });
}
